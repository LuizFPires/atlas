import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { TemaProvider } from '../tema/tema'
import { UsarSistema } from './UsarSistema'
import { criarPrototipoFixture } from './ponte-prototipo'
import { ESTILOS_EXEMPLO } from './ponte-estilo'

// Milestone 40 (Luiz, 24/11/2026): marcação na tela, o Atlas sugere a ação (Aceitar, Sugerir outra, Editar) e as marcações vão
// juntas para o Atlas fazer, criando o que falta ou ajustando o que já existe.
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

test('marcar: o pino cai no lugar e o Atlas sugere a ação; "Sugerir outra" troca; "Aceitar" guarda', async () => {
  const { user } = await abrir()
  await marcar(user, 100, 300)
  expect(screen.getByRole('button', { name: 'Marcação 1' })).toBeInTheDocument()
  const balao = await screen.findByRole('dialog', { name: 'Marcação 1' })
  expect(balao).toHaveTextContent('DESENHAR O QUE FALTA')
  expect(await within(balao).findByText(/O ATLAS SUGERE · 1 DE 3/)).toBeInTheDocument()
  expect(balao).toHaveTextContent('Ao tocar no item, abrir o detalhe com tudo dele.')
  await user.click(within(balao).getByRole('button', { name: 'Sugerir outra' }))
  expect(balao).toHaveTextContent(/2 DE 3/)
  await user.click(within(balao).getByRole('button', { name: 'Aceitar' }))
  const lista = screen.getByRole('region', { name: 'Suas marcações' })
  expect(lista).toHaveTextContent('SUAS MARCAÇÕES · 1')
  expect(lista).toHaveTextContent('Ao tocar no item, abrir um resumo curto com dois botões.')
})

test('"Editar" abre a sugestão como texto para mudar (com microfone) e "Guardar marcação" guarda o que a pessoa escreveu', async () => {
  const { user } = await abrir()
  await marcar(user, 100, 700)
  const balao = await screen.findByRole('dialog', { name: 'Marcação 1' })
  expect(balao).toHaveTextContent('CRIAR ALGO NOVO AQUI')
  await within(balao).findByText(/O ATLAS SUGERE/)
  await user.click(within(balao).getByRole('button', { name: 'Editar' }))
  const campo = within(balao).getByRole('textbox')
  expect(campo).toHaveValue('Colocar aqui um botão "Repetir o último".')
  expect(within(balao).getByRole('button', { name: 'Falar' })).toBeInTheDocument()
  await user.clear(campo)
  await user.type(campo, 'Um botão de ligar para o cliente')
  await user.click(within(balao).getByRole('button', { name: 'Guardar marcação' }))
  expect(screen.getByRole('region', { name: 'Suas marcações' })).toHaveTextContent('Um botão de ligar para o cliente')
})

test('"Mandar para o Atlas fazer" leva todas as marcações num pedido só (tela, ponto, o que é e o que fazer) e limpa os pinos', async () => {
  const { user, mandar, telas } = await abrir()
  await marcar(user, 100, 300)
  await user.click(await screen.findByRole('button', { name: 'Aceitar' }))
  await user.click(screen.getByRole('button', { name: 'Próxima tela' }))
  await marcar(user, 50, 60)
  await user.click(await screen.findByRole('button', { name: 'Aceitar' }))
  await user.click(screen.getByRole('button', { name: 'Mandar para o Atlas fazer' }))
  await waitFor(() => expect(mandar).toHaveBeenCalledTimes(1))
  const pedido = mandar.mock.calls[0][0]
  expect(pedido).toContain(`1. Tela 1 (${telas[0].nome}), no ponto x=100, y=300 [desenhar: Item da lista]: Ao tocar no item, abrir o detalhe com tudo dele.`)
  expect(pedido).toContain(`2. Tela 2 (${telas[1].nome}), no ponto x=50, y=60 [ajustar: Título da tela]: Trocar o título por um mais curto.`)
  expect(await screen.findByText(/Pronto/)).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /^Marcação \d/ })).toBeNull()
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
  await within(balao).findByText(/O ATLAS SUGERE/)
  await user.click(within(balao).getByRole('button', { name: 'Aceitar' }))
  await user.click(screen.getByRole('button', { name: /Mandar para o Atlas fazer/ }))
  await waitFor(() => expect(mandar).toHaveBeenCalled())
  expect(mandar.mock.calls[0][0]).toContain(`1. Tela 2 (${telas[1].nome})`)
  // Os números do app levam a prévia à tela pedida sem recarregar
  await user.click(screen.getByRole('button', { name: 'Ir para a tela 3' }))
  expect(pedidos).toContainEqual({ tipo: 'atlas:ir', id: telas[2].id })
  expect(document.querySelector<HTMLIFrameElement>('.at-play__aparelho iframe')).toBe(frame)
  avisar('falta') // "ainda não foi desenhada": continua na última tela conhecida
  expect(screen.getByText(`Tela 3 de ${telas.length} · ${telas[2].nome}`)).toBeInTheDocument()
})

// Luiz (29/11/2026): "vamos ouvir o usuário primeiro". Ao marcar, o campo com o microfone já aparece; a sugestão do Atlas chega
// em segundo plano, embaixo, sem travar quem já está falando.
test('marcar: o campo para falar/escrever aparece na hora; a sugestão chega embaixo e não apaga o que a pessoa já escreveu', async () => {
  const p = criarPrototipoFixture()
  const e = await p.desenhar('obra', 'Colore', ESTILOS_EXEMPLO[0], 'agenda')
  const telas = e.versoes[0].telas
  let soltar: () => void = () => {}
  const sugerir = (id: string, x: number, y: number) => new Promise<Awaited<ReturnType<NonNullable<typeof p.sugerirMarcacao>>>>((ok) => { soltar = () => void p.sugerirMarcacao!('obra', id, x, y).then(ok) })
  const user = userEvent.setup()
  render(<TemaProvider><UsarSistema obraNome="Colore" telas={telas} inicial={telas[0].id} onFechar={() => {}} sugerir={sugerir} onMandar={async () => {}} /></TemaProvider>)
  await marcar(user, 100, 300)
  const balao = await screen.findByRole('dialog', { name: 'Marcação 1' })
  const campo = within(balao).getByRole('textbox', { name: 'O que você quer aqui?' })
  await waitFor(() => expect(campo).toHaveFocus())
  expect(within(balao).getByRole('button', { name: 'Falar' })).toBeInTheDocument()
  expect(within(balao).getByRole('status')).toHaveTextContent(/O Atlas também está olhando este ponto/)
  await user.type(campo, 'Mostrar o telefone do cliente')
  await act(async () => { soltar(); await new Promise((r) => setTimeout(r, 0)) })
  expect(await within(balao).findByText(/O ATLAS SUGERE/)).toBeInTheDocument()
  expect(campo).toHaveValue('Mostrar o telefone do cliente')
  await user.click(within(balao).getByRole('button', { name: 'Guardar marcação' }))
  expect(screen.getByRole('region', { name: 'Suas marcações' })).toHaveTextContent('Mostrar o telefone do cliente')
})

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

  test('botão que não leva a nada: o Atlas avisa e "Certo, anota" vira uma marcação guardada', async () => {
    const { user, avisar } = await abrirComMissoes()
    await user.click(screen.getByRole('button', { name: 'Testar com missões' }))
    await screen.findByText(/MISSÃO 1 DE 2/)
    avisar('falta')
    const alerta = await screen.findByRole('alertdialog', { name: 'Parece que você travou aqui' })
    await user.click(within(alerta).getByRole('button', { name: 'Certo, anota' }))
    expect(screen.getByRole('region', { name: 'Suas marcações' })).toHaveTextContent(/ainda não leva a lugar nenhum/)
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
    await user.click(within(balao).getByRole('button', { name: 'Mandar para o Atlas fazer' }))
    expect(mandar).toHaveBeenCalledTimes(1)
    expect(mandar.mock.calls[0][0]).toContain(`Tela 1 (${telas[0].nome}), na tela toda: Deixe o botão maior`)
    expect(screen.getByRole('dialog', { name: 'Usando o sistema' })).toBeInTheDocument()
    expect(await screen.findByText(/O ajuste foi feito/)).toBeInTheDocument()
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
test('tela de computador: faixa embaixo e painel "Telas"; celular continua igual', async () => {
  const p = criarPrototipoFixture()
  const e = await p.desenhar('obra', 'Colore', ESTILOS_EXEMPLO[0], 'agenda')
  const base = e.versoes[0].telas
  const web = base.map((t) => ({ ...t, aparelho: 'computador' as const }))
  const user = userEvent.setup()
  const { unmount } = render(<TemaProvider><UsarSistema obraNome="Colore" telas={web} inicial={web[0].id} onFechar={() => {}} onMandar={async () => {}} /></TemaProvider>)
  expect(document.querySelector('.at-play--web')).not.toBeNull()
  expect(document.querySelector('.at-play__numeros--faixa')).not.toBeNull()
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
  expect(document.querySelector('.at-play__numeros--faixa')).toBeNull()
})

// Luiz, 02/12/2026 (print): "Não consegui fazer os ajustes... O Atlas ainda está trabalhando no pedido anterior desta obra.
// (código: ocupado)". Não é erro de quem marcou: as marcações esperam o pedido anterior terminar e vão sozinhas.
test('Atlas ocupado com outro pedido da obra: as marcações esperam e vão sozinhas, sem mostrar erro', async () => {
  let livre = false
  const { user, mandar } = await abrir(async () => { if (!livre) throw new Error('ocupado') })
  await marcar(user, 100, 300)
  await user.click(await screen.findByRole('button', { name: 'Aceitar' }))
  await user.click(screen.getByRole('button', { name: 'Mandar para o Atlas fazer' }))
  expect(await screen.findByText(/terminando outro pedido desta obra/)).toBeInTheDocument()
  expect(screen.queryByText(/código: ocupado/)).toBeNull()
  await waitFor(() => expect(mandar.mock.calls.length).toBeGreaterThanOrEqual(3))
  livre = true
  expect(await screen.findByText(/O ajuste foi feito/)).toBeInTheDocument()
  expect(screen.queryByText(/Não consegui fazer os ajustes/)).toBeNull()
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
  await user.click(within(balao).getByRole('button', { name: 'Mandar para o Atlas fazer' }))
  expect(mandar.mock.calls[0][1]).toBe(telas[0].id)
  const aviso = await screen.findByRole('status', { name: 'Mudança pronta' })
  await user.click(within(aviso).getByRole('button', { name: 'Desfazer' }))
  expect(desfazer).toHaveBeenCalledTimes(1)
})

// Luiz (17/12/2026, grupo A): no carrossel, os modos Navegar, Editar e Aprovar. Editar desliza o carrossel e abre as ferramentas.
describe('modos Navegar, Editar e Aprovar', () => {
  async function abrirModos(extra: { onTrocarTexto?: (tela: string, de: string, para: string) => Promise<null> } = {}) {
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
