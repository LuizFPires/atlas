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

// Revisão do agente desempenho (Luiz, 06/12/2026): ninguém media o sistema de verdade. Depois de publicar, o Atlas abre o
// endereço em tela de celular e mede quanto demora para abrir e quanto pesa.
test('medir a abertura: tempo até a página carregar, peso baixado e número de pedidos, em tela de celular', { skip: semNav }, async () => {
  const { medirAbertura } = require('./print-sistema.cjs')
  const peso = 'x'.repeat(50_000)
  const s = await new Promise((ok) => { const sv = http.createServer((q, r) => { if (q.url === '/app.js') { r.writeHead(200, { 'content-type': 'text/javascript' }); r.end(`window.p="${peso}"`) } else { r.writeHead(200, { 'content-type': 'text/html' }); r.end('<!doctype html><html><head><title>t</title><script src="/app.js"></script></head><body>oi</body></html>') } }).listen(0, '127.0.0.1', () => ok(sv)) })
  try {
    const r = await medirAbertura({ url: `http://127.0.0.1:${s.address().port}/` })
    assert.ok(r.ms > 0 && r.ms < 20_000, JSON.stringify(r))
    assert.ok(r.kb >= 45 && r.kb < 200, JSON.stringify(r))
    assert.ok(r.pedidos >= 2 && r.pedidos <= 3, JSON.stringify(r)) // a página, o script e, às vezes, o ícone que o navegador pede sozinho
    assert.equal(r.largura, 390)
  } finally { s.close() }
})

test('medir a abertura: endereço que não é http(s) é recusado antes de abrir qualquer coisa', async () => {
  const { medirAbertura } = require('./print-sistema.cjs')
  await assert.rejects(medirAbertura({ url: 'file:///etc/passwd' }), /endereco-invalido/)
})
