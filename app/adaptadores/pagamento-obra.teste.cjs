// Pagamento da obra na conta do cliente (Stripe ou Asaas), ligado no "Colocar no ar" (Luiz, 30/11/2026: "como recomendou").
// node --test app/adaptadores/pagamento-obra.teste.cjs
'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { chavePagamentoDe, obraTemPagamento, criarPagamentoObra, CHAVE_PAGAMENTO, EVENTOS } = require('./pagamento-obra.cjs')

const STRIPE_T = 'sk_test_' + 'a'.repeat(40)
const STRIPE_L = 'sk_live_' + 'b'.repeat(40)
const ASAAS_P = '$aact_prod_' + 'c'.repeat(60)
const ASAAS_H = '$aact_hmlg_' + 'd'.repeat(60)
const cofreMem = (inicial = {}) => { const m = new Map(Object.entries(inicial)); return { m, ler: async (k) => m.get(k) ?? null, guardar: async (k, v) => { m.set(k, v) } } }
const obra = ({ caps = null, funcao = false } = {}) => {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'pag-'))
  const cwd = path.join(raiz, 'agenda')
  fs.mkdirSync(path.join(cwd, '.atlas'), { recursive: true })
  if (caps) fs.writeFileSync(path.join(cwd, '.atlas', 'capacidades.json'), JSON.stringify({ versao: 1, tem: caps }))
  if (funcao) { fs.mkdirSync(path.join(cwd, 'supabase', 'functions', 'pagamento-webhook'), { recursive: true }); fs.writeFileSync(path.join(cwd, 'supabase', 'functions', 'pagamento-webhook', 'index.ts'), '//') }
  return { raiz, cwd }
}

test('chavePagamentoDe: reconhece Stripe e Asaas pelo começo da chave (e se é de teste); recusa o resto', () => {
  assert.deepEqual(chavePagamentoDe(STRIPE_T), { gateway: 'stripe', teste: true, chave: STRIPE_T })
  assert.deepEqual(chavePagamentoDe(` ${STRIPE_L}\n`), { gateway: 'stripe', teste: false, chave: STRIPE_L })
  assert.equal(chavePagamentoDe('rk_live_' + 'e'.repeat(40)).gateway, 'stripe')
  assert.deepEqual(chavePagamentoDe(ASAAS_P), { gateway: 'asaas', teste: false, chave: ASAAS_P })
  assert.equal(chavePagamentoDe(ASAAS_H).teste, true)
  assert.equal(chavePagamentoDe('pk_live_' + 'x'.repeat(40)), null, 'a chave publicável não serve')
  assert.equal(chavePagamentoDe('sk_test_abc; rm -rf'), null)
  assert.equal(chavePagamentoDe(''), null)
})

test('a obra cobra? capacidade escolhida ou a função do webhook feita pela linha', () => {
  assert.equal(obraTemPagamento(obra().cwd), false)
  assert.equal(obraTemPagamento(obra({ caps: ['login-usuarios', 'pagamento-cliente', 'lgpd-basico'] }).cwd), true)
  assert.equal(obraTemPagamento(obra({ funcao: true }).cwd), true)
})

test('guardar: confere a chave no próprio gateway (o ambiente certo) e só então vai ao cofre', async () => {
  const pedidos = []
  const cofre = cofreMem()
  const p = criarPagamentoObra({ raiz: obra().raiz, cofre, apiSupabase: async () => null, apiPagamento: async (g, teste, m, c, chave) => { pedidos.push({ g, teste, m, c }); if (chave.includes('z')) throw new Error('pagamento-401'); return {} } })
  assert.deepEqual(await p.guardarChave('oi'), { ok: false, motivo: 'formato' })
  assert.deepEqual(await p.guardarChave('sk_test_' + 'z'.repeat(40)), { ok: false, motivo: 'recusada' })
  assert.equal(await cofre.ler(CHAVE_PAGAMENTO), null)
  assert.deepEqual(await p.guardarChave(ASAAS_H), { ok: true, gateway: 'asaas', teste: true })
  assert.deepEqual(pedidos.at(-1), { g: 'asaas', teste: true, m: 'GET', c: '/v3/customers?limit=1' })
  assert.equal(await cofre.ler(CHAVE_PAGAMENTO), ASAAS_H)
  assert.deepEqual(await p.situacao(), { ligado: true, gateway: 'asaas', teste: true })
  await p.guardarChave(STRIPE_L)
  assert.ok(pedidos.some((x) => x.g === 'stripe' && !x.teste && x.c === '/v1/balance'))
})

// Luiz (21/12/2026 14h24, revisão das contas): chave de produção numa conta que o gateway ainda não aprovou cobraria de mentira
// (o cliente do sistema tentaria pagar e daria erro). O Atlas confere na hora de ligar e diz o passo que falta.
test('guardar: conta de verdade ainda não aprovada (Asaas) ou sem cobrança liberada (Stripe) avisa o que falta', async () => {
  const asaas = criarPagamentoObra({ raiz: obra().raiz, cofre: cofreMem(), apiSupabase: async () => null,
    apiPagamento: async (g, t, m, c) => (c.startsWith('/v3/myAccount/status') ? { general: 'PENDING', documentation: 'PENDING' } : {}) })
  assert.deepEqual(await asaas.guardarChave(ASAAS_P), { ok: true, gateway: 'asaas', teste: false, ativacao: 'pendente' })
  const stripe = criarPagamentoObra({ raiz: obra().raiz, cofre: cofreMem(), apiSupabase: async () => null,
    apiPagamento: async (g, t, m, c) => (c === '/v1/account' ? { charges_enabled: false } : {}) })
  assert.deepEqual(await stripe.guardarChave(STRIPE_L), { ok: true, gateway: 'stripe', teste: false, ativacao: 'pendente' })
  const pronta = criarPagamentoObra({ raiz: obra().raiz, cofre: cofreMem(), apiSupabase: async () => null,
    apiPagamento: async (g, t, m, c) => (c === '/v1/account' ? { charges_enabled: true } : {}) })
  assert.deepEqual(await pronta.guardarChave(STRIPE_L), { ok: true, gateway: 'stripe', teste: false })
  // não deu para conferir a aprovação: liga mesmo assim, sem aviso falso
  const muda = criarPagamentoObra({ raiz: obra().raiz, cofre: cofreMem(), apiSupabase: async () => null,
    apiPagamento: async (g, t, m, c) => { if (c.startsWith('/v3/myAccount')) throw new Error('pagamento-403'); return {} } })
  assert.deepEqual(await muda.guardarChave(ASAAS_P), { ok: true, gateway: 'asaas', teste: false })
})

test('guardar sem internet não diz que a chave foi recusada', async () => {
  const p = criarPagamentoObra({ raiz: obra().raiz, cofre: cofreMem(), apiSupabase: async () => null, apiPagamento: async () => { throw new Error('ETIMEDOUT') } })
  assert.deepEqual(await p.guardarChave(STRIPE_T), { ok: false, motivo: 'sem-internet' })
})

test('preparar (Stripe): cria o webhook UMA vez, guarda o segredo no cofre e manda tudo aos segredos do Supabase', async () => {
  const { raiz } = obra({ caps: ['pagamento-cliente'] })
  const cofre = cofreMem({ [CHAVE_PAGAMENTO]: STRIPE_T })
  const gw = []
  const sb = []
  const p = criarPagamentoObra({ raiz, cofre,
    apiPagamento: async (g, teste, m, c, chave, corpo) => { gw.push({ g, teste, m, c, corpo }); return m === 'POST' ? { id: 'we_123', secret: 'whsec_' + 's'.repeat(30) } : {} },
    apiSupabase: async (m, c, corpo) => { sb.push({ m, c, corpo }); return null } })
  const r = await p.preparar('agenda', 'abcdefghijklmnopqrst', 'tk')
  assert.deepEqual(r, { gateway: 'stripe', teste: true })
  assert.equal(gw.length, 1)
  assert.equal(gw[0].c, '/v1/webhook_endpoints')
  assert.equal(gw[0].corpo.url, 'https://abcdefghijklmnopqrst.supabase.co/functions/v1/pagamento-webhook')
  assert.deepEqual(gw[0].corpo.enabled_events, EVENTOS.stripe)
  const segredos = Object.fromEntries(sb[0].corpo.map((s) => [s.name, s.value]))
  assert.equal(sb[0].c, '/v1/projects/abcdefghijklmnopqrst/secrets')
  assert.deepEqual(segredos, { PAGAMENTO_GATEWAY: 'stripe', PAGAMENTO_MODO: 'teste', PAGAMENTO_CHAVE: STRIPE_T, PAGAMENTO_WEBHOOK_SEGREDO: 'whsec_' + 's'.repeat(30) })
  // registro da obra sem nenhuma chave
  const reg = fs.readFileSync(path.join(raiz, 'agenda', '.atlas', 'pagamento.json'), 'utf8')
  assert.ok(!reg.includes('whsec_') && !reg.includes('sk_test'))
  // de novo: não cria outro webhook
  await p.preparar('agenda', 'abcdefghijklmnopqrst', 'tk')
  assert.equal(gw.length, 1)
})

test('preparar (Asaas): o Atlas gera o token do webhook (32+ letras, sem espaço) e manda pelo corpo; trocar de chave refaz', async () => {
  const { raiz } = obra({ caps: ['pagamento-cliente'] })
  const cofre = cofreMem({ [CHAVE_PAGAMENTO]: ASAAS_P })
  const gw = []
  const sb = []
  const p = criarPagamentoObra({ raiz, cofre, emailDoDono: async () => 'ze@barbearia.com',
    apiPagamento: async (g, teste, m, c, chave, corpo) => { gw.push({ g, teste, m, c, corpo }); return { id: 'wh_1' } },
    apiSupabase: async (m, c, corpo) => { sb.push(corpo); return null } })
  await p.preparar('agenda', 'abcdefghijklmnopqrst', 'tk')
  const w = gw[0]
  assert.equal(w.c, '/v3/webhooks')
  assert.match(w.corpo.authToken, /^[A-Za-z0-9_-]{40,}$/)
  assert.equal(w.corpo.email, 'ze@barbearia.com')
  assert.deepEqual(w.corpo.events, EVENTOS.asaas)
  assert.equal(w.corpo.sendType, 'SEQUENTIALLY')
  const segredos = Object.fromEntries(sb[0].map((s) => [s.name, s.value]))
  assert.equal(segredos.PAGAMENTO_WEBHOOK_SEGREDO, w.corpo.authToken)
  assert.equal(segredos.PAGAMENTO_MODO, 'real')
  // trocou a chave (outro ambiente): cria o webhook de novo
  await cofre.guardar(CHAVE_PAGAMENTO, ASAAS_H)
  await p.preparar('agenda', 'abcdefghijklmnopqrst', 'tk')
  assert.equal(gw.length, 2)
  assert.equal(gw[1].teste, true)
})

test('preparar sem chave no cofre: erro próprio (o "Colocar no ar" espera)', async () => {
  const p = criarPagamentoObra({ raiz: obra().raiz, cofre: cofreMem(), apiSupabase: async () => null, apiPagamento: async () => ({}) })
  await assert.rejects(p.preparar('agenda', 'abcdefghijklmnopqrst', 'tk'), /pagamento-desligado/)
})
