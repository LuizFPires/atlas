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

// Luiz, 29/12/2026 08h11: com o Atlas atrás de outra janela, o navegador de dentro dele segurava os relógios (de 20 s para 1 min ou
// mais) e o celular dizia "Notebook desligado" com o notebook ligado e construindo.
test('os relógios do Atlas não ficam lentos com a janela escondida', () => {
  const antes = main.slice(0, main.indexOf('app.whenReady'))
  for (const chave of ['disable-background-timer-throttling', 'disable-renderer-backgrounding'])
    assert.ok(antes.includes(`appendSwitch('${chave}')`), chave)
})

// Luiz, 29/12/2026 11h45: com a janela congelada, quem avisa o celular é o motor.
test('o que a janela manda ao servidor passa pelo motor, que acorda a janela e devolve o normal quando ela volta à frente', () => {
  assert.match(main, /handle\('atlas:servidor:postar',[^\n]*motorCelular\.daJanela\(rota, corpo\)[^\n]*servidor\.postar/)
  assert.match(main, /setInterval\([^\n]*motorCelular\.rodada\(\)/)
  assert.match(main, /setBackgroundThrottling\(false\)[^\n]*send\('atlas:celular:acorda'\)/)
  assert.match(criacao, /on\('focus',[^\n]*setBackgroundThrottling\(true\)/)
})
