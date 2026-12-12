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
  await userEvent.click(screen.getByRole('button', { name: 'Prefiro escrever' }))
  await userEvent.type(screen.getByRole('textbox', { name: 'O que você contou' }), texto)
}
const terminei = () => userEvent.click(screen.getByRole('button', { name: 'Pronto, terminei →' }))
const LONGO = 'hoje o ponto é no papel e os pedreiros vão usar pelo celular, abre e bate o ponto com a localização da obra e eu vejo as horas do mês de cada um'
const so = (fim: Conferencia) => vi.fn(async (_r: string, f?: boolean) => (f ? fim : { cobertos: [], faltam: [] }))
const seguir = () => screen.getByRole('button', { name: 'Está certo, seguir para o visual →' })
afterEach(() => { localStorage.clear(); usarMotorDeVoz(null, undefined, { forcar: false }) })

test('a primeira tela é o microfone grande, com o roteiro ao lado; o campo de texto só aparece em "Prefiro escrever"', async () => {
  montar({ conferir: vi.fn(async () => ({ cobertos: [], faltam: [] })) })
  expect(screen.getByRole('button', { name: 'Começar a falar' })).toBeInTheDocument()
  expect(screen.getByText('Toque no microfone e comece a falar')).toBeInTheDocument()
  expect(screen.queryByRole('textbox', { name: 'O que você contou' })).toBeNull()
  expect(within(roteiro()).getAllByRole('listitem')).toHaveLength(7)
  expect(screen.getByText('Aplicativo, sistema ou site: o Atlas faz os três.')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /Voltar|Minhas obras/ })).toBeNull()
  await userEvent.click(screen.getByRole('button', { name: 'Prefiro escrever' }))
  expect(screen.getByRole('textbox', { name: 'O que você contou' })).toBeInTheDocument()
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

test('escrevendo: com pouca coisa não dá para terminar; contando mais, dá', async () => {
  montar({ conferir: vi.fn(async () => ({ cobertos: [], faltam: [] })) })
  await escrever('quero um ponto')
  expect(screen.getByRole('button', { name: 'Pronto, terminei →' })).toBeDisabled()
  await userEvent.type(screen.getByRole('textbox', { name: 'O que você contou' }), ' para a minha equipe nas obras com localização e relatório do mês para pagar')
  expect(screen.getByRole('button', { name: 'Pronto, terminei →' })).toBeEnabled()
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

test('faltou: só segue depois de responder ou deixar o Atlas decidir; as respostas vão no relato', async () => {
  const { onConcluir } = montar({ conferir: so({ cobertos: [], faltam: [{ pergunta: 'Como os funcionários entram?', porque: 'Você não contou como cada um entra.' }, { pergunta: 'Tem mais de uma obra?', porque: 'Isso muda o painel.' }], titulo: 'Ponto' }) })
  await escrever(LONGO)
  await terminei()
  expect(await screen.findByText('Você não contou como cada um entra.')).toBeInTheDocument()
  expect(seguir()).toBeDisabled()
  await userEvent.type(screen.getByRole('textbox', { name: 'Como os funcionários entram?' }), 'com o CPF')
  expect(seguir()).toBeDisabled()
  await userEvent.click(within(screen.getByRole('region', { name: 'Tem mais de uma obra?' })).getByRole('button', { name: 'O Atlas decide' }))
  expect(seguir()).toBeEnabled()
  await userEvent.click(seguir())
  expect(onConcluir).toHaveBeenCalledWith({ relato: `${LONGO}\n\nComo os funcionários entram? com o CPF\n\nTem mais de uma obra? O cliente deixou o Atlas decidir: escolha o mais simples.`, titulo: 'Ponto' })
})

test('para vender: confirma no próprio cartão e a obra já nasce sabendo (dados por empresa, cadastro, planos, LGPD)', async () => {
  const { onConcluir } = montar({ conferir: so({ cobertos: [], faltam: [], titulo: 'Ponto', venda: { paraVender: true, motivo: 'Você falou que outras construtoras vão assinar.' } }) })
  await escrever(LONGO)
  await terminei()
  const para = await screen.findByRole('region', { name: 'Para quem é o sistema' })
  expect(para).toHaveTextContent('Pelo que você contou, é para vender a outras empresas. Certo?')
  expect(para).toHaveTextContent('outras construtoras vão assinar')
  expect(seguir()).toBeDisabled()
  await userEvent.click(within(para).getByRole('button', { name: 'Sim, é para vender' }))
  await userEvent.click(seguir())
  expect(onConcluir).toHaveBeenCalledWith(expect.objectContaining({ titulo: 'Ponto', paraVender: true }))
  expect(onConcluir.mock.calls[0][0].relato).toMatch(/## Para vender a outras empresas/)
})

test('o cliente corrige: "Não, é só para a minha empresa" vira uso interno, sem o bloco de venda', async () => {
  const { onConcluir } = montar({ conferir: so({ cobertos: [], faltam: [], titulo: 'Ponto', venda: { paraVender: true, motivo: 'x' } }) })
  await escrever(LONGO)
  await terminei()
  await userEvent.click(await screen.findByRole('button', { name: 'Não, é só para a minha empresa' }))
  await userEvent.click(seguir())
  expect(onConcluir).toHaveBeenCalledWith(expect.objectContaining({ paraVender: false }))
  expect(onConcluir.mock.calls[0][0].relato).not.toMatch(/Para vender a outras empresas/)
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
  await userEvent.click(await screen.findByRole('button', { name: 'Está certo, seguir para o visual →' }))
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
