import { render, screen } from '@testing-library/react'
import { BarraEscrito } from './BarraEscrito'

// Luiz (02/12/2026): a barra parava em 90% por minutos. Agora mostra quanto da fala já foi escrito, de verdade.
test('barra da escrita: % e segundos de verdade, sem "levando mais que o normal"', () => {
  render(<BarraEscrito escrito={{ feitos: 30, total: 120 }} />)
  const barra = screen.getByRole('progressbar', { name: 'Escrevendo a fala' })
  expect(barra).toHaveAttribute('aria-valuenow', '25')
  expect(screen.getByText('Faltam 90 s de fala para escrever')).toBeInTheDocument()
  expect(screen.getByText(/30 de 120 s já escritos/)).toBeInTheDocument()
  expect(screen.queryByText(/levando mais que o normal/)).toBeNull()
})

test('quase no fim: nunca mostra 100% antes de terminar', () => {
  render(<BarraEscrito escrito={{ feitos: 60, total: 60 }} />)
  expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '99')
  expect(screen.getByText('Terminando')).toBeInTheDocument()
})
