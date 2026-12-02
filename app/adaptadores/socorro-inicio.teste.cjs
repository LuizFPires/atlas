// node --test app/adaptadores/socorro-inicio.teste.cjs — o Atlas se conserta sozinho quando quebra ao abrir.
// Caso do Matheus (02/12/2026): uma versão com erro parava antes da atualização automática começar, e o cliente tinha de
// baixar o instalador de novo. Agora a atualização é a primeira coisa que liga, e um erro ao abrir busca a versão corrigida.
'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { criarSocorro } = require('./socorro-inicio.cjs')

function atualizadorFalso({ temNova = true } = {}) {
  const ev = { conferiu: 0, instalou: 0 }
  let baixada = false
  return {
    ev,
    async verificarEBaixar() { ev.conferiu++; if (temNova) baixada = true; return { estado: temNova ? 'pronta' : 'atual' } },
    pronta: () => (baixada ? { versao: '9.9.9' } : null),
    instalarAgora(sair) { if (!baixada) return false; ev.instalou++; sair(); return true },
  }
}

test('erro ao abrir: busca a versão nova e instala na hora (fecha e o instalador reabre)', async () => {
  const at = atualizadorFalso()
  let saiu = 0; const avisos = []
  const s = criarSocorro({ atualizador: at, sair: () => { saiu++ }, avisar: (t) => avisos.push(t) })
  assert.equal(await s.falhou(new Error('criarNavegador is not a function')), 'instalando')
  assert.equal(at.ev.instalou, 1); assert.equal(saiu, 1)
  assert.equal(avisos.length, 0) // instalou: não precisa assustar ninguém
})

test('erro ao abrir sem versão nova: mostra o erro em português e fecha', async () => {
  const at = atualizadorFalso({ temNova: false })
  let saiu = 0; const avisos = []
  const s = criarSocorro({ atualizador: at, sair: () => { saiu++ }, avisar: (t, d) => avisos.push([t, d]) })
  assert.equal(await s.falhou(new Error('boom')), 'sem-correcao')
  assert.equal(saiu, 1)
  assert.match(avisos[0][0], /não conseguiu abrir/)
  assert.match(avisos[0][1], /boom/)
})

test('depois que abriu: o socorro não age (o erro segue o caminho normal)', async () => {
  const at = atualizadorFalso()
  const s = criarSocorro({ atualizador: at, sair: () => { throw new Error('não devia sair') }, avisar: () => {} })
  s.inicioOk()
  assert.equal(s.abrindo(), false)
  assert.equal(await s.falhou(new Error('x')), 'ignorado')
  assert.equal(at.ev.conferiu, 0)
})

test('dois erros seguidos ao abrir: busca a correção uma vez só', async () => {
  const at = atualizadorFalso({ temNova: false })
  const s = criarSocorro({ atualizador: at, sair: () => {}, avisar: () => {} })
  const [a, b] = await Promise.all([s.falhou(new Error('1')), s.falhou(new Error('2'))])
  assert.deepEqual([a, b].sort(), ['ja-tratando', 'sem-correcao'])
  assert.equal(at.ev.conferiu, 1)
})

test('conferência que trava ou quebra não prende o Atlas: mostra o erro e fecha', async () => {
  const at = { async verificarEBaixar() { throw new Error('sem internet') }, pronta: () => null, instalarAgora: () => false }
  let saiu = 0
  const s = criarSocorro({ atualizador: at, sair: () => { saiu++ }, avisar: () => {} })
  assert.equal(await s.falhou(new Error('x')), 'sem-correcao')
  assert.equal(saiu, 1)
  const lento = { verificarEBaixar: () => new Promise(() => {}), pronta: () => null, instalarAgora: () => false }
  const s2 = criarSocorro({ atualizador: lento, sair: () => { saiu++ }, avisar: () => {}, limiteMs: 20 })
  assert.equal(await s2.falhou(new Error('x')), 'sem-correcao')
  assert.equal(saiu, 2)
})
