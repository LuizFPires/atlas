import { posicaoBolha } from './Microfone'

// Luiz, 29/11/2026: a bolha "escrevendo" ficava centralizada no botão e, com o microfone perto da esquerda, cobria o menu.
// Agora ela começa na borda esquerda do próprio microfone (e nunca passa da direita da janela).
test('a bolha começa na borda do microfone, não por cima do menu', () => {
  expect(posicaoBolha({ left: 150, top: 820, width: 64, bottom: 884 }, 1520)).toEqual({ left: 142, top: 810, embaixo: false })
})
test('perto da borda direita, encosta na direita sem sair da janela', () => {
  expect(posicaoBolha({ left: 1400, top: 820, width: 50, bottom: 870 }, 1520).left).toBe(1520 - 412)
})
test('perto do topo, a bolha vai para baixo do botão', () => {
  expect(posicaoBolha({ left: 300, top: 60, width: 50, bottom: 110 }, 1520)).toMatchObject({ top: 120, embaixo: true })
})
