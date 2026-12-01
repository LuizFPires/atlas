'use strict'
const test = require('node:test')
const assert = require('node:assert')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { garantirSoMain, garantirFramework, usaVercel } = require('./vercel-so-main.cjs')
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

// Eduardo (01/12/2026): a publicação pelo GitHub falhou com 'Nenhum diretório de saída chamado "public"'. O projeto da Vercel
// estava como "Other" (sem framework), que procura a pasta public; o Vite grava em dist. O framework no vercel.json vale para
// toda publicação (pelo Atlas e pelo GitHub), qualquer que seja o ajuste do projeto na Vercel.
test('garantirFramework: obra Vite ganha framework "vite" no vercel.json; Next ganha "nextjs"', () => {
  const d = tmp()
  fs.writeFileSync(path.join(d, 'package.json'), JSON.stringify({ scripts: { build: 'tsc -b && vite build' }, devDependencies: { vite: '^6.0.0' } }))
  garantirSoMain(d, { criar: true })
  assert.equal(garantirFramework(d), 'definido')
  assert.equal(ler(d).framework, 'vite')
  assert.deepEqual(ler(d).git.deploymentEnabled, { '**': false, main: true, master: true })
  assert.equal(garantirFramework(d), 'ja-tinha')
  const n = tmp()
  fs.writeFileSync(path.join(n, 'package.json'), JSON.stringify({ dependencies: { next: '15.0.0', react: '19.0.0' } }))
  fs.writeFileSync(path.join(n, 'vercel.json'), '{}')
  assert.equal(garantirFramework(n), 'definido')
  assert.equal(ler(n).framework, 'nextjs')
})

test('garantirFramework: respeita o que a obra já escolheu e não inventa', () => {
  const d = tmp()
  fs.writeFileSync(path.join(d, 'package.json'), JSON.stringify({ devDependencies: { vite: '^6.0.0' } }))
  assert.equal(garantirFramework(d), 'sem-arquivo') // sem vercel.json não cria nada
  for (const cfg of [{ framework: null }, { outputDirectory: 'build' }, { builds: [] }, { framework: 'astro' }]) {
    fs.writeFileSync(path.join(d, 'vercel.json'), JSON.stringify(cfg))
    assert.equal(garantirFramework(d), 'ja-tinha', JSON.stringify(cfg))
    assert.deepEqual(ler(d), cfg)
  }
  const s = tmp()
  fs.writeFileSync(path.join(s, 'vercel.json'), '{}')
  assert.equal(garantirFramework(s), 'sem-framework') // sem package.json
  fs.writeFileSync(path.join(s, 'package.json'), JSON.stringify({ dependencies: { express: '4' } }))
  assert.equal(garantirFramework(s), 'sem-framework')
  fs.writeFileSync(path.join(s, 'package.json'), '{ quebrado')
  assert.equal(garantirFramework(s), 'sem-framework')
  fs.writeFileSync(path.join(s, 'vercel.json'), '{ quebrado')
  assert.equal(garantirFramework(s), 'invalido')
})
