// M89 — Link do representante (atlas-ia.app.br/r/<código>).
// Regra do Luiz (04/12/2026): a venda só vai para o representante se o cliente entrar pelo link dele, sem prazo.
// O código fica lembrado neste aparelho; abrindo o link de outro representante, vale o último. Só o código é guardado.
const CHAVE = 'atlas.representante'
const CODIGO_RE = /^[a-z0-9]{3,20}$/

/** Se o caminho for /r/<código>, guarda o código e devolve true. Qualquer outro caminho não mexe em nada. */
export function guardarLinkDoRepresentante(caminho: string): boolean {
  const m = /^\/r\/([^/]+)\/?$/.exec(caminho)
  const codigo = m ? m[1].toLowerCase() : ''
  if (!CODIGO_RE.test(codigo)) return false
  try { localStorage.setItem(CHAVE, codigo) } catch { /* aparelho sem armazenamento: a venda segue sem o código */ }
  return true
}

/** O código do último link de representante aberto neste aparelho (ou nulo). */
export function codigoDoRepresentante(): string | null {
  try {
    const c = localStorage.getItem(CHAVE)
    return c && CODIGO_RE.test(c) ? c : null
  } catch { return null }
}
