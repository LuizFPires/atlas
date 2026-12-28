// Porta do agente de sucesso (app/adaptadores/agente-sucesso.cjs). O texto que volta já vem limpo de lá; aqui só se confere o formato.
import { textoDaObra } from '../ponte-cota'
import type { TipoSinal } from './sinais'

export const BOTOES = {
  'ligar-github': 'Ligar o GitHub',
  'ligar-contas': 'Ligar as contas',
  'codigo-github': 'Abrir github.com/login/device',
  'entrar-claude': 'Entrar no Claude',
  'abrir-publicar': 'Ir para Colocar no ar',
  'abrir-obra': 'Abrir a obra',
  // No celular (27/12/2026): só o que o celular faz de verdade.
  'cel-contas': 'Ligar pelo celular',
  'cel-obra': 'Abrir a obra',
  'cel-notebook': 'Ver o seu notebook',
  conversar: 'Resolver com o Claude',
} as const
export type AcaoSucesso = keyof typeof BOTOES
export interface PedidoSucesso { sinal: TipoSinal; detalhe?: string; tela: string; pasta?: string; texto: string; acoes: AcaoSucesso[] }
export interface AvisoSucesso { titulo: string; texto: string; passos: string[]; acao: AcaoSucesso }
export type NivelEscolhido = 'auto' | 'sempre' | 'sinais' | 'certezas'
export interface ResumoSucesso { nivel: NivelEscolhido; hoje: number; limite: number; historico: { em: string; tela: string; sinal: TipoSinal; titulo: string | null }[] }
export interface PonteSucesso {
  investigar(p: PedidoSucesso): Promise<AvisoSucesso | null>
  /** "O que o Atlas conferiu" e quanto ele olha. */
  resumo?(): Promise<ResumoSucesso>
  mudarNivel?(n: NivelEscolhido): Promise<ResumoSucesso>
  /** A pessoa não está na frente do computador: o aviso chega no celular. */
  avisarCelular?(titulo: string, texto: string): Promise<void>
}
/** O que vai ao celular (dentro do que o notebook publica). `pedido`: resposta a uma olhada pedida por ele; `nada`: não havia dificuldade. */
export interface PercebeuCelular { pedido?: string; obra?: string; em: string; nada?: true; aviso?: AvisoSucesso }
/** A ação do computador, do jeito que o celular consegue fazer. */
export const acaoNoCelular = (a: AcaoSucesso): AcaoSucesso => a === 'ligar-github' || a === 'ligar-contas' || a === 'codigo-github' ? 'cel-contas' : a === 'abrir-publicar' || a === 'abrir-obra' ? 'cel-obra' : a === 'entrar-claude' ? 'cel-notebook' : a
const ACOES_CEL: AcaoSucesso[] = ['cel-contas', 'cel-obra', 'cel-notebook', 'conversar']
/** O que o computador percebeu com a pessoa longe: guardado aqui até o notebook publicar (celular-remoto.ts). */
let longe: PercebeuCelular | null = null
export const guardarLonge = (p: PercebeuCelular | null) => { longe = p }
export const lerLonge = () => longe

export function lerPercebeu(x: unknown): PercebeuCelular | null {
  const o = (x && typeof x === 'object' ? x : null) as Record<string, unknown> | null
  if (!o || typeof o.em !== 'string' || Number.isNaN(Date.parse(o.em))) return null
  const aviso = normalizarAviso(o.aviso, ACOES_CEL)
  if (!aviso && o.nada !== true) return null
  return { em: o.em, ...(typeof o.pedido === 'string' && /^[0-9a-f]{8,64}$/.test(o.pedido) ? { pedido: o.pedido } : {}), ...(typeof o.obra === 'string' && /^[\w.-]{1,80}$/.test(o.obra) ? { obra: o.obra } : {}), ...(aviso ? { aviso } : { nada: true as const }) }
}

export function normalizarAviso(r: unknown, acoes: AcaoSucesso[]): AvisoSucesso | null {
  const o = (r && typeof r === 'object' ? r : null) as Record<string, unknown> | null
  if (!o || typeof o.titulo !== 'string' || typeof o.texto !== 'string') return null
  const acao = acoes.find((a) => a === o.acao)
  const titulo = textoDaObra(o.titulo, 80); const texto = textoDaObra(o.texto, 500)
  if (!acao || !titulo || !texto) return null
  return { titulo, texto, acao, passos: (Array.isArray(o.passos) ? o.passos : []).filter((x): x is string => typeof x === 'string').slice(0, 4).map((x) => textoDaObra(x, 220)).filter(Boolean) }
}
