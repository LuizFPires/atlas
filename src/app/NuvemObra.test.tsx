// M96 partes 6, 7 e 9 no computador: onde a obra trabalha, minutos do GitHub, voltando para o computador e o jeito de trabalhar.
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { CartaoOndeTrabalha } from './Nuvem'
import { textoMinutos, pctUsado } from './nuvem-textos'
import type { NuvemDaObra } from './ponte-nuvem'

const minutos = { total: 2000, sobrando: 1420, renova: '2027-01-01', estimado: false }

test('textos dos minutos: "1.420 de 2.000 minutos sobrando · dá para ~23 h de obra · renova dia 1º"', () => {
  expect(textoMinutos(minutos)).toBe('1.420 de 2.000 minutos sobrando · dá para ~23 h de obra · renova dia 1º')
  expect(pctUsado(minutos)).toBe(29)
  expect(textoMinutos({ ...minutos, sobrando: 40, estimado: true })).toBe('40 de 2.000 minutos sobrando · menos de 1 hora de obra · renova dia 1º · estimado')
})

test('tela 2: trabalhando agora neste computador, a chave da nuvem ligada e os minutos do GitHub', () => {
  const n: NuvemDaObra = { com: 'computador', devolvendo: false, minutos, pausada: false }
  render(<CartaoOndeTrabalha nuvem={n} onJeito={vi.fn()} />)
  const c = screen.getByRole('region', { name: 'Onde a obra está trabalhando' })
  expect(c).toHaveTextContent('Trabalhando agora: neste computador')
  expect(within(c).getByRole('switch', { name: 'Continuar na nuvem quando eu desligar' })).toHaveAttribute('aria-checked', 'true')
  expect(c).toHaveTextContent('Ligada. A nuvem do seu GitHub assume em 1 a 2 minutos.')
  expect(c).toHaveTextContent('Você não precisa fazer nada. Pode desligar o computador quando quiser.')
  const m = screen.getByRole('region', { name: 'Minutos grátis do GitHub' })
  expect(within(m).getByRole('progressbar')).toHaveAttribute('aria-valuenow', '29')
  expect(m).toHaveTextContent('1.420 de 2.000 minutos sobrando')
})

test('na nuvem e ninguém trabalhando: a linha de cima diz onde está', () => {
  const { rerender } = render(<CartaoOndeTrabalha nuvem={{ com: 'nuvem', devolvendo: false, minutos: null, pausada: false }} onJeito={vi.fn()} />)
  expect(screen.getByRole('region', { name: 'Onde a obra está trabalhando' })).toHaveTextContent('Trabalhando agora: na nuvem do seu GitHub')
  rerender(<CartaoOndeTrabalha nuvem={{ com: null, devolvendo: false, minutos: null, pausada: false }} onJeito={vi.fn()} />)
  expect(screen.getByRole('region', { name: 'Onde a obra está trabalhando' })).toHaveTextContent('Ninguém trabalhando agora')
})

test('tela 6 no computador: a nuvem está devolvendo a obra', () => {
  render(<CartaoOndeTrabalha nuvem={{ com: 'nuvem', devolvendo: true, minutos, pausada: false }} onJeito={vi.fn()} />)
  const c = screen.getByRole('region', { name: 'Onde a obra está trabalhando' })
  expect(c).toHaveTextContent(/voltando para o computador/i)
  expect(c).toHaveTextContent('A nuvem termina a etapa que estava fazendo, guarda no GitHub e entrega a obra.')
})

test('jeito de trabalhar: a chave desliga a nuvem e liga de novo', async () => {
  const onJeito = vi.fn()
  const { rerender } = render(<CartaoOndeTrabalha nuvem={{ com: null, devolvendo: false, minutos: null, pausada: false }} onJeito={onJeito} />)
  await userEvent.click(screen.getByRole('switch', { name: 'Continuar na nuvem quando eu desligar' }))
  expect(onJeito).toHaveBeenCalledWith('computador')
  rerender(<CartaoOndeTrabalha nuvem={{ com: null, devolvendo: false, minutos: null, pausada: true }} onJeito={onJeito} />)
  const c = screen.getByRole('region', { name: 'Onde a obra está trabalhando' })
  expect(within(c).getByRole('switch', { name: 'Continuar na nuvem quando eu desligar' })).toHaveAttribute('aria-checked', 'false')
  expect(c).toHaveTextContent('Desligada. Desligou o computador, a obra espera ele ligar.')
  await userEvent.click(within(c).getByRole('switch', { name: 'Continuar na nuvem quando eu desligar' }))
  expect(onJeito).toHaveBeenLastCalledWith('nuvem')
  expect(screen.queryByRole('region', { name: 'Minutos grátis do GitHub' })).toBeNull()
})
