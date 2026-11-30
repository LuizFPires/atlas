// Mudança que pede uma conta nova (Fly.io, aprovado pelo Luiz em 29/11/2026): o "Entender" diz qual; o milestone ganha a tarefa
// fixa do robô. node --test app/adaptadores/posobra-contas.teste.cjs
'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { criarPosObra } = require('./posobra.cjs')
const { criarDisparo } = require('./projeto-comum.cjs')
const { montarPlanMd, validarPlanObra } = require('./plan-md.cjs')

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-pos-contas-'))
const PEDIDO = { tipo: 'mudar', texto: 'Mandar lembrete no WhatsApp todo dia às 8h', prints: [] }

function montar(resposta) {
  const raiz = tmp()
  fs.mkdirSync(path.join(raiz, 'obra'))
  fs.writeFileSync(path.join(raiz, 'obra', 'PLAN.md'), montarPlanMd('Barbearia', [{ nome: 'Base', desc: 'x' }]))
  const eventos = { claude: [] }
  const executar = async (args, o) => { eventos.claude.push({ args, o }); return { codigo: 0, saida: JSON.stringify({ result: JSON.stringify(resposta) }), erro: '' } }
  const disparo = criarDisparo({ raiz, dadosApp: tmp(), claudeEstado: async () => ({ conectado: true }), executar, resolver: () => ({ cmd: 'x' }) })
  const construcao = { linha: { rodando: () => false, religar: () => {}, ultimoFim: () => null } }
  return { raiz, eventos, p: criarPosObra({ raiz, disparo, construcao, licenca: { verificar: async () => ({ ok: true }) }, agora: () => new Date('2026-11-29T10:00:00Z') }) }
}

test('entender: o Claude é perguntado sobre conta nova e só "fly" passa (o resto é ignorado)', async () => {
  const { p, eventos } = montar({ entendi: 'Você quer lembretes. Vou:', passos: ['Criar o robô'], minutos: 40, contasNovas: ['fly', 'aws', 'rm -rf'] })
  const r = await p.entender('obra', PEDIDO)
  assert.deepEqual(r.contasNovas, ['fly'])
  assert.match(eventos.claude[0].o.entrada, /contasNovas/)
  assert.match(eventos.claude[0].o.entrada, /Fly\.io/)
})

test('entender: sem conta nova, o plano fica igual (sem contasNovas)', async () => {
  const { p } = montar({ entendi: 'Você quer mudar a cor. Vou:', passos: ['Trocar a cor'], minutos: 10, contasNovas: [] })
  const r = await p.entender('obra', PEDIDO)
  assert.equal('contasNovas' in r, false)
})

test('executar com o Fly.io: o milestone novo ganha a tarefa FIXA do robô (pasta robo/, uma máquina pequena)', async () => {
  const plano = { entendi: 'Você quer lembretes. Vou:', passos: ['Criar o robô'], minutos: 40, contasNovas: ['fly'] }
  const { p, raiz } = montar(plano)
  await p.executar('obra', PEDIDO, plano)
  const md = fs.readFileSync(path.join(raiz, 'obra', 'PLAN.md'), 'utf8')
  assert.ok(validarPlanObra(md).ok, JSON.stringify(validarPlanObra(md).erros))
  assert.match(md, /- \[ \] Robô: .*robo\/.*fly\.toml.*shared-cpu-1x.*256/)
  // sem o Fly.io no plano: nada de robô
  const outro = montar(plano)
  await outro.p.executar('obra', PEDIDO, { ...plano, contasNovas: [] })
  assert.doesNotMatch(fs.readFileSync(path.join(outro.raiz, 'obra', 'PLAN.md'), 'utf8'), /Robô:/)
})

// Avisos no celular (quadro AvisosPedir, aprovado em 29/11/2026): grátis, sem conta nova; o milestone segue o contrato da skill.
test('entender: o Claude diz quando a mudança manda aviso no celular (avisoCelular)', async () => {
  const { p, eventos } = montar({ entendi: 'Você quer lembrete. Vou:', passos: ['Perguntar quem quer'], minutos: 30, avisoCelular: true })
  const r = await p.entender('obra', PEDIDO)
  assert.equal(r.avisoCelular, true)
  assert.match(eventos.claude[0].o.entrada, /avisoCelular/)
  const sem = montar({ entendi: 'Você quer cor. Vou:', passos: ['Trocar'], minutos: 5, avisoCelular: 'sim' })
  assert.equal('avisoCelular' in (await sem.p.entender('obra', PEDIDO)), false)
})

test('executar com aviso no celular: o milestone ganha a tarefa FIXA que manda seguir o contrato da skill notificacoes', async () => {
  const plano = { entendi: 'Você quer lembrete. Vou:', passos: ['Perguntar quem quer'], minutos: 30, avisoCelular: true }
  const { p, raiz } = montar(plano)
  await p.executar('obra', PEDIDO, plano)
  const md = fs.readFileSync(path.join(raiz, 'obra', 'PLAN.md'), 'utf8')
  assert.ok(validarPlanObra(md).ok, JSON.stringify(validarPlanObra(md).erros))
  assert.match(md, /- \[ \] Avisos: .*skill notificacoes.*avisos-enviar/)
})
