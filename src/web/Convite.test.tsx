// Convite do representante (protótipo aprovado em 07/12/2026, telas 3 e 4): contrato → "Li e aceito" → senha → painel.
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Convite } from './Convite'
import { criarConviteFixture } from './convite-api'
import { tokenDoConvite } from './convite-api'
import { Login } from './Login'

const TOKEN = 'a'.repeat(64)

test('o token vem só do #t= do link', () => {
  expect(tokenDoConvite(`#t=${TOKEN}`)).toBe(TOKEN)
  expect(tokenDoConvite('#t=xyz')).toBe('')
})

test('convite: lê o resumo e o contrato; só continua com o "Li e aceito"; cria a senha e entra no painel', async () => {
  const api = criarConviteFixture()
  const entrar = vi.fn(async () => true)
  render(<Convite api={api} token={TOKEN} entrar={entrar} />)
  expect(await screen.findByRole('heading', { name: /Bem-vindo, App Bom Dia/ })).toBeInTheDocument()
  expect(screen.getByRole('region', { name: 'Contrato' })).toHaveTextContent('CONTRATO DE REPRESENTAÇÃO COMERCIAL AUTÔNOMA')
  const seguir = screen.getByRole('button', { name: /Aceitar e continuar/ })
  expect(seguir).toBeDisabled()
  await userEvent.click(screen.getByRole('checkbox', { name: 'Li o contrato inteiro e aceito as condições.' }))
  await userEvent.click(seguir)
  expect(await screen.findByRole('heading', { name: 'Crie a sua senha' })).toBeInTheDocument()
  expect(screen.getByText('appbomdia@gmail.com')).toBeInTheDocument()
  await userEvent.type(screen.getByLabelText('Senha'), 'senha-boa-123')
  await userEvent.type(screen.getByLabelText('Repita a senha'), 'senha-boa-124')
  await userEvent.click(screen.getByRole('button', { name: /Criar a minha conta/ }))
  expect(await screen.findByRole('alert')).toHaveTextContent('As duas senhas não estão iguais.')
  await userEvent.clear(screen.getByLabelText('Repita a senha'))
  await userEvent.type(screen.getByLabelText('Repita a senha'), 'senha-boa-123')
  await userEvent.click(screen.getByRole('button', { name: /Criar a minha conta/ }))
  expect(api.aceitos).toEqual([{ token: TOKEN, versao: 'exemplo', senha: 'senha-boa-123' }])
  expect(entrar).toHaveBeenCalledWith('appbomdia@gmail.com', 'senha-boa-123')
})

test('convite que não vale mais: explica e leva ao Login', async () => {
  render(<Convite api={criarConviteFixture()} token={'b'.repeat(64)} entrar={vi.fn()} />)
  expect(await screen.findByRole('alert')).toHaveTextContent('Este convite não vale mais.')
  expect(screen.getByRole('link', { name: 'Ir para o Login' })).toHaveAttribute('href', '/login')
})

test('Login: e-mail de administrador vai para o painel de admin; de representante, para o painel dele', async () => {
  const destinos: string[] = []
  const admin = { entrar: vi.fn(async () => ({ ok: true as const })), eu: vi.fn(async () => ({ ok: true as const, email: 'luiz@atlas.com' })), sair: vi.fn() }
  const rep = { entrar: vi.fn(async () => ({ ok: true as const })), recuperarSenha: vi.fn(async () => ({ ok: true as const })) }
  const { unmount } = render(<Login admin={admin} rep={rep} ir={(d) => destinos.push(d)} />)
  await userEvent.type(screen.getByLabelText('E-mail'), 'luiz@atlas.com')
  await userEvent.type(screen.getByLabelText('Senha'), 'x12345678')
  await userEvent.click(screen.getByRole('button', { name: /Entrar/ }))
  expect(destinos).toEqual(['/admin'])
  unmount()
  admin.eu.mockResolvedValueOnce({ ok: false, mensagem: 'Esta conta não é de administrador.' } as never)
  render(<Login admin={admin} rep={rep} ir={(d) => destinos.push(d)} />)
  await userEvent.type(screen.getByLabelText('E-mail'), 'appbomdia@gmail.com')
  await userEvent.type(screen.getByLabelText('Senha'), 'x12345678')
  await userEvent.click(screen.getByRole('button', { name: /Entrar/ }))
  expect(admin.sair).toHaveBeenCalled()
  expect(rep.entrar).toHaveBeenCalledWith('appbomdia@gmail.com', 'x12345678')
  expect(destinos).toEqual(['/admin', '/representante'])
})

test('Login: senha errada aparece na tela; "Esqueci minha senha" pede o e-mail de trocar', async () => {
  const admin = { entrar: vi.fn(async () => ({ ok: false as const, mensagem: 'E-mail ou senha incorretos.' })), eu: vi.fn(), sair: vi.fn() }
  const rep = { entrar: vi.fn(), recuperarSenha: vi.fn(async () => ({ ok: true as const })) }
  render(<Login admin={admin} rep={rep} ir={vi.fn()} />)
  await userEvent.type(screen.getByLabelText('E-mail'), 'x@y.com')
  await userEvent.type(screen.getByLabelText('Senha'), 'errada123')
  await userEvent.click(screen.getByRole('button', { name: /Entrar/ }))
  expect(await screen.findByRole('alert')).toHaveTextContent('E-mail ou senha incorretos.')
  await userEvent.click(screen.getByRole('button', { name: 'Esqueci minha senha' }))
  expect(rep.recuperarSenha).toHaveBeenCalledWith('x@y.com')
})

// Luiz (13/12/2026 17h37): o "Entrar" do topo do site cai aqui também; o cliente acha o caminho da conta dele.
test('Login: o cliente tem o caminho para a conta dele (código pelo e-mail)', () => {
  render(<Login admin={{ entrar: vi.fn(), eu: vi.fn(), sair: vi.fn() }} rep={{ entrar: vi.fn(), recuperarSenha: vi.fn() }} ir={vi.fn()} />)
  expect(screen.getByRole('link', { name: /Sou cliente/ })).toHaveAttribute('href', '/conta')
})
