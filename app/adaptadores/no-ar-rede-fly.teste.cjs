// A rede do Fly.io: SÓ api.machines.dev, caminho fixo, a chave só no cabeçalho. node --test app/adaptadores/no-ar-rede-fly.teste.cjs
'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { pedirApiFly, HOST_FLY } = require('./no-ar-rede.cjs')

const CHAVE = 'FlyV1 fm2_' + 'a'.repeat(60)

test('pedirApiFly: só api.machines.dev, a chave vai no cabeçalho e a resposta 2xx é JSON', async () => {
  const pedidos = []
  const enviar = async (o) => { pedidos.push(o); return { status: 200, corpo: '{"total_apps":0,"apps":[]}' } }
  assert.deepEqual(await pedirApiFly('GET', '/v1/apps?org_slug=personal', CHAVE, { enviar }), { total_apps: 0, apps: [] })
  assert.equal(HOST_FLY, 'api.machines.dev')
  assert.equal(pedidos[0].host, 'api.machines.dev')
  assert.equal(pedidos[0].caminho, '/v1/apps?org_slug=personal')
  assert.equal(pedidos[0].cabecalhos.Authorization, `Bearer ${CHAVE}`)
  assert.ok(!pedidos[0].caminho.includes('fm2_'))
  // chave sem o "FlyV1 " vai como Bearer
  await pedirApiFly('GET', '/v1/apps?org_slug=personal', 'fo1_' + 'b'.repeat(40), { enviar })
  assert.equal(pedidos[1].cabecalhos.Authorization, 'Bearer fo1_' + 'b'.repeat(40))
})

test('pedirApiFly: recusa outro caminho ou método, e 401 vira fly-401 sem a chave no erro', async () => {
  const enviar = async () => ({ status: 401, corpo: '{"error":"unauthorized"}' })
  await assert.rejects(pedirApiFly('DELETE', '/v1/apps/x', CHAVE, { enviar }), /metodo-invalido/)
  await assert.rejects(pedirApiFly('GET', '/v1/../segredo', CHAVE, { enviar }), /caminho-invalido/)
  await assert.rejects(pedirApiFly('GET', '/v1/apps?org_slug=personal', '', { enviar }), /sem-token/)
  await assert.rejects(pedirApiFly('GET', '/v1/apps?org_slug=personal', CHAVE, { enviar }), (e) => e.message === 'fly-401' && !JSON.stringify(e).includes('fm2_'))
})

test('chamarFuncao (avisos): SÓ https://<ref>.supabase.co/functions/v1/avisos-enviar, token no cabeçalho, nunca no endereço', async () => {
  const { chamarFuncao } = require('./no-ar-rede.cjs')
  const pedidos = []
  const enviar = async (o) => { pedidos.push(o); return { status: 200, corpo: '{"enviados":1}' } }
  const tk = 'c'.repeat(43)
  assert.deepEqual(await chamarFuncao('abcdefghijklmnopqrst', 'avisos-enviar', { teste: true }, tk, { enviar }), { enviados: 1 })
  assert.equal(pedidos[0].host, 'abcdefghijklmnopqrst.supabase.co')
  assert.equal(pedidos[0].caminho, '/functions/v1/avisos-enviar')
  assert.equal(pedidos[0].metodo, 'POST')
  assert.equal(pedidos[0].cabecalhos['x-atlas-cron'], tk)
  await assert.rejects(chamarFuncao('ABC', 'avisos-enviar', {}, tk, { enviar }), /caminho-invalido/)
  await assert.rejects(chamarFuncao('abcdefghijklmnopqrst', 'outra', {}, tk, { enviar }), /caminho-invalido/)
  await assert.rejects(chamarFuncao('abcdefghijklmnopqrst', 'avisos-enviar', {}, tk, { enviar: async () => ({ status: 500, corpo: '' }) }), /avisos-500/)
})

// Eduardo, 04/12/2026: criou a chave no painel do Fly.io ("Organization Token"), colou e o Atlas disse "O Fly.io não aceitou
// esta chave". A documentação do Fly.io manda a chave como "Bearer", com o começo "FlyV1 " junto; o Atlas mandava sem "Bearer".
test('pedirApiFly: a chave do painel (FlyV1 fm2_…) vai como "Bearer FlyV1 fm2_…", como o Fly.io pede', async () => {
  const vistos = []
  const enviar = async (o) => { vistos.push(o.cabecalhos.Authorization); return { status: 200, corpo: '{"apps":[]}' } }
  const painel = 'FlyV1 fm2_' + 'a'.repeat(40) + ',fm2_' + 'b'.repeat(40)
  await pedirApiFly('GET', '/v1/apps?org_slug=personal', painel, { enviar })
  assert.equal(vistos[0], `Bearer ${painel}`)
})

test('pedirApiFly: colou só o pedaço fm2_… (sem o "FlyV1 " do começo): o Atlas completa sozinho', async () => {
  const vistos = []
  const enviar = async (o) => { vistos.push(o.cabecalhos.Authorization); return { status: 200, corpo: '{"apps":[]}' } }
  await pedirApiFly('GET', '/v1/apps?org_slug=personal', 'fm2_' + 'a'.repeat(40), { enviar })
  assert.equal(vistos[0], 'Bearer FlyV1 fm2_' + 'a'.repeat(40))
})

test('pedirApiFly: se o Fly.io recusar do primeiro jeito, tenta o outro jeito antes de dizer que a chave é ruim', async () => {
  const vistos = []
  const painel = 'FlyV1 fm2_' + 'a'.repeat(40)
  const enviar = async (o) => { vistos.push(o.cabecalhos.Authorization); return o.cabecalhos.Authorization === painel ? { status: 200, corpo: '{"apps":[]}' } : { status: 401, corpo: '{"error":"x"}' } }
  assert.deepEqual(await pedirApiFly('GET', '/v1/apps?org_slug=personal', painel, { enviar }), { apps: [] })
  assert.deepEqual(vistos, [`Bearer ${painel}`, painel])
  // recusada dos dois jeitos: aí sim é 401, e a chave não aparece no erro
  await assert.rejects(pedirApiFly('GET', '/v1/apps?org_slug=personal', painel, { enviar: async () => ({ status: 401, corpo: '' }) }), (e) => e.message === 'fly-401' && !e.message.includes('fm2_'))
})

// Revisão das contas (Luiz, 21/12/2026 14h24): o "Já coloquei o cartão" era só um clique; agora o Atlas pergunta ao Fly.io.
test('cartaoFly: pergunta só "a organização pessoal tem cartão?" ao api.fly.io e devolve sim/não; resposta estranha = não sei (null)', async () => {
  const { cartaoFly } = require('./no-ar-rede.cjs')
  const pedidos = []
  const sim = async (o) => { pedidos.push(o); return { status: 200, corpo: '{"data":{"organization":{"isCreditCardSaved":true}}}' } }
  assert.equal(await cartaoFly(CHAVE, { enviar: sim }), true)
  assert.equal(pedidos[0].host, 'api.fly.io')
  assert.equal(pedidos[0].metodo, 'POST')
  assert.equal(pedidos[0].caminho, '/graphql')
  assert.deepEqual(pedidos[0].corpo, { query: 'query { organization(slug: "personal") { isCreditCardSaved } }' })
  assert.equal(pedidos[0].cabecalhos.Authorization, `Bearer ${CHAVE}`)
  assert.equal(await cartaoFly(CHAVE, { enviar: async () => ({ status: 200, corpo: '{"data":{"organization":{"isCreditCardSaved":false}}}' }) }), false)
  assert.equal(await cartaoFly(CHAVE, { enviar: async () => ({ status: 200, corpo: '{"errors":[{"message":"x"}]}' }) }), null)
  assert.equal(await cartaoFly(CHAVE, { enviar: async () => ({ status: 500, corpo: '' }) }), null)
  assert.equal(await cartaoFly(CHAVE, { enviar: async () => { throw new Error('ETIMEDOUT') } }), null)
})
