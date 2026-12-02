'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { criarModelo, RECOMENDADO } = require('./modelo.cjs')
const { criarDisparo } = require('./projeto-comum.cjs')

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-modelo-'))

test('modelo fixo (Luiz, 02/12/2026): sempre o Opus 5.5, o cliente não escolhe', () => {
  const m = criarModelo()
  assert.equal(RECOMENDADO, 'claude-opus-5-5')
  assert.equal(m.ler(), 'claude-opus-5-5')
  assert.deepEqual(m.args(), ['--model', 'claude-opus-5-5'])
  assert.equal(m.gravar, undefined, 'não há mais como trocar')
  assert.equal(m.lista, undefined)
})

test('escolha antiga guardada no computador (ex.: Haiku) é ignorada', () => {
  const pasta = tmp()
  fs.writeFileSync(path.join(pasta, 'modelo.json'), JSON.stringify({ versao: 1, modelo: 'claude-haiku-5-5' }))
  const m = criarModelo({ pasta })
  assert.equal(m.ler(), 'claude-opus-5-5')
  assert.deepEqual(m.argsDaLinha('max'), ['--model', 'claude-opus-5-5'])
})

test('o Claude do protótipo, do estilo e dos nomes roda no Opus', async () => {
  const raiz = tmp(); fs.mkdirSync(path.join(raiz, 'obra'))
  const chamadas = []
  const m = criarModelo()
  const d = criarDisparo({ raiz, dadosApp: tmp(), claudeEstado: async () => ({ conectado: true }), resolver: () => ({ cmd: 'x' }), modelo: () => m.args(),
    executar: async (args) => { chamadas.push(args); return { codigo: 0, saida: JSON.stringify({ result: '{}' }), erro: '' } } })
  await d.perguntar('obra', 'oi')
  const a = chamadas[0]
  assert.equal(a[a.indexOf('--model') + 1], 'claude-opus-5-5')
})

test('economia (Luiz, 24/11/2026): a construção da obra só usa o Opus no plano Max; no Pro (ou sem saber o plano), vai de Sonnet', () => {
  const m = criarModelo()
  assert.deepEqual(m.argsDaLinha('max'), ['--model', 'claude-opus-5-5'])
  assert.deepEqual(m.argsDaLinha('pro'), ['--model', 'claude-sonnet-5-5'])
  assert.deepEqual(m.argsDaLinha(null), ['--model', 'claude-sonnet-5-5'])
})
