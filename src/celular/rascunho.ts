// Luiz (18/12/2026 06h16): "não perder o que o usuário já fez". O que a pessoa conta no celular fica guardado no próprio celular na
// hora (nunca no servidor): voltar, fechar o app ou ficar sem internet não apaga. Sai quando a obra é mandada ao computador.
export interface Rascunho { relato: string; em: string }

const CHAVE = 'atlas:cel:rascunho'
const MAX = 20_000

export function lerRascunho(): Rascunho | null {
  try {
    const o = JSON.parse(localStorage.getItem(CHAVE) ?? 'null') as Partial<Rascunho> | null
    if (!o || typeof o.relato !== 'string' || !o.relato.trim()) return null
    return { relato: o.relato.slice(0, MAX), em: typeof o.em === 'string' ? o.em : new Date().toISOString() }
  } catch { return null }
}

export function guardarRascunho(relato: string): void {
  try {
    if (!relato.trim()) { localStorage.removeItem(CHAVE); return }
    localStorage.setItem(CHAVE, JSON.stringify({ relato: relato.slice(0, MAX), em: new Date().toISOString() }))
  } catch { /* sem armazenamento: segue sem guardar */ }
}

export function apagarRascunho(): void {
  try { localStorage.removeItem(CHAVE) } catch { /* sem armazenamento */ }
}
