import { fireEvent, render, screen } from '@testing-library/react'
import { AvisoPlano } from './AvisoPlano'
import { ContextoPlanoAtlas } from './plano-atlas'
import { TestarIdeia } from './TestarIdeia'
import { criarTestarFixture } from './ponte-testar'

// Planos (Luiz, 28/11/2026): o que o plano não libera explica e leva aos planos; nada mais trava.
test('aviso de plano: diz o que é, o plano que libera e o plano de hoje, com o link para os planos', () => {
  const fechar = vi.fn()
  render(<AvisoPlano recurso="lojas" plano="team" onFechar={fechar} />)
  expect(screen.getByRole('heading', { name: 'Disponível no plano Master' })).toBeInTheDocument()
  expect(screen.getByText(/App Store e no Google Play/)).toBeInTheDocument()
  expect(screen.getByText('Team')).toBeInTheDocument()
  expect(screen.getByRole('link', { name: /Ver os planos/ })).toHaveAttribute('href', 'https://atlas-ia.app.br/#preco')
  fireEvent.click(screen.getByRole('button', { name: 'Agora não' }))
  expect(fechar).toHaveBeenCalled()
})

test('Testar a ideia no Start: só até 100 pessoas; as outras quantidades dizem o plano', async () => {
  const ponte = { ...criarTestarFixture(), listar: async () => [] }
  render(<ContextoPlanoAtlas.Provider value="start"><TestarIdeia pasta="p" nome="Ponto" ponte={ponte} /></ContextoPlanoAtlas.Provider>)
  fireEvent.click(await screen.findByRole('button', { name: /Criar o primeiro teste|Novo teste|Testar a ideia/ }))
  const q100 = await screen.findByRole('radio', { name: /^100/ })
  expect(q100).toHaveAttribute('aria-checked', 'true')
  expect(screen.getByRole('radio', { name: /^500.*no plano Team/ })).toBeDisabled()
  expect(screen.getByRole('radio', { name: /^1\.000.*no plano Master/ })).toBeDisabled()
})
