// Luiz (26/12/2026 06h37): "quando tiver uma fase de preparação do pedido, tinha que ter uma barrinha de carregamento ali também à
// direita, para o usuário acompanhar o que está acontecendo".
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, test, vi } from 'vitest'
import { ListaPedidos } from './ListaPedidos'
import { RecadoPedido } from './RecadoPedido'
import { criarPosObraFixture, type ItemLista } from './ponte-posobra'

afterEach(() => { cleanup(); vi.restoreAllMocks() })
const item = (x: Partial<ItemLista>): ItemLista => ({ id: 'l-1', titulo: 'Mudança', texto: 'Botão verde', estado: 'desenhando', criadoEm: new Date().toISOString(), desde: new Date().toISOString(), ajustes: [], temPrevia: false, ...x })
const ha = (min: number) => new Date(Date.now() - min * 60_000).toISOString()

test('desenhando: barra com o quanto já foi, e ela anda sozinha', async () => {
  const comeco = Date.now()
  render(<RecadoPedido id="l-1" itens={[item({ desde: new Date(comeco - 60_000).toISOString() })]} tiqueMs={10} />)
  expect(screen.getByRole('progressbar', { name: 'Preparando o seu pedido' })).toHaveAttribute('aria-valuenow', '25')
  vi.spyOn(Date, 'now').mockReturnValue(comeco + 60_000)
  await waitFor(() => expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '50'))
  expect(screen.getByRole('status')).toHaveTextContent(/preparando como vai ficar/)
})

test('na fila: diz quantos estão na frente e mostra o andamento do que está sendo preparado', () => {
  render(<RecadoPedido id="l-2" itens={[item({ desde: ha(2) }), item({ id: 'l-2', estado: 'fila' })]} />)
  expect(screen.getByRole('status')).toHaveTextContent(/1 pedido na frente/)
  expect(screen.getByRole('progressbar', { name: 'Preparando o pedido da frente' })).toHaveAttribute('aria-valuenow', '50')
})

test('pronto: some a barra e diz onde ver; passou do previsto: avisa', () => {
  const { rerender } = render(<RecadoPedido id="l-1" itens={[item({ estado: 'pronto' })]} />)
  expect(screen.queryByRole('progressbar')).toBeNull()
  expect(screen.getByRole('status')).toHaveTextContent(/Pronto.*Para você ver/)
  rerender(<RecadoPedido id="l-1" itens={[item({ desde: ha(9) })]} />)
  expect(screen.getByRole('status')).toHaveTextContent(/mais que o previsto/)
})

test('lista na coluna "Andando": o % anda com o tempo (ficava parado em 6%)', async () => {
  const comeco = Date.now()
  render(<ListaPedidos pasta="obra" posobra={criarPosObraFixture()} intervaloMs={10} so={['fila', 'desenhando']} dados={[item({ desde: new Date(comeco - 60_000).toISOString() })]} />)
  expect(await screen.findByText('Desenhando · 25%')).toBeInTheDocument()
  vi.spyOn(Date, 'now').mockReturnValue(comeco + 60_000)
  expect(await screen.findByText('Desenhando · 50%')).toBeInTheDocument()
})

test('pedido ainda desenhando: tocar mostra tudo o que foi pedido e o arquivo, e dá para tirar da lista', async () => {
  const posobra = criarPosObraFixture()
  const it = item({ texto: 'Correções da conversa. '.repeat(30) + 'FIM', arquivos: ['fio-correcoes-conversa.md'] })
  posobra.verPedido = async () => ({ ...it, previa: null })
  const tirar = vi.fn(async () => ({ ok: true as const })); posobra.tirarPedido = tirar as never
  render(<ListaPedidos pasta="obra" posobra={posobra} dados={[it]} />)
  await userEvent.click(screen.getByRole('button', { name: /Mudança.*Desenhando/ }))
  const det = await screen.findByRole('region', { name: 'O que você pediu: Mudança' })
  expect(det).toHaveTextContent(/FIM/)
  expect(det).toHaveTextContent('fio-correcoes-conversa.md')
  await userEvent.click(screen.getByRole('button', { name: 'Tirar da lista' }))
  await userEvent.click(screen.getByRole('button', { name: /^(Sim, tirar|Tirar)$/ }))
  expect(tirar).toHaveBeenCalledWith('obra', 'l-1')
})
