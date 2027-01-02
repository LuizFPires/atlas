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

// Grupo D2 (Luiz, 17/12/2026): no celular, só as telas de celular, encaixadas na largura do telefone (nada rola para o lado).
import { telasDoCelular } from './ponte-prototipo'
test('celular: só as telas de celular vão para o telefone; sem nenhuma de celular, vão todas', () => {
  const cel = { id: 'agenda', nome: 'Agenda', aparelho: 'celular' as const, html: '<div>a</div>' }
  const pc = { id: 'painel', nome: 'Painel', aparelho: 'computador' as const, html: '<div>b</div>' }
  const antiga = { id: 'velha', nome: 'Velha', html: '<div>c</div>' }
  expect(telasDoCelular([pc, cel, antiga]).map((t) => t.id)).toEqual(['agenda', 'velha'])
  expect(telasDoCelular([pc]).map((t) => t.id)).toEqual(['painel'])
})
test('celular: o documento não deixa rolar para o lado', () => {
  const doc = montarNavegavel([{ id: 'agenda', nome: 'Agenda', aparelho: 'celular', html: '<div style="width:500px">x</div>' }], 'agenda', { celular: true })!
  expect(doc).toContain('html,body{margin:0;padding:0;overflow-x:hidden;max-width:100%;touch-action:pan-x pan-y}')
  expect(doc).toContain(':host{display:block;overflow-x:hidden;max-width:100vw}')
  expect(montarNavegavel([{ id: 'agenda', nome: 'Agenda', html: '<div>x</div>' }], 'agenda')!).not.toContain('overflow-x:hidden')
})
