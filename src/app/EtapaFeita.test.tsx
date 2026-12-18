// Luiz (18/12/2026 05h15, 05h42 e 05h52): tocar numa etapa já feita mostra o que foi decidido, com o selo "Guardado".
// Nada é refeito sozinho: mudar é sempre um toque explícito (e o visual pede confirmação).
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { TemaProvider } from '../tema/tema'
import { EtapaFeita } from './EtapaFeita'
import { criarConsultaFixture } from './ponte-consulta'

const OBRA = { nome: 'App da mesa de bolsa', pasta: 'C:/Atlas/Obras/app-da-mesa-de-bolsa' }
const QUANDO = '2026-12-17T22:14:00-03:00'
const consulta = criarConsultaFixture({
  ideia: { relato: 'Quero um app para a minha mesa de bolsa, com as recomendações do dia.', quando: QUANDO },
  estilo: { tipo: 'jeito', nome: 'Cofre', de: 'Topo escuro e folha clara, como app de banco.', cores: { fundo: '#f3f3f8', topo: '#141420', destaque: '#6d5cf2' }, telas: [{ nome: 'celular-1', html: '<p>oi</p>' }, { nome: 'celular-2', html: '<p>ola</p>' }], quando: QUANDO },
  batismo: { nome: 'Pregão', slogan: 'Cada sinal no lugar certo.', logo: { tipo: 'icone', id: 'estrela' }, quando: QUANDO },
})

function montar(etapa: 'ideia' | 'estilo' | 'batismo', c = consulta, volta: 'telas' | 'batismo' = 'telas') {
  const onVoltar = vi.fn(), onMudar = vi.fn()
  render(<TemaProvider><EtapaFeita etapa={etapa} obra={OBRA} consulta={c} volta={volta} onVoltar={onVoltar} onMudar={onMudar} /></TemaProvider>)
  return { onVoltar, onMudar }
}
const clicar = (nome: string | RegExp) => userEvent.click(screen.getByRole('button', { name: nome }))

test('o visual mostra o jeito, as cores e as telas guardadas, com o selo Guardado', async () => {
  montar('estilo')
  expect(await screen.findByRole('heading', { name: 'O visual que você escolheu' })).toBeInTheDocument()
  expect(screen.getByText('GUARDADO')).toBeInTheDocument()
  expect(screen.getByText('Cofre')).toBeInTheDocument()
  expect(screen.getByText('Topo escuro e folha clara, como app de banco.')).toBeInTheDocument()
  expect(screen.getByTitle('Tela 1 do visual guardado')).toHaveAttribute('sandbox', '')
  expect(screen.getByTitle('Tela 2 do visual guardado')).toBeInTheDocument()
  expect(screen.getByText(/ESCOLHIDO EM 17\/12/)).toBeInTheDocument()
})

test('"Voltar para o protótipo" volta sem mudar nada', async () => {
  const { onVoltar, onMudar } = montar('estilo')
  await screen.findByText('Cofre')
  await clicar('Voltar para o protótipo →')
  expect(onVoltar).toHaveBeenCalled()
  expect(onMudar).not.toHaveBeenCalled()
})

test('o rótulo de voltar diz para onde volta', async () => {
  montar('estilo', consulta, 'batismo')
  expect(await screen.findByRole('button', { name: 'Voltar para o nome →' })).toBeInTheDocument()
})

test('mudar o visual pede confirmação e explica o que acontece', async () => {
  const { onMudar } = montar('estilo')
  await screen.findByText('Cofre')
  await clicar('Mudar o visual')
  expect(screen.getByRole('dialog', { name: 'Mudar o visual?' })).toHaveTextContent('pintadas de novo')
  await clicar('Manter o Cofre')
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(onMudar).not.toHaveBeenCalled()
  await clicar('Mudar o visual')
  await clicar('Sim, escolher outro visual')
  expect(onMudar).toHaveBeenCalled()
})

test('a ideia mostra o que foi contado; acrescentar leva para a ideia', async () => {
  const { onMudar } = montar('ideia')
  expect(await screen.findByRole('heading', { name: 'A ideia que você contou' })).toBeInTheDocument()
  expect(screen.getByText('Quero um app para a minha mesa de bolsa, com as recomendações do dia.')).toBeInTheDocument()
  await clicar('Acrescentar ou mudar a ideia')
  expect(onMudar).toHaveBeenCalled()
})

test('o nome mostra o nome, o slogan e a logo guardados', async () => {
  const { onMudar } = montar('batismo')
  expect(await screen.findByRole('heading', { name: 'O nome do seu sistema' })).toBeInTheDocument()
  expect(screen.getByText('Pregão')).toBeInTheDocument()
  expect(screen.getByText('Cada sinal no lugar certo.')).toBeInTheDocument()
  await clicar('Escolher outro nome')
  expect(onMudar).toHaveBeenCalled()
})

test('sem nada guardado, abre direto a etapa para fazer (não mostra tela vazia)', async () => {
  const { onMudar } = montar('batismo', criarConsultaFixture({}))
  await vi.waitFor(() => expect(onMudar).toHaveBeenCalled())
})

test('se não der para ler, também abre a etapa (nunca trava)', async () => {
  const { onMudar } = montar('estilo', { ler: (async () => { throw new Error('x') }) as never })
  await vi.waitFor(() => expect(onMudar).toHaveBeenCalled())
})
