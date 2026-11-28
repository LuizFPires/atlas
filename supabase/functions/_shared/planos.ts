// Planos (Luiz, 28/11/2026): o que cada plano libera no servidor. Preços em pagamento/config.ts.
import type { Licenca } from './tipos.ts'

export type Plano = 'start' | 'team' | 'master'
/** Computadores construindo ao mesmo tempo. */
export const COMPUTADORES: Record<Plano, number> = { start: 1, team: 2, master: 4 }
/** Cortesia do gestor = Master até a validade (Luiz, 28/11/2026); teste grátis da página de vendas = Start; sem plano gravado = Start. */
export const planoDaLicencaOu = (l: Pick<Licenca, 'plano' | 'tipo' | 'origem'>): Plano => {
  if (l.tipo === 'cortesia') return l.origem === 'degustacao' ? 'start' : 'master'
  return l.plano === 'team' || l.plano === 'master' ? l.plano : 'start'
}
