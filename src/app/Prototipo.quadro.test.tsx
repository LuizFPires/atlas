import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { TemaProvider } from '../tema/tema'
import { Prototipo } from './Prototipo'
import { ESTILOS_EXEMPLO } from './ponte-estilo'
import { criarPrototipoFixture } from './ponte-prototipo'
const abrirPedido = async (u: { click: (e: Element) => Promise<void> }) => { if (!screen.queryByLabelText('Pedir ajuste')) await u.click((await screen.findAllByRole('button', { name: /^Pedir mudança/ })).at(-1)!) }

// Milestone 40 (P4 e P5 aprovados pelo Luiz em 24/11/2026): o protótipo abre num QUADRO NEGRO com todas as telas numeradas, e o
// Play ("Usar o sistema") abre o sistema em tela cheia, com setas, números e o pedido ligado à tela.
const obra = { nome: 'Agenda da Barbearia do Zé', pasta: 'agenda-da-barbearia-do-ze' }
async function abrir() {
  const user = userEvent.setup()
  const prototipo = criarPrototipoFixture()
  render(<TemaProvider><Prototipo obra={obra} estilo={ESTILOS_EXEMPLO[0]} prototipo={prototipo} onVoltar={() => {}} onConcluir={() => {}} /></TemaProvider>)
  await user.type(await screen.findByRole('textbox', { name: /Conte tudo o que você imagina/ }), 'Agenda do dia e marcar horário.')
  await user.click(screen.getByRole('button', { name: 'Desenhar as telas' }))
  const quadro = await screen.findByRole('region', { name: 'Quadro de telas' })
  return { user, prototipo, quadro }
}

test('abre no quadro: todas as telas lado a lado, numeradas, cada uma num iframe isolado', async () => {
  const { quadro } = await abrir()
  const numeros = within(quadro).getAllByRole('button', { name: /^Tela \d+ · / })
  expect(numeros.map((b) => b.textContent)).toEqual(['1Marcar horário', '2Agenda do dia', '3Confirmação', '4Início'])
  const frames = within(quadro).getAllByTitle(/^Tela \d+:/)
  expect(frames).toHaveLength(4)
  for (const f of frames) expect(f.getAttribute('sandbox')).toBe('')
})

test('zoom do quadro: menos e mais, com o tamanho dito em voz alta', async () => {
  const { user, quadro } = await abrir()
  const zoom = within(quadro).getByRole('status', { name: 'Zoom do quadro' })
  const antes = zoom.textContent
  await user.click(within(quadro).getByRole('button', { name: 'Aumentar' }))
  expect(zoom.textContent).not.toBe(antes)
  await user.click(within(quadro).getByRole('button', { name: 'Diminuir' }))
  expect(zoom.textContent).toBe(antes)
})

test('"Ver todas" abre o quadro em tela cheia, com as telas em grade, e fecha no X ou no Esc', async () => {
  const { user, quadro } = await abrir()
  expect(quadro.className).not.toMatch(/at-quadro--cheia/)
  await user.click(within(quadro).getByRole('button', { name: 'Ver todas as telas em tela cheia' }))
  const cheio = screen.getByRole('dialog', { name: 'Todas as telas do protótipo' })
  expect(cheio.className).toMatch(/at-quadro--cheia/)
  expect(within(cheio).getAllByTitle(/^Tela \d+:/)).toHaveLength(4)
  expect(within(cheio).getByRole('status', { name: 'Zoom do quadro' }).textContent).toBe('30%')
  await user.click(within(cheio).getByRole('button', { name: 'Fechar a tela cheia' }))
  expect(screen.queryByRole('dialog', { name: 'Todas as telas do protótipo' })).toBeNull()
  await user.click(within(quadro).getByRole('button', { name: 'Ver todas as telas em tela cheia' }))
  await user.keyboard('{Escape}')
  expect(screen.queryByRole('dialog', { name: 'Todas as telas do protótipo' })).toBeNull()
})

test('tocar no número da tela põe "TELA N" no pedido; o ajuste vai dizendo qual tela', async () => {
  const { user, quadro, prototipo } = await abrir()
  await user.click(within(quadro).getByRole('button', { name: 'Tela 2 · Agenda do dia' }))
  expect(screen.getByText('TELA 2')).toBeInTheDocument()
  await abrirPedido(user)
  await user.type(screen.getByLabelText('Pedir ajuste'), 'aumente o botão')
  await user.click(screen.getByRole('button', { name: 'Enviar' }))
  expect(await screen.findByText(/Versão 2/)).toBeInTheDocument()
  expect((prototipo as unknown as { pedidos: string[] }).pedidos.at(-1)).toContain('Na tela 2 (Agenda do dia): aumente o botão')
})

test('"Usar o sistema" abre em tela cheia, passa de tela pelas setas e números, e o Esc fecha', async () => {
  const { user } = await abrir()
  await user.click(screen.getByRole('button', { name: /^Testar$/ }))
  const play = screen.getByRole('dialog', { name: 'Usando o sistema' })
  expect(play).toHaveTextContent('Tela 1 de 4 · Marcar horário')
  await user.click(within(play).getByRole('button', { name: 'Próxima tela' }))
  expect(play).toHaveTextContent('Tela 2 de 4 · Agenda do dia')
  await user.click(within(play).getByRole('button', { name: 'Ir para a tela 4' }))
  expect(play).toHaveTextContent('Tela 4 de 4 · Início')
  // Só o script do Atlas (nonce) roda, para contar a tela aberta; as telas continuam sem script (CSP).
  expect(within(play).getByTitle(/Tela Início no celular/).getAttribute('sandbox')).toBe('allow-scripts')
  fireEvent.keyDown(document, { key: 'Escape' })
  expect(screen.queryByRole('dialog', { name: 'Usando o sistema' })).toBeNull()
})

test('na tela cheia, "Pedir mudança nesta tela" fica na própria tela e o Atlas faz ali mesmo', async () => {
  const { user, prototipo } = await abrir()
  await user.click(screen.getByRole('button', { name: /^Testar$/ }))
  const play = screen.getByRole('dialog', { name: 'Usando o sistema' })
  await user.click(within(play).getByRole('button', { name: 'Próxima tela' }))
  await user.click(within(play).getByRole('button', { name: 'Pedir mudança nesta tela' }))
  const balao = within(play).getByRole('dialog', { name: 'Pedido para a tela 2' })
  await user.type(within(balao).getByRole('textbox'), 'Botão maior')
  await user.click(within(balao).getByRole('button', { name: 'Enviar pedido de mudança' }))
  expect(await within(await within(play).findByRole('region', { name: 'Seus pedidos' })).findByText('PRONTO', {}, { timeout: 4000 })).toBeInTheDocument()
  expect(screen.getByRole('dialog', { name: 'Usando o sistema' })).toBeInTheDocument()
  expect((prototipo as unknown as { pedidos: string[] }).pedidos.at(-1)).toContain('na tela toda: Botão maior')
})

test('marcação no "Usar o sistema": o pedido vai na hora e vira uma versão nova do protótipo', async () => {
  const { user, prototipo } = await abrir()
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, width: 390, height: 844, right: 390, bottom: 844, x: 0, y: 0, toJSON: () => ({}) } as DOMRect)
  await user.click(screen.getByRole('button', { name: /^Testar$/ }))
  await user.click(screen.getByRole('button', { name: 'Marcar um ponto' }))
  fireEvent.click(screen.getByRole('button', { name: 'Escolher o lugar da marcação' }), { clientX: 100, clientY: 300 })
  await user.type(within(await screen.findByRole('dialog', { name: 'Marcação 1' })).getByRole('textbox'), 'Abrir o detalhe')
  await user.click(screen.getByRole('button', { name: 'Enviar pedido de mudança' }))
  expect(await within(await screen.findByRole('region', { name: 'Seus pedidos' })).findByText('PRONTO', {}, { timeout: 4000 })).toBeInTheDocument()
  expect((prototipo as unknown as { pedidos: string[] }).pedidos.at(-1)).toContain('Pedido do cliente no protótipo')
  expect((await prototipo.estado(obra.pasta)).versoes).toHaveLength(2)
  vi.restoreAllMocks()
})

test('o quadro é a vista de sempre; tocar numa tela abre o teste em tela cheia a partir dela', async () => {
  const { user } = await abrir()
  const quadro = await screen.findByRole('region', { name: 'Quadro de telas' })
  const abrirTela = within(quadro).getAllByRole('button', { name: /^Usar o sistema a partir da tela / })
  expect(abrirTela.length).toBeGreaterThan(1)
  await user.click(abrirTela[1])
  expect(screen.getByRole('dialog', { name: 'Usando o sistema' })).toHaveTextContent(/Tela 2 de/)
})
