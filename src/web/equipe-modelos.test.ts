import { contarPorModelo, EQUIPE_POR_MODELO } from './equipe-modelos'

test('conta os agentes do kit por modelo, com o mestre de obras no Sonnet', () => {
  expect(contarPorModelo(['---\nname: a\nmodel: opus\n---\n', '---\nmodel: haiku\n---', 'sem frontmatter model: opus'])).toEqual({ opus: 1, sonnet: 1, haiku: 1 })
})

test('o kit de hoje: 3 no Opus, 12 no Sonnet (com o mestre de obras) e 1 no Haiku', () => {
  expect(EQUIPE_POR_MODELO).toEqual({ opus: 3, sonnet: 12, haiku: 1 })
})
