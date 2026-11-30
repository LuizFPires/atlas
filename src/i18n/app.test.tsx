import { render, screen } from '@testing-library/react'
import { idiomaAntesDeAtivar, ProvedorIdioma, useTextos } from './app'

test('antes de ativar: português, salvo ?idioma=en (o idioma do computador não decide)', () => {
  expect(idiomaAntesDeAtivar('?idioma=en')).toBe('en')
  expect(idiomaAntesDeAtivar('')).toBe('pt')
  expect(idiomaAntesDeAtivar('?idioma=xx')).toBe('pt')
})

test('useTextos escolhe o dicionário do idioma do provedor (sem provedor: português)', () => {
  const Oi = () => <span>{useTextos({ pt: 'Olá', en: 'Hi' })}</span>
  const { rerender } = render(<Oi />)
  expect(screen.getByText('Olá')).toBeInTheDocument()
  rerender(<ProvedorIdioma value="en"><Oi /></ProvedorIdioma>)
  expect(screen.getByText('Hi')).toBeInTheDocument()
})

test('em inglês a tela passa pelo dicionário; em português nada muda', async () => {
  const { usarIdiomaNaTela } = await import('./app')
  const { container } = render(<main><button type="button">Nova obra</button><p>Minhas obras</p></main>)
  expect(usarIdiomaNaTela('pt', container)).toBeUndefined()
  expect(screen.getByRole('button', { name: 'Nova obra' })).toBeInTheDocument()
  const desligar = usarIdiomaNaTela('en', container)
  expect(screen.getByRole('button', { name: 'New project' })).toBeInTheDocument()
  expect(screen.getByText('My projects')).toBeInTheDocument()
  expect(document.documentElement.lang).toBe('en')
  desligar?.()
  usarIdiomaNaTela('pt', container)
})
