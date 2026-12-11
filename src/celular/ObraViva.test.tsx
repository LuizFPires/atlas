// Luiz, 11/12/2026 09h26 (protótipo "B com C" aprovado): a obra mostra que está andando — anel de avanço, equipe trabalhando agora,
// linha do tempo dos andares com o atual aberto e o aviso "Andar pronto!". Leve: só transform/opacity, sem 3D.
import { render, screen, within } from '@testing-library/react'
import { ObraViva, type VivaObra } from './ObraViva'

const AGORA = Date.parse('2026-12-11T12:00:10Z')
const etapas = [
  { n: 1, nome: 'Base', feitas: 4, total: 4 }, { n: 2, nome: 'Agenda', feitas: 5, total: 5 }, { n: 3, nome: 'Avisos', feitas: 3, total: 3 },
  { n: 4, nome: 'Marcação pelo cliente', feitas: 3, total: 7 }, { n: 5, nome: 'Painel do dono', feitas: 0, total: 6 },
  { n: 6, nome: 'Pagamento', feitas: 0, total: 4 }, { n: 7, nome: 'Publicar', feitas: 0, total: 2 },
]
const viva: VivaObra = {
  equipe: [{ sigla: 'PE', quem: 'Pedreiro', oque: 'Escrevendo a tela de entrada', tom: 'ativo' }, { sigla: 'ME', quem: 'Mestre de obras', oque: 'Esperando a etapa acabar', tom: 'espera' }],
  sinal: '2026-12-11T12:00:06Z', etapas, restante: '≈ 6 h',
}
const base = { pct: 62, total: 7, prontos: 3, etapaAtual: { numero: 4, rotulo: 'Marcação pelo cliente' }, pronta: false, noticia: 'Trabalhando em: Marcação pelo cliente.', quando: '2026-12-11T12:00:00Z', agora: () => AGORA }

test('anel de avanço com o número, os andares prontos e quanto falta', () => {
  render(<ObraViva {...base} viva={viva} />)
  const anel = screen.getByRole('progressbar', { name: 'Avanço da obra' })
  expect(anel).toHaveAttribute('aria-valuenow', '62')
  expect(screen.getByText('62,00%')).toBeInTheDocument()
  expect(screen.getByText('3 de 7 andares prontos · ≈ 6 h para acabar')).toBeInTheDocument()
  expect(screen.getByText('ao vivo · sinal há 4 s')).toBeInTheDocument()
})

test('equipe na obra agora: quem trabalha e o que faz; sem equipe, o cartão não aparece', () => {
  const { rerender } = render(<ObraViva {...base} viva={viva} />)
  const eq = screen.getByRole('region', { name: 'Equipe na obra agora' })
  expect(within(eq).getByText('Pedreiro')).toBeInTheDocument()
  expect(eq).toHaveTextContent('Escrevendo a tela de entrada')
  expect(eq).toHaveTextContent('Mestre de obras')
  rerender(<ObraViva {...base} viva={{ ...viva, equipe: [], sinal: null }} />)
  expect(screen.queryByRole('region', { name: 'Equipe na obra agora' })).toBeNull()
  expect(screen.queryByText(/ao vivo/)).toBeNull()
})

test('linha do tempo: andares prontos, o atual aberto com a barra das tarefas, e os que faltam resumidos', () => {
  render(<ObraViva {...base} viva={viva} />)
  const lista = screen.getByRole('list', { name: 'Andares da obra' })
  const atual = within(lista).getByRole('listitem', { current: 'step' })
  expect(atual).toHaveTextContent('Andar 4 · Marcação pelo cliente')
  expect(atual).toHaveTextContent('3 de 7 tarefas')
  expect(within(atual).getByRole('progressbar', { name: 'Tarefas do andar 4' })).toHaveAttribute('aria-valuenow', '43')
  expect(lista).toHaveTextContent('Andar 3 · Avisos')
  expect(lista).toHaveTextContent('Andar 5 · Painel do dono')
  expect(lista).toHaveTextContent('+ 2 andares')
  expect(lista).toHaveTextContent('+ 1 andar pronto')
})

test('andar novo pronto: o aviso aparece', async () => {
  const { rerender } = render(<ObraViva {...base} viva={viva} />)
  expect(screen.queryByText(/pronto! Faltam/)).toBeNull()
  rerender(<ObraViva {...base} prontos={4} etapaAtual={{ numero: 5, rotulo: 'Painel do dono' }} viva={viva} />)
  expect(await screen.findByRole('status')).toHaveTextContent('Andar 4 pronto! Faltam 3.')
})

test('notebook antigo (sem os dados ao vivo): mostra o anel, o andar atual e a última notícia', () => {
  render(<ObraViva {...base} viva={null} />)
  expect(screen.getByRole('progressbar', { name: 'Avanço da obra' })).toBeInTheDocument()
  const atual = within(screen.getByRole('list', { name: 'Andares da obra' })).getByRole('listitem', { current: 'step' })
  expect(atual).toHaveTextContent('Andar 4 · Marcação pelo cliente')
  expect(atual).toHaveTextContent('Trabalhando em: Marcação pelo cliente.')
})

// Luiz, 11/12/2026 18h11 (Talkin 100%, pronto pela nuvem): "O que deveria vir aqui?" — o cartão da linha do tempo ficava vazio.
// Luiz, 11/12/2026 18h59 (opção A aprovada às 19h00): obra pronta = selo "<obra> entregue!", sem o anel fechado nem o cartão vazio.
test('obra pronta: o selo "Talkin entregue!" com os andares e a hora em que terminou; sem anel e sem linha do tempo', () => {
  render(<ObraViva {...base} nome="talkin" pct={100} total={10} prontos={10} pronta etapaAtual={{ numero: 10, rotulo: 'Avatar com rosto' }} noticia="Obra pronta." quando="2026-12-11T20:58:25Z" agora={() => Date.parse('2026-12-11T21:30:00Z')} />)
  const selo = screen.getByRole('region', { name: 'Obra entregue' })
  expect(selo).toHaveTextContent('Talkin entregue!')
  expect(selo).toHaveTextContent('Os 10 andares estão prontos.')
  expect(selo).toHaveTextContent('Terminou hoje às 17h58.')
  expect(screen.queryByRole('progressbar', { name: 'Avanço da obra' })).toBeNull()
  expect(screen.queryByRole('list', { name: 'Andares da obra' })).toBeNull()
})
