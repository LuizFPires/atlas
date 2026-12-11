// A janelinha "Atualizando o Atlas" (Luiz, 11/12/2026): o botão e o X abrem sem atualizar; só fecha depois do Atlas abrir.
'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { criarTelaAtualizando } = require('./tela-atualizando.cjs')

function falsoBW() {
  const criadas = []
  class BW {
    constructor(o) { this.o = o; this.ev = {}; this.wcEv = {}; this.destruida = false; this.fechou = false; this.js = []; const self = this
      this.webContents = { on: (n, f) => { self.wcEv[n] = f }, setWindowOpenHandler: () => {}, executeJavaScript: async (c) => { self.js.push(c) } }
      criadas.push(this) }
    once(n, f) { this.ev[n] = f } on(n, f) { this.ev[n] = f } setMenu() {} loadFile(f) { this.arquivo = f }
    isDestroyed() { return this.destruida } show() {}
    close() { const ev = { prevented: false, preventDefault() { this.prevented = true } }; this.ev.close?.(ev); if (!ev.prevented) { this.fechou = true; this.destruida = true } }
  }
  return { BW, criadas }
}

test('mostra o andamento na página e só fecha quando o Atlas pede (depois de abrir a janela principal)', () => {
  const { BW, criadas } = falsoBW()
  const t = criarTelaAtualizando({ BrowserWindow: BW })
  t.mostrar({ fase: 'baixando', versao: '0.1.950', pct: 40 })
  assert.equal(criadas.length, 1)
  assert.match(criadas[0].arquivo, /tela-atualizando\.html$/)
  assert.match(criadas[0].js.at(-1), /mostrar\(\{"fase":"baixando"/)
  t.fechar()
  assert.equal(criadas[0].fechou, false)
  t.fecharAgora()
  assert.equal(criadas[0].fechou, true)
})

test('"Abrir sem atualizar por enquanto" e o X da janela pedem para abrir sem atualizar', () => {
  const { BW, criadas } = falsoBW()
  const t = criarTelaAtualizando({ BrowserWindow: BW })
  let pulou = 0
  t.aoPular(() => { pulou++ })
  t.mostrar({ fase: 'baixando', versao: '0.1.950', pct: 10, lenta: true })
  criadas[0].wcEv['page-title-updated']({}, 'atlas:pular')
  criadas[0].close()
  assert.equal(pulou, 2)
  assert.equal(criadas[0].fechou, false)
})

test('a página tem a frase combinada com o Luiz', () => {
  const html = require('node:fs').readFileSync(require('node:path').join(__dirname, 'tela-atualizando.html'), 'utf8')
  assert.match(html, /Internet não está boa\./)
  assert.match(html, /Abrir sem atualizar por enquanto/)
})

test('instalando ou saindo: a janela deixa o Atlas fechar (senão a instalação não roda)', () => {
  const { BW, criadas } = falsoBW()
  const t = criarTelaAtualizando({ BrowserWindow: BW })
  let pulou = 0
  t.aoPular(() => { pulou++ })
  t.mostrar({ fase: 'instalando', versao: '0.1.950' })
  criadas[0].close()
  assert.equal(criadas[0].fechou, true)
  assert.equal(pulou, 0)
  const t2 = criarTelaAtualizando({ BrowserWindow: BW })
  t2.mostrar({ fase: 'baixando', versao: '0.1.950', pct: 5 }); t2.liberar(); criadas[1].close()
  assert.equal(criadas[1].fechou, true)
})
