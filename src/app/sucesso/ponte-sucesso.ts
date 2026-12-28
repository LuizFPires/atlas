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
  conversar: 'Resolver com o Claude',
} as const
export type AcaoSucesso = keyof typeof BOTOES
export interface PedidoSucesso { sinal: TipoSinal; detalhe?: string; tela: string; pasta?: string; texto: string; acoes: AcaoSucesso[] }
export interface AvisoSucesso { titulo: string; texto: string; passos: string[]; acao: AcaoSucesso }
export interface PonteSucesso { investigar(p: PedidoSucesso): Promise<AvisoSucesso | null> }

export function normalizarAviso(r: unknown, acoes: AcaoSucesso[]): AvisoSucesso | null {
  const o = (r && typeof r === 'object' ? r : null) as Record<string, unknown> | null
  if (!o || typeof o.titulo !== 'string' || typeof o.texto !== 'string') return null
  const acao = acoes.find((a) => a === o.acao)
  const titulo = textoDaObra(o.titulo, 80); const texto = textoDaObra(o.texto, 500)
  if (!acao || !titulo || !texto) return null
  return { titulo, texto, acao, passos: (Array.isArray(o.passos) ? o.passos : []).filter((x): x is string => typeof x === 'string').slice(0, 4).map((x) => textoDaObra(x, 220)).filter(Boolean) }
}
