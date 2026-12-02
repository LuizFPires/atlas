import { render, screen } from '@testing-library/react'
import { VendasEquipe } from './VendasEquipe'

test('um só agente num modelo usa a frase no singular; modelo sem agente não aparece', () => {
  render(<VendasEquipe equipe={{ opus: 1, sonnet: 3, haiku: 0 }} />)
  expect(screen.getByRole('heading')).toHaveTextContent('4 especialistas')
  expect(screen.getByText('pensa o projeto')).toBeInTheDocument()
  expect(screen.queryByText(/no Haiku/)).not.toBeInTheDocument()
})
