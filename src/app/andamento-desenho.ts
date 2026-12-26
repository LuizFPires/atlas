/** Quanto do desenho de um pedido já foi (estimativa de 4 minutos; para em 95% até ficar pronto de verdade). */
const DESENHO_MS = 4 * 60_000
export function pctDoDesenho(desde: string, agora: number): number {
  const pct = Math.round(((agora - Date.parse(desde)) / DESENHO_MS) * 100)
  return Number.isFinite(pct) ? Math.min(95, Math.max(5, pct)) : 5
}
