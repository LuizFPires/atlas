// Luiz, 13/12/2026 (14h22): o sininho de avisos no painel do representante.
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { TemaProvider } from '../tema/tema'
import { Representante } from './Representante'
import { criarRepresentanteFixture } from './representante-fixture'

const entrar = async () => {
  render(<TemaProvider><Representante api={criarRepresentanteFixture()} /></TemaProvider>)
  await userEvent.type(await screen.findByLabelText('Seu e-mail'), 'marina@exemplo.com.br')
  await userEvent.type(screen.getByLabelText('Senha'), 'senha-de-teste')
  await userEvent.click(screen.getByRole('button', { name: /^Entrar/ }))
  await screen.findByRole('heading', { name: /Olá, Marina/ })
}

describe('avisos (sininho)', () => {
  beforeEach(() => { sessionStorage.clear(); localStorage.clear(); window.history.replaceState(null, '', '/representante') })

  it('o sino mostra quantos avisos novos; abre a lista, e tocar num aviso leva à tela certa e marca como lido', async () => {
    await entrar()
    await userEvent.click(await screen.findByRole('button', { name: /^Avisos \(/ }))
    const g = screen.getByRole('dialog', { name: 'Avisos' })
    // Espera a carteira chegar (o aviso de pagamento atrasado depende dela) antes de contar.
    await within(g).findByText('Pagamento atrasado: Oficina do Tonho')
    const sino = screen.getByRole('button', { name: /^Avisos \(\d+ novos?\)$/ })
    const n = Number(/\((\d+)/.exec(sino.getAttribute('aria-label') ?? '')![1])
    expect(n).toBeGreaterThan(0)
    await userEvent.click(within(g).getByRole('button', { name: /Pagamento atrasado: Oficina do Tonho/ }))
    expect(screen.queryByRole('dialog', { name: 'Avisos' })).toBeNull()
    expect(screen.getByRole('link', { name: 'Carteira' })).toHaveAttribute('aria-current', 'page')
    expect(await screen.findByRole('button', { name: `Avisos (${n - 1} ${n - 1 === 1 ? 'novo' : 'novos'})` })).toBeInTheDocument()
  })

  it('"Marcar tudo como lido" zera o número; os avisos continuam na lista, sem destaque', async () => {
    await entrar()
    await userEvent.click(await screen.findByRole('button', { name: /^Avisos \(\d+ novos?\)$/ }))
    const g = screen.getByRole('dialog', { name: 'Avisos' })
    await within(g).findByText('Pagamento atrasado: Oficina do Tonho')
    await userEvent.click(within(g).getByRole('button', { name: 'Marcar tudo como lido' }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Avisos (nenhum novo)' })).toBeInTheDocument())
    expect(within(g).getByText(/Pagamento atrasado/)).toBeInTheDocument()
  })
})
