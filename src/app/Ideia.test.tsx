// Caminho novo (Luiz, 23/11/2026): a obra começa pela ideia contada livremente, com um roteiro de 7 tópicos ao lado.
// Ideia falada (Luiz, 03/12/2026, protótipo "O que o Atlas entendeu" aprovado): a pessoa fala com um microfone grande, sem o texto
// aparecendo; ao terminar, uma espera só, por etapas, e depois os cartões do que o Atlas entendeu (corrigir, faltou, para quem é).
import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { TemaProvider } from '../tema/tema'
import { Ideia } from './Ideia'
import type { Conferencia, PonteIdeia } from './ponte-ideia'
import { usarMotorDeVoz, type Transcritor } from '../ui/voz-motor'

const montar = (ideia: PonteIdeia, onConcluir = vi.fn()) => {
  render(<TemaProvider><Ideia ideia={ideia} onVoltar={() => {}} onConcluir={onConcluir} esperaMs={10} /></TemaProvider>)
  return { onConcluir }
}
const roteiro = () => screen.getByRole('list', { name: 'Roteiro da conversa' })
const topico = (nome: RegExp) => within(roteiro()).getByText(nome).closest('li')!
const escrever = async (texto: string) => {
  await userEvent.type(screen.getByRole('textbox', { name: 'O que você contou' }), texto)
}
const terminei = () => userEvent.click(screen.getByRole('button', { name: 'Pronto, terminei →' }))
const LONGO = 'hoje o ponto é no papel e os pedreiros vão usar pelo celular, abre e bate o ponto com a localização da obra e eu vejo as horas do mês de cada um'
const so = (fim: Conferencia) => vi.fn(async (_r: string, f?: boolean) => (f ? fim : { cobertos: [], faltam: [] }))
const seguir = () => screen.getByRole('button', { name: 'Está certo, criar o visual →' })
afterEach(() => { localStorage.clear(); usarMotorDeVoz(null, undefined, { forcar: false }) })

// Luiz (17/12/2026, teste da ZOE CLINIC: a pessoa travou para falar): falar e escrever lado a lado, com o mesmo peso.
test('a primeira tela tem os dois jeitos lado a lado (falar e escrever), com o roteiro; sem "Prefiro escrever" escondido', async () => {
  montar({ conferir: vi.fn(async () => ({ cobertos: [], faltam: [] })) })
  const falar = screen.getByRole('region', { name: 'Conte falando' })
  const escreverQuadro = screen.getByRole('region', { name: 'Conte escrevendo' })
  expect(within(falar).getByRole('button', { name: 'Começar a falar' })).toBeInTheDocument()
  expect(within(falar).getByText('Toque no microfone e comece a falar')).toBeInTheDocument()
  expect(within(escreverQuadro).getByRole('textbox', { name: 'O que você contou' })).toHaveValue('')
  expect(screen.queryByRole('button', { name: 'Prefiro escrever' })).toBeNull()
  expect(within(roteiro()).getAllByRole('listitem')).toHaveLength(7)
  expect(screen.getByText('Aplicativo, sistema ou site: o Atlas faz os três.')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /Voltar|Minhas obras/ })).toBeNull()
})

test('a pessoa conta: depois de uma pausa o Atlas confere e as bolinhas dos tópicos respondidos ficam verdes', async () => {
  const conferir = vi.fn(async () => ({ cobertos: [{ id: 'problema' as const, resumo: 'Ponto no papel.' }, { id: 'quem' as const, resumo: 'Pedreiros.' }], faltam: [] }))
  montar({ conferir })
  await escrever('hoje o ponto é no papel e os pedreiros vão usar')
  await act(async () => { await new Promise((ok) => setTimeout(ok, 30)) })
  expect(conferir).toHaveBeenCalledWith('hoje o ponto é no papel e os pedreiros vão usar', false)
  expect(topico(/Qual problema você resolve\?/)).toHaveAttribute('data-estado', 'feito')
  expect(topico(/O que a pessoa faz primeiro\?/)).toHaveAttribute('data-estado', 'depois')
})

test('falando: o texto não aparece; ao tocar de novo, uma espera por etapas e depois o que o Atlas entendeu', async () => {
  let soltar: (t: string) => void = () => {}
  const t: Transcritor = { preparar: async () => {}, transcrever: () => new Promise<string>((ok) => { soltar = ok }) }
  const audio = Float32Array.from({ length: 16000 }, (_, i) => Math.sin(i / 3) * 0.5)
  usarMotorDeVoz(t, async () => ({ parar: async () => audio, cancelar: () => {} }), { forcar: true, rapido: null })
  let fimConferir: (c: Conferencia) => void = () => {}
  const conferir = vi.fn((_r: string, fim?: boolean) => (fim ? new Promise<Conferencia>((ok) => { fimConferir = ok }) : Promise.resolve({ cobertos: [], faltam: [] })))
  montar({ conferir })
  await userEvent.click(screen.getByRole('button', { name: 'Começar a falar' }))
  expect(await screen.findByText('Estou ouvindo. Toque de novo quando terminar.')).toBeInTheDocument()
  expect(screen.queryByRole('textbox', { name: 'O que você contou' })).toBeNull()
  await userEvent.click(screen.getByRole('button', { name: 'Terminei de falar' }))
  const etapas = await screen.findByRole('list', { name: 'O que o Atlas está fazendo' })
  expect(screen.getByRole('heading', { name: 'Pronto, agora é comigo' })).toBeInTheDocument()
  expect(within(etapas).getByText('Terminando de ouvir').closest('li')).toHaveAttribute('data-estado', 'agora')
  await act(async () => { soltar(LONGO) })
  await vi.waitFor(() => expect(within(etapas).getByText('Entendendo a sua ideia').closest('li')).toHaveAttribute('data-estado', 'agora'))
  expect(conferir).toHaveBeenLastCalledWith(LONGO, true)
  await act(async () => { fimConferir({ cobertos: [{ id: 'problema', resumo: 'O ponto da equipe é no papel.', trecho: 'hoje o ponto é no papel' }], faltam: [], titulo: 'Ponto', frase: 'Um ponto pelo celular para a sua equipe de obra.' }) })
  expect(await screen.findByRole('heading', { name: 'Entendi assim. Está certo?' })).toBeInTheDocument()
  expect(screen.getByText('Um ponto pelo celular para a sua equipe de obra.')).toBeInTheDocument()
  const parte = screen.getByRole('region', { name: 'O problema' })
  expect(parte).toHaveTextContent('O ponto da equipe é no papel.')
  expect(parte).toHaveTextContent('Ouvi: “hoje o ponto é no papel”')
})

test('falou pouco: volta para falar mais, sem perguntar ao Claude', async () => {
  const t: Transcritor = { preparar: async () => {}, transcrever: async () => 'quero um ponto' }
  const audio = Float32Array.from({ length: 16000 }, (_, i) => Math.sin(i / 3) * 0.5)
  usarMotorDeVoz(t, async () => ({ parar: async () => audio, cancelar: () => {} }), { forcar: true, rapido: null })
  const conferir = vi.fn(async () => ({ cobertos: [], faltam: [] }))
  montar({ conferir })
  await userEvent.click(screen.getByRole('button', { name: 'Começar a falar' }))
  await userEvent.click(await screen.findByRole('button', { name: 'Terminei de falar' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('Conte um pouco mais')
  expect(conferir).not.toHaveBeenCalledWith(expect.anything(), true)
  expect(screen.getByRole('button', { name: 'Começar a falar' })).toBeInTheDocument()
})

// Luiz (18/12/2026 09h34): parou de digitar, o botão fica disponível. Com pouca coisa, ele explica o que falta (não fica apagado sem dizer).
test('escrevendo: o botão fica disponível; com pouca coisa ele diz quanto falta e não avança; contando mais, avança', async () => {
  const conferir = vi.fn(async () => ({ cobertos: [], faltam: [] }))
  montar({ conferir })
  expect(screen.getByRole('button', { name: 'Pronto, terminei →' })).toBeDisabled()
  await escrever('quero um ponto')
  expect(screen.getByRole('button', { name: 'Pronto, terminei →' })).toBeEnabled()
  await terminei()
  expect(screen.getByRole('alert')).toHaveTextContent('Conte um pouco mais: até agora são 3 palavras')
  expect(screen.getByRole('textbox', { name: 'O que você contou' })).toBeInTheDocument()
  await userEvent.type(screen.getByRole('textbox', { name: 'O que você contou' }), ' para a minha equipe nas obras com localização e relatório do mês para pagar')
  expect(screen.queryByRole('alert')).toBeNull()
  await terminei()
  expect(screen.queryByRole('textbox', { name: 'O que você contou' })).toBeNull()
})

// Luiz (18/12/2026 09h34): uma palavra sem sentido marcou "Qual problema você resolve?" como contado. Com pouco texto, nada fica verde.
test('com menos de 5 palavras, o roteiro não marca nada como contado', async () => {
  const conferir = vi.fn(async () => ({ cobertos: [{ id: 'problema' as const, resumo: 'Relato sem conteúdo legível' }], faltam: [] }))
  montar({ conferir })
  await escrever('fhgesadsadasdasdas')
  await new Promise((r) => setTimeout(r, 60))
  expect(topico(/Qual problema você resolve\?/)).toHaveAttribute('data-estado', 'depois')
})

test('nada faltou: mostra o que entendeu e segue com o título e o relato', async () => {
  const { onConcluir } = montar({ conferir: so({ cobertos: [{ id: 'problema', resumo: 'Ponto no papel.' }], faltam: [], titulo: 'Ponto' }) })
  await escrever(LONGO)
  await terminei()
  await screen.findByRole('heading', { name: 'Entendi assim. Está certo?' })
  await userEvent.click(seguir())
  expect(onConcluir).toHaveBeenCalledWith({ relato: LONGO, titulo: 'Ponto' })
})

test('corrigir uma parte: o texto novo fica no cartão (CORRIGIDO) e vai junto do relato, como correção do cliente', async () => {
  const { onConcluir } = montar({ conferir: so({ cobertos: [{ id: 'quem', resumo: 'Os pedreiros, pelo celular.' }], faltam: [], titulo: 'Ponto' }) })
  await escrever(LONGO)
  await terminei()
  const parte = await screen.findByRole('region', { name: 'Quem usa' })
  await userEvent.click(within(parte).getByRole('button', { name: 'Corrigir' }))
  await userEvent.type(within(parte).getByRole('textbox', { name: 'Como é, nas suas palavras' }), 'Os pedreiros e os mestres de obra.')
  await userEvent.click(within(parte).getByRole('button', { name: 'Pronto' }))
  expect(parte).toHaveTextContent('CORRIGIDO')
  expect(parte).toHaveTextContent('Os pedreiros e os mestres de obra.')
  await userEvent.click(seguir())
  expect(onConcluir.mock.calls[0][0].relato).toBe(`${LONGO}\n\nCorreção do cliente (Quem usa): Os pedreiros e os mestres de obra.`)
})

// Luiz (14/12/2026, protótipo docs/prototipos/perguntas-ideia): depois da fala, o Atlas pergunta só o que muda a construção,
// uma pergunta por tela, com respostas prontas; as respostas viram "Decisões do dono" no relato.
const P_VER = { assunto: 'ver', pergunta: 'Os barbeiros veem a agenda de todo mundo?', porque: 'Define quem pode ver o quê.', opcoes: [{ titulo: 'Cada barbeiro vê a sua', detalhe: 'Você vê tudo' }, { titulo: 'Todo mundo vê tudo' }], recomendada: 0, varias: false }
const P_AVISOS = { assunto: 'avisos', pergunta: 'Como o cliente fica sabendo do horário?', porque: 'Cada aviso é uma ligação a mais.', opcoes: [{ titulo: 'WhatsApp' }, { titulo: 'E-mail' }, { titulo: 'Aviso no celular' }], recomendada: 0, varias: true }
const P_ABERTA = { assunto: 'regras', pergunta: 'Qual é a regra de cancelamento?', porque: 'O sistema precisa obedecer.' }
const comPerguntas = async (faltam: Conferencia['faltam'], cobertos: Conferencia['cobertos'] = []) => {
  const r = montar({ conferir: so({ cobertos, faltam, titulo: 'Agenda' }) })
  await escrever(LONGO)
  await terminei()
  return r
}
const proxima = () => screen.getByRole('button', { name: /^(Próxima|Ver as minhas decisões)/ })
const DECISOES = '## Decisões do dono (o cliente já respondeu; não pergunte de novo)'

test('faltou decidir: primeiro diz quantas perguntas são e o que já entendeu; dá para pular tudo', async () => {
  const { onConcluir } = await comPerguntas([P_VER, P_AVISOS], [{ id: 'problema', resumo: 'Agenda no WhatsApp vira bagunça.' }])
  expect(await screen.findByRole('heading', { name: 'Só faltaram 2 perguntas.' })).toBeInTheDocument()
  expect(screen.getByText('O que cada um vê')).toBeInTheDocument()
  expect(screen.getByText('Avisos')).toBeInTheDocument()
  expect(within(screen.getByRole('list', { name: 'O que o Atlas já entendeu' })).getByText('O problema')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Pular: o Atlas decide tudo' }))
  await userEvent.click(seguir())
  expect(onConcluir.mock.calls[0][0].relato).toBe(`${LONGO}\n\n${DECISOES}\n- Os barbeiros veem a agenda de todo mundo? O cliente deixou o Atlas decidir. Recomendado: Cada barbeiro vê a sua.\n- Como o cliente fica sabendo do horário? O cliente deixou o Atlas decidir. Recomendado: WhatsApp.`)
})

test('uma pergunta com a pergunta só: o título fala em 1 pergunta', async () => {
  await comPerguntas([P_VER])
  expect(await screen.findByRole('heading', { name: 'Só faltou 1 pergunta.' })).toBeInTheDocument()
})

test('uma pergunta por tela: o porquê, as respostas prontas com a recomendada, e só segue depois de responder', async () => {
  const { onConcluir } = await comPerguntas([P_VER, P_AVISOS])
  await userEvent.click(await screen.findByRole('button', { name: 'Começar as perguntas' }))
  expect(screen.getByText('1 DE 2')).toBeInTheDocument()
  expect(screen.getByRole('heading', { name: P_VER.pergunta })).toBeInTheDocument()
  expect(screen.getByText('Define quem pode ver o quê.')).toBeInTheDocument()
  const rec = screen.getByRole('button', { name: /Cada barbeiro vê a sua/ })
  expect(within(rec).getByText('RECOMENDADO')).toBeInTheDocument()
  expect(rec).toHaveAttribute('aria-pressed', 'false')
  expect(proxima()).toBeDisabled()
  await userEvent.click(screen.getByRole('button', { name: /Todo mundo vê tudo/ }))
  await userEvent.click(proxima())
  // a segunda aceita várias
  expect(screen.getByText('2 DE 2')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: /WhatsApp/ }))
  await userEvent.click(screen.getByRole('button', { name: /E-mail/ }))
  expect(screen.getByRole('button', { name: /WhatsApp/ })).toHaveAttribute('aria-pressed', 'true')
  await userEvent.click(proxima())
  // as decisões aparecem para conferir, com quem decidiu
  const dec = await screen.findByRole('list', { name: 'Suas decisões' })
  expect(within(dec).getByText('Todo mundo vê tudo')).toBeInTheDocument()
  expect(within(dec).getByText('WhatsApp e E-mail')).toBeInTheDocument()
  expect(within(dec).getAllByText('Você decidiu')).toHaveLength(2)
  await userEvent.click(seguir())
  expect(onConcluir.mock.calls[0][0].relato).toBe(`${LONGO}\n\n${DECISOES}\n- Os barbeiros veem a agenda de todo mundo? Todo mundo vê tudo\n- Como o cliente fica sabendo do horário? WhatsApp e E-mail`)
})

test('"Deixa o Atlas decidir" fica com a recomendada; "O Atlas decide o resto" pula o que falta; "Mudar" volta à pergunta', async () => {
  const { onConcluir } = await comPerguntas([P_VER, P_AVISOS, P_ABERTA])
  await userEvent.click(await screen.findByRole('button', { name: 'Começar as perguntas' }))
  await userEvent.click(screen.getByRole('button', { name: 'Deixa o Atlas decidir' }))
  expect(screen.getByText(/Fica com a recomendada/)).toBeInTheDocument()
  await userEvent.click(proxima())
  await userEvent.click(screen.getByRole('button', { name: 'O Atlas decide o resto' }))
  const dec = await screen.findByRole('list', { name: 'Suas decisões' })
  expect(within(dec).getAllByText('O Atlas decide')).toHaveLength(3)
  // muda a última (aberta): responde com as próprias palavras
  await userEvent.click(within(dec).getAllByRole('button', { name: 'Mudar' })[2])
  expect(screen.getByRole('heading', { name: P_ABERTA.pergunta })).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Responder eu mesmo' }))
  await userEvent.type(screen.getByRole('textbox', { name: 'Fale ou escreva a sua resposta' }), 'até 2 horas antes')
  await userEvent.click(proxima())
  await userEvent.click(seguir())
  expect(onConcluir.mock.calls[0][0].relato).toBe(`${LONGO}\n\n${DECISOES}\n- Os barbeiros veem a agenda de todo mundo? O cliente deixou o Atlas decidir. Recomendado: Cada barbeiro vê a sua.\n- Como o cliente fica sabendo do horário? O cliente deixou o Atlas decidir. Recomendado: WhatsApp.\n- Qual é a regra de cancelamento? até 2 horas antes`)
})

test('"Outro jeito": a resposta com as palavras da pessoa vale sozinha ou junto da escolha; o campo vem vazio', async () => {
  const { onConcluir } = await comPerguntas([P_VER])
  await userEvent.click(await screen.findByRole('button', { name: 'Começar as perguntas' }))
  const campo = screen.getByRole('textbox', { name: 'Outro jeito? Fale ou escreva' })
  expect(campo).not.toHaveAttribute('placeholder')
  await userEvent.type(campo, 'só o gerente vê tudo')
  expect(proxima()).toBeEnabled()
  await userEvent.click(proxima())
  await userEvent.click(seguir())
  expect(onConcluir.mock.calls[0][0].relato).toBe(`${LONGO}\n\n${DECISOES}\n- Os barbeiros veem a agenda de todo mundo? só o gerente vê tudo`)
})

test('contou tudo: nenhuma pergunta, vai direto para conferir o que o Atlas entendeu', async () => {
  const { onConcluir } = await comPerguntas([])
  expect(await screen.findByText('Nenhuma pergunta: você já contou o que o Atlas precisava.')).toBeInTheDocument()
  expect(screen.queryByRole('list', { name: 'Suas decisões' })).toBeNull()
  await userEvent.click(seguir())
  expect(onConcluir).toHaveBeenCalledWith({ relato: LONGO, titulo: 'Agenda' })
})

test('o roteiro novo puxa o que muda a construção e convida a contar mais no fim', () => {
  montar({ conferir: vi.fn(async () => ({ cobertos: [], faltam: [] })) })
  expect(topico(/Quem vai usar, e o que cada um pode ver\?/)).toBeInTheDocument()
  expect(topico(/Tem dinheiro ou avisos\?/)).toBeInTheDocument()
  expect(within(roteiro()).queryByText(/Algo mais/)).toBeNull()
  expect(screen.getByText('Lembrou de mais alguma coisa? Pode falar: qualquer ideia solta vale.')).toBeInTheDocument()
  expect(screen.getByText('Quanto mais você contar aqui, menos perguntas o Atlas faz depois.')).toBeInTheDocument()
})

// Protótipo "A ideia, decisões mais claras" (Luiz, 16/12/2026, aprovado): o João não achou o cartão "Para quem é o sistema" no pé da
// revisão. Agora é a última pergunta, uma por vez, com a resposta do que a pessoa contou já marcada; a revisão só confere.
test('para quem é: vira a última pergunta, com o que a pessoa contou já marcado, e a obra já nasce sabendo', async () => {
  const { onConcluir } = montar({ conferir: so({ cobertos: [], faltam: [], titulo: 'Ponto', venda: { paraVender: true, motivo: 'Você falou que outras construtoras vão assinar.' } }) })
  await escrever(LONGO)
  await terminei()
  expect(await screen.findByRole('heading', { name: 'Quem vai usar este sistema?' })).toBeInTheDocument()
  expect(screen.getByText('outras construtoras vão assinar', { exact: false })).toBeInTheDocument()
  const vender = screen.getByRole('button', { name: /Para vender a outras empresas/ })
  expect(vender).toHaveAttribute('aria-pressed', 'true')
  expect(vender).toHaveTextContent('PELO QUE VOCÊ CONTOU')
  await userEvent.click(screen.getByRole('button', { name: 'Ver as minhas decisões →' }))
  const dec = await screen.findByRole('region', { name: 'Suas decisões' })
  expect(within(dec).getByRole('listitem', { name: 'Para quem é' })).toHaveTextContent('Para vender a outras empresas')
  expect(seguir()).toBeEnabled()
  await userEvent.click(seguir())
  expect(onConcluir).toHaveBeenCalledWith(expect.objectContaining({ titulo: 'Ponto', paraVender: true }))
  expect(onConcluir.mock.calls[0][0].relato).toMatch(/## Para vender a outras empresas/)
})

test('o cliente corrige na pergunta: "Só para a minha empresa" vira uso interno, sem o bloco de venda; "Mudar" volta à pergunta', async () => {
  const { onConcluir } = montar({ conferir: so({ cobertos: [], faltam: [], titulo: 'Ponto', venda: { paraVender: true, motivo: 'x' } }) })
  await escrever(LONGO)
  await terminei()
  await userEvent.click(await screen.findByRole('button', { name: 'Ver as minhas decisões →' }))
  const dec = await screen.findByRole('region', { name: 'Suas decisões' })
  await userEvent.click(within(within(dec).getByRole('listitem', { name: 'Para quem é' })).getByRole('button', { name: 'Mudar' }))
  await userEvent.click(await screen.findByRole('button', { name: /Só para a minha empresa/ }))
  await userEvent.click(screen.getByRole('button', { name: 'Ver as minhas decisões →' }))
  await userEvent.click(await screen.findByRole('button', { name: 'Está certo, criar o visual →' }))
  expect(onConcluir).toHaveBeenCalledWith(expect.objectContaining({ paraVender: false }))
  expect(onConcluir.mock.calls[0][0].relato).not.toMatch(/Para vender a outras empresas/)
})

test('a revisão não tem pendência escondida: nada de cartão "Para quem é o sistema" no pé, um botão só para seguir', async () => {
  montar({ conferir: so({ cobertos: [], faltam: [], titulo: 'Ponto', venda: { paraVender: false, motivo: 'x' } }) })
  await escrever(LONGO)
  await terminei()
  await userEvent.click(await screen.findByRole('button', { name: 'Ver as minhas decisões →' }))
  await screen.findByRole('heading', { name: 'Entendi assim. Está certo?' })
  expect(screen.queryByRole('region', { name: 'Para quem é o sistema' })).toBeNull()
  expect(screen.queryByText(/Para seguir,/)).toBeNull()
  expect(screen.getByText('Tudo respondido')).toBeInTheDocument()
})

test('o Claude não respondeu no fim: segue mesmo assim, sem travar a pessoa', async () => {
  const conferir = vi.fn(async (_r: string, fim?: boolean) => { if (fim) throw new Error('claude-falhou'); return { cobertos: [], faltam: [] } })
  const { onConcluir } = montar({ conferir })
  await escrever(LONGO)
  await terminei()
  await vi.waitFor(() => expect(onConcluir).toHaveBeenCalledWith(expect.objectContaining({ titulo: '' })))
})

test('"Contar mais" volta a falar sem perder nada; "Ver o que eu falei" mostra o texto', async () => {
  montar({ conferir: so({ cobertos: [], faltam: [], titulo: 'Ponto' }) })
  await escrever(LONGO)
  await terminei()
  await screen.findByRole('heading', { name: 'Entendi assim. Está certo?' })
  await userEvent.click(screen.getByRole('button', { name: 'Ver o que eu falei' }))
  expect(screen.getByRole('region', { name: 'O que você falou' })).toHaveTextContent(LONGO)
  await userEvent.click(screen.getByRole('button', { name: '← Contar mais' }))
  expect(screen.getByRole('button', { name: 'Começar a falar' })).toBeInTheDocument()
  expect(localStorage.getItem('atlas:rascunho:ideia')).toContain('pedreiros')
})

test('o que a pessoa contou fica guardado: sair e voltar não perde nada', async () => {
  const ideia = { conferir: vi.fn(async () => ({ cobertos: [], faltam: [] })) }
  const r = render(<TemaProvider><Ideia ideia={ideia} onVoltar={() => {}} onConcluir={() => {}} esperaMs={10} /></TemaProvider>)
  await escrever('minha ideia de ponto')
  r.unmount()
  montar(ideia)
  expect(screen.getByRole('textbox', { name: 'O que você contou' })).toHaveValue('minha ideia de ponto')
})

test('não conseguiu criar a obra: avisa e o que foi contado continua guardado', async () => {
  const onConcluir = vi.fn(async () => { throw new Error('sem-nome-livre') })
  render(<TemaProvider><Ideia ideia={{ conferir: so({ cobertos: [], faltam: [], titulo: 'Ponto' }) }} onVoltar={() => {}} onConcluir={onConcluir} esperaMs={10} /></TemaProvider>)
  await escrever(LONGO)
  await terminei()
  await userEvent.click(await screen.findByRole('button', { name: 'Está certo, criar o visual →' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('Não consegui criar a pasta da obra')
  expect(localStorage.getItem('atlas:rascunho:ideia')).toContain('pedreiros')
})

test('voltou do estilo: mostra de novo o que já tinha contado', () => {
  render(<TemaProvider><Ideia ideia={{ conferir: vi.fn(async () => ({ cobertos: [], faltam: [] })) }} relatoInicial="o que eu contei antes" onVoltar={() => {}} onConcluir={() => {}} /></TemaProvider>)
  expect(screen.getByRole('textbox', { name: 'O que você contou' })).toHaveValue('o que eu contei antes')
})

// Luiz (29/11/2026): "o Atlas está muito lento". A conferência final já sai na pausa; o "terminei" usa a que ficou pronta.
test('depois de uma pausa com o mínimo contado, o fim usa a conferência pronta, sem perguntar ao Claude de novo', async () => {
  const conferir = vi.fn(async (_r: string, fim?: boolean) => (fim ? { cobertos: [{ id: 'problema' as const, resumo: 'Agenda' }], faltam: [], titulo: 'Agenda' } : { cobertos: [], faltam: [] }))
  montar({ conferir })
  await escrever(LONGO)
  await vi.waitFor(() => expect(conferir).toHaveBeenCalledWith(LONGO, true))
  const antes = conferir.mock.calls.length
  await terminei()
  await screen.findByRole('heading', { name: 'Entendi assim. Está certo?' })
  expect(conferir.mock.calls.length).toBe(antes)
})

// M31 (Luiz, 03/12/2026: "funciona perfeitamente para o Atlas em inglês?"): quem comprou em inglês ouve o resumo em inglês.
test('em inglês, "Ouvir o resumo" lê com a voz em inglês', async () => {
  const { ProvedorIdioma } = await import('../i18n/app')
  const falas: { lang: string }[] = []
  const w = window as unknown as { speechSynthesis?: unknown; SpeechSynthesisUtterance?: unknown }
  w.speechSynthesis = { cancel: () => {}, speak: (u: { lang: string }) => falas.push(u) }
  w.SpeechSynthesisUtterance = class { lang = ''; constructor(public text: string) {} }
  try {
    render(<TemaProvider><ProvedorIdioma value="en"><Ideia ideia={{ conferir: so({ cobertos: [], faltam: [], titulo: 'Clock', frase: 'A time clock for your crew.' }) }} onVoltar={() => {}} onConcluir={vi.fn()} esperaMs={10} /></ProvedorIdioma></TemaProvider>)
    await escrever(LONGO)
    await terminei()
    await userEvent.click(await screen.findByRole('button', { name: 'Ouvir o resumo' }))
    expect(falas[0].lang).toBe('en-US')
  } finally { delete w.speechSynthesis; delete w.SpeechSynthesisUtterance }
})

// Luiz (12/12/2026): a tela de obra nova virou o microfone grande. Tocou lá, a ideia já abre ouvindo (sem tocar duas vezes).
describe('a ideia abre no modo que a pessoa escolheu na tela de obra nova', () => {
  const gravadorFalso = () => {
    const audio = Float32Array.from({ length: 16000 }, (_, i) => Math.sin(i / 3) * 0.5)
    usarMotorDeVoz({ preparar: async () => {}, transcrever: async () => 'quero uma agenda' }, async () => ({ parar: async () => audio, cancelar: () => {} }), { forcar: true, rapido: null })
  }
  const abrir = (iniciar?: 'falar' | 'escrever') => render(<TemaProvider><Ideia ideia={{ conferir: vi.fn(async () => ({ cobertos: [], faltam: [] })) }} onConcluir={vi.fn()} esperaMs={10} iniciar={iniciar} /></TemaProvider>)

  test('"falar": o microfone já liga sozinho e a tela mostra que está ouvindo', async () => {
    gravadorFalso()
    abrir('falar')
    expect(await screen.findByRole('button', { name: 'Terminei de falar' })).toBeInTheDocument()
    expect(screen.getByText('Estou ouvindo. Toque de novo quando terminar.')).toBeInTheDocument()
  })

  test('"escrever": abre direto no campo de texto', () => {
    abrir('escrever')
    expect(screen.getByRole('textbox', { name: 'O que você contou' })).toBeInTheDocument()
  })

  test('sem modo (ou só o roteiro): espera o toque no microfone, que fica pulsando', () => {
    gravadorFalso()
    abrir()
    expect(screen.getByRole('button', { name: 'Começar a falar' })).toBeInTheDocument()
    expect(within(roteiro()).getAllByRole('listitem')).toHaveLength(7)
  })

  test('quem já tinha começado a contar não é atropelado: o relato guardado aparece e o microfone não liga sozinho', () => {
    gravadorFalso()
    localStorage.setItem('atlas:rascunho:ideia', JSON.stringify({ relato: 'já contei uma parte', pulados: [] }))
    abrir('falar')
    expect(screen.queryByRole('button', { name: 'Terminei de falar' })).toBeNull()
  })
})

// Luiz (17/12/2026): como no Claude direto, depois das perguntas o Atlas sugere e conversa. Nada entra sem "Incluir".
describe('o Atlas sugere antes da revisão', () => {
  const SUG = [
    { tipo: 'funcionalidade' as const, titulo: 'Confirmação com 1 toque', porque: 'Menos faltas.', pedido: 'Crie a confirmação da consulta pelo WhatsApp.' },
    { tipo: 'boa-pratica' as const, titulo: 'Autorização para fotos', porque: 'Protege a clínica.', pedido: 'Peça a autorização do paciente antes de guardar fotos.' },
  ]
  const comSugestoes = async (extra: Partial<PonteIdeia> = {}) => {
    const r = montar({ conferir: so({ cobertos: [], faltam: [], titulo: 'Agenda' }), sugerir: vi.fn(async () => ({ sugestoes: SUG })), ...extra })
    await escrever(LONGO)
    await terminei()
    return r
  }
  test('incluir uma e deixar a outra: só a incluída vai junto do relato', async () => {
    const { onConcluir } = await comSugestoes()
    expect(await screen.findByRole('heading', { name: 'Pensei em mais coisas para o seu negócio' })).toBeInTheDocument()
    const cartao = screen.getByRole('group', { name: 'Confirmação com 1 toque' })
    await userEvent.click(within(cartao).getByRole('button', { name: 'Incluir' }))
    expect(within(cartao).getByText('INCLUÍDA')).toBeInTheDocument()
    await userEvent.click(within(screen.getByRole('group', { name: 'Autorização para fotos' })).getByRole('button', { name: 'Agora não' }))
    await userEvent.click(screen.getByRole('button', { name: 'Seguir com 1 ideia →' }))
    await userEvent.click(seguir())
    const relato = onConcluir.mock.calls[0][0].relato as string
    expect(relato).toContain('Crie a confirmação da consulta pelo WhatsApp.')
    expect(relato).not.toContain('Peça a autorização')
  })
  // Luiz, 18/12/2026 17h32 (protótipo aprovado): o lado deixa de ser uma conversa comprida. Cada pedido vira uma sugestão no
  // TOPO da lista (VOCÊ PEDIU · NOVA), e o lado só diz em que sugestão o pedido virou.
  // Luiz, 18/12/2026 19h16 ("o que esse botão faz?"): o botão de mandar tem nome escrito, não só uma setinha.
  test('o botão de pedir a ideia diz o que faz (texto, não só ícone)', async () => {
    await comSugestoes({ conversar: async () => ({ resposta: 'ok' }) })
    await screen.findByRole('heading', { name: 'Pensei em mais coisas para o seu negócio' })
    const lado = screen.getByRole('complementary', { name: 'Peça uma ideia ao Atlas' })
    expect(within(lado).getByRole('button', { name: 'Pedir esta ideia' })).toHaveTextContent('Pedir esta ideia')
  })
  test('peça uma ideia: o pedido vira cartão no topo da lista, sem conversa comprida ao lado', async () => {
    const conversar = vi.fn<NonNullable<PonteIdeia['conversar']>>(async () => ({ resposta: 'Dá sim. Sugiro um link de agendamento.', sugestao: { tipo: 'pedido' as const, titulo: 'Agendamento online', porque: 'Menos ligações.', pedido: 'Crie o agendamento online.' } }))
    await comSugestoes({ conversar })
    await screen.findByRole('heading', { name: 'Pensei em mais coisas para o seu negócio' })
    const lado = screen.getByRole('complementary', { name: 'Peça uma ideia ao Atlas' })
    await userEvent.type(within(lado).getByRole('textbox', { name: 'Peça uma ideia ao Atlas' }), 'E dá para o paciente agendar sozinho?')
    await userEvent.click(within(lado).getByRole('button', { name: 'Pedir esta ideia' }))
    expect(await within(lado).findByRole('status')).toHaveTextContent('Virou a sugestão "Agendamento online", no topo da lista.')
    expect(conversar.mock.calls[0][2]).toBe('E dá para o paciente agendar sozinho?')
    const cartoes = screen.getAllByRole('group').filter((g) => g.className.includes('at-ideia__sug-cartao'))
    expect(cartoes[0]).toHaveAccessibleName('Agendamento online')
    expect(within(cartoes[0]).getByText('VOCÊ PEDIU · NOVA')).toBeInTheDocument()
    expect(screen.queryByText('Dá sim. Sugiro um link de agendamento.')).toBeNull()
  })
  test('peça uma ideia sem virar sugestão: o lado mostra a resposta curta do Atlas', async () => {
    const conversar = vi.fn<NonNullable<PonteIdeia['conversar']>>(async () => ({ resposta: 'Isso já está nas sugestões: veja "Confirmação com 1 toque".' }))
    await comSugestoes({ conversar })
    const lado = await screen.findByRole('complementary', { name: 'Peça uma ideia ao Atlas' })
    await userEvent.type(within(lado).getByRole('textbox', { name: 'Peça uma ideia ao Atlas' }), 'E a confirmação?')
    await userEvent.click(within(lado).getByRole('button', { name: 'Pedir esta ideia' }))
    expect(await within(lado).findByRole('status')).toHaveTextContent('Isso já está nas sugestões')
  })
  test('o Claude não respondeu as sugestões: segue para a revisão, sem travar', async () => {
    montar({ conferir: so({ cobertos: [], faltam: [], titulo: 'Agenda' }), sugerir: vi.fn(async () => { throw new Error('claude-falhou') }) })
    await escrever(LONGO)
    await terminei()
    expect(await screen.findByRole('button', { name: 'Está certo, criar o visual →' })).toBeInTheDocument()
  })
})

