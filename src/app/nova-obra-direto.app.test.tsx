// Luiz (18/12/2026 09h25): um clique a menos. "Nova obra" já abre a tela de contar a ideia (falar ou escrever), com as orientações
// que ficavam na tela anterior: a saudação, o "pode contar o tempo que quiser" e os caminhos "Já tem algo pronto?" e "Como funciona?".
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { TemaProvider } from '../tema/tema'
import { AppDesktop } from './AppDesktop'
import { CHAVE_COFRE } from './ativacao-api'
import { criarCofreMemoria, criarPonteFixture } from './ponte'
import { criarClaudeFixture } from './ponte-claude'
import { criarObrasFixture } from './ponte-obras'

function abrir() {
  const cofre = criarCofreMemoria({ [CHAVE_COFRE]: JSON.stringify({ token: 't', email: 'ze@x.com', nome: 'Zé' }) })
  render(<TemaProvider><AppDesktop ponte={criarPonteFixture(['--tela=F05'], cofre)} obras={criarObrasFixture('Zé')} claude={criarClaudeFixture({ conectado: true, conta: 'ze@x.com', plano: 'pro' })} /></TemaProvider>)
}

test('Nova obra já abre falar e escrever lado a lado, com a saudação e as orientações da tela de antes', async () => {
  const user = userEvent.setup()
  abrir()
  expect(await screen.findByRole('heading', { level: 1, name: /O que você quer construir/ })).toBeInTheDocument()
  expect(screen.getByRole('region', { name: 'Conte falando' })).toBeInTheDocument()
  expect(screen.getByRole('textbox', { name: 'O que você contou' })).toBeInTheDocument()
  expect(screen.getByText(/nada é construído antes de você aprovar/)).toBeInTheDocument()
  expect(screen.getByText(/Leia antes e pense no que vai contar/)).toBeInTheDocument()
  expect(screen.getByText(/1 · A ideia/i)).toBeInTheDocument()
  // "Já tem algo pronto?" leva aos outros caminhos e o Voltar traz de volta à ideia.
  await user.click(screen.getByRole('button', { name: /Já tem algo pronto/ }))
  expect(await screen.findByRole('heading', { name: 'O que você já tem?' })).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: '← Voltar' }))
  expect(await screen.findByRole('heading', { level: 1, name: /O que você quer construir/ })).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Como funciona? (1 minuto)' }))
  expect(await screen.findByRole('heading', { name: 'Fazer um sistema é igual construir uma casa.' })).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: '← Contar a minha ideia' }))
  const falar = await screen.findByRole('region', { name: 'Conte falando' })
  expect(within(falar).getByRole('button', { name: 'Começar a falar' })).toBeInTheDocument()
})
