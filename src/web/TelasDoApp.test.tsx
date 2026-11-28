import { fireEvent, render, screen } from '@testing-library/react'
import { TelasDoApp } from './TelasDoApp'

const telas = [1, 2, 3, 4, 5, 6].map((n) => `/vendas/barbearia-${n}.jpg`)

test('mostra uma tela por vez e as setinhas passam para os lados, dando a volta', () => {
  render(<TelasDoApp nome="Barbearia" telas={telas} />)
  expect(screen.getByRole('img')).toHaveAttribute('src', telas[0])
  expect(screen.getByText('1 de 6')).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Próxima tela de Barbearia' }))
  expect(screen.getByRole('img')).toHaveAttribute('src', telas[1])
  fireEvent.click(screen.getByRole('button', { name: 'Tela anterior de Barbearia' }))
  fireEvent.click(screen.getByRole('button', { name: 'Tela anterior de Barbearia' }))
  expect(screen.getByRole('img')).toHaveAttribute('src', telas[5])
  expect(screen.getByText('6 de 6')).toBeInTheDocument()
})

test('em inglês', () => {
  render(<TelasDoApp nome="Barbershop" telas={telas} en />)
  expect(screen.getByRole('button', { name: 'Next screen of Barbershop' })).toBeInTheDocument()
  expect(screen.getByText('1 of 6')).toBeInTheDocument()
})

test('sem telas ainda: não mostra nada', () => {
  const { container } = render(<TelasDoApp nome="Barbearia" telas={[]} />)
  expect(container).toBeEmptyDOMElement()
})
