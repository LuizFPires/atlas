import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { TemaProvider } from '../tema/tema'
import { TrazerSistema } from './TrazerSistema'
import { criarSistemaFixture } from './ponte-sistema'

const montar = (f = criarSistemaFixture()) => {
  const onMelhorar = vi.fn()
  const contasVistas: string[][] = []
  render(<TemaProvider><TrazerSistema sistema={f} raiz="C:\Users\Zé\Atlas\Obras" contas={(apenas, seguir) => { contasVistas.push(apenas); return <button type="button" onClick={seguir}>Contas ligadas</button> }} onMelhorar={onMelhorar} onVerCanteiro={() => {}} /></TemaProvider>)
  return { f, onMelhorar, contasVistas }
}

// Luiz, 29/11/2026: protótipo aprovado (TrazerOrigem → TrazerOlhando → TrazerContas → TrazerPronto).
test('1 · de onde vem: pasta do computador ou um repositório do GitHub, com busca; o original não muda', async () => {
  montar()
  expect(screen.getByRole('heading', { name: 'De onde vem o seu sistema?' })).toBeInTheDocument()
  expect(screen.getByText(/o original fica como está/)).toBeInTheDocument()
  const lista = await screen.findByRole('radiogroup', { name: 'Seus repositórios' })
  expect(within(lista).getAllByRole('radio')).toHaveLength(3)
  await userEvent.type(screen.getByRole('textbox', { name: 'Procurar repositório' }), 'finan')
  expect(within(lista).getAllByRole('radio')).toHaveLength(1)
  expect(screen.getByRole('button', { name: 'Trazer o sistema →' })).toBeDisabled()
})

test('fluxo inteiro: escolhe o repositório → o Atlas olha (só lê) → só as contas que o sistema usa → pronto para melhorar', async () => {
  const { f, onMelhorar, contasVistas } = montar()
  await userEvent.click(await screen.findByRole('radio', { name: /agenda-barbearia-ze/ }))
  await userEvent.click(screen.getByRole('button', { name: 'Trazer agenda-barbearia-ze →' }))
  expect(f.trazidos).toEqual([{ tipo: 'github', repo: 'ze/agenda-barbearia-ze' }])
  expect(await screen.findByRole('heading', { name: 'O Atlas está olhando o seu sistema' })).toBeInTheDocument()
  const achou = screen.getByRole('region', { name: 'O que o Atlas encontrou' })
  expect(achou).toHaveTextContent('React + Vite + TypeScript')
  expect(achou).toHaveTextContent('Supabase')
  expect(achou).toHaveTextContent('14')
  expect(screen.getByRole('region', { name: 'O Atlas avisa' })).toHaveTextContent('Fly.io')
  await userEvent.click(screen.getByRole('button', { name: 'Seguir para as contas →' }))
  expect(contasVistas.at(-1)).toEqual(['github', 'supabase', 'hosp'])
  await userEvent.click(screen.getByRole('button', { name: 'Contas ligadas' }))
  expect(await screen.findByRole('heading', { name: /agora é uma obra do Atlas/ })).toBeInTheDocument()
  expect(f.adotados).toEqual(['agenda-barbearia-ze'])
  expect(screen.getByRole('list', { name: 'O que já veio pronto' })).toHaveTextContent('Agenda')
  await userEvent.type(screen.getByRole('textbox', { name: 'O que você quer melhorar' }), 'lembrete no WhatsApp')
  await userEvent.click(screen.getByRole('button', { name: 'Pedir esta melhoria →' }))
  expect(onMelhorar).toHaveBeenCalledWith({ pasta: 'agenda-barbearia-ze', nome: 'Agenda barbearia ze' }, 'lembrete no WhatsApp')
})

test('de uma pasta do computador', async () => {
  const { f } = montar()
  await userEvent.click(screen.getByRole('button', { name: 'Escolher a pasta' }))
  expect(f.trazidos).toEqual([{ tipo: 'pasta', token: 'tok' }])
  expect(await screen.findByRole('heading', { name: 'O Atlas está olhando o seu sistema' })).toBeInTheDocument()
})

test('sem o GitHub ligado: explica com calma e a pasta continua funcionando', async () => {
  const f = criarSistemaFixture()
  f.repos = async () => { throw new Error('x') }
  montar(f)
  expect(await screen.findByText(/Não consegui ver os seus repositórios/)).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Escolher a pasta' })).toBeEnabled()
})
