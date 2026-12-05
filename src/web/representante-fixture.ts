// M91 — Painel do representante em modo demonstração (?fixture) e nos testes: nenhum servidor, os mesmos números do protótipo.
import type { MeuCliente, MeuMes, RepresentanteApi, SituacaoRep } from './representante-api'

export function criarRepresentanteFixture(opcoes: { situacao?: SituacaoRep } = {}): RepresentanteApi {
  const situacao = opcoes.situacao ?? 'ativo'
  let dentro = false
  const ok = <T extends object>(v: T) => Promise.resolve({ ok: true as const, ...v })
  const clientes: MeuCliente[] = [
    { nome: 'Padaria Trigo de Ouro', email: 'trigo@exemplo.com.br', cidade: 'Contagem', uf: 'MG', plano: 'team', ciclo: 'mensal', situacao: 'em_dia', pagou_mes: 297, rende_mes: 71.29 },
    { nome: 'Clínica Sorriso Certo', email: 'sorriso@exemplo.com.br', cidade: 'Belo Horizonte', uf: 'MG', plano: 'master', ciclo: 'anual', situacao: 'em_dia', pagou_mes: 3811.2, rende_mes: 914.77 },
    { nome: 'Oficina do Tonho', email: 'tonho@exemplo.com.br', cidade: 'Betim', uf: 'MG', plano: 'start', ciclo: 'mensal', situacao: 'atrasada', pagou_mes: 0, rende_mes: 0 },
    { nome: 'Studio Corpo Leve', email: 'corpo@exemplo.com.br', cidade: 'Nova Lima', uf: 'MG', plano: 'team', ciclo: 'mensal', situacao: 'em_dia', pagou_mes: 297, rende_mes: 71.29 },
    { nome: 'Mercadinho Bom Preço', email: 'bompreco@exemplo.com.br', cidade: 'Sabará', uf: 'MG', plano: 'team', ciclo: 'mensal', situacao: 'cancelada', pagou_mes: 0, rende_mes: 0 },
  ]
  const recebimentos: MeuMes[] = [
    { mes: '2026-12', faturou: 130086, liquido: 124895.57, faixa: 25, valor: 31223.89, fechado: false },
    { mes: '2026-11', faturou: 124740, liquido: 119762.87, faixa: 22.5, valor: 26946.65, fechado: true },
    { mes: '2026-10', faturou: 112266, liquido: 107786.59, faixa: 22.5, valor: 24251.98, fechado: true },
    { mes: '2026-09', faturou: 98604, liquido: 94669.7, faixa: 22.5, valor: 21300.68, fechado: true },
  ]
  return {
    logado: () => dentro,
    entrar: async () => { dentro = true; return { ok: true } },
    recuperarSenha: () => ok({}),
    definirNovaSenha: () => ok({}),
    eu: () => ok({ nome: 'Marina Duarte', email: 'marina@exemplo.com.br', situacao }),
    painel: () => ok({
      representante: { nome: 'Marina Duarte', cidade: 'Belo Horizonte', uf: 'MG', codigo: 'marina', link: 'https://atlas-ia.app.br/r/marina', situacao, desligado_em: null, recebe_ate: null, clientes: 438, faturou_mes: 130086, liquido_mes: 124895.57, fechou_mes_anterior: 124740, faixa: 25, recebe_mes: 31223.89, proxima: { faixa: 27.5, falta: 19914 } },
      clientes,
      recebimentos,
    }),
    sair() { dentro = false },
  }
}
