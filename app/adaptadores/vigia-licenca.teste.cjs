// node --test app/adaptadores/vigia-licenca.teste.cjs
// Luiz, 04/12/2026 ("Sim para 3"): bloquear a licença ou desligar o computador em Minha conta só valia na PRÓXIMA vez que a obra
// começasse; uma obra já rodando seguia até parar sozinha. Agora o Atlas confere a licença enquanto a obra roda.
'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { criarVigiaLicenca } = require('./vigia-licenca.cjs')

function montar({ respostas, rodando = ['ponto'] }) {
  const paradas = []; const notas = []; let i = 0; let chamadas = 0
  const construcao = { trabalhando: () => rodando.filter((p) => !paradas.includes(p)), linha: { parar: (p) => { paradas.push(p) } } }
  const licenca = { verificar: async () => { chamadas++; const r = respostas[Math.min(i++, respostas.length - 1)]; if (r instanceof Error) throw r; return r } }
  const v = criarVigiaLicenca({ licenca, construcao, anotar: (p, t) => notas.push([p, t]) })
  return { v, paradas, notas, chamadas: () => chamadas }
}
const OK = { ok: true }; const NEGADO = { ok: false, motivo: 'negado' }; const SEM = { ok: false, motivo: 'sem-conexao' }

test('licença em dia: a obra segue', async () => {
  const m = montar({ respostas: [OK] })
  assert.equal(await m.v.conferir(), 'ok')
  assert.deepEqual(m.paradas, [])
})

test('sem obra rodando: nem pergunta ao servidor', async () => {
  const m = montar({ respostas: [NEGADO], rodando: [] })
  assert.equal(await m.v.conferir(), 'ocioso')
  assert.equal(m.chamadas(), 0)
})

test('licença negada DUAS vezes seguidas: para todas as obras rodando e escreve no diário, em palavras simples', async () => {
  const m = montar({ respostas: [NEGADO, NEGADO], rodando: ['ponto', 'agenda'] })
  assert.equal(await m.v.conferir(), 'conferir-de-novo') // uma negada só pode ser um soluço do servidor
  assert.deepEqual(m.paradas, [])
  assert.equal(await m.v.conferir(), 'parou')
  assert.deepEqual(m.paradas, ['ponto', 'agenda'])
  assert.equal(m.notas.length, 2)
  assert.match(m.notas[0][1], /A obra parou: o Atlas não conseguiu confirmar a sua licença neste computador/)
  assert.match(m.notas[0][1], /Minha conta/)
  assert.doesNotMatch(m.notas[0][1], /suporte|atendimento|token|servidor/i)
})

test('negada e depois em dia (soluço): não para e zera a contagem', async () => {
  const m = montar({ respostas: [NEGADO, OK, NEGADO] })
  await m.v.conferir(); assert.equal(await m.v.conferir(), 'ok'); assert.equal(await m.v.conferir(), 'conferir-de-novo')
  assert.deepEqual(m.paradas, [])
})

test('sem internet ou servidor fora do ar NUNCA para a obra (nem conta como negada)', async () => {
  const m = montar({ respostas: [NEGADO, SEM, { ok: false, motivo: 'indisponivel' }, new Error('x'), NEGADO] })
  assert.equal(await m.v.conferir(), 'conferir-de-novo')
  for (let i = 0; i < 3; i++) assert.equal(await m.v.conferir(), 'sem-resposta')
  assert.deepEqual(m.paradas, [])
  assert.equal(await m.v.conferir(), 'parou') // a segunda negada de verdade
})

test('main.cjs liga o vigia da licença, de tempos em tempos, e confere de novo logo depois de uma negada', () => {
  const main = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'main.cjs'), 'utf8')
  assert.match(main, /criarVigiaLicenca\(\{ licenca, construcao,/)
  assert.match(main, /LICENCA_NA_OBRA_MS = 20 \* 60_000/)
  assert.match(main, /'conferir-de-novo'\) setTimeout\(/)
  // nasce DEPOIS de quem ele usa (senão o Atlas nem abre)
  const eu = main.indexOf('criarVigiaLicenca({')
  for (const nome of ['const licenca = ', 'const construcao = ', 'const diario = ', 'const obras = ']) assert.ok(main.indexOf(nome) >= 0 && main.indexOf(nome) < eu, nome)
})

test('relógio do computador errado NUNCA para uma obra que já está rodando (auditoria de 15/12/2026)', async () => {
  const m = montar({ respostas: [{ ok: false, motivo: 'relogio' }] })
  for (let i = 0; i < 4; i++) assert.equal(await m.v.conferir(), 'sem-resposta')
  assert.deepEqual(m.paradas, [])
})
