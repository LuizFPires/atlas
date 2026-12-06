import { render, screen } from '@testing-library/react'
import { VendasEquipe } from './VendasEquipe'

test('um só agente num modelo usa a frase no singular; modelo sem agente não aparece', () => {
  render(<VendasEquipe equipe={{ opus: 1, sonnet: 3, haiku: 0 }} />)
  expect(screen.getByRole('heading')).toHaveTextContent('4 especialistas')
  expect(screen.getByText('pensa o projeto')).toBeInTheDocument()
  expect(screen.queryByText(/no Haiku/)).not.toBeInTheDocument()
})

// Enquanto houver alguém no modelo mais leve, a página continua contando isso (o texto acompanha os números do kit).
test('com alguém no Haiku, o texto, o gráfico e a nota falam dos três modelos', () => {
  render(<VendasEquipe equipe={{ opus: 2, sonnet: 11, haiku: 1 }} />)
  expect(screen.getByText(/O plantão fica com o mais leve\./)).toBeInTheDocument()
  expect(screen.getByRole('img', { name: /2 especialistas no Opus, 11 no Sonnet e 1 no Haiku, de 14/ })).toBeInTheDocument()
  expect(screen.getByText(/Opus, Sonnet e Haiku são os modelos do Claude/)).toBeInTheDocument()
})
