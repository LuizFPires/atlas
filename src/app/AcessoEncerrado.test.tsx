import { fireEvent, render, screen } from '@testing-library/react'
import { AcessoEncerrado } from './AcessoEncerrado'

test('assinatura parada (parou de pagar): só "Contratar de novo"', () => {
  const comprar = vi.fn()
  render(<AcessoEncerrado encerrado={{ rotulo: 'ASSINATURA', titulo: 'Sua assinatura do Atlas parou' }} onComprar={comprar} />)
  expect(screen.getByRole('heading', { name: 'Sua assinatura do Atlas parou' })).toBeInTheDocument()
  expect(screen.getAllByRole('button')).toHaveLength(1)
  fireEvent.click(screen.getByRole('button', { name: 'Contratar de novo' }))
  expect(comprar).toHaveBeenCalled()
})

test('teste grátis vencido continua com "Quero o Atlas"', () => {
  render(<AcessoEncerrado encerrado={{ rotulo: 'TESTE GRÁTIS', titulo: 'Seu teste acabou' }} onComprar={() => {}} />)
  expect(screen.getByRole('button', { name: 'Quero o Atlas' })).toBeInTheDocument()
})

test('as duas frases do aviso ficam separadas por espaço', () => {
  const { container } = render(<AcessoEncerrado encerrado={{ rotulo: 'ASSINATURA', titulo: 'Parou' }} onComprar={() => {}} />)
  expect(container.querySelector('#at-encerrado-texto')?.textContent).toContain('de novo. As suas obras')
})
