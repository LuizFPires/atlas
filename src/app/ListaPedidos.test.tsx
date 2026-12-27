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
  // Luiz (26/12/2026 09h00): aprovar tela por tela, no carrossel em tela cheia.
  const cheia = await screen.findByRole('dialog', { name: 'Logo no Entrar: ver tela por tela' })
  // Desenho nunca se passa pela tela de hoje.
  expect(within(cheia).queryByText('Hoje')).toBeNull()
  expect(within(cheia).getByText('Não é foto do seu sistema')).toBeInTheDocument()
  await user.click(within(cheia).getByRole('button', { name: 'Aprovar esta tela' }))
  await user.click(await within(cheia).findByRole('button', { name: 'Pode construir' }))
  await waitFor(() => expect(screen.getByRole('button', { name: /Logo no Entrar.*Aprovado/ })).toBeInTheDocument())
  await user.click(screen.getByRole('button', { name: 'Implementar 1 aprovado →' }))
  await waitFor(() => expect(onImplementou).toHaveBeenCalledWith(1))
  expect(posobra.executados).toHaveLength(1)
  expect(screen.getByRole('status')).toHaveTextContent(/1 mudança foi para a obra/)
})

test('pedir ajuste: escreve o que mudar e o pedido volta para a fila', async () => {
  const { user, posobra } = await montarComPedidos(['Logo no Entrar'])
  await user.click(await screen.findByRole('button', { name: /Logo no Entrar.*Pronto para você ver/ }))
  await user.click(await screen.findByRole('button', { name: 'Quero diferente' }))
  await user.click(screen.getByRole('button', { name: 'Guardar' }))
  expect(screen.getByRole('alert')).toHaveTextContent('Conte o que você quer diferente nesta tela.')
  await user.type(screen.getByLabelText('O que você quer diferente nesta tela?'), 'logo menor')
  await user.click(screen.getByRole('button', { name: 'Guardar' }))
  await user.click(await screen.findByRole('button', { name: 'Redesenhar' }))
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
  expect(screen.queryByRole('dialog', { name: /ver tela por tela/ })).toBeNull()
  await user.click(within(detalhe).getByRole('button', { name: 'Aprovar' }))
  await waitFor(() => expect(screen.getByRole('button', { name: /Conferir o webhook.*Aprovado/ })).toBeInTheDocument())
})

// Luiz (26/12/2026 19h42, FIO): sem tela para ver, o cartão não promete desenho.
test('pedido só por dentro na coluna "Com você": diz Aprovar, sem falar em desenho', async () => {
  const posobra = criarPosObraFixture()
  await posobra.adicionarPedido!('obra', { tipo: 'mudar', texto: 'Conferir o webhook', prints: [] })
  const listar = posobra.listaPedidos!
  posobra.listaPedidos = async (p) => (await listar(p)).map((x) => ({ ...x, semTela: true }))
  render(<ListaPedidos pasta="obra" posobra={posobra} intervaloMs={20} so={['pronto']} />)
  expect(await screen.findByRole('button', { name: /Aprovar: Conferir o webhook.*Ver e aprovar/ })).toBeInTheDocument()
  expect(screen.queryByText(/desenho/)).toBeNull()
})

// Luiz (26/12/2026 20h21, FIO): o pedido passou a usar o Claude e ninguém avisou que precisava de conta, saldo e chave.
const ANTHROPIC = { id: 'anthropic', nome: 'Anthropic (Claude)', curto: 'o Claude', para: 'entender as mensagens do WhatsApp', custo: { reais: 15, premissa: '3.300 mensagens por mês' }, aParte: 'O sistema usa uma conta própria.', site: 'https://platform.claude.com', comeca: 'sk-ant-', situacao: 'falta' as const }
async function comServico(extra: Partial<ReturnType<typeof criarPosObraFixture>> = {}) {
  const posobra = criarPosObraFixture()
  await posobra.adicionarPedido!('obra', { tipo: 'mudar', texto: 'Usar o Claude', prints: [] })
  const listar = posobra.listaPedidos!
  Object.assign(posobra, { listaPedidos: async (p: string) => (await listar(p)).map((x) => ({ ...x, estado: 'servico' as const, servicos: [ANTHROPIC] })), abrirServico: vi.fn(async () => {}), servicoDepois: vi.fn(async () => ({ construindo: true })), ...extra })
  render(<ListaPedidos pasta="obra" posobra={posobra} intervaloMs={20} so={['servico']} />)
  return { posobra, cartao: await screen.findByRole('region', { name: 'Esta mudança precisa de um serviço de fora' }) }
}

test('serviço de fora: diz para quê e quanto custa; a chave é colada ali, sem exemplo no campo; cada falha diz o que fazer', async () => {
  const guardar = vi.fn().mockResolvedValueOnce({ erro: 'chave-de-outro', outroNome: 'OpenAI' }).mockResolvedValueOnce({ resultado: 'sem-saldo', guardada: true, fim: 'aaaa' })
  const retestar = vi.fn(async () => ({ resultado: 'ok' as const, guardada: true }))
  const { posobra, cartao } = await comServico({ guardarChaveServico: guardar, retestarServico: retestar })
  const c = within(cartao); const user = userEvent.setup()
  expect(c.getByText(/entender as mensagens do WhatsApp/)).toBeInTheDocument(); expect(c.getByText('R$ 15 por mês')).toBeInTheDocument()
  await user.click(c.getByRole('button', { name: 'Já tenho a chave' }))
  const campo = c.getByLabelText('Chave: Anthropic (Claude)')
  expect(campo).toHaveAttribute('type', 'password'); expect(campo).not.toHaveAttribute('placeholder')
  await user.type(campo, 'sk-x'); await user.click(c.getByRole('button', { name: 'Guardar e testar' }))
  expect(await c.findByRole('alert')).toHaveTextContent('Esta chave é de outro serviço: OpenAI.')
  await user.click(c.getByRole('button', { name: 'Guardar e testar' }))
  expect(await c.findByText('A chave está certa, mas a conta está sem saldo.')).toBeInTheDocument()
  await user.click(c.getByRole('button', { name: 'Abrir a página do saldo' })); expect(posobra.abrirServico).toHaveBeenCalledWith('anthropic', 'saldo')
  await user.click(c.getByRole('button', { name: 'Testar de novo' }))
  expect(await c.findByText('A chave funciona.')).toBeInTheDocument()
})

test('serviço de fora: "Construir e configurar depois" segue sem a chave e avisa que ela fica faltando', async () => {
  const { posobra, cartao } = await comServico({ guardarChaveServico: vi.fn() })
  await userEvent.click(within(cartao).getByRole('button', { name: 'Construir e configurar depois' }))
  expect(posobra.servicoDepois).toHaveBeenCalled()
  expect(await screen.findByText(/A chave que falta continua aqui/)).toBeInTheDocument()
})
