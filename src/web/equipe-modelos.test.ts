import { contarPorModelo, EQUIPE_POR_MODELO } from './equipe-modelos'

test('conta os agentes do kit por modelo, com o mestre de obras no Sonnet', () => {
  expect(contarPorModelo(['---\nname: a\nmodel: opus\n---\n', '---\nmodel: haiku\n---', 'sem frontmatter model: opus'])).toEqual({ opus: 1, sonnet: 1, haiku: 1 })
})

test('quem trabalha na obra do app: 2 no Opus, 11 no Sonnet (com o mestre de obras) e 1 no Haiku; designer e implantador ficam de fora', () => {
  expect(EQUIPE_POR_MODELO).toEqual({ opus: 2, sonnet: 11, haiku: 1 })
})
