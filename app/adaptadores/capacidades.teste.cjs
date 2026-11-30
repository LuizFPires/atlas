// O que o sistema vai ter (quadros Cap*, aprovados pelo Luiz em 29/11/2026). node --test app/adaptadores/capacidades.teste.cjs
'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { CAPS, comDependencias, detectar, marcarEtapas, escolhaValida, linhaDoPlan, criarCapacidades } = require('./capacidades.cjs')

const obra = (arquivos) => {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'caps-'))
  fs.mkdirSync(path.join(raiz, 'barbearia'))
  for (const [n, t] of Object.entries(arquivos)) fs.writeFileSync(path.join(raiz, 'barbearia', n), t)
  return { raiz, cwd: path.join(raiz, 'barbearia') }
}

test('as quatro capacidades, na ordem do quadro, e o que cada uma exige', () => {
  assert.deepEqual(CAPS.map((c) => c.id), ['login-usuarios', 'notificacoes', 'pagamento-cliente', 'lgpd-basico'])
  assert.deepEqual(comDependencias(['pagamento-cliente']), ['login-usuarios', 'pagamento-cliente', 'lgpd-basico'])
  assert.deepEqual(comDependencias(['notificacoes', 'xyz']), ['notificacoes', 'lgpd-basico'])
  assert.deepEqual(comDependencias([]), ['lgpd-basico'], 'a privacidade vem sempre junto')
})

test('detectar: lê as telas e as regras aprovadas (entrada, avisos, pagamento) e as etapas', () => {
  const { cwd } = obra({ 'telas.md': '# Entrar\nO cliente faz login com e-mail e senha.\n# Agenda', 'regras.md': 'Mandar lembrete no dia anterior.' })
  assert.deepEqual(detectar(cwd, [{ nome: 'Agenda', desc: 'marcar horário' }]), ['login-usuarios', 'notificacoes', 'lgpd-basico'])
  const { cwd: c2 } = obra({ 'telas.md': 'Tela do caixa' })
  assert.deepEqual(detectar(c2, [{ nome: 'Pagamento do sinal', desc: 'Pix ou cartão ao marcar' }]), ['login-usuarios', 'pagamento-cliente', 'lgpd-basico'])
  const { cwd: c3 } = obra({ 'telas.md': 'Cardápio para ver' })
  assert.deepEqual(detectar(c3, [{ nome: 'Cardápio', desc: 'lista de pratos' }]), ['lgpd-basico'])
})

test('marcarEtapas: a etapa só de avisos ou só de pagamento leva a marca (o dono pode tirar a capacidade)', () => {
  const e = marcarEtapas([{ n: 'M1', nome: 'Base e login', desc: 'entrada' }, { n: 'M2', nome: 'Lembretes', desc: 'Aviso no celular um dia antes' }, { n: 'M3', nome: 'Pagamento do sinal', desc: 'Pix ou cartão' }])
  assert.deepEqual(e.map((x) => x.cap ?? null), [null, 'notificacoes', 'pagamento-cliente'])
})

test('escolhaValida: só ids conhecidos, com o que eles exigem; lixo cai fora', () => {
  assert.deepEqual(escolhaValida(['pagamento-cliente', '../x', 7]), ['login-usuarios', 'pagamento-cliente', 'lgpd-basico'])
  assert.deepEqual(escolhaValida('nada'), ['lgpd-basico'])
})

test('linha do PLAN: o que tem (com a skill) e o que ficou fora', () => {
  const l = linhaDoPlan(['login-usuarios', 'lgpd-basico'])
  assert.match(l, /^Capacidades \(o dono escolheu antes de começar\): Entrada das pessoas \(skill login-usuarios\), Privacidade \(LGPD\) \(skill lgpd-basico\)\. Fora desta obra: Avisos no celular, Pagamento online\.$/)
})

test('gravar e ler: .atlas/capacidades.json, só ids conhecidos', () => {
  const { raiz } = obra({})
  const c = criarCapacidades({ raiz })
  assert.equal(c.ler('barbearia'), null)
  c.gravar('barbearia', ['notificacoes', 'hack'])
  assert.deepEqual(c.ler('barbearia'), { tem: ['notificacoes', 'lgpd-basico'] })
  assert.throws(() => c.gravar('../fora', ['notificacoes']))
})
