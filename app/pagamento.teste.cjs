// node --test app/pagamento.teste.cjs
'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { urlOficial, HOSTS_PAGAMENTO, HOSTS_OFICIAIS } = require('./seguro-puro.cjs')
const { ROTAS } = require('./adaptadores/servidor.cjs')

test('o app só abre no navegador a página de pagamento da Stripe e a fatura do Asaas', () => {
  assert.deepEqual([...HOSTS_PAGAMENTO], ['checkout.stripe.com', 'www.asaas.com'])
  assert.equal(urlOficial('https://www.asaas.com/i/abc123', HOSTS_PAGAMENTO), 'https://www.asaas.com/i/abc123')
  assert.equal(urlOficial('https://checkout.stripe.com/c/pay/cs_test_a1b2#fid', HOSTS_PAGAMENTO), 'https://checkout.stripe.com/c/pay/cs_test_a1b2#fid')
})

test('qualquer outro endereço é recusado, mesmo parecido', () => {
  for (const u of ['http://checkout.stripe.com/c/pay/x', 'https://checkout.stripe.com.golpe.test/pay', 'https://golpe.test/checkout.stripe.com', 'https://user:senha@checkout.stripe.com/x', 'https://checkout.stripe.com:8443/x', 'https://stripe.com/x', 'https://asaas.com.golpe.test/i/x', 'http://www.asaas.com/i/x', 'https://sandbox.asaas.com/i/x', 'javascript:alert(1)', 'file:///C:/x', '', null]) {
    assert.throws(() => urlOficial(u, HOSTS_PAGAMENTO), /host-nao-permitido|url-invalida/, String(u))
  }
})

test('a lista de pagamento não se mistura com a dos sites oficiais', () => {
  assert.ok(!HOSTS_OFICIAIS.includes('checkout.stripe.com'))
  assert.throws(() => urlOficial('https://github.com/x', HOSTS_PAGAMENTO), /host-nao-permitido/)
})

test('a ponte do servidor aceita as rotas do contador e da compra', () => {
  assert.ok(ROTAS.includes('/licenca/resumo'))
  assert.ok(ROTAS.includes('/licenca/cidade'))
  assert.ok(ROTAS.includes('/pagamento/checkout'))
  // 6 rotas da ativação/compra + 5 do celular (M33) + o aviso no celular (M41) + 4 dos apps prontos (M82) + o registro da obra (regra B) + 3 do envio para a prateleira + as travas das obras (01/12/2026) + o momento e o teste do celular (03/12/2026) + a atividade ao vivo (11/12/2026).
  // + o protótipo da obra para o celular (16/12/2026).
  // + as obras que existem no computador (17/12/2026).
  // + o retrato das obras para a saúde das obras no admin (18/12/2026).
  assert.equal(ROTAS.length, 29)
  assert.ok(ROTAS.includes('/status-obras/saude'))
  assert.ok(ROTAS.includes('/celular/atividade'))
  for (const r of ['/celular/momento', '/celular/teste', '/celular/prototipo']) assert.ok(ROTAS.includes(r))
  assert.ok(ROTAS.includes('/status-obras/travas'))
  assert.ok(ROTAS.includes('/obras/registrar'))
  for (const r of ['/apps-prontos/situacao', '/apps-prontos/pegar', '/apps-prontos/comprar', '/apps-prontos/entregar']) assert.ok(ROTAS.includes(r))
})
