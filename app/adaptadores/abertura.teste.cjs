// Luiz, 11/12/2026 09h53: ao abrir pelo ícone, o Atlas confere, baixa e instala a versão nova ANTES de abrir.
'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { atualizarAoAbrir } = require('./abertura.cjs')

function montar({ pronta = null, resultado = { estado: 'atual' }, demoraMs = 0, baixando = null } = {}) {
  let t = 0
  const telas = []; let fechou = false; let saiu = false; let pular = null
  let fim = null; const promessa = new Promise((r) => { fim = r })
  const atualizador = {
    pronta: () => pronta,
    verificarEBaixar: () => { setImmediate(() => {}); return promessa },
    andamento: () => (baixando ? baixando(t) : null),
    instalarAgora: (sair) => { sair(); return true },
  }
  const tela = { mostrar: (e) => telas.push(e), fechar: () => { fechou = true }, aoPular: (cb) => { pular = cb } }
  const esperar = async (ms) => { t += ms; if (t >= demoraMs && fim) { const f = fim; fim = null; f(resultado) } await new Promise((r) => setImmediate(r)) }
  return { atualizador, tela, esperar, agora: () => t, sair: () => { saiu = true }, telas, get fechou() { return fechou }, get saiu() { return saiu }, pular: () => pular && pular() }
}

test('versão nova já baixada: instala na hora e reabre (não abre a versão velha)', async () => {
  const m = montar({ pronta: { versao: '0.1.950' } })
  assert.equal(await atualizarAoAbrir(m), 'instalando')
  assert.equal(m.saiu, true)
  assert.deepEqual(m.telas.at(-1), { fase: 'instalando', versao: '0.1.950' })
})

test('sem versão nova: abre normal, sem tela de atualização', async () => {
  const m = montar({ resultado: { estado: 'atual' }, demoraMs: 600 })
  assert.equal(await atualizarAoAbrir(m), 'abrir')
  assert.equal(m.saiu, false)
  assert.equal(m.telas.length, 0)
})

test('servidor sem responder em 5 s (sem internet): abre normal', async () => {
  const m = montar({ demoraMs: 999_999 })
  assert.equal(await atualizarAoAbrir(m), 'abrir')
  assert.ok(m.agora() >= 5000 && m.agora() < 6000)
})

test('versão nova: mostra o download com a barra, instala e reabre', async () => {
  const m = montar({ resultado: { estado: 'baixada', versao: '0.1.950' }, demoraMs: 20_000, baixando: (t) => ({ versao: '0.1.950', baixados: Math.min(t, 20_000), total: 20_000 }) })
  assert.equal(await atualizarAoAbrir(m), 'instalando')
  assert.equal(m.saiu, true)
  assert.ok(m.telas.some((e) => e.fase === 'baixando' && e.pct > 0 && e.pct < 100))
  assert.equal(m.telas.some((e) => e.lenta), false)
})

test('download lento: depois de 1 minuto oferece abrir sem atualizar; a pessoa escolhe e o Atlas abre', async () => {
  const m = montar({ demoraMs: 10 * 60_000, baixando: (t) => ({ versao: '0.1.950', baixados: t, total: 10 * 60_000 }) })
  const r = atualizarAoAbrir({ ...m, esperar: async (ms) => { await m.esperar(ms); if (m.agora() >= 61_000) m.pular() } })
  assert.equal(await r, 'abrir')
  assert.ok(m.telas.some((e) => e.lenta === true))
  assert.equal(m.saiu, false)
  assert.equal(m.fechou, true)
})

test('erro no download: abre normal', async () => {
  const m = montar({ resultado: { estado: 'erro' }, demoraMs: 8000, baixando: (t) => (t < 8000 ? { versao: '0.1.950', baixados: t, total: 20_000 } : null) })
  assert.equal(await atualizarAoAbrir(m), 'abrir')
  assert.equal(m.fechou, true)
})
