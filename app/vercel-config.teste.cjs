// node --test app/vercel-config.teste.cjs
// Luiz, 04/12/2026: a conta grátis da Vercel travou ("mais de 100 publicações por dia"). O site do Atlas publicava uma prévia a
// CADA envio de CADA ramo (cada PR), além da main. Num dia de muito trabalho isso sozinho gasta o limite. Só a main publica.
'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const v = require('../vercel.json')

test('Vercel do site do Atlas: só a main publica; ramos de PR não gastam o limite diário', () => {
  assert.deepEqual(v.git && v.git.deploymentEnabled, { '**': false, main: true })
})
