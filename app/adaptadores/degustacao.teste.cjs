const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { criarDegustacao, dadosValidos, telasMarcadasDoJson, ipDaRede, montarIndex } = require('./degustacao.cjs')

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'degustacao-'))
const TELAS = [
  { id: 'agenda', nome: 'Agenda', aparelho: 'celular', html: '<div><h1>Agenda</h1><ul><li>Carlos</li><li>Marina</li></ul><a href="#tela-novo">Novo</a></div>' },
  { id: 'novo', nome: 'Novo horário', aparelho: 'celular', html: '<form><input><button>Salvar</button></form>' },
  { id: 'painel', nome: 'Painel', aparelho: 'computador', html: '<div>Painel</div>' },
]

function montar({ marcar = (ids) => ({ telas: ids.map((id) => ({ id, html: `<div data-marcada="${id}"></div>` })) }) } = {}) {
  const raiz = tmp()
  fs.mkdirSync(path.join(raiz, 'obra'))
  const pedidos = []
  const disparo = {
    async perguntar(pasta, pedido, o) {
      pedidos.push({ pedido, o })
      if (o.tipo === 'teste grátis · dados') return JSON.stringify({ colecoes: { horarios: [{ nome: 'Carlos', hora: '09:00' }] } })
      const ids = [...pedido.matchAll(/=== tela ([a-z0-9-]+) /g)].map((m) => m[1])
      return JSON.stringify(marcar(ids))
    },
  }
  const d = criarDegustacao({ raiz, disparo, telasAtuais: async () => TELAS, nomeDaObra: () => 'Agenda do Zé', rede: () => ({ wifi: [{ family: 'IPv4', internal: false, address: '192.168.0.12' }] }) })
  return { raiz, d, pedidos }
}

test('construir: o sisteminha nasce em degustacao/ (sem PLAN.md), com o motor, as telas marcadas e os dados de exemplo', async () => {
  const { raiz, d, pedidos } = montar()
  assert.deepEqual(await d.estado('obra'), { fase: 'nada' })
  const r = await d.construir('obra')
  assert.equal(r.fase, 'pronto')
  const pasta = path.join(raiz, 'obra', 'degustacao')
  const index = fs.readFileSync(path.join(pasta, 'index.html'), 'utf8')
  assert.match(index, /<section class="atlas-tela" id="tela-agenda" data-aparelho="celular"/)
  assert.match(index, /data-marcada="painel"/)
  assert.match(index, /<script src="atlas-teste.js"><\/script>/)
  assert.ok(fs.existsSync(path.join(pasta, 'atlas-teste.js')))
  assert.equal(JSON.parse(fs.readFileSync(path.join(pasta, 'dados.json'), 'utf8')).colecoes.horarios[0].nome, 'Carlos')
  assert.equal(fs.existsSync(path.join(raiz, 'obra', 'PLAN.md')), false, 'a obra continua parada em Ligar as contas')
  assert.ok(pedidos.every((p) => p.o.ferramentas === false), 'o Claude só responde; quem grava é o Atlas')
  assert.equal((await d.estado('obra')).fase, 'pronto')
})

test('tela que volta torta ou com script fica como no protótipo (navegável), sem derrubar o teste', async () => {
  const { raiz, d } = montar({ marcar: (ids) => ({ telas: ids.map((id) => ({ id, html: id === 'novo' ? '<script>alert(1)</script>' : `<p>${id}</p>` })) }) })
  await d.construir('obra')
  const index = fs.readFileSync(path.join(raiz, 'obra', 'degustacao', 'index.html'), 'utf8')
  assert.ok(!index.includes('alert(1)'))
  assert.match(index, /<form><input><button>Salvar<\/button><\/form>/)
  const telas = (await d.estado('obra')).telas
  assert.deepEqual(telas.map((t) => [t.id, t.funciona]), [['agenda', true], ['novo', false], ['painel', true]])
})

test('refazer o teste não apaga o que a pessoa digitou', async () => {
  const { raiz, d } = montar()
  await d.construir('obra')
  const arq = path.join(raiz, 'obra', 'degustacao', 'dados.json')
  fs.writeFileSync(arq, JSON.stringify({ colecoes: { horarios: [{ id: 'x1', nome: 'Pedro' }] } }))
  await d.construir('obra')
  assert.equal(JSON.parse(fs.readFileSync(arq, 'utf8')).colecoes.horarios[0].nome, 'Pedro')
})

test('servidor do teste: só com o código, entrega a página, guarda os dados e recusa dado torto; fechar desliga', async () => {
  const { raiz, d } = montar()
  await d.construir('obra')
  const e = await d.abrir('obra')
  assert.match(e.local, /^http:\/\/127\.0\.0\.1:\d+\/[0-9a-f]{32}\/$/)
  assert.match(e.rede, /^http:\/\/192\.168\.0\.12:\d+\/[0-9a-f]{32}\/$/)
  const pagina = await fetch(e.local)
  assert.equal(pagina.status, 200)
  assert.match(pagina.headers.get('content-security-policy'), /script-src 'self'/)
  assert.match(await pagina.text(), /Agenda do Zé · teste grátis/)
  const porta = new URL(e.local).port
  assert.equal((await fetch(`http://127.0.0.1:${porta}/outro-codigo/`)).status, 404)
  assert.equal((await fetch(`${e.local}../degustacao/dados.json`)).status, 404)
  const put = await fetch(`${e.local}dados`, { method: 'PUT', body: JSON.stringify({ colecoes: { horarios: [{ id: 'abc', nome: 'Ana', '<x>': 'y', obj: { a: 1 } }] } }) })
  assert.equal(put.status, 204)
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(raiz, 'obra', 'degustacao', 'dados.json'), 'utf8')), { colecoes: { horarios: [{ id: 'abc', nome: 'Ana' }] } })
  assert.equal((await fetch(`${e.local}dados`, { method: 'PUT', body: '{torto' })).status, 400)
  assert.equal((await (await fetch(`${e.local}dados`)).json()).colecoes.horarios[0].nome, 'Ana')
  await d.fechar()
  await assert.rejects(fetch(e.local))
})

test('abrir antes de construir: teste-nao-pronto', async () => {
  const { d } = montar()
  await assert.rejects(d.abrir('obra'), /teste-nao-pronto/)
})

test('peças puras: dados, telas marcadas, rede e página', () => {
  assert.equal(dadosValidos(null), null)
  assert.equal(dadosValidos({ colecoes: [] }), null)
  const d = dadosValidos({ colecoes: { 'Com Espaço': [{}], ok: [{ id: 'a', n: 1, b: true, x: null }, { id: 'a', n: 2 }] } })
  assert.deepEqual(Object.keys(d.colecoes), ['ok'])
  assert.equal(d.colecoes.ok[0].n, '1')
  assert.notEqual(d.colecoes.ok[1].id, 'a', 'id repetido ganha outro')
  assert.deepEqual([...telasMarcadasDoJson({ telas: [{ id: 'a', html: '<p>' }, { id: 'b', html: '<iframe>' }, { id: 'z', html: '<p>' }] }, ['a', 'b']).keys()], ['a'])
  assert.equal(ipDaRede({ lo: [{ family: 'IPv4', internal: true, address: '127.0.0.1' }] }), null)
  assert.equal(ipDaRede({ a: [{ family: 'IPv4', internal: false, address: '8.8.8.8' }], b: [{ family: 'IPv4', internal: false, address: '10.0.0.5' }] }), '10.0.0.5')
  assert.match(montarIndex({ nome: '<b>X</b>', telas: [] }), /&lt;b&gt;X&lt;\/b&gt; · teste grátis/)
})
