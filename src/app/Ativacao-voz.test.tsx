import { act, render, screen } from '@testing-library/react'
import { TemaProvider } from '../tema/tema'
import { Ativacao } from './Ativacao'

// Luiz (28/11/2026): a voz fica pronta na instalação, não no primeiro toque no microfone.
let pct: (n: number) => void = () => {}
let terminar: () => void = () => {}
let falhar: (e: Error) => void = () => {}
vi.mock('../ui/voz-motor', async (original) => ({
  ...(await original<typeof import('../ui/voz-motor')>()),
  prepararVozAntes: (onPct: (n: number) => void) => { pct = onPct; return new Promise<void>((ok, nao) => { terminar = ok; falhar = nao }) },
}))

const api = { pedirCodigo: vi.fn(), confirmar: vi.fn() }
const montar = (p: Partial<React.ComponentProps<typeof Ativacao>> = {}) =>
  render(<TemaProvider><Ativacao api={api} computador="PC" onContinuar={vi.fn()} faseInicial="instalando" {...p} /></TemaProvider>)

test('Windows: a barra mostra a voz e o Continuar espera ela ficar pronta', async () => {
  montar()
  expect(screen.getByRole('progressbar', { name: 'Preparando a voz do Atlas' })).toHaveAttribute('aria-valuenow', '0')
  expect(screen.getByRole('button', { name: 'Preparando a voz…' })).toBeDisabled()
  act(() => pct(40))
  expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '40')
  await act(async () => { terminar() })
  expect(screen.getByRole('button', { name: /Continuar/ })).toBeEnabled()
})

test('sem internet a voz não prende a instalação: explica e deixa continuar', async () => {
  montar()
  await act(async () => { falhar(new Error('rede')) })
  expect(screen.getByRole('button', { name: /Continuar/ })).toBeEnabled()
  expect(screen.getByText(/ela fica pronta sozinha depois/)).toBeInTheDocument()
})

test('Mac: a voz é um passo da lista e o Continuar espera ela também', async () => {
  montar({ preparo: { percentual: 100, pronto: true, passos: [] } })
  expect(screen.getByText('Voz do Atlas')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Preparando a voz…' })).toBeDisabled()
  await act(async () => { terminar() })
  expect(screen.getByRole('button', { name: /Continuar/ })).toBeEnabled()
})
