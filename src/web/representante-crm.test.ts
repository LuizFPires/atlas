// Lógica do CRM do representante, trazida do Pipeflow CRM do Luiz: etapas, prazo, busca, números e o destino ao soltar o cartão.
import { describe, expect, it } from 'vitest'
import { contatoParecido, destinoAoSoltar, diaDoRetorno, ETAPAS, faltaNoCartao, filtrarContatos, numerosDoCrm, planoDoValor, porEtapa, retornoPorExtenso, situacaoDoPrazo, tituloDoNegocio, valorDoPlano, type Contato, type Negocio } from './representante-crm'

const neg = (id: string, etapa: Negocio['etapa'], posicao: number, valor = 100, prazo: string | null = null): Negocio => ({ id, titulo: `Negócio ${id}`, valor, etapa, prazo, posicao, contato_id: null, contato_nome: null, contato_empresa: null, criado_em: '2026-11-01T12:00:00Z' })
const HOJE = new Date(2026, 11, 5, 15, 0, 0)

describe('prazo do negócio (regra do Pipeflow)', () => {
  it('venceu = vencido; até 3 dias = perto; mais que isso = normal; hoje ainda não venceu', () => {
    expect(situacaoDoPrazo('2026-12-04', 'proposta', HOJE)).toBe('vencido')
    expect(situacaoDoPrazo('2026-12-05', 'proposta', HOJE)).toBe('perto')
    expect(situacaoDoPrazo('2026-12-08', 'proposta', HOJE)).toBe('perto')
    expect(situacaoDoPrazo('2026-12-09', 'proposta', HOJE)).toBe('normal')
  })
  it('negócio fechado (ganho ou perdido) e negócio sem prazo nunca ficam em alerta', () => {
    expect(situacaoDoPrazo('2026-01-01', 'ganho', HOJE)).toBe('normal')
    expect(situacaoDoPrazo('2026-01-01', 'perdido', HOJE)).toBe('normal')
    expect(situacaoDoPrazo(null, 'proposta', HOJE)).toBe('normal')
  })
})

describe('quadro', () => {
  it('as sete colunas, na ordem, cada uma com o seu nome', () => {
    expect(ETAPAS.map((e) => e.nome)).toEqual(['Novo', 'Conversa marcada', 'Conversando', 'Proposta enviada', 'Negociação', 'Fechou', 'Perdeu'])
  })
  it('agrupa por etapa na ordem das posições', () => {
    const g = porEtapa([neg('b', 'novo', 2048), neg('a', 'novo', 1024), neg('c', 'proposta', 5)])
    expect(g.novo.map((n) => n.id)).toEqual(['a', 'b'])
    expect(g.proposta.map((n) => n.id)).toEqual(['c'])
    expect(g.ganho).toEqual([])
  })
  it('soltar em cima de um cartão de outra coluna entra antes dele, com a média dos vizinhos', () => {
    const lista = [neg('a', 'novo', 1024), neg('p1', 'proposta', 1024), neg('p2', 'proposta', 2048)]
    expect(destinoAoSoltar(lista, 'a', 'p2')).toEqual({ etapa: 'proposta', posicao: 1536 })
    expect(destinoAoSoltar(lista, 'a', 'p1')).toEqual({ etapa: 'proposta', posicao: 0 })
  })
  it('soltar na coluna (área vazia) vai para o fim; coluna vazia começa em 1024', () => {
    const lista = [neg('a', 'novo', 1024), neg('p1', 'proposta', 1024)]
    expect(destinoAoSoltar(lista, 'a', 'proposta')).toEqual({ etapa: 'proposta', posicao: 2048 })
    expect(destinoAoSoltar(lista, 'a', 'ganho')).toEqual({ etapa: 'ganho', posicao: 1024 })
  })
  it('reordenar dentro da mesma coluna; soltar em si mesmo ou fora não muda nada', () => {
    const lista = [neg('a', 'novo', 1024), neg('b', 'novo', 2048), neg('c', 'novo', 3072)]
    expect(destinoAoSoltar(lista, 'c', 'a')).toEqual({ etapa: 'novo', posicao: 0 })
    expect(destinoAoSoltar(lista, 'a', 'a')).toBeNull()
    expect(destinoAoSoltar(lista, 'a', null)).toBeNull()
    expect(destinoAoSoltar(lista, 'nao-existe', 'b')).toBeNull()
  })
})

describe('contatos: busca e filtro (regra do Pipeflow, mais e-mail e telefone)', () => {
  const c = (nome: string, empresa: string | null, situacao: Contato['situacao'], email: string | null = null): Contato => ({ id: nome, nome, email, telefone: null, empresa, cargo: null, cidade: null, uf: null, situacao, origem: 'manual', criado_em: '2026-11-01T12:00:00Z' })
  const lista = [c('Juliana Reis', 'Loja da Ju', 'novo', 'ju@exemplo.com.br'), c('Paulo Mendes', 'Oficina Mendes', 'em_contato'), c('Renata Lopes', null, 'perdido')]
  it('busca sem diferenciar maiúsculas nem acentos, por nome, empresa ou e-mail', () => {
    expect(filtrarContatos(lista, 'JULIANA', 'todas').map((x) => x.nome)).toEqual(['Juliana Reis'])
    expect(filtrarContatos(lista, 'oficina', 'todas').map((x) => x.nome)).toEqual(['Paulo Mendes'])
    expect(filtrarContatos(lista, 'ju@exemplo', 'todas').map((x) => x.nome)).toEqual(['Juliana Reis'])
    expect(filtrarContatos(lista, '  ', 'todas')).toHaveLength(3)
  })
  it('filtro por situação combina com a busca', () => {
    expect(filtrarContatos(lista, '', 'perdido').map((x) => x.nome)).toEqual(['Renata Lopes'])
    expect(filtrarContatos(lista, 'juliana', 'perdido')).toEqual([])
  })
})

describe('números do Início (os do painel do Pipeflow)', () => {
  it('negócios abertos, valor em aberto, conversão, funil e próximos prazos', () => {
    const lista = [neg('a', 'novo', 1, 100, '2026-12-20'), neg('b', 'proposta', 2, 300, '2026-12-06'), neg('c', 'negociacao', 3, 500), neg('g1', 'ganho', 4, 1000), neg('g2', 'ganho', 5, 1000), neg('p', 'perdido', 6, 50, '2026-12-01')]
    const n = numerosDoCrm(lista, 4)
    expect(n).toMatchObject({ contatos: 4, abertos: 3, valor_aberto: 900, conversao: 2 / 3 })
    expect(n.funil.map((f) => [f.etapa, f.quantos])).toEqual([['novo', 1], ['conversa_marcada', 0], ['conversando', 0], ['proposta', 1], ['negociacao', 1], ['ganho', 2], ['perdido', 1]])
    expect(n.proximos.map((x) => x.id)).toEqual(['b', 'a']) // só abertos com prazo, o mais próximo primeiro
  })
  it('sem negócio fechado, a conversão é zero (e não um erro)', () => {
    expect(numerosDoCrm([neg('a', 'novo', 1)], 0).conversao).toBe(0)
  })
})

// Novos clientes (Luiz, 13/12/2026, proposta "3 com 1"): cadastro rápido e a ficha completa tocando no cartão.
describe('novos clientes: regras da ficha', () => {
  const ag = new Date('2026-12-13T15:00:00Z') // domingo, 12h em Brasília
  it('o plano e o ciclo dão o valor; o valor devolve o plano (assim o cartão sabe qual é)', () => {
    expect(valorDoPlano('team', 'mensal')).toBe(297)
    expect(valorDoPlano('master', 'anual')).toBe(3811.2)
    expect(planoDoValor(197)).toEqual({ plano: 'start', ciclo: 'mensal' })
    expect(planoDoValor(3811.2)).toEqual({ plano: 'master', ciclo: 'anual' })
    expect(planoDoValor(0)).toBeNull()
    expect(planoDoValor(250)).toBeNull()
  })
  it('o nome do negócio vem do plano; sem plano, do nome do cliente', () => {
    expect(tituloDoNegocio('team', 'mensal', 'Juliana Reis')).toBe('Plano Team mensal')
    expect(tituloDoNegocio('start', 'anual', 'Juliana Reis')).toBe('Plano Start anual')
    expect(tituloDoNegocio(null, 'mensal', 'Juliana Reis')).toBe('Juliana Reis')
  })
  it('o que falta no cartão: WhatsApp, plano e retorno; cartão fechado não cobra nada', () => {
    const n = { valor: 0, prazo: null, etapa: 'novo' as const }
    expect(faltaNoCartao(n, { telefone: null })).toEqual(['WhatsApp', 'plano', 'retorno'])
    expect(faltaNoCartao({ ...n, valor: 297, prazo: '2026-12-20' }, { telefone: '(31) 9' })).toEqual([])
    expect(faltaNoCartao({ ...n, valor: 120 }, { telefone: '(31) 9' })).toEqual(['retorno'])
    expect(faltaNoCartao({ ...n, etapa: 'perdido' }, { telefone: null })).toEqual([])
  })
  it('retorno: hoje, amanhã, em 3 dias e em 1 semana, contados no dia de Brasília', () => {
    expect(diaDoRetorno(0, ag)).toBe('2026-12-13')
    expect(diaDoRetorno(1, ag)).toBe('2026-12-14')
    expect(diaDoRetorno(7, ag)).toBe('2026-12-20')
    expect(diaDoRetorno(1, new Date('2026-12-14T02:30:00Z'))).toBe('2026-12-14') // 23h30 do dia 13 em Brasília
  })
  it('o retorno escrito como gente fala', () => {
    expect(retornoPorExtenso('2026-12-14', ag)).toBe('Amanhã, segunda, 14/12')
    expect(retornoPorExtenso('2026-12-13', ag)).toBe('Hoje, domingo, 13/12')
    expect(retornoPorExtenso('2026-12-18', ag)).toBe('Sexta, 18/12')
  })
  it('acha o contato que já existe pelo começo do nome (sem acento), a partir de 3 letras', () => {
    const cs = [{ id: 'j', nome: 'Juliana Reis' }, { id: 'p', nome: 'Paulo Mendes' }] as Contato[]
    expect(contatoParecido(cs, 'juli')?.id).toBe('j')
    expect(contatoParecido(cs, 'mendes')?.id).toBe('p')
    expect(contatoParecido(cs, 'Ju')).toBeNull()
    expect(contatoParecido(cs, 'Juliana Reis')?.id).toBe('j')
    expect(contatoParecido(cs, 'Carla')).toBeNull()
  })
})
