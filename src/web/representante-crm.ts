// M91 parte 2 — Lógica do CRM do representante, trazida do Pipeflow CRM do Luiz (lib/pipeline.ts, lib/deals/due-date.ts,
// lib/leads/filter.ts, lib/dashboard/metrics.ts e a conta de posição do pipeline-board.tsx), com os nomes e as etapas do Atlas.
// Só funções puras: a tela e os testes usam exatamente as mesmas.

import { MENSAL, PLANOS, valorAnual, type Ciclo, type IdPlano } from './planos'
export type EtapaNegocio = 'novo' | 'conversa_marcada' | 'conversando' | 'proposta' | 'negociacao' | 'ganho' | 'perdido'
export type SituacaoContato = 'novo' | 'em_contato' | 'convertido' | 'perdido'
export type TipoAtividade = 'ligacao' | 'whatsapp' | 'email' | 'reuniao' | 'nota'
export interface Contato { id: string; nome: string; email: string | null; telefone: string | null; empresa: string | null; cargo: string | null; cidade: string | null; uf: string | null; situacao: SituacaoContato; origem: 'manual' | 'site'; criado_em: string; ultimo_contato?: string | null }
export interface Negocio { id: string; titulo: string; valor: number; etapa: EtapaNegocio; prazo: string | null; posicao: number; contato_id: string | null; contato_nome: string | null; contato_empresa: string | null; criado_em: string
  /** Análises (13/12/2026): quando o cartão chegou pela primeira vez em cada coluna. Ausente = servidor antigo. */
  etapas_em?: Partial<Record<EtapaNegocio, string>> }
export interface Atividade { id: string; tipo: TipoAtividade; descricao: string; ocorreu_em: string; /** Arquivada (13/12/2026); null ou ausente = ativa. */ arquivada_em?: string | null }

/** Fonte única das colunas do quadro: nome e a classe da cor. Nenhuma tela repete o nome de uma etapa por conta própria. */
export const ETAPAS: ReadonlyArray<{ id: EtapaNegocio; nome: string; classe: string; aberta: boolean }> = [
  { id: 'novo', nome: 'Novo', classe: 'crm-e--novo', aberta: true },
  { id: 'conversa_marcada', nome: 'Conversa marcada', classe: 'crm-e--marcada', aberta: true },
  { id: 'conversando', nome: 'Conversando', classe: 'crm-e--conversando', aberta: true },
  { id: 'proposta', nome: 'Proposta enviada', classe: 'crm-e--proposta', aberta: true },
  { id: 'negociacao', nome: 'Negociação', classe: 'crm-e--negociacao', aberta: true },
  { id: 'ganho', nome: 'Fechou', classe: 'crm-e--ganho', aberta: false },
  { id: 'perdido', nome: 'Perdeu', classe: 'crm-e--perdido', aberta: false },
]
export const etapaDe = (id: EtapaNegocio) => ETAPAS.find((e) => e.id === id) ?? ETAPAS[0]
const ehEtapa = (id: string): id is EtapaNegocio => ETAPAS.some((e) => e.id === id)

export const SITUACOES_CONTATO: ReadonlyArray<{ id: SituacaoContato; nome: string; classe: string }> = [
  { id: 'novo', nome: 'Novo', classe: 'ad-st--aviso' },
  { id: 'em_contato', nome: 'Em contato', classe: 'ad-st--ok' },
  { id: 'convertido', nome: 'Virou cliente', classe: 'ad-st--ok' },
  { id: 'perdido', nome: 'Perdido', classe: 'ad-st--erro' },
]
export const TIPOS_ATIVIDADE: ReadonlyArray<{ id: TipoAtividade; nome: string }> = [
  { id: 'whatsapp', nome: 'WhatsApp' },
  { id: 'ligacao', nome: 'Ligação' },
  { id: 'reuniao', nome: 'Reunião' },
  { id: 'email', nome: 'E-mail' },
  { id: 'nota', nome: 'Nota' },
]

export const PASSO_POSICAO = 1024
export function posicaoAoSoltar(acima: number | undefined, abaixo: number | undefined): number {
  if (acima !== undefined && abaixo !== undefined) return (acima + abaixo) / 2
  if (acima !== undefined) return acima + PASSO_POSICAO
  if (abaixo !== undefined) return abaixo - PASSO_POSICAO
  return PASSO_POSICAO
}

export function porEtapa(negocios: Negocio[]): Record<EtapaNegocio, Negocio[]> {
  const g = Object.fromEntries(ETAPAS.map((e) => [e.id, [] as Negocio[]])) as Record<EtapaNegocio, Negocio[]>
  for (const n of [...negocios].sort((a, b) => a.posicao - b.posicao)) g[n.etapa]?.push(n)
  return g
}

/**
 * Onde o cartão cai ao ser solto. `sobreId` é o id de uma coluna (etapa) ou de outro cartão.
 * Em cima de um cartão: entra antes dele. Na coluna: vai para o fim. null = não muda nada.
 */
export function destinoAoSoltar(negocios: Negocio[], ativoId: string, sobreId: string | null): { etapa: EtapaNegocio; posicao: number } | null {
  if (!sobreId || sobreId === ativoId) return null
  const ativo = negocios.find((n) => n.id === ativoId)
  if (!ativo) return null
  const etapa: EtapaNegocio = ehEtapa(sobreId) ? sobreId : (negocios.find((n) => n.id === sobreId)?.etapa ?? ativo.etapa)
  const coluna = porEtapa(negocios)[etapa].filter((n) => n.id !== ativoId)
  const sobre = coluna.findIndex((n) => n.id === sobreId)
  const i = sobre === -1 ? coluna.length : sobre
  return { etapa, posicao: posicaoAoSoltar(coluna[i - 1]?.posicao, coluna[i]?.posicao) }
}

export type SituacaoPrazo = 'vencido' | 'perto' | 'normal'
const DIAS_PERTO = 3
/** Compara só o dia (não a hora), para não marcar "vencido" no próprio dia. Negócio fechado não tem prazo em alerta. */
export function situacaoDoPrazo(prazo: string | null, etapa: EtapaNegocio, agora: Date = new Date()): SituacaoPrazo {
  if (!prazo || !etapaDe(etapa).aberta) return 'normal'
  const [a, m, d] = prazo.split('-').map(Number)
  const dia = new Date(a, (m ?? 1) - 1, d ?? 1).getTime()
  const hoje = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate()).getTime()
  const falta = Math.round((dia - hoje) / 86_400_000)
  return falta < 0 ? 'vencido' : falta <= DIAS_PERTO ? 'perto' : 'normal'
}

const semAcento = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
export function filtrarContatos(contatos: Contato[], busca: string, situacao: SituacaoContato | 'todas'): Contato[] {
  const q = semAcento(busca.trim())
  return contatos.filter((c) => (situacao === 'todas' || c.situacao === situacao) && (q === '' || [c.nome, c.empresa, c.email, c.telefone].some((v) => v && semAcento(v).includes(q))))
}

export interface NumerosDoCrm { contatos: number; abertos: number; valor_aberto: number; conversao: number; funil: Array<{ etapa: EtapaNegocio; nome: string; classe: string; quantos: number }>; proximos: Negocio[] }
export function numerosDoCrm(negocios: Negocio[], contatos: number, limite = 5): NumerosDoCrm {
  const abertos = negocios.filter((n) => etapaDe(n.etapa).aberta)
  const ganhos = negocios.filter((n) => n.etapa === 'ganho').length
  const fechados = ganhos + negocios.filter((n) => n.etapa === 'perdido').length
  return {
    contatos,
    abertos: abertos.length,
    valor_aberto: Math.round(abertos.reduce((s, n) => s + n.valor, 0) * 100) / 100,
    conversao: fechados === 0 ? 0 : ganhos / fechados,
    funil: ETAPAS.map((e) => ({ etapa: e.id, nome: e.nome, classe: e.classe, quantos: negocios.filter((n) => n.etapa === e.id).length })),
    proximos: abertos.filter((n) => n.prazo).sort((a, b) => String(a.prazo).localeCompare(String(b.prazo))).slice(0, limite),
  }
}

// ── Novos clientes (Luiz, 13/12/2026, proposta "3 com 1") ──
// O plano vira o valor do negócio (e o valor diz qual é o plano), sem coluna nova no banco: os preços são fixos (planos.ts).
export function valorDoPlano(plano: IdPlano, ciclo: Ciclo): number { return ciclo === 'anual' ? valorAnual(plano) : MENSAL[plano] }
export function planoDoValor(valor: number): { plano: IdPlano; ciclo: Ciclo } | null {
  for (const plano of PLANOS) for (const ciclo of ['mensal', 'anual'] as const) if (Math.abs(valorDoPlano(plano, ciclo) - valor) < 0.005) return { plano, ciclo }
  return null
}
export const NOME_DO_PLANO: Record<IdPlano, string> = { start: 'Start', team: 'Team', master: 'Master' }
export function tituloDoNegocio(plano: IdPlano | null, ciclo: Ciclo, nome: string): string { return plano ? `Plano ${NOME_DO_PLANO[plano]} ${ciclo}` : nome.trim() }

/** O que ainda falta no cartão, para o representante completar tocando nele. Cartão fechado (Fechou/Perdeu) não cobra nada. */
export function faltaNoCartao(n: Pick<Negocio, 'valor' | 'prazo' | 'etapa'>, contato: Pick<Contato, 'telefone'> | null): string[] {
  if (!etapaDe(n.etapa).aberta) return []
  return [!contato?.telefone?.trim() && 'WhatsApp', !(n.valor > 0) && 'plano', !n.prazo && 'retorno'].filter((x): x is string => !!x)
}

const FUSO_BRASILIA = -3 * 3_600_000
const diaISO = (t: number) => new Date(t).toISOString().slice(0, 10)
/** O dia de "daqui a N dias", contado no calendário de Brasília. */
export function diaDoRetorno(dias: number, agora: Date = new Date()): string { return diaISO(agora.getTime() + FUSO_BRASILIA + dias * 86_400_000) }
const SEMANA = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado']
/** "Amanhã, segunda, 14/12" — como a gente fala. */
export function retornoPorExtenso(dia: string, agora: Date = new Date()): string {
  const [a, m, d] = dia.split('-').map(Number)
  const semana = SEMANA[new Date(Date.UTC(a, m - 1, d)).getUTCDay()]
  const dm = `${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}`
  const quando = dia === diaDoRetorno(0, agora) ? 'Hoje' : dia === diaDoRetorno(1, agora) ? 'Amanhã' : ''
  return quando ? `${quando}, ${semana}, ${dm}` : `${semana[0].toUpperCase()}${semana.slice(1)}, ${dm}`
}

/** O contato que já existe com esse nome (qualquer palavra começando pelo que foi digitado, sem acento), a partir de 3 letras. */
export function contatoParecido(contatos: Contato[], nome: string): Contato | null {
  const q = semAcento(nome.trim())
  if (q.length < 3) return null
  return contatos.find((c) => { const n = semAcento(c.nome); return n.startsWith(q) || n.split(/\s+/).some((p) => p.startsWith(q)) }) ?? null
}

// ── Quadro sanfona (Luiz, 13/12/2026) ──
export const COLUNA_ABERTA = 300
export const COLUNA_FINA = 52
export const GAP_QUADRO = 8
const COLUNA_NORMAL_MIN = 150
const COLUNA_LEGIVEL = 110
/**
 * Largura de cada coluna para caber tudo em `largura` px. `abertas` = a do mouse e as com alfinete.
 * Fechada que não cabe com 150 px vira tira (título em pé). A barra de rolar só aparece quando as abertas não cabem.
 * null = não deu para medir a tela: a tela usa o jeito antigo (rolar para o lado).
 */
export function largurasDoQuadro(largura: number, n: number, abertas: ReadonlySet<number>): { larguras: number[]; finas: boolean[]; rola: boolean } | null {
  if (!(largura > 0) || n <= 0) return null
  const vaos = GAP_QUADRO * (n - 1)
  const idx = Array.from({ length: n }, (_, i) => i)
  if (abertas.size === 0) {
    // Sem mouse e sem alfinete, todas dividem a tela; só viram tira se nem assim dá para ler.
    const w = (largura - vaos) / n
    return { larguras: idx.map(() => w), finas: idx.map(() => w < COLUNA_LEGIVEL), rola: false }
  }
  const qtAbertas = idx.filter((i) => abertas.has(i)).length
  const fechadas = n - qtAbertas
  let wf = fechadas ? (largura - vaos - qtAbertas * COLUNA_ABERTA) / fechadas : 0
  const fina = wf < COLUNA_NORMAL_MIN
  if (fina) wf = COLUNA_FINA
  const total = qtAbertas * COLUNA_ABERTA + fechadas * wf + vaos
  const wa = total < largura ? COLUNA_ABERTA + (largura - total) / qtAbertas : COLUNA_ABERTA
  return { larguras: idx.map((i) => (abertas.has(i) ? wa : wf)), finas: idx.map((i) => !abertas.has(i) && fina), rola: total > largura + 0.5 }
}
