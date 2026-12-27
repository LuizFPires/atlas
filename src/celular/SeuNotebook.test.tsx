import { render, screen } from '@testing-library/react'
import { expect, test, vi } from 'vitest'
import { SeuNotebook } from './SeuNotebook'
import type { NotebookCelular } from '../app/celular-remoto'

const nb = (extra: Partial<NotebookCelular>): NotebookCelular => ({ contas: null, login: null, loginErro: null, chave: null, tampa: false, tampaPeloCelular: true, versao: '0.1.1', versaoNova: null, ...extra })
const tela = (n: NotebookCelular | null, construindo = true) => render(<SeuNotebook notebook={n} fazendo={[]} construindo={construindo} onAbrirObra={vi.fn()} onContas={vi.fn()} onTampa={vi.fn(async () => {})} />)
const botao = () => screen.queryByRole('button', { name: 'Trabalhar com a tampa fechada' })

test('sem obra em construção, não oferece a tampa (o Atlas desfaria o ajuste)', () => {
  tela(nb({}), false)
  expect(botao()).toBeNull()
  expect(screen.getByText(/Quando houver uma obra andando/)).toBeInTheDocument()
})
test('Atlas antigo no notebook: não manda um pedido que ele não entende', () => {
  tela(nb({ tampaPeloCelular: undefined }))
  expect(botao()).toBeNull()
  expect(screen.getByText(/Atualize o Atlas do notebook/)).toBeInTheDocument()
})
test('tampa já ajustada: diz e não pede de novo; Mac (sem resposta): a parte da tampa some', () => {
  const { unmount } = tela(nb({ tampa: true }))
  expect(botao()).toBeNull()
  expect(screen.getByText(/continua a obra com a tampa fechada/)).toBeInTheDocument()
  unmount()
  tela(nb({ tampa: null }))
  expect(screen.queryByRole('region', { name: 'Tampa fechada' })).toBeNull()
})
