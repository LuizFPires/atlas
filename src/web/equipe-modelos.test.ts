import { contarPorModelo, EQUIPE_POR_MODELO, FORA_DA_OBRA } from './equipe-modelos'

test('conta os agentes do kit por modelo, com o mestre de obras no Sonnet', () => {
  expect(contarPorModelo(['---\nname: a\nmodel: opus\n---\n', '---\nmodel: haiku\n---', 'sem frontmatter model: opus'])).toEqual({ opus: 1, sonnet: 1, haiku: 1 })
})

// Luiz, 05/12/2026: a página conta só quem trabalha na obra do cliente. O designer e o implantador ficam no kit, mas no app
// o trabalho deles é feito por código (a tela dos 3 estilos e o Colocar no ar), então não entram na conta.
test('a equipe da obra: 2 no Opus, 11 no Sonnet (com o mestre de obras) e 1 no Haiku; designer e implantador fora', () => {
  expect(EQUIPE_POR_MODELO).toEqual({ opus: 2, sonnet: 11, haiku: 1 })
  expect(FORA_DA_OBRA).toEqual(['designer', 'implantador'])
})
