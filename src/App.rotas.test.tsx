import { vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import App from './App'
import { TemaProvider } from './tema/tema'

const abrir = (caminho: string) => { window.history.pushState({}, '', caminho); return render(<TemaProvider><App /></TemaProvider>) }
afterEach(() => window.history.pushState({}, '', '/'))

test('/compra/pelo-app mostra a confirmação da compra feita de dentro do Atlas', () => {
  abrir('/compra/pelo-app')
  expect(screen.getByRole('heading', { name: 'Pagamento confirmado.' })).toBeInTheDocument()
})

test('/compra/pelo-app/cancelada avisa que nada foi cobrado', () => {
  abrir('/compra/pelo-app/cancelada')
  expect(screen.getByRole('heading', { name: 'Nada foi cobrado.' })).toBeInTheDocument()
})

test('/r/<código> guarda o código do representante neste aparelho e mostra a página de vendas', () => {
  localStorage.clear()
  abrir('/r/MARINA')
  expect(localStorage.getItem('atlas.representante')).toBe('marina')
  expect(window.location.pathname).toBe('/')
  expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Sem saber programar')
})

// Luiz (12/12/2026, 19h53): quem abre o link do representante já quer comprar — a página abre direto nos planos, sem o clique em "Quero o meu".
test('/r/<código> abre a página de vendas já rolada até os planos', () => {
  localStorage.clear()
  const rolar = vi.fn()
  const antes = Element.prototype.scrollIntoView
  Element.prototype.scrollIntoView = rolar
  try {
    abrir('/r/luiz10')
    expect(rolar).toHaveBeenCalled()
    expect(rolar.mock.contexts[0]).toBe(document.getElementById('preco'))
    expect(window.location.hash).toBe('#preco')
    expect(window.location.search).toBe('?r=luiz10')
  } finally { Element.prototype.scrollIntoView = antes }
})

test('/?r=<código> (link aberto de novo no Safari ou repassado) também guarda o código', () => {
  localStorage.clear()
  abrir('/?r=Marina#preco')
  expect(localStorage.getItem('atlas.representante')).toBe('marina')
})

test('a página de vendas aberta normalmente (sem o link) começa do topo', () => {
  const rolar = vi.fn()
  const antes = Element.prototype.scrollIntoView
  Element.prototype.scrollIntoView = rolar
  try {
    abrir('/')
    expect(rolar).not.toHaveBeenCalled()
  } finally { Element.prototype.scrollIntoView = antes }
})

test('/representante abre a entrada do painel do representante', async () => {
  abrir('/representante')
  expect(await screen.findByRole('heading', { name: /Entrar no seu painel|Olá,/ })).toBeInTheDocument()
})

test('o link de criar senha que cai na página inicial vai para o painel do representante, se foi ele quem pediu neste aparelho', async () => {
  localStorage.setItem('atlas.representante.senha-pedida', String(Date.now()))
  abrir('/#access_token=tok-1&type=recovery')
  expect(await screen.findByRole('heading', { name: 'Crie a sua senha' })).toBeInTheDocument()
  expect(window.location.pathname).toBe('/representante')
  localStorage.clear()
})

test('sem o pedido neste aparelho, a página inicial continua sendo a de vendas', () => {
  localStorage.clear()
  abrir('/#access_token=tok-1&type=recovery')
  expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Sem saber programar')
})
