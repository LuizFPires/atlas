import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { TemaProvider } from '../tema/tema'
import { CapacidadesObra, etapasComCapacidades } from './CapacidadesObra'
import type { CapacidadeId } from '../kit/capacidades'
import type { Etapa } from './ponte-construcao'

function Caixa({ detectadas }: { detectadas: CapacidadeId[] }) {
  const [tem, setTem] = useState<CapacidadeId[]>(detectadas)
  return <TemaProvider><CapacidadesObra detectadas={detectadas} tem={tem} onMudar={setTem} /><output data-testid="tem">{tem.join(',')}</output></TemaProvider>
}
const linha = (nome: string) => screen.getByRole('group', { name: nome })

test('mostra as quatro, com o que é e quanto custa; o que o Atlas viu nas telas vem ligado e marcado', () => {
  render(<Caixa detectadas={['login-usuarios', 'notificacoes', 'lgpd-basico']} />)
  expect(screen.getByText('O QUE O SEU SISTEMA VAI TER')).toBeInTheDocument()
  expect(within(linha('Entrada das pessoas')).getByText('VIU NAS TELAS')).toBeInTheDocument()
  expect(within(linha('Entrada das pessoas')).getByText('Grátis, no seu Supabase.')).toBeInTheDocument()
  expect(within(linha('Avisos no celular')).getByRole('switch')).toHaveAttribute('aria-checked', 'true')
  expect(within(linha('Pagamento online')).getByRole('switch')).toHaveAttribute('aria-checked', 'false')
  expect(within(linha('Privacidade (LGPD)')).getByText('SEMPRE JUNTO')).toBeInTheDocument()
  expect(within(linha('Privacidade (LGPD)')).queryByRole('switch')).not.toBeInTheDocument()
})

test('ligar o pagamento: a entrada das pessoas vem junto (e fica presa) e a conta do Stripe ou do Asaas é explicada', async () => {
  render(<Caixa detectadas={['notificacoes', 'lgpd-basico']} />)
  await userEvent.click(within(linha('Pagamento online')).getByRole('switch'))
  expect(screen.getByTestId('tem')).toHaveTextContent('login-usuarios,notificacoes,pagamento-cliente,lgpd-basico')
  expect(within(linha('Pagamento online')).getByText('VOCÊ LIGOU')).toBeInTheDocument()
  expect(within(linha('Entrada das pessoas')).getByText('VEIO JUNTO')).toBeInTheDocument()
  expect(within(linha('Entrada das pessoas')).getByText('PRECISA')).toBeInTheDocument()
  expect(screen.getByRole('note', { name: 'Para cobrar, vem junto' })).toHaveTextContent(/Stripe ou do Asaas/)
  // desligar o pagamento solta a entrada (que não foi vista nas telas)
  await userEvent.click(within(linha('Pagamento online')).getByRole('switch'))
  expect(screen.getByTestId('tem')).toHaveTextContent(/^notificacoes,lgpd-basico$/)
})

test('etapas: a etapa só de uma capacidade desligada sai; a ligada sem etapa ganha uma; a numeração segue', () => {
  const etapas: Etapa[] = [{ n: 'M1', nome: 'Base', desc: 'x' }, { n: 'M2', nome: 'Lembretes', desc: 'aviso', cap: 'notificacoes' }, { n: 'M3', nome: 'Painel', desc: 'y' }]
  const r = etapasComCapacidades(etapas, ['login-usuarios', 'pagamento-cliente', 'lgpd-basico'])
  expect(r.etapas.map((e) => `${e.n} ${e.nome}`)).toEqual(['M1 Base', 'M2 Painel', 'M3 Pagamento online'])
  expect(r.entraram).toEqual(['Pagamento online'])
  expect(r.sairam).toEqual(['Lembretes'])
})
