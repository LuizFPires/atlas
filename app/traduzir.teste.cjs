// M31: textos que o processo principal manda sem passar pela tela (aviso no Windows/Mac e no celular) saem em inglês para
// quem comprou em inglês, com o mesmo dicionário das telas.
'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { criarTradutor, traduzirSe } = require('./traduzir.cjs')

test('frase exata e frase com pedaços variáveis ({0})', () => {
  const t = criarTradutor({ 'A obra parou': 'The project stopped', 'A obra {0} ficou pronta.': 'The project {0} is ready.' })
  assert.equal(t('A obra parou'), 'The project stopped')
  assert.equal(t('A obra Barbearia ficou pronta.'), 'The project Barbearia is ready.')
  assert.equal(t('Sem tradução'), 'Sem tradução')
})

test('só traduz em inglês, com o dicionário de verdade do app', () => {
  assert.equal(traduzirSe('pt', 'A obra parou'), 'A obra parou')
  assert.equal(traduzirSe('en', 'A obra parou'), 'The project stopped')
  assert.equal(traduzirSe('en', 'A obra Barbearia ficou pronta. Abra o Atlas para publicar.'), 'The project Barbearia is ready. Open Atlas to publish.')
})
