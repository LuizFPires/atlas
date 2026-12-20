// Luiz (20/12/2026 15h14): abrir pelo Canteiro uma obra que estava no protótipo caiu na tela de obra NOVA ("O que você quer
// construir?"), com a faixa das etapas acesa até o protótipo e nada respondendo. Na segunda vez abriu certo.
// Causa: enquanto o Atlas confere as telas da obra (adotarImportado, que leva um instante no computador), a tela fica em
// "Minhas obras" sem etapa, e a regra "Nova obra = começar do zero" apagava a obra aberta.
import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { TemaProvider } from '../tema/tema'
import { AppDesktop } from './AppDesktop'
import { CHAVE_COFRE } from './ativacao-api'
import { criarCofreMemoria, criarPonteFixture } from './ponte'
import { criarClaudeFixture } from './ponte-claude'
import { criarObrasFixture } from './ponte-obras'
import { criarPrototipoFixture } from './ponte-prototipo'

test('abrir uma obra do protótipo pelo Canteiro nunca cai na tela de obra nova, mesmo quando conferir as telas demora', async () => {
  const cofre = criarCofreMemoria({ [CHAVE_COFRE]: JSON.stringify({ token: 't', email: 'ze@x.com', nome: 'Zé' }) })
  const base = criarObrasFixture('Zé', ['pregao'])
  const obras = { ...base, situacao: async () => ({ estilo: true, prototipo: true, marca: true, plano: false }) }
  const proto = criarPrototipoFixture(base.raiz())
  let soltar: () => void = () => {}
  const adotar = proto.adotarImportado!.bind(proto)
  proto.adotarImportado = (p: string) => new Promise((ok) => { soltar = () => void adotar(p).then(ok) })
  render(<TemaProvider><AppDesktop ponte={criarPonteFixture(['--tela=F05'], cofre)} obras={obras} prototipo={proto} claude={criarClaudeFixture({ conectado: true, conta: 'ze@x.com', plano: 'pro' })} /></TemaProvider>)
  await userEvent.click(await screen.findByRole('link', { name: 'Canteiro de obras' }))
  await userEvent.click(within(await screen.findByRole('article', { name: /^Pregao/ })).getByRole('button'))
  await act(async () => { await new Promise((r) => setTimeout(r, 50)) })
  expect(screen.queryByRole('heading', { name: /O que você quer construir/ })).toBeNull()
  expect(screen.getByRole('heading', { name: 'Abrindo Pregao...' })).toBeInTheDocument()
  await act(async () => { soltar(); await new Promise((r) => setTimeout(r, 50)) })
  expect(await screen.findByText(/^O protótipo/, { selector: '.at-proto__rotulo' })).toBeInTheDocument()
})
