'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { receitaDe, passosDaReceita, fazerReceita, gerarToken } = require('./receita-ocorrencia.cjs')
const { chavePagamentoDe } = require('./pagamento-obra.cjs')

// A parada real da obra do Eduardo (10/12/2026).
const EDUARDO = {
  id: 7, status: 'aberta', servico: 'Asaas',
  passos: [
    { titulo: 'Abra sandbox.asaas.com, crie sua conta de teste ou entre nela, vá em Integrações, gere a Chave de API e copie.' },
    { titulo: 'Abra vercel.com, entre no projeto orcamento-de-obra-app, vá em Settings e depois Environment Variables, e crie um item com o nome ASAAS_API_KEY, cole a chave no valor, marque Production e salve.' },
    { titulo: 'Invente uma senha com 40 letras e números, sem espaços, e crie do mesmo jeito um item com o nome ASAAS_WEBHOOK_TOKEN.' },
    { titulo: 'No Asaas, em Integrações e depois Webhooks, crie um com o endereço https://orcamento-de-obra-app.vercel.app/api/asaas/webhook, cole essa mesma senha no campo do token.' },
  ],
}
const CHAVE = `$aact_hmlg_${'A'.repeat(40)}`

test('reconhece a parada do Eduardo: Asaas de teste, as duas variáveis e o caminho do aviso', () => {
  assert.deepEqual(receitaDe(EDUARDO), {
    gateway: 'asaas', modo: 'teste', variavel: 'ASAAS_API_KEY',
    webhook: { caminho: '/api/asaas/webhook', variavelToken: 'ASAAS_WEBHOOK_TOKEN', siteDoTexto: 'https://orcamento-de-obra-app.vercel.app' },
  })
})

test('parada comum (sem gateway, ou sem Vercel, ou sem nome de variável) não vira receita', () => {
  assert.equal(receitaDe({ id: 1, status: 'aberta', servico: 'WhatsApp', passos: [{ titulo: 'Crie a chave e cole na Vercel em WHATSAPP_TOKEN' }] }), null)
  assert.equal(receitaDe({ id: 1, status: 'aberta', servico: 'Asaas', passos: [{ titulo: 'Pegue a chave e mande pelo e-mail' }] }), null)
  assert.equal(receitaDe({ id: 1, status: 'aberta', servico: 'Asaas', passos: [{ titulo: 'Coloque na Vercel' }] }), null)
})

test('nome de variável perigoso nunca é usado', () => {
  const r = receitaDe({ id: 1, status: 'aberta', servico: 'Stripe', passos: [{ titulo: 'Na Vercel crie VERCEL_TOKEN e NODE_OPTIONS com a chave sk_test_' }] })
  assert.equal(r, null)
})

test('os passos da pessoa são 3 e curtos; o último diz que o Atlas faz o resto', () => {
  const p = passosDaReceita(receitaDe(EDUARDO))
  assert.equal(p.length, 3)
  assert.match(p[0].titulo, /Asaas de teste/)
  assert.match(p[2].titulo, /O resto o Atlas faz sozinho/)
})

test('faz: chave e senha na Vercel, aviso cadastrado no Asaas com a mesma senha, no endereço do site da obra', async () => {
  const vercel = []; const api = []
  const nota = await fazerReceita(receitaDe(EDUARDO), 'orc', chavePagamentoDe(CHAVE), {
    porNaVercel: async (p, n, v) => { vercel.push([p, n, v]) },
    site: () => 'https://orcamento-de-obra-app.vercel.app',
    apiPagamento: async (...a) => { api.push(a); return { id: 'wh_1' } },
  })
  assert.deepEqual(vercel[0], ['orc', 'ASAAS_API_KEY', CHAVE])
  assert.equal(vercel[1][1], 'ASAAS_WEBHOOK_TOKEN')
  assert.match(vercel[1][2], /^[A-Za-z0-9]{40}$/)
  assert.equal(api[0][0], 'asaas'); assert.equal(api[0][1], true)
  assert.equal(api[0][5].url, 'https://orcamento-de-obra-app.vercel.app/api/asaas/webhook')
  assert.equal(api[0][5].authToken, vercel[1][2])
  assert.match(nota, /Resolvida pelo Atlas/)
  assert.ok(!nota.includes(CHAVE), 'a chave nunca vai para o livro')
})

test('chave de outro gateway não faz nada', async () => {
  let mexeu = false
  await assert.rejects(fazerReceita(receitaDe(EDUARDO), 'orc', chavePagamentoDe(`sk_test_${'a'.repeat(30)}`), { porNaVercel: async () => { mexeu = true }, site: () => null, apiPagamento: async () => ({}) }), /chave-de-outro-gateway/)
  assert.equal(mexeu, false)
})

test('sem endereço do site, não cadastra aviso em lugar nenhum', async () => {
  const r = receitaDe({ ...EDUARDO, passos: EDUARDO.passos.map((p) => ({ titulo: p.titulo.replace('https://orcamento-de-obra-app.vercel.app', 'o seu site') })) })
  await assert.rejects(fazerReceita(r, 'orc', chavePagamentoDe(CHAVE), { porNaVercel: async () => {}, site: () => null, apiPagamento: async () => ({}) }), /sem-endereco/)
})

test('senha do aviso: 40 letras e números', () => {
  assert.match(gerarToken(), /^[A-Za-z0-9]{40}$/)
})
