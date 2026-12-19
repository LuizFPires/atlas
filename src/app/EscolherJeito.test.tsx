import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { EscolherJeito } from './EscolherJeito'
import { criarEstiloFixture } from './ponte-estilo'
import { FRASES } from './jeitos/moldes'

const OBRA = { nome: 'Agenda da Barbearia do Zé', pasta: 'agenda-da-barbearia-do-ze' }
const montar = (mudar: (e: ReturnType<typeof criarEstiloFixture>) => void = () => {}) => {
  const estilo = criarEstiloFixture()
  mudar(estilo)
  const onGuardado = vi.fn(), onReferencia = vi.fn()
  const arquivos = { escolher: vi.fn(async () => null), guardar: vi.fn(async () => ({ nome: 'x.png', caminho: 'x' })) }
  render(<EscolherJeito obra={OBRA} estilo={estilo} arquivos={arquivos} onGuardado={onGuardado} onReferencia={onReferencia} />)
  return { estilo, onGuardado, onReferencia }
}
const clicar = (n: string | RegExp) => userEvent.click(screen.getByRole('button', { name: n }))
const pronto = () => screen.findByRole('article', { name: 'Vitrine' })

// Luiz (12/12/2026): a etapa do visual abre pensando nas telas e mostra os 10 jeitos, um por vez.
test('abre com "Pensando em algumas telas para você escolher…" e depois mostra o primeiro dos 10 jeitos', async () => {
  let soltar: (f: string[]) => void = () => {}
  montar((e) => { e.adaptarFrases = () => new Promise((r) => { soltar = r }) })
  expect(screen.getByRole('status')).toHaveTextContent('Pensando em algumas telas para você escolher…')
  // O botão da referência só aparece depois da espera.
  expect(screen.queryByRole('button', { name: /pela minha referência/ })).toBeNull()
  soltar([...FRASES])
  const cartao = await pronto()
  expect(within(cartao).getByText('01 / 10')).toBeInTheDocument()
  expect(within(cartao).getByText(/Fotos grandes e letra clássica/)).toBeInTheDocument()
  expect(screen.getAllByRole('button', { name: /pela minha referência/ }).length).toBeGreaterThan(0)
})

test('as telas vêm com as frases da ideia do cliente, e o pedido leva as frases do Atlas e a pasta da obra', async () => {
  const pedido = vi.fn(async (_p: string, f: readonly string[]) => f.map((x) => (x === 'Barbearia do Zé' ? 'Clínica da Ana' : x)))
  montar((e) => { e.adaptarFrases = pedido })
  await pronto()
  expect(pedido).toHaveBeenCalledWith(OBRA.pasta, FRASES)
  await clicar('Próximo jeito')
  expect(screen.getByRole('article', { name: 'Painel' })).toHaveTextContent('Clínica da Ana')
})

test('setas discretas passam um jeito por vez; no primeiro não dá para voltar e no último não dá para avançar', async () => {
  montar()
  await pronto()
  expect(screen.getByRole('button', { name: 'Jeito anterior' })).toBeDisabled()
  await clicar('Próximo jeito')
  expect(within(screen.getByRole('article', { name: 'Painel' })).getByText('02 / 10')).toBeInTheDocument()
  for (let i = 0; i < 8; i++) await clicar('Próximo jeito')
  expect(screen.getByRole('article', { name: 'Mural' })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Próximo jeito' })).toBeDisabled()
})

test('no celular aparecem as 5 telas do caminho; no computador, as 3, e o toque amplia', async () => {
  montar()
  const cartao = await pronto()
  expect(within(cartao).getAllByRole('img')).toHaveLength(5)
  expect(within(cartao).getByText('Apresentar')).toBeInTheDocument()
  await clicar('No computador')
  expect(within(cartao).getAllByRole('img')).toHaveLength(3)
  await clicar('Ampliar a tela Clientes')
  const janela = screen.getByRole('dialog', { name: 'Vitrine · Clientes' })
  expect(within(janela).getByRole('img')).toBeInTheDocument()
  await userEvent.click(within(janela).getByRole('button', { name: 'Fechar' }))
  expect(screen.queryByRole('dialog')).toBeNull()
})

test('as 6 combinações de cores mudam as telas na hora, sem mostrar teoria de cores', async () => {
  montar()
  const cartao = await pronto()
  await clicar('Próximo jeito')
  const painel = screen.getByRole('article', { name: 'Painel' })
  const cores = within(painel).getByRole('group', { name: 'Cores' })
  expect(within(cores).getAllByRole('button', { pressed: true })).toHaveLength(1)
  expect(within(cores).getByRole('button', { name: 'Cores deste jeito' })).toHaveAttribute('aria-pressed', 'true')
  const antes = within(painel).getAllByRole('img')[0].style.getPropertyValue('--s-bg')
  await userEvent.click(within(cores).getByRole('button', { name: 'Cores opostas' }))
  expect(within(painel).getAllByRole('img')[0].style.getPropertyValue('--s-bg')).not.toBe(antes)
  // Os nomes das harmonias ficam só para o leitor de tela: nada escrito na tela.
  expect(painel).not.toHaveTextContent('Cores opostas')
  expect(cartao).toBeTruthy()
})

test('o gráfico 60 · 30 · 10 deixa trocar uma cor só, pelo seletor ou digitando o código', async () => {
  montar()
  const cartao = await pronto()
  await userEvent.click(within(cartao).getByRole('button', { name: 'Trocar a cor de destaque (10%)' }))
  const campo = within(cartao).getByRole('textbox', { name: 'Código da cor' })
  await userEvent.clear(campo)
  await userEvent.type(campo, '#0F9D86')
  expect(within(cartao).getAllByRole('img')[0].style.getPropertyValue('--s-pri')).toBe('#0f9d86')
  // Código que não é cor não muda nada.
  await userEvent.clear(campo)
  await userEvent.type(campo, 'azul')
  expect(within(cartao).getAllByRole('img')[0].style.getPropertyValue('--s-pri')).toBe('#0f9d86')
})

// Luiz (18/12/2026 05h38): um toque em "Quero este" já guarda e segue; sem a etapa "Você escolheu este / Usar este visual".
test('um toque em "Quero este" guarda o jeito, as cores e as 8 telas no design system da obra', async () => {
  const { estilo, onGuardado } = montar()
  const guardar = vi.spyOn(estilo, 'materializar')
  await pronto()
  await clicar('Próximo jeito')
  await clicar('Quero este')
  expect(screen.queryByText('Você escolheu este')).toBeNull()
  expect(screen.queryByRole('button', { name: 'Usar este visual →' })).toBeNull()
  await waitFor(() => expect(onGuardado).toHaveBeenCalled())
  const [pasta, origem] = guardar.mock.calls[0]
  expect(pasta).toBe(OBRA.pasta)
  expect(origem).toMatchObject({ tipo: 'jeito', jeito: { k: 2 }, estilo: { nome: 'Painel', destaque: '#5b4bf0' } })
  expect(origem.tipo === 'jeito' && origem.telas?.map((t) => t.nome)).toEqual(['celular-1', 'celular-2', 'celular-3', 'celular-4', 'celular-5', 'computador-1', 'computador-2', 'computador-3'])
  expect(onGuardado.mock.calls[0][0]).toMatchObject({ estilo: { nome: 'Painel' }, caminho: expect.stringMatching(/design-system\.md$/) })
})

test('enquanto guarda, o botão avisa e não aceita outro toque', async () => {
  let soltar = () => {}
  const { onGuardado } = montar((e) => { const orig = e.materializar.bind(e); e.materializar = (p, o) => new Promise((r) => { soltar = () => r(orig(p, o)) }) })
  await pronto()
  await clicar('Quero este')
  expect(screen.getByRole('button', { name: 'Guardando…' })).toBeDisabled()
  soltar()
  await waitFor(() => expect(onGuardado).toHaveBeenCalledTimes(1))
})

test('se o Claude não responder, os jeitos aparecem com textos de exemplo e um aviso calmo', async () => {
  montar((e) => { e.adaptarFrases = async () => { throw new Error('resposta-invalida') } })
  const cartao = await pronto()
  expect(screen.getByRole('alert')).toHaveTextContent('exemplo de uma barbearia')
  expect(cartao).toHaveTextContent('ZÉ BARBEARIA')
})

test('sem o Claude conectado, oferece conectar e ainda mostra os jeitos', async () => {
  const conectar = vi.fn()
  const estilo = criarEstiloFixture()
  estilo.adaptarFrases = async () => { throw new Error('claude-nao-logado') }
  render(<EscolherJeito obra={OBRA} estilo={estilo} onGuardado={vi.fn()} onReferencia={vi.fn()} onConectarClaude={conectar} />)
  await pronto()
  await clicar('Conectar o Claude agora')
  expect(conectar).toHaveBeenCalled()
})

// Luiz (16/12/2026 11h48 e 11h55, protótipo aprovado 13h12): "Nenhum me agradou" não volta ao modo antigo dos 3 estilos.
// Pergunta se a pessoa quer mostrar um print de referência ou só ver mais uma ideia, e o resultado entra como jeito 11.
const NOVO = { base: 6, nome: 'Pregão', de: 'Fundo escuro e verde de alta, como o aplicativo que você mostrou.', a: '#0f1512', b: '#1c2a22', c: '#35d07f' }
const abrirPergunta = async () => { await pronto(); await clicar(/Nenhum me agradou/) }

test('"Nenhum me agradou" pergunta como a pessoa quer o próximo, e dá para voltar aos 10', async () => {
  const { onReferencia } = montar()
  await abrirPergunta()
  expect(screen.getByRole('heading', { name: 'Sem problema. Como você quer o próximo?' })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: /Vou mostrar um aplicativo que eu gosto/ })).toHaveAttribute('aria-pressed', 'true')
  expect(screen.getByRole('button', { name: /Só quero ver mais uma ideia/ })).toHaveAttribute('aria-pressed', 'false')
  expect(onReferencia).not.toHaveBeenCalled()
  await clicar('Voltar aos 10 jeitos')
  expect(screen.getByRole('article', { name: 'Vitrine' })).toBeInTheDocument()
})

test('"Só quero ver mais uma ideia": o Atlas cria o jeito 11 e ele entra no mesmo carrossel, com os 10 ainda lá', async () => {
  const novoJeito = vi.fn(async () => NOVO)
  montar((e) => { e.novoJeito = novoJeito })
  await abrirPergunta()
  await clicar(/Só quero ver mais uma ideia/)
  await clicar('Criar o jeito 11 →')
  const cartao = await screen.findByRole('article', { name: 'Pregão' })
  expect(novoJeito).toHaveBeenCalledWith(OBRA.pasta, { print: null, extra: '', feitos: [] })
  expect(within(cartao).getByText('11 / 11')).toBeInTheDocument()
  expect(within(cartao).getByText('NOVO · IDEIA DO ATLAS')).toBeInTheDocument()
  expect(within(cartao).getByText(NOVO.de)).toBeInTheDocument()
  expect(within(screen.getByRole('navigation')).getByText('11 de 11')).toBeInTheDocument()
  await clicar('Jeito anterior')
  expect(screen.getByRole('article', { name: 'Mural' })).toBeInTheDocument()
  await clicar('Próximo jeito')
  // Não era isso ainda: pede o 12, contando ao Claude o que já foi feito.
  await clicar('Ainda não é isso: criar o jeito 12')
  await clicar(/Só quero ver mais uma ideia/)
  await clicar('Criar o jeito 12 →')
  await waitFor(() => expect(novoJeito).toHaveBeenLastCalledWith(OBRA.pasta, { print: null, extra: '', feitos: [{ base: 6, nome: 'Pregão', c: '#35d07f' }] }))
  expect(await screen.findByText('12 de 12')).toBeInTheDocument()
})

test('com print de referência: guarda o print na obra e o Claude desenha parecido', async () => {
  const novoJeito = vi.fn(async () => NOVO)
  const arquivos = { escolher: vi.fn(async () => ({ nome: 'app-que-gosto.png', tamanho: 10, token: 't1' })), guardar: vi.fn(async () => ({ nome: 'app-que-gosto.png', caminho: 'x' })) }
  const estilo = { ...criarEstiloFixture(), novoJeito }
  render(<EscolherJeito obra={OBRA} estilo={estilo} arquivos={arquivos} onGuardado={vi.fn()} onReferencia={vi.fn()} />)
  await abrirPergunta()
  // Sem o print, não segue: diz o que falta.
  await clicar('Criar o jeito 11 →')
  expect(screen.getByRole('alert')).toHaveTextContent('Escolha o print primeiro')
  expect(novoJeito).not.toHaveBeenCalled()
  await clicar('Escolher o print')
  expect(arquivos.guardar).toHaveBeenCalledWith(OBRA.pasta, 'estilo/referencias', 't1')
  expect(await screen.findByText('app-que-gosto.png')).toBeInTheDocument()
  await clicar('Criar o jeito 11 →')
  const cartao = await screen.findByRole('article', { name: 'Pregão' })
  expect(novoJeito).toHaveBeenCalledWith(OBRA.pasta, { print: 'app-que-gosto.png', extra: '', feitos: [] })
  expect(within(cartao).getByText('NOVO · PELA SUA REFERÊNCIA')).toBeInTheDocument()
})

test('o jeito 11 escolhido é guardado com a arrumação de base e as cores novas', async () => {
  const { estilo, onGuardado } = montar((e) => { e.novoJeito = async () => NOVO })
  await abrirPergunta()
  await clicar(/Só quero ver mais uma ideia/)
  await clicar('Criar o jeito 11 →')
  await screen.findByRole('article', { name: 'Pregão' })
  await clicar('Quero este')
  await waitFor(() => expect(onGuardado).toHaveBeenCalled())
  const origem = estilo.origens.at(-1)!
  expect(origem.tipo === 'jeito' && origem.jeito.k).toBe(6)
  expect(origem.tipo === 'jeito' && origem.estilo.destaque).toBe('#35d07f')
  expect(origem.tipo === 'jeito' && origem.estilo.fundo).toBe('#0f1512')
})

test('se o Claude falhar ou responder fora do formato, a pessoa fica na pergunta com um recado calmo e os 10 continuam', async () => {
  let resposta: unknown = null
  montar((e) => { e.novoJeito = async () => { if (!resposta) throw new Error('resposta-invalida'); return resposta as typeof NOVO } })
  await abrirPergunta()
  await clicar(/Só quero ver mais uma ideia/)
  await clicar('Criar o jeito 11 →')
  expect(await screen.findByRole('alert')).toHaveTextContent('Não consegui criar o jeito 11 agora')
  resposta = { ...NOVO, base: 99 }
  await clicar('Criar o jeito 11 →')
  await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Não consegui criar o jeito 11 agora'))
  resposta = { ...NOVO, c: 'javascript:alert(1)' }
  await clicar('Criar o jeito 11 →')
  await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Não consegui criar o jeito 11 agora'))
  await clicar('Voltar aos 10 jeitos')
  expect(within(screen.getByRole('navigation')).getByText('1 de 10')).toBeInTheDocument()
})

test('num Atlas sem a criação do jeito novo, "Nenhum me agradou" segue para o caminho da referência de antes', async () => {
  const estilo = criarEstiloFixture()
  delete estilo.novoJeito
  const onReferencia = vi.fn()
  render(<EscolherJeito obra={OBRA} estilo={estilo} onGuardado={vi.fn()} onReferencia={onReferencia} />)
  await pronto()
  await clicar(/Nenhum me agradou/)
  expect(onReferencia).toHaveBeenCalled()
})

test('se não der para guardar, a escolha continua na tela com o motivo', async () => {
  const { onGuardado } = montar((e) => { e.materializar = async () => { throw new Error('sem-espaco') } })
  await pronto()
  await clicar('Quero este')
  expect(await screen.findByRole('alert')).toHaveTextContent('Não consegui guardar o visual')
  expect(onGuardado).not.toHaveBeenCalled()
  expect(screen.getByRole('button', { name: 'Quero este' })).toBeEnabled()
})

// Luiz (16/12/2026 11h41–11h43, com o João): a barra da espera chegava a 100% e ainda faltava; os pontos de 1 a 10 ficavam escondidos
// embaixo; a setinha para o próximo jeito era apagada; e as cores escolhidas quase não apareciam nas telas com foto.
test('espera: a barra anda devagar e nunca chega a 100% antes das telas ficarem prontas', async () => {
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] })
  try {
    let soltar: (f: string[]) => void = () => {}
    montar((e) => { e.adaptarFrases = () => new Promise((r) => { soltar = r }) })
    const barra = () => Number(screen.getByRole('progressbar', { name: 'Montando as telas' }).getAttribute('aria-valuenow'))
    expect(barra()).toBeLessThan(10)
    await vi.advanceTimersByTimeAsync(120_000)
    const em2min = barra()
    expect(em2min).toBeGreaterThan(50)
    expect(em2min).toBeLessThan(90)
    await vi.advanceTimersByTimeAsync(600_000)
    expect(barra()).toBeLessThan(96)
    expect(screen.getByRole('status')).toHaveTextContent(/um pouco mais/)
    soltar([...FRASES])
  } finally { vi.useRealTimers() }
  expect(await pronto()).toBeInTheDocument()
})

test('os 10 jeitos ficam no alto, à vista, e cada ponto leva ao jeito', async () => {
  montar()
  await pronto()
  const nav = screen.getByRole('navigation', { name: 'Os jeitos' })
  expect(nav.compareDocumentPosition(screen.getByRole('article', { name: 'Vitrine' })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  expect(within(nav).getByText('1 de 10')).toBeInTheDocument()
  await userEvent.click(within(nav).getByRole('button', { name: 'Ver o jeito 3' }))
  expect(screen.getByRole('article', { name: 'Linha do tempo' })).toBeInTheDocument()
  expect(within(nav).getByRole('button', { name: 'Ver o jeito 3' })).toHaveAttribute('aria-current', 'true')
})

test('a setinha do próximo jeito chama a atenção (pulsa) até a pessoa passar para o lado a primeira vez', async () => {
  montar()
  await pronto()
  expect(screen.getByRole('button', { name: 'Próximo jeito' })).toHaveClass('at-jeitos__seta--chama')
  await clicar('Próximo jeito')
  expect(screen.getByRole('button', { name: 'Próximo jeito' })).not.toHaveClass('at-jeitos__seta--chama')
})

test('com cores escolhidas, as fotos de exemplo também ganham as cores (não ficam marrons)', async () => {
  montar()
  const cartao = await pronto()
  expect(within(cartao).getAllByRole('img')[0]).not.toHaveClass('at-jeito--cores')
  await userEvent.click(within(within(cartao).getByRole('group', { name: 'Cores' })).getByRole('button', { name: 'Cores opostas' }))
  expect(within(cartao).getAllByRole('img')[0]).toHaveClass('at-jeito--cores')
})

// Luiz (16/12/2026): as imagens das telas combinam com a ideia do cliente.
// O encosto da cadeira do barbeiro (jeitos/arte.ts, ORIGINAL.cad), como o navegador escreve.
const CADEIRA = 'x="70" y="52" width="60" height="62"'
test('com o tema que o Claude escolheu (ações), as telas não mostram a cadeira do barbeiro', async () => {
  montar((e) => { e.adaptarFrases = async (_p, f) => ({ frases: f.map((x) => (x === 'Barbearia do Zé' ? 'Mesa de Ações' : x)), tema: 'financas' }) })
  expect((await pronto()).innerHTML).not.toContain(CADEIRA)
})

test('frases adaptadas sem tema (Atlas antigo): desenho neutro, nunca a cadeira; no exemplo da barbearia, a cadeira fica', async () => {
  const { unmount } = render(<EscolherJeito obra={OBRA} estilo={{ ...criarEstiloFixture(), adaptarFrases: async (_p, f) => f.map((x) => (x === 'Barbearia do Zé' ? 'Clínica da Ana' : x)) }} onGuardado={() => {}} onReferencia={() => {}} />)
  expect((await pronto()).innerHTML).not.toContain(CADEIRA)
  unmount()
  montar((e) => { e.adaptarFrases = async () => { throw new Error('claude-nao-logado') } })
  expect((await pronto()).innerHTML).toContain(CADEIRA)
})

// Luiz, 18/12/2026 21h58 ("a 11ª tela ficou exatamente igual à 5ª") e 19/12/2026 04h25: o jeito novo é desenhado do zero.
test('jeito desenhado do zero: as telas são as do desenho (não as do jeito base) e são elas que vão para a obra', async () => {
  const desenho = { css: '.o{color:var(--s-pri)}', celular: ['<div class="o">ORDEM DO DIA</div>', '<p>2</p>', '<p>3</p>', '<p>4</p>', '<p>5</p>'], computador: ['<p>A</p>', '<p>B</p>', '<p>C</p>'] }
  const { estilo, onGuardado } = montar((e) => { e.novoJeito = async () => ({ ...NOVO, desenho }) })
  await abrirPergunta()
  await clicar(/Só quero ver mais uma ideia/)
  await clicar('Criar o jeito 11 →')
  const cartao = await screen.findByRole('article', { name: 'Pregão' })
  const quadros = cartao.querySelectorAll('iframe[sandbox=""]')
  expect(quadros.length).toBeGreaterThanOrEqual(5)
  expect(quadros[0].getAttribute('srcdoc')).toContain('ORDEM DO DIA')
  await clicar('Quero este')
  await waitFor(() => expect(onGuardado).toHaveBeenCalled())
  const origem = estilo.origens.at(-1)!
  expect(origem.tipo === 'jeito' && origem.jeito).toEqual({ k: 6, desenhado: true, nome: 'Pregão', de: NOVO.de })
  expect(origem.tipo === 'jeito' && origem.telas?.[0].html).toContain('ORDEM DO DIA')
})

// PLAN M153 item 1 (Luiz, 19/12/2026): "Quero este, com um ajuste". O cliente fala, escreve ou manda um print, e o Atlas cria o
// próximo a partir daquele jeito, sem mexer nos 10.
test('"Quero este, com um ajuste": pede o que mudar (campo vazio, com microfone) e cria o 11 a partir daquele jeito', async () => {
  const novoJeito = vi.fn(async () => ({ ...NOVO, base: 1, nome: 'Vitrine clara' }))
  montar((e) => { e.novoJeito = novoJeito })
  await pronto()
  await clicar('Quero este, com um ajuste')
  expect(screen.getByRole('heading', { name: 'O que você quer mudar no Vitrine?' })).toBeInTheDocument()
  const campo = screen.getByLabelText('O que você quer mudar')
  expect(campo).toHaveValue('')
  expect(campo).not.toHaveAttribute('placeholder')
  await clicar('Criar o jeito 11 →')
  expect(screen.getByRole('alert')).toHaveTextContent('Conte o que você quer mudar')
  expect(novoJeito).not.toHaveBeenCalled()
  await userEvent.type(campo, 'fundo mais claro')
  await clicar('Criar o jeito 11 →')
  const cartao = await screen.findByRole('article', { name: 'Vitrine clara' })
  expect(novoJeito).toHaveBeenCalledWith(OBRA.pasta, { print: null, extra: '', feitos: [], ajuste: { base: 1, texto: 'fundo mais claro' } })
  expect(within(cartao).getByText('NOVO · AJUSTE DO VITRINE')).toBeInTheDocument()
  expect(screen.getByRole('article', { name: 'Vitrine clara' })).toBeInTheDocument()
})

// M152 item 6 (Luiz, 12/12/2026): o Claude diz se a ideia pede cores quentes ou frias; esses jeitos vêm na frente.
test('ideia de cores frias: os jeitos de cor fria vêm primeiro, com o aviso; os outros continuam todos lá', async () => {
  montar((e) => { e.adaptarFrases = async (_p, f) => ({ frases: [...f].map((x) => (x === 'Barbearia do Zé' ? 'Clínica da Ana' : x)), tema: 'saude', cores: 'frias' }) })
  const cartao = await screen.findByRole('article', { name: 'Painel' })
  expect(within(cartao).getByText('01 / 10')).toBeInTheDocument()
  expect(screen.getByText(/combina com cores frias/i)).toBeInTheDocument()
})
test('ideia de cores quentes: começa por um jeito de cor quente', async () => {
  montar((e) => { e.adaptarFrases = async (_p, f) => ({ frases: [...f].map((x) => (x === 'Barbearia do Zé' ? 'Pizzaria da Bia' : x)), tema: 'comida', cores: 'quentes' }) })
  expect(within(await screen.findByRole('article', { name: 'Um de cada vez' })).getByText('01 / 10')).toBeInTheDocument()
})
