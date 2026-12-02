// Canal de teste (revisão geral, 02/12/2026): qual versão liberar para todos. node --test app/promover-versao.teste.cjs
'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { escolher, paraApagar } = require('../scripts/promover-versao.cjs')

const H = 3600_000
const agoraMs = Date.parse('2026-12-03T12:00:00Z')
const ha = (h) => new Date(agoraMs - h * H).toISOString()

test('libera a mais nova que já passou as horas de espera, mesmo com outras mais novas chegando toda hora', () => {
  const c = [{ versao: '0.1.10', publicadoEm: ha(5) }, { versao: '0.1.11', publicadoEm: ha(3.5) }, { versao: '0.1.12', publicadoEm: ha(1) }, { versao: '0.1.13', publicadoEm: ha(0.2) }]
  assert.equal(escolher(c, '0.1.9', { agoraMs, horas: 3 }), '0.1.11')
})

test('nada a liberar: nenhuma passou da espera, ou a liberada já é a mais nova', () => {
  assert.equal(escolher([{ versao: '0.1.12', publicadoEm: ha(1) }], '0.1.9', { agoraMs, horas: 3 }), null)
  assert.equal(escolher([{ versao: '0.1.9', publicadoEm: ha(9) }], '0.1.9', { agoraMs, horas: 3 }), null)
  assert.equal(escolher([{ versao: '0.1.8', publicadoEm: ha(9) }], '0.1.9', { agoraMs, horas: 3 }), null, 'nunca volta para uma mais velha')
})

test('"liberar agora" (correção urgente): ignora a espera', () => {
  assert.equal(escolher([{ versao: '0.1.12', publicadoEm: ha(0.1) }], '0.1.9', { agoraMs, horas: 3, jaAgora: true }), '0.1.12')
})

test('versão com nome estranho ou sem data é ignorada', () => {
  assert.equal(escolher([{ versao: '../x', publicadoEm: ha(9) }, { versao: '0.1.12' }], '0.1.9', { agoraMs, horas: 3 }), null)
})

test('limpeza: fica a liberada e as 10 mais novas', () => {
  const vs = Array.from({ length: 14 }, (_, i) => `0.1.${i + 1}`)
  const fora = paraApagar(vs, '0.1.2')
  assert.deepEqual(fora, ['0.1.4', '0.1.3', '0.1.1'])
})
