// node --test app/adaptadores/print-sistema.teste.cjs — prévia de verdade (Luiz, 02/12/2026): print da tela real e da mesma tela com as
// trocas da melhoria aplicadas, num navegador do computador. Pula se não houver Edge/Chrome.
'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const http = require('node:http')
const { acharNavegador, capturarTela } = require('./print-sistema.cjs')

const PAGINA = `<!doctype html><html><head><title>Banco de imagens</title><style>.mural{display:grid;grid-template-columns:repeat(3,120px);gap:8px}.q{height:120px;background:#ccc}</style></head><body>
<input placeholder="Buscar desenhos"><button onclick="document.getElementById('m').innerHTML='<div class=q data-nome=dog1></div><div class=q data-nome=dog2></div>'">Buscar</button>
<div id="m" class="mural"></div><script>window.x=1</script></body></html>`
function servidor() { return new Promise((ok) => { const s = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(PAGINA) }).listen(0, '127.0.0.1', () => ok(s)) }) }
const semNav = !acharNavegador() && 'sem Edge/Chrome neste computador'

test('antes: faz o passo do cliente, devolve o print e a cópia do HTML sem scripts', { skip: semNav }, async () => {
  const s = await servidor()
  try {
    const r = await capturarTela({ url: `http://127.0.0.1:${s.address().port}/`, passos: [{ escrever: { campo: 'Buscar desenhos', texto: 'cachorro' } }, { clicar: 'Buscar' }] })
    assert.ok(r.png.length > 1000)
    assert.equal(r.png.subarray(1, 4).toString(), 'PNG')
    assert.deepEqual(r.passos, [true, true])
    assert.match(r.html, /data-nome="dog1"/)
    assert.doesNotMatch(r.html, /<script|onclick/)
  } finally { s.close() }
})

test('depois: aplica as trocas da melhoria na tela real (sem script nem evento) e conta quantas entraram', { skip: semNav }, async () => {
  const s = await servidor()
  try {
    const r = await capturarTela({ url: `http://127.0.0.1:${s.address().port}/`, passos: [{ clicar: 'Buscar' }], trocas: [
      { seletor: '.q', modo: 'dentro', html: '<img alt="figura" style="width:100%;height:100%" src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" onerror="alert(1)">' },
      { modo: 'estilo', html: '.q{background:#fff}' },
    ] })
    assert.equal(r.trocasFeitas, 3)
    assert.match(r.html, /<img alt="figura"/)
    assert.doesNotMatch(r.html, /onerror/)
  } finally { s.close() }
})

test('endereço que não é http(s) é recusado antes de abrir qualquer coisa', async () => {
  await assert.rejects(capturarTela({ url: 'file:///etc/passwd' }), /endereco-invalido/)
})
