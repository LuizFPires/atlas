import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { TemaProvider } from '../tema/tema'
import { LigarContas } from './LigarContas'
import { criarLigarContasFixture, type LigarContasFixture } from './ponte-ligar-contas'

const montar = (f: LigarContasFixture = criarLigarContasFixture()) => {
  const onContinuar = vi.fn()
  const onVoltar = vi.fn()
  render(<TemaProvider><LigarContas ponte={f} onContinuar={onContinuar} onVoltar={onVoltar} sondagemMs={20} /></TemaProvider>)
  return { f, onContinuar, onVoltar }
}
const espera = (ms = 60) => act(() => new Promise((r) => setTimeout(r, ms)))

test('GitHub: Ligar mostra o código grande e espera; quando a pessoa confirma no site, fica "Ligado como"', async () => {
  const { f } = montar()
  await espera()
  await userEvent.click(screen.getByRole('button', { name: 'Ligar o GitHub' }))
  expect(await screen.findByText('4F2A-9C1B')).toBeInTheDocument()
  expect(screen.getByText(/Esperando você confirmar no site/)).toBeInTheDocument()
  f.confirmar('github')
  expect(await screen.findByText('Ligado como ze-barbearia')).toBeInTheDocument()
})

test('Supabase: a pessoa cola a chave; formato errado explica com calma; certo fica ligado', async () => {
  montar()
  await espera()
  await userEvent.click(screen.getByRole('button', { name: 'Ligar o Supabase' }))
  const campo = screen.getByLabelText('Chave do Supabase')
  await userEvent.type(campo, 'minha-senha')
  await userEvent.click(screen.getByRole('button', { name: 'Pronto' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('começa com sbp_')
  await userEvent.clear(campo)
  await userEvent.type(campo, 'sbp_' + 'a'.repeat(40))
  await userEvent.click(screen.getByRole('button', { name: 'Pronto' }))
  expect(await screen.findByText('Ligado')).toBeInTheDocument()
})

test('Supabase: sem internet na conferência, não diz que a chave é ruim', async () => {
  const f = criarLigarContasFixture()
  f.chaveSupabase = async () => ({ ok: false, motivo: 'sem-internet' })
  montar(f)
  await espera()
  await userEvent.click(screen.getByRole('button', { name: 'Ligar o Supabase' }))
  await userEvent.type(screen.getByLabelText('Chave do Supabase'), 'sbp_' + 'a'.repeat(40))
  await userEvent.click(screen.getByRole('button', { name: 'Pronto' }))
  const aviso = await screen.findByRole('alert')
  expect(aviso).toHaveTextContent('a chave pode estar certa')
  expect(aviso).not.toHaveTextContent('não aceitou')
})

// Luiz (21/12/2026 14h10): sem organização e sem permissão para criar, a tela diz o passo a passo em vez de dar "Ligado".
test('Supabase: conta sem organização que o Atlas não conseguiu criar mostra o passo a passo e não marca Ligado', async () => {
  const f = criarLigarContasFixture()
  f.chaveSupabase = async () => ({ ok: true, semOrganizacao: true })
  montar(f)
  await espera()
  await userEvent.click(screen.getByRole('button', { name: 'Ligar o Supabase' }))
  await userEvent.type(screen.getByLabelText('Chave do Supabase'), 'sbp_' + 'a'.repeat(40))
  await userEvent.click(screen.getByRole('button', { name: 'Pronto' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('New organization')
  expect(screen.queryByText('Ligado')).toBeNull()
})

test('o último passo só aparece com as três contas ligadas; antes diz quantas faltam', async () => {
  montar(criarLigarContasFixture(['github', 'supabase']))
  await espera()
  expect(screen.getByText(/Falta 1 conta/)).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /Último passo/ })).not.toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Ligar a Vercel' }))
  expect(await screen.findByLabelText('Chave da Vercel')).toBeInTheDocument() // Luiz, 11/12/2026: a Vercel liga por chave
})

test('tudo já ligado (próximas obras): só confirma e segue', async () => {
  const { onContinuar } = montar(criarLigarContasFixture(['github', 'supabase', 'hosp']))
  await espera()
  await userEvent.click(screen.getByRole('button', { name: 'Tudo ligado · Último passo →' }))
  expect(onContinuar).toHaveBeenCalled()
})

test('se o login falhar, a linha diz e deixa tentar de novo', async () => {
  const { f } = montar()
  await espera()
  await userEvent.click(screen.getByRole('button', { name: 'Ligar o GitHub' }))
  await screen.findByText('4F2A-9C1B')
  f.falhar('github')
  expect(await screen.findByRole('button', { name: 'Tentar de novo o GitHub' })).toBeInTheDocument()
})

test('tela larga: sem moldura e sem os passos da instalação à esquerda', () => {
  const { container } = render(<TemaProvider><LigarContas ponte={criarLigarContasFixture()} onContinuar={() => {}} onVoltar={() => {}} sondagemMs={20} /></TemaProvider>)
  expect(container.querySelector('.at-ativ-fundo')).toBeNull()
  expect(container.querySelector('.at-ativ__lado')).toBeNull()
})

test('Resend aparece como 4ª conta, opcional: não conta no "faltam" e não trava o último passo', async () => {
  const { criarResendFixture } = await import('./ponte-resend')
  render(<TemaProvider><LigarContas ponte={criarLigarContasFixture(['github', 'supabase', 'hosp'])} resend={criarResendFixture()} onContinuar={() => {}} onVoltar={() => {}} sondagemMs={20} /></TemaProvider>)
  expect(await screen.findByRole('group', { name: 'Resend, o carteiro' })).toHaveTextContent('Opcional · recomendada')
  expect(await screen.findByRole('button', { name: 'Tudo ligado · Último passo →' })).toBeEnabled()
})

// Luiz, 28/11/2026 (opção A, depois do Rafael não achar onde clicar): só o próximo passo fica aceso; o resto desfoca.
test('foco: a primeira conta fica acesa com "Comece aqui" e o resto desfocado', async () => {
  const { container } = render(<TemaProvider><LigarContas ponte={criarLigarContasFixture()} onContinuar={() => {}} onVoltar={() => {}} sondagemMs={20} /></TemaProvider>)
  await espera()
  const gh = screen.getByRole('button', { name: 'Ligar o GitHub' }).closest('.at-ligar__linha')!
  expect(gh).toHaveClass('at-ligar__alvo')
  expect(gh).not.toHaveClass('at-ligar__fora')
  expect(screen.getByRole('note')).toHaveTextContent('Comece aqui: toque em “Ligar”.')
  expect(screen.getByRole('note')).toHaveTextContent('Não precisa abrir o navegador')
  expect(screen.getByRole('button', { name: 'Ligar o Supabase' }).closest('.at-ligar__linha')).toHaveClass('at-ligar__fora')
  expect(container.querySelector('.at-claude__cab')).toHaveClass('at-ligar__fora')
})

test('foco: com o site aberto, o site acende ("É aqui") e o plano B do navegador só aparece depois de 1 minuto', async () => {
  const f = criarLigarContasFixture()
  montar(f)
  await espera()
  await userEvent.click(screen.getByRole('button', { name: 'Ligar o GitHub' }))
  expect(await screen.findByText(/Este é o site do GitHub, aberto dentro do Atlas/)).toBeInTheDocument()
  expect(document.querySelector('.at-ligar__site')).toHaveClass('at-ligar__site--aceso')
  expect(screen.getByText(/campo aceso/)).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /Abrir no meu navegador/ })).not.toBeInTheDocument()
  f.confirmar('github')
  expect(await screen.findByText('Ligado como ze-barbearia')).toBeInTheDocument()
  expect(screen.getByRole('note')).toHaveTextContent('GitHub ligado! Agora o Supabase.')
  expect(screen.getByRole('button', { name: 'Ligar o Supabase' }).closest('.at-ligar__linha')).toHaveClass('at-ligar__alvo')
})

// Luiz, 29/11/2026: o site do Supabase abriu no "Welcome back" (entrar) e a instrução dizia "Generate new token". A instrução
// segue a página que está aberta ao lado.
describe('Supabase: a instrução segue a página aberta no site ao lado', () => {
  function navFalso() {
    let ouvinte: ((p: { url: string; pronta: boolean; conta?: 'github' }) => void) | null = null
    const n = {
      abrir: vi.fn(async () => {}), posicionar: vi.fn(async () => {}), mostrar: vi.fn(async () => {}), voltar: vi.fn(async () => {}),
      recarregar: vi.fn(async () => {}), fora: vi.fn(async () => {}), fechar: vi.fn(async () => {}),
      aoMudarPagina: vi.fn((f: typeof ouvinte) => { ouvinte = f; return () => { ouvinte = null } }),
    }
    return { n, pagina: (url: string) => act(() => { ouvinte?.({ url, pronta: false }) }) }
  }
  test('entrar → Continue with GitHub; Authorize; painel → abrir a página das chaves; chaves → Generate new token', async () => {
    const f = criarLigarContasFixture(['github'])
    const abrirChaves = vi.spyOn(f, 'abrirChaves')
    const { n, pagina } = navFalso()
    render(<TemaProvider><LigarContas ponte={f} navegador={n} onContinuar={() => {}} onVoltar={() => {}} sondagemMs={20} /></TemaProvider>)
    await espera()
    await userEvent.click(screen.getByRole('button', { name: 'Ligar o Supabase' }))
    await pagina('https://supabase.com/dashboard/sign-in')
    expect(screen.getByText(/Primeiro, entre no Supabase/)).toBeInTheDocument()
    expect(screen.getAllByText(/Continue with GitHub/, { selector: 'b' }).length).toBeGreaterThan(0)
    expect(screen.queryByText(/Generate new token/)).toBeNull()
    await pagina('https://github.com/login/oauth/authorize?client_id=x')
    expect(screen.getByText(/Authorize supabase/)).toBeInTheDocument()
    await pagina('https://supabase.com/dashboard/projects')
    await userEvent.click(screen.getByRole('button', { name: 'Abrir a página das chaves' }))
    expect(abrirChaves).toHaveBeenCalledTimes(2)
    await pagina('https://supabase.com/dashboard/account/tokens')
    expect(screen.getAllByText(/Generate new token/).length).toBeGreaterThan(0)
  })
  test('quando a página rola, o site ao lado acompanha (não fica para trás)', async () => {
    const f = criarLigarContasFixture(['github'])
    const { n } = navFalso()
    render(<TemaProvider><LigarContas ponte={f} navegador={n} onContinuar={() => {}} onVoltar={() => {}} sondagemMs={20} /></TemaProvider>)
    await espera()
    await userEvent.click(screen.getByRole('button', { name: 'Ligar o Supabase' }))
    n.posicionar.mockClear()
    act(() => { window.dispatchEvent(new Event('scroll')) })
    await espera(40)
    expect(n.posicionar).toHaveBeenCalled()
  })
})

// Luiz (03/12/2026): "Não podemos depender do usuário criar uma chave no Supabase." Com o Atlas novo, a pessoa entra no site e
// digita só o código curto que aparece; a chave nasce e fica guardada sozinha. Colar chave vira o caminho de reserva.
describe('Supabase sem criar chave (entrar pelo site e digitar o código)', () => {
  test('Ligar abre a página de entrada; código errado explica; código certo fica ligado, sem campo de chave', async () => {
    const f = criarLigarContasFixture([], { entrarSupabase: true })
    const entrar = vi.spyOn(f, 'supabaseEntrar')
    montar(f)
    await espera()
    await userEvent.click(screen.getByRole('button', { name: 'Ligar o Supabase' }))
    expect(entrar).toHaveBeenCalledTimes(1)
    expect(screen.queryByLabelText('Chave do Supabase')).not.toBeInTheDocument()
    expect(screen.getByText(/entre na sua conta do Supabase/)).toBeInTheDocument()
    const campo = screen.getByLabelText('Código do Supabase')
    await userEvent.type(campo, 'errado00')
    await userEvent.click(screen.getByRole('button', { name: 'Pronto' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('O Supabase não reconheceu esse código')
    await userEvent.clear(campo)
    await userEvent.type(campo, 'ab12cd34')
    await userEvent.click(screen.getByRole('button', { name: 'Pronto' }))
    expect(await screen.findByText('Ligado')).toBeInTheDocument()
  })

  // Luiz (04/12/2026): "o Atlas sozinho não consegue resolver tudo?" O cliente só entra na conta: o Atlas lê o código e liga.
  test('o Atlas leu o código no site ao lado: a conta fica ligada sem a pessoa digitar nada', async () => {
    const f = criarLigarContasFixture([], { entrarSupabase: true })
    let leu = false
    const sozinho = vi.fn(async () => ({ ligado: leu }))
    montar({ ...f, supabaseSozinho: sozinho })
    await espera()
    await userEvent.click(screen.getByRole('button', { name: 'Ligar o Supabase' }))
    expect(screen.getByText(/o Atlas pega o código que o site mostra e liga sozinho/)).toBeInTheDocument()
    expect(screen.queryByText('Ligado')).not.toBeInTheDocument()
    leu = true
    expect(await screen.findByText('Ligado', {}, { timeout: 4000 })).toBeInTheDocument()
    expect(sozinho).toHaveBeenCalled()
  })

  test('tempo esgotado: o Atlas abre a página de novo sozinho e pede o código novo; e ainda dá para colar uma chave', async () => {
    const f = criarLigarContasFixture([], { entrarSupabase: true })
    const entrar = vi.spyOn(f, 'supabaseEntrar')
    vi.spyOn(f, 'supabaseCodigo').mockResolvedValueOnce({ ok: false, motivo: 'sem-pedido' })
    montar(f)
    await espera()
    await userEvent.click(screen.getByRole('button', { name: 'Ligar o Supabase' }))
    await userEvent.type(screen.getByLabelText('Código do Supabase'), 'ab12cd34')
    await userEvent.click(screen.getByRole('button', { name: 'Pronto' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Esse código já passou do tempo')
    expect(entrar).toHaveBeenCalledTimes(2)
    await userEvent.click(screen.getByRole('button', { name: 'Prefiro colar uma chave' }))
    expect(screen.getByLabelText('Chave do Supabase')).toBeInTheDocument()
  })
})

// Luiz, 11/12/2026 20h36: a Vercel liga por chave (serve ao computador e à nuvem do GitHub, para colocar no ar pelo celular). A
// validade ganha destaque em verde-limão: com data, a chave vence e a nuvem para de publicar.
test('Vercel: abre a página das chaves ao lado, destaca a validade ("No expiration") e liga com a chave colada', async () => {
  const f = criarLigarContasFixture(['github', 'supabase'])
  montar(f)
  await espera()
  await userEvent.click(screen.getByRole('button', { name: 'Ligar a Vercel' }))
  expect(f.abertasVercel).toBe(1)
  const validade = screen.getByRole('note', { name: 'Atenção à validade da chave' })
  expect(validade).toHaveTextContent('No expiration')
  expect(validade).toHaveTextContent(/vence/)
  expect(screen.getByText(/Create Token/)).toBeInTheDocument()
  await userEvent.type(screen.getByLabelText('Chave da Vercel'), 'curta')
  await userEvent.click(screen.getByRole('button', { name: 'Pronto' }))
  expect(await screen.findByRole('alert')).toHaveTextContent(/não parece a chave/)
  await userEvent.clear(screen.getByLabelText('Chave da Vercel'))
  await userEvent.type(screen.getByLabelText('Chave da Vercel'), 'vcp_' + 'b'.repeat(40))
  await userEvent.click(screen.getByRole('button', { name: 'Pronto' }))
  expect(await screen.findAllByText('Ligado como ze-barbearia')).toHaveLength(2) // o GitHub e a Vercel
  expect(screen.getByRole('button', { name: /Último passo|Continuar/ })).toBeInTheDocument()
})
