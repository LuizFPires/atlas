// Luiz (16/12/2026 05h42): por enquanto só Asaas. O que o cliente faz em "Minha conta" (cancelar, desistir em 7 dias, trocar de plano,
// forma de pagamento, excluir a conta) tem de funcionar para quem pagou pelo Asaas, sem nunca chamar a Stripe.
import { describe, expect, it } from 'vitest'
import { criarAsaasApi } from '../functions/_shared/pagamento/asaas-api.ts'
import { cancelarCompra, cancelarMensalidade } from '../functions/_shared/pagamento/cancelamento.ts'
import { criarCheckout } from '../functions/_shared/pagamento/checkout.ts'
import { CONTA } from './helpers-pagamento.ts'
import { valorDoPlano } from '../functions/_shared/pagamento/config.ts'
import { type DepsAsaas, processarWebhookAsaas } from '../functions/_shared/pagamento/asaas-webhook.ts'
import { CONTA_ASAAS, TOKEN_ASAAS } from './helpers-pagamento.ts'
import { chamar, comDoisClientes, JWT_ANA } from './helpers-portal.ts'
import type { FetchFn } from '../functions/_shared/pagamento/stripe-api.ts'

type Resp = { status: number; corpo: unknown } | null
const DIA = 86_400_000

export async function comAsaas(opts: { ref?: string; plano?: 'start' | 'team' | 'master'; ciclo?: 'mensal' | 'anual' } = {}) {
  const m = await comDoisClientes()
  m.store.contas.push({ id: CONTA_ASAAS, conta_stripe_id: 'asaas-sbl', segredo_ref: 'SBL', modo: 'ao_vivo', base_retorno: 'https://atlas-ia.app.br', gateway: 'asaas' })
  const agora = m.deps.agora()
  const ref = opts.ref ?? 'sub_asa'
  Object.assign(m.store.licencas[0], { conta_gateway_id: CONTA_ASAAS, gateway_cliente_ref: 'cus_asa', gateway_assinatura_ref: ref, comprada_em: agora })
  for (const p of m.store.pagamentos.filter((x) => x.licenca_id === 'l1')) Object.assign(p, { conta_gateway_id: CONTA_ASAAS, gateway_ref: 'pay_asa1', gateway_pi: 'pay_asa1' })
  await m.store.definirPlanoLicenca('l1', opts.plano ?? 'team', opts.ciclo ?? 'mensal')
  const chamadas: Array<{ metodo: string; url: string; corpo: Record<string, unknown> }> = []
  const resp: { fn: ((metodo: string, url: string) => Resp) | null } = { fn: null }
  const proximo = new Date(agora.getTime() + 20 * DIA).toISOString().slice(0, 10)
  const fetchAsaas: FetchFn = async (url, init) => {
    const corpo = init.body ? JSON.parse(String(init.body)) : {}
    chamadas.push({ metodo: init.method, url, corpo })
    const s = resp.fn?.(init.method, url)
    if (s) return { status: s.status, json: async () => s.corpo }
    if (init.method === 'GET' && /\/subscriptions\/[^/]+$/.test(url)) return { status: 200, json: async () => ({ id: ref, status: 'ACTIVE', nextDueDate: proximo, value: valorDoPlano(opts.plano ?? 'team', opts.ciclo ?? 'mensal'), cycle: (opts.ciclo ?? 'mensal') === 'anual' ? 'YEARLY' : 'MONTHLY', billingType: 'PIX', customer: 'cus_asa' }) }
    if (init.method === 'GET' && /\/subscriptions\/[^/]+\/payments/.test(url)) return { status: 200, json: async () => ({ data: [{ id: 'pay_prox', invoiceUrl: 'https://www.asaas.com/i/pay_prox', value: 397, status: 'PENDING' }] }) }
    if (init.method === 'GET' && /\/payments\?installment=/.test(url)) return { status: 200, json: async () => ({ data: [{ id: 'pay_asa1', status: 'CONFIRMED', value: 300, invoiceUrl: null }, { id: 'pay_par2', status: 'PENDING', value: 300, invoiceUrl: null }, { id: 'pay_par3', status: 'PENDING', value: 300, invoiceUrl: null }] }) }
    if (init.method === 'POST' && /\/payments$/.test(url)) return { status: 200, json: async () => ({ id: 'pay_dif', invoiceUrl: 'https://www.asaas.com/i/pay_dif', value: corpo.value, status: 'PENDING' }) }
    return { status: 200, json: async () => ({ id: 'ok', deleted: true }) }
  }
  Object.assign(m.deps, {
    segredosAsaas: { chave: async (r: string) => (r === 'SBL' ? '$aact_prod_fixture' : null), tokenWebhook: async (r: string) => (r === 'SBL' ? TOKEN_ASAAS : null) },
    asaas: (chave: string) => criarAsaasApi(chave, fetchAsaas),
  })
  // A Stripe nunca pode ser chamada para uma licença do Asaas.
  m.deps.stripe = () => { throw new Error('chamou a Stripe para licença do Asaas') }
  return { ...m, chamadas, resp, proximo, ctxA: () => m.ctx({ portal: m.deps as never }) }
}

const de = (c: Array<{ metodo: string; url: string }>, metodo: string, re: RegExp) => c.filter((x) => x.metodo === metodo && re.test(x.url))

describe('Minha conta com o Asaas: cancelar e desistir', () => {
  it('cancelar a mensalidade: apaga a assinatura no Asaas e a licença vale até o próximo vencimento', async () => {
    const m = await comAsaas()
    const r = await cancelarMensalidade(m.deps, 'ana@loja.com')
    expect(de(m.chamadas, 'DELETE', /\/subscriptions\/sub_asa$/)).toHaveLength(1)
    expect(r.encerra_em?.toISOString().slice(0, 10)).toBe(m.proximo)
    expect(m.store.licencas[0]).toMatchObject({ status: 'ativa' })
    expect(m.store.licencas[0].mensalidade_encerra_em?.toISOString().slice(0, 10)).toBe(m.proximo)
  })

  it('desistir em 7 dias: apaga a assinatura, devolve cada pagamento no Asaas e encerra a licença', async () => {
    const m = await comAsaas()
    const r = await cancelarCompra(m.deps, 'ana@loja.com')
    expect(r).toMatchObject({ ok: true, estornados: 1 })
    expect(de(m.chamadas, 'DELETE', /\/subscriptions\/sub_asa$/)).toHaveLength(1)
    expect(de(m.chamadas, 'POST', /\/payments\/pay_asa1\/refund$/)).toHaveLength(1)
    expect(m.store.licencas[0]).toMatchObject({ status: 'cancelada' })
    expect(m.store.licencas[1]).toMatchObject({ status: 'ativa' }) // a do Beto não muda
  })

  it('anual parcelado no cartão: desistir devolve a parcela paga e apaga as que ainda não venceram', async () => {
    const m = await comAsaas({ ref: 'ins_asa', ciclo: 'anual' })
    await cancelarCompra(m.deps, 'ana@loja.com')
    expect(de(m.chamadas, 'POST', /\/payments\/pay_asa1\/refund$/)).toHaveLength(1)
    expect(de(m.chamadas, 'DELETE', /\/payments\/pay_par[23]$/)).toHaveLength(2)
    expect(de(m.chamadas, 'DELETE', /\/subscriptions\//)).toHaveLength(0)
  })

  it('pelo site (rota da Minha conta), também pelo Asaas', async () => {
    const m = await comAsaas()
    const r = await chamar(m.ctxA(), '/portal/mensalidade/cancelar', JWT_ANA, { confirmar: true })
    expect(r.status).toBe(200)
    expect(de(m.chamadas, 'DELETE', /\/subscriptions\/sub_asa$/)).toHaveLength(1)
  })

  it('Asaas fora do ar: avisa, não muda nada e dá para tentar de novo', async () => {
    const m = await comAsaas()
    m.resp.fn = () => ({ status: 500, corpo: {} })
    await expect(cancelarMensalidade(m.deps, 'ana@loja.com')).rejects.toBeTruthy()
    expect(m.store.licencas[0].status).toBe('ativa')
    expect(m.store.licencas[0].mensalidade_encerra_em ?? null).toBeNull()
  })

  it('excluir a conta: para a cobrança no Asaas antes de apagar', async () => {
    const m = await comAsaas()
    const r = await chamar(m.ctxA(), '/portal/conta/excluir', JWT_ANA, { confirmar: true })
    expect(r.status).toBe(200)
    expect(de(m.chamadas, 'DELETE', /\/subscriptions\/sub_asa$/)).toHaveLength(1)
  })
})

// Luiz (16/12/2026 05h43): subir de plano cobra a diferença na hora. Pelo Asaas não dá para cobrar o cartão guardado por fora da
// assinatura, então a diferença vira uma cobrança avulsa (Pix no próprio site, ou a página de pagamento) e o plano muda quando ela cai.
describe('Minha conta com o Asaas: trocar de plano', () => {
  const json = async (r: Response) => (await r.json()) as Record<string, unknown>
  const pago = (m: Awaited<ReturnType<typeof comAsaas>>, id: string, ref: string, valor: number, extra: Record<string, unknown> = {}) =>
    processarWebhookAsaas(m.deps as unknown as DepsAsaas, CONTA_ASAAS, JSON.stringify({ id: `evt_${id}`, event: 'PAYMENT_RECEIVED', payment: { id, customer: 'cus_asa', externalReference: ref, billingType: 'PIX', value: valor, netValue: valor, status: 'RECEIVED', ...extra } }), TOKEN_ASAAS)

  it('prévia de subir: mostra a diferença dos dias que faltam, paga na página (não no cartão guardado)', async () => {
    const m = await comAsaas()
    const r = await json(await chamar(m.ctxA(), '/portal/plano/previa', JWT_ANA, { plano: 'master', ciclo: 'mensal' }))
    expect(r).toMatchObject({ direcao: 'subir', valor: valorDoPlano('master', 'mensal'), pagar_por: 'pagina' })
    const dif = valorDoPlano('master', 'mensal') - valorDoPlano('team', 'mensal')
    expect(r.cobra_agora as number).toBeGreaterThan(dif * 0.5)
    expect(r.cobra_agora as number).toBeLessThan(dif)
  })

  it('subir: cria a cobrança da diferença e só muda o plano quando ela é paga; aí a assinatura passa a cobrar o valor novo', async () => {
    const m = await comAsaas()
    const previa = await json(await chamar(m.ctxA(), '/portal/plano/previa', JWT_ANA, { plano: 'master', ciclo: 'mensal' }))
    const r = await json(await chamar(m.ctxA(), '/portal/plano/trocar', JWT_ANA, { plano: 'master', ciclo: 'mensal', confirmar: true }))
    expect(r).toMatchObject({ direcao: 'subir', aguardando_pagamento: true, pagar: { url: 'https://www.asaas.com/i/pay_dif', valor: previa.cobra_agora } })
    const cob = de(m.chamadas, 'POST', /\/payments$/)[0] as unknown as { corpo: Record<string, unknown> }
    expect(cob.corpo).toMatchObject({ customer: 'cus_asa', value: previa.cobra_agora })
    expect(String(cob.corpo.externalReference)).toMatch(/^atlas1t:l1:master:mensal:/)
    expect(await m.store.planoDaLicenca('l1')).toMatchObject({ plano: 'team' })

    await pago(m, 'pay_dif', String(cob.corpo.externalReference), previa.cobra_agora as number)
    expect(await m.store.planoDaLicenca('l1')).toMatchObject({ plano: 'master', ciclo: 'mensal' })
    const upd = de(m.chamadas, 'POST', /\/subscriptions\/sub_asa$/) as unknown as Array<{ corpo: Record<string, unknown> }>
    expect(upd.at(-1)?.corpo).toMatchObject({ value: valorDoPlano('master', 'mensal'), updatePendingPayments: true })
    expect(m.store.pagamentos.some((p) => p.gateway_ref === 'pay_dif' && p.status === 'pago')).toBe(true)
  })

  it('mensal para anual: paga a diferença; a cobrança mensal pendente sai e o próximo vencimento passa a ser daqui a um ano', async () => {
    const m = await comAsaas()
    const r = await json(await chamar(m.ctxA(), '/portal/plano/trocar', JWT_ANA, { plano: 'team', ciclo: 'anual', confirmar: true }))
    const ref = String((de(m.chamadas, 'POST', /\/payments$/)[0] as unknown as { corpo: Record<string, unknown> }).corpo.externalReference)
    await pago(m, 'pay_dif', ref, (r.pagar as { valor: number }).valor)
    expect(de(m.chamadas, 'DELETE', /\/payments\/pay_prox$/)).toHaveLength(1)
    const upd = de(m.chamadas, 'POST', /\/subscriptions\/sub_asa$/).at(-1) as unknown as { corpo: Record<string, unknown> }
    expect(upd.corpo).toMatchObject({ value: valorDoPlano('team', 'anual'), cycle: 'YEARLY' })
    const umAno = new Date(m.deps.agora()); umAno.setUTCFullYear(umAno.getUTCFullYear() + 1)
    expect(String(upd.corpo.nextDueDate).slice(0, 4)).toBe(String(umAno.getUTCFullYear()))
    expect(await m.store.planoDaLicenca('l1')).toMatchObject({ plano: 'team', ciclo: 'anual' })
  })

  it('diferença menor que R$ 5 (o mínimo do Asaas): sobe na hora, sem cobrança', async () => {
    const m = await comAsaas()
    m.resp.fn = (metodo, url) => (metodo === 'GET' && /\/subscriptions\/[^/]+$/.test(url) ? { status: 200, corpo: { id: 'sub_asa', status: 'ACTIVE', nextDueDate: new Date(m.deps.agora().getTime() + 3600_000).toISOString().slice(0, 10), value: 297, cycle: 'MONTHLY', billingType: 'PIX' } } : null)
    const r = await json(await chamar(m.ctxA(), '/portal/plano/trocar', JWT_ANA, { plano: 'master', ciclo: 'mensal', confirmar: true }))
    expect(r.aguardando_pagamento ?? false).toBe(false)
    expect(de(m.chamadas, 'POST', /\/payments$/)).toHaveLength(0)
    expect(await m.store.planoDaLicenca('l1')).toMatchObject({ plano: 'master' })
  })

  it('descer: a assinatura passa a cobrar o valor novo na próxima cobrança; o plano muda quando ela é paga', async () => {
    const m = await comAsaas({ plano: 'master' })
    const r = await json(await chamar(m.ctxA(), '/portal/plano/trocar', JWT_ANA, { plano: 'team', ciclo: 'mensal', confirmar: true }))
    expect(r).toMatchObject({ direcao: 'descer' })
    expect(String(r.muda_em).slice(0, 10)).toBe(m.proximo)
    const upd = de(m.chamadas, 'POST', /\/subscriptions\/sub_asa$/).at(-1) as unknown as { corpo: Record<string, unknown> }
    expect(upd.corpo).toMatchObject({ value: valorDoPlano('team', 'mensal'), updatePendingPayments: true })
    expect(await m.store.planoDaLicenca('l1')).toMatchObject({ plano: 'master' })
    expect(await m.store.trocaPlanoPendente('l1')).toMatchObject({ plano: 'team' })
    // A cobrança do mês seguinte (vencimento = dia da mudança) cai: agora vale o Team.
    await processarWebhookAsaas(m.deps as unknown as DepsAsaas, CONTA_ASAAS, JSON.stringify({ id: 'evt_ren', event: 'PAYMENT_RECEIVED', payment: { id: 'pay_ren', customer: 'cus_asa', subscription: 'sub_asa', externalReference: 'atlas1:master:mensal:1:-:abcdefghijklmnop', dueDate: m.proximo, billingType: 'PIX', value: valorDoPlano('team', 'mensal'), netValue: 1, status: 'RECEIVED' } }), TOKEN_ASAAS)
    expect(await m.store.planoDaLicenca('l1')).toMatchObject({ plano: 'team' })
    expect(await m.store.trocaPlanoPendente('l1')).toBeNull()
  })

  it('manter o plano de hoje: a assinatura volta a cobrar o valor de hoje', async () => {
    const m = await comAsaas({ plano: 'master' })
    await chamar(m.ctxA(), '/portal/plano/trocar', JWT_ANA, { plano: 'team', ciclo: 'mensal', confirmar: true })
    expect((await chamar(m.ctxA(), '/portal/plano/desfazer', JWT_ANA)).status).toBe(200)
    const upd = de(m.chamadas, 'POST', /\/subscriptions\/sub_asa$/).at(-1) as unknown as { corpo: Record<string, unknown> }
    expect(upd.corpo).toMatchObject({ value: valorDoPlano('master', 'mensal') })
    expect(await m.store.trocaPlanoPendente('l1')).toBeNull()
  })

  it('anual parcelado no cartão: a troca de plano não é por aqui (explica)', async () => {
    const m = await comAsaas({ ref: 'ins_asa', ciclo: 'anual' })
    const r = await chamar(m.ctxA(), '/portal/plano/previa', JWT_ANA, { plano: 'master', ciclo: 'anual' })
    expect(r.status).toBe(409)
    expect(String((await json(r)).mensagem)).toMatch(/parcelad/)
  })

  it('cobrança de troca com licença de outra conta ou de quem cancelou: ignora', async () => {
    const m = await comAsaas()
    m.store.licencas[0].status = 'cancelada'
    const r = await pago(m, 'pay_x', 'atlas1t:l1:master:mensal:abc', 50)
    expect(r).toMatchObject({ ignorado: true })
    expect(await m.store.planoDaLicenca('l1')).toMatchObject({ plano: 'team' })
  })
})

describe('Minha conta com o Asaas: forma de pagamento', () => {
  it('"Trocar forma de pagamento" / "Pagar agora": a próxima cobrança passa a aceitar Pix, boleto ou cartão, e abre a página dela', async () => {
    const m = await comAsaas()
    const r = await chamar(m.ctxA(), '/portal/forma-pagamento', JWT_ANA)
    expect(r.status).toBe(200)
    expect(await r.json()).toMatchObject({ url: 'https://www.asaas.com/i/pay_prox' })
    const upd = de(m.chamadas, 'POST', /\/subscriptions\/sub_asa$/).at(-1) as unknown as { corpo: Record<string, unknown> }
    expect(upd.corpo).toMatchObject({ billingType: 'UNDEFINED', updatePendingPayments: true })
  })
  it('sem cobrança aberta: explica que ela chega por e-mail', async () => {
    const m = await comAsaas()
    m.resp.fn = (metodo, url) => (metodo === 'GET' && /\/subscriptions\/[^/]+\/payments/.test(url) ? { status: 200, corpo: { data: [] } } : null)
    const r = await chamar(m.ctxA(), '/portal/forma-pagamento', JWT_ANA)
    expect(r.status).toBe(409)
    expect(String(((await r.json()) as Record<string, unknown>).mensagem)).toMatch(/e-mail/)
  })
})

// Luiz (16/12/2026): a Stripe está fora por enquanto. Nada pode cair numa conta de teste: a venda em dólar e a compra por uma
// versão antiga do Atlas (sem escolher Pix, boleto ou cartão) recusam com uma frase clara, sem chamar a Stripe.
describe('Stripe desligada', () => {
  it('compra em dólar: recusa em inglês, sem chamar a Stripe', async () => {
    const m = await comAsaas()
    Object.assign(m.deps, { stripeDesligada: true })
    await expect(criarCheckout(m.deps, { conta_id: CONTA, tipo: 'assinatura', plano: 'team', ciclo: 'mensal', email: 'x@y.com', mercado: 'us', aceite_termos_versao: 'v1' } as never)).rejects.toMatchObject({ codigo: 'stripe_desligada', message: expect.stringMatching(/outside Brazil/) })
  })
  it('compra pelo app antigo (sem forma): pede para atualizar o Atlas', async () => {
    const m = await comAsaas()
    Object.assign(m.deps, { stripeDesligada: true })
    await expect(criarCheckout(m.deps, { conta_id: CONTA, tipo: 'assinatura', plano: 'team', ciclo: 'mensal', email: 'x@y.com', origem: 'app', aceite_termos_versao: 'v1' } as never)).rejects.toMatchObject({ codigo: 'stripe_desligada', message: expect.stringMatching(/Atualize o Atlas/) })
  })
  it('qualquer outra compra pela Stripe: recusa com a saída pelo site', async () => {
    const m = await comAsaas()
    Object.assign(m.deps, { stripeDesligada: true })
    await expect(criarCheckout(m.deps, { conta_id: CONTA, tipo: 'prateleira', segmento: 'barbearia', email: 'x@y.com', aceite_termos_versao: 'v1' } as never)).rejects.toMatchObject({ codigo: 'stripe_desligada' })
  })
})
