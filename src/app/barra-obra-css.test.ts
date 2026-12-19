import { readFileSync } from 'node:fs'
import { join } from 'node:path'

// Luiz, 19/12/2026 06h37 (print): "o tooltip 'ver como está ficando' está ficando fixo e atrás do outro". Depois do clique, o
// foco fica no botão e a dica dele (que aparecia com :focus-within) ficava presa na tela, por trás da dica do próximo botão.
// A dica aparece com o mouse em cima ou com o foco do TECLADO (:focus-visible), e nunca duas de uma vez.
const css = readFileSync(join(__dirname, 'barra-obra.css'), 'utf8')

test('a dica não fica presa depois do clique: foco só pelo teclado', () => {
  expect(css).not.toMatch(/focus-within\s+\.at-bo__dica/)
  expect(css).toMatch(/\.at-bo__item:has\(:focus-visible\) \.at-bo__dica/)
})

test('com o mouse em cima de um botão, as dicas dos outros somem', () => {
  expect(css).toMatch(/\.at-bo:hover \.at-bo__item:not\(:hover\) \.at-bo__dica\s*\{\s*display:\s*none/)
})
