// Carteira, Recebimentos e Mapa do representante (Luiz, 13/12/2026): as contas da tela, em funções puras.
import { describe, expect, it } from 'vitest'
import { enriquecerLeads, separarRotulos, faixaPara, mensalDoNegocio, metaFalta, projetarCurva, simularFechamento, tarefasDoDia } from './representante-carteira'
import type { MeuCliente } from './representante-api'
import type { Contato, Negocio } from './representante-crm'
import type { ConversaRep } from './representante-agenda'

const AGORA = new Date('2026-12-13T15:00:00Z')
const contato = (id: string, extra: Partial<Contato> = {}): Contato => ({ id, nome: id, email: `${id}@x.com`, telefone: '(31) 9', empresa: null, cargo: null, cidade: null, uf: null, situacao: 'novo', origem: 'manual', criado_em: '2026-11-01T12:00:00Z', ultimo_contato: null, ...extra })
const neg = (id: string, contato_id: string, etapa: Negocio['etapa'], valor = 297, prazo: string | null = null): Negocio => ({ id, titulo: id, valor, etapa, prazo, posicao: 1, contato_id, contato_nome: null, contato_empresa: null, criado_em: '2026-11-01T12:00:00Z' })
const FAIXAS = [{ piso: 0, faixa: 20 }, { piso: 75_000, faixa: 22.5 }, { piso: 120_000, faixa: 25 }]

describe('leads da Carteira', () => {
  it('junta etapa do funil, reunião marcada, dias sem contato e retorno vencido', () => {
    const conversa = { id: 'cv1', inicio: '2026-12-14T13:00:00Z', negocio_id: 'n1', email: 'a@x.com', dia: '2026-12-14', hora: '10h00', semana_dia: 'Seg' } as ConversaRep
    const ls = enriquecerLeads([contato('a', { ultimo_contato: '2026-12-12T12:00:00Z' }), contato('b', { ultimo_contato: '2026-11-20T12:00:00Z' }), contato('c')], [neg('n1', 'a', 'conversa_marcada'), neg('n2', 'b', 'proposta', 297, '2026-12-10')], [conversa], AGORA)
    expect(ls.map((l) => [l.contato.id, l.etapa, !!l.reuniao, l.diasSemContato, l.retornoVencido])).toEqual([['a', 'conversa_marcada', true, 1, false], ['b', 'proposta', false, 23, true], ['c', null, false, 42, false]])
  })
  it('cliente que já fechou (Fechou) não é lead', () => {
    expect(enriquecerLeads([contato('a', { situacao: 'convertido' })], [neg('n', 'a', 'ganho')], [], AGORA)).toEqual([])
  })
})

describe('projeção e "e se eu fechar…"', () => {
  it('o valor do negócio por mês: anual vira 1/12; mensal fica', () => {
    expect(mensalDoNegocio(297)).toBe(297)
    expect(mensalDoNegocio(3811.2)).toBeCloseTo(317.6)
    expect(mensalDoNegocio(250)).toBe(250)
  })
  it('a faixa sai do faturamento do mês, com as faixas do servidor', () => {
    expect(faixaPara(80_000, FAIXAS)).toBe(22.5)
    expect(faixaPara(10, FAIXAS)).toBe(20)
  })
  it('fechar 50% do funil soma ao faturamento e pode subir a faixa', () => {
    const r = simularFechamento({ faturou_mes: 70_000, liquido_mes: 63_000, recebe_mes: 12_600 }, [neg('a', 'a', 'proposta', 10_000), neg('b', 'b', 'negociacao', 2_000), neg('c', 'c', 'ganho', 9_000)], 50, FAIXAS)
    expect(r).toMatchObject({ abertos: 2, emAberto: 12_000, extraMes: 6_000, faixa: 22.5, recebe: Math.round(76_000 * 0.9 * 0.225 * 100) / 100, aMais: Math.round((76_000 * 0.9 * 0.225 - 12_600) * 100) / 100 })
  })
  // Luiz, 13/12/2026 (12h51): o representante escolhe quais colunas do funil entram na conta, e a tela explica a conta.
  it('simulação só com as colunas escolhidas; conta os sem plano e dá a conta passo a passo', () => {
    const negs = [neg('a', 'a', 'proposta', 3_811.2), neg('b', 'b', 'negociacao', 297), neg('c', 'c', 'novo', 197), neg('d', 'd', 'conversando', 0)]
    const r = simularFechamento({ faturou_mes: 1_000, liquido_mes: 900, recebe_mes: 180 }, negs, 100, FAIXAS, ['proposta', 'negociacao', 'conversando'])
    expect(r.abertos).toBe(2)
    expect(r.semPlano).toBe(1)
    expect(r.emAberto).toBeCloseTo(317.6 + 297)
    expect(r.faturaHoje).toBe(1_000)
    expect(r.faturaCom).toBeCloseTo(1_000 + 317.6 + 297)
    expect(r.proporcao).toBeCloseTo(0.9)
    const todas = simularFechamento({ faturou_mes: 1_000, liquido_mes: 900, recebe_mes: 180 }, negs, 100, FAIXAS)
    expect(todas.abertos).toBe(3)
  })
  it('curva: os meses que já foram e 6 à frente pelo ritmo dos últimos 3', () => {
    const c = projetarCurva([{ mes: '2026-12', valor: 820 }, { mes: '2026-11', valor: 690 }, { mes: '2026-10', valor: 560 }, { mes: '2026-09', valor: 410 }], 6)
    expect(c.real.map((x) => x.mes)).toEqual(['2026-09', '2026-10', '2026-11', '2026-12'])
    expect(c.projecao.map((x) => x.mes)).toEqual(['2027-01', '2027-02', '2027-03', '2027-04', '2027-05', '2027-06'])
    expect(c.projecao[0].valor).toBeCloseTo(820 + (820 - 410) / 3)
  })
  // Luiz, 13/12/2026 (13h27): "porque 18%?" — a sombra sai do histórico dele e abre com a distância.
  it('margem da curva: pelo quanto ele variou de um mês para o outro, abrindo com a raiz dos meses à frente', () => {
    const c = projetarCurva([{ mes: '2026-09', valor: 410 }, { mes: '2026-10', valor: 560 }, { mes: '2026-11', valor: 690 }, { mes: '2026-12', valor: 820 }], 6)
    const dp = Math.sqrt(((150 - 410 / 3) ** 2 + 2 * (130 - 410 / 3) ** 2) / 2)
    expect(c.variacao).toBeCloseTo(dp)
    expect(c.ritmo).toBeCloseTo(410 / 3)
    expect(c.margem).toHaveLength(6)
    expect(c.margem[0].baixo).toBeCloseTo(c.projecao[0].valor - dp)
    expect(c.margem[0].cima).toBeCloseTo(c.projecao[0].valor + dp)
    expect(c.margem[3].cima - c.projecao[3].valor).toBeCloseTo(dp * 2)
  })
  it('margem: com menos de 3 meses não há sombra; nunca fica abaixo de zero', () => {
    expect(projetarCurva([{ mes: '2026-11', valor: 100 }, { mes: '2026-12', valor: 300 }]).margem).toEqual([])
    const c = projetarCurva([{ mes: '2026-10', valor: 100 }, { mes: '2026-11', valor: 0 }, { mes: '2026-12', valor: 300 }])
    expect(c.margem.every((m) => m.baixo >= 0)).toBe(true)
  })
  it('meta: quanto falta e quantos clientes de cada plano fecham a diferença', () => {
    expect(metaFalta(1000, 820, 0.9, 20)).toEqual({ falta: 180, team: 4, start: 6 })
    expect(metaFalta(1000, 1200, 0.9, 20)).toEqual({ falta: 0, team: 0, start: 0 })
  })
})

// Tarefas do dia no Início (Luiz, 13/12/2026, ideias 1 e 5): o que o representante tem que fazer hoje, numa lista só.
describe('tarefas do dia', () => {
  const cli = (nome: string, extra: Partial<MeuCliente>): MeuCliente => ({ nome, email: `${nome}@x.com`, cidade: null, uf: null, plano: 'team', ciclo: 'mensal', situacao: 'em_dia', pagou_mes: 297, rende_mes: 50, uso: 'ativo', ...extra })
  it('reunião de hoje primeiro, depois retorno vencido ou de hoje, cliente atrasado, cliente parado e lead esquecido', () => {
    const reuniao = { id: 'cv1', inicio: '2026-12-13T18:00:00Z', dia: '2026-12-13', hora: '15h00', semana_dia: 'Dom', nome: 'Ana Prado', negocio_id: null, email: 'ana@x.com', whatsapp: '(31) 9' } as ConversaRep
    const amanha = { ...reuniao, id: 'cv2', dia: '2026-12-14', inicio: '2026-12-14T13:00:00Z' }
    const leads = enriquecerLeads(
      [contato('carla', { nome: 'Carla Souza', ultimo_contato: '2026-12-12T12:00:00Z' }), contato('paulo', { nome: 'Paulo Mendes', ultimo_contato: '2026-11-30T12:00:00Z' }), contato('bia', { nome: 'Bia', ultimo_contato: '2026-12-12T12:00:00Z' })],
      [neg('n1', 'carla', 'proposta', 297, '2026-12-12'), neg('n2', 'bia', 'conversando', 297, '2026-12-13')], [], AGORA)
    const clientes = [cli('Zeca', { situacao: 'atrasada', uso: 'ativo' }), cli('Tonho', { uso: 'parado', ultimo_uso: '2026-11-10T12:00:00Z' }), cli('Rita', { uso: 'muito_ativo' }), cli('Velho', { situacao: 'cancelada', uso: 'parado' })]
    const t = tarefasDoDia({ leads, clientes, reunioes: [reuniao, amanha], agora: AGORA })
    expect(t.map((x) => [x.tipo, x.titulo])).toEqual([
      ['reuniao', 'Reunião com Ana Prado às 15h00'],
      ['retorno', 'Retorno de Carla Souza (venceu 12/12)'],
      ['retorno', 'Retorno de Bia (hoje)'],
      ['atrasado', 'Zeca está com o pagamento atrasado'],
      ['parado', 'Tonho parou de usar o Atlas'],
      ['esquecido', 'Paulo Mendes está sem contato há 13 dias'],
    ])
    expect(t.every((x) => x.id.length > 0)).toBe(true)
  })
  it('sem nada para fazer: lista vazia', () => {
    expect(tarefasDoDia({ leads: [], clientes: [], reunioes: [], agora: AGORA })).toEqual([])
  })
})

// Luiz, 13/12/2026 (13h18): "se alguém já fechou, é bem provável que o dinheiro caia na conta": previsibilidade do que vem.
describe('fechados a caminho', () => {
  it('cartões em "Fechou" que ainda não pagam: a parte dele por mês; quem já paga (mesmo e-mail) sai da conta', async () => {
    const { aCaminho } = await import('./representante-carteira')
    const contatos = [contato('ana', { email: 'Ana@X.com', telefone: '(31) 98888-7777' }), contato('bia', { email: 'bia@x.com' }), contato('caio', { email: null })]
    const negs = [neg('n1', 'ana', 'ganho', 297), neg('n2', 'bia', 'ganho', 3811.2), neg('n3', 'caio', 'ganho', 0), neg('n4', 'caio', 'proposta', 397)]
    const clientes = [{ email: 'bia@x.com', situacao: 'em_dia' }] as MeuCliente[]
    const r = aCaminho(negs, contatos, clientes, 20, 0.9)
    expect(r.itens.map((i) => i.negocio.id)).toEqual(['n1'])
    expect(r.itens[0]).toMatchObject({ nome: 'ana', telefone: '(31) 98888-7777', mensal: 297 })
    expect(r.itens[0].suaParte).toBeCloseTo(297 * 0.9 * 0.2)
    expect(r.semPlano).toBe(1)
    expect(r.jaPagando).toBe(1)
    expect(r.porMes).toBeCloseTo(297 * 0.9 * 0.2)
  })
})

// Luiz, 13/12/2026 (17h15): "melhorar esses rótulos… está tudo embolado" — os valores do fim da curva nunca se sobrepõem.
describe('separarRotulos', () => {
  it('afasta rótulos perto demais, mantendo a ordem e o meio', () => {
    const [a, b] = separarRotulos([100, 104], 16)
    expect(b - a).toBeGreaterThanOrEqual(16)
    expect((a + b) / 2).toBeCloseTo(102, 5)
  })
  it('rótulos já afastados ficam onde estão; respeita a ordem de entrada', () => {
    expect(separarRotulos([40, 120], 16)).toEqual([40, 120])
    const [c, d] = separarRotulos([110, 100], 16)
    expect(c - d).toBeGreaterThanOrEqual(16)
  })
})
