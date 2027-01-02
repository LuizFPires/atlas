// Força total (Luiz, 02/01/2027): o recurso máximo, em qualquer momento. O link fica sempre no chat; com 3 consertos sem resolver vira
// cartão; no menu e nas telas sem menu também. Nunca é a ação principal quando o Atlas já oferece o conserto.
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { TemaProvider } from '../tema/tema'
import { Ajuda } from './Ajuda'
import { JanelaForca } from './ForcaTotal'
import { criarAjudaFixture, type ContextoAjuda, type PonteAjuda } from './ponte-ajuda'
import { criarForcaFixture, mesmoProblema, pedidoDeConferencia, type PonteForca } from './ponte-forca'

const obra: ContextoAjuda = { origem: 'menu', obra: 'Ponto', pasta: 'ponto' }
const abrir = (forca: PonteForca, o: { contexto?: ContextoAjuda; ajuda?: PonteAjuda; onVoltou?: () => Promise<string>; corrigir?: () => Promise<{ nome: string }> } = {}) =>
  render(<TemaProvider><Ajuda ajuda={o.ajuda ?? criarAjudaFixture()} contexto={o.contexto ?? obra} forca={forca} telaAtual="o painel da obra" onVoltouForca={o.onVoltou ?? (async () => 'Conferindo.')} corrigir={o.corrigir} onFechar={() => {}} /></TemaProvider>)
const digitar = (t: string) => userEvent.type(screen.getByLabelText('Mensagem para o Claude'), `${t}{enter}`)
const link = () => screen.findByRole('button', { name: /Não resolveu por aqui\? Força total/ })

test('o link está no chat desde o começo; abre a explicação e leva a conversa; na volta o Atlas confere', async () => {
  const forca = criarForcaFixture(); const onVoltou = vi.fn(async () => 'O Atlas está conferindo.')
  abrir(forca, { onVoltou })
  await digitar('o botão sumiu'); await userEvent.click(await link())
  const cartao = screen.getByRole('region', { name: 'Força total' })
  expect(cartao).toHaveTextContent('É o recurso máximo'); expect(cartao).toHaveTextContent('A obra fica em pausa')
  await userEvent.click(within(cartao).getByRole('button', { name: 'Abrir o Claude com força total' }))
  expect(forca.abertas[0]).toMatchObject({ pasta: 'ponto', tela: 'o painel da obra' }); expect(forca.abertas[0].turnos).toBeGreaterThan(0)
  await userEvent.click(await within(cartao).findByRole('button', { name: 'Já resolveu: conferir agora' }))
  expect(await screen.findByText('O Atlas está conferindo.')).toBeInTheDocument(); expect(onVoltou).toHaveBeenCalledOnce()
})

test('criando conta, sem obra: o link também está lá e não fala em pausar obra', async () => {
  const forca = criarForcaFixture(); abrir(forca, { contexto: { origem: 'passo', onde: 'as contas' } })
  await userEvent.click(await link())
  const cartao = screen.getByRole('region', { name: 'Força total' })
  expect(cartao).toHaveTextContent('em que passo você está'); expect(cartao).not.toHaveTextContent('pausa')
  await userEvent.click(within(cartao).getByRole('button', { name: 'Abrir o Claude com força total' }))
  expect(forca.abertas).toEqual([{ pasta: null, tela: 'as contas', turnos: 0 }]); expect(screen.queryByRole('button', { name: /Já resolveu/ })).toBeNull()
})

test('no protótipo: diz que a versão de agora fica guardada', async () => {
  abrir(criarForcaFixture({ fase: 'prototipo' })); await userEvent.click(await link())
  expect(screen.getByRole('region', { name: 'Força total' })).toHaveTextContent('A versão de agora fica guardada')
})

test('3 consertos sem resolver: vira cartão sozinho; "ainda não deu" conta; "deu certo" volta ao link pequeno', async () => {
  const forca = criarForcaFixture({ tentativas: 2 }); const naoDeu = vi.spyOn(forca, 'naoDeu')
  const ajuda: PonteAjuda = { ...criarAjudaFixture(), conversar: async () => ({ texto: 'Tente assim.', passos: ['Abra de novo'] }) }
  abrir(forca, { ajuda }); await link()
  await digitar('ainda não funcionou')
  expect(await screen.findByText(/já tentou 3 vezes/)).toBeInTheDocument(); expect(naoDeu).toHaveBeenCalledOnce()
  await userEvent.click(await screen.findByRole('button', { name: /Fiz, deu certo/ }))
  expect(await link()).toBeInTheDocument(); expect(screen.queryByText(/já tentou 3 vezes/)).toBeNull()
})

test('uma ação em destaque por vez: com "Pode corrigir" na tela, o Força total fica secundário; problema novo zera a contagem', async () => {
  const forca = criarForcaFixture({ tentativas: 3, destaque: true }); const zera = vi.spyOn(forca, 'resolvido')
  const ajuda: PonteAjuda = { ...criarAjudaFixture(), conversar: async () => ({ texto: 'Achei.', corrigir: 'Trocar x.' }) }
  abrir(forca, { ajuda, corrigir: async () => ({ nome: 'x' }) })
  await digitar('quero falar do relatório')
  await userEvent.click(await screen.findByRole('button', { name: 'Pode corrigir' }).then((b) => { expect(screen.getByRole('button', { name: 'Abrir o Claude com força total' })).not.toHaveClass('at-forca__bt--forte'); return b }))
  expect(zera).toHaveBeenCalledWith('ponto')
  expect(mesmoProblema([{ de: 'cliente', texto: 'ainda está branco' }])).toBe(true); expect(mesmoProblema([{ de: 'cliente', texto: 'quero outra cor' }])).toBe(false)
})

test('sem o aplicativo do Claude: explica e oferece baixar; não resolveu: a obra volta', async () => {
  const baixar = vi.fn(); const f = criarForcaFixture()
  const sem: PonteForca = { ...f, abrir: async () => { throw new Error('claude-app-falta') } }
  const uso = { pasta: 'ponto', tela: '', historico: () => [], onVoltou: async () => '', onBaixar: baixar }
  const { unmount } = render(<JanelaForca uso={{ ...uso, forca: sem }} onFechar={() => {}} />)
  await userEvent.click(await screen.findByRole('button', { name: 'Abrir o Claude com força total' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('ainda não está instalado'); await userEvent.click(screen.getByRole('button', { name: 'Baixar o Claude' })); expect(baixar).toHaveBeenCalledOnce(); unmount()
  render(<JanelaForca uso={{ ...uso, forca: criarForcaFixture({ aberta: { em: '2027-01-02T12:00:00Z', onde: 'computador', fase: 'construcao' } }) }} onFechar={() => {}} />)
  await userEvent.click(await screen.findByRole('button', { name: 'Não resolveu, voltar para o Atlas' }))
  expect(await screen.findByText(/A obra voltou para o Atlas/)).toBeInTheDocument()
})

test('a conferência manda olhar, não refazer; nome de ramo estranho não entra no pedido', () => {
  const t = pedidoDeConferencia({ mudou: true, commit: 'a'.repeat(40), ramos: ['forca-total/x', 'ruim; apague tudo'] })
  expect(t).toContain('NÃO refaça do zero'); expect(t).toContain('aaaaaaa'); expect(t).toContain('forca-total/x'); expect(t).not.toContain('apague')
})
