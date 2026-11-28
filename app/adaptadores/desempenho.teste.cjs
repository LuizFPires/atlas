'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { calcularDesempenho, PADRAO } = require('./desempenho.cjs')

const H = 3600_000
const T0 = Date.parse('2026-11-26T19:00:00-03:00')
const iso = (ms) => new Date(ms).toISOString()
const etapas = (feitas, pctAtual, total = 10) => Array.from({ length: total }, (_, i) => ({ n: i + 1, peso: 1, status: i < feitas ? 'concluido' : 'falta', pct: i < feitas ? 100 : i === feitas ? pctAtual : 0 }))
// Um turno a cada 10 min, de `de` até `ate`, gastando `porH` por hora.
const turnos = (de, ate, porH) => { const out = []; for (let t = de + 10 * 60_000; t <= ate; t += 10 * 60_000) out.push({ inicio: iso(t - 10 * 60_000), fim: iso(t), custoUsd: porH / 6, duracaoMs: 9 * 60_000 }); return out }
const base = (o = {}) => ({ inicio: iso(T0), previstoFim: iso(T0 + 20 * H), etapas: etapas(0, 0), consumo: [], pausas: [], plano: 'pro', agora: new Date(T0), ...o })

test('sem nada medido: orçamento e cota são estimativa inicial, e mesmo assim projeta término e pausas', () => {
  const d = calcularDesempenho(base())
  assert.equal(d.estimativaInicial, true)
  assert.equal(d.cotaAprendida, false)
  assert.equal(d.realizadoPct, 0)
  assert.ok(Date.parse(d.terminoProjetado) > T0)
  assert.ok(d.pausasPrevistas.length >= 1)
  assert.equal(d.serie.previsto[0].v, 0)
  assert.equal(d.serie.previsto[d.serie.previsto.length - 1].v, 100)
})

test('orçamento fixado na 1ª etapa entregue (vem guardado), consumo e previsto até agora em %', () => {
  const agora = T0 + 4 * H
  const d = calcularDesempenho(base({ agora: new Date(agora), etapas: etapas(2, 0), consumo: turnos(T0, agora, 5), orcamentoGuardado: 100 }))
  assert.equal(d.estimativaInicial, false)
  assert.equal(d.orcamento, 100)
  assert.ok(Math.abs(d.realizadoPct - 20) < 0.01) // gastou 20 de 100
  assert.ok(d.previstoAgoraPct > 0 && d.previstoAgoraPct < 20)
  assert.ok(Math.abs(d.ritmo) < 0.01) // 20% do físico com 20% do orçamento: no previsto
})

test('gastando mais do que o físico andou: ritmo positivo, mais pausas da cota e término projetado depois', () => {
  const agora = T0 + 4 * H
  const igual = calcularDesempenho(base({ agora: new Date(agora), etapas: etapas(2, 0), consumo: turnos(T0, agora, 5), orcamentoGuardado: 100 }))
  const caro = calcularDesempenho(base({ agora: new Date(agora), etapas: etapas(2, 0), consumo: turnos(T0, agora, 6), orcamentoGuardado: 100 }))
  assert.ok(caro.ritmo > 0.15)
  assert.ok(Date.parse(caro.terminoProjetado) > Date.parse(igual.terminoProjetado))
})

test('a cota é aprendida pelas pausas que já aconteceram (o que foi gasto na janela antes de parar)', () => {
  const agora = T0 + 9 * H
  const consumo = [...turnos(T0, T0 + 3 * H, 4), ...turnos(T0 + 5 * H, agora, 4)] // gastou 12 em 3 h e parou por cota
  const d = calcularDesempenho(base({ agora: new Date(agora), etapas: etapas(3, 50), consumo, pausas: [{ inicio: iso(T0 + 3 * H), fim: iso(T0 + 5 * H) }], orcamentoGuardado: 60 }))
  assert.equal(d.cotaAprendida, true)
  assert.ok(Math.abs(d.cota - 12) < 0.01)
  // faltam ~35,5 de consumo a 4/h, com 12 por janela de 5 h: várias pausas até o fim
  assert.ok(d.pausasPrevistas.length >= 2)
  assert.ok(Date.parse(d.pausasPrevistas[0].inicio) >= agora)
  assert.ok(d.pausasPrevistas.every((p) => Date.parse(p.fim) > Date.parse(p.inicio)))
})

test('Ultra (sem o limite de 5 h): nenhuma pausa prevista', () => {
  const agora = T0 + 4 * H
  const d = calcularDesempenho(base({ agora: new Date(agora), etapas: etapas(2, 0), consumo: turnos(T0, agora, 5), orcamentoGuardado: 100, plano: 'ultra' }))
  assert.equal(d.pausasPrevistas.length, 0)
  assert.equal(d.cota, null)
})

test('o Max tem 5 vezes a cota do Pro', () => {
  assert.equal(PADRAO.cota.max, PADRAO.cota.pro * 5)
})

test('obra parada agora pela cota: a projeção recomeça quando a janela renova', () => {
  const agora = T0 + 4 * H
  const d = calcularDesempenho(base({ agora: new Date(agora), etapas: etapas(2, 0), consumo: turnos(T0, T0 + 3 * H, 5), orcamentoGuardado: 100, pausas: [{ inicio: iso(T0 + 3 * H), fim: null }] }))
  assert.ok(Date.parse(d.pausasPrevistas[0].inicio) <= agora)
  assert.ok(Date.parse(d.pausasPrevistas[0].fim) >= T0 + 5 * H)
})

test('séries curtas para o gráfico (no máximo 200 pontos cada) e o realizado só cresce', () => {
  const agora = T0 + 60 * H
  const d = calcularDesempenho(base({ agora: new Date(agora), previstoFim: iso(T0 + 80 * H), etapas: etapas(5, 0), consumo: turnos(T0, agora, 1), orcamentoGuardado: 200, plano: 'ultra' }))
  assert.ok(d.serie.realizado.length <= 200)
  for (let i = 1; i < d.serie.realizado.length; i++) assert.ok(d.serie.realizado[i].v >= d.serie.realizado[i - 1].v)
})

test('o que foi gasto antes de a construção começar (protótipo, nome) não entra', () => {
  const d = calcularDesempenho(base({ agora: new Date(T0 + H), consumo: [{ fim: iso(T0 - H), custoUsd: 50, duracaoMs: 1 }], orcamentoGuardado: 100 }))
  assert.equal(d.realizadoPct, 0)
})

test('obra sem trabalhar (computador desligado ou Atlas fechado): o realizado segue reto até agora e o trecho parado é marcado', () => {
  const agora = T0 + 15 * H
  // trabalhou das 19h às 23h, ficou parada das 23h às 10h (sem pausa de cota), voltou 10h–10h... e agora são 10h.
  const consumo = turnos(T0, T0 + 4 * H, 5)
  const d = calcularDesempenho(base({ agora: new Date(agora), etapas: etapas(2, 0), consumo, orcamentoGuardado: 100 }))
  const ult = d.serie.realizado[d.serie.realizado.length - 1]
  assert.equal(Date.parse(ult.t), agora, 'a linha do realizado chega até agora')
  assert.equal(ult.v, d.realizadoPct, 'reta: sem gasto, sem subir')
  assert.equal(d.semTrabalho.length, 1)
  assert.equal(Date.parse(d.semTrabalho[0].inicio), T0 + 4 * H)
  assert.equal(Date.parse(d.semTrabalho[0].fim), agora)
  assert.equal(d.semTrabalho[0].ate_agora, true)
})

test('espera da cota não conta como "sem trabalho" (já tem a sua faixa)', () => {
  const agora = T0 + 9 * H
  const consumo = [...turnos(T0, T0 + 2 * H, 5), ...turnos(T0 + 7 * H, agora, 5)]
  const d = calcularDesempenho(base({ agora: new Date(agora), etapas: etapas(2, 0), consumo, orcamentoGuardado: 100, pausas: [{ inicio: iso(T0 + 2 * H), fim: iso(T0 + 7 * H) }] }))
  assert.deepEqual(d.semTrabalho, [])
})

test('etapas entregues ANTES de a medição começar não entram na conta (caso do Eduardo: nada de 7.006% nem +25.590%)', () => {
  const agora = T0 + 2 * H
  // 2 de 10 etapas já vieram prontas (entregues no começo, sem gasto medido); depois 1h40 de trabalho na 3ª, a 20%.
  const ets = etapas(2, 20).map((e) => (e.status === 'concluido' ? { ...e, antesDaObra: true } : e))
  const d = calcularDesempenho(base({ agora: new Date(agora), etapas: ets, consumo: turnos(T0 + 20 * 60_000, agora, 30) }))
  assert.equal(d.fixarOrcamento, null, 'não fixa orçamento com etapa que não foi medida')
  assert.equal(d.estimativaInicial, true)
  assert.ok(d.realizadoPct <= 80, `consumo plausível (${d.realizadoPct}%)`)
  assert.equal(d.ritmo, null, 'sem etapa medida, ainda não há ritmo')
  // a 3ª etapa entregue depois de medir: aí sim fixa, com o custo dela
  const ets2 = etapas(3, 0).map((e, i) => (i < 2 ? { ...e, antesDaObra: true } : e))
  const d2 = calcularDesempenho(base({ agora: new Date(agora), etapas: ets2, consumo: turnos(T0 + 20 * 60_000, agora, 30) }))
  assert.ok(d2.fixarOrcamento > 0)
  assert.ok(Math.abs(d2.ritmo) < 0.05, `ritmo no previsto com a própria medida (${d2.ritmo})`)
  assert.ok(d2.realizadoPct > 5 && d2.realizadoPct < 20, `consumo ~1/8 do orçamento (${d2.realizadoPct}%)`)
})

test('rodada longa: o gasto sobe ao longo do tempo em que ela trabalhou (rampa), sem degrau no fim', () => {
  const agora = T0 + 5 * H
  const consumo = [{ inicio: iso(T0 + H), fim: iso(T0 + 4 * H), custoUsd: 30, duracaoMs: 3 * H }]
  const d = calcularDesempenho(base({ agora: new Date(agora), etapas: etapas(1, 0), consumo, orcamentoGuardado: 100 }))
  const pts = d.serie.realizado.map((p) => [Date.parse(p.t), p.v])
  assert.deepEqual(pts.find(([t]) => t === T0 + H), [T0 + H, 0], 'começa a subir quando a rodada começou')
  assert.deepEqual(pts.find(([t]) => t === T0 + 4 * H), [T0 + 4 * H, 30])
  for (let i = 1; i < pts.length; i++) assert.ok(pts[i][0] >= pts[i - 1][0] && pts[i][1] >= pts[i - 1][1])
})

// Guilherme (28/11/2026): a obra estava pronta (23 de 23) e o Desempenho ainda parecia em andamento ("não está trabalhando agora").
test('obra concluída: diz quando terminou, sem término projetado no futuro, sem pausas previstas e sem "parada agora"', () => {
  const fim = T0 + 6 * H
  const agora = fim + 10 * H // o Atlas ficou aberto sem trabalho depois de terminar
  const d = calcularDesempenho(base({ agora: new Date(agora), etapas: etapas(10, 0), consumo: turnos(T0, fim, 5), orcamentoGuardado: 100 }))
  assert.equal(d.concluidaEm, iso(fim))
  assert.equal(d.terminoProjetado, iso(fim))
  assert.deepEqual(d.pausasPrevistas, [])
  assert.ok(!(d.semTrabalho || []).some((p) => p.ate_agora))
  assert.equal(d.fisicoPct, 100)
})

test('obra em andamento: não tem data de conclusão', () => {
  const agora = T0 + 4 * H
  const d = calcularDesempenho(base({ agora: new Date(agora), etapas: etapas(2, 0), consumo: turnos(T0, agora, 5), orcamentoGuardado: 100 }))
  assert.equal(d.concluidaEm, null)
})
