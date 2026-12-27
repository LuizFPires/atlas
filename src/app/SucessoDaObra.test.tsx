import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { expect, test, vi } from 'vitest'
import { SucessoDaObra } from './SucessoDaObra'
import { caminhoDaObra, type EntradaCaminho } from './caminho-obra'
import { SEM_OBJETIVO, type ObjetivoDaObra } from './ponte-objetivo'

const E: EntradaCaminho = { estado: { etapas: [], agora: [] }, sit: 'concluida', momento: { nivel: 'pronta', titulo: '' }, noAr: true, pedidos: [], prontas: [], objetivo: SEM_OBJETIVO }
function Tela({ inicio = SEM_OBJETIVO, extra = {}, onNao = () => {}, onIr = () => {}, falha = false }: { inicio?: ObjetivoDaObra; extra?: Partial<EntradaCaminho>; onNao?: () => void; onIr?: (a: string) => void; falha?: boolean }) {
  const [o, setO] = useState(inicio)
  return <SucessoDaObra caminho={caminhoDaObra({ ...E, ...extra, objetivo: o })} objetivo={o} onIr={onIr} onNaoFuncionou={onNao}
    onGravar={async (t) => { if (falha) throw new Error('x'); setO({ ...SEM_OBJETIVO, texto: t }) }} onProvar={async (s) => setO({ ...o, provadoEm: s ? '2026-12-27T07:40:00Z' : null, falhouEm: s ? null : '2026-12-27T07:40:00Z' })} />
}

test('do objetivo à prova: conta, testa e só então aparece "Funcionando"', async () => {
  render(<Tela />)
  const campo = screen.getByLabelText('O que o sistema precisa fazer')
  expect(campo).toHaveValue(''); expect(campo).not.toHaveAttribute('placeholder'); expect(screen.getByRole('button', { name: 'É isso' })).toBeDisabled()
  await userEvent.type(campo, 'O FIO anota sozinho'); await userEvent.click(screen.getByRole('button', { name: 'É isso' }))
  expect(await screen.findByText('Falta a prova de verdade')).toBeInTheDocument(); expect(screen.queryByText('Funcionando.')).toBeNull()
  await userEvent.click(screen.getByRole('button', { name: 'Funcionou' }))
  expect(await screen.findByText('Funcionando.')).toBeInTheDocument(); expect(screen.getByText(/Você testou em 27\/12/)).toBeInTheDocument(); expect(screen.queryByRole('button', { name: 'Funcionou' })).toBeNull()
})
test('não funcionou: abre a Ajuda e continua faltando a prova', async () => {
  const onNao = vi.fn(); render(<Tela inicio={{ ...SEM_OBJETIVO, texto: 'anotar' }} onNao={onNao} />)
  await userEvent.click(screen.getByRole('button', { name: 'Não funcionou' })); expect(onNao).toHaveBeenCalled(); expect(await screen.findByText('Vamos testar de novo?')).toBeInTheDocument()
})
test('publicar: um botão em destaque; o caminho mostra o passo de agora', async () => {
  const onIr = vi.fn(); render(<Tela inicio={{ ...SEM_OBJETIVO, texto: 'anotar' }} onIr={onIr} extra={{ pedidos: [{ nome: 'x', titulo: 'FIO volta a entender', status: 'para-conferir' }] }} />)
  await userEvent.click(screen.getByRole('button', { name: 'Publicar agora' })); expect(onIr).toHaveBeenCalledWith('publicar')
  expect(screen.getByText('Publicar: FIO volta a entender').closest('li')).toHaveAttribute('aria-current', 'step')
})
test('deixar para depois encolhe numa linha, e "Continuar" traz de volta; erro ao guardar aparece', async () => {
  render(<Tela falha />)
  await userEvent.click(screen.getByRole('button', { name: 'Deixar para depois' })); expect(screen.queryByLabelText('O que o sistema precisa fazer')).toBeNull()
  await userEvent.click(screen.getByRole('button', { name: 'Continuar' })); await userEvent.type(screen.getByLabelText('O que o sistema precisa fazer'), 'anotar')
  await userEvent.click(screen.getByRole('button', { name: 'É isso' })); expect(await screen.findByRole('alert')).toHaveTextContent('Não consegui guardar agora')
})
