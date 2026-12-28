'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { criarAgenteSucesso, MAX_POR_DIA } = require('./agente-sucesso.cjs')

function montar({ resposta = '{"travado":false}', contas = { github: { ligado: true }, hosp: { ligado: true }, supabase: { ligado: true } }, noAr = null, falha = null } = {}) {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'suc-')); const dadosApp = fs.mkdtempSync(path.join(os.tmpdir(), 'suc-d-'))
  const dir = path.join(raiz, 'loja'); fs.mkdirSync(path.join(dir, '.atlas'), { recursive: true })
  const pedidos = []; const diario = []
  const a = criarAgenteSucesso({ raiz, dadosApp, contas: async () => contas, noAr: () => noAr,
    diario: { ler: () => [{ em: '2026-12-27T22:27:08Z', texto: 'Colocar no ar começou.' }], registrar: (_d, x) => diario.push(x.texto) },
    disparo: { perguntar: async (pasta, pedido, op) => { pedidos.push({ pasta, pedido, op }); if (falha) throw new Error(falha); return resposta } } })
  return { a, dir, pedidos, diario }
}
const P = { sinal: 'espera-longa', tela: 'publicar', pasta: 'loja', texto: 'Pode fechar o Atlas. 0% DO TOTAL', acoes: ['abrir-publicar', 'conversar'] }

test('GitHub fora do computador (Igor, 27/12/2026): responde na hora, sem gastar o Claude', async () => {
  const m = montar({ contas: { github: { ligado: false } } })
  fs.writeFileSync(path.join(m.dir, '.atlas', 'esperando-vez.json'), '{}')
  fs.writeFileSync(path.join(m.dir, '.atlas', 'vigia.json'), JSON.stringify({ codigo: 'trazer-falhou', erro: 'x' }))
  const r = await m.a.investigar({ ...P, sinal: 'erro-parado', tela: 'obra', acoes: ['ligar-github', 'conversar'] })
  assert.equal(r.acao, 'ligar-github'); assert.match(r.texto, /Nada se perdeu/)
  const s = await m.a.investigar({ ...P, sinal: 'parado', tela: 'ligar-github', acoes: ['codigo-github', 'conversar'] })
  assert.equal(s.acao, 'codigo-github'); assert.equal(s.passos.length, 3)
  assert.equal(m.pedidos.length, 0)
  assert.equal(m.diario.length, 2)
})
test('publicação que não anda: o Claude recebe a tela e o estado conferido, e só vale ação oferecida', async () => {
  const m = montar({ noAr: { fase: 'rodando', nuvem: true, passos: [{ id: 'vistoria', estado: 'falta' }] }, resposta: '{"travado":true,"titulo":"A publicação ainda não começou","texto":"Nada se perdeu.","passos":["Deixe o Atlas aberto."],"acao":"formatar-disco"}' })
  const r = await m.a.investigar({ ...P, texto: 'Pode fechar. Código 33AF-C140 token: abcdef123456' })
  assert.deepEqual(r, { titulo: 'A publicação ainda não começou', texto: 'Nada se perdeu.', passos: ['Deixe o Atlas aberto.'], acao: 'conversar' })
  const { pedido, op } = m.pedidos[0]
  assert.match(pedido, /ainda NÃO começou/); assert.match(pedido, /Colocar no ar começou/)
  assert.doesNotMatch(pedido, /33AF-C140|abcdef123456/)
  assert.equal(op.tipo, 'sucesso')
})
test('não travou: silêncio. Promessa de gente ou de outro programa nunca chega à tela', async () => {
  const m = montar(); assert.equal(await m.a.investigar(P), null); assert.equal(m.diario.length, 0)
  const g = montar({ resposta: '{"travado":true,"titulo":"Fale conosco","texto":"Nossa equipe liga para você","acao":"conversar"}' })
  assert.equal((await g.a.investigar(P)).titulo, 'Quer ajuda com este passo?')
})
test('Claude fora da conta: leva a entrar de novo; sem cota ou resposta estragada: cala', async () => {
  const m = montar({ falha: 'claude-nao-logado' })
  assert.equal((await m.a.investigar({ ...P, acoes: ['entrar-claude', 'conversar'] })).acao, 'entrar-claude')
  assert.equal(await montar({ falha: 'claude-cota' }).a.investigar(P), null)
  assert.equal(await montar({ resposta: 'oi' }).a.investigar(P), null)
})
test('limite do dia, sinal desconhecido e pasta estranha', async () => {
  const m = montar()
  for (let i = 0; i < MAX_POR_DIA + 3; i++) await m.a.investigar(P)
  assert.equal(m.pedidos.length, MAX_POR_DIA)
  assert.equal(await montar().a.investigar({ ...P, sinal: 'x' }), null)
  const f = montar(); await f.a.investigar({ ...P, pasta: '../fora' }); assert.equal(f.pedidos[0].pasta, null)
})

test('o que o Atlas conferiu fica guardado, e "só o que ele tem certeza" não gasta o Claude', async () => {
  const m = montar(); await m.a.investigar(P)
  const r = await m.a.resumo()
  assert.equal(r.nivel, 'auto'); assert.equal(r.hoje, 1); assert.equal(r.historico.length, 1); assert.equal(r.historico[0].titulo, null)
  await m.a.mudarNivel('certezas'); await m.a.investigar(P)
  assert.equal(m.pedidos.length, 1); assert.equal((await m.a.resumo()).nivel, 'certezas')
  assert.equal((await m.a.mudarNivel('qualquer')).nivel, 'certezas')
})
