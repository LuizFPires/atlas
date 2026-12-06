'use strict'
// A ligação com o Stripe e o Asaas que o Atlas grava nas obras (venda-kit/gateway.ts). O arquivo é TypeScript porque vai para a
// obra do cliente; aqui ele é convertido e testado contra um gateway de mentira (nenhuma chamada sai deste computador).
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const crypto = require('node:crypto')
const ts = require('typescript')

let kit
test.before(async () => {
  const fonte = fs.readFileSync(path.join(__dirname, 'venda-kit', 'gateway.ts'), 'utf8')
  const saida = ts.transpileModule(fonte, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 }, reportDiagnostics: true })
  assert.deepEqual((saida.diagnostics || []).map((d) => d.messageText), [])
  const arq = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'kit-')), 'gateway.mjs')
  fs.writeFileSync(arq, saida.outputText)
  kit = await import(require('node:url').pathToFileURL(arq).href)
})

const STRIPE = { gateway: 'stripe', chave: 'sk_test_' + 'a'.repeat(30), teste: true, segredoDoAviso: 'whsec_' + 'b'.repeat(32) }
const ASAAS = { gateway: 'asaas', chave: '$aact_hmlg_' + 'c'.repeat(30), teste: true, segredoDoAviso: 'T'.repeat(48) }
const PLANO = { nome: 'Mensal', centavos: 4900, ciclo: 'mensal' }
const COMPRADOR = { nome: 'Padaria Sol', email: 'dona@padariasol.example' }

function gatewayDeMentira(respostas) {
  const pedidos = []
  const buscar = async (url, init) => {
    pedidos.push({ url, metodo: init.method, cabecalhos: init.headers, corpo: init.body ?? null })
    const u = new URL(url)
    const chave = `${init.method} ${u.pathname}`
    const fila = respostas[chave]
    const r = Array.isArray(fila) ? (fila.length > 1 ? fila.shift() : fila[0]) : fila
    if (r === undefined) return { ok: false, status: 404, text: async () => '{"erro":"sem rota"}' }
    return { ok: (r.http ?? 200) < 300, status: r.http ?? 200, text: async () => JSON.stringify(r.http ? r.corpo : r) }
  }
  return { buscar, pedidos }
}
const assinar = (segredo, corpo, t) => `t=${t},v1=${crypto.createHmac('sha256', segredo).update(`${t}.${corpo}`).digest('hex')}`

test('ambiente: lê as variáveis que o Atlas configurou e sabe se é teste', () => {
  assert.deepEqual(kit.ambiente({ VENDAS_GATEWAY: 'stripe', STRIPE_SECRET_KEY: 'sk_test_x', VENDAS_AVISO_SEGREDO: 'whsec_1' }), { gateway: 'stripe', chave: 'sk_test_x', teste: true, segredoDoAviso: 'whsec_1' })
  assert.equal(kit.ambiente({ STRIPE_SECRET_KEY: 'sk_live_x' }).teste, false)
  assert.equal(kit.ambiente({ ASAAS_API_KEY: '$aact_hmlg_x', ASAAS_AMBIENTE: 'sandbox' }).teste, true)
  assert.equal(kit.ambiente({ ASAAS_API_KEY: '$aact_prod_x', ASAAS_AMBIENTE: 'producao' }).teste, false)
  assert.throws(() => kit.ambiente({}), /não está nas variáveis/)
})

test('Stripe: aviso com a assinatura certa é aceito e traduzido; a empresa vem do que foi gravado na assinatura', () => {
  const agora = 1_800_000_000_000
  const corpo = JSON.stringify({ id: 'evt_1', type: 'invoice.paid', data: { object: { subscription: 'sub_1', subscription_details: { metadata: { venda: 'emp-7' } } } } })
  const a = kit.conferirAviso(STRIPE, { cabecalhos: { 'Stripe-Signature': assinar(STRIPE.segredoDoAviso, corpo, agora / 1000) }, corpoCru: corpo, agora })
  assert.deepEqual(a, { tipo: 'pago', daVenda: true, empresa: 'emp-7', idDaAssinatura: 'sub_1', idDoAviso: 'evt_1', evento: 'invoice.paid' })
})

test('Stripe: formato novo do aviso (parent.subscription_details) e os cabeçalhos no formato Headers também valem', () => {
  const agora = 1_800_000_000_000
  const corpo = JSON.stringify({ id: 'evt_2', type: 'invoice.payment_failed', data: { object: { parent: { subscription_details: { subscription: 'sub_9', metadata: { venda: 'emp-9' } } } } } })
  const a = kit.conferirAviso(STRIPE, { cabecalhos: new Headers({ 'stripe-signature': assinar(STRIPE.segredoDoAviso, corpo, agora / 1000) }), corpoCru: corpo, agora })
  assert.equal(a.tipo, 'atrasado'); assert.equal(a.empresa, 'emp-9'); assert.equal(a.idDaAssinatura, 'sub_9')
})

test('Stripe: compra concluída, cancelamento e aviso de outra cobrança da conta', () => {
  const agora = 1_800_000_000_000
  const ver = (e) => { const corpo = JSON.stringify(e); return kit.conferirAviso(STRIPE, { cabecalhos: { 'stripe-signature': assinar(STRIPE.segredoDoAviso, corpo, agora / 1000) }, corpoCru: corpo, agora }) }
  assert.deepEqual(ver({ id: 'e1', type: 'checkout.session.completed', data: { object: { payment_status: 'paid', client_reference_id: 'emp-1', subscription: 'sub_a', metadata: { venda: 'emp-1' } } } }), { tipo: 'pago', daVenda: true, empresa: 'emp-1', idDaAssinatura: 'sub_a', idDoAviso: 'e1', evento: 'checkout.session.completed' })
  assert.deepEqual(ver({ id: 'e2', type: 'customer.subscription.deleted', data: { object: { id: 'sub_a', metadata: { venda: 'emp-1' } } } }), { tipo: 'cancelado', daVenda: true, empresa: 'emp-1', idDaAssinatura: 'sub_a', idDoAviso: 'e2', evento: 'customer.subscription.deleted' })
  const outra = ver({ id: 'e3', type: 'invoice.paid', data: { object: { subscription: 'sub_zz' } } })
  assert.equal(outra.daVenda, false); assert.equal(outra.empresa, null)
})

test('Stripe: assinatura errada, corpo mexido, aviso velho (mais de 5 minutos) ou sem segredo = null (não faz nada)', () => {
  const agora = 1_800_000_000_000
  const corpo = JSON.stringify({ id: 'evt_1', type: 'invoice.paid', data: { object: {} } })
  const certo = assinar(STRIPE.segredoDoAviso, corpo, agora / 1000)
  assert.equal(kit.conferirAviso(STRIPE, { cabecalhos: { 'stripe-signature': assinar('whsec_outro', corpo, agora / 1000) }, corpoCru: corpo, agora }), null)
  assert.equal(kit.conferirAviso(STRIPE, { cabecalhos: { 'stripe-signature': certo }, corpoCru: corpo.replace('evt_1', 'evt_2'), agora }), null)
  assert.equal(kit.conferirAviso(STRIPE, { cabecalhos: { 'stripe-signature': certo }, corpoCru: corpo, agora: agora + 301_000 }), null)
  assert.equal(kit.conferirAviso(STRIPE, { cabecalhos: {}, corpoCru: corpo, agora }), null)
  assert.equal(kit.conferirAviso({ ...STRIPE, segredoDoAviso: '' }, { cabecalhos: { 'stripe-signature': certo }, corpoCru: corpo, agora }), null)
  assert.ok(kit.conferirAviso(STRIPE, { cabecalhos: { 'stripe-signature': certo }, corpoCru: corpo, agora }))
})

test('Asaas: o código combinado no cabeçalho é conferido; os eventos viram pago, atrasado, devolvido e cancelado', () => {
  const ver = (e, token = ASAAS.segredoDoAviso) => kit.conferirAviso(ASAAS, { cabecalhos: { 'asaas-access-token': token }, corpoCru: JSON.stringify(e) })
  assert.deepEqual(ver({ id: 'evt_a', event: 'PAYMENT_RECEIVED', payment: { id: 'pay_1', subscription: 'sub_1', externalReference: 'venda:emp-3' } }), { tipo: 'pago', daVenda: true, empresa: 'emp-3', idDaAssinatura: 'sub_1', idDoAviso: 'evt_a', evento: 'PAYMENT_RECEIVED' })
  assert.equal(ver({ id: 'b', event: 'PAYMENT_CONFIRMED', payment: { subscription: 'sub_1' } }).tipo, 'pago')
  assert.equal(ver({ id: 'c', event: 'PAYMENT_OVERDUE', payment: { subscription: 'sub_1' } }).tipo, 'atrasado')
  assert.equal(ver({ id: 'd', event: 'PAYMENT_REFUNDED', payment: {} }).tipo, 'devolvido')
  assert.deepEqual(ver({ id: 'e', event: 'SUBSCRIPTION_DELETED', subscription: { id: 'sub_1', externalReference: 'venda:emp-3' } }), { tipo: 'cancelado', daVenda: true, empresa: 'emp-3', idDaAssinatura: 'sub_1', idDoAviso: 'e', evento: 'SUBSCRIPTION_DELETED' })
  const semEmpresa = ver({ id: 'f', event: 'PAYMENT_RECEIVED', payment: { subscription: 'sub_8', externalReference: 'pedido-55' } })
  assert.equal(semEmpresa.daVenda, false); assert.equal(semEmpresa.idDaAssinatura, 'sub_8')
  assert.equal(ver({ id: 'g', event: 'PAYMENT_RECEIVED', payment: {} }, 'X'.repeat(48)), null)
  assert.equal(ver({ id: 'h', event: 'PAYMENT_RECEIVED', payment: {} }, ''), null)
})

test('criar assinatura no Stripe: página de pagamento do próprio Stripe, em reais, com a empresa gravada para voltar no aviso', async () => {
  const g = gatewayDeMentira({ 'POST /v1/checkout/sessions': { id: 'cs_1', url: 'https://checkout.stripe.com/c/pay/cs_1' } })
  const r = await kit.criarAssinatura(STRIPE, { empresa: 'emp-7', plano: { ...PLANO, ciclo: 'anual', centavos: 47000 }, comprador: COMPRADOR, voltarPara: 'https://ponto.example/vendas' }, { buscar: g.buscar })
  assert.deepEqual(r, { idDaAssinatura: null, pagarEm: 'https://checkout.stripe.com/c/pay/cs_1' })
  const p = g.pedidos[0]
  assert.equal(p.url, 'https://api.stripe.com/v1/checkout/sessions')
  assert.equal(p.cabecalhos.Authorization, `Bearer ${STRIPE.chave}`)
  const f = new URLSearchParams(p.corpo)
  assert.equal(f.get('mode'), 'subscription')
  assert.equal(f.get('line_items[0][price_data][currency]'), 'brl')
  assert.equal(f.get('line_items[0][price_data][unit_amount]'), '47000')
  assert.equal(f.get('line_items[0][price_data][recurring][interval]'), 'year')
  assert.equal(f.get('line_items[0][price_data][product_data][name]'), 'Mensal')
  assert.equal(f.get('client_reference_id'), 'emp-7')
  assert.equal(f.get('subscription_data[metadata][venda]'), 'emp-7')
})

test('criar assinatura no Asaas: cliente, assinatura e a primeira cobrança (que nasce um instante depois) com o endereço de pagar', async () => {
  const g = gatewayDeMentira({
    'POST /v3/customers': { id: 'cus_1' }, 'POST /v3/subscriptions': { id: 'sub_1' },
    'GET /v3/subscriptions/sub_1/payments': [{ data: [] }, { data: [{ id: 'pay_1', invoiceUrl: 'https://sandbox.asaas.com/i/pay_1' }] }],
  })
  const r = await kit.criarAssinatura(ASAAS, { empresa: 'emp-3', plano: PLANO, comprador: { ...COMPRADOR, cpfCnpj: '12345678000199' }, voltarPara: 'https://x.example' }, { buscar: g.buscar, pausaMs: 1 })
  assert.deepEqual(r, { idDaAssinatura: 'sub_1', pagarEm: 'https://sandbox.asaas.com/i/pay_1' })
  assert.ok(g.pedidos.every((p) => p.url.startsWith('https://api-sandbox.asaas.com/v3/') && p.cabecalhos.access_token === ASAAS.chave && p.cabecalhos['User-Agent']))
  const ass = JSON.parse(g.pedidos[1].corpo)
  assert.deepEqual({ customer: ass.customer, billingType: ass.billingType, value: ass.value, cycle: ass.cycle, externalReference: ass.externalReference }, { customer: 'cus_1', billingType: 'UNDEFINED', value: 49, cycle: 'MONTHLY', externalReference: 'venda:emp-3' })
  assert.match(ass.nextDueDate, /^\d{4}-\d{2}-\d{2}$/)
  const real = gatewayDeMentira({ 'POST /v3/customers': { id: 'c' }, 'POST /v3/subscriptions': { id: 's' }, 'GET /v3/subscriptions/s/payments': { data: [{ id: 'p', invoiceUrl: 'https://www.asaas.com/i/p' }] } })
  await kit.criarAssinatura({ ...ASAAS, teste: false }, { empresa: 'e', plano: PLANO, comprador: COMPRADOR, voltarPara: 'https://x.example' }, { buscar: real.buscar })
  assert.ok(real.pedidos.every((p) => p.url.startsWith('https://api.asaas.com/v3/')))
})

test('preço errado (zero, quebrado) é recusado antes de falar com o gateway', async () => {
  const g = gatewayDeMentira({})
  await assert.rejects(kit.criarAssinatura(STRIPE, { empresa: 'e', plano: { ...PLANO, centavos: 49.9 }, comprador: COMPRADOR, voltarPara: 'https://x.example' }, { buscar: g.buscar }), /centavos/)
  assert.equal(g.pedidos.length, 0)
})

test('compra de teste no Stripe: cartão de teste, cliente, produto e assinatura que já nasce paga', async () => {
  const g = gatewayDeMentira({ 'POST /v1/payment_methods': { id: 'pm_1' }, 'POST /v1/customers': { id: 'cus_1' }, 'POST /v1/payment_methods/pm_1/attach': { id: 'pm_1' }, 'POST /v1/products': { id: 'prod_1' }, 'POST /v1/subscriptions': { id: 'sub_1', status: 'active' } })
  assert.deepEqual(await kit.pagarDeTeste(STRIPE, { empresa: 'emp-t', plano: PLANO, comprador: COMPRADOR }, { buscar: g.buscar }), { idDaAssinatura: 'sub_1' })
  assert.equal(new URLSearchParams(g.pedidos[0].corpo).get('card[token]'), 'tok_visa')
  const f = new URLSearchParams(g.pedidos[4].corpo)
  assert.equal(f.get('items[0][price_data][product]'), 'prod_1')
  assert.equal(f.get('default_payment_method'), 'pm_1')
  assert.equal(f.get('metadata[venda]'), 'emp-t')
})

test('compra de teste no Asaas: confirma o pagamento pelo caminho que só existe no ambiente de testes', async () => {
  const g = gatewayDeMentira({ 'POST /v3/customers': { id: 'cus_1' }, 'POST /v3/subscriptions': { id: 'sub_1' }, 'GET /v3/subscriptions/sub_1/payments': { data: [{ id: 'pay_1' }] }, 'POST /v3/sandbox/payment/pay_1/confirm': { id: 'pay_1', status: 'RECEIVED' } })
  assert.deepEqual(await kit.pagarDeTeste(ASAAS, { empresa: 'emp-t', plano: PLANO, comprador: COMPRADOR }, { buscar: g.buscar, pausaMs: 1 }), { idDaAssinatura: 'sub_1' })
  assert.equal(g.pedidos.at(-1).url, 'https://api-sandbox.asaas.com/v3/sandbox/payment/pay_1/confirm')
})

test('compra de teste com chave de verdade: recusa sem falar com o gateway', async () => {
  const g = gatewayDeMentira({})
  await assert.rejects(kit.pagarDeTeste({ ...STRIPE, teste: false }, { empresa: 'e', plano: PLANO, comprador: COMPRADOR }, { buscar: g.buscar }), /só existe no modo de teste/)
  await assert.rejects(kit.pagarDeTeste({ ...ASAAS, teste: false }, { empresa: 'e', plano: PLANO, comprador: COMPRADOR }, { buscar: g.buscar }), /só existe no modo de teste/)
  assert.equal(g.pedidos.length, 0)
})

test('o gateway recusou: o erro diz o número e o caminho, nunca a chave nem o que ele respondeu', async () => {
  const g = gatewayDeMentira({ 'POST /v1/checkout/sessions': { http: 401, corpo: { error: { message: `Invalid API Key provided: ${STRIPE.chave}` } } } })
  await assert.rejects(kit.criarAssinatura(STRIPE, { empresa: 'e', plano: PLANO, comprador: COMPRADOR, voltarPara: 'https://x.example' }, { buscar: g.buscar }), (e) => {
    assert.equal(e.message, 'O Stripe respondeu 401 em /v1/checkout/sessions.')
    return true
  })
})

test('Asaas demorou para criar a primeira cobrança: erro claro depois das tentativas', async () => {
  const g = gatewayDeMentira({ 'POST /v3/customers': { id: 'c' }, 'POST /v3/subscriptions': { id: 's' }, 'GET /v3/subscriptions/s/payments': { data: [] } })
  await assert.rejects(kit.criarAssinatura(ASAAS, { empresa: 'e', plano: PLANO, comprador: COMPRADOR, voltarPara: 'https://x.example' }, { buscar: g.buscar, tentativas: 3, pausaMs: 1 }), /ainda não criou a primeira cobrança/)
  assert.equal(g.pedidos.filter((p) => p.metodo === 'GET').length, 3)
})
