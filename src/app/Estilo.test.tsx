import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { TemaProvider } from '../tema/tema'
import { Estilo } from './Estilo'
import { ContextoPlano } from './plano-no-menu'
import { ContextoConectarClaude } from './conectar-claude'
import { criarEstiloFixture, type EstiloFixture } from './ponte-estilo'

// As referências e os 3 estilos ficaram como o caminho de um Atlas sem a criação do jeito 11 (16/12/2026): é esse caminho que
// estes testes cobrem. Com ela, "Nenhum me agradou" abre a pergunta do jeito novo (EscolherJeito.test.tsx).
const fixtureAntiga = (): EstiloFixture => { const e = criarEstiloFixture(); delete e.novoJeito; return e }
import { criarArquivosFixture, type ArquivosFixture } from './ponte-arquivos'

const OBRA = { nome: 'Agenda da Barbearia do Zé', pasta: 'agenda-da-barbearia-do-ze' }

const montar = (arquivos: ArquivosFixture = criarArquivosFixture()) => {
  const onVoltar = vi.fn()
  render(<TemaProvider><Estilo obra={OBRA} arquivos={arquivos} estilo={fixtureAntiga()} onVoltar={onVoltar} /></TemaProvider>)
  return { arquivos, onVoltar }
}
// Luiz (12/12/2026): a etapa abre nos 10 jeitos de usar (EscolherJeito.test.tsx). As referências e os 3 estilos ficam
// atrás do "Nenhum me agradou": é de lá que estes testes partem.
const porReferencia = async () => userEvent.click(await screen.findByRole('button', { name: /^Nenhum me agradou/ }))
const clicar = (n: string | RegExp) => userEvent.click(screen.getByRole('button', { name: n }))
/** Escreve as referências no 1º cartão e dá Enter. */
const responder = async (txt: string) => {
  await userEvent.type(screen.getByRole('textbox', { name: 'Sites ou apps que você acha bonitos' }), `${txt}{Enter}`)
}
const colar = responder

// Luiz (29/11/2026, 14:48): opção A do quadro, 3 cartões em sequência. O cartão da vez acende; o seguinte vem depois.
test('três cartões em sequência: do que você gosta, o que o cliente sente, escolha o estilo', async () => {
  montar()
  await porReferencia()
  expect(screen.getByRole('heading', { name: 'Que visual combina com a sua barbearia?' })).toBeInTheDocument()
  const gosta = screen.getByRole('region', { name: 'Do que você gosta' })
  expect(gosta).toHaveClass('at-estilo__passo--vez')
  expect(gosta).toHaveTextContent('Só o nome já basta')
  expect(screen.getByRole('region', { name: 'O que o cliente sente' })).toHaveClass('at-estilo__passo--depois')
  expect(screen.getByRole('region', { name: 'Escolha o estilo' })).toBeInTheDocument()
  expect(screen.getByText(/OBRA · AGENDA DA BARBEARIA DO ZÉ/)).toBeInTheDocument()
  // Luiz (29/11/2026, 15:20): aqui não tem microfone; digita, dá Enter e a referência cai como etiqueta embaixo.
  expect(within(gosta).queryByRole('button', { name: 'Falar' })).toBeNull()
  expect(within(gosta).queryByRole('button', { name: 'Anotar' })).toBeNull()
  expect(screen.getByRole('button', { name: 'Mandar print' })).toBeInTheDocument()
  expect(screen.queryByText(/cara/)).toBeNull()
})

test('a pessoa fala só os nomes: o Atlas separa as marcas e mostra o que entendeu; depois acende o cartão do sentimento', async () => {
  montar()
  await porReferencia()
  await responder('Eu gosto da loja da Apple, da Simpla e do Airbnb')
  const lista = screen.getByRole('list', { name: 'Referências que o Atlas entendeu' })
  expect(within(lista).getAllByRole('listitem').map((li) => li.textContent)).toEqual([expect.stringMatching(/Apple.*apple\.com/), expect.stringMatching(/Simpla/), expect.stringMatching(/Airbnb.*airbnb\.com\.br/)])
  expect(screen.getByRole('region', { name: 'O que o cliente sente' })).toHaveClass('at-estilo__passo--vez')
  expect(screen.getByRole('region', { name: 'Do que você gosta' })).toHaveClass('at-estilo__passo--feito')
  await clicar('Tirar Simpla')
  expect(within(lista).getAllByRole('listitem')).toHaveLength(2)
})

test('link colado vira referência (aceita só o endereço do site) e dá para tirar', async () => {
  montar()
  await porReferencia()
  await colar('aesop.com')
  expect(within(screen.getByRole('list', { name: 'Referências que o Atlas entendeu' })).getByText('aesop.com')).toBeInTheDocument()
  await clicar('Tirar aesop.com')
  expect(screen.queryByRole('list', { name: 'Referências que o Atlas entendeu' })).toBeNull()
})

test('print entra pelo port de arquivos e é guardado na subpasta da obra', async () => {
  const { arquivos } = montar()
  await porReferencia()
  arquivos.fila.push({ nome: 'Print do Nubank.PNG', tamanho: 5000 })
  await clicar('Mandar print')
  expect(await screen.findByText('Print: print-do-nubank.png')).toBeInTheDocument()
  expect(arquivos.guardados).toEqual(['C:\\Users\\Zé\\Atlas\\Obras\\agenda-da-barbearia-do-ze\\estilo\\referencias\\print-do-nubank.png'])
})

test('arquivo que não é imagem recebe recado calmo e não é guardado', async () => {
  const { arquivos } = montar()
  await porReferencia()
  arquivos.fila.push({ nome: 'virus.exe', tamanho: 10 })
  await clicar('Mandar print')
  expect(await screen.findByRole('alert')).toHaveTextContent('não consigo ler')
  expect(arquivos.guardados).toEqual([])
})

test('cada Enter vira uma etiqueta embaixo, com x para tirar; cabem várias (até 8)', async () => {
  montar()
  await porReferencia()
  await colar('Apple')
  await colar('Airbnb')
  const lista = screen.getByRole('list', { name: 'Referências que o Atlas entendeu' })
  expect(within(lista).getAllByRole('listitem')).toHaveLength(2)
  expect(screen.getByRole('textbox', { name: 'Sites ou apps que você acha bonitos' })).toHaveValue('')
  await colar('Nubank, Simpla, Aesop, Netflix, Spotify, Uber, Google')
  expect(within(lista).getAllByRole('listitem')).toHaveLength(8)
  expect(screen.getByRole('alert')).toHaveTextContent('Oito referências já bastam')
})

// Luiz (29/11/2026, 15:22): o campo do sentimento fica logo abaixo da pergunta; digita, Enter e vira mais um item, já marcado,
// junto dos que vêm prontos. Sem microfone aqui.
test('sentimentos: toca nos prontos ou escreve um seu, dá Enter e ele entra na lista já marcado', async () => {
  const est = fixtureAntiga()
  render(<TemaProvider><Estilo obra={OBRA} arquivos={criarArquivosFixture()} estilo={est} onVoltar={() => {}} /></TemaProvider>)
  await porReferencia()
  await colar('aesop.com')
  const sente = screen.getByRole('region', { name: 'O que o cliente sente' })
  expect(sente).toHaveTextContent('Toque em um ou mais itens, ou escreva o que você deseja')
  expect(within(sente).queryByRole('button', { name: 'Falar' })).toBeNull()
  await clicar('Confiança')
  expect(screen.getByRole('button', { name: 'Confiança' })).toHaveAttribute('aria-pressed', 'true')
  await clicar('Confiança')
  expect(screen.getByRole('button', { name: 'Confiança' })).toHaveAttribute('aria-pressed', 'false')
  expect(screen.queryByRole('button', { name: 'Mostrar 3 estilos' })).toBeNull()
  const campo = within(sente).getByRole('textbox', { name: 'Escreva o que você deseja' })
  await userEvent.type(campo, 'Tecnologia{Enter}')
  expect(campo).toHaveValue('')
  expect(screen.getByRole('button', { name: 'Tecnologia' })).toHaveAttribute('aria-pressed', 'true')
  await clicar('Mostrar 3 estilos')
  expect(est.pedidos[0].sentimentos).toEqual(['Tecnologia'])
})

// Luiz (29/11/2026): sem "← Voltar"; volta-se pela faixa das etapas.
test('não tem botão de voltar antes de escolher', async () => {
  montar()
  await porReferencia()
  expect(screen.queryByRole('button', { name: /Voltar/ })).toBeNull()
})

describe('3 estilos e design system', () => {
  const montarCompleto = (est: EstiloFixture = fixtureAntiga()) => {
    const arquivos = criarArquivosFixture()
    const onConcluir = vi.fn()
    render(<TemaProvider><Estilo obra={OBRA} arquivos={arquivos} estilo={est} onVoltar={() => {}} onConcluir={onConcluir} /></TemaProvider>)
    return { est, arquivos, onConcluir }
  }
  const preencher = async () => {
    await colar('aesop.com, nubank.com.br')
    await clicar('Confiança')
    await clicar('Tradição')
  }

  // Luiz (29/11/2026): o botão só aparece depois da conversa (referência e sentimento); antes, o que pisca é onde responder.
  test('"Mostrar 3 estilos" só aparece com referência e sentimento; antes, pisca o lugar de responder', async () => {
    const { est } = montarCompleto()
    await porReferencia()
    expect(screen.queryByRole('button', { name: 'Mostrar 3 estilos' })).toBeNull()
    expect(document.querySelector('.at-estilo__digita')).toHaveClass('at-estilo__chama')
    await colar('aesop.com')
    expect(screen.queryByRole('button', { name: 'Mostrar 3 estilos' })).toBeNull()
    expect(document.querySelector('.at-estilo__digita')).not.toHaveClass('at-estilo__chama')
    expect(screen.getByRole('group', { name: 'O que o cliente deve sentir' })).toHaveClass('at-estilo__chama')
    await clicar('Confiança')
    expect(screen.getByRole('button', { name: 'Mostrar 3 estilos' })).toHaveClass('at-estilo__chama')
    expect(est.pedidos).toHaveLength(0)
  })

  // Luiz (29/11/2026): ver as cores numa tela de verdade do sistema, não em caixinhas.
  test('cada estilo mostra a tela inicial do próprio sistema com as cores dele', async () => {
    montarCompleto()
    await porReferencia()
    await preencher()
    await clicar('Mostrar 3 estilos')
    await screen.findAllByRole('radio')
    const vitrine = screen.getByRole('region', { name: /Como fica o estilo/ })
    expect(within(vitrine).getByLabelText('Tela de marcar horário neste estilo')).toHaveTextContent('Confirmar')
    const tela = within(vitrine).getByLabelText('Tela inicial do sistema neste estilo')
    expect(tela).toHaveTextContent('Barbearia do Zé')
    expect(tela).toHaveTextContent('Próximo horário')
    expect(tela).toHaveTextContent('Corte de cabelo')
    expect(tela).toHaveTextContent('Marcar horário')
    expect(tela).toHaveTextContent('Agenda')
  })

  test('enquanto monta os estilos, um pincel pinta a tela do sistema; quando chegam, os 3 aparecem', async () => {
    let soltar: () => void = () => {}
    const base = fixtureAntiga()
    const est = { ...base, propor: (e: Parameters<typeof base.propor>[0], p: string) => new Promise<Awaited<ReturnType<typeof base.propor>>>((ok) => { soltar = () => void base.propor(e, p).then(ok) }) }
    montarCompleto(est as EstiloFixture)
    await porReferencia()
    await preencher()
    await clicar('Mostrar 3 estilos')
    const atelie = screen.getByRole('img', { name: /pincel/i })
    expect(atelie).toBeInTheDocument()
    expect(screen.getByRole('status', { name: 'O que o pintor está fazendo' })).toHaveTextContent(/cores|letras|botões|acabamento/)
    soltar()
    expect(await screen.findAllByRole('radio')).toHaveLength(3)
    expect(screen.queryByRole('img', { name: /pincel/i })).toBeNull()
  })

  test('propõe 3 estilos pela porta e o escolhido vira o design-system.md na pasta da obra', async () => {
    const { est, onConcluir } = montarCompleto()
    await porReferencia()
    await preencher()
    await clicar('Mostrar 3 estilos')
    expect(est.pedidos[0].sentimentos).toEqual(['Confiança', 'Tradição'])
    expect(est.pedidos[0].referencias.map((r) => r.tipo)).toEqual(['link', 'link'])
    expect(await screen.findAllByRole('radio')).toHaveLength(3)
    await userEvent.click(screen.getByRole('radio', { name: /Navalha/ }))
    await clicar('Usar "Navalha" e desenhar as telas →')
    // Luiz (18/12/2026 05h38): guardou, já segue. Sem tela de "guardado!" no meio.
    await waitFor(() => expect(onConcluir).toHaveBeenCalled())
    expect(est.escritos).toHaveLength(1)
    expect(est.escritos[0].caminho).toBe(['C:', 'Users', 'Zé', 'Atlas', 'Obras', 'agenda-da-barbearia-do-ze', 'design-system.md'].join(String.fromCharCode(92)))
    expect(est.escritos[0].texto).toContain('Estilo: Navalha')
    expect(est.escritos[0].texto).toContain('- Confiança')
    expect(est.escritos[0].texto).toContain('- Tradição')
    expect(screen.queryByText('Estilo "Navalha" guardado!')).toBeNull()
  })

  test('sem quem siga adiante (sem onConcluir), depois de guardar dá para voltar à escolha dos 3 estilos', async () => {
    const onVoltar = vi.fn()
    render(<TemaProvider><Estilo obra={OBRA} arquivos={criarArquivosFixture()} estilo={fixtureAntiga()} onVoltar={onVoltar} /></TemaProvider>)
    await porReferencia()
    await preencher()
    await clicar('Mostrar 3 estilos')
    await userEvent.click((await screen.findAllByRole('radio'))[0])
    await userEvent.click(screen.getByRole('button', { name: /e desenhar as telas →/ }))
    await screen.findByText(/guardado!/)
    await clicar('← Escolher outro estilo')
    expect(onVoltar).not.toHaveBeenCalled()
    expect(screen.getAllByRole('radio')).toHaveLength(3)
    expect(screen.queryByText(/guardado!/)).toBeNull()
  })

  test('falha do Claude não perde as referências e mostra recado calmo', async () => {
    const { est } = montarCompleto({ ...fixtureAntiga(), propor: async () => { throw new Error('x') } })
    await porReferencia()
    expect(est).toBeTruthy()
    await preencher()
    await clicar('Mostrar 3 estilos')
    expect(await screen.findByRole('alert')).toHaveTextContent('Suas referências continuam aqui')
    expect(within(screen.getByRole('list', { name: 'Referências que o Atlas entendeu' })).getByText('aesop.com')).toBeInTheDocument()
  })
})

test('sem WebGL (computador antigo ou teste) o pincel cai no desenho em SVG', async () => {
  const { temWebGL } = await import('./Pintor')
  expect(temWebGL()).toBe(false)
})

describe('Claude não conectado neste computador', () => {
  // Guilherme, 23/11/2026: a tela de conexão dizia "Conectado · plano Pro", o menu ainda mostrava a leitura velha "Não conectado"
  // e a tela de estilo bloqueava sem nem chamar o Claude. Quem decide é o Claude de verdade, não o cartão do menu.
  test('menu ainda com a leitura velha "Não conectado": chama o Claude mesmo assim e mostra os estilos', async () => {
    const est = fixtureAntiga()
    render(<TemaProvider><ContextoPlano.Provider value={{ valor: 'Não conectado', sub: 'Conecte o Claude para construir' }}>
      <Estilo obra={OBRA} arquivos={criarArquivosFixture()} estilo={est} onVoltar={() => {}} />
    </ContextoPlano.Provider></TemaProvider>)
    await porReferencia()
    await colar('aesop.com')
    await clicar('Confiança')
    await clicar('Mostrar 3 estilos')
    expect(est.pedidos).toHaveLength(1)
    expect(screen.queryByText(/ainda não está conectado/)).toBeNull()
  })

  test('o Claude responde que não está logado: explica o motivo e leva direto para conectar', async () => {
    const est = fixtureAntiga()
    est.propor = async () => { throw new Error('claude-nao-logado') }
    const conectar = vi.fn()
    render(<TemaProvider><ContextoConectarClaude.Provider value={conectar}>
      <Estilo obra={OBRA} arquivos={criarArquivosFixture()} estilo={est} onVoltar={() => {}} />
    </ContextoConectarClaude.Provider></TemaProvider>)
    await porReferencia()
    await colar('aesop.com')
    await clicar('Confiança')
    await clicar('Mostrar 3 estilos')
    expect(await screen.findByRole('alert')).toHaveTextContent('O Claude ainda não está conectado neste computador')
    await clicar('Conectar o Claude agora')
    expect(conectar).toHaveBeenCalled()
  })

  test('o botão "Usar … e desenhar as telas" só aparece depois que os 3 estilos chegam', async () => {
    montar()
    await porReferencia()
    expect(screen.queryByRole('button', { name: /e desenhar as telas/ })).toBeNull()
  })
})

describe('os 10 jeitos de usar vêm na frente', () => {
  const abrir = () => {
    const est = fixtureAntiga(), onConcluir = vi.fn()
    render(<TemaProvider><Estilo obra={OBRA} arquivos={criarArquivosFixture()} estilo={est} onVoltar={() => {}} onConcluir={onConcluir} /></TemaProvider>)
    return { est, onConcluir }
  }

  test('a etapa abre perguntando "Como o seu sistema vai parecer?" e mostra os jeitos, sem pedir referência antes', async () => {
    abrir()
    expect(screen.getByRole('heading', { name: 'Como o seu sistema vai parecer?' })).toBeInTheDocument()
    expect(await screen.findByRole('article', { name: 'Vitrine' })).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Do que você gosta' })).toBeNull()
    expect(screen.getByRole('button', { name: /tenho a minha identidade visual/i })).toBeInTheDocument()
  })

  test('escolher um jeito guarda o visual e segue para o nome sem passar pelos 3 estilos', async () => {
    const { est, onConcluir } = abrir()
    await screen.findByRole('article', { name: 'Vitrine' })
    await clicar('Quero este')
    await waitFor(() => expect(onConcluir).toHaveBeenCalled())
    expect(est.pedidos).toHaveLength(0)
    expect(screen.queryByText('Estilo "Vitrine" guardado!')).toBeNull()
    expect(onConcluir).toHaveBeenCalledWith(expect.objectContaining({ estilo: expect.objectContaining({ nome: 'Vitrine' }) }))
  })

  test('do caminho da referência dá para voltar aos 10 jeitos', async () => {
    abrir()
    await porReferencia()
    expect(screen.getByRole('heading', { name: 'Que visual combina com a sua barbearia?' })).toBeInTheDocument()
    await clicar('← Ver os 10 jeitos de novo')
    expect(await screen.findByRole('article', { name: 'Vitrine' })).toBeInTheDocument()
  })
})
