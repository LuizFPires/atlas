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

// Luiz, 18/12/2026 17h32 (protótipo aprovado, "apontar e falar"): com a tela marcada, um toque num pedaço dela acende a borda
// com o nome ("ESTE CARTÃO") e o pedido vai com ele. Sem marcar, tocar na tela continua abrindo o Testar.
import { descreverPedaco } from './QuadroDeTelas'

test('descreverPedaco: dá nome ao pedaço tocado (botão, campo, cartão, item) com o texto dele', () => {
  const d = document.createElement('div')
  d.innerHTML = '<div class="card"><b>Votorantim</b><span>R$ 4.320</span></div><button><span>Aprovar</span></button><input placeholder="Quantidade"><ul><li>Cimento CP-II</li></ul>'
  expect(descreverPedaco(d.querySelector('b')!)).toEqual({ tipo: 'cartão', texto: 'Votorantim R$ 4.320' })
  expect(descreverPedaco(d.querySelector('button span')!)).toEqual({ tipo: 'botão', texto: 'Aprovar' })
  expect(descreverPedaco(d.querySelector('input')!)).toEqual({ tipo: 'campo', texto: 'Quantidade' })
  expect(descreverPedaco(d.querySelector('li')!)).toEqual({ tipo: 'item', texto: 'Cimento CP-II' })
})

test('apontar: na tela marcada, o toque acha o pedaço e avisa quem chamou; nas outras, abre o Testar', async () => {
  const user = userEvent.setup()
  const onApontar = vi.fn()
  const onUsar = vi.fn()
  const localizar = vi.fn(() => ({ tipo: 'cartão', texto: 'Votorantim R$ 4.320', ret: { x: 10, y: 20, w: 100, h: 40 } }))
  render(<QuadroDeTelas telas={telas} marcada="b" onMarcar={() => {}} onUsar={onUsar} onApontar={onApontar} localizar={localizar} />)
  await user.click(screen.getByRole('button', { name: 'Apontar um pedaço da tela 2' }))
  expect(onApontar).toHaveBeenCalledWith('b', 'cartão "Votorantim R$ 4.320"')
  expect(screen.getByText('ESTE CARTÃO')).toBeInTheDocument()
  expect(onUsar).not.toHaveBeenCalled()
  await user.click(screen.getByRole('button', { name: 'Usar o sistema a partir da tela 1' }))
  expect(onUsar).toHaveBeenCalledWith('a')
})

// Luiz, 20/12/2026 14h18: "é importante ter as setas de navegação nas extremidades da tela".
test('setas nas pontas do quadro passam as telas para os lados; somem na tela cheia', async () => {
  const user = userEvent.setup()
  const rolar = vi.fn()
  Object.defineProperty(HTMLElement.prototype, 'scrollBy', { configurable: true, value: rolar })
  montar()
  await user.click(screen.getByRole('button', { name: 'Próximas telas' }))
  expect(rolar).toHaveBeenLastCalledWith(expect.objectContaining({ behavior: 'smooth' }))
  expect((rolar.mock.lastCall![0] as { left: number }).left).toBeGreaterThan(0)
  await user.click(screen.getByRole('button', { name: 'Telas anteriores' }))
  expect((rolar.mock.lastCall![0] as { left: number }).left).toBeLessThan(0)
  await user.click(screen.getByRole('button', { name: 'Ver todas as telas em tela cheia' }))
  expect(screen.queryByRole('button', { name: 'Próximas telas' })).toBeNull()
})
