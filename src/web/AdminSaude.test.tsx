import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { TemaProvider } from '../tema/tema'
import { Admin } from './Admin'
import { criarAdminFixture } from './admin-fixture'

// Luiz, 18/12/2026 (canvas AdminSaude e AdminFunil, aprovados; "SIM" 19/12 05h54).
describe('aba Saúde das obras (o que travou em silêncio)', () => {
  beforeEach(() => { sessionStorage.clear(); localStorage.clear() })

  it('mostra o resumo, a lista com o que o vigia achou, desde quando e o detalhe; filtra por assunto', async () => {
    render(<TemaProvider><Admin api={criarAdminFixture()} /></TemaProvider>)
    await userEvent.click(await screen.findByRole('link', { name: 'Saúde das obras' }))
    const resumo = await screen.findByRole('group', { name: 'Resumo da saúde das obras' })
    expect(within(resumo).getByText('Precisam de atenção')).toBeInTheDocument()
    expect(within(resumo).getByText('4')).toBeInTheDocument()
    const lista = screen.getByRole('table', { name: 'Obras com alerta' })
    expect(within(lista).getByRole('row', { name: /Zoe Clinic.*A nuvem do GitHub não ligou/ })).toBeInTheDocument()
    expect(within(lista).getAllByRole('row').length).toBeGreaterThan(5)
    await userEvent.click(screen.getByRole('button', { name: 'Cota' }))
    expect(within(lista).getAllByRole('row')).toHaveLength(2) // cabeçalho + 1
    expect(within(lista).getByText('A cota acabou 4 vezes nesta semana')).toBeInTheDocument()
  })
})

describe('aba Onde travam (de cada 100 obras que começam)', () => {
  beforeEach(() => { sessionStorage.clear(); localStorage.clear() })

  it('mostra cada etapa com quantos chegaram, o tempo médio, onde mais param e as desistências; troca o período', async () => {
    const api = criarAdminFixture()
    const pedidos: number[] = []
    const funil = api.funil.bind(api)
    api.funil = async (dias) => { pedidos.push(dias); return funil(dias) }
    render(<TemaProvider><Admin api={api} /></TemaProvider>)
    await userEvent.click(await screen.findByRole('link', { name: 'Onde travam' }))
    const tabela = await screen.findByRole('table', { name: 'Etapas da obra' })
    expect(within(tabela).getByRole('row', { name: /Telas.*81%.*22 min/ })).toBeInTheDocument()
    expect(within(tabela).getByText('Maior perda: 23 de cada 100 param aqui')).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Onde mais param' })).toHaveTextContent('Contas e começar')
    expect(screen.getByRole('region', { name: 'Desistências' })).toHaveTextContent('12 obras sem voltar há 7 dias')
    expect(pedidos).toEqual([30])
    await userEvent.click(screen.getByRole('button', { name: '90 dias' }))
    expect(pedidos).toEqual([30, 90])
  })
})
