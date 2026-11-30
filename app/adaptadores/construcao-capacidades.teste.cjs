// O que o sistema vai ter, no planejar e no começar da obra (quadros Cap*, 29/11/2026). node --test app/adaptadores/construcao-capacidades.teste.cjs
'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { criarConstrucao } = require('./construcao.cjs')
const { criarModo } = require('./modo.cjs')
const { validarPlanNovo } = require('./plan-md.cjs')

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-caps-'))
const RESPOSTA = JSON.stringify([{ n: 'M1', nome: 'Base e login', desc: 'Entrada do dono e dos clientes' }, { n: 'M2', nome: 'Agenda', desc: 'Marcar horário' }, { n: 'M3', nome: 'Lembretes', desc: 'Aviso no celular um dia antes' }])
function montar() {
  const raiz = tmp()
  fs.mkdirSync(path.join(raiz, 'obra'))
  fs.writeFileSync(path.join(raiz, 'obra', 'telas.md'), '# Entrar\nO cliente faz login.\n')
  const c = criarConstrucao({ raiz, home: tmp(), dadosApp: tmp(), modos: criarModo({ raiz }), claudeEstado: async () => ({ conectado: true }), resolver: () => ({ cmd: 'x' }),
    executar: async () => ({ codigo: 0, saida: JSON.stringify({ result: RESPOSTA }) }),
    iniciarFluxo: () => ({ parar: () => {}, fim: new Promise(() => {}) }) })
  return { raiz, c }
}

test('planejar: devolve o que o sistema vai ter (o que o Atlas viu) e marca a etapa só de avisos', async () => {
  const { c } = montar()
  const p = await c.planejar('obra', 'Barbearia')
  assert.deepEqual(p.capacidades, ['login-usuarios', 'notificacoes', 'lgpd-basico'])
  assert.deepEqual(p.etapas.map((e) => e.cap ?? null), [null, null, 'notificacoes'])
})

test('iniciar com a escolha do dono: a linha das capacidades no PLAN, a tarefa no 1º milestone e o registro da obra', async () => {
  const { raiz, c } = montar()
  const etapas = [{ n: 'M1', nome: 'Base e login', desc: 'Entrada' }, { n: 'M2', nome: 'Pagamento do sinal', desc: 'Pix ao marcar' }]
  await c.iniciar('obra', 'Barbearia', 'automatico', etapas, null, ['pagamento-cliente'])
  const md = fs.readFileSync(path.join(raiz, 'obra', 'PLAN.md'), 'utf8')
  assert.ok(validarPlanNovo(md).ok, JSON.stringify(validarPlanNovo(md)))
  assert.match(md, /^Capacidades \(o dono escolheu antes de começar\): Entrada das pessoas \(skill login-usuarios\), Pagamento online \(skill pagamento-cliente\), Privacidade \(LGPD\) \(skill lgpd-basico\)\. Fora desta obra: Avisos no celular\.$/m)
  const m1 = md.split('## Milestone 2')[0]
  assert.match(m1, /- \[ \] Capacidades: seguir as skills login-usuarios, pagamento-cliente, lgpd-basico/)
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(raiz, 'obra', '.atlas', 'capacidades.json'), 'utf8')).tem, ['login-usuarios', 'pagamento-cliente', 'lgpd-basico'])
})

test('iniciar sem a escolha (Atlas antigo): PLAN como antes, sem registro', async () => {
  const { raiz, c } = montar()
  await c.iniciar('obra', 'Barbearia', 'automatico', [{ n: 'M1', nome: 'Base', desc: 'x' }])
  assert.doesNotMatch(fs.readFileSync(path.join(raiz, 'obra', 'PLAN.md'), 'utf8'), /Capacidades/)
  assert.equal(fs.existsSync(path.join(raiz, 'obra', '.atlas', 'capacidades.json')), false)
})
