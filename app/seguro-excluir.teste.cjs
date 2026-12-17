// Luiz (17/12/2026 13h03): "não estou conseguindo excluir uma obra". Na hora, o Claude estava trabalhando dentro da pasta (os textos
// das telas dos jeitos) e o Windows não manda para a Lixeira uma pasta com programa trabalhando dentro. Ao excluir, o Atlas para antes
// o Claude que estiver rodando naquela obra.
'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { executarClaude, pararClaudeEm } = require('./seguro.cjs')

const parado = { cmd: process.execPath, prefixo: ['-e', 'setInterval(() => {}, 1000)'], env: process.env }

test('pararClaudeEm: encerra o Claude que roda dentro da pasta (e só ele) e avisa quem esperava com "obra-excluida"', async () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-parar-'))
  const obra = path.join(base, 'sinal-verde'); fs.mkdirSync(path.join(obra, 'estilo'), { recursive: true })
  const outra = path.join(base, 'outra'); fs.mkdirSync(outra)
  const naObra = executarClaude([], { resolvido: parado, cwd: path.join(obra, 'estilo'), timeoutMs: 20_000 }).catch((e) => e)
  const naOutra = executarClaude([], { resolvido: parado, cwd: outra, timeoutMs: 20_000 }).catch((e) => e)
  await new Promise((r) => setTimeout(r, 300))
  assert.equal(await pararClaudeEm(obra), 1)
  assert.match(String(await naObra), /obra-excluida/)
  let terminou = false
  naOutra.then(() => { terminou = true })
  await new Promise((r) => setTimeout(r, 300))
  assert.equal(terminou, false, 'o Claude de outra obra continua')
  assert.equal(await pararClaudeEm(outra), 1)
  assert.match(String(await naOutra), /obra-excluida/)
  assert.equal(await pararClaudeEm(obra), 0, 'nada mais rodando')
})

test('pararClaudeEm: pasta com nome parecido não é a mesma obra', async () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-parar-'))
  fs.mkdirSync(path.join(base, 'obra-2'))
  const p = executarClaude([], { resolvido: parado, cwd: path.join(base, 'obra-2'), timeoutMs: 20_000 }).catch((e) => e)
  await new Promise((r) => setTimeout(r, 200))
  assert.equal(await pararClaudeEm(path.join(base, 'obra')), 0)
  assert.equal(await pararClaudeEm(path.join(base, 'obra-2')), 1)
  assert.match(String(await p), /obra-excluida/)
})

test('perguntar: se a obra foi excluída enquanto o Claude trabalhava, não tenta de novo nem recria a pasta', async () => {
  const { criarDisparo } = require('./adaptadores/projeto-comum.cjs')
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-parar-'))
  fs.mkdirSync(path.join(raiz, 'sinal-verde'))
  let chamadas = 0
  const executar = async () => { chamadas++; fs.rmSync(path.join(raiz, 'sinal-verde'), { recursive: true }); return { codigo: 1, saida: JSON.stringify({ type: 'result', is_error: true, result: 'x', usage: { output_tokens: 1 } }), erro: '' } }
  const d = criarDisparo({ raiz, dadosApp: fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-dados-')), claudeEstado: async () => ({ conectado: true }), executar, resolver: () => ({ cmd: 'x' }), esperar: async () => {} })
  await assert.rejects(d.perguntar('sinal-verde', 'oi'), /obra-excluida/)
  assert.equal(chamadas, 1)
  assert.equal(fs.existsSync(path.join(raiz, 'sinal-verde')), false)
})
