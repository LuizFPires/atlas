// node --test app/adaptadores/ajuda-correcao.teste.cjs — ponta a ponta no computador (Luiz, 01/12/2026): "Pode corrigir" com a obra
// trabalhando -> fila -> a linha para -> o vigia aplica -> milestone "Correção pela Ajuda" -> o kit aponta para ele como o próximo.
'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { criarPosObra } = require('./posobra.cjs')
const { criarVigia } = require('./vigia.cjs')
const { criarDisparo } = require('./projeto-comum.cjs')
const { montarPlanMd } = require('./plan-md.cjs')
const { lerPlano } = require('../../.claude/hooks/plano.cjs')

test('correção pedida na Ajuda com a obra trabalhando entra sozinha quando a linha para, e vira o próximo milestone', async () => {
  const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-ajcor-'))
  const raiz = tmp()
  const dir = path.join(raiz, 'obra')
  fs.mkdirSync(path.join(dir, '.atlas'), { recursive: true })
  fs.writeFileSync(path.join(dir, 'PLAN.md'), montarPlanMd('Banco de imagens', [{ nome: 'Base', desc: 'x' }, { nome: 'Busca', desc: 'y' }]))
  fs.writeFileSync(path.join(dir, '.atlas', 'modo.json'), JSON.stringify({ versao: 1, modo: 'automatico' }))
  const linha = (estado, motivo) => fs.writeFileSync(path.join(dir, '.atlas', 'linha.json'), JSON.stringify({ estado, ...(motivo ? { motivo } : {}), desde: '2026-12-01T18:00:00Z', fimEm: '2026-12-01T19:00:00Z' }))
  linha('rodando')
  let rodando = true
  const religadas = []
  const construcao = { linha: { rodando: () => rodando, religar: (p) => { religadas.push(p); rodando = true; linha('rodando') }, ultimoFim: () => null } }
  const plano = { entendi: 'Você quer ver as miniaturas. Vou:', passos: ['Achar a causa', 'Corrigir', 'Testar'], minutos: 20 }
  const executar = async () => ({ codigo: 0, saida: JSON.stringify({ result: JSON.stringify(plano) }), erro: '' })
  const disparo = criarDisparo({ raiz, dadosApp: tmp(), claudeEstado: async () => ({ conectado: true }), executar, resolver: () => ({ cmd: 'x' }) })
  const posobra = criarPosObra({ raiz, disparo, construcao, licenca: { verificar: async () => ({ ok: true }) }, agora: () => new Date('2026-12-01T19:00:00Z') })
  const diario = []
  const vigia = criarVigia({ raiz, construcao, garantirKit: async () => {}, listar: async () => ['obra'], agora: () => new Date('2026-12-01T19:02:00Z'), diario: { registrar: (_d, l) => diario.push(l) },
    correcoes: { pendente: (p) => posobra.temFila(p), aplicar: (p) => posobra.aplicarFila(p) } })

  const pedido = { tipo: 'quebrou', texto: 'Pedido feito na Ajuda do Atlas.\nO cliente disse:\n- as miniaturas não aparecem', prints: [] }
  const p = await posobra.entender('obra', pedido)
  const r = await posobra.executar('obra', pedido, { ...p, correcao: true })
  assert.equal(r.naFila, true)

  await vigia.rodada() // ainda trabalhando: nada muda
  assert.equal(religadas.length, 0)
  assert.doesNotMatch(fs.readFileSync(path.join(dir, 'PLAN.md'), 'utf8'), /Correção pela Ajuda/)

  rodando = false; linha('parou', 'concluiu')
  await vigia.rodada()
  const plan = fs.readFileSync(path.join(dir, 'PLAN.md'), 'utf8')
  assert.match(plan, /## Milestone 3 — Correção pela Ajuda p001/)
  assert.deepEqual(religadas, ['obra'])
  assert.equal(posobra.temFila('obra'), false)
  assert.ok(diario.some((l) => /correção que você pediu na Ajuda/.test(l.texto)))
  assert.equal(lerPlano(dir).proximo, 3)
  const ped = fs.readFileSync(path.join(dir, 'posobra', 'pedidos', 'p001.md'), 'utf8')
  assert.match(ped, /as miniaturas não aparecem/)
  assert.match(ped, /nunca mande o cliente usar outro programa/)
})
