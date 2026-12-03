// Luiz (03/12/2026): o Atlas abria numa janela de 1100 × 780 no meio da tela; tem de abrir sempre maximizado (ocupando a tela,
// com a barra do Windows e os botões da janela). Abre escondida e aparece já maximizada, sem piscar no tamanho pequeno.
// node --test app/main-janela.teste.cjs
'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const main = fs.readFileSync(path.join(__dirname, 'main.cjs'), 'utf8')
const criacao = main.slice(main.indexOf('const janela = new BrowserWindow({'), main.indexOf("janela.loadFile(path.join(__dirname, '..', 'dist-app', 'index.html'))"))

test('a janela principal nasce escondida e aparece maximizada', () => {
  assert.match(criacao, /show:\s*false/)
  assert.match(criacao, /once\('ready-to-show',[^\n]*maximize\(\)[^\n]*show\(\)/)
})
