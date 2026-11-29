'use strict'
const test = require('node:test')
const assert = require('node:assert')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { economizarWorkflow, economizarCi } = require('./ci-economia.cjs')

const LISTA = 'name: CI\non: [push, pull_request]\njobs:\n  testes:\n    runs-on: ubuntu-latest\n    steps:\n      - run: npm test\n'
const BLOCO = 'name: CI\non:\n  push:\n  pull_request:\njobs:\n  t:\n    runs-on: ubuntu-latest\n'

test('push em qualquer ramo + pull_request: push só na main e execução nova cancela a velha', () => {
  const t = economizarWorkflow(LISTA)
  assert.match(t, /on:\n {2}push:\n {4}branches: \[main, master\]\n {2}pull_request:/)
  assert.match(t, /concurrency:\n {2}group: \$\{\{ github.workflow \}\}-\$\{\{ github.ref \}\}\n {2}cancel-in-progress: true\n\njobs:/)
  const b = economizarWorkflow(BLOCO)
  assert.match(b, / {2}push:\n {4}branches: \[main, master\]\n {2}pull_request:/)
  assert.match(b, /cancel-in-progress: true/)
})

test('já econômico ou forma desconhecida: não mexe; rodar de novo não duplica', () => {
  const uma = economizarWorkflow(LISTA)
  assert.equal(economizarWorkflow(uma), uma)
  const escolhido = 'on:\n  push:\n    branches: [develop]\n  pull_request:\nconcurrency: x\njobs:\n  a: {}\n'
  assert.equal(economizarWorkflow(escolhido), escolhido)
  const agendado = 'on:\n  schedule:\n    - cron: "0 3 * * *"\njobs:\n  a: {}\n'
  assert.equal(economizarWorkflow(agendado), agendado)
})

test('na pasta da obra: ajusta os workflows conhecidos e diz quais', () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'ci-'))
  assert.deepEqual(economizarCi(d), [])
  fs.mkdirSync(path.join(d, '.github', 'workflows'), { recursive: true })
  fs.writeFileSync(path.join(d, '.github', 'workflows', 'ci.yml'), LISTA)
  fs.writeFileSync(path.join(d, '.github', 'workflows', 'outro.yml'), 'on:\n  workflow_dispatch:\njobs:\n  a: {}\n')
  assert.deepEqual(economizarCi(d), ['ci.yml'])
  assert.deepEqual(economizarCi(d), [])
})
