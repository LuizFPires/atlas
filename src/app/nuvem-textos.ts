// M96 partes 6 a 9 — os textos dos minutos do GitHub, iguais no computador e no celular (regra fixa, sem IA).
import type { MinutosGithub } from './ponte-nuvem'

/** Abaixo disso o celular mostra o aviso com as quatro escolhas (tela 4): menos de 2 horas de obra. */
export const MINUTOS_ACABANDO = 120

export const pctUsado = (m: MinutosGithub) => (m.total > 0 ? Math.min(100, Math.max(0, Math.round(((m.total - m.sobrando) / m.total) * 100))) : 100)
export const horasDeObra = (sobrando: number) => Math.floor(Math.max(0, sobrando) / 60)
const num = (n: number) => n.toLocaleString('pt-BR')

/** "1.420 de 2.000 minutos sobrando · dá para ~23 h de obra · renova dia 1º". */
export function textoMinutos(m: MinutosGithub) {
  const h = horasDeObra(m.sobrando)
  const quanto = h < 1 ? 'menos de 1 hora de obra' : `dá para ~${h} h de obra`
  return `${num(m.sobrando)} de ${num(m.total)} minutos sobrando · ${quanto} · renova dia 1º${m.estimado ? ' · estimado' : ''}`
}

/** "daqui a 9 dias" até a data de renovação (YYYY-MM-DD). */
export function diasAte(renova: string | null, agora = new Date()) {
  if (!renova || !/^\d{4}-\d{2}-\d{2}$/.test(renova)) return null
  const dias = Math.ceil((Date.parse(`${renova}T03:00:00Z`) - agora.getTime()) / 86_400_000)
  return dias <= 0 ? 'hoje' : dias === 1 ? 'amanhã' : `daqui a ${dias} dias`
}
