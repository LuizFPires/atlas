// Consumo no admin (Luiz, 01/12/2026): onde a cota do Claude dos clientes vai. O computador manda só os NÚMEROS de cada rodada
// (custo equivalente que o próprio Claude Code informa, passos, tokens, cache, duração) e o tipo de trabalho; nunca texto da
// conversa nem código. O painel do Luiz soma por obra e por tipo, para otimizar com dados e não no palpite.
import { adminLogado, type DepsAdmin } from './admin.ts'
import { limparTexto } from './status-obras.ts'
import { licencaDoDispositivo } from './travas.ts'
import { type ConsumoObra, type Deps, ErroRegra, type TipoConsumo } from './tipos.ts'

export const MAX_CONSUMO_LOTE = 200
const TIPOS: TipoConsumo[] = ['linha', 'pedido', 'ajuda', 'vistoria', 'prototipo', 'estilo', 'outro']
const DIA = 24 * 60 * 60_000
const invalido = () => new ErroRegra('consumo_invalido', 'Números de consumo inválidos.', 400)
const num = (v: unknown, max: number, inteiro = true): number => {
  if (typeof v !== 'number' || !Number.isFinite(v) || v < 0 || v > max || (inteiro && !Number.isInteger(v))) throw invalido()
  return v
}

export function validarConsumo(entrada: unknown, agora: Date): Array<Omit<ConsumoObra, 'licenca_id'>> {
  if (!Array.isArray(entrada) || entrada.length > MAX_CONSUMO_LOTE) throw invalido()
  return entrada.map((x) => {
    if (!x || typeof x !== 'object') throw invalido()
    const o = x as Record<string, unknown>
    if (typeof o.obra_id !== 'string' || !/^[\w.-]{1,64}$/.test(o.obra_id) || o.obra_id.includes('..')) throw invalido()
    const fim = typeof o.fim === 'string' ? new Date(o.fim) : new Date(NaN)
    if (Number.isNaN(fim.getTime()) || fim.getTime() > agora.getTime() + 5 * 60_000) throw invalido()
    const tipo = TIPOS.includes(o.tipo as TipoConsumo) ? o.tipo as TipoConsumo : 'outro'
    const motivo = typeof o.motivo === 'string' && /^[a-z-]{1,30}$/.test(o.motivo) ? o.motivo : null
    const porAgente: ConsumoObra['por_agente'] = {}
    if (o.agentes !== undefined) {
      if (!o.agentes || typeof o.agentes !== 'object' || Array.isArray(o.agentes)) throw invalido()
      const pares = Object.entries(o.agentes as Record<string, unknown>)
      if (pares.length > 20) throw invalido()
      for (const [a, v] of pares) {
        if (!/^[a-z][a-z0-9-]{0,29}$/.test(a) || !v || typeof v !== 'object') throw invalido()
        const x = v as Record<string, unknown>
        porAgente[a] = { custo: Math.round(num(x.custo, 10_000, false) * 10_000) / 10_000, saida: num(x.saida, 1e10), cache_lido: num(x.cache_lido, 1e11), chamadas: num(x.chamadas, 10_000) }
      }
    }
    return {
      por_agente: porAgente,
      obra_id: o.obra_id, obra_nome: limparTexto(o.obra_nome, 80), tipo, fim,
      custo: Math.round(num(o.custo, 10_000, false) * 10_000) / 10_000,
      passos: num(o.passos, 100_000), entrada: num(o.entrada, 1e10), saida: num(o.saida, 1e10),
      cache_lido: num(o.cache_lido, 1e11), cache_criado: num(o.cache_criado, 1e10), duracao_ms: num(o.duracao_ms, 7 * DIA), motivo,
    }
  })
}

export async function enviarConsumo(d: Deps, a: { email: unknown; computador_hash: unknown; token_dispositivo: string; rodadas: unknown }) {
  const lic = await licencaDoDispositivo(d, a, 'consumo', 120)
  const linhas = validarConsumo(a.rodadas, d.agora())
  if (linhas.length) await d.store.registrarConsumos(linhas.map((l) => ({ ...l, licenca_id: lic.id })))
  await d.store.apagarConsumosAntes(lic.id, new Date(d.agora().getTime() - 30 * DIA))
  return { ok: true as const, gravadas: linhas.length }
}

/** Painel do Luiz: últimos 7 dias, por obra (mais cara primeiro) e por tipo de trabalho. */
export async function painelConsumo(d: DepsAdmin, jwt: string) {
  await adminLogado(d, jwt)
  const desde = new Date(d.agora().getTime() - 7 * DIA)
  const [linhas, clientes, licencas] = await Promise.all([d.store.consumosRecentes(desde, 5000), d.store.listarClientes(), d.store.listarLicencas()])
  const nome = (licencaId: string) => { const l = licencas.find((x) => x.id === licencaId); const c = l ? clientes.find((x) => x.id === l.cliente_id) : null; return c ? (c.nome_tratamento || c.email_compra) : 'cliente' }
  const r4 = (v: number) => Math.round(v * 10_000) / 10_000
  const agentes = new Map<string, { agente: string; custo: number; chamadas: number }>()
  type Obra = { agentes: Record<string, number>; licenca_id: string; obra_id: string; obra_nome: string; cliente: string; custo: number; rodadas: number; sem_avanco: number; passos: number; entrada: number; cache_lido: number; cache_criado: number; por_tipo: Record<string, number> }
  const obras = new Map<string, Obra>()
  const tipos = new Map<string, { tipo: string; custo: number; rodadas: number }>()
  for (const c of linhas) {
    const k = `${c.licenca_id}|${c.obra_id}`
    const o = obras.get(k) ?? { licenca_id: c.licenca_id, obra_id: c.obra_id, obra_nome: c.obra_nome || c.obra_id, cliente: nome(c.licenca_id), agentes: {}, custo: 0, rodadas: 0, sem_avanco: 0, passos: 0, entrada: 0, cache_lido: 0, cache_criado: 0, por_tipo: {} }
    o.custo += c.custo; o.rodadas++; o.passos += c.passos; o.entrada += c.entrada; o.cache_lido += c.cache_lido; o.cache_criado += c.cache_criado
    if (c.motivo === 'sem-avanco') o.sem_avanco++
    o.por_tipo[c.tipo] = r4((o.por_tipo[c.tipo] ?? 0) + c.custo)
    for (const [a, v] of Object.entries(c.por_agente ?? {})) {
      o.agentes[a] = r4((o.agentes[a] ?? 0) + v.custo)
      const g = agentes.get(a) ?? { agente: a, custo: 0, chamadas: 0 }
      g.custo += v.custo; g.chamadas += v.chamadas
      agentes.set(a, g)
    }
    obras.set(k, o)
    const t = tipos.get(c.tipo) ?? { tipo: c.tipo, custo: 0, rodadas: 0 }
    t.custo += c.custo; t.rodadas++
    tipos.set(c.tipo, t)
  }
  const lista = [...obras.values()].map((o) => {
    const base = o.entrada + o.cache_lido + o.cache_criado
    return { licenca_id: o.licenca_id, obra_id: o.obra_id, obra_nome: o.obra_nome, cliente: o.cliente, custo: r4(o.custo), rodadas: o.rodadas, sem_avanco: o.sem_avanco, passos_por_rodada: o.rodadas ? Math.round(o.passos / o.rodadas) : 0, cache_pct: base ? Math.round((o.cache_lido / base) * 100) : 0, por_tipo: o.por_tipo, agentes: Object.entries(o.agentes).map(([agente, custo]) => ({ agente, custo })).sort((a, b) => b.custo - a.custo).slice(0, 3) }
  }).sort((a, b) => b.custo - a.custo)
  const porAgente = [...agentes.values()].map((g) => ({ ...g, custo: r4(g.custo) })).sort((a, b) => b.custo - a.custo || a.agente.localeCompare(b.agente))
  return { obras: lista, por_agente: porAgente, por_tipo: [...tipos.values()].map((t) => ({ ...t, custo: r4(t.custo) })).sort((a, b) => b.custo - a.custo), total_7d: r4(lista.reduce((s, o) => s + o.custo, 0)) }
}
