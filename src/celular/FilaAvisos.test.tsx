// Luiz (22/12/2026, "um problema, um botão" aprovado): no celular, um aviso por vez; os outros esperam numa pílula.
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { FilaAvisos } from './FilaAvisos'

test('mostra só o primeiro aviso e a pílula "+2 avisos esperando"; tocando, mostra os outros', async () => {
  render(<FilaAvisos avisos={[<p key="a">Aviso A</p>, null, <p key="b">Aviso B</p>, false, <p key="c">Aviso C</p>]} />)
  expect(screen.getByText('Aviso A')).toBeInTheDocument()
  expect(screen.queryByText('Aviso B')).toBeNull()
  await userEvent.click(screen.getByRole('button', { name: '+2 avisos esperando' }))
  expect(screen.getByText('Aviso B')).toBeInTheDocument()
  expect(screen.getByText('Aviso C')).toBeInTheDocument()
})

test('um aviso só: sem pílula', () => {
  render(<FilaAvisos avisos={[null, <p key="a">Aviso A</p>]} />)
  expect(screen.queryByRole('button')).toBeNull()
})

test('dois avisos: a pílula fala no singular', () => {
  render(<FilaAvisos avisos={[<p key="a">A</p>, <p key="b">B</p>]} />)
  expect(screen.getByRole('button', { name: '+1 aviso esperando' })).toBeInTheDocument()
})
