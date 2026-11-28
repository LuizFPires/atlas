// Código do link de instalação (uso único) dentro da tela do app. Ele chega de dois jeitos (app/link-instalacao.cjs):
// na abertura do app (`--token=` nos argumentos) ou depois, com o app já aberto, quando o cliente clica em
// "Liberar o Atlas neste computador" na página do e-mail (o navegador abre atlas://ativar?t=<código>).
import { useEffect, useState } from 'react'
import type { PonteDesktop } from './ponte'
import { flag } from './tela'

const TOKEN_RE = /^[\w-]{20,128}$/

export function useTokenDoLink(ponte: Pick<PonteDesktop, 'argv' | 'aoReceberLink'>): string {
  const [token, setToken] = useState(() => flag(ponte.argv, 'token'))
  useEffect(() => {
    ponte.aoReceberLink?.((t) => { if (TOKEN_RE.test(t)) setToken(t) })
  }, [ponte])
  return token
}

/** O que a pessoa colou na tela do Atlas (Luiz no Mac do irmão, 28/11/2026: o Mac abria o link numa cópia errada do Atlas).
 *  Aceita o link do e-mail (https://…?t=<código>), o atlas://ativar?t=<código> ou só o código. Fora disso: ''. */
export function tokenDoTextoColado(texto: string): string {
  const t = texto.trim()
  if (TOKEN_RE.test(t)) return t
  try { const v = new URL(t).searchParams.get('t') ?? ''; return TOKEN_RE.test(v) ? v : '' } catch { return '' }
}
