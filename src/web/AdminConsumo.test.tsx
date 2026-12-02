import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { TemaProvider } from '../tema/tema'
import { Admin } from './Admin'
import { criarAdminFixture } from './admin-fixture'

// Luiz (01/12/2026): ver onde a cota do Claude dos clientes vai, para otimizar com dados.
describe('aba Consumo (onde a cota vai)', () => {
  beforeEach(() => { sessionStorage.clear(); localStorage.clear() })

  it('mostra o total da semana, por tipo de trabalho e por obra, com cache e religadas sem avanço', async () => {
    render(<TemaProvider><Admin api={criarAdminFixture()} /></TemaProvider>)
    await userEvent.click(await screen.findByRole('link', { name: 'Consumo' }))
    expect(await screen.findByText('Gasto na semana')).toBeInTheDocument()
    const tipos = screen.getByRole('region', { name: 'Por tipo de trabalho' })
    expect(within(tipos).getByText('Construção')).toBeInTheDocument()
    const obras = screen.getByRole('region', { name: 'Por obra' })
    const obra = within(obras).getByRole('article', { name: /Eduardo T\. — Orçamento de obra/ })
    expect(within(obra).getByText(/cache 91%/)).toBeInTheDocument()
    expect(within(obra).getByText(/9 sem avançar/)).toBeInTheDocument()
    expect(within(obra).getByText(/Equipe de execução US\$ 22,10/)).toBeInTheDocument()
    const ag = screen.getByRole('region', { name: 'Por agente' })
    expect(within(ag).getByText('Equipe de execução')).toBeInTheDocument()
    expect(within(ag).getByText(/Inspetor de qualidade/)).toBeInTheDocument()
  })

  it('sem dados ainda, explica', async () => {
    const api = criarAdminFixture()
    api.consumo = async () => ({ ok: true, consumo: { obras: [], por_tipo: [], por_agente: [], total_7d: 0 } })
    render(<TemaProvider><Admin api={api} /></TemaProvider>)
    await userEvent.click(await screen.findByRole('link', { name: 'Consumo' }))
    expect(await screen.findByText(/Ainda não chegou consumo/)).toBeInTheDocument()
  })
})
