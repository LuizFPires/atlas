// O lado que busca a obra no GitHub não apaga o que só ele sabe (Luiz, FIO, 26/12/2026 11h24). node --test app/adaptadores/juntar-estado.teste.cjs
'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { juntarHistorico, juntarLinhas, juntarNoAr } = require('./estado-obra.cjs')
const H = (...pedidos) => JSON.stringify({ versao: 1, pedidos })
const ler = (t) => JSON.parse(t).pedidos

test('o resultado do teste mais novo vale, venha de onde vier', () => {
  const aqui = H({ id: 'p010', status: 'para-conferir', conferencia: { em: '2026-12-26T14:22:00.000Z', abriu: 'abriu', turno: null } })
  const la = H({ id: 'p010', status: 'para-conferir' })
  assert.equal(ler(juntarHistorico(aqui, la))[0].conferencia.abriu, 'abriu', 'a cópia antiga do GitHub não apaga o resultado')
  const novo = H({ id: 'p010', status: 'para-conferir', conferencia: { em: '2026-12-26T15:00:00.000Z', abriu: 'com-erro', turno: 'terminou' } })
  assert.equal(ler(juntarHistorico(aqui, novo))[0].conferencia.abriu, 'com-erro')
})
test('um "testar" antigo guardado no GitHub não manda testar de novo o que já foi testado; o clique mais novo daqui fica', () => {
  const testado = { id: 'p012', status: 'para-conferir', conferencia: { em: '2026-12-26T14:23:00.000Z', abriu: 'abriu', turno: null } }
  const r = ler(juntarHistorico(H(testado), H({ id: 'p012', status: 'para-conferir', testar: true, testarEm: '2026-12-26T14:21:00.000Z' })))[0]
  assert.equal(r.testar, undefined); assert.equal(r.conferencia.abriu, 'abriu')
  const pedido = ler(juntarHistorico(H({ id: 'p012', status: 'para-conferir', testar: true, testarEm: '2026-12-26T14:30:00.000Z' }), H(testado)))[0]
  assert.equal(pedido.testar, true); assert.equal(pedido.conferencia, undefined)
})
test('a situação só anda para a frente, e nenhum pedido some', () => {
  const r = ler(juntarHistorico(H({ id: 'p001', status: 'no-ar' }, { id: 'p003', status: 'em-andamento' }), H({ id: 'p001', status: 'para-conferir', titulo: 'T' }, { id: 'p002', status: 'para-conferir' })))
  assert.deepEqual(r.map((x) => [x.id, x.status]), [['p001', 'no-ar'], ['p002', 'para-conferir'], ['p003', 'em-andamento']])
  assert.equal(r[0].titulo, 'T')
})
test('arquivo ilegível de um lado: vale o outro', () => {
  assert.equal(juntarHistorico('{', H({ id: 'p001' })), H({ id: 'p001' }))
  assert.equal(juntarHistorico(H({ id: 'p001' }), 'x'), H({ id: 'p001' }))
})
test('diário e consumo: junta as linhas dos dois lados, na ordem da hora e sem repetir', () => {
  const l = (em, t) => JSON.stringify({ em, t })
  const r = juntarLinhas(`${l('1', 'a')}\n${l('3', 'c')}\n`, `${l('1', 'a')}\n${l('2', 'b')}\n`)
  assert.equal(r, `${l('1', 'a')}\n${l('2', 'b')}\n${l('3', 'c')}\n`)
  assert.equal(juntarLinhas('', `${l('1', 'a')}\n`), `${l('1', 'a')}\n`)
})
test('o registro do que está no ar: vale a publicação mais nova', () => {
  const v = (q) => JSON.stringify({ quando: q })
  assert.equal(juntarNoAr(v('2026-12-26T10:00:00Z'), v('2026-12-25T10:00:00Z')), v('2026-12-26T10:00:00Z'))
  assert.equal(juntarNoAr(v('2026-12-24T10:00:00Z'), v('2026-12-25T10:00:00Z')), v('2026-12-25T10:00:00Z'))
})
