import { expect, test } from 'vitest'
import { montarNavegavel } from './ponte-prototipo'
// Luiz (10/12/2026 21h01, Talkin): no "Testar" a tela saía branca e com letra de máquina de escrever, no canvas saía certa.
// Cada tela vai num shadow root, onde :root, html e body não existem: o estilo da tela tem que mirar o :host e o "corpo".
test('navegável: o estilo de :root, html e body da tela vale dentro da tela (fundo, cores e letra iguais ao canvas)', () => {
  const html = '<!doctype html><html><head><style>:root{--bg:#0b0d10}html,body{margin:0}body{background:var(--bg);font-family:Geist,sans-serif}body.escuro p{color:#fff}</style></head><body class="escuro" style="padding:8px"><p>oi</p></body></html>'
  const doc = montarNavegavel([{ id: 'inicio', nome: 'Início', aparelho: 'computador', html }], 'inicio')!
  expect(doc).toContain(':host{--bg:#0b0d10}')
  expect(doc).toContain('.atlas-corpo{background:var(--bg);font-family:Geist,sans-serif}')
  expect(doc).toContain('.atlas-corpo.escuro p{color:#fff}')
  expect(doc).toMatch(/<div class="atlas-corpo escuro" style="padding:8px">\s*<p>oi<\/p>\s*<\/div>/)
  expect(doc).not.toMatch(/<template shadowrootmode="open">[^]*<body/)
})
