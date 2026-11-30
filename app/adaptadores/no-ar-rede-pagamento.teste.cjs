// A rede dos gateways de pagamento: SÓ os hosts e caminhos que o Atlas usa; a chave só no cabeçalho.
// node --test app/adaptadores/no-ar-rede-pagamento.teste.cjs
'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { pedirApiPagamento } = require('./no-ar-rede.cjs')

const ST = 'sk_test_' + 'a'.repeat(40)
const AS = '$aact_hmlg_' + 'b'.repeat(50)
const ok = (corpo = '{}') => async (o) => { ok.ultimo = o; return { status: 200, corpo } }

test('Stripe: api.stripe.com, Bearer, e o webhook vai como formulário (enabled_events[])', async () => {
  const enviar = ok('{"id":"we_1","secret":"whsec_x"}')
  assert.deepEqual(await pedirApiPagamento('stripe', true, 'POST', '/v1/webhook_endpoints', ST, { url: 'https://a.supabase.co/functions/v1/pagamento-webhook', enabled_events: ['a.b', 'c.d'], description: 'Atlas' }, { enviar }), { id: 'we_1', secret: 'whsec_x' })
  const o = ok.ultimo
  assert.equal(o.host, 'api.stripe.com')
  assert.equal(o.cabecalhos.Authorization, `Bearer ${ST}`)
  assert.equal(o.form, 'url=https%3A%2F%2Fa.supabase.co%2Ffunctions%2Fv1%2Fpagamento-webhook&enabled_events%5B%5D=a.b&enabled_events%5B%5D=c.d&description=Atlas')
  await pedirApiPagamento('stripe', false, 'GET', '/v1/balance', ST, null, { enviar })
  assert.equal(ok.ultimo.caminho, '/v1/balance')
})

test('Asaas: o ambiente da chave decide o host; a chave vai no cabeçalho access_token', async () => {
  const enviar = ok('{"data":[]}')
  await pedirApiPagamento('asaas', true, 'GET', '/v3/customers?limit=1', AS, null, { enviar })
  assert.equal(ok.ultimo.host, 'api-sandbox.asaas.com')
  assert.equal(ok.ultimo.cabecalhos.access_token, AS)
  await pedirApiPagamento('asaas', false, 'POST', '/v3/webhooks', AS, { name: 'x' }, { enviar })
  assert.equal(ok.ultimo.host, 'api.asaas.com')
  assert.deepEqual(ok.ultimo.corpo, { name: 'x' })
})

test('recusa outro gateway, caminho ou método; 401 vira pagamento-401 sem a chave no erro', async () => {
  const enviar = async () => ({ status: 401, corpo: '{"error":"x"}' })
  await assert.rejects(pedirApiPagamento('paypal', false, 'GET', '/v1/balance', ST, null, { enviar }), /gateway-invalido/)
  await assert.rejects(pedirApiPagamento('stripe', false, 'GET', '/v1/charges', ST, null, { enviar }), /caminho-invalido/)
  await assert.rejects(pedirApiPagamento('asaas', false, 'DELETE', '/v3/webhooks', AS, null, { enviar }), /caminho-invalido/)
  await assert.rejects(pedirApiPagamento('stripe', false, 'GET', '/v1/balance', ST, null, { enviar }), (e) => e.message === 'pagamento-401' && !JSON.stringify(e).includes('sk_test'))
})
