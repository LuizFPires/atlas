// M91 — Painel do representante em modo demonstração (?fixture) e nos testes: nenhum servidor, os mesmos números do protótipo.
import type { MeuCliente, MeuMes, RepresentanteApi, SituacaoRep, MetasRep } from './representante-api'
import type { ModeloMensagem } from './representante-modelos'
import { agendaFixture } from './representante-agenda-fixture'
import { PASSO_POSICAO, type Atividade, type Contato, type Negocio } from './representante-crm'

export function criarRepresentanteFixture(opcoes: { situacao?: SituacaoRep } = {}): RepresentanteApi {
  const situacao = opcoes.situacao ?? 'ativo'
  let dentro = false
  const ok = <T extends object>(v: T) => Promise.resolve({ ok: true as const, ...v })
  const haDias = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString()
  let metas: MetasRep = { receita: 35000, clientes: 6, reunioes: null }
  let modelos: ModeloMensagem[] | null = null
  const clientes: MeuCliente[] = [
    { nome: 'Padaria Trigo de Ouro', email: 'trigo@exemplo.com.br', cidade: 'Contagem', uf: 'MG', plano: 'team', ciclo: 'mensal', situacao: 'em_dia', pagou_mes: 297, rende_mes: 71.29, desde: haDias(120), ultimo_uso: haDias(0.1), obras: 2, uso: 'muito_ativo' },
    { nome: 'Clínica Sorriso Certo', email: 'sorriso@exemplo.com.br', cidade: 'Belo Horizonte', uf: 'MG', plano: 'master', ciclo: 'anual', situacao: 'em_dia', pagou_mes: 3811.2, rende_mes: 914.77, desde: haDias(60), ultimo_uso: haDias(3), obras: 1, uso: 'ativo' },
    { nome: 'Oficina do Tonho', email: 'tonho@exemplo.com.br', cidade: 'Betim', uf: 'MG', plano: 'start', ciclo: 'mensal', situacao: 'atrasada', pagou_mes: 0, rende_mes: 0, desde: haDias(90), ultimo_uso: haDias(30), obras: 1, uso: 'parado' },
    { nome: 'Studio Corpo Leve', email: 'corpo@exemplo.com.br', cidade: 'Nova Lima', uf: 'MG', plano: 'team', ciclo: 'mensal', situacao: 'em_dia', pagou_mes: 297, rende_mes: 71.29, desde: haDias(20), ultimo_uso: haDias(12), obras: 1, uso: 'pouco_uso' },
    { nome: 'Mercadinho Bom Preço', email: 'bompreco@exemplo.com.br', cidade: 'Sabará', uf: 'MG', plano: 'team', ciclo: 'mensal', situacao: 'cancelada', pagou_mes: 0, rende_mes: 0, desde: haDias(200), ultimo_uso: null, obras: 0, uso: 'parado' },
  ]
  const recebimentos: MeuMes[] = [
    { mes: '2026-12', faturou: 130086, liquido: 124895.57, faixa: 25, valor: 31223.89, fechado: false, pagantes: 438 },
    { mes: '2026-11', faturou: 124740, liquido: 119762.87, faixa: 22.5, valor: 26946.65, fechado: true, pagantes: 421 },
    { mes: '2026-10', faturou: 112266, liquido: 107786.59, faixa: 22.5, valor: 24251.98, fechado: true, pagantes: 398 },
    { mes: '2026-09', faturou: 98604, liquido: 94669.7, faixa: 22.5, valor: 21300.68, fechado: true, pagantes: 371 },
  ]
  // CRM de demonstração: guardado só na memória desta aba.
  let seq = 0
  const novoId = (p: string) => `${p}-${++seq}`
  const hoje = new Date()
  const emDias = (n: number) => { const d = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
  const contato = (id: string, nome: string, empresa: string, situacao: Contato['situacao'], extra: Partial<Contato> = {}): Contato => ({ id, nome, email: `${id}@exemplo.com.br`, telefone: '(31) 90000-0000', empresa, cargo: 'Dona', cidade: 'Belo Horizonte', uf: 'MG', situacao, origem: 'manual', criado_em: new Date(hoje.getTime() - 5 * 86_400_000).toISOString(), ...extra })
  let contatos: Contato[] = [
    contato('juliana', 'Juliana Reis', 'Loja da Ju', 'em_contato', { origem: 'site' }),
    contato('paulo', 'Paulo Mendes', 'Oficina Mendes', 'novo', { cargo: 'Dono' }),
    contato('renata', 'Renata Lopes', 'Ateliê Fio Fino', 'convertido'),
    contato('diego', 'Diego Faria', 'Mercadinho Faria', 'perdido', { cargo: 'Dono' }),
  ]
  const nomeDe = (id: string | null) => contatos.find((c) => c.id === id)
  const negocio = (id: string, titulo: string, valor: number, etapa: Negocio['etapa'], posicao: number, contatoId: string | null, prazo: string | null): Negocio => ({ id, titulo, valor, etapa, prazo, posicao, contato_id: contatoId, contato_nome: nomeDe(contatoId)?.nome ?? null, contato_empresa: nomeDe(contatoId)?.empresa ?? null, criado_em: hoje.toISOString(), etapas_em: { [etapa]: hoje.toISOString() } })
  let negocios: Negocio[] = [
    negocio('n1', 'Estoque da Oficina Mendes', 297, 'novo', 1024, 'paulo', emDias(9)),
    negocio('n2', 'Plano Team da Loja da Ju', 297, 'conversa_marcada', 1024, 'juliana', emDias(2)),
    negocio('n3', 'Agenda da Clínica Sorriso', 397, 'proposta', 1024, null, emDias(-1)),
    negocio('n4', 'Plano anual do Ateliê', 3811.2, 'ganho', 1024, 'renata', null),
    negocio('n5', 'Caixa do Mercadinho Faria', 197, 'perdido', 1024, 'diego', null),
  ]
  const atividades: Record<string, Atividade[]> = {
    juliana: [
      { id: 'a2', tipo: 'whatsapp', descricao: 'Mandei o meu link de venda e combinei a conversa.', ocorreu_em: new Date(hoje.getTime() - 86_400_000).toISOString() },
      { id: 'a1', tipo: 'nota', descricao: 'Marcou conversa pelo site. Quer sistema de estoque para 3 pessoas.', ocorreu_em: new Date(hoje.getTime() - 2 * 86_400_000).toISOString() },
    ],
  }
  const erro = (mensagem: string) => Promise.resolve({ ok: false as const, mensagem })
  const comNome = (n: Negocio): Negocio => ({ ...n, contato_nome: nomeDe(n.contato_id)?.nome ?? null, contato_empresa: nomeDe(n.contato_id)?.empresa ?? null })
  const fimDaColuna = (etapa: Negocio['etapa'], menos?: string) => Math.max(0, ...negocios.filter((n) => n.etapa === etapa && n.id !== menos).map((n) => n.posicao)) + PASSO_POSICAO
  return {
    crm: () => ok({ contatos: contatos.map((c) => ({ ...c, ultimo_contato: atividades[c.id]?.[0]?.ocorreu_em ?? null })), negocios: [...negocios].sort((a, b) => a.posicao - b.posicao).map(comNome) }),
    salvarContato(c) {
      if (c.nome.trim().length < 2) return erro('Escreva o nome do contato.')
      const limpo = { nome: c.nome.trim(), email: c.email?.trim().toLowerCase() || null, telefone: c.telefone?.trim() || null, empresa: c.empresa?.trim() || null, cargo: c.cargo?.trim() || null, cidade: c.cidade?.trim() || null, uf: c.uf?.trim().toUpperCase() || null }
      if (c.id) {
        const atual = contatos.find((x) => x.id === c.id)
        if (!atual) return erro('Não achei esse contato. Volte à lista e abra de novo.')
        const novo = { ...atual, ...limpo, situacao: c.situacao ?? atual.situacao }
        contatos = contatos.map((x) => (x.id === c.id ? novo : x))
        return ok({ contato: novo })
      }
      const novo: Contato = { id: novoId('contato'), ...limpo, situacao: c.situacao ?? 'novo', origem: 'manual', criado_em: new Date().toISOString() }
      contatos = [novo, ...contatos]
      return ok({ contato: novo })
    },
    apagarContato(id) {
      contatos = contatos.filter((c) => c.id !== id)
      negocios = negocios.map((n) => (n.contato_id === id ? { ...n, contato_id: null } : n))
      delete atividades[id]
      return ok({})
    },
    historico: (id) => ok({ atividades: [...(atividades[id] ?? [])] }),
    anotacoes: () => ok({ atividades: Object.entries(atividades).flatMap(([id, as]) => as.map((x) => ({ ...x, contato_id: id, contato_nome: nomeDe(id)?.nome ?? null, contato_empresa: nomeDe(id)?.empresa ?? null }))).sort((x, y) => y.ocorreu_em.localeCompare(x.ocorreu_em)) }),
    arquivarAnotacao(id, arquivar) {
      for (const lista of Object.values(atividades)) {
        const a = lista.find((x) => x.id === id)
        if (a) { a.arquivada_em = arquivar ? new Date().toISOString() : null; return ok({ atividade: { ...a } }) }
      }
      return erro('Não achei essa anotação. Volte à lista e tente de novo.')
    },
    criarAtividade(a) {
      if (!a.descricao.trim()) return erro('Escreva o que aconteceu, com as suas palavras.')
      const nova: Atividade = { id: novoId('atividade'), tipo: a.tipo, descricao: a.descricao.trim(), ocorreu_em: a.ocorreu_em ?? new Date().toISOString() }
      atividades[a.contato_id] = [nova, ...(atividades[a.contato_id] ?? [])].sort((x, y) => y.ocorreu_em.localeCompare(x.ocorreu_em))
      return ok({ atividade: nova })
    },
    salvarNegocio(n) {
      if (n.titulo.trim().length < 2) return erro('Dê um nome ao negócio, como "Plano Team da Loja da Ju".')
      const valor = typeof n.valor === 'number' ? n.valor : Number(String(n.valor).trim().replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.') || 0)
      if (!Number.isFinite(valor) || valor < 0) return erro('Confira o valor: use só números, como 297 ou 297,00.')
      if (n.id) {
        const atual = negocios.find((x) => x.id === n.id)
        if (!atual) return erro('Não achei esse negócio. Volte ao quadro e abra de novo.')
        const etapa = n.etapa ?? atual.etapa
        const novo = comNome({ ...atual, titulo: n.titulo.trim(), valor, etapa, prazo: n.prazo === undefined ? atual.prazo : n.prazo, contato_id: n.contato_id === undefined ? atual.contato_id : n.contato_id, posicao: etapa === atual.etapa ? atual.posicao : fimDaColuna(etapa, atual.id) })
        negocios = negocios.map((x) => (x.id === n.id ? novo : x))
        return ok({ negocio: novo })
      }
      const etapa = n.etapa ?? 'novo'
      const novo = comNome({ id: novoId('negocio'), titulo: n.titulo.trim(), valor, etapa, prazo: n.prazo ?? null, posicao: fimDaColuna(etapa), contato_id: n.contato_id ?? null, contato_nome: null, contato_empresa: null, criado_em: new Date().toISOString() })
      negocios = [...negocios, novo]
      return ok({ negocio: novo })
    },
    moverNegocio(id, etapa, posicao) {
      const atual = negocios.find((x) => x.id === id)
      if (!atual) return erro('Não achei esse negócio. Volte ao quadro e abra de novo.')
      const novo = { ...atual, etapa, posicao }
      negocios = negocios.map((x) => (x.id === id ? novo : x))
      return ok({ negocio: comNome(novo) })
    },
    apagarNegocio(id) { negocios = negocios.filter((n) => n.id !== id); return ok({}) },
    ...agendaFixture((id) => contatos.find((c) => c.id === id)),
    logado: () => dentro,
    entrar: async () => { dentro = true; return { ok: true } },
    recuperarSenha: () => ok({}),
    definirNovaSenha: () => ok({}),
    eu: () => ok({ nome: 'Marina Duarte', email: 'marina@exemplo.com.br', situacao }),
    salvarIdioma: () => ok({ ok: true as const }),
    painel: () => ok({
      representante: { nome: 'Marina Duarte', cidade: 'Belo Horizonte', uf: 'MG', codigo: 'marina', link: 'https://atlas-ia.app.br/r/marina', situacao, desligado_em: null, recebe_ate: null, clientes: 438, faturou_mes: 130086, liquido_mes: 124895.57, fechou_mes_anterior: 124740, faixa: 25, recebe_mes: 31223.89, proxima: { faixa: 27.5, falta: 19914 } },
      clientes,
      recebimentos,
      faixas: [{ piso: 0, faixa: 20 }, { piso: 75_000, faixa: 22.5 }, { piso: 120_000, faixa: 25 }, { piso: 150_000, faixa: 27.5 }, { piso: 170_000, faixa: 30 }, { piso: 210_000, faixa: 32.5 }],
      metas,
      modelos,
    }),
    salvarMetas(m) { metas = { ...m }; return ok({ metas }) },
    analises: () => ok({ reunioes: [{ mes: '2026-10', quantas: 9 }, { mes: '2026-11', quantas: 12 }, { mes: '2026-12', quantas: 6 }] }),
    salvarModelos(m) { modelos = m.map((x, i) => ({ ...x, id: x.id || `m-${i}` })); return ok({ modelos }) },
    sair() { dentro = false },
  }
}
