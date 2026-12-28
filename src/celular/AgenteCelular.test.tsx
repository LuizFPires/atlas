import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { lerPercebeu } from '../app/sucesso/ponte-sucesso'
import { MIN } from '../app/sucesso/sinais'
import { AgenteCelular, type TelaDoCelular } from './AgenteCelular'

const aviso = { titulo: 'O GitHub saiu do computador', texto: 'Nada se perdeu.', passos: [], acao: 'cel-contas' as const }
const tela = (notebook: object, x: Partial<TelaDoCelular> = {}): TelaDoCelular => ({
  tela: 'contas', papel: 'passo', obraId: 'o1', pausado: false, abrirContas: vi.fn(), abrirObra: vi.fn(), abrirNotebook: vi.fn(), conversar: vi.fn(),
  estado: { computador: { ligado: true }, notebook: { olha: true, ...notebook } } as never, ...x,
})
beforeEach(() => { localStorage.clear(); vi.useFakeTimers({ shouldAdvanceTime: true }) })
afterEach(() => { vi.useRealTimers() })
const passar = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms) })
const toque = () => userEvent.setup({ advanceTimers: vi.advanceTimersByTime })

test('travou no celular: o notebook olha e a resposta aparece aqui, com o botão que o celular faz', async () => {
  const pedir = vi.fn(async () => ({ id: 'aabbccdd', obra_id: 'o1' }))
  const t = tela({})
  const { rerender } = render(<AgenteCelular t={t} api={{ pedir }} />)
  await passar(3 * MIN + 6000)
  expect(pedir).toHaveBeenCalledWith('olhar', 'o1', expect.objectContaining({ sinal: 'parado', tela: 'contas' }))
  rerender(<AgenteCelular t={{ ...t, estado: tela({ percebeu: { pedido: 'aabbccdd', em: new Date().toISOString(), aviso } }).estado }} api={{ pedir }} />)
  await passar(3000)
  await toque().click(screen.getByRole('button', { name: 'Ligar pelo celular' }))
  expect(t.abrirContas).toHaveBeenCalled()
})
test('notebook desligado ou com Atlas antigo: não pede nada', async () => {
  const pedir = vi.fn()
  render(<AgenteCelular t={tela({ olha: false })} api={{ pedir }} />)
  await passar(5 * MIN); expect(pedir).not.toHaveBeenCalled()
})
test('o computador percebeu com a pessoa longe: aparece uma vez, com a obra certa', async () => {
  const t = tela({ percebeu: { em: new Date().toISOString(), obra: 'o2', aviso: { ...aviso, acao: 'cel-obra' } } }, { papel: 'livre' })
  render(<AgenteCelular t={t} api={{ pedir: vi.fn() }} />)
  await toque().click(screen.getByRole('button', { name: 'Abrir a obra' }))
  expect(t.abrirObra).toHaveBeenCalledWith('o2')
  expect(screen.queryByText(aviso.titulo)).toBeNull()
})
test('o que vem do servidor é conferido: ação do computador ou texto estranho não passa', () => {
  const em = new Date().toISOString()
  expect(lerPercebeu({ em, aviso: { ...aviso, acao: 'ligar-github' } })).toBeNull()
  expect(lerPercebeu({ em, nada: true, pedido: 'aabbccdd' })).toEqual({ em, nada: true, pedido: 'aabbccdd' })
  expect(lerPercebeu({ em: 'x', aviso })).toBeNull()
})
