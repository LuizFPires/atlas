import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { TemaProvider } from '../tema/tema'
import { Representante } from './Representante'
import { criarRepresentanteFixture } from './representante-fixture'

// M91 (Luiz, 04 e 05/12/2026): o painel do representante. Entra com e-mail e senha; vê a carteira, a faixa e os recebimentos.
describe('painel do representante', () => {
  beforeEach(() => { sessionStorage.clear(); localStorage.clear(); window.history.replaceState(null, '', '/representante') })
  const abrir = (api = criarRepresentanteFixture()) => { render(<TemaProvider><Representante api={api} /></TemaProvider>); return api }
  const entrar = async (api = criarRepresentanteFixture()) => {
    abrir(api)
    await userEvent.type(await screen.findByLabelText('Seu e-mail'), 'marina@exemplo.com.br')
    await userEvent.type(screen.getByLabelText('Senha'), 'senha-de-teste')
    await userEvent.click(screen.getByRole('button', { name: /^Entrar/ }))
    await screen.findByRole('heading', { name: /Olá, Marina/ })
    return api
  }

  it('começa pedindo e-mail e senha, e explica o primeiro acesso', async () => {
    abrir()
    expect(await screen.findByRole('heading', { name: 'Entrar no seu painel' })).toBeInTheDocument()
    expect(screen.getByText(/É o seu primeiro acesso\? Escreva o seu e-mail e toque em “Criar ou trocar a minha senha”/)).toBeInTheDocument()
  })

  it('e-mail ou senha errados: a frase do erro aparece e a senha não fica guardada', async () => {
    const api = criarRepresentanteFixture()
    api.entrar = async () => ({ ok: false, mensagem: 'E-mail ou senha incorretos.' })
    abrir(api)
    await userEvent.type(await screen.findByLabelText('Seu e-mail'), 'marina@exemplo.com.br')
    await userEvent.type(screen.getByLabelText('Senha'), 'errada')
    await userEvent.click(screen.getByRole('button', { name: /^Entrar/ }))
    expect(await screen.findByRole('alert')).toHaveTextContent('E-mail ou senha incorretos.')
    expect(JSON.stringify({ ...sessionStorage, ...localStorage })).not.toContain('errada')
  })

  it('quem não é representante vê a explicação do servidor e continua na entrada', async () => {
    const api = criarRepresentanteFixture()
    api.eu = async () => ({ ok: false, mensagem: 'Esse e-mail não é de um representante do Atlas. Confira se entrou com o mesmo e-mail do seu cadastro.' })
    abrir(api)
    await userEvent.type(await screen.findByLabelText('Seu e-mail'), 'outro@exemplo.com.br')
    await userEvent.type(screen.getByLabelText('Senha'), 'qualquer-senha')
    await userEvent.click(screen.getByRole('button', { name: /^Entrar/ }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Esse e-mail não é de um representante do Atlas')
    expect(screen.getByRole('heading', { name: 'Entrar no seu painel' })).toBeInTheDocument()
  })

  it('criar ou trocar a senha: pede o e-mail de criar senha e avisa para olhar a caixa de entrada', async () => {
    const api = criarRepresentanteFixture()
    const pedidos: string[] = []
    api.recuperarSenha = async (e) => { pedidos.push(e); return { ok: true } }
    abrir(api)
    await userEvent.type(await screen.findByLabelText('Seu e-mail'), 'marina@exemplo.com.br')
    await userEvent.click(screen.getByRole('button', { name: 'Criar ou trocar a minha senha' }))
    expect(await screen.findByRole('status')).toHaveTextContent(/enviamos um link para você criar a sua senha/)
    expect(pedidos).toEqual(['marina@exemplo.com.br'])
  })

  it('o link do e-mail abre "Crie a sua senha"; senhas diferentes são recusadas; depois de salvar volta para a entrada', async () => {
    window.history.replaceState(null, '', '/representante#access_token=tok-123&type=recovery')
    const api = criarRepresentanteFixture()
    const gravadas: string[] = []
    api.definirNovaSenha = async (t, s) => { gravadas.push(`${t}:${s.length}`); return { ok: true } }
    abrir(api)
    expect(await screen.findByRole('heading', { name: 'Crie a sua senha' })).toBeInTheDocument()
    expect(window.location.hash).toBe('')
    await userEvent.type(screen.getByLabelText('Senha nova'), 'senha-bem-forte')
    await userEvent.type(screen.getByLabelText('Repita a senha nova'), 'senha-diferente')
    await userEvent.click(screen.getByRole('button', { name: /Salvar a minha senha/ }))
    expect(await screen.findByRole('alert')).toHaveTextContent('As duas senhas não são iguais')
    await userEvent.clear(screen.getByLabelText('Repita a senha nova'))
    await userEvent.type(screen.getByLabelText('Repita a senha nova'), 'senha-bem-forte')
    await userEvent.click(screen.getByRole('button', { name: /Salvar a minha senha/ }))
    expect(await screen.findByRole('heading', { name: 'Entrar no seu painel' })).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('Senha salva. Agora é só entrar.')
    expect(gravadas).toEqual(['tok-123:15'])
  })

  it('início: quanto recebe no mês, a faixa, quanto falta para a próxima, o link e o código', async () => {
    await entrar()
    const resumo = screen.getByRole('group', { name: 'Seu mês até agora' })
    expect(within(resumo).getByText('R$ 31.223,89')).toBeInTheDocument()
    expect(within(resumo).getByText('25,00%')).toBeInTheDocument()
    expect(within(resumo).getByText('438')).toBeInTheDocument()
    expect(screen.getByText(/Faltam R\$ 19.914,00 de faturamento neste mês para a sua faixa do mês que vem subir para 27,50%/)).toBeInTheDocument()
    expect(screen.getByText('atlas-ia.app.br/r/marina')).toBeInTheDocument()
    expect(screen.getByText(/O faturamento bruto da carteira define a faixa. O percentual é aplicado sobre o valor líquido/)).toBeInTheDocument()
  })

  it('recebimentos: mês a mês com a faixa que valia, e a regra do pagamento depois da nota', async () => {
    await entrar()
    await userEvent.click(screen.getByRole('link', { name: 'Recebimentos' }))
    await userEvent.click(await screen.findByRole('tab', { name: 'Mês a mês' }))
    const lista = await screen.findByRole('region', { name: 'Recebimentos mês a mês' })
    const mesAberto = within(lista).getByRole('group', { name: /mês em andamento/ })
    expect(within(mesAberto).getByText('R$ 31.223,89')).toBeInTheDocument()
    expect(within(lista).getAllByRole('group').length).toBeGreaterThanOrEqual(3)
    expect(screen.getByText(/O pagamento é liberado uma vez por mês, depois que a nota fiscal do mês é conferida/)).toBeInTheDocument()
  })

  it('suspenso: o painel avisa, sem esconder a carteira', async () => {
    const api = criarRepresentanteFixture({ situacao: 'suspenso' })
    await entrar(api)
    expect(screen.getByRole('status', { name: 'Sua situação' })).toHaveTextContent(/Você está suspenso: o seu link não recebe vendas novas/)
    expect(screen.getByRole('group', { name: 'Seu mês até agora' })).toBeInTheDocument()
  })

  it('sair volta para a entrada', async () => {
    await entrar()
    await userEvent.click(screen.getByRole('button', { name: 'Sair' }))
    expect(await screen.findByRole('heading', { name: 'Entrar no seu painel' })).toBeInTheDocument()
  })
})

// M157 (Luiz, 13/12/2026): o painel do representante também em inglês, no idioma que ele escolhe (fica guardado no navegador).
describe('idioma do painel', () => {
  afterEach(() => { document.cookie = 'atlas_idioma=; max-age=0; path=/'; document.documentElement.lang = 'pt-BR' })
  test('na entrada, "English" põe a tela em inglês e a escolha fica guardada; "Português" volta', async () => {
    const user = userEvent.setup()
    render(<TemaProvider><Representante api={criarRepresentanteFixture()} /></TemaProvider>)
    await user.click(screen.getByRole('button', { name: 'English' }))
    expect(await screen.findByRole('heading', { name: 'Sign in to your panel' })).toBeInTheDocument()
    expect(document.documentElement.lang).toBe('en')
    expect(document.cookie).toContain('atlas_idioma=en')
    await user.click(screen.getByRole('button', { name: 'Português' }))
    expect(await screen.findByRole('heading', { name: 'Entrar no seu painel' })).toBeInTheDocument()
  })
  // M157 item 3: o cadastro guarda o idioma; o painel abre nele (sem escolha no navegador) e a troca no painel vai para o cadastro.
  test('já logado: abre no idioma do cadastro; trocar no menu guarda no cadastro com o fuso do aparelho', async () => {
    const api = criarRepresentanteFixture()
    api.entrar('marina@exemplo.com.br', 'x')
    const eu = api.eu
    api.eu = async () => { const r = await eu(); return r.ok ? { ...r, idioma: 'en' as const } : r }
    const salvar = vi.spyOn(api, 'salvarIdioma')
    const user = userEvent.setup()
    render(<TemaProvider><Representante api={api} /></TemaProvider>)
    expect(await screen.findByRole('button', { name: 'English' })).toHaveAttribute('aria-pressed', 'true')
    await user.click(screen.getByRole('button', { name: 'Português' }))
    expect(salvar).toHaveBeenCalledWith('pt', expect.any(String))
  })
})
