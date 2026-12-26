// Lista de pedidos (Luiz, 10/12/2026 20h45): a pessoa vai pedindo; o Atlas desenha a prévia de um por vez; ela aprova ou pede
// ajuste; "Implementar aprovados" manda para a obra.
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, test, vi } from 'vitest'
import { ListaPedidos } from './ListaPedidos'
import { criarPosObraFixture } from './ponte-posobra'

afterEach(cleanup)

async function montarComPedidos(textos: string[]) {
  const posobra = criarPosObraFixture()
  for (const t of textos) await posobra.adicionarPedido!('obra', { tipo: 'mudar', texto: t, prints: [] })
  const onImplementou = vi.fn()
  const user = userEvent.setup()
  render(<ListaPedidos pasta="obra" posobra={posobra} intervaloMs={20} onImplementou={onImplementou} />)
  return { posobra, user, onImplementou }
}

test('mostra cada pedido com o andamento: na fila, desenhando e pronto para ver', async () => {
  await montarComPedidos(['Logo no Entrar', 'Botão verde'])
  const lista = await screen.findByRole('list', { name: 'Seus pedidos' })
  await waitFor(() => expect(within(lista).getByText('Pronto para você ver')).toBeInTheDocument())
  expect(within(lista).getAllByRole('listitem')).toHaveLength(2)
  expect(screen.getByText(/2 pedidos/)).toBeInTheDocument()
})

test('abrir um pedido pronto mostra como vai ficar; aprovar e implementar os aprovados', async () => {
  const { posobra, user, onImplementou } = await montarComPedidos(['Logo no Entrar'])
  await user.click(await screen.findByRole('button', { name: /Logo no Entrar.*Pronto para você ver/ }))
  const detalhe = await screen.findByRole('region', { name: 'Como vai ficar: Logo no Entrar' })
  // Protótipo B (Luiz, 25/12/2026): aprovar só depois de ver em tela cheia, como está × como vai ficar lado a lado.
  expect(within(detalhe).queryByRole('button', { name: 'Aprovar' })).not.toBeInTheDocument()
  const cheia = await screen.findByRole('dialog', { name: /em tela cheia/ })
  expect(within(cheia).getByRole('tab', { name: 'Lado a lado' })).toHaveAttribute('aria-selected', 'true')
  expect(within(cheia).getAllByText('Desenho anterior')).toHaveLength(2) // a aba e o título da metade da esquerda
  // Luiz (26/12/2026 09h00): desenho nunca se passa pela tela de hoje.
  expect(within(cheia).queryByText('Como está')).toBeNull()
  expect(screen.getAllByText(/não é foto do seu sistema/).length).toBeGreaterThan(0)
  expect(within(cheia).getAllByText('Como vai ficar')).toHaveLength(2)
  await user.click(within(cheia).getByRole('button', { name: 'Aprovar' }))
  await waitFor(() => expect(screen.getByRole('button', { name: /Logo no Entrar.*Aprovado/ })).toBeInTheDocument())
  await user.click(screen.getByRole('button', { name: 'Implementar 1 aprovado →' }))
  await waitFor(() => expect(onImplementou).toHaveBeenCalledWith(1))
  expect(posobra.executados).toHaveLength(1)
  expect(screen.getByRole('status')).toHaveTextContent(/1 mudança foi para a obra/)
})

test('pedir ajuste: escreve o que mudar e o pedido volta para a fila', async () => {
  const { user, posobra } = await montarComPedidos(['Logo no Entrar'])
  await user.click(await screen.findByRole('button', { name: /Logo no Entrar.*Pronto para você ver/ }))
  const detalhe = await screen.findByRole('region', { name: 'Como vai ficar: Logo no Entrar' })
  await user.click(within(detalhe).getAllByRole('button', { name: 'Pedir ajuste' })[0])
  await user.click(screen.getByRole('button', { name: 'Redesenhar →' }))
  expect(screen.getByRole('alert')).toHaveTextContent('Conte o que mudar no desenho.')
  await user.type(screen.getByLabelText('O que mudar no desenho'), 'logo menor')
  await user.click(screen.getByRole('button', { name: 'Redesenhar →' }))
  // A lista anda sozinha (fila → desenhando → pronto) a cada leitura; o que importa é o ajuste gravado e a prévia nova.
  await waitFor(async () => expect((await posobra.listaPedidos!('obra'))[0].ajustes).toEqual(['logo menor']))
  expect(screen.queryByRole('region', { name: 'Como vai ficar: Logo no Entrar' })).toBeNull()
})

test('tirar da lista pede confirmação', async () => {
  const { user, posobra } = await montarComPedidos(['Logo no Entrar'])
  await user.click(await screen.findByRole('button', { name: /Logo no Entrar.*Pronto para você ver/ }))
  await user.click(screen.getByRole('button', { name: 'Tirar da lista' }))
  await user.click(screen.getByRole('button', { name: 'Sim, tirar' }))
  await waitFor(async () => expect(await posobra.listaPedidos!('obra')).toHaveLength(0))
})

test('lista vazia não aparece', async () => {
  const posobra = criarPosObraFixture()
  render(<ListaPedidos pasta="obra" posobra={posobra} intervaloMs={20} />)
  await act(async () => { await new Promise((r) => setTimeout(r, 50)) })
  expect(screen.queryByRole('list', { name: 'Seus pedidos' })).toBeNull()
})

// Luiz (25/12/2026 17h01, FIO): pedido sem mudança de design (só por dentro). As telas de antes e depois eram iguais e o Atlas
// mostrava "Como está × Como vai ficar" igualzinhos. Sem tela mudando: diz isso e aprova ali mesmo, sem tela cheia.
test('pedido que não muda nenhuma tela: sem antes e depois, diz que é por dentro e aprova ali mesmo', async () => {
  const posobra = criarPosObraFixture()
  await posobra.adicionarPedido!('obra', { tipo: 'mudar', texto: 'Conferir o webhook', prints: [] })
  const ver = posobra.verPedido!
  posobra.verPedido = async (p, id) => { const v = await ver(p, id); return v.previa ? { ...v, previa: { ...v.previa, telas: v.previa.telas.map((t) => ({ ...t, depois: `  ${t.antes ?? ''}\n` })) } } : v }
  const user = userEvent.setup()
  render(<ListaPedidos pasta="obra" posobra={posobra} intervaloMs={20} onImplementou={vi.fn()} />)
  await user.click(await screen.findByRole('button', { name: /Conferir o webhook.*Pronto para você ver/ }))
  const detalhe = await screen.findByRole('region', { name: 'Como vai ficar: Conferir o webhook' })
  expect(within(detalhe).getByText(/não muda nenhuma tela/)).toBeInTheDocument()
  expect(within(detalhe).queryByText('Como está')).toBeNull()
  expect(screen.queryByRole('dialog', { name: /em tela cheia/ })).toBeNull()
  await user.click(within(detalhe).getByRole('button', { name: 'Aprovar' }))
  await waitFor(() => expect(screen.getByRole('button', { name: /Conferir o webhook.*Aprovado/ })).toBeInTheDocument())
})
