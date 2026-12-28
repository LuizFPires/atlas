import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { TemaProvider } from '../tema/tema'
import { Contas } from './Contas'
import { criarContasFixture, type ContasFixture } from './ponte-contas'
import { criarLigarContasFixture } from './ponte-ligar-contas'
import type { PaginaNavegador } from './ponte-navegador'
import { criarResendFixture } from './ponte-resend'

afterEach(() => localStorage.removeItem('atlas:contas-ja-ligaram'))

const montar = (c: ContasFixture = criarContasFixture(), p: Partial<React.ComponentProps<typeof Contas>> = {}) => {
  const onContinuar = vi.fn()
  render(<TemaProvider><Contas contas={c} onContinuar={onContinuar} {...p} /></TemaProvider>)
  return { c, onContinuar }
}
const clicar = (nome: string | RegExp) => userEvent.click(screen.getByRole('button', { name: nome }))

test('uma conta por vez, um passo por vez: GitHub, Supabase e Vercel', async () => {
  const { c, onContinuar } = montar()
  expect(screen.getByText('CONTA 1 DE 4 · GITHUB')).toBeInTheDocument()
  expect(screen.getByText('PASSO 1 DE 5')).toBeInTheDocument()
  await clicar('Abrir o site →')
  expect(c.abertos).toEqual(['github'])
  for (let i = 0; i < 3; i++) await clicar('Fiz isso →')
  expect(screen.getByText('PASSO 5 DE 5')).toBeInTheDocument()
  await clicar('Próxima conta →')
  expect(screen.getByText('CONTA 2 DE 4 · SUPABASE')).toBeInTheDocument()
  expect(screen.getByText('PASSO 1 DE 4')).toBeInTheDocument()
  await clicar('Abrir o site →')
  await clicar('Fiz isso →'); await clicar('Fiz isso →')
  await clicar('Próxima conta →')
  expect(screen.getByText('CONTA 3 DE 4 · HOSPEDAGEM')).toBeInTheDocument()
  await clicar('Abrir o site →')
  await clicar('Fiz isso →'); await clicar('Fiz isso →')
  expect(screen.queryByRole('button', { name: 'Próxima conta →' })).not.toBeInTheDocument()
  await clicar('Último passo →')
  expect(onContinuar).toHaveBeenCalled()
  expect(c.abertos).toEqual(['github', 'supabase', 'hosp'])
})

test('voltar, abas e pagamentos opcionais', async () => {
  const { onContinuar } = montar()
  await clicar('Abrir o site →')
  await clicar('← Voltar')
  expect(screen.getByText('PASSO 1 DE 5')).toBeInTheDocument()
  await clicar(/^4\s*Pagamentos/)
  expect(screen.getByText('Você não precisa fazer isso agora.')).toBeInTheDocument()
  await clicar('Último passo →')
  expect(onContinuar).toHaveBeenCalled()
})

test('se o site não abre, avisa com calma e deixa seguir', async () => {
  const c = criarContasFixture()
  c.abrirSite = async () => { throw new Error('x') }
  montar(c)
  await clicar('Abrir o site →')
  expect(screen.getByRole('alert')).toHaveTextContent(/Não consegui abrir o site do GitHub/)
  expect(screen.getByText('PASSO 2 DE 5')).toBeInTheDocument()
})

test('o Atlas percebe sozinho quando a conta ficou pronta e pula para o "Pronto!"', async () => {
  const c = criarContasFixture()
  montar(c, { sondagemMs: 10 })
  await clicar('Abrir o site →')
  expect(screen.getByText('PASSO 2 DE 5')).toBeInTheDocument()
  c.simularPronta('github')
  expect(await screen.findByText('PASSO 5 DE 5')).toBeInTheDocument()
  expect(screen.getByRole('status')).toHaveTextContent('está pronta')
  expect(screen.getByText(/Pronto! O Atlas já viu/)).toBeInTheDocument()
  await clicar('Próxima conta →')
  expect(screen.getByText('CONTA 2 DE 4 · SUPABASE')).toBeInTheDocument()
})

test('ao abrir, retoma da primeira conta que ainda não está pronta', async () => {
  montar(criarContasFixture(['github']), { sondagemMs: 10 })
  expect(await screen.findByText('CONTA 2 DE 4 · SUPABASE')).toBeInTheDocument()
})

test('se as três contas já estão prontas ao abrir, mostra o "Pronto!" da última', async () => {
  const { onContinuar } = montar(criarContasFixture(['github', 'supabase', 'hosp']), { sondagemMs: 10 })
  expect(await screen.findByRole('status')).toHaveTextContent('está pronta')
  await clicar('Último passo →')
  expect(onContinuar).toHaveBeenCalled()
})

test('"Próxima conta →" sem sinal de pronta não marca a conta como feita', async () => {
  montar()
  await clicar('Abrir o site →')
  for (let i = 0; i < 3; i++) await clicar('Fiz isso →')
  await clicar('Próxima conta →')
  expect(screen.getByRole('button', { name: /^1\s*GitHub/ })).not.toHaveClass('at-contas__aba--feita')
})

test('sem detecção (adaptador indisponível) nada é dado como pronto', async () => {
  const c = criarContasFixture()
  c.pronta = async () => { throw new Error('x') }
  montar(c, { sondagemMs: 10 })
  await new Promise((r) => setTimeout(r, 60))
  expect(screen.getByText('CONTA 1 DE 4 · GITHUB')).toBeInTheDocument()
  expect(screen.getByText('PASSO 1 DE 5')).toBeInTheDocument()
})

test('"Não consegui" abre a ajuda do passo e leva o print do passo à Ajuda do Atlas', async () => {
  const onPedirAjuda = vi.fn()
  montar(undefined, { onPedirAjuda })
  expect(screen.queryByText('Tudo bem, acontece com todo mundo.')).not.toBeInTheDocument()
  await clicar('Abrir o site →')
  await clicar('Não consegui fazer este passo')
  expect(screen.getByText('Tudo bem, acontece com todo mundo.')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: /Ver este passo em vídeo/ })).toBeInTheDocument()
  await clicar(/Pedir ajuda ao Atlas/)
  expect(onPedirAjuda).toHaveBeenCalledWith({ origem: 'F04', conta: 'GitHub', passo: 2, totalPassos: 5, print: { url: 'github.com/signup', titulo: 'Welcome to GitHub!', botaoCerto: 'seu e-mail' } })
})

// Luiz, 23/11/2026: "o passo a passo das contas tem que continuar existindo, bem didático e com os vídeos".
describe('vídeo de cada conta', () => {
  // Luiz, 24/11/2026: o vídeo aparecia duas vezes; fica só em "Não consegui fazer este passo".
  test('o vídeo fica só em "Não consegui fazer este passo": abre o vídeo da conta da vez; fechar volta para o passo', async () => {
    montar()
    expect(screen.queryByRole('button', { name: /Ver o vídeo desta conta/ })).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Não consegui fazer este passo' }))
    await userEvent.click(screen.getByRole('button', { name: /Ver este passo em vídeo/ }))
    const janela = screen.getByRole('dialog', { name: 'Conta do GitHub em vídeo' })
    expect(janela.querySelector('video')).toHaveAttribute('src', expect.stringContaining('video-conta-github'))
    await userEvent.click(screen.getByRole('button', { name: 'Fechar o vídeo' }))
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  test('em "Não consegui fazer este passo", o botão do vídeo também abre (não fica mais parado)', async () => {
    montar()
    await userEvent.click(screen.getByRole('button', { name: 'Não consegui fazer este passo' }))
    await userEvent.click(screen.getByRole('button', { name: /Ver este passo em vídeo/ }))
    expect(screen.getByRole('dialog', { name: 'Conta do GitHub em vídeo' })).toBeInTheDocument()
  })
})

describe('com o navegador dentro do Atlas', () => {
  function navFalso() {
    let ouvinte: ((p: { conta: 'github' | 'supabase' | 'hosp' | 'pag'; url: string; pronta: boolean }) => void) | null = null
    const n = {
      abrir: vi.fn(async () => {}), posicionar: vi.fn(async () => {}), mostrar: vi.fn(async () => {}), voltar: vi.fn(async () => {}),
      recarregar: vi.fn(async () => {}), fora: vi.fn(async () => {}), fechar: vi.fn(async () => {}),
      aoMudarPagina: vi.fn((f: typeof ouvinte) => { ouvinte = f; return () => { ouvinte = null } }),
    }
    return { n, pagina: (p: Parameters<NonNullable<typeof ouvinte>>[0]) => ouvinte?.(p) }
  }

  test('o site de verdade aparece ao lado (no lugar da imagem de exemplo) e o 1º passo não abre outro navegador', async () => {
    const { n } = navFalso()
    const c = criarContasFixture()
    montar(c, { navegador: n })
    expect(screen.getByLabelText('Site da conta')).toBeInTheDocument()
    expect(n.abrir).toHaveBeenCalledWith('github', expect.anything())
    // Luiz, 29/11/2026: o site já abre na página de criar conta; o passo "clique no botão verde, o Atlas abre o site" sai.
    expect(screen.queryByText(/Clique no botão verde/)).toBeNull()
    expect(screen.getByText('PASSO 1 DE 4')).toBeInTheDocument()
    expect(screen.getByText(/escreva o seu e-mail/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Fiz isso →' }))
    expect(c.abertos).toEqual([])
  })

  test('Supabase e Vercel começam direto no "Continue with GitHub" (o site já está aberto ao lado)', async () => {
    const { n } = navFalso()
    montar(criarContasFixture(), { navegador: n })
    await userEvent.click(screen.getByRole('button', { name: /^2\s*Supabase/ }))
    expect(screen.getByText('PASSO 1 DE 3')).toBeInTheDocument()
    expect(screen.getByText(/Clique em Continue with GitHub/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /^3\s*Hospedagem/ }))
    expect(screen.getByText(/Clique em Continue with GitHub/)).toBeInTheDocument()
    expect(screen.queryByText(/botão verde/)).toBeNull()
  })

  test('a conta ficou pronta no site: o passo fica verde sozinho, sem esperar', async () => {
    const { n, pagina } = navFalso()
    montar(criarContasFixture(), { navegador: n })
    act(() => pagina({ conta: 'github', url: 'https://github.com/', pronta: true }))
    expect(await screen.findByText(/O Atlas viu sozinho: a sua conta do GitHub está pronta/)).toBeInTheDocument()
  })
})

// Luiz, 24/11/2026: "deixar esses botões de voltar e próximo fixo na parte inferior ... a cada passo o botão muda de lugar".
test('Voltar e Fiz isso ficam fixos no rodapé, depois de "Não consegui" e da ajuda (não mudam de lugar a cada passo)', async () => {
  montar()
  const fiz = screen.getByRole('button', { name: /Abrir o site →|Fiz isso →/ })
  const rodape = fiz.closest('div')!
  expect(rodape).toHaveClass('at-contas__fixo')
  expect(rodape.lastElementChild).toBe(fiz)
  const naoConsegui = screen.getByRole('button', { name: 'Não consegui fazer este passo' })
  expect(naoConsegui.compareDocumentPosition(rodape) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  await userEvent.click(naoConsegui)
  const video = screen.getByRole('button', { name: /Ver este passo em vídeo/ })
  expect(video.compareDocumentPosition(rodape) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
})

// Luiz, 24/11/2026: tela das contas em toda a largura (sem a moldura cinza), sem o logo repetido e sem a lista de passos da
// instalação à esquerda; as contas viram bolinhas em linha, ligadas, no topo.
// Luiz, 29/11/2026 (opção A do quadro): trilha das contas em pé, à esquerda, ao lado do site; só o passo da vez na frente.
// O que é cada conta, para que o Atlas usa e quanto custa saem da frente e vão para a gaveta "Saber mais" (nada se perde).
// Luiz, 04/12/2026 ("essa parte da tela está muito comprimida... estrangulada"; protótipo "Ligar as contas (painel sem aperto)"
// aprovado): as contas viram uma faixa fina no topo do painel, o cartão do passo fica com o resto da altura e o painel tem 460 px.
test('tela limpa: as contas numa faixa no topo do painel, com o papel de cada uma; só o passo da vez e o botão sempre embaixo', () => {
  const { container } = render(<TemaProvider><Contas contas={criarContasFixture()} onContinuar={() => {}} /></TemaProvider>)
  expect(container.querySelector('.at-ativ-fundo')).toBeNull()
  expect(container.querySelector('.at-ativ__lado')).toBeNull()
  const trilha = screen.getByRole('list', { name: 'As contas' })
  expect(trilha).toHaveClass('at-contas__trilha')
  expect(trilha).toHaveClass('at-contas__trilha--faixa')
  expect(trilha).not.toHaveClass('at-contas__trilha--pe')
  // a faixa só tem as contas: o "Saber mais" é um só, o da conta da vez, no alto do cartão
  expect(within(trilha).queryByRole('button', { name: /Saber mais/ })).toBeNull()
  expect(screen.getAllByRole('button', { name: /Saber mais/ })).toHaveLength(1)
  expect(screen.getByText('LIGAR AS CONTAS')).toBeInTheDocument()
  const css = readFileSync(join(__dirname, 'contas.css'), 'utf8')
  expect(css).toMatch(/\.at-contas-tela \.at-contas__grade--nav \{ grid-template-columns: 460px minmax\(0, 1fr\)/)
  expect(css).toMatch(/\.at-contas__trilha--faixa li \{ flex: 1;/)
  expect(trilha.querySelectorAll('li')).toHaveLength(4)
  expect(trilha).toHaveTextContent('O cofre')
  expect(trilha).toHaveTextContent('O caderno')
  expect(trilha).toHaveTextContent('A vitrine')
  expect(trilha).toHaveTextContent('Só se for vender')
  // a explicação longa não fica mais na frente
  expect(screen.queryByText(/É onde fica guardado o seu sistema/)).toBeNull()
})

test('"Saber mais" abre a gaveta da direita com o que é a conta, para que o Atlas usa e quanto custa', async () => {
  montar()
  await clicar('Saber mais sobre o GitHub')
  await clicar('Fechar a explicação')
  await clicar(/^2\s*Supabase/)
  await clicar('Saber mais sobre o Supabase')
  const gaveta = screen.getByRole('dialog', { name: 'Sobre o Supabase' })
  expect(gaveta).toHaveTextContent('O Supabase é um caderno.')
  expect(gaveta).toHaveTextContent(/o nome dos clientes, os horários marcados/)
  expect(gaveta).toHaveTextContent(/PARA QUE O ATLAS USA/)
  expect(gaveta).toHaveTextContent(/QUANTO CUSTA/)
  expect(gaveta).toHaveTextContent(/O Atlas nunca vê a sua senha/)
  await clicar('Fechar a explicação')
  expect(screen.queryByRole('dialog', { name: 'Sobre o Supabase' })).toBeNull()
})

test('"Já tenho conta": pula a criação de cada conta e, na última, segue para ligar', async () => {
  const { onContinuar } = montar()
  await clicar(/Já tenho conta no GitHub/)
  expect(screen.getByText('CONTA 2 DE 4 · SUPABASE')).toBeInTheDocument()
  await clicar(/Já tenho conta no Supabase/)
  expect(screen.getByText('CONTA 3 DE 4 · HOSPEDAGEM')).toBeInTheDocument()
  await clicar(/Já tenho conta na Vercel/)
  expect(onContinuar).toHaveBeenCalled()
})

// Luiz, 29/11/2026 (15:36): criar e ligar no mesmo momento. Cria o GitHub e já liga; depois o Supabase; depois a Vercel.
describe('criar e ligar juntos', () => {
  const montarComLigar = (ligadas: ('github' | 'supabase' | 'hosp')[] = []) => {
    const f = criarLigarContasFixture(ligadas)
    const onContinuar = vi.fn()
    render(<TemaProvider><Contas contas={criarContasFixture()} ligar={f} onContinuar={onContinuar} sondagemMs={20} /></TemaProvider>)
    return { f, onContinuar }
  }
  test('no fim de cada conta, o Atlas liga ali mesmo; só segue depois de ligada', async () => {
    const { f } = montarComLigar()
    await clicar('Abrir o site →')
    for (let i = 0; i < 3; i++) await clicar('Fiz isso →')
    const caixa = screen.getByRole('region', { name: 'Ligar o GitHub a este computador' })
    expect(screen.getByRole('button', { name: 'Próxima conta →' })).toBeDisabled()
    await userEvent.click(within(caixa).getByRole('button', { name: 'Ligar o GitHub →' }))
    expect(await screen.findByText('4F2A-9C1B')).toBeInTheDocument()
    f.confirmar('github')
    expect(await screen.findByText('CONTA 2 DE 4 · SUPABASE')).toBeInTheDocument()
    expect(within(screen.getByRole('list', { name: 'As contas' })).getByText(/O cofre · ligado/)).toBeInTheDocument()
  })
  test('"Já tenho conta": pula o criar e vai direto ao ligar daquela conta', async () => {
    montarComLigar()
    await clicar('Já tenho conta no GitHub')
    expect(screen.getByText('CONTA 1 DE 4 · GITHUB')).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Ligar o GitHub a este computador' })).toBeInTheDocument()
  })
  test('Supabase: a chave colada liga e a conta segue', async () => {
    montarComLigar(['github'])
    expect(await screen.findByText('CONTA 2 DE 4 · SUPABASE')).toBeInTheDocument()
    await clicar('Já tenho conta no Supabase')
    await userEvent.click(screen.getByRole('button', { name: 'Ligar o Supabase →' }))
    await userEvent.type(screen.getByLabelText('Chave do Supabase'), 'sbp_' + 'a'.repeat(40))
    await clicar('Pronto')
    expect(await screen.findByText('CONTA 3 DE 4 · HOSPEDAGEM')).toBeInTheDocument()
  })
  test('Vercel por chave (Luiz, 11/12/2026): a validade em destaque e a chave colada liga', async () => {
    const { f } = montarComLigar(['github', 'supabase'])
    expect(await screen.findByText('CONTA 3 DE 4 · HOSPEDAGEM')).toBeInTheDocument()
    await clicar('Já tenho conta na Vercel')
    await userEvent.click(screen.getByRole('button', { name: 'Ligar a Vercel →' }))
    expect(f.abertasVercel).toBe(1)
    expect(screen.getByRole('note', { name: 'Atenção à validade da chave' })).toHaveTextContent(/No expiration/)
    await userEvent.type(screen.getByLabelText('Chave da Vercel'), 'c'.repeat(24))
    await clicar('Pronto')
    expect(await screen.findByRole('button', { name: 'Último passo →' })).toBeInTheDocument()
  })
  test('tudo já ligado: o botão do fim leva adiante', async () => {
    const { onContinuar } = montarComLigar(['github', 'supabase', 'hosp'])
    await userEvent.click(await screen.findByRole('button', { name: 'Último passo →' }))
    expect(onContinuar).toHaveBeenCalled()
  })
})

// Luiz, 29/11/2026 (17:18): "tudo que é conta deve ser criada e ligada no mesmo fluxo, uma única vez" (o Resend volta para cá)
// e "a borda brilhando, conduzindo o olhar para o lugar certo, é o novo modelo".
describe('Resend e o olhar guiado', () => {
  test('o Resend (opcional) entra na trilha das contas e liga ali mesmo', async () => {
    render(<TemaProvider><Contas contas={criarContasFixture()} ligar={criarLigarContasFixture()} resend={criarResendFixture()} onContinuar={() => {}} sondagemMs={20} /></TemaProvider>)
    const trilha = screen.getByRole('list', { name: 'As contas' })
    expect(trilha).toHaveTextContent('Resend')
    expect(trilha).toHaveTextContent('O carteiro')
    await userEvent.click(within(trilha).getByRole('button', { name: /Resend/ }))
    expect(screen.getByText(/CONTA 5 DE 5 · RESEND/)).toBeInTheDocument()
    expect(await screen.findByRole('group', { name: 'Resend, o carteiro' })).toBeInTheDocument()
  })
  test('passo feito no site: o site ao lado brilha; passo do Atlas: o botão brilha', async () => {
    const { n } = (() => {
      const n = { abrir: vi.fn(async () => {}), posicionar: vi.fn(async () => {}), mostrar: vi.fn(async () => {}), voltar: vi.fn(async () => {}), recarregar: vi.fn(async () => {}), fora: vi.fn(async () => {}), fechar: vi.fn(async () => {}), aoMudarPagina: vi.fn(() => () => {}) }
      return { n }
    })()
    render(<TemaProvider><Contas contas={criarContasFixture()} ligar={criarLigarContasFixture()} navegador={n} onContinuar={() => {}} sondagemMs={20} /></TemaProvider>)
    const site = () => screen.getByLabelText('Site da conta').closest('.at-contas__site')
    expect(site()).toHaveClass('at-contas__site--aceso')
    for (let i = 0; i < 3; i++) await userEvent.click(screen.getByRole('button', { name: 'Fiz isso →' }))
    expect(site()).not.toHaveClass('at-contas__site--aceso')
    expect(screen.getByRole('button', { name: 'Ligar o GitHub →' })).toHaveClass('at-contas__chama')
    await userEvent.click(screen.getByRole('button', { name: 'Ligar o GitHub →' }))
    expect(await screen.findByText('4F2A-9C1B')).toBeInTheDocument()
    expect(site()).toHaveClass('at-contas__site--aceso')
  })
})

// Luiz, 29/11/2026 (20:09): religar uma conta que caiu também no modelo novo (antes era a tela antiga "Ligar a este computador").
test('religar: começa no ligar da conta que caiu, botão final volta à obra e dá para sair', async () => {
  const onContinuar = vi.fn(); const onVoltar = vi.fn()
  const f = criarLigarContasFixture(['github', 'hosp'])
  render(<TemaProvider><Contas contas={criarContasFixture()} ligar={f} jaExistem rotuloFim="Tudo ligado · Voltar à obra →" onVoltar={onVoltar} onContinuar={onContinuar} sondagemMs={20} /></TemaProvider>)
  expect(await screen.findByText(/CONTA 2 DE 4 · SUPABASE/)).toBeInTheDocument()
  expect(screen.getByRole('region', { name: 'Ligar o Supabase a este computador' })).toBeInTheDocument()
  // um só jeito de voltar (04/12/2026): o botão do rodapé; não existe um segundo "Voltar" ao lado dele
  const sair = screen.getByRole('button', { name: '← Voltar à obra' })
  expect(sair.closest('div')).toHaveClass('at-contas__fixo')
  expect(screen.queryByRole('button', { name: '← Voltar' })).toBeNull()
  await userEvent.click(sair)
  expect(onVoltar).toHaveBeenCalled()
  await userEvent.click(screen.getByRole('button', { name: 'Ligar o Supabase →' }))
  await userEvent.type(screen.getByLabelText('Chave do Supabase'), 'sbp_' + 'a'.repeat(40))
  await userEvent.click(screen.getByRole('button', { name: 'Pronto' }))
  // tudo ligado: sobra só o botão grande (e o "Rever uma conta")
  const fim = await screen.findByRole('button', { name: 'Tudo ligado · Voltar à obra →' })
  expect(fim.closest('div')!.querySelectorAll('button')).toHaveLength(1)
  expect(screen.queryByRole('button', { name: /^← Voltar/ })).toBeNull()
  expect(screen.queryByRole('button', { name: 'Não consegui fazer este passo' })).toBeNull()
  await userEvent.click(screen.getByRole('button', { name: 'Rever uma conta' }))
  expect(screen.getByText(/CONTA 1 DE 4 · GITHUB/)).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Tudo ligado · Voltar à obra →' }))
  expect(onContinuar).toHaveBeenCalled()
})

test('criando uma conta de dentro da obra: no primeiro passo o botão sai para a obra; depois dele, volta um passo', async () => {
  const onVoltar = vi.fn()
  render(<TemaProvider><Contas contas={criarContasFixture()} ligar={criarLigarContasFixture([])} apenas={['github']} onVoltar={onVoltar} onContinuar={() => {}} /></TemaProvider>)
  expect(screen.getByRole('button', { name: '← Voltar à obra' })).toBeInTheDocument()
  await clicar('Abrir o site →')
  expect(screen.queryByRole('button', { name: '← Voltar à obra' })).toBeNull()
  await clicar('← Voltar')
  await clicar('← Voltar à obra')
  expect(onVoltar).toHaveBeenCalledTimes(1)
})

// Fly.io (Luiz, 29/11/2026, quadros Fly*): a conta nova aparece só quando a obra precisa; a trilha abre só com ela.
describe('Fly.io, o funcionário dos fundos', () => {
  const montarFly = (ligadas: ('github' | 'supabase' | 'hosp' | 'fly')[] = ['github', 'supabase', 'hosp']) => {
    const f = criarLigarContasFixture(ligadas)
    const onContinuar = vi.fn()
    render(<TemaProvider><Contas contas={criarContasFixture()} ligar={f} apenas={['fly']} rotuloFim="Tudo ligado · Voltar à obra →" onContinuar={onContinuar} sondagemMs={20} /></TemaProvider>)
    return { f, onContinuar }
  }
  test('sem `apenas`, a trilha de sempre não mostra o Fly.io', () => {
    montar()
    expect(screen.queryByText('Fly.io')).not.toBeInTheDocument()
  })
  test('a trilha abre só com o Fly.io, dizendo que esta obra precisa', () => {
    montarFly()
    const trilha = screen.getByRole('list', { name: 'As contas' })
    expect(within(trilha).getAllByRole('listitem')).toHaveLength(1)
    expect(within(trilha).getByText(/O funcionário dos fundos · esta obra precisa/)).toBeInTheDocument()
    // Eduardo, 04/12/2026: com uma conta só, a faixa some da vista e o cartão ganha a altura (continua para leitor de tela)
    expect(trilha).toHaveClass('at-contas__trilha--unica')
    expect(screen.getByText('CONTA 1 DE 1 · FLY.IO')).toBeInTheDocument()
  })
  test('criar com o GitHub, pôr o cartão (com o custo claro) e ligar pela chave; só então o botão do fim leva adiante', async () => {
    const { f, onContinuar } = montarFly()
    await clicar('Abrir o site →')
    await clicar('Fiz isso →'); await clicar('Fiz isso →')
    const caixa = screen.getByRole('region', { name: 'Ligar o Fly.io a este computador' })
    expect(screen.getByRole('button', { name: 'Tudo ligado · Voltar à obra →' })).toBeDisabled()
    await userEvent.click(within(caixa).getByRole('button', { name: 'Ligar o Fly.io →' }))
    expect(f.abertasFly).toEqual(['cartao'])
    expect(screen.getByText(/US\$ 5 de uso por mês/)).toBeInTheDocument()
    expect(screen.getByText(/O Atlas nunca vê o número do cartão/)).toBeInTheDocument()
    await clicar('Já coloquei o cartão →')
    expect(f.abertasFly).toEqual(['cartao', 'chave'])
    await userEvent.type(screen.getByLabelText('Chave do Fly.io'), 'senha')
    await clicar('Pronto')
    expect(screen.getByRole('alert')).toHaveTextContent(/não é a chave do Fly.io/)
    await userEvent.clear(screen.getByLabelText('Chave do Fly.io'))
    await userEvent.type(screen.getByLabelText('Chave do Fly.io'), 'FlyV1 fm2_' + 'a'.repeat(60))
    await clicar('Pronto')
    expect(await screen.findByText(/O Fly.io está criado e ligado a este computador. Você conseguiu!/)).toBeInTheDocument()
    await clicar('Tudo ligado · Voltar à obra →')
    expect(onContinuar).toHaveBeenCalled()
  })
  test('Fly.io já ligado: começa pronto e o botão do fim leva adiante', async () => {
    const { onContinuar } = montarFly(['github', 'supabase', 'hosp', 'fly'])
    await userEvent.click(await screen.findByRole('button', { name: 'Tudo ligado · Voltar à obra →' }))
    expect(onContinuar).toHaveBeenCalled()
  })
})

// Pagamento da obra (30/11/2026): Asaas ou Stripe, só quando a obra cobra; a trilha abre só com a escolhida.
describe('conta do pagamento (Asaas ou Stripe)', () => {
  test('Asaas: criar no site, ligar pela chave ($aact_…) e o fim leva adiante; chave do Stripe aqui é recusada', async () => {
    const f = criarLigarContasFixture(['github', 'supabase', 'hosp'])
    const onContinuar = vi.fn()
    render(<TemaProvider><Contas contas={criarContasFixture()} ligar={f} apenas={['asaas']} rotuloFim="Tudo ligado · Voltar →" onContinuar={onContinuar} sondagemMs={20} /></TemaProvider>)
    expect(within(screen.getByRole('list', { name: 'As contas' })).getByText(/Onde o dinheiro das vendas cai · esta obra precisa/)).toBeInTheDocument()
    await clicar('Abrir o site →')
    await clicar('Fiz isso →'); await clicar('Fiz isso →')
    const caixa = screen.getByRole('region', { name: 'Ligar o Asaas a este computador' })
    await userEvent.click(within(caixa).getByRole('button', { name: 'Ligar o Asaas →' }))
    expect(screen.getByText(/Gerar nova chave de API/)).toBeInTheDocument()
    await userEvent.type(screen.getByLabelText('Chave do Asaas'), 'sk_live_' + 'a'.repeat(40))
    await clicar('Pronto')
    expect(screen.getByRole('alert')).toHaveTextContent(/não parece a chave do Asaas/)
    await userEvent.clear(screen.getByLabelText('Chave do Asaas'))
    await userEvent.type(screen.getByLabelText('Chave do Asaas'), '$aact_prod_' + 'b'.repeat(60))
    await clicar('Pronto')
    expect(await screen.findByText(/O Asaas está criado e ligado a este computador. Você conseguiu!/)).toBeInTheDocument()
    await clicar('Tudo ligado · Voltar →')
    expect(onContinuar).toHaveBeenCalled()
  })
})

// Luiz, 08/12/2026: quando uma conta caiu, a tela diz qual, por quê e que as outras continuam ligadas.
test('com o porquê: mostra o motivo no topo', () => {
  montar(criarContasFixture(), { porQue: 'O GitHub e o Supabase continuam ligados. Falta só a Vercel: o login dela saiu.' })
  expect(screen.getByRole('note')).toHaveTextContent('Falta só a Vercel')
})

// Luiz, 08/12/2026 (13h12): "por que o Atlas não identificou que eu já tenho conta na Vercel?" — a conta que já foi ligada
// neste computador e caiu volta direto no "entrar" (nada de "criar conta" de novo).
test('conta que já foi ligada neste computador e caiu: vai direto ao ligar, sem a página de criar conta', async () => {
  localStorage.setItem('atlas:contas-ja-ligaram', JSON.stringify(['hosp']))
  try {
    render(<TemaProvider><Contas contas={criarContasFixture()} ligar={criarLigarContasFixture(['github', 'supabase'])} onContinuar={() => {}} sondagemMs={20} /></TemaProvider>)
    expect(await screen.findByText('CONTA 3 DE 4 · HOSPEDAGEM')).toBeInTheDocument()
    expect(await screen.findByRole('region', { name: /Ligar a Vercel a este computador/ })).toBeInTheDocument()
    expect(screen.queryByText('Já tenho conta na Vercel')).toBeNull()
  } finally { localStorage.removeItem('atlas:contas-ja-ligaram') }
})

test('a conta ligada fica lembrada neste computador', async () => {
  localStorage.removeItem('atlas:contas-ja-ligaram')
  render(<TemaProvider><Contas contas={criarContasFixture()} ligar={criarLigarContasFixture(['github'])} onContinuar={() => {}} sondagemMs={20} /></TemaProvider>)
  await screen.findByText('CONTA 2 DE 4 · SUPABASE')
  await waitFor(() => expect(JSON.parse(localStorage.getItem('atlas:contas-ja-ligaram') ?? '[]')).toEqual(['github']))
  localStorage.removeItem('atlas:contas-ja-ligaram')
})

// Luiz, 08/12/2026 (13h59): o site da Vercel pediu para entrar e a tela mandava escrever o código. Agora segue a página.
test('código: enquanto o site pede para entrar, a tela manda entrar primeiro; na página do código, manda escrever', async () => {
  let ouvinte: ((p: PaginaNavegador) => void) | null = null
  const n = { abrir: vi.fn(async () => {}), posicionar: vi.fn(async () => {}), mostrar: vi.fn(async () => {}), voltar: vi.fn(async () => {}), recarregar: vi.fn(async () => {}), fora: vi.fn(async () => {}), fechar: vi.fn(async () => {}), aoMudarPagina: vi.fn((f: typeof ouvinte) => { ouvinte = f; return () => { ouvinte = null } }) }
  render(<TemaProvider><Contas contas={criarContasFixture()} ligar={criarLigarContasFixture()} navegador={n} jaExistem onContinuar={() => {}} sondagemMs={20} /></TemaProvider>)
  await userEvent.click(await screen.findByRole('button', { name: 'Ligar o GitHub →' }))
  expect(await screen.findByText('4F2A-9C1B')).toBeInTheDocument()
  act(() => ouvinte?.({ url: 'https://github.com/login?return_to=%2Flogin%2Fdevice', pronta: true }))
  expect(screen.getByRole('note')).toHaveTextContent(/Primeiro, entre no GitHub/)
  act(() => ouvinte?.({ url: 'https://github.com/login/device', pronta: true }))
  expect(screen.queryByRole("note")).toBeNull()
  expect(screen.getByText(/campo aceso/)).toBeInTheDocument()
})

// Luiz (26/12/2026 07h48): "o usuário pode ficar na dúvida de qual conta é". A tela diz o nome da conta e já abre o site no lugar certo.
test('religar o GitHub da obra: começa sozinho, diz qual conta é e volta sozinho quando liga', async () => {
  const onContinuar = vi.fn()
  let ouvinte: ((p: PaginaNavegador) => void) | null = null
  const n = { abrir: vi.fn(async () => {}), posicionar: vi.fn(async () => {}), mostrar: vi.fn(async () => {}), voltar: vi.fn(async () => {}), recarregar: vi.fn(async () => {}), fora: vi.fn(async () => {}), fechar: vi.fn(async () => {}), aoMudarPagina: vi.fn((f: typeof ouvinte) => { ouvinte = f; return () => {} }), aoContaPronta: () => () => {} } as unknown as import('./ponte-navegador').PonteNavegador
  const f = { ...criarLigarContasFixture(['supabase', 'hosp']), contaDaObra: async () => 'igor-exemplo' }
  const confirmar = f.confirmar
  render(<TemaProvider><Contas contas={criarContasFixture()} ligar={f} navegador={n} apenas={['github']} jaExistem direto daObra="obra" onContinuar={onContinuar} sondagemMs={20} /></TemaProvider>)
  expect(await screen.findByText('4F2A-9C1B')).toBeInTheDocument()
  act(() => ouvinte?.({ url: 'https://github.com/login?return_to=%2Flogin%2Fdevice', pronta: true }))
  expect(screen.getByRole('note')).toHaveTextContent('igor-exemplo')
  f.situacao = async () => ({ github: { ligado: true, usuario: 'igor-exemplo' }, hosp: { ligado: true, usuario: null }, supabase: { ligado: true, usuario: null } })
  confirmar('github')
  await waitFor(() => expect(onContinuar).toHaveBeenCalledTimes(1))
})

test('ligou com outra conta do GitHub: diz qual entrou e qual é a certa, e não segue sozinho', async () => {
  const onContinuar = vi.fn()
  const f = { ...criarLigarContasFixture(['supabase', 'hosp']), contaDaObra: async () => 'igor-exemplo' }
  render(<TemaProvider><Contas contas={criarContasFixture()} ligar={f} apenas={['github']} jaExistem direto daObra="obra" onContinuar={onContinuar} sondagemMs={20} /></TemaProvider>)
  expect(await screen.findByText('4F2A-9C1B')).toBeInTheDocument()
  f.situacao = async () => ({ github: { ligado: true, usuario: 'outra-conta' }, hosp: { ligado: true, usuario: null }, supabase: { ligado: true, usuario: null } })
  f.confirmar('github')
  const aviso = await screen.findByRole('alert')
  expect(aviso).toHaveTextContent('outra-conta'); expect(aviso).toHaveTextContent('igor-exemplo')
  expect(onContinuar).not.toHaveBeenCalled()
  expect(screen.getByRole('button', { name: 'Entrar com a conta certa' })).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Seguir com esta conta mesmo' }))
  await waitFor(() => expect(onContinuar).toHaveBeenCalledTimes(1))
})

// Igor, 27/12/2026 19h23: ligando o GitHub de novo, o site ao lado ficou em "criar conta", em branco, e a tela mandava escrever o código.
test('ligar de novo: abre em entrar; caiu em "criar conta", a tela explica e volta à página do código', async () => {
  let ouvinte: ((p: PaginaNavegador) => void) | null = null
  const n = { abrir: vi.fn(async () => {}), posicionar: vi.fn(async () => {}), mostrar: vi.fn(async () => {}), voltar: vi.fn(async () => {}), recarregar: vi.fn(async () => {}), fora: vi.fn(async () => {}), fechar: vi.fn(async () => {}), aoMudarPagina: vi.fn((f: typeof ouvinte) => { ouvinte = f; return () => { ouvinte = null } }) }
  const f = { ...criarLigarContasFixture(['supabase', 'hosp']), abrirCodigo: vi.fn(async () => {}), siteFora: vi.fn(async () => {}) }
  render(<TemaProvider><Contas contas={criarContasFixture()} ligar={f} navegador={n} apenas={['github']} jaExistem direto onContinuar={() => {}} sondagemMs={20} /></TemaProvider>)
  expect(await screen.findByText('4F2A-9C1B')).toBeInTheDocument()
  expect(n.abrir).toHaveBeenCalledWith('github', expect.anything(), true)
  act(() => ouvinte?.({ url: 'https://github.com/signup', pronta: false }))
  expect(screen.getByRole('note')).toHaveTextContent(/criar conta, mas você já tem a sua/)
  await userEvent.click(screen.getByRole('button', { name: 'Abrir a página do código' }))
  expect(f.abrirCodigo).toHaveBeenCalledWith('github', expect.anything())
  // O botão de cima leva à página do código, não à de criar conta.
  await userEvent.click(screen.getByRole('button', { name: 'Abrir no meu navegador' }))
  expect(f.siteFora).toHaveBeenCalledWith('github')
  expect(n.fora).not.toHaveBeenCalled()
  // O endereço certo está sempre à vista; em branco, vira o botão da vez.
  act(() => ouvinte?.({ url: 'https://github.com/login/device', pronta: false }))
  await userEvent.click(screen.getByRole('button', { name: 'Prefere o seu navegador? Abrir github.com/login/device' }))
  expect(f.siteFora).toHaveBeenCalledTimes(2)
  act(() => ouvinte?.({ url: 'https://github.com/login/device', pronta: false, vazia: true }))
  expect(screen.getByRole('note')).toHaveTextContent(/O site não apareceu aqui ao lado/)
  await userEvent.click(screen.getByRole('button', { name: 'Abrir github.com/login/device' }))
  expect(f.siteFora).toHaveBeenCalledTimes(3)
  act(() => ouvinte?.({ url: 'https://github.com/login/device', pronta: false, vazia: false }))
  expect(screen.queryByText(/O site não apareceu aqui ao lado/)).toBeNull()
})
