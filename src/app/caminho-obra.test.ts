import { expect, test } from 'vitest'
import { caminhoDaObra, fraseDoCaminho, type EntradaCaminho } from './caminho-obra'
import { SEM_OBJETIVO } from './ponte-objetivo'

const etapa = (nome: string, pct: number) => ({ n: 1, nome, pct, feitas: 0, total: 1 }) as unknown as EntradaCaminho['estado']['etapas'][number]
const base: EntradaCaminho = { estado: { etapas: [etapa('Cadastro', 100)], agora: [] }, sit: 'concluida', momento: { nivel: 'pronta', titulo: '' }, noAr: true, pedidos: [], prontas: [], objetivo: { ...SEM_OBJETIVO, texto: 'O FIO anota sozinho' } }
const c = (m: Partial<EntradaCaminho>) => caminhoDaObra({ ...base, ...m })
const agora = (x: ReturnType<typeof c>) => x.passos.find((p) => p.agora)?.nome

test('no ar NÃO é funcionando: sem a prova do dono, falta testar (FIO, 27/12/2026)', () => {
  expect(c({})).toMatchObject({ modo: 'cartao', tom: 'voce', acao: 'testar' }); expect(agora(c({}))).toBe('Testar de verdade')
  expect(c({ objetivo: SEM_OBJETIVO })).toMatchObject({ acao: 'objetivo' })
  expect(c({ objetivo: { ...base.objetivo, provadoEm: '2026-12-27T07:40:00Z' } })).toMatchObject({ modo: 'linha', tom: 'funcionando', titulo: 'Funcionando.' })
})
test('o caminho do FIO: construir o conserto, publicar, testar; um passo de cada vez', () => {
  const conserto = { nome: 'O FIO responde…', titulo: 'FIO volta a entender as mensagens' }
  const a = c({ sit: 'andando', momento: { nivel: 'trabalhando', titulo: 'x' }, pedidos: [{ ...conserto, status: 'em-andamento' }] })
  expect(a).toMatchObject({ modo: 'linha', tom: 'andando', titulo: 'Construindo: FIO volta a entender as mensagens.', texto: 'Faltam 2 passos para funcionar. O Atlas chama você quando precisar.' })
  const b = c({ pedidos: [{ ...conserto, status: 'para-conferir' }] })
  expect(b).toMatchObject({ modo: 'cartao', acao: 'publicar', botao: 'Publicar agora' }); expect(fraseDoCaminho(b)).toBe('Precisa de você: Uma mudança ficou pronta. Falta publicar')
})
test('testou e não funcionou, com o conserto desenhado: aprovar vem antes de testar de novo; sem falha, o desenho não atrapalha', () => {
  const prontas = [{ titulo: 'FIO volta a entender' }]
  expect(c({ prontas, objetivo: { ...base.objetivo, falhouEm: '2026-12-27T07:00:00Z' } })).toMatchObject({ acao: 'pedidos' })
  expect(c({ prontas })).toMatchObject({ acao: 'testar' })
})
test('obra nova: construindo é linha; construída é colocar no ar; parada com motivo não cria um segundo botão', () => {
  const nova = { noAr: false, objetivo: SEM_OBJETIVO, estado: { etapas: [etapa('Cadastro', 40)], agora: [] } }
  expect(c({ ...nova, sit: 'andando', momento: { nivel: 'trabalhando', titulo: '' } })).toMatchObject({ modo: 'linha', titulo: 'Construindo o sistema.', texto: 'Faltam 3 passos para funcionar. O Atlas chama você quando precisar.' })
  expect(c({ noAr: false })).toMatchObject({ modo: 'cartao', acao: 'no-ar' })
  const parada = c({ sit: 'precisa-de-voce', momento: { nivel: 'precisa', titulo: 'O GitHub saiu deste computador.' } })
  expect(parada).toMatchObject({ modo: 'linha', tom: 'voce', titulo: 'O GitHub saiu deste computador.' }); expect(parada.acao).toBeUndefined()
})
test('ninguém trabalhando: não diz "construindo"', () => {
  const x = c({ sit: 'andando', momento: { nivel: 'esperando', titulo: 'Ninguém trabalhando agora.' }, pedidos: [{ nome: 'x', titulo: 'y', status: 'em-andamento' }] })
  expect(x).toMatchObject({ modo: 'linha', titulo: 'Ninguém trabalhando agora.', texto: 'Faltam 2 passos para funcionar.' })
})
test('publicou depois do teste: continua funcionando e sugere testar de novo', () => {
  expect(c({ objetivo: { ...base.objetivo, provadoEm: '2026-12-27T07:40:00Z', mudouDepois: true } })).toMatchObject({ modo: 'linha', tom: 'funcionando', botao: 'Testar de novo' })
})
