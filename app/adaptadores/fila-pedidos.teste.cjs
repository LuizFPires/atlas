'use strict'
// Luiz, 18/12/2026 19h27–19h29: os pedidos de mudança do protótipo NUNCA somem (sair da tela e voltar, fechar o Atlas) e entram numa
// fila: o cliente manda quantos quiser, sem travar, e o Atlas vai fazendo um depois do outro.
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { criarFilaPedidos } = require('./fila-pedidos.cjs')

const tmp = () => { const r = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-fila-')); fs.mkdirSync(path.join(r, 'zoe', 'prototipo'), { recursive: true }); return r }
const esperar = (cond, ms = 2000) => new Promise((ok, falha) => { const t0 = Date.now(); const v = () => (cond() ? ok() : Date.now() - t0 > ms ? falha(new Error('tempo')) : setTimeout(v, 5)); v() })
const controlado = () => {
  const chamadas = []
  const ajustar = (pasta, pedido, op) => new Promise((ok, falha) => chamadas.push({ pasta, pedido, tela: op && op.tela, ok, falha }))
  return { chamadas, ajustar }
}

test('pedir: guarda no disco na hora e começa sozinho; o seguinte espera NA FILA (sem travar quem pede)', async () => {
  const raiz = tmp()
  const c = controlado()
  const f = criarFilaPedidos({ raiz, ajustar: c.ajustar })
  await f.pedir('zoe', { tela: 'inicio', texto: 'cor verde', completo: 'P1' })
  const l = await f.pedir('zoe', { tela: 'agenda', texto: 'texto numa linha', completo: 'P2' })
  assert.deepEqual(l.pedidos.map((p) => [p.texto, p.estado]), [['cor verde', 'fazendo'], ['texto numa linha', 'fila']])
  assert.equal(c.chamadas.length, 1)
  assert.ok(fs.existsSync(path.join(raiz, 'zoe', 'prototipo', 'pedidos.json')))
  c.chamadas[0].ok({ resposta: 'feito', rapido: { tela: 'inicio' } })
  await esperar(() => c.chamadas.length === 2)
  const l2 = await f.lista('zoe')
  assert.deepEqual(l2.pedidos.map((p) => p.estado), ['pronto', 'fazendo'])
  assert.equal(l2.pedidos[0].resposta, 'feito')
  assert.ok(l2.pedidos[1].inicioEm)
})

test('pedidos da mesma tela que esperam juntos vão numa vez só (mais rápido)', async () => {
  const raiz = tmp()
  const c = controlado()
  const f = criarFilaPedidos({ raiz, ajustar: c.ajustar })
  await f.pedir('zoe', { tela: 'a', texto: '1', completo: 'P1' })
  await f.pedir('zoe', { tela: 'b', texto: '2', completo: 'P2' })
  await f.pedir('zoe', { tela: 'b', texto: '3', completo: 'P3' })
  c.chamadas[0].ok({})
  await esperar(() => c.chamadas.length === 2)
  assert.equal(c.chamadas[1].tela, 'b')
  assert.match(c.chamadas[1].pedido, /P2[\s\S]*P3/)
  assert.deepEqual((await f.lista('zoe')).pedidos.map((p) => p.estado), ['pronto', 'fazendo', 'fazendo'])
})

test('o Atlas fechou no meio: ao abrir de novo, o que estava fazendo volta para a fila e continua sozinho', async () => {
  const raiz = tmp()
  const c1 = controlado()
  await criarFilaPedidos({ raiz, ajustar: c1.ajustar }).pedir('zoe', { tela: 'a', texto: 'cor', completo: 'P1' })
  const c2 = controlado()
  const f2 = criarFilaPedidos({ raiz, ajustar: c2.ajustar })
  const l = await f2.lista('zoe')
  assert.equal(l.pedidos.length, 1)
  await esperar(() => c2.chamadas.length === 1)
  assert.equal(c2.chamadas[0].pedido, 'P1')
})

test('ocupado (desenho ou revisão na obra): volta para a fila e tenta de novo, sem virar erro', async () => {
  const raiz = tmp()
  let n = 0
  const f = criarFilaPedidos({ raiz, esperaOcupadoMs: 5, ajustar: async () => { if (n++ === 0) throw new Error('ocupado'); return { resposta: 'ok' } } })
  await f.pedir('zoe', { tela: 'a', texto: 'x', completo: 'P' })
  await esperar(() => n === 2)
  await esperar(() => true)
  await new Promise((r) => setTimeout(r, 20))
  assert.equal((await f.lista('zoe')).pedidos[0].estado, 'pronto')
})

test('erro de verdade: fica "não deu" com o código; "tentar de novo" põe de volta na fila; o próximo não espera', async () => {
  const raiz = tmp()
  let primeira = true
  const feitos = []
  const f = criarFilaPedidos({ raiz, ajustar: async (p, pedido) => { if (pedido === 'P1' && primeira) { primeira = false; throw new Error('telas-invalidas') } feitos.push(pedido); return {} } })
  await f.pedir('zoe', { tela: 'a', texto: '1', completo: 'P1' })
  await f.pedir('zoe', { tela: 'c', texto: '2', completo: 'P2' })
  await esperar(() => feitos.includes('P2'))
  const l = await f.lista('zoe')
  assert.equal(l.pedidos[0].estado, 'erro')
  assert.equal(l.pedidos[0].erro, 'telas-invalidas')
  await f.refazer('zoe', l.pedidos[0].id)
  await esperar(() => feitos.includes('P1'))
})

test('estimativa do tempo vem dos pedidos já feitos (para a barrinha); sem histórico, 90 s', async () => {
  const raiz = tmp()
  let t = 1_000_000
  const f = criarFilaPedidos({ raiz, agora: () => t, ajustar: async () => { t += 40_000; return {} } })
  assert.equal((await f.lista('zoe')).estimadoMs, 90_000)
  await f.pedir('zoe', { tela: 'a', texto: '1', completo: 'P1' })
  await esperar(() => true)
  await new Promise((r) => setTimeout(r, 20))
  assert.equal((await f.lista('zoe')).estimadoMs, 40_000)
})

test('dado de fora: pasta estranha recusa; texto longo é cortado; pedidos.json estragado começa vazio', async () => {
  const raiz = tmp()
  const f = criarFilaPedidos({ raiz, ajustar: async () => ({}) })
  await assert.rejects(() => f.pedir('../x', { tela: 'a', texto: 'x', completo: 'x' }))
  fs.writeFileSync(path.join(raiz, 'zoe', 'prototipo', 'pedidos.json'), '{estragado')
  assert.deepEqual((await f.lista('zoe')).pedidos, [])
  const l = await f.pedir('zoe', { tela: 'a', texto: 'y'.repeat(5000), completo: 'z' })
  assert.ok(l.pedidos[0].texto.length <= 500)
})

// Luiz, 19/12/2026 06h51: "está marcando como alterado, mas não mudou nada na tela". Quando o Claude devolve uma PERGUNTA
// (pedido vago), nada mudou: o pedido não pode virar PRONTO. Fica como "precisa de você", com a pergunta para a pessoa ler.
test('pedido que voltou com uma pergunta não fica PRONTO: vira "pedido-vago" com a pergunta', async () => {
  const raiz = tmp()
  const c = controlado()
  const f = criarFilaPedidos({ raiz, ajustar: c.ajustar })
  await f.pedir('zoe', { tela: 'a', texto: 'mova o e-mail', completo: 'P1' })
  c.chamadas[0].ok({ resposta: 'Qual e-mail?', pergunta: { texto: 'Qual e-mail?', opcoes: ['O de cima'] } })
  await esperar(() => { const l = JSON.parse(fs.readFileSync(path.join(raiz, 'zoe', 'prototipo', 'pedidos.json'), 'utf8')); return (Array.isArray(l) ? l : l.pedidos)[0].estado !== 'fazendo' })
  const l = await f.lista('zoe')
  assert.equal(l.pedidos[0].estado, 'erro')
  assert.equal(l.pedidos[0].erro, 'pedido-vago')
  assert.equal(l.pedidos[0].resposta, 'Qual e-mail?')
})
