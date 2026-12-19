// M154 (Luiz, 19/12/2026, opção B): escolher o jeito do sistema pelo celular. Os 10 jeitos, um por vez, com as 5 telas passando
// de lado e as cores 60 · 30 · 10; "Quero este" e "Quero este, com um ajuste" viram um pedido ao computador (ou à nuvem).
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { JeitosCelular } from './JeitosCelular'
import { FRASES } from '../app/jeitos/moldes'

const montar = (cores?: 'quentes' | 'frias') => {
  const pedir = vi.fn(async () => {})
  const user = userEvent.setup()
  render(<JeitosCelular nome="Clínica da Ana" jeitos={{ frases: [...FRASES], tema: 'saude', ...(cores ? { cores } : {}) }} ligado onVoltar={() => {}} pedir={pedir} />)
  return { pedir, user }
}

test('mostra o primeiro dos 10 jeitos com as 5 telas do celular e passa para o próximo', async () => {
  const { user } = montar()
  const cartao = screen.getByRole('region', { name: 'Vitrine' })
  expect(within(cartao).getByText('1 de 10')).toBeInTheDocument()
  expect(within(cartao).getAllByRole('img')).toHaveLength(5)
  await user.click(screen.getByRole('button', { name: 'Próximo jeito' }))
  expect(screen.getByRole('region', { name: 'Painel' })).toBeInTheDocument()
})

test('as cores: a do jeito e mais 5 combinações; "Quero este" manda o jeito e as três cores', async () => {
  const { user, pedir } = montar()
  const cores = screen.getByRole('group', { name: 'Cores 60 · 30 · 10' })
  expect(within(cores).getAllByRole('button')).toHaveLength(6)
  await user.click(within(cores).getAllByRole('button')[2])
  await user.click(screen.getByRole('button', { name: 'Quero este' }))
  expect(pedir).toHaveBeenCalledWith('jeito', expect.objectContaining({ k: 1, trio: expect.objectContaining({ a: expect.stringMatching(/^#[0-9A-F]{6}$/), c: expect.stringMatching(/^#[0-9A-F]{6}$/) }) }))
  expect(await screen.findByText('Você escolheu o Vitrine')).toBeInTheDocument()
})

test('"Quero este, com um ajuste": escreve o que quer mudar e manda junto', async () => {
  const { user, pedir } = montar()
  await user.click(screen.getByRole('button', { name: 'Quero este, com um ajuste' }))
  const campo = screen.getByRole('textbox', { name: 'O que você quer mudar' })
  expect(campo).toHaveValue('')
  expect(campo).not.toHaveAttribute('placeholder')
  await user.type(campo, 'Menu embaixo')
  await user.click(screen.getByRole('button', { name: 'Mandar o ajuste' }))
  expect(pedir).toHaveBeenCalledWith('jeito', expect.objectContaining({ k: 1, ajuste: 'Menu embaixo' }))
})

test('ideia de cores quentes: começa por um jeito quente, com o aviso', () => {
  montar('quentes')
  expect(screen.getByRole('region', { name: 'Um de cada vez' })).toBeInTheDocument()
  expect(screen.getByText(/combina com cores quentes/)).toBeInTheDocument()
})
