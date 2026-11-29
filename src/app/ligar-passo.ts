// Em que página do Supabase o site ao lado está (Luiz, 29/11/2026: "a instrução tem que ser fiel ao que está na tela").
// Sem endereço (ainda carregando ou fora do Atlas instalado), vale a instrução da página das chaves, como antes.
export type PaginaSupabase = 'entrar' | 'github-entrar' | 'autorizar' | 'painel' | 'chaves'

export function paginaSupabase(url: string): PaginaSupabase {
  let u: URL
  try { u = new URL(url) } catch { return 'chaves' }
  const p = u.pathname
  if (u.hostname === 'github.com') {
    if (p.startsWith('/login/oauth')) return 'autorizar'
    if (/^\/(login|session|sessions)(\/|$)/.test(p)) return 'github-entrar'
    return 'chaves'
  }
  if (u.hostname !== 'supabase.com') return 'chaves'
  if (/^\/dashboard\/(sign-in|sign-up|forgot-password)/.test(p)) return 'entrar'
  if (p.startsWith('/dashboard/account/tokens')) return 'chaves'
  if (p.startsWith('/dashboard')) return 'painel'
  return 'entrar'
}
