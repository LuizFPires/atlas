import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { TemaProvider } from '../tema/tema'
import { ContasNoDesenho, FaixaDesenho } from './ContasNoDesenho'
import type { SituacaoContas } from './ponte-ligar-contas'

// Luiz, 18/12/2026 17h20/17h28 (canvas EsperaContas e EsperaContasGuia, aprovados às 17h32): enquanto o Atlas desenha as telas,
// o cliente já vai ligando as contas, com o mesmo passo a passo de sempre. "Prefere depois?" mantém o caminho de antes.

const nada: SituacaoContas = { github: { ligado: false, usuario: null }, supabase: { ligado: false, usuario: null }, hosp: { ligado: false, usuario: null } }
const soGithub: SituacaoContas = { ...nada, github: { ligado: true, usuario: 'ze' } }
const tudo: SituacaoContas = { github: { ligado: true, usuario: 'ze' }, supabase: { ligado: true, usuario: null }, hosp: { ligado: true, usuario: 'ze' } }

beforeEach(() => localStorage.clear())

const montar = (s: SituacaoContas, pasta = 'barbearia') => {
  const onLigar = vi.fn()
  render(<TemaProvider><ContasNoDesenho pasta={pasta} situacao={async () => s} onLigar={onLigar} /></TemaProvider>)
  return { onLigar }
}

test('convida a ligar as contas enquanto desenha, deixa claro que as telas continuam, e mostra o que falta na ordem', async () => {
  const { onLigar } = montar(soGithub)
  const card = await screen.findByRole('region', { name: 'Vamos ligando as contas enquanto o Atlas constrói as suas telas' })
  expect(card).toHaveTextContent('As telas continuam sendo desenhadas enquanto isso.')
  expect(card).toHaveTextContent('1. GitHub · onde fica o código')
  expect(card).toHaveTextContent('Ligada')
  expect(card).toHaveTextContent('2. Supabase · onde ficam os dados')
  expect(card).toHaveTextContent('3. Vercel · onde o sistema fica no ar')
  expect(card).toHaveTextContent('Depois do Supabase')
  await userEvent.click(screen.getByRole('button', { name: 'Ligar agora' }))
  expect(onLigar).toHaveBeenCalledTimes(1)
})

test('"Prefere depois?" esconde o convite desta obra (e continua escondido ao voltar), como antes', async () => {
  montar(nada)
  await userEvent.click(await screen.findByRole('button', { name: 'Ligo depois de aprovar as telas' }))
  expect(screen.queryByRole('region', { name: /Vamos ligando as contas/ })).toBeNull()
  render(<TemaProvider><ContasNoDesenho pasta="barbearia" situacao={async () => nada} onLigar={() => {}} /></TemaProvider>)
  await new Promise((r) => setTimeout(r, 20))
  expect(screen.queryByRole('region', { name: /Vamos ligando as contas/ })).toBeNull()
})

test('todas ligadas: só o recado curto "Contas ligadas.", sem convite', async () => {
  montar(tudo)
  expect(await screen.findByText('Contas ligadas.')).toBeInTheDocument()
  expect(screen.getByText('GitHub, Supabase e Vercel prontos.')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Ligar agora' })).toBeNull()
})

test('não deu para conferir as contas: não mostra nada (segue o caminho de antes)', async () => {
  render(<TemaProvider><ContasNoDesenho pasta="x" situacao={async () => { throw new Error('indisponivel') }} onLigar={() => {}} /></TemaProvider>)
  await new Promise((r) => setTimeout(r, 20))
  expect(screen.queryByRole('region')).toBeNull()
})

test('faixa no topo da tela das contas: as telas continuam, quantas já estão prontas e voltar às telas', async () => {
  const onVoltar = vi.fn()
  const progresso = async () => ({ fase: 'pintando' as const, mapa: Array.from({ length: 12 }, (_, i) => ({ id: `t${i}`, nome: `T${i}` })), telas: Array.from({ length: 5 }, (_, i) => ({ id: `t${i}`, nome: `T${i}`, html: '<div></div>' })) })
  render(<TemaProvider><FaixaDesenho pasta="barbearia" progresso={progresso} onVoltar={onVoltar} /></TemaProvider>)
  const faixa = screen.getByRole('status', { name: 'Suas telas continuam sendo desenhadas' })
  expect(await screen.findByText('· 5 de 12 prontas')).toBeInTheDocument()
  expect(faixa).toHaveTextContent('Suas telas continuam sendo desenhadas')
  await userEvent.click(screen.getByRole('button', { name: 'Voltar às telas →' }))
  expect(onVoltar).toHaveBeenCalled()
})

// Luiz, 18/12/2026 (canvas EsperaPerguntas, "2 de 2"): as perguntas das regras vêm depois das contas. O convite avisa quando
// as contas deixaram de pedir atenção (todas ligadas, "Prefere depois?" ou não deu para conferir).
test('avisa quando as contas já não pedem atenção, para as perguntas das regras entrarem', async () => {
  const aoResolver = vi.fn()
  render(<TemaProvider><ContasNoDesenho pasta="a" situacao={async () => nada} onLigar={() => {}} aoResolver={aoResolver} /></TemaProvider>)
  await userEvent.click(await screen.findByRole('button', { name: 'Ligo depois de aprovar as telas' }))
  expect(aoResolver).toHaveBeenLastCalledWith(true)
  const tudoOk = vi.fn()
  render(<TemaProvider><ContasNoDesenho pasta="b" situacao={async () => tudo} onLigar={() => {}} aoResolver={tudoOk} /></TemaProvider>)
  await vi.waitFor(() => expect(tudoOk).toHaveBeenLastCalledWith(true))
  const falha = vi.fn()
  render(<TemaProvider><ContasNoDesenho pasta="c" situacao={async () => { throw new Error('indisponivel') }} onLigar={() => {}} aoResolver={falha} /></TemaProvider>)
  await vi.waitFor(() => expect(falha).toHaveBeenLastCalledWith(true))
  const falta = vi.fn()
  render(<TemaProvider><ContasNoDesenho pasta="d" situacao={async () => soGithub} onLigar={() => {}} aoResolver={falta} /></TemaProvider>)
  await new Promise((r) => setTimeout(r, 30))
  expect(falta).not.toHaveBeenCalledWith(true)
})
