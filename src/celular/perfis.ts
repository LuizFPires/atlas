// Perfis no aplicativo (Luiz, 13/12/2026): um login só (e-mail + código); o servidor diz quais perfis o e-mail tem.
// Cliente é sempre cliente; representante pode ser representante e cliente; só o administrador tem os três — e o perfil
// Representante dele é de consulta (escolhe qual representante e vê o painel dele, sem mudar nada).
import type { Resp } from '../web/portal-api'

export type IdPerfil = 'cliente' | 'representante' | 'admin'
export interface QuaisPerfis { cliente: boolean; representante: boolean; admin: boolean; consulta_representante: boolean }
/** R e A são as pontes do representante e do administrador (tipadas em web/PaineisNoApp, que carrega à parte). */
export interface PontePerfis<R = unknown, A = unknown> {
  ver(): Promise<Resp<QuaisPerfis>>
  /** `como` = o administrador vendo como este representante (só consulta). */
  representante(como?: string): R
  admin(): A
}

export const NOME_PERFIL: Record<IdPerfil, string> = { cliente: 'Cliente', representante: 'Representante', admin: 'Administrador' }

/** A ordem da tela: o representante de verdade vem primeiro (é o trabalho dele); no administrador, cliente, representante e admin. */
export function listaDePerfis(q: QuaisPerfis): IdPerfil[] {
  if (q.admin) return [...(q.cliente ? ['cliente' as const] : []), 'representante', 'admin']
  return [...(q.representante ? ['representante' as const] : []), ...(q.cliente ? ['cliente' as const] : [])]
}

const CHAVE = 'atlas.app.perfil'
export function ultimoPerfil(): IdPerfil | null {
  try { const v = localStorage.getItem(CHAVE); return v === 'cliente' || v === 'representante' || v === 'admin' ? v : null } catch { return null }
}
export function guardarUltimoPerfil(p: IdPerfil | null) {
  try { if (p) localStorage.setItem(CHAVE, p); else localStorage.removeItem(CHAVE) } catch { /* vale só nesta visita */ }
}

