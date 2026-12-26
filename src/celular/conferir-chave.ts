// O celular confere a chave no próprio site (GitHub ou Vercel) antes de trancar e mandar (26/12/2026): a pessoa vê o nome da conta na
// hora, mesmo com o computador desligado. A chave vai direto do celular para o site oficial; o servidor do Atlas não participa.
const SITES = { github: 'https://api.github.com/user', vercel: 'https://api.vercel.com/v2/user' } as const
export type Conferida = { ok: true; usuario: string | null } | { ok: false; motivo: 'recusada' | 'permissoes' }

/** Sem resposta do site (sem internet, ou o site não deixa perguntar do navegador): segue sem o nome; o computador confere depois. */
export async function conferirChave(conta: keyof typeof SITES, chave: string, buscar: typeof fetch = fetch): Promise<Conferida> {
  let r: Response
  try { r = await buscar(SITES[conta], { headers: { Authorization: `Bearer ${chave}` }, credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(8000) }) } catch { return { ok: true, usuario: null } }
  if (r.status === 401 || r.status === 403) return { ok: false, motivo: 'recusada' }
  if (!r.ok) return { ok: true, usuario: null }
  const escopos = conta === 'github' ? r.headers.get('x-oauth-scopes') : null
  if (escopos !== null) {
    const l = escopos.split(',').map((x) => x.trim())
    if (!l.includes('repo') || !l.includes('workflow') || !l.some((x) => /^(read|write|admin):org$/.test(x))) return { ok: false, motivo: 'permissoes' }
  }
  const j = await r.json().catch(() => null) as { login?: unknown; user?: { username?: unknown } } | null
  const u = conta === 'github' ? j?.login : j?.user?.username
  return { ok: true, usuario: typeof u === 'string' ? u.slice(0, 60) : null }
}
