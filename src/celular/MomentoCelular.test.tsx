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

// Luiz (22/12/2026, "um problema, um botão" aprovado): no celular, um botão em destaque por aviso.
describe('um botão em destaque', () => {
  const destaque = () => screen.getAllByRole('button').filter((b) => b.classList.contains('cel-botao') && !b.classList.contains('cel-botao--sec')).map((b) => b.textContent)
  test('Vercel recusou: só "Publicar agora" em destaque; Claude vira link e "Depois" vira o ×', () => {
    render(<CartaoMomento m={vercel} ligado pedir={vi.fn()} />)
    expect(destaque()).toEqual(['Publicar agora'])
    expect(screen.getByRole('button', { name: 'Não entendeu? Fale com o Claude' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Depois' })).toHaveTextContent('×')
  })
  test('parou com Claude e tentar: o destaque é "Resolver com o Claude"; tentar de novo fica discreto', () => {
    const m: MomentoCelular = { nivel: 'defeito', selo: 'Com defeito', rotulo: 'X', titulo: 'A obra parou.', texto: '', acoes: ['tentar', 'ajuda'], ajuda: [] }
    render(<CartaoMomento m={m} ligado pedir={vi.fn()} />)
    expect(destaque()).toEqual(['Resolver com o Claude'])
    expect(screen.getByRole('button', { name: 'ou tentar de novo' })).toBeInTheDocument()
  })
  test('falta conta: o destaque é ligar a conta', () => {
    const m: MomentoCelular = { nivel: 'precisa', selo: 'Precisa de você', rotulo: 'X', titulo: 'Falta ligar o GitHub.', texto: '', acoes: ['contas', 'ajuda'], conta: 'GitHub', ajuda: [] }
    render(<CartaoMomento m={m} ligado pedir={vi.fn()} onContas={vi.fn()} />)
    expect(destaque()).toEqual(['Ligar o GitHub pelo celular'])
  })
})

test('pergunta longa: o cartão mostra o começo e "Ler tudo" abre o texto inteiro', async () => {
  const m: MomentoCelular = { nivel: 'precisa', selo: 'Precisa de você', rotulo: 'ESCOLHA COMO SEGUIR', titulo: 'A obra precisa que você escolha como seguir.', texto: '', fala: 'Começo.', falaToda: 'Começo. A senha precisa ser trocada.', opcoes: [{ rotulo: 'Autorizar', explica: 'x', recomendada: true }], acoes: [], ajuda: [] }
  render(<CartaoMomento m={m} ligado pedir={vi.fn()} />)
  expect(screen.queryByText(/precisa ser trocada/)).toBeNull()
  await userEvent.click(screen.getByRole('button', { name: 'Ler tudo' }))
  expect(screen.getByText(/precisa ser trocada/)).toBeInTheDocument()
})
