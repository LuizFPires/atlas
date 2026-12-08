import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { TemaProvider } from '../tema/tema'
import { act } from 'react'
import { ContasProntas, motivoDasContas, todasLigadas } from './ContasProntas'
import type { SituacaoContas } from './ponte-ligar-contas'

const tudo: SituacaoContas = { github: { ligado: true, usuario: 'appbomdia' }, supabase: { ligado: true, usuario: null }, hosp: { ligado: true, usuario: 'luiz-pires' } }

test('todas ligadas só quando GitHub, Supabase e Vercel estão ligados', () => {
  expect(todasLigadas(tudo)).toBe(true)
  expect(todasLigadas({ ...tudo, hosp: { ligado: false, usuario: null } })).toBe(false)
  expect(todasLigadas(null)).toBe(false)
})

test('segunda obra: mostra as contas já ligadas e segue com um clique (sem passo a passo de criar conta)', async () => {
  const onContinuar = vi.fn()
  const onOutras = vi.fn()
  render(<TemaProvider><ContasProntas situacao={tudo} onContinuar={onContinuar} onOutras={onOutras} /></TemaProvider>)
  expect(screen.getByText('As suas contas já estão ligadas neste computador.')).toBeInTheDocument()
  expect(screen.getByText(/ligado como appbomdia/)).toBeInTheDocument()
  expect(screen.getByText(/ligado como luiz-pires/)).toBeInTheDocument()
  expect(screen.queryByText(/O GitHub é um cofre/)).not.toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Continuar →' }))
  expect(onContinuar).toHaveBeenCalled()
  await userEvent.click(screen.getByRole('button', { name: 'Quero usar outras contas nesta obra' }))
  expect(onOutras).toHaveBeenCalled()
})

// Luiz, 08/12/2026: "não ficar perguntando toda vez que for criar uma nova obra". Tudo ligado: segue sozinho em 3 s.
test('todas ligadas: segue sozinho em 3 segundos; "usar outras contas" segura', () => {
  vi.useFakeTimers()
  try {
    const onContinuar = vi.fn()
    const { unmount } = render(<TemaProvider><ContasProntas situacao={tudo} onContinuar={onContinuar} onOutras={() => {}} /></TemaProvider>)
    expect(screen.getByText(/Seguindo sozinho em 3 s/)).toBeInTheDocument()
    for (let i = 0; i < 4; i++) act(() => { vi.advanceTimersByTime(1000) })
    expect(onContinuar).toHaveBeenCalledTimes(1)
    unmount()
    const outro = vi.fn()
    render(<TemaProvider><ContasProntas situacao={tudo} onContinuar={outro} onOutras={() => {}} /></TemaProvider>)
    act(() => { screen.getByRole('button', { name: 'Quero usar outras contas nesta obra' }).click() })
    act(() => { vi.advanceTimersByTime(5000) })
    expect(outro).not.toHaveBeenCalled()
  } finally { vi.useRealTimers() }
})

// Luiz, 08/12/2026: quando uma conta cai, dizer qual e por quê (e que as outras continuam ligadas).
test('o porquê: quais continuam ligadas, qual caiu e o motivo', () => {
  expect(motivoDasContas({ ...tudo, hosp: { ligado: false, usuario: null } })).toBe('O GitHub e o Supabase continuam ligados. Falta só a Vercel: o login dela neste computador saiu (acontece depois de muito tempo sem usar ou quando a senha muda). É só entrar de novo, uma vez.')
  expect(motivoDasContas({ ...tudo, supabase: { ligado: false, usuario: null, recusada: true } as never })).toBe('O GitHub e a Vercel continuam ligados. Falta só o Supabase: a chave dele neste computador foi recusada (venceu ou foi apagada no site). É só entrar de novo, uma vez.')
  expect(motivoDasContas({ github: { ligado: false, usuario: null }, supabase: { ligado: false, usuario: null }, hosp: { ligado: false, usuario: null } })).toBeNull()
  expect(motivoDasContas(tudo)).toBeNull()
})
