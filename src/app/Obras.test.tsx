import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { TemaProvider } from '../tema/tema'
import { Obras } from './Obras'
import { criarObrasFixture, type ObrasFixture } from './ponte-obras'

const montar = (o: ObrasFixture = criarObrasFixture(), extra: Partial<Parameters<typeof Obras>[0]> = {}) => {
  const onComecar = vi.fn(), onTrazer = vi.fn()
  render(<TemaProvider><Obras obras={o} onComecar={onComecar} onTrazer={onTrazer} {...extra} /></TemaProvider>)
  return { o, onComecar, onTrazer }
}
const clicar = (n: string | RegExp) => userEvent.click(screen.getByRole('button', { name: n }))

// Luiz (12/12/2026): o primeiro contato com o Atlas tinha botões e etapas demais ("gera mais dúvida do que direcionamento").
// A tela virou uma pergunta só, com o microfone grande pulsando; o resto ficou atrás de três links discretos.
describe('obra nova: uma pergunta só', () => {
  // Luiz (17/12/2026, grupo C; 18/12 05h19 esta primeira tela tinha ficado de fora): falar e escrever lado a lado, do mesmo tamanho.
  test('a tela é a pergunta com os dois jeitos lado a lado (falar e escrever); nada de cartões, prédio ou 5 etapas', () => {
    montar()
    expect(screen.getByRole('heading', { level: 1, name: 'O que você quer construir, Zé?' })).toBeInTheDocument()
    const mic = screen.getByRole('button', { name: 'Começar a falar' })
    expect(mic.className).toContain('at-obras__mic--pulsa')
    // Luiz (12/12/2026, 14h19): microfone um pouco menor, para a tela respirar.
    expect(mic.querySelector('svg')?.getAttribute('width')).toBe('48')
    expect(within(screen.getByRole('group', { name: 'Conte falando' })).getByRole('button', { name: 'Começar a falar' })).toBe(mic)
    expect(within(screen.getByRole('group', { name: 'Conte escrevendo' })).getByRole('button', { name: 'Começar a escrever' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Prefiro escrever' })).toBeNull()
    expect(screen.queryByText('NUMA CASA')).toBeNull()
    expect(screen.queryByRole('img', { name: /prédio subindo/ })).toBeNull()
    for (const antigo of ['Começar do zero →', 'Já tenho um protótipo', 'Já tenho um sistema', 'Abrir a pasta']) expect(screen.queryByRole('button', { name: antigo })).toBeNull()
  })

  test('tocar no microfone já começa a ouvir a ideia; "Conte escrevendo" abre a ideia para escrever', async () => {
    const { onComecar } = montar()
    await clicar('Começar a falar')
    expect(onComecar).toHaveBeenLastCalledWith('falar')
    await clicar('Começar a escrever')
    expect(onComecar).toHaveBeenLastCalledWith('escrever')
  })

  // Luiz (12/12/2026, 11h53): o roteiro fica do lado esquerdo já ANTES do toque, para a pessoa ler, pensar no que vai falar e
  // só então tocar no microfone. Uma instrução diz para que ele serve.
  test('o roteiro das 7 perguntas já fica ao lado, antes do toque, com a instrução de ler antes de falar', () => {
    montar()
    const roteiro = screen.getByRole('list', { name: 'Roteiro da conversa' })
    expect(within(roteiro).getAllByRole('listitem')).toHaveLength(7)
    expect(within(roteiro).getByText('Qual problema você resolve?')).toBeInTheDocument()
    expect(within(roteiro).getByText('O que dá trabalho hoje? O que você quer que fique fácil?')).toBeInTheDocument()
    expect(screen.getByText('ROTEIRO · 7 PERGUNTAS')).toBeInTheDocument()
    // Luiz (12/12/2026, 14h19): o texto aponta para o roteiro ("aqui do lado esquerdo") e esse trecho vai em verde limão.
    const instrucao = screen.getByText(/mostra o que contar\. Leia antes, pense no que vai contar e tente responder todas as perguntas\. Pode misturar os dois jeitos\./)
    const destaque = within(instrucao).getByText('O roteiro')
    expect(destaque.className).toContain('at-obras__lima')
    expect(destaque).toHaveTextContent('O roteiro aqui do lado esquerdo')
    // Em janela estreita o roteiro fica embaixo: o texto acompanha (trocado por CSS).
    expect(within(destaque).getByText('aqui do lado esquerdo').className).toContain('at-obras__so-largo')
    expect(within(destaque).getByText('aqui embaixo').className).toContain('at-obras__so-estreito')
    // O roteiro vem antes do microfone na tela (lado esquerdo).
    const mic = screen.getByRole('button', { name: 'Começar a falar' })
    expect(roteiro.compareDocumentPosition(mic) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  test('com o roteiro à vista, o rodapé fica só com dois links: o que já tem pronto e como funciona', () => {
    montar()
    const rodape = screen.getByRole('navigation', { name: 'Outros caminhos' })
    expect(within(rodape).getAllByRole('button').map((b) => b.textContent)).toEqual([
      'Já tem algo pronto? Trazer protótipo, sistema ou planilha', 'Como funciona? (1 minuto)',
    ])
    expect(screen.queryByRole('button', { name: /Ver o roteiro/ })).toBeNull()
  })
})

describe('já tem algo pronto: uma tela só para protótipo, sistema e planilha', () => {
  test('o mesmo link abre "O que você já tem?" com as opções que este computador oferece', async () => {
    const onTrazerSistema = vi.fn(), onPlanilha = vi.fn()
    const { onTrazer } = montar(criarObrasFixture(), { onTrazerSistema, onPlanilha })
    await clicar(/Já tem algo pronto/)
    expect(screen.getByRole('heading', { level: 1, name: 'O que você já tem?' })).toBeInTheDocument()
    expect(screen.getByText('O Atlas continua de onde você parou.')).toBeInTheDocument()
    await clicar(/^Um protótipo/)
    expect(onTrazer).toHaveBeenCalledTimes(1)
    await clicar(/^Um sistema/)
    expect(onTrazerSistema).toHaveBeenCalledTimes(1)
    await clicar(/^Uma planilha/)
    expect(onPlanilha).toHaveBeenCalledTimes(1)
  })

  test('sem sistema, planilha ou recebimento ligados, só o protótipo aparece; Voltar volta à pergunta', async () => {
    montar()
    await clicar(/Já tem algo pronto/)
    expect(screen.queryByRole('button', { name: /^Um sistema/ })).toBeNull()
    expect(screen.queryByRole('button', { name: /^Uma planilha/ })).toBeNull()
    expect(screen.queryByRole('button', { name: /^Uma obra que me mandaram/ })).toBeNull()
    await clicar('← Voltar')
    expect(screen.getByRole('heading', { name: 'O que você quer construir, Zé?' })).toBeInTheDocument()
  })

  // Luiz (03/12/2026): o Elias recebe a obra que o Luiz mandou e continua no Atlas dele.
  test('"Uma obra que me mandaram" traz a obra e avisa que ela está no Canteiro', async () => {
    const o = { ...criarObrasFixture(), receber: vi.fn(async () => ({ pasta: 'academia-do-ze', nome: 'Academia do Zé', arquivos: 12 })) }
    const onVerCanteiro = vi.fn()
    montar(o, { onVerCanteiro })
    await clicar(/Já tem algo pronto/)
    await clicar(/^Uma obra que me mandaram/)
    expect(o.receber).toHaveBeenCalledTimes(1)
    expect(await screen.findByRole('status', { name: 'Obra recebida' })).toHaveTextContent('Academia do Zé chegou')
    await clicar('Abrir no Canteiro')
    expect(onVerCanteiro).toHaveBeenCalledTimes(1)
  })

  test('arquivo que não é de obra do Atlas: explica em palavras simples', async () => {
    const o = { ...criarObrasFixture(), receber: vi.fn(async () => { throw new Error('pacote-invalido') }) }
    montar(o)
    await clicar(/Já tem algo pronto/)
    await clicar(/^Uma obra que me mandaram/)
    expect(await screen.findByRole('alert')).toHaveTextContent(/não é uma obra do Atlas/)
  })
})

describe('como funciona: a comparação com a casa fica a um toque', () => {
  test('mostra a casa em cinco etapas, o prédio e onde as obras ficam guardadas', async () => {
    const { o } = montar()
    await clicar(/Como funciona/)
    expect(screen.getByRole('heading', { level: 1, name: 'Fazer um sistema é igual construir uma casa.' })).toBeInTheDocument()
    expect(screen.getAllByText('NUMA CASA')).toHaveLength(5)
    expect(screen.getAllByText('NO ATLAS')).toHaveLength(5)
    expect(screen.getByRole('img', { name: /prédio subindo/ })).toBeInTheDocument()
    expect(screen.queryByText(/IDEIAS PARA BARBEARIAS/)).toBeNull()
    await clicar('Abrir a pasta')
    expect(o.aberturas).toBe(1)
  })

  test('de lá, "Contar a minha ideia" volta para a pergunta', async () => {
    montar()
    await clicar(/Como funciona/)
    await clicar('← Contar a minha ideia')
    expect(screen.getByRole('button', { name: 'Começar a falar' })).toBeInTheDocument()
  })
})
