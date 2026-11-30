import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { TemaProvider } from '../tema/tema'
import { AvisosDaObra } from './AvisosDaObra'
import { criarAvisosFixture } from './ponte-avisos'

const obra = { nome: 'Agenda da Barbearia do Zé', pasta: 'agenda' }
const montar = (avisos = criarAvisosFixture(), p: Partial<React.ComponentProps<typeof AvisosDaObra>> = {}) => {
  render(<TemaProvider><AvisosDaObra obra={obra} avisos={avisos} onVoltar={() => {}} {...p} /></TemaProvider>)
  return avisos
}

test('quadro AvisosUsar: cada aviso com liga/desliga, horário calmo, números do dia e o iPhone', async () => {
  montar()
  expect(await screen.findByRole('switch', { name: 'Lembrete do horário' })).toBeChecked()
  expect(screen.getByRole('switch', { name: 'Aviso de horário cancelado' })).not.toBeChecked()
  expect(screen.getByText(/nenhum aviso entre 21h e 8h/)).toBeInTheDocument()
  const numeros = screen.getByRole('region', { name: 'Como está indo' })
  expect(within(numeros).getByText('32')).toBeInTheDocument()
  expect(within(numeros).getByText(/de 36 que responderam/)).toBeInTheDocument()
  expect(screen.getByText(/5 clientes de iPhone/)).toBeInTheDocument()
  expect(screen.getByText(/R\$ 0 POR MÊS/)).toBeInTheDocument()
})

test('liga e desliga um aviso de verdade', async () => {
  const avisos = montar()
  const user = userEvent.setup()
  await user.click(await screen.findByRole('switch', { name: 'Aviso de horário cancelado' }))
  expect(screen.getByRole('switch', { name: 'Aviso de horário cancelado' })).toBeChecked()
  expect((await avisos.resumo('agenda')).ativo && (await avisos.resumo('agenda') as { tipos: { id: string; ligado: boolean }[] }).tipos.find((t) => t.id === 'cancelado')?.ligado).toBe(true)
})

test('teste no celular do dono: diz que foi; sem o celular do dono inscrito, ensina a aceitar', async () => {
  const user = userEvent.setup()
  montar()
  await user.click(await screen.findByRole('button', { name: 'Mandar um teste para o meu celular' }))
  expect(await screen.findByRole('status')).toHaveTextContent(/Mandei um aviso de teste/)
})

test('sem o celular do dono inscrito: explica como aceitar no próprio sistema', async () => {
  const user = userEvent.setup()
  montar(criarAvisosFixture({ donoInscrito: false }))
  await user.click(await screen.findByRole('button', { name: 'Mandar um teste para o meu celular' }))
  expect(await screen.findByRole('status')).toHaveTextContent(/toque em Quero receber/)
})

test('obra sem avisos: diz como pedir, sem números falsos', async () => {
  montar(criarAvisosFixture({ ativo: false }))
  expect(await screen.findByText(/Peça em Pedir mudança/)).toBeInTheDocument()
  expect(screen.queryByRole('switch')).not.toBeInTheDocument()
})
