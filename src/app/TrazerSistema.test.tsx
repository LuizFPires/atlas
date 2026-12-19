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
// Luiz, 19/12/2026 13h26 (M155 item 5, desenho em docs/prototipos/obra-nova-sistema-planilha): um passo por tela, no molde da
// obra nova: "1 DE 4" em cima, um título, um botão verde só. O GitHub vem em destaque; a lista de repositórios é o passo 2.
test('1 · de onde vem: só a pergunta e as duas portas (GitHub em destaque); o original não muda', async () => {
  montar()
  expect(screen.getByText('JÁ TENHO UM SISTEMA · 1 DE 4')).toBeInTheDocument()
  expect(screen.getByRole('heading', { name: 'De onde vem o seu sistema?' })).toBeInTheDocument()
  expect(screen.getByText(/o original fica como está/)).toBeInTheDocument()
  expect(screen.queryByRole('radiogroup', { name: 'Seus repositórios' })).toBeNull()
  expect(screen.getByRole('button', { name: /Do meu GitHub/ })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: /Uma pasta deste computador/ })).toBeInTheDocument()
})

test('2 · qual deles: a lista com busca (campo vazio, sem sugestão) e "Trazer este →"', async () => {
  montar()
  await userEvent.click(screen.getByRole('button', { name: /Do meu GitHub/ }))
  expect(screen.getByText('JÁ TENHO UM SISTEMA · 2 DE 4')).toBeInTheDocument()
  expect(screen.getByRole('heading', { name: 'Qual deles?' })).toBeInTheDocument()
  const lista = await screen.findByRole('radiogroup', { name: 'Seus repositórios' })
  expect(within(lista).getAllByRole('radio')).toHaveLength(3)
  const busca = screen.getByRole('textbox', { name: 'Buscar pelo nome' })
  expect(busca).not.toHaveAttribute('placeholder')
  await userEvent.type(busca, 'finan')
  expect(within(lista).getAllByRole('radio')).toHaveLength(1)
  expect(screen.getByRole('button', { name: 'Trazer este →' })).toBeDisabled()
  await userEvent.click(screen.getByRole('button', { name: '← Voltar' }))
  expect(screen.getByRole('heading', { name: 'De onde vem o seu sistema?' })).toBeInTheDocument()
})

test('fluxo inteiro: escolhe o repositório → o Atlas olha (só lê) → só as contas que o sistema usa → pronto para melhorar', async () => {
  const { f, onMelhorar, contasVistas } = montar()
  await userEvent.click(screen.getByRole('button', { name: /Do meu GitHub/ }))
  await userEvent.click(await screen.findByRole('radio', { name: /agenda-barbearia-ze/ }))
  await userEvent.click(screen.getByRole('button', { name: 'Trazer este →' }))
  expect(f.trazidos).toEqual([{ tipo: 'github', repo: 'ze/agenda-barbearia-ze' }])
  expect(await screen.findByRole('heading', { name: 'O Atlas está olhando o seu sistema' })).toBeInTheDocument()
  expect(screen.getByText('JÁ TENHO UM SISTEMA · 3 DE 4')).toBeInTheDocument()
  const achou = screen.getByRole('list', { name: 'O que o Atlas encontrou' })
  expect(achou).toHaveTextContent('React + Vite + TypeScript')
  expect(achou).toHaveTextContent('Supabase')
  expect(achou).toHaveTextContent('14')
  expect(screen.getByRole('region', { name: 'O Atlas avisa' })).toHaveTextContent('Fly.io')
  await userEvent.click(screen.getByRole('button', { name: 'Seguir para as contas →' }))
  expect(screen.getByText('JÁ TENHO UM SISTEMA · 4 DE 4')).toBeInTheDocument()
  expect(contasVistas.at(-1)).toEqual(['github', 'supabase', 'hosp'])
  await userEvent.click(screen.getByRole('button', { name: 'Contas ligadas' }))
  expect(await screen.findByRole('heading', { name: /agora é uma obra do Atlas/ })).toBeInTheDocument()
  expect(f.adotados).toEqual(['agenda-barbearia-ze'])
  expect(screen.getByRole('list', { name: 'O que já veio pronto' })).toHaveTextContent('Agenda')
  const campo = screen.getByRole('textbox', { name: 'O que você quer melhorar' })
  expect(campo).not.toHaveAttribute('placeholder')
  await userEvent.type(campo, 'lembrete no WhatsApp')
  await userEvent.click(screen.getByRole('button', { name: 'Pedir a melhoria →' }))
  expect(onMelhorar).toHaveBeenCalledWith({ pasta: 'agenda-barbearia-ze', nome: 'Agenda barbearia ze' }, 'lembrete no WhatsApp')
})

test('de uma pasta do computador: a porta já abre a escolha da pasta e vai direto para o Atlas olhar', async () => {
  const { f } = montar()
  await userEvent.click(screen.getByRole('button', { name: /Uma pasta deste computador/ }))
  expect(f.trazidos).toEqual([{ tipo: 'pasta', token: 'tok' }])
  expect(await screen.findByRole('heading', { name: 'O Atlas está olhando o seu sistema' })).toBeInTheDocument()
})

test('sem o GitHub ligado: explica com calma e a pasta continua funcionando', async () => {
  const f = criarSistemaFixture()
  f.repos = async () => { throw new Error('x') }
  montar(f)
  await userEvent.click(screen.getByRole('button', { name: /Do meu GitHub/ }))
  expect(await screen.findByText(/Não consegui ver os seus repositórios/)).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: '← Voltar' }))
  expect(screen.getByRole('button', { name: /Uma pasta deste computador/ })).toBeEnabled()
})
