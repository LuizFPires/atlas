'use strict'
const test = require('node:test')
const assert = require('node:assert')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { garantirSoMain, usaVercel } = require('./vercel-so-main.cjs')
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'vercel-'))
const ler = (d) => JSON.parse(fs.readFileSync(path.join(d, 'vercel.json'), 'utf8'))

test('obra sem vercel.json: só cria quando pedido, com main publicando e os ramos de trabalho não', () => {
  const d = tmp()
  assert.equal(garantirSoMain(d), 'sem-arquivo')
  assert.equal(fs.existsSync(path.join(d, 'vercel.json')), false)
  assert.equal(garantirSoMain(d, { criar: true }), 'criado')
  assert.deepEqual(ler(d).git.deploymentEnabled, { '**': false, main: true, master: true })
})

test('vercel.json do projeto: acrescenta a regra sem mexer no resto; regra do cliente vale; JSON quebrado não é tocado', () => {
  const d = tmp()
  fs.writeFileSync(path.join(d, 'vercel.json'), JSON.stringify({ outputDirectory: 'dist', git: { foo: 1 } }))
  assert.equal(garantirSoMain(d), 'ajustado')
  assert.deepEqual(ler(d), { outputDirectory: 'dist', git: { foo: 1, deploymentEnabled: { '**': false, main: true, master: true } } })
  assert.equal(garantirSoMain(d), 'ja-tinha')
  fs.writeFileSync(path.join(d, 'vercel.json'), JSON.stringify({ git: { deploymentEnabled: false } }))
  assert.equal(garantirSoMain(d), 'ja-tinha')
  fs.writeFileSync(path.join(d, 'vercel.json'), '{ quebrado')
  assert.equal(garantirSoMain(d), 'invalido')
  assert.equal(fs.readFileSync(path.join(d, 'vercel.json'), 'utf8'), '{ quebrado')
})

test('usaVercel: vercel.json ou a pasta .vercel ligada', () => {
  const d = tmp()
  assert.equal(usaVercel(d), false)
  fs.mkdirSync(path.join(d, '.vercel')); fs.writeFileSync(path.join(d, '.vercel', 'project.json'), '{}')
  assert.equal(usaVercel(d), true)
})
