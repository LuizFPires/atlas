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

test('arraste curto volta a gaveta para o lugar; arrastar para cima não move', () => {
  const { onFechar, alca, gaveta } = montar()
  fireEvent.touchStart(alca, { touches: [{ clientY: 100 }] })
  fireEvent.touchMove(alca, { touches: [{ clientY: 40 }] })
  expect(gaveta.style.transform).toBe('translateY(0px)')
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
