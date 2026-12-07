'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { criarVez, idDaObra, repoDoRemoto } = require('./vez.cjs')

const cofre = { ler: async () => JSON.stringify({ token: 'tok', email: 'ana@loja.com' }) }
function servidorFalso(respostas) {
  const chamadas = []
  const buscar = async (url, op) => {
    const rota = new URL(url).pathname.replace(/^.*\/nuvem\/vez\//, '')
    const corpo = JSON.parse(op.body)
    chamadas.push({ rota, corpo, dispositivo: op.headers['X-Atlas-Dispositivo'] })
    const r = typeof respostas[rota] === 'function' ? respostas[rota](corpo) : respostas[rota]
    if (r instanceof Error) throw r
    return { ok: true, status: 200, json: async () => r }
  }
  return { buscar, chamadas }
}
const base = (extra = {}) => ({ cofre, hashComputador: async () => 'a'.repeat(64), api: 'https://api.test/functions/v1/api', ligada: () => true, repoDe: () => 'Ana/Agenda-Barbearia', ...extra })

test('repoDoRemoto: endereços do GitHub viram dono/repositório; o resto não', () => {
  assert.equal(repoDoRemoto('https://github.com/ana/agenda.git'), 'ana/agenda')
  assert.equal(repoDoRemoto('git@github.com:ana/agenda.git'), 'ana/agenda')
  assert.equal(repoDoRemoto('https://github.com/ana/agenda'), 'ana/agenda')
  assert.equal(repoDoRemoto('https://gitlab.com/ana/agenda.git'), null)
  assert.equal(repoDoRemoto('https://github.com/ana/../x'), null)
  assert.equal(repoDoRemoto(''), null)
})

test('idDaObra: o mesmo número no computador e na nuvem, sem diferença de maiúsculas', () => {
  const id = idDaObra('Ana/Agenda-Barbearia')
  assert.match(id, /^g[0-9a-f]{32}$/)
  assert.equal(id, idDaObra('ana/agenda-barbearia'))
  assert.notEqual(id, idDaObra('ana/outra'))
})

test('nuvem desligada nesta licença: o computador sempre pode ligar e nem pergunta ao servidor', async () => {
  const s = servidorFalso({})
  const v = criarVez(base({ ligada: () => false, buscar: s.buscar }))
  assert.equal(v.podeLigar('agenda'), true)
  assert.deepEqual(await v.pedir('agenda'), { pega: true, com: 'computador', devolver: false })
  assert.equal(s.chamadas.length, 0)
})

test('obra sem repositório no GitHub ainda: não há nuvem possível, então pode ligar', async () => {
  const v = criarVez(base({ repoDe: () => null, buscar: servidorFalso({}).buscar }))
  assert.equal(v.podeLigar('agenda'), true)
})

test('com a nuvem ligada, só liga depois de pegar a vez; com a nuvem trabalhando, espera', async () => {
  let resposta = { pega: false, com: 'nuvem', devolver: true }
  const s = servidorFalso({ pegar: () => resposta })
  const v = criarVez(base({ buscar: s.buscar }))
  assert.equal(v.podeLigar('agenda'), false)
  assert.deepEqual(await v.pedir('agenda'), resposta)
  assert.equal(v.podeLigar('agenda'), false)
  assert.equal(v.estado('agenda').com, 'nuvem')
  resposta = { pega: true, com: 'computador', devolver: false }
  await v.pedir('agenda')
  assert.equal(v.podeLigar('agenda'), true)
  assert.deepEqual(s.chamadas[0].corpo, { email: 'ana@loja.com', computador_hash: 'a'.repeat(64), obra_id: idDaObra('ana/agenda-barbearia'), lugar: 'computador' })
  assert.equal(s.chamadas[0].dispositivo, 'tok')
})

test('a vez pega vale por pouco tempo sem batida (o computador pode ter dormido)', async () => {
  let t = Date.parse('2026-12-07T12:00:00Z')
  const v = criarVez(base({ buscar: servidorFalso({ pegar: { pega: true, com: 'computador', devolver: false } }).buscar, agora: () => new Date(t) }))
  await v.pedir('agenda')
  assert.equal(v.podeLigar('agenda'), true)
  t += 2 * 60_000 + 31_000
  assert.equal(v.podeLigar('agenda'), false)
})

test('sem internet ou servidor fora: o computador segue (a nuvem nunca pega a obra sem o servidor)', async () => {
  const v = criarVez(base({ buscar: servidorFalso({ pegar: new Error('rede') }).buscar }))
  assert.deepEqual(await v.pedir('agenda'), { pega: true, com: 'computador', devolver: false, semServidor: true })
  assert.equal(v.podeLigar('agenda'), true)
})

test('acompanhar: bate o ponto das obras rodando e para a que perdeu a vez', async () => {
  const s = servidorFalso({ bater: (c) => ({ com_a_obra: c.obra_id !== idDaObra('ana/perdida'), devolver: false }) })
  const paradas = []
  const v = criarVez(base({ buscar: s.buscar, repoDe: (p) => `ana/${p}` }))
  await v.bater(['agenda', 'perdida'], (p) => paradas.push(p))
  assert.deepEqual(paradas, ['perdida'])
  assert.equal(v.podeLigar('agenda'), true)
  assert.equal(v.podeLigar('perdida'), false)
})

test('batida sem servidor não para a obra', async () => {
  const paradas = []
  const v = criarVez(base({ buscar: servidorFalso({ bater: new Error('rede') }).buscar }))
  await v.bater(['agenda'], (p) => paradas.push(p))
  assert.deepEqual(paradas, [])
})

test('soltar avisa o servidor e esquece a vez guardada', async () => {
  const s = servidorFalso({ pegar: { pega: true, com: 'computador', devolver: false }, soltar: { ok: true } })
  const v = criarVez(base({ buscar: s.buscar }))
  await v.pedir('agenda')
  await v.soltar('agenda')
  assert.equal(s.chamadas.at(-1).rota, 'soltar')
  assert.equal(v.podeLigar('agenda'), false)
})

test('repoDaPasta: lê o origin do .git/config da obra (sem rodar git); sem .git ou sem GitHub: null', () => {
  const fs = require('node:fs'); const os = require('node:os'); const path = require('node:path')
  const { repoDaPasta } = require('./vez.cjs')
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-vez-git-'))
  assert.equal(repoDaPasta(d), null)
  fs.mkdirSync(path.join(d, '.git'))
  fs.writeFileSync(path.join(d, '.git', 'config'), '[core]\n\tbare = false\n[remote "upstream"]\n\turl = https://github.com/outro/x.git\n[remote "origin"]\n\turl = https://github.com/Ana/agenda.git\n\tfetch = +refs/heads/*:refs/remotes/origin/*\n')
  assert.equal(repoDaPasta(d), 'Ana/agenda')
  fs.writeFileSync(path.join(d, '.git', 'config'), '[remote "origin"]\n\turl = https://gitlab.com/ana/agenda.git\n')
  assert.equal(repoDaPasta(d), null)
})
