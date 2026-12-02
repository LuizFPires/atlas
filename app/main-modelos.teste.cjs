// node --test app/main-modelos.teste.cjs — economia (decisão do Luiz, 24/11/2026; revisão de 01/12/2026): no plano Pro, só o
// protótipo usa o modelo escolhido (Opus). Todo o resto usa o disparo leve (Sonnet no Pro), inclusive o "Pedir mudança", a
// vistoria antes de colocar no ar, a planilha e a página de vendas.
'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const main = fs.readFileSync(path.join(__dirname, 'main.cjs'), 'utf8')

test('só o protótipo usa o disparo do modelo escolhido; o resto usa o disparo leve', () => {
  const usosPesados = main.split('\n').filter((l) => /\bdisparo\b(?!Leve)/.test(l) && !/const disparo = criarDisparo|disparo: (criarDisparo|disparoLeve)/.test(l) && !/^\s*\/\//.test(l))
  assert.deepEqual(usosPesados.map((l) => l.trim().slice(0, 60)), ['const prototipo = criarPrototipo({ raiz: obras.raiz(), dispa'])
})
