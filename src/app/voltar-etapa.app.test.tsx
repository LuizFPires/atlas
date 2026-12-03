// "Voltar" volta UMA etapa, nunca para o início (pedido urgente do Luiz, 23/11/2026), já na ordem do caminho novo:
// ideia → estilo → nome → telas → contas → começar.
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { TemaProvider } from '../tema/tema'
import { AppDesktop } from './AppDesktop'
import { CHAVE_COFRE } from './ativacao-api'
import { criarCofreMemoria, criarPonteFixture } from './ponte'
import { criarClaudeFixture } from './ponte-claude'
import { criarObrasFixture } from './ponte-obras'

const RELATO = 'quero uma agenda para a minha barbearia onde o cliente marca o horário pelo celular e eu vejo tudo no computador'

test('ideia → estilo → nome: cada Voltar volta uma etapa só, e voltar à ideia não cria outra obra', async () => {
  const user = userEvent.setup()
  const cofre = criarCofreMemoria({ [CHAVE_COFRE]: JSON.stringify({ token: 't', email: 'ze@x.com', nome: 'Zé' }) })
  const obras = criarObrasFixture('Zé')
  render(<TemaProvider><AppDesktop ponte={criarPonteFixture(['--tela=F05'], cofre)} obras={obras} claude={criarClaudeFixture({ conectado: true, conta: 'ze@x.com', plano: 'pro' })} /></TemaProvider>)
  await user.click(await screen.findByRole('button', { name: /Começar do zero/ }))
  expect(await screen.findByRole('heading', { name: 'Conte a sua ideia para o Atlas' })).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Prefiro escrever' }))
  await user.type(screen.getByRole('textbox', { name: 'O que você contou' }), RELATO)
  await user.click(screen.getByRole('button', { name: 'Pronto, terminei →' }))
  // Ideia falada (03/12/2026): o que faltou fica no cartão do que o Atlas entendeu; aqui o Atlas decide.
  await user.click(await screen.findByRole('button', { name: 'O Atlas decide' }))
  await user.click(screen.getByRole('button', { name: 'Está certo, seguir para o visual →' }))
  expect(await screen.findByRole('heading', { name: /Que visual combina com/ })).toBeInTheDocument()
  expect(obras.criadas).toHaveLength(1)
  // Luiz (29/11/2026): sem botão Voltar nas telas; volta-se pela faixa das etapas no topo, com o que já tinha contado.
  expect(screen.queryByRole('button', { name: /Voltar/ })).toBeNull()
  await user.click(screen.getByRole('button', { name: '1 · A ideia' }))
  // O que foi contado volta junto com a resposta do que faltou.
  expect((await screen.findByRole('textbox', { name: 'O que você contou' }) as HTMLTextAreaElement).value.startsWith(RELATO)).toBe(true)
  await user.click(screen.getByRole('button', { name: 'Pronto, terminei →' }))
  await user.click(await screen.findByRole('button', { name: 'O Atlas decide' }))
  await user.click(screen.getByRole('button', { name: 'Está certo, seguir para o visual →' }))
  expect(await screen.findByRole('heading', { name: /Que visual combina com/ })).toBeInTheDocument()
  expect(obras.criadas).toHaveLength(1)
  // Escolhe o estilo: vai para o nome (as telas são pintadas em segundo plano). Do nome, Voltar volta para o estilo.
  await user.type(await screen.findByRole('textbox', { name: 'Sites ou apps que você acha bonitos' }), 'aesop.com{Enter}')
  await user.click(screen.getByRole('button', { name: 'Confiança' }))
  await user.click(screen.getByRole('button', { name: 'Mostrar 3 estilos' }))
  await user.click(await screen.findByRole('button', { name: /e desenhar as telas/ }, { timeout: 4000 }))
  await user.click(await screen.findByRole('button', { name: 'Seguir para o nome →' }, { timeout: 4000 }))
  expect(await screen.findByRole('heading', { name: 'Hora do batismo.' }, { timeout: 4000 })).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /Voltar/ })).toBeNull()
  await user.click(screen.getByRole('button', { name: '2 · O visual' }))
  expect(await screen.findByRole('heading', { name: /Que visual combina com/ })).toBeInTheDocument()
}, 30000)
