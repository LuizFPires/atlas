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
import { criarConsultaFixture } from './ponte-consulta'

const RELATO = 'quero uma agenda para a minha barbearia onde o cliente marca o horário pelo celular e eu vejo tudo no computador'

test('ideia → estilo → nome: cada Voltar volta uma etapa só, e voltar à ideia não cria outra obra', async () => {
  const user = userEvent.setup()
  const cofre = criarCofreMemoria({ [CHAVE_COFRE]: JSON.stringify({ token: 't', email: 'ze@x.com', nome: 'Zé' }) })
  const obras = criarObrasFixture('Zé')
  render(<TemaProvider><AppDesktop ponte={criarPonteFixture(['--tela=F05'], cofre)} obras={obras} claude={criarClaudeFixture({ conectado: true, conta: 'ze@x.com', plano: 'pro' })} /></TemaProvider>)
  // Luiz (12/12/2026): a obra nova é a pergunta com o microfone grande e o roteiro ao lado; "Prefiro escrever" já abre a ideia no texto.
  await user.click(await screen.findByRole('button', { name: 'Começar a escrever' }))
  expect(await screen.findByRole('heading', { name: 'Conte a sua ideia para o Atlas' })).toBeInTheDocument()
  await user.type(screen.getByRole('textbox', { name: 'O que você contou' }), RELATO)
  await user.click(screen.getByRole('button', { name: 'Pronto, terminei →' }))
  // Perguntas que mudam a construção (14/12/2026): aqui a pessoa pula e o Atlas decide tudo.
  await user.click(await screen.findByRole('button', { name: 'Pular: o Atlas decide tudo' }))
  await user.click(screen.getByRole('button', { name: 'Está certo, criar o visual →' }))
  expect(await screen.findByRole('heading', { name: 'Como o seu sistema vai parecer?' })).toBeInTheDocument()
  expect(obras.criadas).toHaveLength(1)
  // Luiz (29/11/2026): sem botão Voltar nas telas; volta-se pela faixa das etapas no topo, com o que já tinha contado.
  expect(screen.queryByRole('button', { name: /Voltar/ })).toBeNull()
  await user.click(screen.getByRole('button', { name: '1 · A ideia' }))
  // O que foi contado volta junto com a resposta do que faltou.
  expect((await screen.findByRole('textbox', { name: 'O que você contou' }) as HTMLTextAreaElement).value.startsWith(RELATO)).toBe(true)
  await user.click(screen.getByRole('button', { name: 'Pronto, terminei →' }))
  await user.click(await screen.findByRole('button', { name: 'Pular: o Atlas decide tudo' }))
  await user.click(screen.getByRole('button', { name: 'Está certo, criar o visual →' }))
  expect(await screen.findByRole('heading', { name: 'Como o seu sistema vai parecer?' })).toBeInTheDocument()
  expect(obras.criadas).toHaveLength(1)
  // Escolhe o estilo: vai para o nome (as telas são pintadas em segundo plano). Do nome, Voltar volta para o estilo.
  // Luiz (12/12/2026): o visual agora é um dos 10 jeitos de usar.
  // Luiz (18/12/2026 05h38): um toque em "Quero este" já leva ao nome.
  await user.click(await screen.findByRole('button', { name: 'Quero este' }, { timeout: 4000 }))
  expect(await screen.findByRole('heading', { name: 'Hora do batismo.' }, { timeout: 4000 })).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /Voltar/ })).toBeNull()
  await user.click(screen.getByRole('button', { name: '2 · O visual' }))
  expect(await screen.findByRole('heading', { name: 'Como o seu sistema vai parecer?' })).toBeInTheDocument()
}, 30000)

// Luiz (18/12/2026 05h15, 05h42 e 05h52): voltar a uma etapa já feita mostra o que foi decidido (selo Guardado), sem refazer nada.
test('tocar em "2 · O visual" depois de feito mostra o visual guardado e volta para o nome sem refazer', async () => {
  const user = userEvent.setup()
  const cofre = criarCofreMemoria({ [CHAVE_COFRE]: JSON.stringify({ token: 't', email: 'ze@x.com', nome: 'Zé' }) })
  const obras = criarObrasFixture('Zé')
  const consulta = criarConsultaFixture({ estilo: { tipo: 'jeito', nome: 'Cofre', de: 'Topo escuro e folha clara.', cores: null, telas: [], quando: '2026-12-17T22:14:00-03:00' } })
  render(<TemaProvider><AppDesktop ponte={criarPonteFixture(['--tela=F05'], cofre)} obras={obras} consulta={consulta} claude={criarClaudeFixture({ conectado: true, conta: 'ze@x.com', plano: 'pro' })} /></TemaProvider>)
  await user.click(await screen.findByRole('button', { name: 'Começar a escrever' }))
  await user.type(await screen.findByRole('textbox', { name: 'O que você contou' }), RELATO)
  await user.click(screen.getByRole('button', { name: 'Pronto, terminei →' }))
  await user.click(await screen.findByRole('button', { name: 'Pular: o Atlas decide tudo' }))
  await user.click(screen.getByRole('button', { name: 'Está certo, criar o visual →' }))
  await user.click(await screen.findByRole('button', { name: 'Quero este' }, { timeout: 4000 }))
  expect(await screen.findByRole('heading', { name: 'Hora do batismo.' }, { timeout: 4000 })).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: '2 · O visual' }))
  expect(await screen.findByRole('heading', { name: 'O visual que você escolheu' })).toBeInTheDocument()
  expect(screen.queryByRole('heading', { name: 'Como o seu sistema vai parecer?' })).toBeNull()
  await user.click(screen.getByRole('button', { name: 'Voltar para o nome →' }))
  expect(await screen.findByRole('heading', { name: 'Hora do batismo.' })).toBeInTheDocument()
  // Mudar é um toque explícito: abre os jeitos.
  await user.click(screen.getByRole('button', { name: '2 · O visual' }))
  await user.click(await screen.findByRole('button', { name: 'Mudar o visual' }))
  await user.click(screen.getByRole('button', { name: 'Sim, escolher outro visual' }))
  expect(await screen.findByRole('heading', { name: 'Como o seu sistema vai parecer?' })).toBeInTheDocument()
}, 30000)
