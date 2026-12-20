import { abasNoCentroBatem } from './abas-centro'

// Luiz, 20/12/2026 (print): "um botão atrás do outro ainda" — as abas Obra · Protótipo, presas no centro do topo,
// ficavam por cima dos primeiros ícones da barra (Diário, Cronograma, Gasto da cota) quando a barra cresceu.
const r = (left: number, right: number, top = 0, bottom = 40) => ({ left, right, top, bottom, width: right - left })

test('com espaço, as abas ficam no centro', () => {
  expect(abasNoCentroBatem(r(0, 1600), 220, [r(0, 300), r(1100, 1600)])).toBe(false)
})

test('quando a barra chega ao centro, as abas saem do centro (o caso do print)', () => {
  // topo de 1540, abas de 220 no centro (660..880); a barra começa em 700.
  expect(abasNoCentroBatem(r(0, 1540), 220, [r(0, 340), r(700, 1540)])).toBe(true)
})

test('título comprido que chega ao centro também tira as abas do centro', () => {
  expect(abasNoCentroBatem(r(0, 1000), 220, [r(0, 420), r(800, 1000)])).toBe(true)
})

test('itens em outra linha (topo quebrou) ou invisíveis não contam', () => {
  expect(abasNoCentroBatem(r(0, 1000, 0, 100), 220, [r(400, 600, 60, 100)].map((x) => ({ ...x, top: 0, bottom: 40 })).concat([]), 0, 40)).toBe(true)
  expect(abasNoCentroBatem(r(0, 1000), 220, [r(450, 451)])).toBe(false)
  expect(abasNoCentroBatem(r(0, 1000), 220, [r(450, 550, 50, 90)], 0, 40)).toBe(false)
})
