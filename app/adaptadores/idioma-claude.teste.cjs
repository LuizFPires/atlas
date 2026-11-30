// M31, Task 7: quem comprou em inglês recebe tudo o que o Claude escreve em inglês (resumos, nomes, telas, a Ajuda e o próprio
// sistema construído). As chaves e os valores fixos do JSON pedido continuam como estão, para o Atlas ler a resposta.
'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { INSTRUCAO_EN, pedidoNoIdioma, argsIdioma } = require('./idioma-claude.cjs')
const { criarDisparo } = require('./projeto-comum.cjs')

test('a instrução pede inglês americano simples e protege o formato do JSON', () => {
  assert.match(INSTRUCAO_EN, /American English/)
  assert.match(INSTRUCAO_EN, /JSON/)
  assert.match(INSTRUCAO_EN, /US\$|dollars/)
})

test('pedido: em inglês vai com a instrução na frente; em português, igual', () => {
  assert.equal(pedidoNoIdioma('pt', 'Sugira 3 nomes'), 'Sugira 3 nomes')
  assert.equal(pedidoNoIdioma('en', 'Sugira 3 nomes'), `${INSTRUCAO_EN}\n\nSugira 3 nomes`)
})

test('linha de produção: --append-system-prompt só em inglês e só se o Claude instalado conhece a opção', () => {
  const conhece = { tem: (o) => o === '--append-system-prompt' }
  assert.deepEqual(argsIdioma(conhece, 'en'), ['--append-system-prompt', INSTRUCAO_EN])
  assert.deepEqual(argsIdioma(conhece, 'pt'), [])
  assert.deepEqual(argsIdioma({ tem: () => false }, 'en'), [])
  assert.deepEqual(argsIdioma(null, 'en'), [])
})

test('todo pedido do disparo sai em inglês quando a licença é em inglês', async () => {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-idioma-'))
  fs.mkdirSync(path.join(raiz, 'obra'))
  const entradas = []
  const executar = async (_args, o) => { entradas.push(o.entrada); return { codigo: 0, saida: JSON.stringify({ result: 'ok' }), erro: '' } }
  const base = { raiz, dadosApp: fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-dados-')), claudeEstado: async () => ({ conectado: true }), executar, resolver: () => ({ cmd: 'x' }) }
  await criarDisparo({ ...base, idioma: async () => 'en' }).perguntar('obra', 'Sugira 3 nomes')
  await criarDisparo(base).perguntar('obra', 'Sugira 3 nomes')
  assert.ok(entradas[0].startsWith(INSTRUCAO_EN))
  assert.equal(entradas[1], 'Sugira 3 nomes')
})
