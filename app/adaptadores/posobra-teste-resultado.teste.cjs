// O teste de uma mudança sempre termina com uma resposta na tela, e publicar não esbarra no teste (Luiz, FIO, 26/12/2026 11h24).
// node --test app/adaptadores/posobra-teste-resultado.teste.cjs
'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { criarPosObra, respostaDoTeste } = require('./posobra.cjs')

const FALA = 'Conferi o Milestone 16 ao vivo.\nO selo só pode ser visto no endereço no ar.\nTESTE: SO-NO-AR\nComo quer seguir?\nOPÇÃO 1: Publicar | x | ~1 min | ~1 mil tokens'
test('a resposta do fiscal vira texto simples, sem as opções e sem o código', () => {
  assert.deepEqual(respostaDoTeste(FALA), { resposta: 'Conferi o Milestone 16 ao vivo. O selo só pode ser visto no endereço no ar.', veredito: 'so-no-ar' })
  assert.deepEqual(respostaDoTeste('Funcionou.\n**TESTE: FUNCIONOU**'), { resposta: 'Funcionou.', veredito: 'funcionou' })
  assert.deepEqual(respostaDoTeste('Sem código'), { resposta: 'Sem código', veredito: null })
  assert.equal(respostaDoTeste('a '.repeat(900)).resposta.length <= 700, true)
  assert.deepEqual(respostaDoTeste(undefined), { resposta: '', veredito: null })
})

function montar({ abrir, vez, ped = {}, noAr = null } = {}) {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-res-'))
  fs.mkdirSync(path.join(raiz, 'obra', 'posobra'), { recursive: true }); fs.mkdirSync(path.join(raiz, 'obra', '.atlas'))
  fs.writeFileSync(path.join(raiz, 'obra', 'PLAN.md'), '# P\n')
  const arq = path.join(raiz, 'obra', 'posobra', 'historico.json')
  fs.writeFileSync(arq, JSON.stringify({ versao: 1, pedidos: [{ id: 'p001', nome: 'a', criadoEm: '2026-11-01T10:00:00.000Z', prontoEm: '2026-11-01T11:00:00.000Z', minutos: 20, status: 'para-conferir', milestone: 2, ...ped }] }))
  let t = Date.parse('2026-11-12T10:00:00Z'); let roda = false; let fim = null
  const ordem = []
  const construcao = { linha: { rodando: () => roda, parar: () => { ordem.push('parou'); roda = false }, religar: () => { ordem.push('fiscal'); roda = true }, ultimoFim: () => fim, garantirVez: async () => { ordem.push('vez'); return vez ? vez(arq) : { pega: true } } } }
  const p = criarPosObra({ raiz, disparo: {}, construcao, noAr, licenca: { verificar: async () => ({ ok: true }) }, agora: () => new Date(t += 1), esperar: () => new Promise((r) => setTimeout(r, 5)), abrirSistema: async () => { ordem.push('abriu'); return abrir ? abrir(arq) : { estado: 'abriu' } } })
  return { raiz, p, arq, ordem, terminar: (f) => { roda = false; fim = { estado: 'parou', fimEm: new Date(t += 1000).toISOString(), ...f } } }
}
const ler = (arq) => JSON.parse(fs.readFileSync(arq, 'utf8')).pedidos

test('a obra vem para este computador ANTES do teste, e o que o fiscal respondeu fica escrito na mudança', async () => {
  const m = montar({ ped: { testar: true } })
  await m.p.conferir('obra')
  assert.deepEqual(m.ordem, ['vez', 'abriu', 'fiscal'])
  m.terminar({ motivo: 'precisa-voce', fala: FALA })
  const [h] = await m.p.historico('obra')
  assert.equal(h.prova, 'abriu'); assert.equal(h.veredito, 'so-no-ar')
  assert.match(h.respostaTeste, /só pode ser visto no endereço no ar/)
})
test('o fiscal disse que quebrou: a mudança mostra erro, com a explicação', async () => {
  const m = montar({ ped: { testar: true } })
  await m.p.conferir('obra')
  m.terminar({ motivo: 'concluiu', fala: 'O botão não salva.\nTESTE: QUEBRADO' })
  const [h] = await m.p.historico('obra')
  assert.equal(h.prova, 'com-erro'); assert.equal(h.respostaTeste, 'O botão não salva.')
})
test('com a obra na nuvem o teste não some: diz que abriu e por que parou', async () => {
  const m = montar({ ped: { testar: true }, vez: async () => ({ pega: false, com: 'nuvem' }) })
  await m.p.conferir('obra')
  const [h] = await m.p.historico('obra')
  assert.equal(h.prova, 'abriu'); assert.equal(h.motivoTeste, 'obra-na-nuvem'); assert.ok(!m.ordem.includes('fiscal'))
})
test('o que mudou no histórico enquanto o sistema abria não é apagado', async () => {
  const m = montar({ ped: { testar: true }, abrir: (arq) => { const l = ler(arq); l.push({ id: 'p002', nome: 'b', criadoEm: '2026-11-12T10:00:00.000Z', status: 'em-andamento', milestone: 3 }); fs.writeFileSync(arq, JSON.stringify({ versao: 1, pedidos: l })); return { estado: 'abriu' } } })
  await m.p.conferir('obra')
  assert.deepEqual(ler(m.arq).map((x) => x.id), ['p001', 'p002'])
})
test('publicar enquanto o Atlas abre o sistema para testar: espera e publica (antes: "ja-rodando")', async () => {
  let soltar; const espera = new Promise((r) => { soltar = r })
  const publicou = []
  const m = montar({ ped: { testar: true }, abrir: async () => { await espera; return { estado: 'abriu' } }, noAr: { iniciar: async () => publicou.push(1), estado: () => ({ fase: 'noar' }) } })
  fs.writeFileSync(path.join(m.raiz, 'obra', '.atlas', 'no-ar.json'), JSON.stringify({ nome: 'x', endereco: 'https://x.vercel.app' }))
  const teste = m.p.conferir('obra')
  await new Promise((r) => setTimeout(r, 10))
  const pub = m.p.publicarAgora('obra')
  setTimeout(soltar, 20)
  assert.deepEqual(await pub, { ok: true }); await teste
  assert.equal(publicou.length, 1)
})
