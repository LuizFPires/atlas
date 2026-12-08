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

test('tela 2: trabalhando neste computador, com os minutos do GitHub', () => {
  const n: NuvemDaObra = { com: 'computador', devolvendo: false, minutos, pausada: false }
  render(<CartaoOndeTrabalha nuvem={n} onJeito={vi.fn()} />)
  const c = screen.getByRole('region', { name: 'Onde a obra está trabalhando' })
  expect(within(c).getByRole('listitem', { current: true })).toHaveTextContent('Neste computador')
  expect(c).toHaveTextContent('Pode desligar quando quiser.')
  const m = screen.getByRole('region', { name: 'Minutos grátis do GitHub' })
  expect(within(m).getByRole('progressbar')).toHaveAttribute('aria-valuenow', '29')
  expect(m).toHaveTextContent('1.420 de 2.000 minutos sobrando')
})

test('tela 6 no computador: a nuvem está devolvendo a obra', () => {
  render(<CartaoOndeTrabalha nuvem={{ com: 'nuvem', devolvendo: true, minutos, pausada: false }} onJeito={vi.fn()} />)
  const c = screen.getByRole('region', { name: 'Onde a obra está trabalhando' })
  expect(c).toHaveTextContent(/voltando para o computador/i)
  expect(c).toHaveTextContent('A nuvem termina a etapa que estava fazendo, guarda no GitHub e entrega a obra.')
})

test('jeito de trabalhar: "Só com o computador ligado" e voltar a usar a nuvem', async () => {
  const onJeito = vi.fn()
  const { rerender } = render(<CartaoOndeTrabalha nuvem={{ com: null, devolvendo: false, minutos: null, pausada: false }} onJeito={onJeito} />)
  await userEvent.click(screen.getByRole('button', { name: 'Só com o computador ligado' }))
  expect(onJeito).toHaveBeenCalledWith('computador')
  rerender(<CartaoOndeTrabalha nuvem={{ com: null, devolvendo: false, minutos: null, pausada: true }} onJeito={onJeito} />)
  expect(screen.getByRole('region', { name: 'Onde a obra está trabalhando' })).toHaveTextContent('Desligado, a obra espera o computador ligar.')
  await userEvent.click(screen.getByRole('button', { name: 'Usar a nuvem também' }))
  expect(onJeito).toHaveBeenLastCalledWith('nuvem')
  expect(screen.queryByRole('region', { name: 'Minutos grátis do GitHub' })).toBeNull()
})
