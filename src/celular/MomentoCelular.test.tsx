// Luiz (03/12/2026, obra do Guilherme): pelo celular também, a causa da parada e o que fazer, com um toque.
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { CartaoMomento, precisaAgir } from './MomentoCelular'
import type { MomentoCelular } from '../app/celular-remoto'

const vercel: MomentoCelular = { nivel: 'precisa', selo: 'Precisa de você', rotulo: 'PRECISA DE VOCÊ · 1 TOQUE', titulo: 'A Vercel não publicou sozinha a versão nova do seu sistema.', texto: 'Toque em “Publicar agora”.', fala: 'TEAM_ACCESS_REQUIRED', acoes: ['publicar', 'ajuda', 'diario'], ajuda: [] }

test('Vercel recusou: "Publicar agora" pelo celular manda o notebook publicar', async () => {
  const pedir = vi.fn(async () => {})
  render(<CartaoMomento m={vercel} ligado pedir={pedir} />)
  await userEvent.click(screen.getByRole('button', { name: 'Publicar agora' }))
  expect(pedir).toHaveBeenCalledWith('publicar', { acao: 'agora' })
})

test('parou e o Atlas vai tentar de novo: com a causa, o celular também mostra o cartão', () => {
  const m: MomentoCelular = { nivel: 'esperando', selo: 'Esperando', rotulo: 'PAROU · O ATLAS TENTA DE NOVO', titulo: 'A obra parou. O motivo está abaixo.', texto: 'Vou tentar de novo sozinho.', fala: 'A tela de entrar não abre.', acoes: ['diario'], ajuda: [] }
  expect(precisaAgir(m)).toBe(true)
  render(<CartaoMomento m={m} ligado pedir={vi.fn()} />)
  expect(screen.getByText('A tela de entrar não abre.')).toBeInTheDocument()
})

test('o celular aceita a ação "publicar" que chega do notebook (o botão não some no caminho)', async () => {
  const { lerMomento } = await import('./api')
  const r = lerMomento({ obra_id: 'ponto', nivel: 'precisa', selo: 'Precisa de você', rotulo: 'X', titulo: 'A Vercel não publicou sozinha a versão nova do seu sistema.', texto: 'y', acoes: ['publicar', 'ajuda'], ajuda: [] })
  expect(r?.[1].acoes).toEqual(['publicar', 'ajuda'])
})
