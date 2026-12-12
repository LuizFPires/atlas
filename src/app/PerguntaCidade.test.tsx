// Luiz, 11/12/2026 21h49: pedir a cidade a quem ainda não disse, toda vez que entrar, sem ser chato (só quem não tem).
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { PerguntaCidade } from './PerguntaCidade'

test('escolher a cidade na lista libera o "Salvar" e manda cidade e estado; "Agora não" fecha', async () => {
  const onGuardar = vi.fn(async () => {})
  const onAgoraNao = vi.fn()
  render(<PerguntaCidade onGuardar={onGuardar} onAgoraNao={onAgoraNao} />)
  expect(screen.getByRole('dialog', { name: 'De qual cidade você é?' })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Salvar' })).toBeDisabled()
  fireEvent.focus(screen.getByRole('combobox', { name: /De qual cidade/ }))
  await userEvent.type(screen.getByRole('combobox', { name: /De qual cidade/ }), 'Belo Horiz')
  await userEvent.click(await screen.findByRole('option', { name: /Belo Horizonte – MG/ }))
  await userEvent.click(screen.getByRole('button', { name: 'Salvar' }))
  await waitFor(() => expect(onGuardar).toHaveBeenCalledWith('Belo Horizonte', 'MG', 'BR'))
  await userEvent.click(screen.getByRole('button', { name: 'Agora não' }))
  expect(onAgoraNao).toHaveBeenCalled()
})

test('o servidor recusou: mostra o motivo e deixa tentar de novo', async () => {
  render(<PerguntaCidade onGuardar={async () => { throw new Error('Escolha a cidade na lista.') }} onAgoraNao={() => {}} />)
  fireEvent.focus(screen.getByRole('combobox', { name: /De qual cidade/ }))
  await userEvent.type(screen.getByRole('combobox', { name: /De qual cidade/ }), 'Contagem')
  await userEvent.click(await screen.findByRole('option', { name: /Contagem – MG/ }))
  await userEvent.click(screen.getByRole('button', { name: 'Salvar' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('Escolha a cidade na lista.')
  expect(screen.getByRole('button', { name: 'Salvar' })).toBeEnabled()
})

// Luiz, 11/12/2026 22h11: "o pedido da cidade pode ser para usuários estrangeiros também".
test('fora do Brasil: escolhe o país e a cidade na lista mundial; manda país e cidade, sem estado', async () => {
  const onGuardar = vi.fn(async () => {})
  render(<PerguntaCidade onGuardar={onGuardar} onAgoraNao={() => {}} />)
  await userEvent.selectOptions(screen.getByRole('combobox', { name: 'País' }), 'PT')
  const cidade = screen.getByRole('combobox', { name: /De qual cidade/ })
  fireEvent.focus(cidade)
  await userEvent.type(cidade, 'Lisbo')
  await userEvent.click(await screen.findByRole('option', { name: /^Lisbon – PT$/ }, { timeout: 5000 }))
  await userEvent.click(screen.getByRole('button', { name: 'Salvar' }))
  await waitFor(() => expect(onGuardar).toHaveBeenCalledWith('Lisbon', '', 'PT'))
})
