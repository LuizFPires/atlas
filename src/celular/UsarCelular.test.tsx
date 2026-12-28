// Luiz, 11/12/2026 18h15 (protótipo aprovado às 18h16): obra 100% no celular = usar. "Colocar no ar" com 1 toque, depois
// "Abrir", "Instalar no celular" (passo a passo do iPhone ou do Android) e "Mandar o link para alguém".
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { CartaoUsar, enderecoSugerido } from './UsarCelular'

const noar = { fase: 'noar' as const, nome: 'talkin', endereco: 'https://talkin.vercel.app', novidade: false, sugestao: null, passos: [], achados: [], erro: null, aviso: null }

test('fora do ar: um botão só, "Colocar no ar", com o endereço sugerido pelo nome da obra', async () => {
  const pedir = vi.fn(async () => {})
  render(<CartaoUsar nome="Talkin" noar={null} ligado={false} pedir={pedir} />)
  const c = screen.getByRole('region', { name: 'Usar o Talkin' })
  expect(c).toHaveTextContent('Seu Talkin está pronto. Falta 1 passo para usar.')
  await userEvent.click(within(c).getByRole('button', { name: 'Colocar no ar' }))
  expect(pedir).toHaveBeenCalledWith('publicar', { acao: 'colocar', nome: 'talkin' })
  expect(await within(c).findByRole('status')).toHaveTextContent(/assim que ligar/)
})

test('no ar: abrir, instalar no celular com o passo a passo do iPhone, e publicar agora', async () => {
  const pedir = vi.fn(async () => {})
  render(<CartaoUsar nome="Talkin" noar={noar} ligado pedir={pedir} sistema="ios" />)
  const c = screen.getByRole('region', { name: 'Usar o Talkin' })
  expect(within(c).getByRole('link', { name: /Abrir o Talkin/ })).toHaveAttribute('href', 'https://talkin.vercel.app')
  await userEvent.click(within(c).getByRole('button', { name: 'Instalar no celular' }))
  const f = screen.getByRole('dialog', { name: 'Instalar no celular' })
  expect(f).toHaveTextContent('Compartilhar')
  expect(f).toHaveTextContent('Adicionar à Tela de Início')
  expect(within(f).getByRole('link', { name: 'Abrir no Safari' })).toHaveAttribute('href', 'https://talkin.vercel.app')
  await userEvent.click(within(c).getByRole('button', { name: 'Publicar agora' }))
  expect(pedir).toHaveBeenCalledWith('publicar', { acao: 'agora' })
})

test('no Android: os passos do Chrome', async () => {
  render(<CartaoUsar nome="Talkin" noar={noar} ligado pedir={vi.fn(async () => {})} sistema="android" />)
  await userEvent.click(screen.getByRole('button', { name: 'Instalar no celular' }))
  const f = screen.getByRole('dialog', { name: 'Instalar no celular' })
  expect(f).toHaveTextContent('Instalar app')
  expect(within(f).getByRole('link', { name: 'Abrir no Chrome' })).toBeInTheDocument()
})

test('endereço sugerido: minúsculas, sem acento nem espaço', () => {
  expect(enderecoSugerido('Agenda da Barbearia do Zé')).toBe('agenda-da-barbearia-do-ze')
  expect(enderecoSugerido('ok')).toBe('ok-app')
})

// Luiz, 11/12/2026 18h26: "precisamos instruir o usuário com login e senha para o primeiro acesso".
test('primeiro acesso: o login é o e-mail do dono; sem senha ainda, o caminho é "Esqueci minha senha" com o código no e-mail', async () => {
  render(<CartaoUsar nome="Talkin" noar={{ ...noar, acesso: { email: 'luiz@empresa.com', senha: false } }} ligado pedir={vi.fn(async () => {})} sistema="ios" />)
  const a = screen.getByRole('group', { name: 'Primeiro acesso' })
  expect(a).toHaveTextContent('luiz@empresa.com')
  expect(a).toHaveTextContent('Esqueci minha senha')
  expect(a).toHaveTextContent(/código de 6 números/)
  expect(within(a).getByRole('button', { name: 'Copiar o login' })).toBeInTheDocument()
})

test('primeiro acesso com a senha já criada no Atlas: usa ela; esqueceu, o mesmo "Esqueci minha senha"', () => {
  render(<CartaoUsar nome="Talkin" noar={{ ...noar, acesso: { email: 'luiz@empresa.com', senha: true } }} ligado pedir={vi.fn(async () => {})} />)
  const a = screen.getByRole('group', { name: 'Primeiro acesso' })
  expect(a).toHaveTextContent('a que você criou no Atlas')
  expect(a).toHaveTextContent('Esqueci minha senha')
})

// Luiz, 11/12/2026 20h08: "Vamos fazer o colocar no ar na nuvem" — com o computador desligado e a nuvem ligada, o pedido vai e a
// nuvem do GitHub coloca no ar (o recado diz isso, em vez de "espera o notebook ligar").
test('computador desligado com a nuvem ligada: "Colocar no ar" vai e o recado diz que a nuvem faz', async () => {
  const pedir = vi.fn(async () => {})
  render(<CartaoUsar nome="talkin" noar={null} ligado={false} naNuvem pedir={pedir} />)
  await userEvent.click(screen.getByRole('button', { name: 'Colocar no ar' }))
  expect(pedir).toHaveBeenCalledWith('publicar', { acao: 'colocar', nome: 'talkin' })
  expect(await screen.findByText(/a nuvem do seu GitHub coloca no ar/)).toBeInTheDocument()
})

// FIO (28/12/2026): sistema com robô ou cobrança só é publicado pelo computador. O celular não promete a nuvem.
test('sistema que só o computador publica: com ele desligado, diz que publica assim que ligar (não promete a nuvem)', async () => {
  render(<CartaoUsar nome="FIO" noar={{ ...noar, soNoComputador: true }} ligado={false} naNuvem pedir={vi.fn(async () => {})} />)
  await userEvent.click(screen.getByRole('button', { name: 'Publicar agora' }))
  expect(await screen.findByRole('status')).toHaveTextContent('O computador está desligado, e só ele publica este sistema. O pedido está guardado: ele publica sozinho assim que o Atlas abrir lá.')
})
