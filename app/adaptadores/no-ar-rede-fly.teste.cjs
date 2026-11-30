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
