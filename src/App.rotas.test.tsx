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
