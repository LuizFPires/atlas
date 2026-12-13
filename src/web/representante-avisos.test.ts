// Luiz, 13/12/2026 (14h22): avisos do representante (o "sininho"), ideia 2 das referências de CRM. Regras fixas no código.
import { describe, expect, it } from 'vitest'
import { avisosDoRepresentante, lerLidos, marcarLidos } from './representante-avisos'
import type { MeuCliente } from './representante-api'
import type { ConversaRep } from './representante-agenda'
import type { Contato, Negocio } from './representante-crm'

const AGORA = new Date('2026-12-14T12:30:00Z') // segunda, 9h30 em Brasília
const conversa = (id: string, inicio: string, nome: string): ConversaRep => ({ id, inicio, dia: inicio.slice(0, 10), hora: '10h00', semana_dia: 'Seg', nome, email: '', whatsapp: '', cidade: null, uf: null, resumo: null, negocio_id: null })
const contato = (id: string, nome: string): Contato => ({ id, nome, email: null, telefone: null, empresa: null, cargo: null, cidade: null, uf: null, situacao: 'novo', origem: 'manual', criado_em: '2026-11-01T12:00:00Z' })
const negocio = (id: string, contato_id: string, etapa: Negocio['etapa'], prazo: string | null): Negocio => ({ id, titulo: id, valor: 297, etapa, prazo, posicao: 1, contato_id, contato_nome: null, contato_empresa: null, criado_em: '2026-11-01T12:00:00Z' })
const cliente = (nome: string, extra: Partial<MeuCliente>): MeuCliente => ({ nome, email: `${nome}@x.com`, cidade: null, uf: null, plano: 'team', ciclo: 'mensal', situacao: 'em_dia', pagou_mes: 297, rende_mes: 60, ...extra })

describe('avisos do representante', () => {
  const base = {
    agora: AGORA,
    proximas: [conversa('c1', '2026-12-14T13:00:00Z', 'Ana Prado'), conversa('c2', '2026-12-16T18:00:00Z', 'Vitor Ramos')],
    contatos: [contato('p', 'Paulo Mendes'), contato('r', 'Rita Gomes')],
    negocios: [negocio('n1', 'p', 'proposta', '2026-12-10'), negocio('n2', 'r', 'proposta', '2026-12-14'), negocio('n3', 'p', 'ganho', '2026-12-01')],
    clientes: [cliente('Padaria', { desde: '2026-12-12T12:00:00Z' }), cliente('Oficina', { situacao: 'atrasada' }), cliente('Studio', { uso: 'parado' }), cliente('Velho', { desde: '2026-10-01T12:00:00Z', uso: 'ativo' })],
  }
  it('reunião daqui a pouco, conversas marcadas, retorno vencido, cliente novo, atrasado e parado; o mais urgente primeiro', () => {
    const a = avisosDoRepresentante(base)
    expect(a.map((x) => x.id)).toEqual(['logo:c1', 'atrasado:Oficina@x.com', 'conversa:c1', 'conversa:c2', 'retorno:n1', 'novo:Padaria@x.com', 'parado:Studio@x.com'])
    expect(a[0]).toMatchObject({ tipo: 'logo', texto: 'Reunião com Ana Prado daqui a 30 minutos (10h00)', aba: 'agenda' })
    expect(a.find((x) => x.id === 'retorno:n1')).toMatchObject({ texto: 'Retorno de Paulo Mendes venceu em 10/12', aba: 'propostas' })
    expect(a.find((x) => x.id === 'novo:Padaria@x.com')).toMatchObject({ texto: 'Cliente novo: Padaria assinou pelo seu link', aba: 'carteira' })
  })
  it('retorno de hoje não é aviso (está no "Para fazer hoje"); negócio fechado não avisa', () => {
    const ids = avisosDoRepresentante(base).map((x) => x.id)
    expect(ids).not.toContain('retorno:n2')
    expect(ids).not.toContain('retorno:n3')
  })
  it('lidos ficam guardados no aparelho (até 300)', () => {
    localStorage.clear()
    marcarLidos(['logo:c1', 'conversa:c2'])
    expect(lerLidos()).toEqual(new Set(['logo:c1', 'conversa:c2']))
    marcarLidos(Array.from({ length: 400 }, (_, i) => `x:${i}`))
    expect(lerLidos().size).toBe(300)
    expect(lerLidos().has('x:399')).toBe(true)
  })
})
