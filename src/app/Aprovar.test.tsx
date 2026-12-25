import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { TemaProvider } from '../tema/tema'
import { Aprovar, textoCota, textoHoras } from './Aprovar'
import { criarClaudeFixture, type PonteClaude } from './ponte-claude'
import { ARQUIVO_MODO, construcaoIndisponivel, criarConstrucaoFixture, criarModoObraFixture, lerModoDoTexto, paraRecomendado, serializarModo, type PonteConstrucao, type PonteModoObra } from './ponte-construcao'
import { criarNuvemFixture } from './ponte-nuvem'

const obra = { nome: 'Agenda da Barbearia do Zé', pasta: 'agenda-da-barbearia-do-ze' }
const montar = (construcao: PonteConstrucao = criarConstrucaoFixture(), claude: PonteClaude = criarClaudeFixture({ conectado: true, plano: 'pro' }), modos: PonteModoObra = criarModoObraFixture()) => {
  const user = userEvent.setup()
  const onVoltar = vi.fn()
  render(<TemaProvider><Aprovar obra={obra} construcao={construcao} claude={claude} modos={modos} onVoltar={onVoltar} /></TemaProvider>)
  return { user, onVoltar }
}

test('mostra as 8 etapas, o prazo no plano do cliente e o consumo da cota', async () => {
  montar()
  expect(await screen.findByRole('heading', { name: 'Pronto para a obra. Confira antes de começar.' })).toBeInTheDocument()
  expect(await screen.findByText('Base e login')).toBeInTheDocument()
  expect(screen.getByText('O QUE VAI SER CONSTRUÍDO · 8 ETAPAS')).toBeInTheDocument()
  expect(screen.getByText('PREVISÃO NO SEU PLANO (PRO)')).toBeInTheDocument()
  expect(screen.getByText('≈ 12 h de trabalho')).toBeInTheDocument()
  expect(screen.getByText(/No Max seria cerca de 6 h\./)).toBeInTheDocument()
  expect(screen.getByText(/usar a cota do seu plano até o fim umas 3 vezes/)).toBeInTheDocument()
})

test('no plano Max a previsão muda e compara com o Pro', async () => {
  montar(undefined, criarClaudeFixture({ conectado: true, plano: 'max' }))
  expect(await screen.findByText('PREVISÃO NO SEU PLANO (MAX)')).toBeInTheDocument()
  expect(screen.getByText('≈ 6 h de trabalho')).toBeInTheDocument()
  expect(screen.getByText(/No Pro seria cerca de 12 h\./)).toBeInTheDocument()
})

test('deixa claro que depois de começar ainda dá para ajustar (nota u08)', async () => {
  montar()
  expect(await screen.findByText(/Depois de começar ainda dá para ajustar/)).toBeInTheDocument()
  expect(screen.getByText(/Ajustes entram no pós-obra, sem perder nada/)).toBeInTheDocument()
})

// Luiz (29/11/2026): sem botão de voltar nas telas do caminho; volta-se pela faixa das etapas.
test('não tem botão de voltar (a faixa das etapas faz isso)', async () => {
  montar()
  await screen.findByRole('button', { name: 'Começar a obra' })
  expect(screen.queryByRole('button', { name: /Voltar/ })).toBeNull()
})

test('sem o planejador ligado, avisa com calma e não finge', async () => {
  montar(construcaoIndisponivel)
  expect(await screen.findByRole('alert')).toHaveTextContent(/ainda não está ligado/)
})

test('textos de prazo e cota', () => {
  expect(textoHoras(1)).toBe('≈ 1 h de trabalho')
  expect(textoHoras(5)).toBe('≈ 5 h de trabalho')
  expect(textoCota(0)).toMatch(/sem parar/)
  expect(textoCota(1)).toMatch(/até o fim uma vez./)
})

test('mostra o aviso das lojas: D-U-N-S e 12 testadores por 14 dias', async () => {
  montar()
  const aviso = await screen.findByRole('region', { name: 'Aviso das lojas de aplicativos' })
  expect(aviso).toHaveTextContent('D-U-N-S')
  expect(aviso).toHaveTextContent('12 pessoas testando o app por 14 dias seguidos')
  expect(aviso).toHaveTextContent('a papelada das lojas leva alguns dias')
})

test('escolha do modo: automático vem em destaque, explica em linguagem de leigo e as paradas reais', async () => {
  montar()
  const auto = await screen.findByRole('radio', { name: /Automático do começo ao fim, sem me chamar/ })
  const passo = screen.getByRole('radio', { name: /Me chamar para aprovar cada etapa/ })
  expect(auto).toHaveAttribute('aria-checked', 'true')
  expect(auto).toHaveTextContent('RECOMENDADO')
  expect(passo).toHaveAttribute('aria-checked', 'false')
  expect(auto).toHaveTextContent(/toca a obra inteira sozinho/)
  expect(passo).toHaveTextContent(/A próxima só começa quando você disser que pode/)
  expect(screen.getByText(/só vai te chamar nas paradas de verdade/)).toBeInTheDocument()
  expect(screen.getByText(/só você pode resolver/)).toBeInTheDocument()
  expect(screen.getByText(/a cota do seu plano do Claude acaba/)).toBeInTheDocument()
  expect(screen.getByText(/cobrança, senha que venceu/)).toBeInTheDocument()
})

test('a escolha é guardada na pasta da obra e o passo a passo some com a lista de paradas', async () => {
  const modos = criarModoObraFixture()
  const { user } = montar(undefined, undefined, modos)
  await user.click(await screen.findByRole('radio', { name: /Me chamar para aprovar cada etapa/ }))
  expect(modos.gravados[obra.pasta]).toBe('passo-a-passo')
  expect(screen.getByRole('radio', { name: /Me chamar para aprovar/ })).toHaveAttribute('aria-checked', 'true')
  expect(screen.queryByText(/só vai te chamar nas paradas de verdade/)).not.toBeInTheDocument()
  expect(screen.getByText(/Escolha guardada na pasta da obra/)).toBeInTheDocument()
})

test('ao voltar a esta tela, respeita a escolha que o cliente já tinha feito', async () => {
  montar(undefined, undefined, criarModoObraFixture({ [obra.pasta]: 'passo-a-passo' }))
  expect(await screen.findByRole('radio', { name: /Me chamar para aprovar/ })).toHaveAttribute('aria-checked', 'true')
})

test('se não conseguir guardar, volta à escolha anterior e avisa', async () => {
  const { user } = montar(undefined, undefined, { ler: async () => null, gravar: async () => { throw new Error('indisponivel') } })
  await user.click(await screen.findByRole('radio', { name: /Me chamar para aprovar/ }))
  expect(await screen.findByRole('alert')).toHaveTextContent(/ainda não está ligado/)
  expect(screen.getByRole('radio', { name: /Automático/ })).toHaveAttribute('aria-checked', 'true')
})

test('o formato da preferência é lido de volta e liga o recomendado.json', () => {
  expect(lerModoDoTexto(serializarModo('passo-a-passo'))).toBe('passo-a-passo')
  expect(lerModoDoTexto(serializarModo('automatico'))).toBe('automatico')
  expect(lerModoDoTexto('{"versao":1,"modo":"qualquer"}')).toBeNull()
  expect(lerModoDoTexto('lixo')).toBeNull()
  expect(paraRecomendado('automatico')).toEqual({ ativo: true })
  expect(paraRecomendado('passo-a-passo')).toEqual({ ativo: false })
  expect(ARQUIVO_MODO).toBe('.atlas/modo.json')
})

test('"Começar a obra" gera o plano e dispara a construção no modo escolhido (automático)', async () => {
  const construcao = criarConstrucaoFixture()
  const { user } = montar(construcao)
  await user.click(await screen.findByRole('button', { name: 'Começar a obra' }))
  expect(await screen.findByText(/A obra começou\./)).toBeInTheDocument()
  expect(construcao.iniciadas).toHaveLength(1)
  expect(construcao.iniciadas[0]).toMatchObject({ pasta: obra.pasta, modo: 'automatico', recomendado: { ativo: true } })
  expect(construcao.iniciadas[0].plan).toMatch(/^## Milestone 8 — Publicação$/m)
  expect(screen.getByText(/tocar tudo sozinho/)).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Começar a obra' })).toBeDisabled()
})

test('no passo a passo, o início respeita o modo e guarda a preferência para o painel', async () => {
  const modos = criarModoObraFixture()
  const construcao = criarConstrucaoFixture(modos)
  const { user } = montar(construcao, undefined, modos)
  await user.click(await screen.findByRole('radio', { name: /Me chamar para aprovar/ }))
  await user.click(screen.getByRole('button', { name: 'Começar a obra' }))
  expect(await screen.findByText(/parar no fim de cada etapa/)).toBeInTheDocument()
  expect(construcao.iniciadas[0]).toMatchObject({ modo: 'passo-a-passo', recomendado: { ativo: false } })
  expect(await modos.ler(obra.pasta)).toBe('passo-a-passo')
})

test('se a construção não puder começar, avisa com calma e deixa tentar de novo', async () => {
  const { user } = montar({ planejar: criarConstrucaoFixture().planejar, iniciar: async () => { throw new Error('indisponivel') } })
  await user.click(await screen.findByRole('button', { name: 'Começar a obra' }))
  expect(await screen.findByRole('alert')).toHaveTextContent(/ainda não está ligado/)
  expect(screen.getByRole('button', { name: 'Começar a obra' })).toBeEnabled()
})

describe('"Começar a obra" sempre responde perto do botão', () => {
  const falhando = (codigo: string): PonteConstrucao => ({ ...criarConstrucaoFixture(), iniciar: async () => { throw new Error(codigo) } })
  test.each([
    ['ja-iniciada', /já foi começada/],
    ['ja-rodando', /começando outra obra/], // M51: o texto antigo dizia "nesta obra" (confundia quando era outra)
    ['claude-nao-logado', /Claude não está conectado/],
    ['claude-nao-instalado', /Claude não está instalado/],
    ['plan-nao-gravado', /não consegui gravar o plano/i],
  ])('erro %s: recado claro logo acima do botão, sem ficar escondido no topo', async (codigo, texto) => {
    const { user } = montar(falhando(codigo))
    await user.click(await screen.findByRole('button', { name: 'Começar a obra' }))
    const rodape = screen.getByRole('group', { name: 'Começar a obra' })
    expect(await within(rodape).findByRole('alert')).toHaveTextContent(texto)
  })

  test('obra já começada: oferece ir para o painel da obra', async () => {
    const onComecou = vi.fn()
    const user = userEvent.setup()
    render(<TemaProvider><Aprovar obra={obra} construcao={falhando('ja-iniciada')} claude={criarClaudeFixture({ conectado: true, plano: 'pro' })} modos={criarModoObraFixture()} onVoltar={() => {}} onComecou={onComecou} /></TemaProvider>)
    await user.click(await screen.findByRole('button', { name: 'Começar a obra' }))
    await user.click(await screen.findByRole('button', { name: 'Ver a obra' }))
    expect(onComecou).toHaveBeenCalled()
  })

  test('enquanto começa, o botão diz o que está fazendo; deu certo, vai direto para o painel da obra', async () => {
    let soltar: () => void = () => {}
    const base = criarConstrucaoFixture()
    const construcao: PonteConstrucao = { ...base, iniciar: (...a) => new Promise((ok) => { soltar = () => void base.iniciar(...a).then(ok) }) }
    const onComecou = vi.fn()
    const user = userEvent.setup()
    render(<TemaProvider><Aprovar obra={obra} construcao={construcao} claude={criarClaudeFixture({ conectado: true, plano: 'pro' })} modos={criarModoObraFixture()} onVoltar={() => {}} onComecou={onComecou} /></TemaProvider>)
    await user.click(await screen.findByRole('button', { name: 'Começar a obra' }))
    expect(screen.getByRole('button', { name: /Começando a obra/ })).toBeDisabled()
    soltar()
    await vi.waitFor(() => expect(onComecou).toHaveBeenCalled())
  })
})

test('antes de começar: o notebook é o canteiro (tomada, tampa e "desligou, continua"); ajustar a tampa e depois começar', async () => {
  const user = userEvent.setup()
  const construcao = criarConstrucaoFixture()
  const iniciar = vi.spyOn(construcao, 'iniciar')
  const tampa = { ajustada: vi.fn(async () => false), ajustar: vi.fn(async () => ({ ok: true as const })) }
  render(<TemaProvider><Aprovar obra={obra} construcao={construcao} claude={criarClaudeFixture({ conectado: true, plano: 'pro' })} modos={criarModoObraFixture()} onVoltar={() => {}} tampa={tampa} /></TemaProvider>)
  await screen.findByText('Base e login')
  await user.click(screen.getByRole('button', { name: 'Começar a obra' }))
  const d = await screen.findByRole('dialog', { name: /O seu notebook é o canteiro/ })
  expect(within(d).getByText(/Deixe na tomada/)).toBeInTheDocument()
  expect(within(d).getByText(/Desligou\? Sem problema/)).toBeInTheDocument()
  expect(iniciar).not.toHaveBeenCalled()
  await user.click(within(d).getByRole('button', { name: 'Ajustar para mim' }))
  expect(tampa.ajustar).toHaveBeenCalled()
  expect(await within(d).findByText('Ajustado ✓')).toBeInTheDocument()
  await user.click(within(d).getByRole('button', { name: 'Começar a obra →' }))
  expect(iniciar).toHaveBeenCalled()
})

// Luiz (25/12/2026 07h47): "Não consegui ajustar o Windows daqui" deixava a pessoa sem saída. Agora o Atlas abre a tela certa do Windows.
test('não deu para ajustar a tampa: botão abre a configuração da tampa do Windows, com o passo em palavras simples', async () => {
  const user = userEvent.setup()
  const tampa = { ajustada: vi.fn(async () => false), ajustar: vi.fn(async () => ({ ok: false as const, motivo: 'nao-deu' })), abrirConfiguracao: vi.fn(async () => undefined) }
  render(<TemaProvider><Aprovar obra={obra} construcao={criarConstrucaoFixture()} claude={criarClaudeFixture({ conectado: true, plano: 'pro' })} modos={criarModoObraFixture()} onVoltar={() => {}} tampa={tampa} /></TemaProvider>)
  await screen.findByText('Base e login')
  await user.click(screen.getByRole('button', { name: 'Começar a obra' }))
  const d = await screen.findByRole('dialog', { name: /O seu notebook é o canteiro/ })
  await user.click(within(d).getByRole('button', { name: 'Ajustar para mim' }))
  expect(await within(d).findByText(/Na tomada/)).toBeInTheDocument()
  await user.click(within(d).getByRole('button', { name: 'Abrir a configuração da tampa' }))
  expect(tampa.abrirConfiguracao).toHaveBeenCalled()
})

test('tampa já ajustada: começa direto, sem aviso', async () => {
  const user = userEvent.setup()
  const construcao = criarConstrucaoFixture()
  const iniciar = vi.spyOn(construcao, 'iniciar')
  render(<TemaProvider><Aprovar obra={obra} construcao={construcao} claude={criarClaudeFixture({ conectado: true, plano: 'pro' })} modos={criarModoObraFixture()} onVoltar={() => {}} tampa={{ ajustada: async () => true, ajustar: async () => ({ ok: true }) }} /></TemaProvider>)
  await screen.findByText('Base e login')
  await user.click(screen.getByRole('button', { name: 'Começar a obra' }))
  expect(iniciar).toHaveBeenCalled()
  expect(screen.queryByRole('dialog')).toBeNull()
})

// TI1TestarIdeia (Luiz, 28/11/2026): "indicação do Atlas para o uso logo após o protótipo".
test('sugere testar a ideia com 500 agentes de IA antes de construir, sem obrigar', async () => {
  const onTestarIdeia = vi.fn()
  const user = userEvent.setup()
  render(<TemaProvider><Aprovar obra={obra} construcao={criarConstrucaoFixture()} claude={criarClaudeFixture({ conectado: true, plano: 'pro' })} modos={criarModoObraFixture()} onVoltar={vi.fn()} onTestarIdeia={onTestarIdeia} /></TemaProvider>)
  const card = await screen.findByRole('region', { name: 'Testar a ideia antes de construir' })
  expect(within(card).getByText('Quer ver como 500 clientes reagem ao Agenda da Barbearia do Zé?')).toBeInTheDocument()
  expect(within(card).getByText(/agentes de IA, não pessoas reais/)).toBeInTheDocument()
  await user.click(within(card).getByRole('button', { name: 'Testar a ideia →' }))
  expect(onTestarIdeia).toHaveBeenCalled()
})

test('sem o teste da ideia disponível, o cartão não aparece', async () => {
  montar()
  await screen.findByText('Base e login')
  expect(screen.queryByRole('region', { name: 'Testar a ideia antes de construir' })).toBeNull()
})

// Quadros CapAprovar e CapPagamento (aprovados pelo Luiz em 29/11/2026).
test('o que o sistema vai ter: desligar o pagamento tira a etapa dele e começa a obra com a escolha do dono', async () => {
  const construcao = criarConstrucaoFixture()
  const { user } = montar(construcao)
  const cartao = await screen.findByRole('region', { name: 'O que o seu sistema vai ter' })
  await user.click(within(within(cartao).getByRole('group', { name: 'Pagamento online' })).getByRole('switch'))
  expect(screen.getByText('O QUE VAI SER CONSTRUÍDO · 7 ETAPAS')).toBeInTheDocument()
  expect(screen.queryByText('Pix ou cartão, direto na sua conta')).not.toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: /Começar a obra/ }))
  await vi.waitFor(() => expect(construcao.iniciadas).toHaveLength(1))
  expect(construcao.iniciadas[0].capacidades).toEqual(['login-usuarios', 'notificacoes', 'lgpd-basico'])
  expect(construcao.iniciadas[0].plan).not.toMatch(/Pagamento online/)
  expect(construcao.iniciadas[0].plan).toMatch(/^## Milestone 7 — Publicação$/m)
})

// Projeto da obra (Luiz, 05/12/2026, telas aprovadas às 18h43): cada etapa mostra o que entrega; a espera ganha um passo.
test('cada etapa mostra o que ela entrega, em lista; etapa sem entregas (plano antigo) continua só com a frase', async () => {
  montar()
  const m1 = (await screen.findByText('Base e login')).closest('.at-apr__etapa') as HTMLElement
  const entregas = within(m1).getByRole('list', { name: 'O que a etapa Base e login entrega' })
  expect(within(entregas).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['O dono entra com e-mail e senha', 'O barbeiro entra e vê só a agenda dele', 'Esqueci a senha funciona'])
  const m8 = screen.getByText('Publicação').closest('.at-apr__etapa') as HTMLElement
  expect(within(m8).queryByRole('list')).not.toBeInTheDocument()
})

test('a espera do plano mostra o passo novo "Escrevendo o que cada etapa entrega"', async () => {
  const c = criarConstrucaoFixture()
  montar({ ...c, planejar: () => new Promise(() => {}) })
  const espera = await screen.findByRole('status', { name: 'O Atlas está montando o plano da obra' })
  expect(within(espera).getByText('Escrevendo o que cada etapa entrega')).toBeInTheDocument()
  expect(within(espera).getByRole('progressbar', { name: 'Andamento' })).toBeInTheDocument()
})

// "Quero mudar algo" (protótipo aprovado pelo Luiz em 05/12/2026, 18h43): o cliente fala, o plano é refeito, o Atlas diz o que mudou.
const NOVO_PLANO = (extra: Partial<Awaited<ReturnType<NonNullable<PonteConstrucao['replanejar']>>>> = {}) => ({
  etapas: [{ n: 'M1', nome: 'Base e login', desc: 'Entrada para você, os barbeiros e os clientes', tarefas: ['O dono entra com e-mail e senha', 'O barbeiro entra e vê só a agenda dele', 'Esqueci a senha funciona'] }, { n: 'M2', nome: 'Agenda e fiado', desc: 'Agenda e controle de fiado', tarefas: ['Anotar o fiado', 'Marcar quando pagar', 'Ver quem deve'] }],
  previsao: { pro: { horas: 2, pausas: 1 }, max: { horas: 1, pausas: 0 } },
  mudou: [{ tipo: 'entrou' as const, texto: 'Controle de fiado entrou na etapa 2' }, { tipo: 'saiu' as const, texto: 'O pagamento online saiu da obra' }, { tipo: 'mudou' as const, texto: 'O desconto ficou sem senha' }],
  telaNova: '',
  ...extra,
})

test('"Quero mudar algo": abre a caixa de falar; "Deixar como está" fecha sem chamar nada', async () => {
  const replanejar = vi.fn()
  const { user } = montar({ ...criarConstrucaoFixture(), replanejar })
  await user.click(await screen.findByRole('button', { name: 'Quero mudar algo' }))
  const caixa = screen.getByRole('group', { name: 'Pedir uma mudança no plano' })
  expect(within(caixa).getByRole('button', { name: 'Mudar o plano' })).toBeDisabled()
  expect(within(caixa).getByText(/Pode tirar, acrescentar ou mudar/)).toBeInTheDocument()
  await user.click(within(caixa).getByRole('button', { name: 'Deixar como está' }))
  expect(screen.queryByRole('group', { name: 'Pedir uma mudança no plano' })).not.toBeInTheDocument()
  expect(replanejar).not.toHaveBeenCalled()
  expect(screen.getByRole('button', { name: 'Começar a obra' })).toBeEnabled()
})

test('mudar o plano: espera com barra, plano novo na tela, linhas do que mudou e a etapa marcada como MUDOU', async () => {
  let soltar: (v: ReturnType<typeof NOVO_PLANO>) => void = () => {}
  const replanejar = vi.fn(() => new Promise<ReturnType<typeof NOVO_PLANO>>((r) => { soltar = r }))
  const { user } = montar({ ...criarConstrucaoFixture(), replanejar })
  await user.click(await screen.findByRole('button', { name: 'Quero mudar algo' }))
  await user.type(screen.getByLabelText('O que você quer mudar?'), 'Tira o pagamento e acrescenta fiado')
  await user.click(screen.getByRole('button', { name: 'Mudar o plano' }))
  const espera = await screen.findByRole('status', { name: 'O Atlas está mudando o plano' })
  expect(within(espera).getByRole('progressbar', { name: 'Andamento' })).toBeInTheDocument()
  expect(within(espera).getByText('Entendendo o que você pediu')).toBeInTheDocument()
  const plano = () => screen.getByRole('region', { name: 'O que vai ser construído' })
  expect(within(plano()).getByText('Pagamento online')).toBeInTheDocument() // o plano de antes continua na tela
  expect(screen.getByRole('button', { name: 'Começar a obra' })).toBeDisabled()
  expect(replanejar).toHaveBeenCalledWith(obra.pasta, obra.nome, expect.arrayContaining([expect.objectContaining({ nome: 'Base e login' })]), 'Tira o pagamento e acrescenta fiado')
  soltar(NOVO_PLANO())
  const mudou = await screen.findByRole('list', { name: 'O que mudou no plano' })
  expect(within(mudou).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['+ Controle de fiado entrou na etapa 2', '− O pagamento online saiu da obra', 'O desconto ficou sem senha'])
  expect(within(plano()).queryByText('Pagamento online')).not.toBeInTheDocument()
  expect(screen.getByText('O QUE VAI SER CONSTRUÍDO · 2 ETAPAS')).toBeInTheDocument()
  const m2 = screen.getByText('Agenda e fiado').closest('.at-apr__etapa') as HTMLElement
  expect(within(m2).getByText('MUDOU')).toBeInTheDocument()
  expect(within(screen.getByText('Base e login').closest('.at-apr__etapa') as HTMLElement).queryByText('MUDOU')).not.toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Começar a obra' })).toBeEnabled()
  expect(screen.getByRole('button', { name: 'Quero mudar algo' })).toBeInTheDocument() // dá para pedir de novo
})

test('começar depois de mudar usa o plano NOVO', async () => {
  const c = criarConstrucaoFixture()
  const iniciar = vi.spyOn(c, 'iniciar')
  const { user } = montar({ ...c, iniciar: c.iniciar, replanejar: async () => NOVO_PLANO() })
  await user.click(await screen.findByRole('button', { name: 'Quero mudar algo' }))
  await user.type(screen.getByLabelText('O que você quer mudar?'), 'acrescenta fiado')
  await user.click(screen.getByRole('button', { name: 'Mudar o plano' }))
  await screen.findByRole('list', { name: 'O que mudou no plano' })
  try { localStorage.setItem('atlas:tampa:eu-cuido', '1') } catch { /* sem armazenamento */ }
  await user.click(screen.getByRole('button', { name: 'Começar a obra' }))
  await vi.waitFor(() => expect(iniciar).toHaveBeenCalled())
  expect(iniciar.mock.calls[0][3].map((e) => e.nome)).toEqual(['Base e login', 'Agenda e fiado'])
})

test('pedido que precisa de tela nova: a linha avisa e o atalho leva ao protótipo com o pedido', async () => {
  const onDesenhar = vi.fn()
  const user = userEvent.setup()
  render(<TemaProvider><Aprovar obra={obra} construcao={{ ...criarConstrucaoFixture(), replanejar: async () => NOVO_PLANO({ telaNova: 'O fiado precisa de uma tela nova.' }) }} claude={criarClaudeFixture({ conectado: true, plano: 'pro' })} modos={criarModoObraFixture()} onDesenhar={onDesenhar} /></TemaProvider>)
  await user.click(await screen.findByRole('button', { name: 'Quero mudar algo' }))
  await user.type(screen.getByLabelText('O que você quer mudar?'), 'acrescenta fiado')
  await user.click(screen.getByRole('button', { name: 'Mudar o plano' }))
  expect(await screen.findByText('O fiado precisa de uma tela nova.')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Desenhar no protótipo' }))
  expect(onDesenhar).toHaveBeenCalledWith('acrescenta fiado')
})

test('falhou ao mudar: diz isso, mantém o plano de antes e não perde o que o cliente falou', async () => {
  const { user } = montar({ ...criarConstrucaoFixture(), replanejar: async () => { throw new Error('plano-invalido') } })
  await user.click(await screen.findByRole('button', { name: 'Quero mudar algo' }))
  await user.type(screen.getByLabelText('O que você quer mudar?'), 'blá blá')
  await user.click(screen.getByRole('button', { name: 'Mudar o plano' }))
  expect(await screen.findByRole('alert')).toHaveTextContent(/Não consegui mudar o plano agora\. O plano de antes continua valendo/)
  expect(within(screen.getByRole('region', { name: 'O que vai ser construído' })).getByText('Pagamento online')).toBeInTheDocument()
  expect(screen.getByLabelText('O que você quer mudar?')).toHaveValue('blá blá')
})

test('o Atlas não entendeu o pedido (nada mudou): avisa em vez de fingir que mudou', async () => {
  const { user } = montar({ ...criarConstrucaoFixture(), replanejar: async () => NOVO_PLANO({ mudou: [] }) })
  await user.click(await screen.findByRole('button', { name: 'Quero mudar algo' }))
  await user.type(screen.getByLabelText('O que você quer mudar?'), 'hum')
  await user.click(screen.getByRole('button', { name: 'Mudar o plano' }))
  expect(await screen.findByText(/Não mudei nada no plano/)).toBeInTheDocument()
  expect(screen.queryByRole('list', { name: 'O que mudou no plano' })).not.toBeInTheDocument()
})

test('Atlas antigo (sem a função de mudar o plano): o botão não aparece', async () => {
  const c = criarConstrucaoFixture()
  montar({ ...c, replanejar: undefined })
  await screen.findByText('Base e login')
  expect(screen.queryByRole('button', { name: 'Quero mudar algo' })).not.toBeInTheDocument()
})

// Luiz, 08/12/2026 (14h11): "e a função de rodar com o notebook desligado? essa tela tem que considerar essa opção".
test('antes de começar: sem a nuvem, oferece trabalhar com o notebook desligado', async () => {
  const user = userEvent.setup()
  const onLigarNuvem = vi.fn()
  const tampa = { ajustada: vi.fn(async () => false), ajustar: vi.fn(async () => ({ ok: true as const })) }
  render(<TemaProvider><Aprovar obra={obra} construcao={criarConstrucaoFixture()} claude={criarClaudeFixture({ conectado: true, plano: 'pro' })} modos={criarModoObraFixture()} onVoltar={() => {}} tampa={tampa} nuvem={criarNuvemFixture()} onLigarNuvem={onLigarNuvem} /></TemaProvider>)
  await screen.findByText('Base e login')
  await user.click(screen.getByRole('button', { name: 'Começar a obra' }))
  const d = await screen.findByRole('dialog', { name: /O seu notebook é o canteiro/ })
  expect(await within(d).findByText(/Quer que a obra ande com o notebook desligado\?/)).toBeInTheDocument()
  await user.click(within(d).getByRole('button', { name: 'Trabalhar com o notebook desligado' }))
  expect(onLigarNuvem).toHaveBeenCalled()
})

test('antes de começar: com a nuvem ligada, diz que a obra segue na nuvem quando o notebook desliga', async () => {
  const user = userEvent.setup()
  const tampa = { ajustada: vi.fn(async () => false), ajustar: vi.fn(async () => ({ ok: true as const })) }
  render(<TemaProvider><Aprovar obra={obra} construcao={criarConstrucaoFixture()} claude={criarClaudeFixture({ conectado: true, plano: 'pro' })} modos={criarModoObraFixture()} onVoltar={() => {}} tampa={tampa} nuvem={criarNuvemFixture({ escolha: 'nuvem', ligada: true, claudeAutorizado: true })} onLigarNuvem={() => {}} /></TemaProvider>)
  await screen.findByText('Base e login')
  await user.click(screen.getByRole('button', { name: 'Começar a obra' }))
  const d = await screen.findByRole('dialog', { name: /a obra segue na nuvem/ })
  expect(within(d).getByText(/Desligou\? A obra segue na nuvem/)).toBeInTheDocument()
  expect(within(d).queryByRole('button', { name: 'Trabalhar com o notebook desligado' })).toBeNull()
})

// Luiz (17/12/2026 15h14): "Quero mudar algo" e "Começar a obra" ficavam no fim da página, depois das lojas; vão para o alto,
// ao lado do título, e o que eles abrem aparece logo abaixo (não lá embaixo).
test('os dois botões ficam no alto, ao lado do título, antes do plano; a caixa de mudar abre logo abaixo deles', async () => {
  const { user } = montar({ ...criarConstrucaoFixture(), replanejar: vi.fn() })
  await screen.findByText('Base e login')
  const topo = screen.getByRole('group', { name: 'Começar a obra' })
  const plano = screen.getByRole('region', { name: 'O que vai ser construído' })
  expect(topo.compareDocumentPosition(plano) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  expect(within(topo).getByRole('button', { name: 'Começar a obra' })).toBeInTheDocument()
  await user.click(within(topo).getByRole('button', { name: 'Quero mudar algo' }))
  const caixa = screen.getByRole('group', { name: 'Pedir uma mudança no plano' })
  expect(caixa.compareDocumentPosition(plano) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
})

// Luiz (17/12/2026 15h15): "vamos deixar esse cabeçalho congelado": o título e os dois botões ficam presos no alto ao rolar.
test('o cabeçalho (título e botões) fica preso no alto ao rolar a página', async () => {
  montar()
  await screen.findByText('Base e login')
  expect(screen.getByRole('banner')).toHaveClass('at-apr__cab--fixo')
})
