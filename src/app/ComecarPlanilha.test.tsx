import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { TemaProvider } from '../tema/tema'
import { ComecarPlanilha } from './ComecarPlanilha'
import { criarPlanilhaFixture } from './ponte-planilha'
import { criarArquivosFixture } from './ponte-arquivos'

const montar = () => {
  const onConcluir = vi.fn()
  const criarSubpasta = vi.fn(async (nome: string) => ({ pasta: nome.toLowerCase().replace(/\s+/g, '-') }))
  const planilha = criarPlanilhaFixture()
  const levar = vi.spyOn(planilha, 'levarDados')
  render(<TemaProvider><ComecarPlanilha planilha={planilha} arquivos={criarArquivosFixture()} criarObra={criarSubpasta} onVoltar={() => {}} onConcluir={onConcluir} revelarMs={0} /></TemaProvider>)
  return { onConcluir, criarSubpasta, levar }
}

// Luiz, 19/12/2026 13h26 (M155 item 5; desenho em docs/prototipos/obra-nova-sistema-planilha): um passo por tela, no molde da
// obra nova ("1 DE 3" em cima, um título, um botão verde só); o que cada passo faz não muda.
test('1 de 3: só "Traga a planilha que você usa hoje", o botão e o aviso de que os dados ficam no computador', async () => {
  montar()
  expect(screen.getByText('TENHO UMA PLANILHA · 1 DE 3')).toBeInTheDocument()
  expect(screen.getByRole('heading', { name: 'Traga a planilha que você usa hoje' })).toBeInTheDocument()
  expect(screen.queryByText(/Arquivo › Fazer download/)).toBeNull()
  await userEvent.click(screen.getByRole('button', { name: /Do Google Planilhas/ }))
  expect(screen.getByText(/Arquivo › Fazer download › Excel/)).toBeInTheDocument()
})

test('escolher a planilha cria a obra, lê as abas e mostra a conferência das contas', async () => {
  const { criarSubpasta } = montar()
  expect(screen.getByText(/Seus dados ficam no seu computador/)).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Escolher no computador' }))
  expect(criarSubpasta).toHaveBeenCalledWith('Compras 2026')
  expect(await screen.findByText(/Aba Pedidos/)).toBeInTheDocument()
  expect(screen.getByText('TENHO UMA PLANILHA · 2 DE 3')).toBeInTheDocument()
  expect(await screen.findByText(/Tem macro/)).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Ver o que entendi →' }))
  expect(await screen.findByText('Conferi 214 contas da sua planilha: todas batem.')).toBeInTheDocument()
  expect(screen.getByText('TENHO UMA PLANILHA · 3 DE 3')).toBeInTheDocument()
  expect(screen.getByText('Pedidos de compra')).toBeInTheDocument()
  expect(screen.getByText(/precisa de aprovação/)).toBeInTheDocument()
})

test('o mesmo botão de voz responde, acrescenta e muda; o Atlas mostra o que mudou e segue com os dados levados', async () => {
  const { onConcluir, levar } = montar()
  await userEvent.click(screen.getByRole('button', { name: 'Escolher no computador' }))
  await userEvent.click(await screen.findByRole('button', { name: 'Ver o que entendi →' }))
  await userEvent.click(await screen.findByRole('button', { name: /corrigir o que entendi/i }))
  expect(screen.getByText(/Quer acrescentar algo ou mudar alguma regra/)).toBeInTheDocument()
  expect(screen.getByLabelText(/Responder ou pedir mudança/)).not.toHaveAttribute('placeholder')
  await userEvent.type(screen.getByLabelText(/Responder ou pedir mudança/), 'Quem aprova é o financeiro. Quero foto da nota.')
  await userEvent.click(screen.getByRole('button', { name: 'Enviar para o Atlas' }))
  expect(await screen.findByText('Novo: foto da nota fiscal no pedido')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Está certo, seguir →' }))
  expect(levar).toHaveBeenCalledWith('compras-2026', true)
  expect(onConcluir).toHaveBeenCalledWith(expect.objectContaining({ pasta: 'compras-2026', nome: 'Compras 2026' }))
})

// M65: o porteiro olha também a planilha importada.
test('planilha de um "sistema que constrói sistemas": o Atlas barra, mostra o que pode e o que não pode e "Acha que é engano?"', async () => {
  const planilha = criarPlanilhaFixture()
  vi.spyOn(planilha, 'entender').mockResolvedValue({ resumo: '', entidades: [], relacoes: [], regras: [], relatorios: [], perguntas: [], mudancas: [], aparelho: { celular: '', computador: '' }, politica: { bloqueia: true, sinais: ['aba "agentes que constroem apps"'], situacao: 'livre' } })
  const onConcluir = vi.fn()
  render(<TemaProvider><ComecarPlanilha planilha={planilha} arquivos={criarArquivosFixture()} criarObra={async () => ({ pasta: 'compras-2026' })} onVoltar={() => {}} onConcluir={onConcluir} revelarMs={0} /></TemaProvider>)
  await userEvent.click(screen.getByRole('button', { name: 'Escolher no computador' }))
  await userEvent.click(await screen.findByRole('button', { name: 'Ver o que entendi →' }))
  expect(await screen.findByText(/agentes que constroem apps/)).toBeInTheDocument()
  expect(screen.getByRole('button', { name: /Acha que é engano/ })).toBeInTheDocument()
  expect(onConcluir).not.toHaveBeenCalled()
})
