// Luiz, 13/12/2026 (14h22): modelos de mensagem do representante (ideia 3 das referências de CRM).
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
  await userEvent.click(screen.getByRole('link', { name: 'Carteira' }))
  return api
}

describe('modelos de mensagem', () => {
  beforeEach(() => { sessionStorage.clear(); localStorage.clear(); window.history.replaceState(null, '', '/representante') })

  it('"Mensagem pronta" num lead: escolhe o modelo, o texto sai com o nome dela e manda no WhatsApp ou por e-mail', async () => {
    await entrar()
    await userEvent.click(await screen.findByRole('button', { name: 'Mensagem pronta para Juliana Reis' }))
    const g = screen.getByRole('dialog', { name: 'Mensagem para Juliana Reis' })
    await userEvent.click(within(g).getByRole('button', { name: 'Como está indo?' }))
    const texto = within(g).getByLabelText('Mensagem') as HTMLTextAreaElement
    expect(texto.value).toMatch(/^Oi, Juliana! Como está indo com o Atlas\?/)
    await userEvent.type(texto, ' Abraço!')
    expect(within(g).getByRole('link', { name: 'Mandar no WhatsApp' })).toHaveAttribute('href', expect.stringContaining(encodeURIComponent('Abraço!')))
    expect(within(g).getByRole('link', { name: 'Mandar por e-mail' })).toHaveAttribute('href', expect.stringMatching(/^mailto:juliana@exemplo\.com\.br\?subject=Como%20est%C3%A1%20indo%3F/))
  })

  it('"Modelos de mensagem": cria um modelo novo, salva, e ele aparece na hora de mandar', async () => {
    const api = criarRepresentanteFixture()
    const salvar = vi.spyOn(api, 'salvarModelos')
    await entrar(api)
    await userEvent.click(await screen.findByRole('button', { name: 'Modelos de mensagem' }))
    const g = screen.getByRole('dialog', { name: 'Modelos de mensagem' })
    expect(g).toHaveTextContent('{primeiro_nome}')
    await userEvent.click(within(g).getByRole('button', { name: 'Novo modelo' }))
    await userEvent.type(within(g).getByLabelText('Título do modelo 5'), 'Feliz Natal')
    await userEvent.type(within(g).getByLabelText('Texto do modelo 5'), 'Feliz Natal, {{primeiro_nome}!')
    await userEvent.click(within(g).getByRole('button', { name: 'Salvar os modelos' }))
    await waitFor(() => expect(salvar).toHaveBeenCalled())
    expect(salvar.mock.calls[0][0]).toHaveLength(5)
    expect(salvar.mock.calls[0][0][4]).toMatchObject({ titulo: 'Feliz Natal', texto: 'Feliz Natal, {primeiro_nome}!' })
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Modelos de mensagem' })).toBeNull())
    await userEvent.click(screen.getByRole('button', { name: 'Mensagem pronta para Juliana Reis' }))
    await userEvent.click(within(screen.getByRole('dialog', { name: 'Mensagem para Juliana Reis' })).getByRole('button', { name: 'Feliz Natal' }))
    expect((screen.getByLabelText('Mensagem') as HTMLTextAreaElement).value).toBe('Feliz Natal, Juliana!')
  })
})
