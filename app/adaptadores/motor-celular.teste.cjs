// Luiz (29/12/2026 11h45, print): "Está parado em 36%?". O motor do Atlas construía e a janela, congelada desde 11h12, não mandava
// notícia ao celular. Com a janela muda, quem avisa é o motor. node --test app/adaptadores/motor-celular.teste.cjs
'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { criarMotorCelular } = require('./motor-celular.cjs')

const MOMENTO = { nivel: 'trabalhando', titulo: 'Trabalhando', pasta: 'fio', ajuda: [], viva: { equipe: [], sinal: null, etapas: [], restante: null }, mudanca: { plano: null, noAr: 1, pedidos: [{ id: 'p040', nome: 'x', status: 'em-andamento', pct: 36 }] } }
function montar({ esperando = 0, falha = false } = {}) {
  let t = 1_000_000
  const ev = { posts: [], acordou: 0, avisos: 0 }
  let hist = [{ id: 'p041', nome: 'Prova', status: 'em-andamento', fila: 'agora', pct: 4 }, { id: 'p040', nome: 'Botões', status: 'para-conferir', prontoEm: '2026-12-29T14:31:00Z' }, { id: 'p039', nome: 'y', status: 'no-ar' }]
  const m = criarMotorCelular({
    agora: () => t,
    postar: async (rota, corpo) => { if (falha) throw new Error('sem-conexao'); ev.posts.push([rota, corpo]); return { status: 200, corpo: JSON.stringify({ pedidos: [], esperando }) } },
    historico: async () => hist, estado: async () => ({ agora: [{ sigla: 'PE', quem: 'Pedro', oque: 'Escrevendo', tom: 'a' }], sinal: '2026-12-29T14:45:00Z', etapas: [{ n: 1, nome: 'Base', feitas: 1, total: 1 }], restante: '1h' }),
    rodando: () => true, acordar: () => { ev.acordou++ }, avisar: () => { ev.avisos++ },
  })
  return { m, ev, passa: (s) => { t += s * 1000 }, historico: (h) => { hist = h } }
}
const rotas = (ev) => ev.posts.map(([r]) => r)

test('janela em dia: o motor não manda nada nem mexe nela', async () => {
  const { m, ev, passa } = montar()
  m.daJanela('/celular/sinal', {}); m.daJanela('/celular/momento', { obra_id: 'fio', momento: MOMENTO })
  passa(30); await m.rodada()
  assert.deepEqual([ev.posts.length, ev.acordou], [0, 0])
})
test('Atlas sem ativação (a janela nunca falou com o servidor): o motor fica quieto', async () => {
  const { m, ev, passa } = montar()
  passa(900); await m.rodada()
  assert.deepEqual([ev.posts.length, ev.acordou], [0, 0])
})
test('janela muda: primeiro tenta acordar; continuando muda, avisa que o computador está ligado, sem pegar pedido nenhum', async () => {
  const { m, ev, passa } = montar()
  m.daJanela('/celular/sinal', {})
  passa(50); await m.rodada()
  assert.deepEqual([ev.acordou, ev.posts.length], [1, 0])
  passa(30); await m.rodada()
  assert.deepEqual(ev.posts, [['/celular/sinal', { ocupado: null, vida: true }]])
})
test('janela muda: o andamento dos pedidos vai para o celular, guardando o resto do que a janela tinha mandado', async () => {
  const { m, ev, passa } = montar()
  m.daJanela('/celular/sinal', {}); m.daJanela('/celular/momento', { obra_id: 'c123', momento: MOMENTO })
  passa(90); await m.rodada()
  const [rota, corpo] = ev.posts.at(-1)
  assert.equal(rota, '/celular/momento'); assert.equal(corpo.obra_id, 'c123')
  assert.equal(corpo.momento.titulo, 'Trabalhando')
  assert.deepEqual(corpo.momento.mudanca.pedidos.map((x) => [x.id, x.status]), [['p041', 'em-andamento'], ['p040', 'para-conferir'], ['p039', 'no-ar']])
  assert.equal(corpo.momento.viva.equipe[0].quem, 'Pedro')
  // Nada mudou: não repete.
  passa(20); await m.rodada()
  assert.equal(rotas(ev).filter((r) => r === '/celular/momento').length, 1)
})
test('a janela voltou: o motor para na hora', async () => {
  const { m, ev, passa } = montar()
  m.daJanela('/celular/sinal', {}); passa(90); await m.rodada()
  const n = ev.posts.length
  m.daJanela('/celular/sinal', {}); passa(20); await m.rodada()
  assert.equal(ev.posts.length, n)
})
test('pedido do celular esperando e a janela não acorda: um aviso no computador, uma vez só', async () => {
  const { m, ev, passa } = montar({ esperando: 1 })
  m.daJanela('/celular/sinal', {})
  passa(90); await m.rodada(); assert.equal(ev.avisos, 0)
  passa(120); await m.rodada(); passa(20); await m.rodada()
  assert.equal(ev.avisos, 1)
})
test('sem internet ou obra que não abre: não derruba o Atlas e tenta de novo', async () => {
  const { m, passa } = montar({ falha: true })
  m.daJanela('/celular/sinal', {}); m.daJanela('/celular/momento', { obra_id: 'fio', momento: MOMENTO })
  passa(90); await m.rodada(); passa(20); await m.rodada()
})
test('andamento grande demais: tira os textos dos pedidos já no ar para caber', async () => {
  const { m, ev, passa, historico } = montar()
  historico([{ id: 'p041', nome: 'a', status: 'em-andamento', fila: 'agora' }, ...Array.from({ length: 8 }, (_, i) => ({ id: `p0${i}`, nome: 'b', status: 'no-ar', texto: 'x'.repeat(600), combinado: Array(5).fill('y'.repeat(200)) }))])
  m.daJanela('/celular/sinal', {}); m.daJanela('/celular/momento', { obra_id: 'fio', momento: { ...MOMENTO, ajuda: [{ texto: 'z'.repeat(18_000) }] } })
  passa(90); await m.rodada()
  const { momento } = ev.posts.at(-1)[1]
  assert.ok(Buffer.byteLength(JSON.stringify(momento)) <= 30_000)
  assert.equal(momento.mudanca.pedidos.length, 9)
})
