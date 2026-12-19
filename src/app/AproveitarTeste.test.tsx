import { act, fireEvent, render, screen } from '@testing-library/react'
import { TemaProvider } from '../tema/tema'
import { AproveitarTeste } from './AproveitarTeste'

const ver = async (o: Partial<Parameters<typeof AproveitarTeste>[0]> = {}) => {
  const p = { funcionando: 15, faltam: ['Caixa', 'Relatórios'], completar: vi.fn(async () => {}), onContas: vi.fn(), onTelas: vi.fn(), ...o }
  render(<TemaProvider><AproveitarTeste {...p} /></TemaProvider>)
  await act(async () => {})
  return p
}

test('depois de assinar: diz o que é aproveitado, o que o Atlas faz e que os dados do teste não vêm', async () => {
  await ver()
  expect(screen.getByRole('heading', { name: 'Vamos aproveitar o que você já construiu' })).toBeInTheDocument()
  expect(screen.getByText('A sua ideia, o visual e o nome')).toBeInTheDocument()
  expect(screen.getByText('As 15 telas que já funcionavam')).toBeInTheDocument()
  expect(screen.getByText('As telas que faltam: Caixa e Relatórios')).toBeInTheDocument()
  expect(screen.getByText(/O que você digitou no teste era só de experimentar e não vem junto/)).toBeInTheDocument()
})

test('começa a desenhar as telas que faltam sozinho, uma vez, e segue para as contas', async () => {
  const p = await ver()
  expect(p.completar).toHaveBeenCalledTimes(1)
  fireEvent.click(screen.getByRole('button', { name: 'Ligar as contas →' }))
  expect(p.onContas).toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: 'Ver as telas novas no protótipo' }))
  expect(p.onTelas).toHaveBeenCalled()
})

test('sem telas para completar: não chama o desenho', async () => {
  const p = await ver({ faltam: [] })
  expect(p.completar).not.toHaveBeenCalled()
  expect(screen.getByText('As telas que faltam para o sistema completo')).toBeInTheDocument()
})
