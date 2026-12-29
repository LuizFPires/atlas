// Luiz (09/12/2026, 22h27): "não está funcionando a opção de descer a gaveta, fica travado". A alça arrasta a gaveta para baixo.
import { fireEvent, render, screen } from '@testing-library/react'
import { Alca } from './Alca'

const montar = (onFechar = vi.fn()) => {
  render(<div className="cel-folha__in" data-testid="gaveta"><Alca onFechar={onFechar} /><p>conteúdo</p></div>)
  return { onFechar, alca: screen.getByLabelText('Arraste para baixo para fechar'), gaveta: screen.getByTestId('gaveta') }
}

test('arrastar a alça para baixo mais que 90 px fecha a gaveta', () => {
  const { onFechar, alca, gaveta } = montar()
  fireEvent.touchStart(alca, { touches: [{ clientY: 100 }] })
  fireEvent.touchMove(alca, { touches: [{ clientY: 180 }] })
  expect(gaveta.style.transform).toBe('translateY(80px)')
  fireEvent.touchMove(alca, { touches: [{ clientY: 260 }] })
  fireEvent.touchEnd(alca)
  expect(onFechar).toHaveBeenCalled()
})

test('arraste curto volta a gaveta para o lugar; arrastar para cima não move', async () => {
  const { onFechar, alca, gaveta } = montar()
  fireEvent.touchStart(alca, { touches: [{ clientY: 100 }] })
  fireEvent.touchMove(alca, { touches: [{ clientY: 40 }] })
  expect(gaveta.style.transform).toBe('translateY(0px)')
  await new Promise((r) => setTimeout(r, 200)) // devagar: rápido fecharia
  fireEvent.touchMove(alca, { touches: [{ clientY: 150 }] })
  fireEvent.touchEnd(alca)
  expect(onFechar).not.toHaveBeenCalled()
  expect(gaveta.style.transform).toBe('')
})

test('tocar na alça também fecha (para quem não arrasta)', () => {
  const { onFechar, alca } = montar()
  fireEvent.click(alca)
  expect(onFechar).toHaveBeenCalled()
})

// Luiz (28/12/2026 20h57, print): o dedo quase nunca cai em cima do tracinho.
const arrastar = (alvo: Element, dy: number, dx = 0) => {
  fireEvent.touchStart(alvo, { touches: [{ clientX: 100, clientY: 100 }] })
  for (const p of [0.3, 0.6, 1]) fireEvent.touchMove(alvo, { touches: [{ clientX: 100 + dx * p, clientY: 100 + dy * p }] })
  fireEvent.touchEnd(alvo)
}
test('puxar pelo conteúdo (no começo) ou pelo título também fecha; para o lado ou para cima, não', () => {
  const { onFechar } = montar()
  const texto = screen.getByText('conteúdo')
  arrastar(texto, 20, 200)
  arrastar(texto, -200)
  expect(onFechar).not.toHaveBeenCalled()
  arrastar(texto, 200)
  expect(onFechar).toHaveBeenCalledTimes(1)
})
test('com o conteúdo já rolado, o gesto é da rolagem; no campo de escrever, também não puxa', () => {
  const onFechar = vi.fn()
  render(<div className="cel-folha__in"><Alca onFechar={onFechar} /><div data-testid="lista"><p>item</p></div><input aria-label="campo" /></div>)
  screen.getByTestId('lista').scrollTop = 40
  arrastar(screen.getByText('item'), 200)
  arrastar(screen.getByLabelText('campo'), 200)
  expect(onFechar).not.toHaveBeenCalled()
})
