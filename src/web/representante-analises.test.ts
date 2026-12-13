import { describe, expect, it } from 'vitest'
import { contarAtividades, filtrarClientesDoMes, funilDoPeriodo, indicadores, mesDe, mesesDoPeriodo, mesesEntre, periodoAnterior, receitaPorCidade, serieRecebido } from './representante-analises'
import type { MeuCliente, MeuMes } from './representante-api'
import type { Contato, Negocio } from './representante-crm'

const AGORA = new Date('2026-12-13T15:00:00Z')
const neg = (id: string, etapa: Negocio['etapa'], criado: string, etapas_em: Negocio['etapas_em'] = {}, valor = 297): Negocio => ({ id, titulo: id, valor, etapa, prazo: null, posicao: 0, contato_id: null, contato_nome: id, contato_empresa: null, criado_em: criado, etapas_em })
const cli = (o: Partial<MeuCliente>): MeuCliente => ({ nome: 'X', email: 'x@x.com', cidade: null, uf: null, plano: 'team', ciclo: 'mensal', situacao: 'em_dia', pagou_mes: 297, rende_mes: 57, ...o })
const mes = (m: string, valor: number, pagantes?: number): MeuMes => ({ mes: m, faturou: valor * 5, liquido: valor * 4.8, faixa: 20, valor, fechado: true, ...(pagantes === undefined ? {} : { pagantes }) })

describe('períodos', () => {
  it('3 meses termina no mês de agora (Brasília) e vem do mais velho ao mais novo', () => {
    expect(mesesDoPeriodo(3, AGORA)).toEqual(['2026-10', '2026-11', '2026-12'])
    expect(mesesDoPeriodo(24, AGORA)).toHaveLength(24)
    expect(mesesDoPeriodo(24, AGORA)[0]).toBe('2025-01')
  })
  it('1º de janeiro às 01h UTC ainda é dezembro em Brasília', () => {
    expect(mesesDoPeriodo(3, new Date('2027-01-01T01:00:00Z'))).toEqual(['2026-10', '2026-11', '2026-12'])
    expect(mesDe('2027-01-01T01:00:00Z')).toBe('2026-12')
  })
  it('período livre: de/até em dias, troca a ordem se vier invertido e para em 60 meses', () => {
    expect(mesesEntre('2025-03-01', '2025-05-20')).toEqual(['2025-03', '2025-04', '2025-05'])
    expect(mesesEntre('2025-05-20', '2025-03-01')).toEqual(['2025-03', '2025-04', '2025-05'])
    expect(mesesEntre('2010-01-01', '2026-12-01')).toHaveLength(60)
    expect(mesesEntre('', '2026-12-01')).toEqual([])
  })
  it('o período anterior tem o mesmo tamanho e termina logo antes', () => {
    expect(periodoAnterior(['2026-10', '2026-11', '2026-12'])).toEqual(['2026-07', '2026-08', '2026-09'])
  })
})

describe('você recebeu', () => {
  const rec = [mes('2026-12', 300, 4), mes('2026-11', 200, 3), mes('2026-10', 100), mes('2026-09', 100), mes('2026-08', 100), mes('2026-07', 100)]
  it('soma o período, preenche mês sem dado com zero e compara com o período anterior', () => {
    const s = serieRecebido(rec, ['2026-10', '2026-11', '2026-12'])
    expect(s.total).toBe(600)
    expect(s.pontos.map((p) => p.valor)).toEqual([100, 200, 300])
    expect(s.pontos.map((p) => p.clientes)).toEqual([null, 3, 4])
    expect(s.variacao).toBe(100) // 600 contra 300
    expect(s.antes).toBe(300)
  })
  it('sem nada no período anterior não inventa variação', () => {
    expect(serieRecebido(rec, ['2026-11', '2026-12']).variacao).toBe(150) // 500 contra 200 (set+out)
    expect(serieRecebido([mes('2026-12', 50)], ['2026-12']).variacao).toBeNull()
  })
})

describe('indicadores mês a mês', () => {
  const clientes = [cli({ desde: '2026-12-02T12:00:00Z' }), cli({ desde: '2026-12-05T12:00:00Z' }), cli({ desde: '2026-11-10T12:00:00Z' }), cli({ desde: null })]
  const contatos = [{ criado_em: '2026-12-01T12:00:00Z' }, { criado_em: '2026-10-01T12:00:00Z' }] as Contato[]
  const negocios = [
    neg('a', 'ganho', '2026-11-01T12:00:00Z', { ganho: '2026-12-03T12:00:00Z' }),
    neg('b', 'perdido', '2026-11-01T12:00:00Z', { perdido: '2026-12-04T12:00:00Z' }),
    neg('c', 'ganho', '2026-10-01T12:00:00Z', { ganho: '2026-11-03T12:00:00Z' }),
  ]
  const i = indicadores({ clientes, contatos, negocios, reunioes: [{ mes: '2026-12', quantas: 5 }, { mes: '2026-11', quantas: 2 }] }, ['2026-11', '2026-12'])
  it('clientes novos pela data em que viraram clientes', () => {
    expect(i.clientes_novos.total).toBe(3)
    expect(i.clientes_novos.porMes).toEqual([{ mes: '2026-11', v: 1 }, { mes: '2026-12', v: 2 }])
    expect(i.clientes_novos.antes).toBe(0) // o número do período anterior, para a tela dizer "em relação a quê"
  })
  it('taxa de fechamento = fechou ÷ (fechou + perdeu), pelo mês em que cada um foi para a coluna', () => {
    expect(i.taxa.total).toBeCloseTo(66.67, 1)
    expect(i.taxa.porMes).toEqual([{ mes: '2026-11', v: 100 }, { mes: '2026-12', v: 50 }])
  })
  it('reuniões vêm do servidor; leads novos pela data de cadastro', () => {
    expect(i.reunioes.total).toBe(7)
    expect(i.reunioes.antes).toBe(0)
    expect(i.taxa.antes).toBeNull() // em set e out ninguém saiu do funil: sem base para comparar

    expect(i.leads_novos.total).toBe(1)
  })
})

describe('funil do período', () => {
  const ns = [
    neg('n1', 'novo', '2026-12-01T12:00:00Z'),
    neg('n2', 'conversando', '2026-12-01T12:00:00Z', { conversa_marcada: '2026-12-02T12:00:00Z', conversando: '2026-12-03T12:00:00Z' }),
    neg('n3', 'perdido', '2026-12-01T12:00:00Z', { conversa_marcada: '2026-12-02T12:00:00Z', proposta: '2026-12-04T12:00:00Z', perdido: '2026-12-05T12:00:00Z' }),
    neg('n4', 'ganho', '2026-12-01T12:00:00Z', { ganho: '2026-12-11T12:00:00Z' }, 297),
    neg('n5', 'ganho', '2026-12-01T12:00:00Z', { ganho: '2026-12-21T12:00:00Z' }, 3811.2),
    neg('velho', 'ganho', '2025-01-01T12:00:00Z', { ganho: '2025-01-02T12:00:00Z' }),
  ]
  const f = funilDoPeriodo(ns, ['2026-12'])
  it('cada nível conta quem chegou nele (pular coluna conta como ter passado)', () => {
    expect(f.niveis.map((n) => n.quantos)).toEqual([5, 4, 4, 3, 2, 2])
    expect(f.niveis[5].nome).toBe('Fechou')
  })
  it('quem perdeu conta até o nível mais fundo que alcançou', () => {
    expect(f.niveis[3].pessoas.map((n) => n.id)).toContain('n3')
    expect(f.niveis[4].pessoas.map((n) => n.id)).not.toContain('n3')
  })
  it('passagem, perda, maior perda, conversão, dias até fechar e quanto rende por mês', () => {
    expect(f.niveis[1].passam).toBe(80)
    expect(f.niveis[1].perderam).toBe(1)
    expect(f.maiorPerda).toBe(1)
    expect(f.fecharam).toBe(2)
    expect(f.conversao).toBe(40)
    expect(f.diasAteFechar).toBe(15) // mediana de 10 e 20
    expect(f.valorMes).toBeCloseTo(297 + 3811.2 / 12, 2)
  })
  it('sem negócio no período: tudo zero, sem dividir por zero', () => {
    const v = funilDoPeriodo([], ['2026-12'])
    expect(v.niveis.every((n) => n.quantos === 0 && n.passam === null)).toBe(true)
    expect(v.conversao).toBe(0); expect(v.diasAteFechar).toBeNull(); expect(v.maiorPerda).toBeNull()
  })
})

describe('clientes do mês e receita por cidade', () => {
  const cs = [cli({ nome: 'Padaria', pagou_mes: 297, cidade: 'Belo Horizonte', uf: 'MG' }), cli({ nome: 'Barbearia', situacao: 'cancelada', pagou_mes: 0, cidade: 'Belo Horizonte', uf: 'MG' }), cli({ nome: 'Farmácia', situacao: 'atrasada', pagou_mes: 0, cidade: 'Salvador', uf: 'BA' }), cli({ nome: 'Pousada', plano: 'master', ciclo: 'anual', pagou_mes: 0, cidade: 'Ouro Preto', uf: 'MG' })]
  it('busca sem acento, filtra pela situação e ordena', () => {
    expect(filtrarClientesDoMes(cs, 'farmacia', 'todos', 'nome').map((c) => c.nome)).toEqual(['Farmácia'])
    expect(filtrarClientesDoMes(cs, '', 'atrasados', 'nome').map((c) => c.nome)).toEqual(['Farmácia'])
    expect(filtrarClientesDoMes(cs, '', 'cancelados', 'nome').map((c) => c.nome)).toEqual(['Barbearia'])
    expect(filtrarClientesDoMes(cs, '', 'todos', 'valor')[0].nome).toBe('Padaria')
  })
  it('receita por cidade: o quanto rende por mês (anual vira 1/12), sem os cancelados', () => {
    const r = receitaPorCidade(cs)
    expect(r.map((x) => x.cidade)).toEqual(['Ouro Preto', 'Belo Horizonte', 'Salvador'])
    expect(r[1]).toMatchObject({ uf: 'MG', clientes: 1, receita: 297 })
    expect(r[0].receita).toBeCloseTo(3811.2 / 12, 2)
    expect(r.some((x) => x.clientes === 0)).toBe(false)
  })
})

describe('atividade', () => {
  it('conta o que ele fez no período, por tipo', () => {
    const a = contarAtividades([
      { id: '1', tipo: 'whatsapp', descricao: '', ocorreu_em: '2026-12-02T12:00:00Z' },
      { id: '2', tipo: 'whatsapp', descricao: '', ocorreu_em: '2026-12-03T12:00:00Z' },
      { id: '3', tipo: 'nota', descricao: '', ocorreu_em: '2026-11-03T12:00:00Z' },
      { id: '4', tipo: 'ligacao', descricao: '', ocorreu_em: '2025-01-03T12:00:00Z' },
    ], ['2026-11', '2026-12'])
    expect(a.total).toBe(3)
    expect(a.porTipo.whatsapp).toBe(2)
    expect(a.porTipo.ligacao).toBe(0)
    expect(a.porMes).toEqual([{ mes: '2026-11', v: 1 }, { mes: '2026-12', v: 2 }])
  })
})
