import { fireEvent, render, screen, within } from '@testing-library/react'
import { VitrineProntos } from './TelasDoApp'
import { prateleira } from './conteudo'

const telas = { barbearia: [1, 2, 3, 4, 5, 6].map((n) => ({ src: `/vendas/barbearia-${n}.jpg`, nome: `Tela ${n}` })), restaurante: [], mercearia: [], academia: [] }

test('opção B (Luiz, 28/11/2026): ramos agrupados à esquerda; o escolhido mostra as telas lado a lado num carrossel', () => {
  render(<VitrineProntos itens={prateleira} telas={telas} />)
  const ramos = screen.getByRole('navigation', { name: 'Ramos' })
  expect(within(ramos).getByText('BELEZA E SAÚDE')).toBeInTheDocument()
  expect(within(ramos).getByText('COMIDA')).toBeInTheDocument()
  // abre no primeiro ramo; todas as 6 telas ficam à vista no carrossel, cada uma com o nome
  expect(screen.getByRole('heading', { level: 3 })).toHaveTextContent('Barbearia')
  expect(screen.getAllByRole('img')).toHaveLength(6)
  expect(screen.getByText('Tela 6')).toBeInTheDocument()
  expect(screen.getByText('App no celular + sistema web')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Próximas telas' })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Telas anteriores' })).toBeInTheDocument()
})

test('trocar de ramo troca a vitrine; ramo sem telas ainda avisa que chegam em breve', () => {
  render(<VitrineProntos itens={prateleira} telas={telas} />)
  fireEvent.click(screen.getByRole('button', { name: 'Restaurante' }))
  expect(screen.getByRole('heading', { level: 3 })).toHaveTextContent('Restaurante')
  expect(screen.getByRole('button', { name: 'Restaurante' })).toHaveAttribute('aria-current', 'true')
  expect(screen.queryAllByRole('img')).toHaveLength(0)
  expect(screen.getByText(/As telas deste app chegam em breve/)).toBeInTheDocument()
})

test('em inglês', () => {
  render(<VitrineProntos itens={prateleira} telas={telas} en />)
  expect(screen.getByRole('navigation', { name: 'Industries' })).toBeInTheDocument()
  expect(screen.getByText('Mobile app + web system')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Next screens' })).toBeInTheDocument()
})
