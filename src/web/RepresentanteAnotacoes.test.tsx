// Luiz, 13/12/2026 (14h22): anotações em cartões (ideia 4 das referências de CRM).
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { vi } from 'vitest'
import { TemaProvider } from '../tema/tema'
import { Representante } from './Representante'
import { criarRepresentanteFixture } from './representante-fixture'

const entrar = async (api = criarRepresentanteFixture()) => {
  render(<TemaProvider><Representante api={api} /></TemaProvider>)
  await userEvent.type(await screen.findByLabelText('Seu e-mail'), 'marina@exemplo.com.br')
  await userEvent.type(screen.getByLabelText('Senha'), 'senha-de-teste')
  await userEvent.click(screen.getByRole('button', { name: /^Entrar/ }))
  await screen.findByRole('heading', { name: /Olá, Marina/ })
  await userEvent.click(screen.getByRole('link', { name: 'Anotações' }))
  return api
}

describe('anotações em cartões', () => {
  beforeEach(() => { sessionStorage.clear(); localStorage.clear(); window.history.replaceState(null, '', '/representante') })

  it('mostra todas as anotações em cartões, com o tipo, o nome do contato e a data; busca e filtro por tipo', async () => {
    await entrar()
    expect(await screen.findByRole('heading', { name: 'Anotações' })).toBeInTheDocument()
    const lista = await screen.findByRole('region', { name: 'Suas anotações' })
    await waitFor(() => expect(within(lista).getAllByRole('article').length).toBeGreaterThan(1))
    expect(lista).toHaveTextContent('Juliana Reis')
    await userEvent.type(screen.getByLabelText('Buscar nas anotações'), 'estoque')
    expect(within(lista).getAllByRole('article')).toHaveLength(1)
    await userEvent.clear(screen.getByLabelText('Buscar nas anotações'))
    await userEvent.click(within(screen.getByRole('group', { name: 'Filtrar por tipo' })).getByRole('button', { name: /^WhatsApp/ }))
    expect(within(lista).getAllByRole('article').every((a) => a.textContent?.includes('WhatsApp'))).toBe(true)
  })

  it('"Nova anotação": escolhe a pessoa e escreve (com microfone no texto); vai para o histórico dela', async () => {
    const api = criarRepresentanteFixture()
    const criar = vi.spyOn(api, 'criarAtividade')
    await entrar(api)
    await userEvent.click(await screen.findByRole('button', { name: 'Nova anotação' }))
    const g = screen.getByRole('dialog', { name: 'Nova anotação' })
    await userEvent.selectOptions(within(g).getByLabelText('De quem?'), 'paulo')
    await userEvent.type(within(g).getByLabelText('Anotação'), 'Pediu para ligar depois do dia 20.')
    await userEvent.click(within(g).getByRole('button', { name: 'Guardar a anotação' }))
    expect(criar).toHaveBeenCalledWith({ contato_id: 'paulo', tipo: 'nota', descricao: 'Pediu para ligar depois do dia 20.' })
    await waitFor(() => expect(screen.getByRole('region', { name: 'Suas anotações' })).toHaveTextContent('Pediu para ligar depois do dia 20.'))
  })
  // Luiz, 13/12/2026 (17h11 e 17h12): linha do tempo por dia e anotações resolvidas arquivadas (dá para ver e desarquivar).
  it('mostra as anotações numa linha do tempo, separadas por dia', async () => {
    await entrar()
    const lista = await screen.findByRole('region', { name: 'Suas anotações' })
    await waitFor(() => expect(within(lista).getAllByRole('article').length).toBeGreaterThan(1))
    expect(within(lista).getByRole('heading', { name: 'Ontem' })).toBeInTheDocument()
  })

  it('arquivar tira da lista; "Arquivadas" mostra e "Desarquivar" traz de volta', async () => {
    const api = criarRepresentanteFixture()
    const arquivar = vi.spyOn(api, 'arquivarAnotacao')
    await entrar(api)
    const lista = await screen.findByRole('region', { name: 'Suas anotações' })
    await waitFor(() => expect(within(lista).getAllByRole('article')).toHaveLength(2))
    await userEvent.click(within(lista).getAllByRole('button', { name: /^Arquivar/ })[0])
    await waitFor(() => expect(within(lista).getAllByRole('article')).toHaveLength(1))
    expect(arquivar).toHaveBeenCalledWith(expect.any(String), true)
    const vista = screen.getByRole('group', { name: 'Quais anotações' })
    await userEvent.click(within(vista).getByRole('button', { name: /Arquivadas/ }))
    expect(within(lista).getAllByRole('article')).toHaveLength(1)
    await userEvent.click(within(lista).getByRole('button', { name: /^Desarquivar/ }))
    await waitFor(() => expect(within(lista).queryAllByRole('article')).toHaveLength(0))
    await userEvent.click(within(vista).getByRole('button', { name: /Ativas/ }))
    expect(within(lista).getAllByRole('article')).toHaveLength(2)
  })
})
