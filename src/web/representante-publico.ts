// Luiz (12/12/2026): o site pergunta ao servidor o nome de quem está atendendo pelo código (POST /representante-publico).
// Só nome, cidade e UF voltam, e só de representante ativo. Uma pergunta por código por visita.
import { configCompra, type ConfigCompra } from './compra'

export interface RepPublico { nome: string; cidade: string; uf: string }
const memo = new Map<string, Promise<RepPublico | null>>()

export function buscarRepresentante(codigo: string, cfg: Pick<ConfigCompra, 'api'> | null = configCompra(), f: typeof fetch = fetch): Promise<RepPublico | null> {
  const c = codigo.trim().toLowerCase()
  if (!/^[a-z0-9]{3,20}$/.test(c) || !cfg) return Promise.resolve(null)
  const ja = memo.get(c)
  if (ja) return ja
  const p = f(`${cfg.api}/representante-publico`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ codigo: c }) })
    .then(async (r) => {
      const d = (await r.json().catch(() => ({}))) as { ok?: boolean; nome?: unknown; cidade?: unknown; uf?: unknown }
      // O que vem do servidor é dado: só texto, curto (o React escapa na tela).
      const txt = (v: unknown, n: number) => (typeof v === 'string' ? v.slice(0, n) : '')
      return r.ok && d.ok === true && txt(d.nome, 80) ? { nome: txt(d.nome, 80), cidade: txt(d.cidade, 80), uf: txt(d.uf, 4) } : null
    })
    .catch(() => { memo.delete(c); return null })
  memo.set(c, p)
  return p
}
