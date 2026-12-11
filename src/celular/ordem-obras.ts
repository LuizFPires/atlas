// Luiz, 11/12/2026 15h40: as obras ficam na ordem das últimas interações da pessoa. Quem ela abriu por último vai para o topo;
// as que ela nunca abriu neste celular seguem pela atualização mais nova. Fica só neste aparelho (localStorage).
type Armazem = { getItem(k: string): string | null; setItem(k: string, v: string): void } | null | undefined
const CHAVE = 'atlas:celular:toques'

const padrao = (): Armazem => { try { return typeof localStorage === 'undefined' ? null : localStorage } catch { return null } }

export function lerToques(s: Armazem = padrao()): Record<string, number> {
  try {
    const v = JSON.parse(s?.getItem(CHAVE) ?? '{}')
    if (!v || typeof v !== 'object' || Array.isArray(v)) return {}
    return Object.fromEntries(Object.entries(v).filter(([, t]) => typeof t === 'number' && Number.isFinite(t))) as Record<string, number>
  } catch { return {} }
}

export function tocar(id: string, s: Armazem = padrao(), agora: () => number = Date.now) {
  try {
    if (!s) return
    const t = { ...lerToques(s), [id]: agora() }
    const ultimos = Object.entries(t).sort((a, b) => b[1] - a[1]).slice(0, 200) // não cresce sem fim
    s.setItem(CHAVE, JSON.stringify(Object.fromEntries(ultimos)))
  } catch { /* sem armazenamento: a ordem fica pela atualização */ }
}

export function ordenarPorToque<T extends { id: string; em?: string }>(itens: T[], toques: Record<string, number>): T[] {
  const q = (x: T) => Date.parse(x.em ?? '') || 0
  return [...itens].sort((a, b) => {
    const ta = toques[a.id], tb = toques[b.id]
    if (ta !== undefined && tb !== undefined) return tb - ta
    if (ta !== undefined) return -1
    if (tb !== undefined) return 1
    return q(b) - q(a)
  })
}
