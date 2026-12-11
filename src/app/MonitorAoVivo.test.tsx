// Luiz, 11/12/2026 14h24: o mesmo monitor "ao vivo" do celular no painel do Atlas no computador.
import { render, screen, within } from '@testing-library/react'
import { MonitorAoVivo } from './MonitorAoVivo'

test('mostra as últimas ações da obra, a mais nova em cima, e atualiza sozinho', async () => {
  let linhas: Array<{ t: string; ic: string; txt: string; arq?: string }> = [
    { t: '2026-12-11T17:20:01.000Z', ic: 'ler', txt: 'Lendo os arquivos da obra', arq: 'PLAN.md' },
    { t: '2026-12-11T17:20:04.000Z', ic: 'escrever', txt: 'Escrevendo o código', arq: 'src/telas/Reuniao.tsx' },
  ]
  const painel = { atividade: async () => linhas }
  render(<MonitorAoVivo painel={painel} pasta="talkin" intervaloMs={20} />)
  const lista = await screen.findByRole('list', { name: 'Agora na obra, ao vivo' })
  const itens = within(lista).getAllByRole('listitem')
  expect(itens[0]).toHaveTextContent('Escrevendo o código')
  expect(itens[0]).toHaveTextContent('src/telas/Reuniao.tsx')
  expect(itens[1]).toHaveTextContent('Lendo os arquivos da obra')
  linhas = [...linhas, { t: '2026-12-11T17:20:08.000Z', ic: 'testar', txt: 'Testando o que foi feito' }]
  expect(await screen.findByText('Testando o que foi feito')).toBeInTheDocument()
  expect(within(screen.getByRole('list', { name: 'Agora na obra, ao vivo' })).getAllByRole('listitem')[0]).toHaveTextContent('Testando o que foi feito')
})

test('sem ninguém trabalhando (sem ações) ou Atlas antigo: o monitor não aparece', async () => {
  const { container } = render(<MonitorAoVivo painel={{ atividade: async () => [] }} pasta="talkin" intervaloMs={20} />)
  await new Promise((r) => setTimeout(r, 60))
  expect(container).toBeEmptyDOMElement()
  const r2 = render(<MonitorAoVivo painel={{}} pasta="talkin" intervaloMs={20} />)
  expect(r2.container).toBeEmptyDOMElement()
})
