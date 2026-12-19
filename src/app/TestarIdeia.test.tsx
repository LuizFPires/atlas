import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { TestarIdeia } from './TestarIdeia'
import { criarTestarFixture, type RelatorioTeste } from './ponte-testar'
import { compararTemas, frasesDoVeredito } from './testar-ideia-util'

const c = (u: number, n: number, d: number) => ({ total: u + n + d, usaria: u, nao: n, duvida: d, pctUsaria: Math.round((u / (u + n + d)) * 100), pctNao: Math.round((n / (u + n + d)) * 100), pctDuvida: Math.round((d / (u + n + d)) * 100) })

async function relDaFixture(n = 1): Promise<RelatorioTeste> {
  const f = criarTestarFixture()
  if (n > 1) { await f.iniciar('p', { quantidade: 100 }); for (let i = 0; i < 6; i++) await f.estado('p', n) }
  return (await f.relatorio('p', n))!
}

describe('TestarIdeia', () => {
  afterEach(() => vi.useRealTimers())

  test('sem nenhum teste, convida e leva para a escolha da quantidade (500 já marcado)', async () => {
    const ponte = { ...criarTestarFixture(), listar: async () => [] }
    render(<TestarIdeia pasta="p" nome="Ponto" ponte={ponte} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Testar a ideia →' }))
    expect(screen.getByRole('radio', { name: /500/ }).getAttribute('aria-checked')).toBe('true')
    expect(screen.queryByText(/gasta o dobro da cota de 500/)).toBeNull()
    fireEvent.click(screen.getByRole('radio', { name: /1\.000/ }))
    expect(screen.getByText(/gasta o dobro da cota de 500/)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Começar com 1.000 pessoas →' })).toBeTruthy()
    expect(screen.queryByText(/mesmos agentes/)).toBeNull()
  })

  test('lista os testes salvos com o mais citado contra e compara quando há só um', async () => {
    render(<TestarIdeia pasta="p" nome="Ponto" ponte={criarTestarFixture()} />)
    expect(await screen.findByText('Teste 1')).toBeTruthy()
    expect(screen.getByText('Sem internet na obra')).toBeTruthy()
    expect(screen.getByText(/Quando você rodar outro teste, a comparação aparece aqui/)).toBeTruthy()
  })

  test('novo teste com os mesmos agentes roda até o relatório, que avisa que é termômetro', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const ponte = criarTestarFixture()
    const iniciar = vi.spyOn(ponte, 'iniciar')
    render(<TestarIdeia pasta="p" nome="Ponto" ponte={ponte} />)
    fireEvent.click(await screen.findByRole('button', { name: '+ Novo teste' }))
    expect((screen.getByRole('checkbox') as HTMLInputElement).checked).toBe(true)
    fireEvent.click(screen.getByRole('radio', { name: /100/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Começar com 100 pessoas →' }))
    expect(await screen.findByText('O QUE ELAS ESTÃO DIZENDO')).toBeTruthy()
    expect(iniciar).toHaveBeenCalledWith('p', { quantidade: 100, mesmosDe: 1, versao: null })
    for (let i = 0; i < 6; i++) await act(() => vi.advanceTimersByTimeAsync(3000))
    // quem acompanhou ao vivo continua na simulação até pedir o relatório (igual ao protótipo)
    fireEvent.click(await screen.findByRole('button', { name: 'Ver o relatório →' }))
    expect(await screen.findByText('Isto é um termômetro, não uma pesquisa de mercado.')).toBeTruthy()
    expect(screen.getByText('O que 97 agentes de IA acharam do Ponto')).toBeTruthy() // conta quem respondeu (3 ficaram sem resposta)
  })

  test('não deixa começar outro teste enquanto um está rodando', async () => {
    const ponte = criarTestarFixture()
    await ponte.iniciar('p', { quantidade: 100 })
    render(<TestarIdeia pasta="p" nome="Ponto" ponte={ponte} />)
    const b = await screen.findByRole('button', { name: '+ Novo teste' })
    expect((b as HTMLButtonElement).disabled).toBe(true)
    expect(screen.getByText('RODANDO')).toBeTruthy()
  })

  // Luiz (28/11/2026, no celular): parado em "Criando 100 pessoas" sem saber se travou. Barra com quanto já foi e aviso de
  // que dá para sair da tela.
  test('rodando: barra de progresso com quantas pessoas já foram e aviso de que pode sair da tela', async () => {
    const f = criarTestarFixture()
    const ponte = { ...f, estado: async () => ({ ...(await f.estado('p', 1))!, estado: 'rodando' as const, etapa: 'olhar' as const, quantidade: 100, olhados: 40, feitos: 40, termometro: null }) }
    render(<TestarIdeia pasta="p" nome="Ponto" ponte={ponte} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Abrir relatório' }))
    const barra = await screen.findByRole('progressbar', { name: /Andamento do teste/ })
    expect(barra.getAttribute('aria-valuenow')).toBe('40')
    expect(screen.getByText(/40 de 100 pessoas/)).toBeTruthy()
    expect(screen.getByText(/Pode sair desta tela/)).toBeTruthy()
  })

  test('criando as pessoas (o Claude lendo o sistema): a barra anda com o tempo e diz quanto costuma levar', async () => {
    const f = criarTestarFixture()
    const ponte = { ...f, estado: async () => ({ ...(await f.estado('p', 1))!, estado: 'rodando' as const, etapa: 'entender' as const, quantidade: 100, olhados: 0, feitos: 0, termometro: null, criadoEm: new Date(Date.now() - 30_000).toISOString() }) }
    render(<TestarIdeia pasta="p" nome="Ponto" ponte={ponte} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Abrir relatório' }))
    const barra = await screen.findByRole('progressbar', { name: /Andamento do teste/ })
    expect(Number(barra.getAttribute('aria-valuenow'))).toBeGreaterThan(0)
    expect(screen.getByText(/costuma levar/i)).toBeTruthy()
  })

  // Luiz (07/12/2026, no celular): "Demorou demais e não completou os agentes" — o notebook estava com o Atlas fechado e a barra
  // seguia andando sozinha até 90%. Com o computador parado, a tela diz a verdade: parado, e continua quando o Atlas abrir.
  test('computador desligado: a barra não finge que anda e a tela diz que o teste está parado', async () => {
    const f = criarTestarFixture()
    const ponte = { ...f, estado: async () => ({ ...(await f.estado('p', 1))!, estado: 'rodando' as const, etapa: 'entender' as const, quantidade: 500, olhados: 0, feitos: 0, termometro: null, criadoEm: new Date(Date.now() - 20 * 60_000).toISOString() }) }
    render(<TestarIdeia pasta="p" nome="Ponto" ponte={ponte} parado />)
    fireEvent.click(await screen.findByRole('button', { name: 'Abrir relatório' }))
    const barra = await screen.findByRole('progressbar', { name: /Andamento do teste/ })
    expect(Number(barra.getAttribute('aria-valuenow'))).toBeLessThan(10)
    expect(screen.getByText(/Parado: o notebook está desligado ou com o Atlas fechado/)).toBeTruthy()
    expect(screen.queryByText(/costuma levar/i)).toBeNull()
    expect(screen.queryByText(/continua sozinho no computador/)).toBeNull()
  })

  test('pausado pela cota: explica e oferece tentar agora', async () => {
    const f = criarTestarFixture()
    const ponte = { ...f, estado: async () => ({ ...(await f.estado('p', 1))!, estado: 'pausado-cota' as const, etapa: 'olhar' as const }) }
    const retomar = vi.spyOn(ponte, 'retomar')
    render(<TestarIdeia pasta="p" nome="Ponto" ponte={ponte} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Abrir relatório' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Tentar agora' }))
    expect(screen.getByText('Pausado: a cota do Claude acabou.')).toBeTruthy()
    expect(retomar).toHaveBeenCalledWith('p', 1)
  })

  test('relatório: troca o tipo do mapa de calor e apaga grupos com menos de 20 agentes', async () => {
    const ponte = criarTestarFixture()
    const r = await ponte.relatorio('p', 1)
    render(<TestarIdeia pasta="p" nome="Ponto" ponte={{ ...ponte, relatorio: async () => ({ ...r!, porTipo: { ...r!.porTipo, Cidade: [{ valor: 'Capital', ...c(30, 10, 0) }, { valor: 'Interior', ...c(5, 5, 0) }] } }) }} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Abrir relatório' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Cidade' }))
    expect(screen.getByLabelText('Interior: 50% a favor, 50% contra').closest('.ti-cl')!.className).toContain('poucos')
    expect(screen.getByLabelText('Capital: 75% a favor, 25% contra').closest('.ti-cl')!.className).not.toContain('poucos')
  })
})

describe('contas do relatório', () => {
  test('compararTemas casa os temas pelo nome e marca os novos com antes = 0', async () => {
    const a = await relDaFixture(2)
    const b = await relDaFixture(1)
    const x = compararTemas(a, b)
    expect(x).toContainEqual({ tema: 'Sem internet na obra', antes: 141, depois: 0 })
    expect(x).toContainEqual({ tema: 'Caro para equipe pequena', antes: 117, depois: 41 })
    expect(x).toContainEqual({ tema: 'Caro para equipe grande', antes: 0, depois: 37 })
  })

  test('frasesDoVeredito: dividido quando a diferença é menor que 10 pontos, e ignora grupos pequenos', async () => {
    const r = await relDaFixture()
    const v = frasesDoVeredito({ ...r, geral: c(45, 40, 15), porTipo: { Profissão: [{ valor: 'Pedreiro', ...c(2, 8, 0) }, { valor: 'RH', ...c(30, 10, 0) }, { valor: 'Mestre', ...c(10, 25, 0) }] } })
    expect(v.titulo).toBe('Termômetro: dividido.')
    expect(v.quem).toBe('Quem mais gostou: RH (75% a favor). Quem mais torceu o nariz: Mestre (71% contra).')
  })

  test('frasesDoVeredito: mais a favor e sem frase de grupos quando só há um grupo grande', async () => {
    const r = await relDaFixture()
    const v = frasesDoVeredito({ ...r, geral: c(70, 20, 10), porTipo: { Profissão: [{ valor: 'RH', ...c(30, 10, 0) }] } })
    expect(v).toEqual({ titulo: 'Termômetro: mais a favor do que contra.', quem: null })
  })
})

describe('entrevistas e ideias', () => {
  async function abrirRelatorio(extra: Partial<Parameters<typeof TestarIdeia>[0]> = {}) {
    const ponte = criarTestarFixture()
    render(<TestarIdeia pasta="p" nome="Ponto" ponte={ponte} {...extra} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Abrir relatório' }))
    await screen.findByText('Isto é um termômetro, não uma pesquisa de mercado.')
    return ponte
  }

  test('entrevista: abre a gaveta do agente, pergunta, guarda a etiqueta e a lista não perde a conversa', async () => {
    const ponte = await abrirRelatorio()
    const entrevistar = vi.spyOn(ponte, 'entrevistar')
    fireEvent.click(await screen.findByRole('button', { name: /Diego, 43.*CONTRA/ }))
    const gaveta = screen.getByRole('dialog', { name: 'Entrevistas com os agentes' })
    expect(gaveta.textContent).toContain('No meu canteiro o sinal some.')
    fireEvent.click(screen.getByRole('button', { name: 'Por que você não usaria?' }))
    expect(await screen.findByText(/Se funcionasse sem internet, eu pensava/)).toBeTruthy()
    expect(entrevistar).toHaveBeenCalledWith('p', 1, 'a3', 'Por que você não usaria?')
    fireEvent.click(screen.getByRole('tab', { name: '+ outro agente' }))
    fireEvent.click(screen.getByRole('button', { name: 'Mudou de ideia' }))
    expect(screen.getAllByText('MUDOU DE IDEIA').length).toBeGreaterThan(0)
    fireEvent.click(screen.getByRole('tab', { name: 'Diego, 43' }))
    expect(screen.getByText(/Se funcionasse sem internet, eu pensava/)).toBeTruthy()
    expect(screen.getByText(/É um agente de IA fazendo um papel/)).toBeTruthy()
  })

  test('pergunta vazia não vai; erro da entrevista devolve a pergunta ao campo', async () => {
    const ponte = await abrirRelatorio()
    vi.spyOn(ponte, 'entrevistar').mockRejectedValueOnce(new Error('claude-cota'))
    fireEvent.click(await screen.findByRole('button', { name: /Procurar outro agente/ }))
    fireEvent.click(within(screen.getByRole('dialog')).getAllByRole('button', { name: /Renato/ })[0])
    expect((screen.getByRole('button', { name: 'Enviar pergunta' }) as HTMLButtonElement).disabled).toBe(true)
    fireEvent.change(screen.getByLabelText('Sua pergunta'), { target: { value: 'Quanto pagaria?' } })
    fireEvent.click(screen.getByRole('button', { name: 'Enviar pergunta' }))
    expect(await screen.findByText(/A cota do seu plano do Claude acabou/)).toBeTruthy()
    expect((screen.getByLabelText('Sua pergunta') as HTMLTextAreaElement).value).toBe('Quanto pagaria?')
  })

  test('ideias marcadas viram um pedido de revisão do protótipo e levam à versão nova', async () => {
    const revisarPrototipo = vi.fn(async () => 4)
    const onVerPrototipo = vi.fn()
    await abrirRelatorio({ pasta: 'p-ideias', revisarPrototipo, onVerPrototipo })
    expect((screen.getByRole('checkbox', { name: /Bater ponto sem internet/ }) as HTMLInputElement).checked).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: 'Escrever' }))
    fireEvent.change(screen.getByLabelText(/Outra mudança sua/), { target: { value: 'Botão maior para bater o ponto' } })
    expect(screen.getByText(/3 mudanças marcadas/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Revisar o protótipo com as ideias marcadas →' }))
    expect(revisarPrototipo).toHaveBeenCalledWith(expect.stringContaining('- Bater ponto sem internet: Guarda no celular e envia quando o sinal voltar. (citado por 141 agentes)'))
    expect(revisarPrototipo).toHaveBeenCalledWith(expect.stringContaining('- Mudança do dono: Botão maior para bater o ponto'))
    expect(revisarPrototipo).toHaveBeenCalledWith(expect.stringContaining('agentes de IA, não de pessoas reais'))
    fireEvent.click(await screen.findByRole('button', { name: 'Ver a versão 4 no Protótipo →' }))
    expect(onVerPrototipo).toHaveBeenCalled()
  })

  test('sem nenhuma ideia marcada, não deixa pedir a revisão', async () => {
    await abrirRelatorio({ pasta: 'p-vazio', revisarPrototipo: vi.fn(async () => 2) })
    fireEvent.click(screen.getByRole('checkbox', { name: /Bater ponto sem internet/ }))
    fireEvent.click(screen.getByRole('checkbox', { name: /Plano para equipe pequena/ }))
    expect((screen.getByRole('button', { name: 'Revisar o protótipo com as ideias marcadas →' }) as HTMLButtonElement).disabled).toBe(true)
    expect(screen.getByText('Marque pelo menos uma ideia (ou escreva a sua).')).toBeTruthy()
  })

  test('"Entrevistar agentes" na lista abre o relatório com a lista de agentes', async () => {
    render(<TestarIdeia pasta="p" nome="Ponto" ponte={criarTestarFixture()} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Entrevistar agentes' }))
    const gaveta = await screen.findByRole('dialog', { name: 'Entrevistas com os agentes' })
    expect(within(gaveta).getByLabelText('Procurar agente')).toBeTruthy()
  })

  test('mapa de calor: tocar numa linha mostra o que o grupo disse', async () => {
    await abrirRelatorio()
    const linha = screen.getAllByRole('button', { pressed: false }).find((b) => b.className.includes('ti-cl'))!
    fireEvent.click(linha)
    expect(screen.getByRole('status').textContent).toMatch(/agentes\./)
    expect(screen.getByRole('button', { name: 'Entrevistar alguém desse grupo →' })).toBeTruthy()
  })

  test('"Construir assim mesmo" leva para a obra', async () => {
    const onConstruir = vi.fn()
    await abrirRelatorio({ pasta: 'p-construir', revisarPrototipo: vi.fn(async () => 2), onConstruir })
    fireEvent.click(screen.getByRole('button', { name: 'Construir assim mesmo' }))
    expect(onConstruir).toHaveBeenCalled()
  })
})

describe('quem vai testar e a simulação', () => {
  test('mostra o público do briefing; tirar um item manda o público mudado para o teste', async () => {
    const ponte = criarTestarFixture()
    const iniciar = vi.spyOn(ponte, 'iniciar')
    render(<TestarIdeia pasta="p" nome="Ponto" ponte={ponte} />)
    fireEvent.click(await screen.findByRole('button', { name: '+ Novo teste' }))
    expect(await screen.findByText(/mestres de obra e encarregados/)).toBeTruthy()
    expect(screen.getByText('CADA PESSOA É DIFERENTE · 8 DIFERENÇAS')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Tirar mestres de obra e encarregados' }))
    fireEvent.click(screen.getByRole('radio', { name: /100/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Começar com 100 pessoas →' }))
    await screen.findByText('O QUE ELAS ESTÃO DIZENDO')
    const pub = (iniciar.mock.calls[0][1] as { publico?: string[] }).publico!
    expect(pub).toContain('quem: donos de pequenas construtoras e empreiteiros')
    expect(pub.some((x) => x.includes('mestres de obra'))).toBe(false)
  })

  test('sem mexer no público, o teste usa o briefing como está', async () => {
    const ponte = criarTestarFixture()
    const iniciar = vi.spyOn(ponte, 'iniciar')
    render(<TestarIdeia pasta="p" nome="Ponto" ponte={ponte} />)
    fireEvent.click(await screen.findByRole('button', { name: '+ Novo teste' }))
    await screen.findByText(/mestres de obra e encarregados/)
    fireEvent.click(screen.getByRole('button', { name: 'Começar com 500 pessoas →' }))
    await screen.findByText('O QUE ELAS ESTÃO DIZENDO')
    expect(iniciar.mock.calls[0][1]).not.toHaveProperty('publico')
  })

  test('Pausar na simulação pausa o teste e explica', async () => {
    const ponte = criarTestarFixture()
    const pausar = vi.spyOn(ponte, 'pausar')
    render(<TestarIdeia pasta="p" nome="Ponto" ponte={ponte} />)
    fireEvent.click(await screen.findByRole('button', { name: '+ Novo teste' }))
    fireEvent.click(screen.getByRole('button', { name: 'Começar com 500 pessoas →' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Pausar' }))
    expect(await screen.findByText('Pausado por você.')).toBeTruthy()
    expect(pausar).toHaveBeenCalledWith('p', 2)
    expect(screen.getByRole('button', { name: 'Continuar' })).toBeTruthy()
  })
})

// Luiz, 18/12/2026 19h33: o ícone "Testar a ideia" do protótipo cai direto em "Quem vai testar" (sem a tela antes).
test('inicio="novo": abre direto em "Quem vai testar", mesmo com testes salvos', async () => {
  render(<TestarIdeia pasta="p" nome="Ponto" ponte={criarTestarFixture()} inicio="novo" />)
  expect(await screen.findByRole('heading', { name: /Quem vai testar o Ponto/ })).toBeInTheDocument()
})
