// Planos (Luiz, 28/11/2026): o que cada plano libera no servidor. Preços em pagamento/config.ts.
import type { Licenca } from './tipos.ts'

export type Plano = 'start' | 'team' | 'master'
/** Computadores construindo ao mesmo tempo. */
export const COMPUTADORES: Record<Plano, number> = { start: 1, team: 2, master: 4 }
/** Licença sem plano gravado (antes da 0040, teste grátis, cortesia) = Start. */
export const planoDaLicencaOu = (l: Pick<Licenca, 'plano'>): Plano => (l.plano === 'team' || l.plano === 'master' ? l.plano : 'start')
