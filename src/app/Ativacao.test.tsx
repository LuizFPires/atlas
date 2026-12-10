import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { TemaProvider } from '../tema/tema'
import { Ativacao, DICAS, falaParaCodigo, type AtivacaoTela } from './Ativacao'

const api = (o: Partial<AtivacaoTela> = {}): AtivacaoTela => ({
  pedirCodigo: vi.fn(async () => ({ ok: true }) as const),
  confirmar: vi.fn(async () => ({ ok: true, nome: 'Zé' }) as const),
  ...o,
})
const montar = (a: AtivacaoTela, p: Partial<React.ComponentProps<typeof Ativacao>> = {}) => {
  const onContinuar = vi.fn()
  render(<TemaProvider><Ativacao api={a} computador="DESKTOP-ZE · Windows 11" onContinuar={onContinuar} {...p} /></TemaProvider>)
  return onContinuar
}

test('e-mail da compra tem microfone e leva ao código de 6 números', async () => {
  const a = api()
  montar(a)
  expect(screen.getByRole('button', { name: 'Falar' })).toBeInTheDocument()
  await userEvent.type(screen.getByLabelText(/E-mail da compra/), 'ze@barbeariadoze.com.br')
  await userEvent.click(screen.getByRole('button', { name: 'Receber o código' }))
  expect(a.pedirCodigo).toHaveBeenCalledWith('ze@barbeariadoze.com.br')
  expect(await screen.findByRole('heading', { name: 'Confirme que é você' })).toBeInTheDocument()
  expect(screen.getByText(/código de 6 números para/)).toHaveTextContent('ze@barbeariadoze.com.br')
  expect(screen.getByText(/Não achou o e-mail\? Olhe também nas abas Promoções e Atualizações do Gmail e na caixa de spam/)).toBeInTheDocument()
  expect(screen.getByText('Este computador vai ficar com a sua licença')).toBeInTheDocument()
  expect(screen.getByText(/DESKTOP-ZE · Windows 11/)).toBeInTheDocument()
})

test('só confirma com 6 números; depois mostra as 3 coisas e o Continuar', async () => {
  const a = api()
  const onContinuar = montar(a, { faseInicial: 'codigo', emailInicial: 'ze@x.com.br' })
  const botao = screen.getByRole('button', { name: 'Confirmar e instalar' })
  expect(botao).toBeDisabled()
  await userEvent.type(screen.getByLabelText('Código de 6 números'), '482071')
  await userEvent.click(botao)
  expect(a.confirmar).toHaveBeenCalledWith('ze@x.com.br', '482071')
  expect(await screen.findByRole('heading', { name: /Enquanto instala, 3 coisas para saber, Zé\./ })).toBeInTheDocument()
  for (const d of DICAS) expect(screen.getByText(d.titulo)).toBeInTheDocument()
  expect(screen.getByText(/Atlas\\Obras/)).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: /Continuar/ }))
  expect(onContinuar).toHaveBeenCalled()
})

test('código errado mostra o recado e fica na tela do código', async () => {
  montar(api({ confirmar: vi.fn(async () => ({ ok: false, mensagem: 'Código incorreto ou vencido. Peça um novo.' }) as const) }), { faseInicial: 'codigo', emailInicial: 'ze@x.com.br' })
  await userEvent.type(screen.getByLabelText('Código de 6 números'), '000000')
  await userEvent.click(screen.getByRole('button', { name: 'Confirmar e instalar' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('Código incorreto')
  expect(screen.getByRole('heading', { name: 'Confirme que é você' })).toBeInTheDocument()
})

test('reenviar código pede de novo', async () => {
  const a = api()
  montar(a, { faseInicial: 'codigo', emailInicial: 'ze@x.com.br' })
  await userEvent.click(screen.getByRole('button', { name: 'Reenviar código' }))
  await waitFor(() => expect(a.pedirCodigo).toHaveBeenCalledWith('ze@x.com.br'))
  expect(await screen.findByRole('status')).toHaveTextContent('código novo')
})

test('a barra de instalação mostra o progresso vindo do instalador', () => {
  montar(api(), { faseInicial: 'instalando', progresso: { percentual: 78, restante: 'faltam ~2 min' } })
  expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '78')
  expect(screen.getByText('faltam ~2 min')).toBeInTheDocument()
})

test('os 6 passos do painel e o passo atual', () => {
  montar(api())
  expect(screen.getAllByRole('listitem')).toHaveLength(6)
  expect(screen.getByText('Confirmar e-mail').closest('li')).toHaveAttribute('aria-current', 'step')
})

test('falaParaCodigo entende números falados', () => {
  expect(falaParaCodigo('quatro oito dois zero sete um')).toBe('482071')
  expect(falaParaCodigo('482 071')).toBe('482071')
})

test('com o link do e-mail: manda o código sozinho e já abre a tela do código, sem pedir o e-mail', async () => {
  const a = api({ pedirCodigoPeloLink: vi.fn(async () => ({ ok: true, emailMascarado: 'a***@gmail.com' }) as const) })
  montar(a)
  expect(await screen.findByRole('heading', { name: 'Confirme que é você' })).toBeInTheDocument()
  expect(screen.getByText(/código de 6 números para/)).toHaveTextContent('a***@gmail.com')
  expect(a.pedirCodigo).not.toHaveBeenCalled()
  await userEvent.type(screen.getByLabelText('Código de 6 números'), '123456')
  await userEvent.click(screen.getByRole('button', { name: /Confirmar/ }))
  await waitFor(() => expect(a.confirmar).toHaveBeenCalledWith('', '123456'))
})

test('com o link: reenviar pede pelo link; se o link falhar, volta a pedir o e-mail com o recado', async () => {
  const pelo = vi.fn(async () => ({ ok: true, emailMascarado: 'a***@gmail.com' }) as const)
  const a = api({ pedirCodigoPeloLink: pelo })
  montar(a)
  await screen.findByRole('heading', { name: 'Confirme que é você' })
  await userEvent.click(screen.getByRole('button', { name: 'Reenviar código' }))
  await waitFor(() => expect(pelo).toHaveBeenCalledTimes(2))
  expect(a.pedirCodigo).not.toHaveBeenCalled()
})

test('com o link vencido: fica na tela do e-mail, com o recado do servidor', async () => {
  const a = api({ pedirCodigoPeloLink: vi.fn(async () => ({ ok: false, mensagem: 'Esse link venceu. Peça outro.' }) as const) })
  montar(a)
  expect(await screen.findByRole('alert')).toHaveTextContent('Esse link venceu.')
  expect(screen.getByRole('heading', { name: 'Vamos ativar o seu Atlas' })).toBeInTheDocument()
})

// ---- M47: primeiro uso no Mac (M5Preparando) ---------------------------------------------------------------------------------
const passo = (id: string, nome: string, estado: 'fila' | 'agora' | 'esperando-voce' | 'pronto' | 'erro', txt = 'x', dica?: string) => ({ id, nome, txt, estado, ...(dica ? { dica } : {}) })

test('Mac: cada passo de verdade, o pedido da Apple explicado e o Continuar só quando tudo ficou pronto', async () => {
  const onContinuar = montar(api(), { faseInicial: 'instalando', computador: 'MacBook Air do Zé · macOS', preparo: { percentual: 20, pronto: false, passos: [
    passo('node', 'Motor do Atlas (Node)', 'pronto'), passo('git', 'Ferramentas da Apple (Git)', 'esperando-voce', 'A Apple está pedindo permissão: clique em Instalar e depois em Concordar.'),
    passo('gh', 'GitHub', 'fila'), passo('claude', 'Claude Code (oficial)', 'fila'), passo('obras', 'Pasta das obras', 'fila'),
  ] } })
  expect(screen.getByRole('progressbar', { name: 'Preparando o seu Mac' })).toHaveAttribute('aria-valuenow', '20')
  expect(screen.getByText(/clique em Instalar/)).toBeInTheDocument()
  expect(screen.getByText('ESPERANDO VOCÊ')).toBeInTheDocument()
  expect(screen.getByText(/deixe a tampa aberta e o carregador ligado/)).toBeInTheDocument()
  expect(screen.queryByText(/Enquanto instala, 3 coisas/)).toBeNull()
  expect(screen.getByRole('button', { name: 'Preparando…' })).toBeDisabled()
  expect(onContinuar).not.toHaveBeenCalled()
})

test('Mac: deu erro num passo, o recado diz o que fazer e "Tentar de novo" recomeça de onde parou', async () => {
  const tentar = vi.fn()
  montar(api(), { faseInicial: 'instalando', onTentarPreparo: tentar, preparo: { percentual: 0, pronto: false, passos: [passo('node', 'Motor do Atlas (Node)', 'erro', 'x', 'Não consegui baixar agora. Confira a internet e toque em "Tentar de novo".')] } })
  expect(screen.getByText(/Confira a internet/)).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }))
  expect(tentar).toHaveBeenCalled()
})

test('Mac: tudo pronto, segue para conectar o Claude', async () => {
  const onContinuar = montar(api(), { faseInicial: 'instalando', preparo: { percentual: 100, pronto: true, passos: [passo('node', 'Motor do Atlas (Node)', 'pronto')] } })
  await userEvent.click(await screen.findByRole('button', { name: /Continuar/ })) // a voz (fora do app instalado) fica pronta na hora
  expect(onContinuar).toHaveBeenCalled()
})

// ---- M31: ativação em inglês (licença comprada em dólar / computador em inglês) ------------------------------------------
describe('ativação em inglês (M31)', () => {
  test('tela do e-mail e passos da lateral em inglês, sem português', async () => {
    const { ProvedorIdioma } = await import('../i18n/app')
    const api = { pedirCodigo: vi.fn(async () => ({ ok: true as const })), confirmar: vi.fn(async () => ({ ok: true as const, nome: 'John' })) }
    const { container } = render(<ProvedorIdioma value="en"><Ativacao api={api} computador="JOHN-PC · Windows 11" onContinuar={() => {}} /></ProvedorIdioma>)
    expect(screen.getByRole('heading', { name: 'Let’s activate your Atlas' })).toBeInTheDocument()
    expect(screen.getByText('Connect Claude')).toBeInTheDocument()
    expect(container.textContent).not.toMatch(/[ãõçáéíóúâêô]/)
  })
  test('o código falado em inglês vira números', async () => {
    const { falaParaCodigo } = await import('./Ativacao')
    expect(falaParaCodigo('four eight two oh seven one')).toBe('482071')
  })
})

// Luiz no Mac do irmão (28/11/2026): abriu o Atlas direto, sem o "bilhete" do link do e-mail; a tela pediu e-mail, mandou o
// código e só no fim disse "Falta liberar este computador". Sem o bilhete, esse caminho nunca dá certo: a tela já explica.
describe('sem o bilhete do link do e-mail', () => {
  test('Mac: não pede e-mail nem manda código; explica o botão "Já arrastei: abrir o Atlas"', () => {
    const a = api({ semBilhete: true })
    montar(a, { plataforma: 'mac' })
    expect(screen.getByRole('heading', { name: 'Clique no botão do e-mail' })).toBeInTheDocument()
    expect(screen.getByText(/Já arrastei: abrir o Atlas/)).toBeInTheDocument()
    expect(screen.queryByLabelText(/E-mail da compra/)).toBeNull()
    expect(a.pedirCodigo).not.toHaveBeenCalled()
  })

  test('dá para colar o link do e-mail; o que não é link mostra o erro', async () => {
    const onColarLink = vi.fn((t: string) => t.includes('?t='))
    montar(api({ semBilhete: true }), { plataforma: 'mac', onColarLink })
    expect(screen.getAllByText(/Instalar o Atlas neste computador/).length).toBeGreaterThan(0)
    await userEvent.click(screen.getByText('O navegador não abriu o Atlas?'))
    await userEvent.type(screen.getByLabelText('Endereço copiado do botão do e-mail'), 'oi')
    await userEvent.click(screen.getByRole('button', { name: 'Usar este endereço' }))
    expect(screen.getByRole('alert')).toHaveTextContent(/Isso não é o endereço do botão do e-mail/)
    await userEvent.clear(screen.getByLabelText('Endereço copiado do botão do e-mail'))
    await userEvent.type(screen.getByLabelText('Endereço copiado do botão do e-mail'), 'https://atlas-ia.app.br/instalar?t=abc')
    await userEvent.click(screen.getByRole('button', { name: 'Usar este endereço' }))
    expect(onColarLink).toHaveBeenLastCalledWith('https://atlas-ia.app.br/instalar?t=abc')
    expect(screen.queryByRole('alert')).toBeNull()
  })

  test('Windows: explica "Liberar o Atlas neste computador"', () => {
    montar(api({ semBilhete: true }), { plataforma: 'windows' })
    expect(screen.getByText(/Liberar o Atlas neste computador/)).toBeInTheDocument()
  })

  test('quando o bilhete chega (a pessoa clicou na página), o código vai sozinho', async () => {
    const semB = api({ semBilhete: true })
    const comB = api({ pedirCodigoPeloLink: vi.fn(async () => ({ ok: true, emailMascarado: 'l•••@2liv.com.br' }) as const) })
    const { rerender } = render(<TemaProvider><Ativacao api={semB} computador="Mac" onContinuar={() => {}} plataforma="mac" /></TemaProvider>)
    rerender(<TemaProvider><Ativacao api={comB} computador="Mac" onContinuar={() => {}} plataforma="mac" /></TemaProvider>)
    expect(await screen.findByRole('heading', { name: 'Confirme que é você' })).toBeInTheDocument()
    expect(screen.getByText(/l•••@2liv.com.br/)).toBeInTheDocument()
  })
})

// Elias (02/12/2026): no Windows, o Atlas também termina a preparação do computador (o que o instalador não fez).
test('Windows: a mesma preparação passo a passo, falando de "computador", e "Tentar de novo" quando um passo não deu', async () => {
  montar(api(), { faseInicial: 'instalando', computador: 'PC do Elias · Windows', plataforma: 'windows', preparo: { percentual: 20, pronto: false, passos: [
    passo('node', 'Motor do Atlas (Node)', 'pronto'), passo('git', 'Git', 'erro', 'x', 'Não consegui baixar agora. Confira a internet e toque em "Tentar de novo".'),
    passo('gh', 'GitHub', 'fila'), passo('claude', 'Claude Code (oficial)', 'fila'), passo('obras', 'Pasta das obras', 'fila'),
  ] } })
  expect(screen.getByRole('progressbar', { name: 'Preparando o seu computador' })).toBeInTheDocument()
  expect(screen.queryByText(/Mac/)).toBeNull()
  expect(screen.getByText(/Confira a internet/)).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Tentar de novo' })).toBeInTheDocument()
})

// Luiz (10/12/2026 10h30, vídeo): no "Clique no botão do e-mail", procurou no site onde entrar na conta e não achou.
test('e-mail perdido: botão que abre direto a página da conta no site', () => {
  montar(api({ semBilhete: true }), { plataforma: 'windows' })
  const l = screen.getByRole('link', { name: /Abrir a minha conta no site/ })
  expect(l).toHaveAttribute('href', 'https://atlas-ia.app.br/conta')
  expect(l).toHaveAttribute('target', '_blank')
})
