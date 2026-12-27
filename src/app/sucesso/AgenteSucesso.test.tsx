import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { AgenteSucesso } from './AgenteSucesso'
import { MIN } from './sinais'

const aviso = { titulo: 'Falta autorizar o Atlas no GitHub', texto: 'Entrar no site não basta.', passos: ['Cole o código.'], acao: 'codigo-github' }
beforeEach(() => { vi.useFakeTimers({ shouldAdvanceTime: true }) })
afterEach(() => { vi.useRealTimers() })
const passar = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms) })

test('parou no passo do GitHub: investiga, fala primeiro e o botão leva à página do código', async () => {
  const investigar = vi.fn(async () => aviso as never); const abrir = vi.fn()
  render(<><p>Escreva o código</p><AgenteSucesso ponte={{ investigar }} tela="ligar-github" papel="passo" pasta="loja" acoes={{ 'codigo-github': abrir }} onConversar={() => {}} /></>)
  await passar(2 * MIN); expect(investigar).not.toHaveBeenCalled()
  await passar(MIN + 6000)
  expect(investigar).toHaveBeenCalledWith(expect.objectContaining({ sinal: 'parado', tela: 'ligar-github', pasta: 'loja', acoes: ['codigo-github', 'conversar'] }))
  expect(screen.getByText('Falta autorizar o Atlas no GitHub')).toBeInTheDocument()
  await userEvent.setup({ advanceTimers: vi.advanceTimersByTime }).click(screen.getByRole('button', { name: 'Abrir github.com/login/device' }))
  expect(abrir).toHaveBeenCalled(); expect(screen.queryByText(aviso.titulo)).toBeNull()
})
test('não travou, ou a pessoa já saiu da tela: nada aparece', async () => {
  const { rerender } = render(<AgenteSucesso ponte={{ investigar: async () => null }} tela="a" papel="passo" acoes={{}} onConversar={() => {}} />)
  await passar(4 * MIN); expect(screen.queryByRole('status')).toBeNull()
  let responder: (v: never) => void = () => {}
  rerender(<AgenteSucesso ponte={{ investigar: () => new Promise((r) => { responder = r }) }} tela="b" papel="passo" acoes={{}} onConversar={() => {}} />)
  await passar(4 * MIN)
  rerender(<AgenteSucesso ponte={{ investigar: async () => null }} tela="c" papel="passo" acoes={{}} onConversar={() => {}} />)
  await act(async () => { responder({ ...aviso, acao: 'conversar' } as never) })
  expect(screen.queryByText(aviso.titulo)).toBeNull()
})
test('"Não é isso" leva o que aconteceu para a conversa; com a conversa aberta, ele não olha', async () => {
  const conversar = vi.fn(); const investigar = vi.fn(async () => aviso as never)
  const props = { ponte: { investigar }, tela: 'ligar-github', papel: 'passo' as const, acoes: { 'codigo-github': () => {} }, onConversar: conversar }
  const { rerender } = render(<AgenteSucesso {...props} pausado />)
  await passar(10 * MIN); expect(investigar).not.toHaveBeenCalled()
  rerender(<AgenteSucesso {...props} />)
  await passar(4 * MIN)
  await userEvent.setup({ advanceTimers: vi.advanceTimersByTime }).click(screen.getByRole('button', { name: 'Não é isso' }))
  expect(conversar).toHaveBeenCalledWith(expect.objectContaining({ titulo: aviso.titulo }))
})
