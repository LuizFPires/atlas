import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { TemaProvider } from '../tema/tema'
import { Admin } from './Admin'
import { criarAdminFixture } from './admin-fixture'

// Luiz (01/12/2026): ver onde as obras dos clientes emperram (4 horas sem avançar, cota acabando) sem esperar o cliente reclamar.
describe('aba Travas (onde as obras emperram)', () => {
  beforeEach(() => { sessionStorage.clear(); localStorage.clear() })

  it('mostra cada obra com as contas da semana e as últimas paradas em palavras simples', async () => {
    render(<TemaProvider><Admin api={criarAdminFixture()} /></TemaProvider>)
    await userEvent.click(await screen.findByRole('link', { name: 'Travas' }))
    const lista = await screen.findByRole('region', { name: 'Obras com travas' })
    const obra = within(lista).getByRole('article', { name: /Eduardo T\. — Orçamento de obra/ })
    expect(within(obra).getByText(/9 sem avançar/)).toBeInTheDocument()
    expect(within(obra).getByText(/3 por cota/)).toBeInTheDocument()
    expect(within(obra).getByText(/falta testar logado no site/)).toBeInTheDocument()
    expect(screen.getByText('Paradas na semana')).toBeInTheDocument()
  })

  it('sem nenhuma parada, diz que está tudo andando', async () => {
    const api = criarAdminFixture()
    api.travas = async () => ({ ok: true, travas: { obras: [], total_7d: 0 } })
    render(<TemaProvider><Admin api={api} /></TemaProvider>)
    await userEvent.click(await screen.findByRole('link', { name: 'Travas' }))
    expect(await screen.findByText(/Nenhuma obra emperrada/)).toBeInTheDocument()
  })
})
