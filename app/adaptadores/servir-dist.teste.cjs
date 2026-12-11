'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { criarServirDist } = require('./servir-dist.cjs')

// Luiz (10/12/2026 19h52): "Ver como ficou" abria dist/index.html como arquivo (file://) e a tela ficava branca,
// porque o sistema pede /assets/... a partir da raiz. Agora o Atlas serve a pasta num endereço local.
function montar() {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'servir-'))
  const dist = path.join(raiz, 'fio', 'dist')
  fs.mkdirSync(path.join(dist, 'assets'), { recursive: true })
  fs.writeFileSync(path.join(dist, 'index.html'), '<!doctype html><script type="module" src="/assets/app.js"></script>')
  fs.writeFileSync(path.join(dist, 'assets', 'app.js'), 'console.log(1)')
  fs.writeFileSync(path.join(raiz, 'fio', 'segredo.env'), 'X=1')
  return { raiz, servir: criarServirDist({ raiz }) }
}

test('serve a página e os /assets com o tipo certo, só em 127.0.0.1', async () => {
  const { servir } = montar()
  const url = await servir.abrir('fio')
  assert.match(url, /^http:\/\/127\.0\.0\.1:\d+\/$/)
  const html = await fetch(url)
  assert.equal(html.status, 200)
  assert.match(html.headers.get('content-type'), /text\/html/)
  const js = await fetch(new URL('/assets/app.js', url))
  assert.equal(js.status, 200)
  assert.match(js.headers.get('content-type'), /javascript/)
  servir.encerrar()
})

test('rota do sistema (ex.: /pedidos) devolve a página; arquivo que falta dá 404', async () => {
  const { servir } = montar()
  const url = await servir.abrir('fio')
  assert.match(await (await fetch(new URL('/pedidos/12', url))).text(), /assets\/app\.js/)
  assert.equal((await fetch(new URL('/assets/nao-existe.js', url))).status, 404)
  servir.encerrar()
})

test('nunca sai da pasta dist', async () => {
  const { servir } = montar()
  const url = await servir.abrir('fio')
  const r = await fetch(new URL('/..%2fsegredo.env', url))
  assert.ok(!(await r.text()).includes('X=1'))
  servir.encerrar()
})

test('a mesma obra reaproveita o mesmo endereço; sem dist ou pasta estranha não abre', async () => {
  const { servir } = montar()
  assert.equal(await servir.abrir('fio'), await servir.abrir('fio'))
  await assert.rejects(servir.abrir('outra'), /sem-teste/)
  await assert.rejects(servir.abrir('../x'), /./)
  servir.encerrar()
})
