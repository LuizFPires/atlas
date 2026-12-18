// Luiz (03/12/2026, protótipo do PONTO): no "Ver todas", as telas de computador passavam por cima dos celulares do lado
// (a coluna tinha a largura de um celular). Com os dois tipos, o quadro tem uma aba para cada; o número de cada tela não muda.
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QuadroDeTelas } from './QuadroDeTelas'
import type { TelaDesenhada } from './ponte-prototipo'

const tela = (id: string, aparelho: 'celular' | 'computador'): TelaDesenhada => ({ id, nome: `Tela ${id}`, html: `<div>${id}</div>`, aparelho } as TelaDesenhada)
const telas = [tela('a', 'celular'), tela('b', 'celular'), tela('painel', 'computador'), tela('c', 'celular')]
const montar = (t = telas) => render(<QuadroDeTelas telas={t} marcada={null} onMarcar={() => {}} onUsar={() => {}} />)

test('com celular e computador: uma aba para cada, com a contagem; cada aba mostra só as suas, com o número de sempre', async () => {
  const user = userEvent.setup()
  montar()
  const abas = screen.getByRole('tablist', { name: 'Telas por aparelho' })
  expect(within(abas).getAllByRole('tab').map((b) => b.textContent)).toEqual(['Celular · 3', 'Computador · 1'])
  const quadro = screen.getByRole('region', { name: 'Quadro de telas' })
  expect(within(quadro).getAllByRole('button', { name: /^Tela \d+ · / }).map((b) => b.getAttribute('aria-label'))).toEqual(['Tela 1 · Tela a', 'Tela 2 · Tela b', 'Tela 4 · Tela c'])
  await user.click(within(abas).getByRole('tab', { name: 'Computador · 1' }))
  expect(within(quadro).getAllByRole('button', { name: /^Tela \d+ · / }).map((b) => b.getAttribute('aria-label'))).toEqual(['Tela 3 · Tela painel'])
})

test('só um tipo de aparelho: sem abas, todas as telas', () => {
  montar(telas.filter((t) => t.aparelho === 'celular'))
  expect(screen.queryByRole('tablist')).toBeNull()
  expect(screen.getAllByRole('button', { name: /^Tela \d+ · / })).toHaveLength(3)
})

test('na aba do computador, a grade do "Ver todas" usa a largura do computador (nada se sobrepõe)', async () => {
  const user = userEvent.setup()
  montar()
  await user.click(screen.getByRole('tab', { name: 'Computador · 1' }))
  await user.click(screen.getByRole('button', { name: 'Ver todas as telas em tela cheia' }))
  const palco = screen.getByRole('dialog').querySelector('.at-quadro__palco') as HTMLElement
  expect(parseInt(palco.style.getPropertyValue('--col'), 10)).toBeGreaterThan(300)
})

// Luiz, 18/12/2026 16h40 (protótipo aprovado): quem chama pode mandar o aparelho (a chave celular ↔ computador fica no topo);
// aí o quadro não mostra as abas. O zoom vira uma pílula de vidro no canto de baixo, por cima das telas.
test('aparelho mandado por quem chama: sem as abas, só as telas daquele aparelho; o zoom fica no vidro', () => {
  render(<QuadroDeTelas telas={telas} marcada={null} onMarcar={() => {}} onUsar={() => {}} aparelho="computador" />)
  expect(screen.queryByRole('tablist')).toBeNull()
  const quadro = screen.getByRole('region', { name: 'Quadro de telas' })
  expect(within(quadro).getAllByRole('button', { name: /^Tela \d+ · / }).map((b) => b.getAttribute('aria-label'))).toEqual(['Tela 3 · Tela painel'])
  expect(within(quadro).getByRole('group', { name: 'Tamanho das telas' }).className).toMatch(/at-quadro__zoom--vidro/)
})
