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
  assert.equal(pedidos[0].cabecalhos.Authorization, CHAVE)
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
