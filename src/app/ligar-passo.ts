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

/**
 * Ligar com código (GitHub e Vercel): o site às vezes pede para entrar antes de mostrar o campo do código (Luiz, 08/12/2026:
 * a tela dizia "escreva o código" enquanto o site pedia o e-mail). A instrução segue a página aberta. Endereço desconhecido = código.
 */
/** 'criar' e 'outra' (Igor, 27/12/2026): o site saiu do caminho do código; a tela oferece voltar a ele. */
export type PaginaDoCodigo = 'codigo' | 'entrar' | 'github-entrar' | 'criar' | 'outra'
export function paginaDoCodigo(conta: string, url: string): PaginaDoCodigo {
  let u: URL
  try { u = new URL(url) } catch { return 'codigo' }
  const p = u.pathname
  if (u.hostname === 'github.com') {
    if (p === '/login/device' || p.startsWith('/login/device/')) return 'codigo'
    if (/^\/(login|session|sessions|password_reset)(\/|$)/.test(p)) return 'github-entrar'
    return /^\/(signup|join)(\/|$)/.test(p) ? 'criar' : 'outra'
  }
  if (conta === 'hosp' && u.hostname === 'vercel.com') return /^\/(oauth\/)?device\/?$/.test(p) ? 'codigo' : 'entrar'
  return 'codigo'
}
