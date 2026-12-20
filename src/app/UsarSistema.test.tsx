import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { TemaProvider } from '../tema/tema'
import { UsarSistema } from './UsarSistema'
import { criarPrototipoFixture } from './ponte-prototipo'
import { ESTILOS_EXEMPLO } from './ponte-estilo'

// Milestone 40 (Luiz, 24/11/2026): marcação na tela. Grupo D (17/12/2026): sem sugestão do Atlas; cada pedido vai na hora e
// entra na fila "Seus pedidos".
beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, width: 390, height: 844, right: 390, bottom: 844, x: 0, y: 0, toJSON: () => ({}) } as DOMRect)
})
afterEach(() => vi.restoreAllMocks())

async function abrir(fazer: (pedido: string) => Promise<void> = async () => {}) {
  const p = criarPrototipoFixture()
  const e = await p.desenhar('obra', 'Colore', ESTILOS_EXEMPLO[0], 'agenda')
  const telas = e.versoes[0].telas
  const mandar = vi.fn<(pedido: string) => Promise<void>>(fazer)
  const user = userEvent.setup()
  render(<TemaProvider><UsarSistema obraNome="Colore" telas={telas} inicial={telas[0].id} onFechar={() => {}}
    sugerir={(id, x, y) => p.sugerirMarcacao!('obra', id, x, y)} onMandar={mandar} esperaOcupadoMs={20} /></TemaProvider>)
  return { user, mandar, telas }
}
const marcar = async (user: ReturnType<typeof userEvent.setup>, x: number, y: number) => {
  await user.click(screen.getByRole('button', { name: 'Marcar um ponto' }))
  expect(screen.getByText(/Toque no lugar da tela que você quer criar ou mudar/)).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Escolher o lugar da marcação' }), { clientX: x, clientY: y })
}

// Grupo D (Luiz, 17/12/2026): pedido direto. Sem "O Atlas sugere", sem Aceitar/Sugerir outra/Guardar: a pessoa fala ou escreve,
// toca em "Enviar pedido de mudança" e continua navegando; a fila "Seus pedidos" mostra cada um (na fila, fazendo, pronto).
test('marcar: o campo abre na hora, vazio e sem sugestão do Atlas; enviar manda o pedido e ele aparece em "Seus pedidos"', async () => {
  const sugerir = vi.fn()
  const p = criarPrototipoFixture()
  const e = await p.desenhar('obra', 'Colore', ESTILOS_EXEMPLO[0], 'agenda')
  const telas = e.versoes[0].telas
  let soltar: () => void = () => {}
  const mandar = vi.fn<(pedido: string, tela?: string) => Promise<void>>(() => new Promise<void>((ok) => { soltar = ok }))
  const user = userEvent.setup()
  render(<TemaProvider><UsarSistema obraNome="Colore" telas={telas} inicial={telas[0].id} onFechar={() => {}} sugerir={sugerir} onMandar={mandar} /></TemaProvider>)
  await marcar(user, 100, 300)
  expect(screen.getByRole('button', { name: 'Marcação 1' })).toBeInTheDocument()
  const balao = await screen.findByRole('dialog', { name: 'Marcação 1' })
  const campo = within(balao).getByRole('textbox', { name: 'O que você quer aqui?' })
  await waitFor(() => expect(campo).toHaveFocus())
  expect(campo).not.toHaveAttribute('placeholder')
  expect(within(balao).getByRole('button', { name: 'Falar' })).toBeInTheDocument()
  for (const nome of ['Aceitar', 'Sugerir outra', 'Guardar marcação', 'Editar']) expect(within(balao).queryByRole('button', { name: nome })).toBeNull()
  expect(balao).not.toHaveTextContent(/O ATLAS SUGERE/)
  expect(sugerir).not.toHaveBeenCalled()
  await user.type(campo, 'Mostrar o telefone do cliente')
  await user.click(within(balao).getByRole('button', { name: 'Enviar pedido de mudança' }))
  expect(mandar).toHaveBeenCalledTimes(1)
  expect(mandar.mock.calls[0][0]).toContain(`Tela 1 (${telas[0].nome}), no ponto x=100, y=300: Mostrar o telefone do cliente`)
  expect(mandar.mock.calls[0][1]).toBe(telas[0].id)
  expect(screen.queryByRole('dialog', { name: 'Marcação 1' })).toBeNull()
  const lista = screen.getByRole('region', { name: 'Seus pedidos' })
  expect(lista).toHaveTextContent('SEUS PEDIDOS · 1')
  expect(lista).toHaveTextContent('Mostrar o telefone do cliente')
  expect(lista).toHaveTextContent('FAZENDO AGORA')
  await act(async () => { soltar(); await new Promise((r) => setTimeout(r, 0)) })
  expect(lista).toHaveTextContent('PRONTO')
  expect(screen.queryByRole('button', { name: /^Marcação \d/ })).toBeNull()
})

test('pedidos não esperam um ao outro: o segundo vai enquanto o primeiro é feito, cada um com o seu estado', async () => {
  const soltar: (() => void)[] = []
  const { user, mandar } = await abrir(() => new Promise<void>((ok) => { soltar.push(ok) }))
  await user.click(screen.getByRole('button', { name: 'Pedir mudança nesta tela' }))
  await user.type(within(screen.getByRole('dialog', { name: 'Pedido para a tela 1' })).getByRole('textbox'), 'Primeiro')
  await user.click(screen.getByRole('button', { name: 'Enviar pedido de mudança' }))
  await user.click(screen.getByRole('button', { name: 'Próxima tela' }))
  await user.click(screen.getByRole('button', { name: 'Pedir mudança nesta tela' }))
  await user.type(within(screen.getByRole('dialog', { name: 'Pedido para a tela 2' })).getByRole('textbox'), 'Segundo')
  await user.click(screen.getByRole('button', { name: 'Enviar pedido de mudança' }))
  expect(mandar).toHaveBeenCalledTimes(2)
  const lista = screen.getByRole('region', { name: 'Seus pedidos' })
  expect(within(lista).getAllByText('FAZENDO AGORA')).toHaveLength(2)
  await act(async () => { soltar[0](); await new Promise((r) => setTimeout(r, 0)) })
  expect(within(lista).getAllByText('FAZENDO AGORA')).toHaveLength(1)
  expect(lista).toHaveTextContent(/1 pronto · 1 andando/)
  await user.click(within(lista).getByRole('button', { name: 'Ver na tela: Primeiro' }))
  expect(screen.getByText(/Tela 1 de/)).toBeInTheDocument()
})

test('não deu: o pedido mostra NÃO DEU com "Tentar de novo", que manda outra vez', async () => {
  let falhar = true
  const { user, mandar } = await abrir(async () => { if (falhar) throw new Error('x') })
  await user.click(screen.getByRole('button', { name: 'Pedir mudança nesta tela' }))
  await user.type(within(screen.getByRole('dialog', { name: 'Pedido para a tela 1' })).getByRole('textbox'), 'Botão maior')
  await user.click(screen.getByRole('button', { name: 'Enviar pedido de mudança' }))
  const lista = screen.getByRole('region', { name: 'Seus pedidos' })
  expect(await within(lista).findByText('NÃO DEU')).toBeInTheDocument()
  falhar = false
  await user.click(within(lista).getByRole('button', { name: 'Tentar de novo: Botão maior' }))
  expect(await within(lista).findByText('PRONTO')).toBeInTheDocument()
  expect(mandar).toHaveBeenCalledTimes(2)
})

test('"Tirar a marcação" apaga o pino', async () => {
  const { user } = await abrir()
  await marcar(user, 100, 300)
  const balao = await screen.findByRole('dialog', { name: 'Marcação 1' })
  await user.click(within(balao).getByRole('button', { name: 'Tirar a marcação' }))
  expect(screen.queryByRole('button', { name: 'Marcação 1' })).toBeNull()
})

// Achado em 26/11/2026 (conferência do vídeo do Dudu): tocar num botão DENTRO do protótipo troca a tela no iframe, mas o topo
// continuava em "Tela 1" e a marcação ia para a tela errada. Agora a prévia conta qual tela está aberta (script do Atlas com nonce).
test('tocar num botão dentro do protótipo: o topo, os números e a marcação seguem a tela aberta; o app não recarrega a prévia', async () => {
  const { user, mandar, telas } = await abrir()
  const frame = document.querySelector<HTMLIFrameElement>('.at-play__aparelho iframe')!
  expect(frame.getAttribute('sandbox')).toBe('allow-scripts')
  expect(frame.getAttribute('srcdoc')).toMatch(/<script nonce="[A-Za-z0-9]{16,64}">/)
  const pedidos: unknown[] = []
  frame.contentWindow!.postMessage = ((m: unknown) => { pedidos.push(m) }) as typeof window.postMessage
  const avisar = (id: string, source: MessageEventSource | null = frame.contentWindow) => act(() => { window.dispatchEvent(new MessageEvent('message', { data: { tipo: 'atlas:tela', id }, source })) })
  avisar(telas[1].id, window) // de outra janela: ignorado
  expect(screen.getByText(`Tela 1 de ${telas.length} · ${telas[0].nome}`)).toBeInTheDocument()
  avisar(telas[1].id)
  expect(screen.getByText(`Tela 2 de ${telas.length} · ${telas[1].nome}`)).toBeInTheDocument()
  expect(document.querySelector<HTMLIFrameElement>('.at-play__aparelho iframe')).toBe(frame) // mesma prévia: a navegação de dentro não recarrega
  await marcar(user, 100, 300)
  const balao = await screen.findByRole('dialog', { name: 'Marcação 1' })
  await user.type(within(balao).getByRole('textbox'), 'Mais espaço')
  await user.click(within(balao).getByRole('button', { name: 'Enviar pedido de mudança' }))
  await waitFor(() => expect(mandar).toHaveBeenCalled())
  expect(mandar.mock.calls[0][0]).toContain(`Tela 2 (${telas[1].nome})`)
  // Os números do app levam a prévia à tela pedida sem recarregar
  await user.click(screen.getByRole('button', { name: 'Ir para a tela 3' }))
  expect(pedidos).toContainEqual({ tipo: 'atlas:ir', id: telas[2].id })
  expect(document.querySelector<HTMLIFrameElement>('.at-play__aparelho iframe')).toBe(frame)
  avisar('falta') // "ainda não foi desenhada": continua na última tela conhecida
  expect(screen.getByText(`Tela 3 de ${telas.length} · ${telas[2].nome}`)).toBeInTheDocument()
})

// Luiz (29/11/2026): "vamos ouvir o usuário primeiro". Ao marcar, o campo com o microfone já aparece; a sugestão do Atlas chega
// em segundo plano, embaixo, sem travar quem já está falando.
// Luiz (29/11/2026): ver mais telas ao mesmo tempo, com a legenda embaixo de cada uma; os números ficam numa faixa própria.
test('mostra as telas vizinhas dos lados, com "Tela N · nome" embaixo; tocar numa vizinha vai para ela', async () => {
  const { user, telas } = await abrir()
  expect(screen.getAllByRole('group', { name: 'Telas vizinhas' }).length).toBeGreaterThan(0)
  expect(screen.getByRole('button', { name: `Ver a tela 2 · ${telas[1].nome}` })).toBeInTheDocument()
  expect(screen.getByText(`Tela 1 · ${telas[0].nome}`, { selector: '.at-play__legenda--foco' })).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: `Ver a tela 2 · ${telas[1].nome}` }))
  expect(screen.getByText(`Tela 2 · ${telas[1].nome}`, { selector: '.at-play__legenda--foco' })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: `Ver a tela 1 · ${telas[0].nome}` })).toBeInTheDocument()
})

// Luiz (29/11/2026): o uso livre continua igual; no canto de cima à direita, "Testar com missões" (Teste 2 do quadro, aprovado).
describe('missões de teste', () => {
  async function abrirComMissoes() {
    const p = criarPrototipoFixture()
    const e = await p.desenhar('obra', 'Colore', ESTILOS_EXEMPLO[0], 'agenda')
    const telas = e.versoes[0].telas
    const user = userEvent.setup()
    render(<TemaProvider><UsarSistema obraNome="Colore" telas={telas} inicial={telas[0].id} onFechar={() => {}}
      missoes={() => p.missoes!('obra')} onMandar={async () => {}} /></TemaProvider>)
    const frame = () => document.querySelector<HTMLIFrameElement>('.at-play__aparelho iframe')!
    const avisar = (id: string) => act(() => { window.dispatchEvent(new MessageEvent('message', { data: { tipo: 'atlas:tela', id }, source: frame().contentWindow })) })
    return { user, telas, avisar }
  }

  test('o uso livre segue igual; "Testar com missões" abre a lista, e a missão começa na tela do 1º passo', async () => {
    const { user } = await abrirComMissoes()
    expect(screen.getByRole('button', { name: 'Marcar um ponto' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Testar com missões' }))
    const painel = await screen.findByRole('complementary', { name: 'Missões de teste' })
    expect(await within(painel).findByText('Marque um corte com o Joaquim amanhã às 15h30')).toBeInTheDocument()
    expect(within(painel).getByText(/MISSÃO 1 DE 2 · COMO CLIENTE/)).toBeInTheDocument()
  })

  test('os passos ficam verdes sozinhos conforme a pessoa navega; no último, a missão "deu certo" e vem a próxima', async () => {
    const { user, telas, avisar } = await abrirComMissoes()
    await user.click(screen.getByRole('button', { name: 'Testar com missões' }))
    const painel = await screen.findByRole('complementary', { name: 'Missões de teste' })
    await within(painel).findByText(/MISSÃO 1 DE 2/)
    const passo = (t: string) => within(painel).getByText(t).closest('li')!
    expect(passo('Abrir o início')).toHaveAttribute('data-estado', 'feito')
    expect(passo('Escolher o horário')).toHaveAttribute('data-estado', 'agora')
    avisar(telas[1].id)
    expect(passo('Escolher o horário')).toHaveAttribute('data-estado', 'feito')
    avisar(telas[2].id)
    expect(await within(painel).findByText(/Deu certo!/)).toBeInTheDocument()
    await user.click(within(painel).getByRole('button', { name: 'Próxima missão' }))
    expect(within(painel).getByText(/MISSÃO 2 DE 2 · COMO BARBEIRO/)).toBeInTheDocument()
  })

  test('botão que não leva a nada: o Atlas avisa e "Certo, anota" vira um pedido na hora', async () => {
    const { user, avisar } = await abrirComMissoes()
    await user.click(screen.getByRole('button', { name: 'Testar com missões' }))
    await screen.findByText(/MISSÃO 1 DE 2/)
    avisar('falta')
    const alerta = await screen.findByRole('alertdialog', { name: 'Parece que você travou aqui' })
    await user.click(within(alerta).getByRole('button', { name: 'Certo, anota' }))
    expect(screen.getByRole('region', { name: 'Seus pedidos' })).toHaveTextContent(/ainda não leva a lugar nenhum/)
  })

  test('"Pular esta missão" segue para a próxima', async () => {
    const { user } = await abrirComMissoes()
    await user.click(screen.getByRole('button', { name: 'Testar com missões' }))
    const painel = await screen.findByRole('complementary', { name: 'Missões de teste' })
    await within(painel).findByText(/MISSÃO 1 DE 2/)
    await user.click(within(painel).getByRole('button', { name: 'Pular esta missão' }))
    expect(within(painel).getByText(/MISSÃO 2 DE 2/)).toBeInTheDocument()
  })

  // Luiz (29/11/2026): tocar num passo leva até a tela onde ele se faz; saiu do caminho, "Voltar para este passo"; marcar sempre à mão.
  test('tocar num passo leva à tela onde ele se faz; fora do caminho aparece "Voltar para este passo"; "Marcar algo" fica sempre no painel', async () => {
    const { user, telas, avisar } = await abrirComMissoes()
    await user.click(screen.getByRole('button', { name: 'Testar com missões' }))
    const painel = await screen.findByRole('complementary', { name: 'Missões de teste' })
    await within(painel).findByText(/MISSÃO 1 DE 2/)
    await user.click(within(painel).getByRole('button', { name: 'Passo 3: Confirmar' }))
    expect(screen.getByText(`Tela 2 · ${telas[1].nome}`, { selector: '.at-play__legenda--foco' })).toBeInTheDocument()
    expect(within(painel).getByText('Confirmar').closest('li')).toHaveAttribute('data-estado', 'agora')
    avisar(telas[3].id)
    await user.click(within(painel).getByRole('button', { name: 'Voltar para este passo' }))
    expect(screen.getByText(`Tela 2 · ${telas[1].nome}`, { selector: '.at-play__legenda--foco' })).toBeInTheDocument()
    expect(within(painel).getByRole('button', { name: /Marcar algo que não gostei/ })).toBeInTheDocument()
  })
})

// Luiz (29/11/2026): as três ferramentas ficam no canto de baixo à direita, só ícone e texto curto; no hover, um balão explica.
// "Pedir mudança" fica nesta tela (não volta para a anterior): o Atlas resolve ali mesmo.
describe('ferramentas no canto', () => {
  async function abrirTudo() {
    const p = criarPrototipoFixture()
    const e = await p.desenhar('obra', 'Colore', ESTILOS_EXEMPLO[0], 'agenda')
    const telas = e.versoes[0].telas
    const mandar = vi.fn<(pedido: string) => Promise<void>>(async () => {})
    const user = userEvent.setup()
    render(<TemaProvider><UsarSistema obraNome="Colore" telas={telas} inicial={telas[0].id} onFechar={() => {}}
      missoes={() => p.missoes!('obra')} onMandar={mandar} /></TemaProvider>)
    return { user, mandar, telas }
  }

  test('marcar, pedir mudança e missões ficam juntos no canto, cada um com um balão explicando', async () => {
    await abrirTudo()
    const grupo = screen.getByRole('toolbar', { name: 'Ferramentas do teste' })
    for (const nome of ['Marcar um ponto', 'Pedir mudança nesta tela', 'Testar com missões']) {
      const b = within(grupo).getByRole('button', { name: nome })
      const dica = document.getElementById(b.getAttribute('aria-describedby') ?? '')
      expect(dica).toHaveAttribute('role', 'tooltip')
      expect(dica?.textContent?.length).toBeGreaterThan(20)
    }
    expect(screen.getAllByRole('button', { name: 'Testar com missões' })).toHaveLength(1)
  })

  test('"Pedir mudança nesta tela" abre o pedido aqui mesmo e manda para o Atlas sem sair da tela', async () => {
    const { user, mandar, telas } = await abrirTudo()
    await user.click(screen.getByRole('button', { name: 'Pedir mudança nesta tela' }))
    const balao = screen.getByRole('dialog', { name: 'Pedido para a tela 1' })
    await user.type(within(balao).getByRole('textbox'), 'Deixe o botão maior')
    await user.click(within(balao).getByRole('button', { name: 'Enviar pedido de mudança' }))
    expect(mandar).toHaveBeenCalledTimes(1)
    expect(mandar.mock.calls[0][0]).toContain(`Tela 1 (${telas[0].nome}), na tela toda: Deixe o botão maior`)
    expect(screen.getByRole('dialog', { name: 'Usando o sistema' })).toBeInTheDocument()
    expect(await within(screen.getByRole('region', { name: 'Seus pedidos' })).findByText('PRONTO')).toBeInTheDocument()
  })

  test('com as missões abertas, o mesmo botão volta ao uso livre', async () => {
    const { user } = await abrirTudo()
    await user.click(screen.getByRole('button', { name: 'Testar com missões' }))
    await screen.findByRole('complementary', { name: 'Missões de teste' })
    const b = screen.getByRole('button', { name: 'Voltar ao uso livre' })
    expect(b).toHaveAttribute('aria-pressed', 'true')
    await user.click(b)
    expect(screen.queryByRole('complementary', { name: 'Missões de teste' })).toBeNull()
  })
})

// Opção 4 (Luiz, 30/11/2026): tela de computador ocupa a tela toda; números numa faixa embaixo e "Telas" abre a lista.
// A tela de celular continua com os números em cima e as setas dos lados.
// Luiz, 18/12/2026 19h24: a régua dos números fica SEMPRE travada no topo, no celular e no computador (não muda de lugar).
test('tela de computador: a régua continua no topo (a mesma do celular) e o painel "Telas"', async () => {
  const p = criarPrototipoFixture()
  const e = await p.desenhar('obra', 'Colore', ESTILOS_EXEMPLO[0], 'agenda')
  const base = e.versoes[0].telas
  const web = base.map((t) => ({ ...t, aparelho: 'computador' as const }))
  const user = userEvent.setup()
  const { unmount } = render(<TemaProvider><UsarSistema obraNome="Colore" telas={web} inicial={web[0].id} onFechar={() => {}} onMandar={async () => {}} /></TemaProvider>)
  expect(document.querySelector('.at-play--web')).not.toBeNull()
  expect(document.querySelector('.at-play__numeros--faixa')).toBeNull()
  expect(document.querySelector('.at-play__topo')!.nextElementSibling).toHaveClass('at-play__numeros')
  expect(document.querySelector('.at-play__seta')).toBeNull()
  expect(screen.getByLabelText(`Tela 1 de ${web.length}`)).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: /Telas/, expanded: false }))
  expect(screen.getByRole('button', { name: 'Fechar a lista de telas' })).toBeInTheDocument()
  fireEvent.keyDown(document, { key: 'Escape' })
  expect(screen.queryByRole('button', { name: 'Fechar a lista de telas' })).toBeNull()
  unmount()
  render(<TemaProvider><UsarSistema obraNome="Colore" telas={base} inicial={base[0].id} onFechar={() => {}} onMandar={async () => {}} /></TemaProvider>)
  expect(document.querySelector('.at-play--web')).toBeNull()
  expect(document.querySelectorAll('.at-play__seta')).toHaveLength(2)
  expect(document.querySelector('.at-play__topo')!.nextElementSibling).toHaveClass('at-play__numeros')
})

// Luiz, 02/12/2026 (print): "Não consegui fazer os ajustes... O Atlas ainda está trabalhando no pedido anterior desta obra.
// (código: ocupado)". Não é erro de quem marcou: as marcações esperam o pedido anterior terminar e vão sozinhas.
test('Atlas ocupado com outro pedido da obra: o pedido fica NA FILA e vai sozinho, sem mostrar erro', async () => {
  let livre = false
  const { user, mandar } = await abrir(async () => { if (!livre) throw new Error('ocupado') })
  await marcar(user, 100, 300)
  await user.type(within(await screen.findByRole('dialog', { name: 'Marcação 1' })).getByRole('textbox'), 'Botão maior')
  await user.click(screen.getByRole('button', { name: 'Enviar pedido de mudança' }))
  const lista = screen.getByRole('region', { name: 'Seus pedidos' })
  expect(await within(lista).findByText('NA FILA')).toBeInTheDocument()
  expect(screen.queryByText(/código: ocupado/)).toBeNull()
  await waitFor(() => expect(mandar.mock.calls.length).toBeGreaterThanOrEqual(3))
  livre = true
  expect(await within(lista).findByText('PRONTO')).toBeInTheDocument()
  expect(screen.queryByRole('alert')).toBeNull()
})

// Luiz (17/12/2026, fluidez do protótipo, parte 2): pedido de uma tela só vai com a tela; pronto rápido, aparece Desfazer.
test('pedido de uma tela só leva a tela; mudança rápida mostra "Pronto" com Desfazer', async () => {
  const p = criarPrototipoFixture()
  const e = await p.desenhar('obra', 'Colore', ESTILOS_EXEMPLO[0], 'agenda')
  const telas = e.versoes[0].telas
  const desfazer = vi.fn(async () => {})
  const mandar = vi.fn<(pedido: string, tela?: string) => Promise<{ rapido: boolean; desfazer: () => Promise<void> }>>(async () => ({ rapido: true, desfazer }))
  const user = userEvent.setup()
  render(<TemaProvider><UsarSistema obraNome="Colore" telas={telas} inicial={telas[0].id} onFechar={() => {}} onMandar={mandar} /></TemaProvider>)
  await user.click(screen.getByRole('button', { name: 'Pedir mudança nesta tela' }))
  const balao = screen.getByRole('dialog', { name: 'Pedido para a tela 1' })
  await user.type(within(balao).getByRole('textbox'), 'Troca o título')
  await user.click(within(balao).getByRole('button', { name: 'Enviar pedido de mudança' }))
  expect(mandar.mock.calls[0][1]).toBe(telas[0].id)
  const aviso = await screen.findByRole('status', { name: 'Mudança pronta' })
  await user.click(within(aviso).getByRole('button', { name: 'Desfazer' }))
  expect(desfazer).toHaveBeenCalledTimes(1)
})

// Luiz (17/12/2026, grupo A): no carrossel, os modos Navegar, Editar e Aprovar. Editar desliza o carrossel e abre as ferramentas.
describe('modos Navegar, Editar e Aprovar', () => {
  async function abrirModos(extra: { onTrocarTexto?: (tela: string, de: string, para: string) => Promise<null>; onSalvarPrevia?: (tela: string, html: string, resumo: string) => Promise<object>; historico?: { texto: string; em?: string }[]; onSeguir?: () => void } = {}) {
    const p = criarPrototipoFixture()
    const e = await p.desenhar('obra', 'Colore', ESTILOS_EXEMPLO[0], 'agenda')
    const telas = e.versoes[0].telas
    const props = {
      onMandar: vi.fn<(pedido: string, tela?: string) => Promise<void>>(async () => {}),
      onTrocarTexto: vi.fn<(tela: string, de: string, para: string) => Promise<null>>(async () => null),
      onAnotarRegra: vi.fn<(tela: string, texto: string) => Promise<void>>(async () => {}),
      onAprovar: vi.fn<(ids: string[] | 'todas') => Promise<void>>(async () => {}),
      ...extra,
    }
    const user = userEvent.setup()
    render(<TemaProvider><UsarSistema obraNome="Colore" telas={telas} inicial={telas[0].id} onFechar={() => {}} regras={{ [telas[0].id]: ['Não deixa marcar no domingo.'] }} aprovadas={[]} {...props} /></TemaProvider>)
    return { user, telas, ...props }
  }
  const tocarNoTexto = (texto: string) => {
    const quadro = document.querySelector('iframe.at-proto__tela') as HTMLIFrameElement
    act(() => { window.dispatchEvent(new MessageEvent('message', { data: { tipo: 'atlas:toque', texto }, source: quadro.contentWindow })) })
  }
  test('começa no Navegar; Editar abre as ferramentas e "Concluir" volta ao carrossel', async () => {
    const { user } = await abrirModos()
    const modos = screen.getByRole('group', { name: 'Modo' })
    expect(within(modos).getByRole('button', { name: 'Navegar' })).toHaveAttribute('aria-pressed', 'true')
    await user.click(within(modos).getByRole('button', { name: 'Editar' }))
    const painel = screen.getByRole('region', { name: 'Ferramentas de edição' })
    for (const f of ['Texto', 'Cor', 'Ordem', 'Regra', 'Falar']) expect(within(painel).getByRole('tab', { name: f })).toBeInTheDocument()
    expect(screen.getByRole('dialog', { name: 'Usando o sistema' })).toHaveClass('at-play--editar')
    await user.click(screen.getByRole('button', { name: 'Concluir e voltar ao carrossel' }))
    expect(within(modos).getByRole('button', { name: 'Navegar' })).toHaveAttribute('aria-pressed', 'true')
  })
  test('Texto: toca no texto, escreve o novo e troca; não achou na hora, vira pedido para o Claude', async () => {
    const { user, telas, onTrocarTexto, onMandar } = await abrirModos()
    await user.click(screen.getByRole('button', { name: 'Editar' }))
    tocarNoTexto('Marcar horário')
    const campo = screen.getByRole('textbox', { name: 'Trocar por' })
    expect(campo).toHaveValue('Marcar horário')
    await user.clear(campo); await user.type(campo, 'Agendar')
    await user.click(screen.getByRole('button', { name: 'Trocar' }))
    expect(onTrocarTexto).toHaveBeenCalledWith(telas[0].id, 'Marcar horário', 'Agendar')
    await waitFor(() => expect(onMandar).toHaveBeenCalled())
    expect(onMandar.mock.calls[0][0]).toMatch(/Marcar horário[\s\S]*Agendar/)
    expect(onMandar.mock.calls[0][1]).toBe(telas[0].id)
  })
  test('Ordem: toca num item e sobe; Cor: escolhe e vale para todas as telas', async () => {
    const { user, onMandar } = await abrirModos()
    await user.click(screen.getByRole('button', { name: 'Editar' }))
    await user.click(screen.getByRole('tab', { name: 'Ordem' }))
    tocarNoTexto('Caixa')
    await user.click(screen.getByRole('button', { name: 'Subir' }))
    expect(onMandar.mock.calls[0][0]).toMatch(/"Caixa"[\s\S]*para cima/)
    await user.click(screen.getByRole('tab', { name: 'Cor' }))
    await user.click(screen.getByRole('button', { name: 'Cor #0F6B5C' }))
    expect(onMandar.mock.calls[1][0]).toMatch(/#0F6B5C[\s\S]*todas as telas/)
  })
  // Luiz, 18/12/2026 19h30 (aprovado 20h48): editar na hora. A tela muda no mesmo instante (prévia); o OK grava sem o Claude.
  const telaVista = () => (document.querySelector('iframe.at-proto__tela') as HTMLIFrameElement).getAttribute('srcdoc') ?? ''
  test('Editar na hora · Ordem: Subir muda a tela na hora, entra na lista e o OK grava (sem o Claude)', async () => {
    const onSalvarPrevia = vi.fn(async () => ({}))
    const { user, telas, onMandar } = await abrirModos({ onSalvarPrevia })
    await user.click(screen.getByRole('button', { name: 'Editar' }))
    await user.click(screen.getByRole('tab', { name: 'Ordem' }))
    expect(telaVista().indexOf('>Zé<')).toBeLessThan(telaVista().indexOf('>Rafa<'))
    tocarNoTexto('Rafa')
    await user.click(screen.getByRole('button', { name: 'Subir' }))
    expect(onMandar).not.toHaveBeenCalled()
    expect(telaVista().indexOf('>Rafa<')).toBeLessThan(telaVista().indexOf('>Zé<'))
    const lista = screen.getByRole('list', { name: 'Mudanças desta tela' })
    expect(lista).toHaveTextContent('Subiu "Rafa"')
    await user.click(screen.getByRole('button', { name: /Guardar/ }))
    expect(onSalvarPrevia).toHaveBeenCalledTimes(1)
    const [tela, html] = onSalvarPrevia.mock.calls[0] as unknown as [string, string]
    expect(tela).toBe(telas[0].id)
    expect(html.indexOf('>Rafa<')).toBeLessThan(html.indexOf('>Zé<'))
    expect(screen.queryByRole('list', { name: 'Mudanças desta tela' })).toBeNull()
  })
  test('Editar na hora · Texto: muda enquanto escreve; "Desfazer" volta a tela como estava', async () => {
    const { user, onTrocarTexto, onMandar } = await abrirModos({ onSalvarPrevia: vi.fn(async () => ({})) })
    await user.click(screen.getByRole('button', { name: 'Editar' }))
    tocarNoTexto('Marcar horário')
    const campo = screen.getByRole('textbox', { name: 'Trocar por' })
    await user.clear(campo); await user.type(campo, 'Agendar')
    expect(telaVista()).toContain('Agendar')
    await user.click(screen.getByRole('button', { name: 'Trocar' }))
    expect(onTrocarTexto).not.toHaveBeenCalled()
    expect(onMandar).not.toHaveBeenCalled()
    expect(screen.getByRole('list', { name: 'Mudanças desta tela' })).toHaveTextContent('Agendar')
    await user.click(screen.getByRole('button', { name: 'Desfazer' }))
    expect(telaVista()).not.toContain('Agendar')
  })
  // Luiz, 19/12/2026 06h50: "quando o usuário sair da tela ou clicar em concluir, ele executa a mudança". Sem pergunta.
  test('Editar na hora: trocar de tela, concluir ou sair grava as mudanças da prévia sozinho', async () => {
    const onSalvarPrevia = vi.fn(async () => ({}))
    const { user } = await abrirModos({ onSalvarPrevia })
    await user.click(screen.getByRole('button', { name: 'Editar' }))
    await user.click(screen.getByRole('tab', { name: 'Ordem' }))
    tocarNoTexto('Rafa')
    await user.click(screen.getByRole('button', { name: 'Subir' }))
    await user.click(screen.getByRole('button', { name: 'Ir para a tela 2' }))
    expect(screen.queryByRole('alertdialog')).toBeNull()
    expect(onSalvarPrevia).toHaveBeenCalledTimes(1)
    await user.click(screen.getByRole('button', { name: 'Ir para a tela 1' }))
    tocarNoTexto('Rafa')
    await user.click(screen.getByRole('button', { name: 'Descer' }))
    await user.click(screen.getByRole('button', { name: /Concluir e voltar ao carrossel/ }))
    expect(onSalvarPrevia).toHaveBeenCalledTimes(2)
  })
  // Luiz, 19/12/2026 06h48: "fica salvo embaixo, no card, um controle das mudanças... tudo que o usuário pediu de ajuste".
  test('Editar: o card guarda a lista de tudo o que já foi mudado', async () => {
    const { user } = await abrirModos({ historico: [{ texto: 'Texto: "Agenda" → "Minha agenda"', em: '2026-12-19T09:10:00Z' }, { texto: 'Troque a cor do botão', em: '2026-12-19T09:20:00Z' }] })
    await user.click(screen.getByRole('button', { name: 'Editar' }))
    // Luiz, 20/12/2026 (modo de edição reorganizado, aprovado às 14h25): o histórico fica atrás de um link.
    expect(screen.queryByRole('list', { name: 'Mudanças já feitas' })).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Ver o histórico de mudanças (2)' }))
    const lista = screen.getByRole('list', { name: 'Mudanças já feitas' })
    expect(within(lista).getAllByRole('listitem')).toHaveLength(2)
    expect(lista).toHaveTextContent('Troque a cor do botão')
    expect(lista.textContent!.indexOf('Troque a cor')).toBeLessThan(lista.textContent!.indexOf('Minha agenda')) // a mais nova em cima
  })
  test('Editar: o histórico mostra só as palavras do cliente, nunca o texto que o Atlas manda ao Claude', async () => {
    const { user } = await abrirModos({ historico: [{ texto: 'Pedido do cliente no protótipo. Faça: crie o que falta ou ajuste o que já existe, ligando as telas entre si.\nTela 2 (Aceite), ponto x=65, y=659: acho que precisa de mais contraste aqui', em: '2026-12-20T14:12:00Z' }] })
    await user.click(screen.getByRole('button', { name: 'Editar' }))
    await user.click(screen.getByRole('button', { name: 'Ver o histórico de mudanças (1)' }))
    const lista = screen.getByRole('list', { name: 'Mudanças já feitas' })
    expect(lista).toHaveTextContent('acho que precisa de mais contraste aqui')
    expect(lista).not.toHaveTextContent('Pedido do cliente')
    expect(lista).not.toHaveTextContent('x=65')
  })
  // Luiz, 19/12/2026 06h50: o pincel. Escolhe a cor, toca no pedaço e ele fica pintado na prévia.
  test('Editar · Cor: o pincel pinta o pedaço tocado na prévia', async () => {
    const onSalvarPrevia = vi.fn(async () => ({}))
    const { user } = await abrirModos({ onSalvarPrevia })
    await user.click(screen.getByRole('button', { name: 'Editar' }))
    await user.click(screen.getByRole('tab', { name: 'Cor' }))
    await user.click(screen.getByRole('radio', { name: 'Pintar o fundo' }))
    await user.click(screen.getByRole('button', { name: 'Pincel #0F6B5C' }))
    expect(screen.getByText(/toque no pedaço da tela que quer pintar/i)).toBeInTheDocument()
    tocarNoTexto('Rafa')
    expect(telaVista()).toMatch(/background-color/)
    expect(screen.getByRole('list', { name: 'Mudanças desta tela' })).toHaveTextContent('Pintou o fundo de "Rafa"')
  })
  // Luiz, 19/12/2026 06h52: "aprovei todas... mas e aí? Qual é o próximo passo?" — com todas aprovadas, o próximo passo aparece.
  test('Aprovar: com todas aprovadas, mostra o próximo passo e ele leva às contas', async () => {
    const onSeguir = vi.fn()
    const { user } = await abrirModos({ onSeguir })
    await user.click(screen.getByRole('button', { name: 'Aprovar' }))
    expect(screen.queryByRole('button', { name: /Próximo passo/ })).toBeNull()
    await user.click(screen.getByRole('button', { name: /que faltam/ }))
    expect(screen.getByText(/Todas as telas estão aprovadas/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /Próximo passo: ligar as contas/ }))
    expect(onSeguir).toHaveBeenCalledTimes(1)
  })
  test('Regra: as regras da tela aparecem e uma nova é anotada', async () => {
    const { user, telas, onAnotarRegra } = await abrirModos()
    await user.click(screen.getByRole('button', { name: 'Editar' }))
    await user.click(screen.getByRole('tab', { name: 'Regra' }))
    expect(screen.getByText('Não deixa marcar no domingo.')).toBeInTheDocument()
    await user.type(screen.getByRole('textbox', { name: 'Nova regra desta tela' }), 'Desconto acima de 10% precisa do gerente.')
    await user.click(screen.getByRole('button', { name: 'Anotar a regra' }))
    expect(onAnotarRegra).toHaveBeenCalledWith(telas[0].id, 'Desconto acima de 10% precisa do gerente.')
  })
  test('Aprovar: esta tela, ou todas as que faltam; "Quero mudar" abre o Editar', async () => {
    const { user, telas, onAprovar } = await abrirModos()
    await user.click(screen.getByRole('button', { name: 'Aprovar' }))
    expect(screen.getByText(`0 de ${telas.length} telas aprovadas`)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Aprovar esta tela' }))
    expect(onAprovar).toHaveBeenCalledWith([telas[0].id])
    await user.click(screen.getByRole('button', { name: /^Aprovar as \d+ que faltam$/ }))
    expect(onAprovar).toHaveBeenLastCalledWith('todas')
    await user.click(screen.getByRole('button', { name: 'Quero mudar' }))
    expect(screen.getByRole('region', { name: 'Ferramentas de edição' })).toBeInTheDocument()
  })
})

// Grupo D2 (Luiz, 17/12/2026): telas de celular e de computador separadas no carrossel, com marcador (celular lime, computador azul).
describe('telas por aparelho', () => {
  const TELAS = [
    { id: 'agenda', nome: 'Agenda', aparelho: 'celular' as const, html: '<div>a</div>' },
    { id: 'caixa', nome: 'Caixa', aparelho: 'celular' as const, html: '<div>b</div>' },
    { id: 'painel', nome: 'Painel', aparelho: 'computador' as const, html: '<div>c</div>' },
  ]
  test('com os dois aparelhos: contador de cada um no topo; cada número leva o marcador do aparelho; tocar leva à primeira tela', async () => {
    const user = userEvent.setup()
    render(<TemaProvider><UsarSistema obraNome="Zoe" telas={TELAS} inicial="agenda" onFechar={() => {}} /></TemaProvider>)
    const grupo = screen.getByRole('group', { name: 'Telas por aparelho' })
    expect(within(grupo).getByRole('button', { name: 'Celular · 2' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Ir para a tela 1' })).toHaveClass('at-play__n--celular')
    expect(screen.getByRole('button', { name: 'Ir para a tela 3' })).toHaveClass('at-play__n--computador')
    await user.click(within(grupo).getByRole('button', { name: 'Computador · 1' }))
    expect(screen.getByText('Painel')).toBeInTheDocument()
    expect(within(grupo).getByRole('button', { name: 'Computador · 1' })).toHaveAttribute('aria-pressed', 'true')
  })
  test('só um aparelho: sem contador nem marcador', () => {
    render(<TemaProvider><UsarSistema obraNome="Zoe" telas={TELAS.slice(0, 2)} inicial="agenda" onFechar={() => {}} /></TemaProvider>)
    expect(screen.queryByRole('group', { name: 'Telas por aparelho' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Ir para a tela 1' })).not.toHaveClass('at-play__n--celular')
  })
})

// Luiz, 18/12/2026 19h23: "esconder as bolinhas" vira um olhinho discreto lá em cima, perto de Navegar/Editar/Aprovar;
// Marcar, Pedir mudança e Missões ficam num cantinho, sem a caixa grande em volta.
test('o olhinho das bolinhas fica no topo, junto dos modos, e alterna mostrar/esconder', async () => {
  const p = criarPrototipoFixture()
  const e = await p.desenhar('obra', 'Colore', ESTILOS_EXEMPLO[0], 'agenda')
  const telas = e.versoes[0].telas
  render(<TemaProvider><UsarSistema obraNome="Colore" telas={telas} inicial={telas[0].id} onFechar={() => {}} onMandar={async () => {}} /></TemaProvider>)
  const modos = screen.getByRole('group', { name: 'Modo' })
  const olho = within(modos.parentElement!).getByRole('button', { name: 'Esconder as bolinhas' })
  expect(olho).toHaveAttribute('aria-pressed', 'true')
  expect(olho.textContent).toBe('')
  await userEvent.click(olho)
  expect(within(modos.parentElement!).getByRole('button', { name: 'Mostrar as bolinhas' })).toHaveAttribute('aria-pressed', 'false')
  expect(screen.getByRole('toolbar', { name: 'Ferramentas do teste' }).closest('.at-play__rodape')?.querySelector('.at-play__realce')).toBeNull()
})

// Luiz, 18/12/2026 19h27–19h29: os pedidos ficam guardados na fila da obra. Sair da tela e voltar: continuam lá. No Editar, dá
// para mandar vários sem travar (cada um entra na fila). O que está sendo feito mostra uma barrinha; os outros, a posição.
describe('fila de pedidos guardada', () => {
  const telasDe = async () => { const p = criarPrototipoFixture(); return (await p.desenhar('obra', 'Colore', ESTILOS_EXEMPLO[0], 'agenda')).versoes[0].telas }
  const filaFalsa = () => {
    let lista: import('./ponte-prototipo').FilaDePedidos = { pedidos: [], estimadoMs: 60_000 }
    const pedir = vi.fn(async (tela: string | null, texto: string) => {
      const n = lista.pedidos.length
      lista = { ...lista, pedidos: [...lista.pedidos, { id: `p${n}`, tela, texto, estado: n === 0 ? 'fazendo' : 'fila', criadoEm: Date.now(), ...(n === 0 ? { inicioEm: Date.now() - 30_000 } : {}) }] }
      return lista
    })
    return { pedir, ler: async () => lista }
  }

  test('pedidos voltam ao abrir de novo (vêm da fila guardada), com barrinha no que está sendo feito e posição na fila', async () => {
    const telas = await telasDe()
    const f = filaFalsa()
    await f.pedir(telas[0].id, 'cor verde')
    await f.pedir(telas[1].id, 'texto numa linha')
    render(<TemaProvider><UsarSistema obraNome="Colore" telas={telas} inicial={telas[0].id} onFechar={() => {}} onMandar={async () => {}} fila={f} /></TemaProvider>)
    const lista = await screen.findByRole('region', { name: 'Seus pedidos' })
    expect(lista).toHaveTextContent('cor verde')
    expect(lista).toHaveTextContent('texto numa linha')
    expect(within(lista).getByRole('progressbar', { name: 'Andamento: cor verde' })).toHaveAttribute('aria-valuenow', '50')
    expect(lista).toHaveTextContent('NA FILA · 1º')
  })

  // Luiz, 19/12/2026 06h51: o pedido que não mudou nada diz o que houve (e a pergunta do Atlas), em vez de PRONTO.
  test('pedido que não mudou nada mostra o porquê e a pergunta do Atlas', async () => {
    const telas = await telasDe()
    const lista0: import('./ponte-prototipo').FilaDePedidos = { estimadoMs: 60_000, pedidos: [
      { id: 'a', tela: telas[0].id, texto: 'mova o e-mail', estado: 'erro', erro: 'pedido-vago', resposta: 'Qual e-mail: o de cima ou o de baixo?', criadoEm: 1 },
      { id: 'b', tela: telas[0].id, texto: 'suba o telefone', estado: 'erro', erro: 'sem-mudanca', criadoEm: 2 },
    ] }
    render(<TemaProvider><UsarSistema obraNome="Colore" telas={telas} inicial={telas[0].id} onFechar={() => {}} onMandar={async () => {}} fila={{ pedir: async () => lista0, ler: async () => lista0 }} /></TemaProvider>)
    const lista = await screen.findByRole('region', { name: 'Seus pedidos' })
    expect(lista).toHaveTextContent('Qual e-mail: o de cima ou o de baixo?')
    expect(lista).toHaveTextContent(/devolveu a tela igual/)
    expect(lista).not.toHaveTextContent('PRONTO')
  })
  // Luiz, 20/12/2026 14h13: "tem que ter a opção do usuário responder". A pergunta do Atlas ganha um campo de resposta (com
  // microfone); responder manda o pedido de novo para a mesma tela, com a pergunta e a resposta juntas.
  test('pedido em que o Atlas perguntou: a pessoa responde ali e o pedido volta para a fila com a resposta', async () => {
    const telas = await telasDe()
    const lista0: import('./ponte-prototipo').FilaDePedidos = { estimadoMs: 60_000, pedidos: [
      { id: 'a', tela: telas[0].id, texto: 'achei essa cor fora do padrão', estado: 'erro', erro: 'pedido-vago', resposta: 'Qual cor está fora do padrão?', criadoEm: 1 },
    ] }
    const pedir = vi.fn(async () => lista0)
    const user = userEvent.setup()
    render(<TemaProvider><UsarSistema obraNome="Colore" telas={telas} inicial={telas[0].id} onFechar={() => {}} onMandar={async () => {}} fila={{ pedir, ler: async () => lista0 }} /></TemaProvider>)
    const lista = await screen.findByRole('region', { name: 'Seus pedidos' })
    const campo = within(lista).getByRole('textbox', { name: 'Sua resposta ao Atlas' })
    expect(campo).toHaveValue('')
    expect(campo).not.toHaveAttribute('placeholder')
    expect(within(lista).getByRole('button', { name: /microfone|Falar/i })).toBeInTheDocument()
    expect(within(lista).getByRole('button', { name: 'Responder' })).toBeDisabled()
    await user.type(campo, 'o verde do S&P 500')
    await user.click(within(lista).getByRole('button', { name: 'Responder' }))
    expect(pedir).toHaveBeenCalledWith(telas[0].id, 'achei essa cor fora do padrão (respondi: o verde do S&P 500)', expect.stringMatching(/achei essa cor fora do padrão[\s\S]*O Atlas perguntou: Qual cor está fora do padrão\?[\s\S]*Resposta do cliente: o verde do S&P 500/))
  })
  test('Editar: os pedidos desta tela primeiro; "Todas as telas" mostra os outros', async () => {
    const telas = await telasDe()
    const lista0: import('./ponte-prototipo').FilaDePedidos = { estimadoMs: 60_000, pedidos: [
      { id: 'a', tela: telas[0].id, texto: 'pedido da primeira', estado: 'pronto', criadoEm: 1 },
      { id: 'b', tela: telas[1].id, texto: 'pedido da segunda', estado: 'fila', criadoEm: 2 },
    ] }
    const user = userEvent.setup()
    render(<TemaProvider><UsarSistema obraNome="Colore" telas={telas} inicial={telas[0].id} onFechar={() => {}} onMandar={async () => {}} fila={{ pedir: async () => lista0, ler: async () => lista0 }} /></TemaProvider>)
    await user.click(await screen.findByRole('button', { name: 'Editar' }))
    const abas = screen.getByRole('tablist', { name: 'Quais pedidos' })
    expect(within(abas).getByRole('tab', { name: 'Pedidos desta tela · 1' })).toHaveAttribute('aria-selected', 'true')
    const lista = screen.getByRole('region', { name: 'Seus pedidos' })
    expect(lista).toHaveTextContent('pedido da primeira')
    expect(lista).not.toHaveTextContent('pedido da segunda')
    await user.click(within(abas).getByRole('tab', { name: 'Todas as telas · 2' }))
    expect(screen.getByRole('region', { name: 'Seus pedidos' })).toHaveTextContent('pedido da segunda')
  })
  test('no Editar, mandar uma cor e depois uma ordem não trava: os dois entram na fila', async () => {
    const telas = await telasDe()
    const f = filaFalsa()
    const onMandar = vi.fn(async () => {})
    const user = userEvent.setup()
    render(<TemaProvider><UsarSistema obraNome="Colore" telas={telas} inicial={telas[0].id} onFechar={() => {}} onMandar={onMandar} fila={f} /></TemaProvider>)
    await user.click(screen.getByRole('button', { name: /Editar/ }))
    await user.click(screen.getByRole('tab', { name: 'Cor' }))
    const cores = screen.getAllByRole('button', { name: /^Cor #/ })
    await user.click(cores[0])
    await user.click(cores[1])
    expect(cores[1]).not.toBeDisabled()
    expect(f.pedir).toHaveBeenCalledTimes(2)
    expect(onMandar).not.toHaveBeenCalled()
    expect(await screen.findByRole('region', { name: 'Seus pedidos' })).toBeInTheDocument()
  })
})

// Luiz, 18/12/2026 19h31: a cor muda na hora (regra fixa), sem esperar a fila nem o Claude.
test('Editar · Cor: troca na hora pela regra fixa e mostra "Pronto"', async () => {
  const p = criarPrototipoFixture()
  const telas = (await p.desenhar('obra', 'Colore', ESTILOS_EXEMPLO[0], 'agenda')).versoes[0].telas
  const onTrocarCor = vi.fn(async () => ({ rapido: true, telas: 4 }))
  const onMandar = vi.fn(async () => {})
  const user = userEvent.setup()
  render(<TemaProvider><UsarSistema obraNome="Colore" telas={telas} inicial={telas[0].id} onFechar={() => {}} onMandar={onMandar} onTrocarCor={onTrocarCor} /></TemaProvider>)
  await user.click(screen.getByRole('button', { name: /Editar/ }))
  await user.click(screen.getByRole('tab', { name: 'Cor' }))
  await user.click(screen.getAllByRole('button', { name: /^Cor #/ })[1])
  expect(onTrocarCor).toHaveBeenCalledWith('#0F6B5C')
  expect(onMandar).not.toHaveBeenCalled()
  expect(await screen.findByText(/A mudança já está nas 4 telas/)).toBeInTheDocument()
})
