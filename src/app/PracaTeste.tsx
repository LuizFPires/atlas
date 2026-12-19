// A cena do "Testar a ideia", portada do protótipo aprovado (TI1TestarIdeia, Luiz em 28/11/2026). Duas vistas:
//  - Praça: a ideia no centro como sombra do prédio, com cometas; os agentes ao redor (azul usaria, vermelho não, cinza pensando),
//    raios até quem está olhando as telas, arcos de um agente para o outro na conversa e balões com o que disseram;
//  - Rede: grupos por perfil, ligações entre quem conversou, a mensagem andando; tocar num agente mostra quem é.
// Por cima: o andamento, os contadores da conversa, Praça/Rede, mapa de calor por grupo, Pausar e Ver de novo.
// Tudo vem dos dados de verdade (cena do motor), não de sorteio.
import { useEffect, useMemo, useRef, useState } from 'react'
import type { AgenteNaCena, EventoConversa, Opiniao } from './ponte-testar'
import { posicoes, type Pos } from './praca-posicoes'
import { localDaTela } from '../i18n/formato'

export type FasePraca = 'criando' | 'olhando' | 'conversa' | 'relatorio' | 'pronto'
interface Props {
  agentes: AgenteNaCena[]
  eventos: EventoConversa[]
  fase: FasePraca
  nome: string
  /** O que o HUD diz em cima ("CRIANDO AS PESSOAS"), o número grande e o total. */
  hud?: { rotulo: string; n: number; de: number }
  /** Agrupar (setores da Praça, grupos da Rede e mapa de calor) por este traço. Padrão: Profissão. */
  grupo?: string
  pausado?: boolean
  /** Sem a função, o botão Pausar não aparece (ex.: no celular). */
  onPausar?: () => void
  onContinuar?: () => void
}

const COR = { usaria: '#4C8DFF', nao: '#FF5A4E', pensando: '#7E857C' }
const corDe = (r: Opiniao | null) => (r === 'usaria' ? COR.usaria : r === 'nao' ? COR.nao : COR.pensando)
const rgb = (r: Opiniao | null) => (r === 'usaria' ? '76,141,255' : r === 'nao' ? '255,90,78' : '170,176,168')
const proj = (W: number, H: number, s: number, x: number, y: number, z: number): [number, number] => [W / 2 + (x - y) * 0.866 * s, H * 0.56 + (x + y) * 0.5 * s - z * s]
const mil = (n: number) => n.toLocaleString(localDaTela())

interface Arco { de: string; para: string; cor: string; t: number }
interface Balao { id: number; x: number; y: number; texto: string; cor: string; quem?: string; tipo: 'bal' | 'op' }
interface PosRede { nx: number; ny: number; lig: number; inf: boolean }

/** A Rede: cada grupo num lugar da tela; ligações entre quem conversou e com os vizinhos do grupo. */
function montarRede(agentes: AgenteNaCena[], eventos: EventoConversa[], pos: Map<string, Pos>, ngrupos: number) {
  const ng = Math.max(1, ngrupos)
  const centros = Array.from({ length: ng }, (_, i) => { const a = (i / ng) * Math.PI * 2 - 1.2; return ng === 1 ? [0, 0] : [Math.cos(a) * 0.27, Math.sin(a) * 0.25] })
  const rede = new Map<string, PosRede>()
  const noGrupo = new Map<number, number>()
  const tamGrupo = new Map<number, number>()
  for (const a of agentes) { const g = pos.get(a.id)?.grupo ?? 0; tamGrupo.set(g, (tamGrupo.get(g) ?? 0) + 1) }
  const ouro = Math.PI * (3 - Math.sqrt(5))
  agentes.forEach((a) => {
    const g = pos.get(a.id)?.grupo ?? 0
    const c = centros[g] ?? [0, 0]
    const j = noGrupo.get(g) ?? 0
    noGrupo.set(g, j + 1)
    // espiral dourada dentro do grupo: ninguém fica em cima de ninguém
    const ang = j * ouro + g, r = 0.025 + Math.sqrt((j + 0.5) / (tamGrupo.get(g) ?? 1)) * (ng === 1 ? 0.36 : 0.17)
    rede.set(a.id, { nx: 0.5 + c[0] + Math.cos(ang) * r, ny: 0.5 + c[1] + Math.sin(ang) * r * 0.9, lig: 0, inf: false })
  })
  const ligas: [string, string][] = []
  const vistos = new Set<string>()
  const ligar = (a: string, b: string) => { const k = a < b ? `${a}|${b}` : `${b}|${a}`; if (a === b || vistos.has(k) || !rede.has(a) || !rede.has(b)) return; vistos.add(k); ligas.push([a, b]) }
  for (const e of eventos) if (e.para) ligar(e.de, e.para)
  // vizinhos do mesmo grupo (no máximo 2 cada), para a rede não ficar solta
  const porGrupo = new Map<number, AgenteNaCena[]>()
  for (const a of agentes) { const g = pos.get(a.id)?.grupo ?? 0; porGrupo.set(g, [...(porGrupo.get(g) ?? []), a]) }
  for (const lista of porGrupo.values()) lista.forEach((a, i) => { if (lista[i + 1]) ligar(a.id, lista[i + 1].id); if (lista[i + 3]) ligar(a.id, lista[i + 3].id) })
  for (const [a, b] of ligas) { rede.get(a)!.lig++; rede.get(b)!.lig++ }
  const falaram = new Map<string, number>()
  for (const e of eventos) falaram.set(e.de, (falaram.get(e.de) ?? 0) + 1)
  ;[...falaram.entries()].sort((a, b) => b[1] - a[1]).slice(0, Math.max(1, Math.round(agentes.length * 0.03))).forEach(([id]) => { const p = rede.get(id); if (p) p.inf = true })
  return { rede, ligas }
}

export function PracaTeste({ agentes, eventos, fase, nome, hud, grupo = 'Profissão', pausado = false, onPausar, onContinuar }: Props) {
  const cv = useRef<HTMLCanvasElement>(null)
  const [vista, setVista] = useState<'praca' | 'rede'>('praca')
  const [calor, setCalor] = useState(false)
  const [baloes, setBaloes] = useState<Balao[]>([])
  const [sel, setSel] = useState<string | null>(null)
  const relogios = useRef(new Set<ReturnType<typeof setTimeout>>())
  const { pos, grupos } = useMemo(() => posicoes(agentes, grupo), [agentes.length, grupo]) // eslint-disable-line react-hooks/exhaustive-deps
  const { rede, ligas } = useMemo(() => montarRede(agentes, eventos, pos, grupos.length), [agentes.length, eventos.length, pos, grupos.length]) // eslint-disable-line react-hooks/exhaustive-deps
  const porId = useMemo(() => new Map(agentes.map((a) => [a.id, a])), [agentes])
  const estado = useRef({ agentes, fase, calor, vista, sel, rede, ligas, porId, arcos: [] as Arco[], vistos: 0, t0: 0, sementes: new Map<string, number>(), conversaEm: 0, cometas: Array.from({ length: 16 }, (_, i) => ({ r: 1.5 + ((i * 37) % 14) / 10, v: 0.6 + ((i * 53) % 9) / 10, f: i * 0.7, h: 0.4 + ((i * 29) % 24) / 10 })) })
  useEffect(() => { Object.assign(estado.current, { agentes, fase, calor, vista, sel, rede, ligas, porId }) }, [agentes, fase, calor, vista, sel, rede, ligas, porId])

  // contadores da conversa (iguais ao protótipo): quem posta, comenta, discute e muda de opinião
  const cont = useMemo(() => {
    const quem = (acao: EventoConversa['acao']) => new Set(eventos.filter((e) => e.acao === acao).map((e) => e.de)).size
    return { postam: quem('postar'), comentam: quem('comentar'), discutem: quem('discutir'), mudam: agentes.filter((a) => a.mudou).length }
  }, [eventos, agentes])

  const lancar = (novos: EventoConversa[]) => {
    const st = estado.current
    const c = cv.current
    const W = c?.width ?? 0, H = c?.height ?? 0, s = Math.min(W, H) / 24
    const bs: Balao[] = []
    novos.slice(-40).forEach((e, i) => {
      const de = pos.get(e.de), para = e.para ? pos.get(e.para) : null
      if (de && para) st.arcos.push({ de: e.de, para: e.para!, cor: `rgb(${rgb(e.r)})`, t: -i * 0.08 })
      if (!de || !W || st.calor || bs.length >= 3) return
      let x: number, y: number
      if (st.vista === 'rede') { const p = st.rede.get(e.de); if (!p || p.nx < 0.3 || p.nx > 0.82 || p.ny < 0.22 || p.ny > 0.85) return; x = p.nx * 100; y = p.ny * 100 }
      else { const q = proj(W, H, s, de.x, de.y, 0); x = (q[0] / W) * 100; y = ((q[1] - s * 0.22 * de.alt * 3.4) / H) * 100 }
      if (bs.some((b) => Math.abs(b.x - x) < 18 && Math.abs(b.y - y) < 7)) return
      const a = st.porId.get(e.de)
      const pal = e.texto.split(' ')
      bs.push({ id: Math.random(), x, y, cor: corDe(e.r), tipo: st.vista === 'rede' ? 'op' : 'bal', texto: st.vista === 'rede' ? e.texto : pal.slice(0, 5).join(' ') + (pal.length > 5 ? '…' : ''), quem: a ? `${Object.values(a.tracos)[0] ?? a.nome} · ${a.idade}`.toUpperCase() : undefined })
    })
    if (!bs.length) return
    const ids = new Set(bs.map((b) => b.id))
    const tm = relogios.current
    const t1 = setTimeout(() => { tm.delete(t1); setBaloes((b) => [...b.slice(-4), ...bs]) }, 0)
    const t2 = setTimeout(() => { tm.delete(t2); setBaloes((b) => b.filter((x) => !ids.has(x.id))) }, 3200)
    tm.add(t1); tm.add(t2)
  }
  // eventos novos viram arcos e balões
  useEffect(() => {
    const st = estado.current
    const novos = eventos.slice(Math.min(st.vistos, eventos.length))
    st.vistos = eventos.length
    lancar(novos)
  }, [eventos, pos]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const tm = relogios.current; return () => tm.forEach(clearTimeout) }, [])

  // desenho contínuo
  useEffect(() => {
    const c = cv.current
    if (!c) return
    const quieto = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let raf = 0
    const redim = () => { const r = c.getBoundingClientRect(); const d = Math.min(2, window.devicePixelRatio || 1); c.width = Math.round(r.width * d); c.height = Math.round(r.height * d) }
    redim()
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(redim) : null
    ro?.observe(c)
    estado.current.t0 = performance.now()
    const desenhar = (agoraMs: number) => {
      const ctx = c.getContext('2d')
      if (!ctx) return
      const st = estado.current
      const tempo = quieto ? 0 : (agoraMs - st.t0) / 1000
      const W = c.width, H = c.height, s = Math.min(W, H) / 24
      ctx.clearRect(0, 0, W, H)
      const vis = quieto ? 1 : Math.min(1, tempo / 4)
      const statsGrupo = (gi: number) => { const d = st.agentes.filter((a) => pos.get(a.id)?.grupo === gi && a.r); return { tot: d.length, a: d.filter((a) => a.r === 'usaria').length, c: d.filter((a) => a.r === 'nao').length } }
      const rotulo = (x: number, y: number, nomeG: string, k: { tot: number; a: number; c: number }) => {
        if (!k.tot) return
        const f = Math.round((k.a / k.tot) * 100), con = Math.round((k.c / k.tot) * 100), fav = f >= con
        const fs = Math.max(11, s * 0.5)
        ctx.font = `600 ${fs}px "Geist Variable", Geist, sans-serif`
        const t2 = `${f}% a favor · ${con}% contra`
        const w = Math.max(ctx.measureText(nomeG).width, ctx.measureText(t2).width) + fs * 1.4
        ctx.fillStyle = 'rgba(14,16,18,.92)'; ctx.strokeStyle = fav ? '#4C8DFF' : '#FF5A4E'; ctx.lineWidth = 1.5
        ctx.beginPath(); ctx.roundRect(x - w / 2, y - fs * 1.6, w, fs * 3.2, fs * 0.6); ctx.fill(); ctx.stroke()
        ctx.textAlign = 'center'; ctx.fillStyle = '#EDEFEA'; ctx.fillText(nomeG, x, y - fs * 0.2)
        ctx.fillStyle = fav ? '#8DB5FF' : '#FF8D85'; ctx.font = `500 ${fs * 0.88}px "Geist Variable", Geist, sans-serif`; ctx.fillText(t2, x, y + fs * 1.05); ctx.textAlign = 'start'
      }

      if (st.vista === 'rede') {
        const P = (id: string): [number, number] | null => { const p = st.rede.get(id); return p ? [p.nx * W, p.ny * H] : null }
        const cx = W / 2, cy = H / 2
        const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, W * 0.09); g.addColorStop(0, 'rgba(198,241,53,.35)'); g.addColorStop(1, 'rgba(198,241,53,0)')
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, W * 0.09, 0, 6.29); ctx.fill()
        ctx.strokeStyle = 'rgba(198,241,53,.6)'; ctx.setLineDash([4, 5]); ctx.strokeRect(cx - 14, cy - 14, 28, 28); ctx.setLineDash([])
        for (const k of st.cometas) { const a = k.f + tempo * k.v * 1.4; ctx.fillStyle = '#F4FFD6'; ctx.shadowColor = '#C6F135'; ctx.shadowBlur = 8; ctx.beginPath(); ctx.arc(cx + Math.cos(a) * k.r * W * 0.022, cy + Math.sin(a) * k.r * W * 0.014, 1.8, 0, 6.29); ctx.fill(); ctx.shadowBlur = 0 }
        if (st.calor) grupos.forEach((nomeG, gi) => {
          const ps = st.agentes.filter((a) => pos.get(a.id)?.grupo === gi).map((a) => st.rede.get(a.id)).filter((p): p is PosRede => !!p)
          if (!ps.length) return
          const mx = (ps.reduce((t, p) => t + p.nx, 0) / ps.length) * W, my = (ps.reduce((t, p) => t + p.ny, 0) / ps.length) * H
          const k = statsGrupo(gi); if (!k.tot) return
          const f = k.a / k.tot, con = k.c / k.tot, cor = f >= con ? '76,141,255' : '255,90,78'
          const gg = ctx.createRadialGradient(mx, my, 0, mx, my, W * 0.17); gg.addColorStop(0, `rgba(${cor},${Math.min(1, Math.abs(f - con) * 1.1) * 0.45 + 0.12})`); gg.addColorStop(1, `rgba(${cor},0)`)
          ctx.fillStyle = gg; ctx.beginPath(); ctx.arc(mx, my, W * 0.17, 0, 6.29); ctx.fill()
          rotulo(mx, my, nomeG, k)
        })
        ctx.lineWidth = 0.6
        for (const [a, b] of st.ligas) {
          const pa = P(a), pb = P(b); if (!pa || !pb) continue
          const ra = st.porId.get(a)?.r, rb = st.porId.get(b)?.r
          ctx.strokeStyle = ra && ra === rb && ra !== 'duvida' ? (ra === 'usaria' ? 'rgba(76,141,255,.16)' : 'rgba(255,90,78,.16)') : 'rgba(180,187,178,.07)'
          ctx.beginPath(); ctx.moveTo(pa[0], pa[1]); ctx.lineTo(pb[0], pb[1]); ctx.stroke()
        }
        for (const u of st.arcos) {
          u.t += quieto ? 1 : 0.012
          if (u.t < 0 || u.t > 1) continue
          const pa = P(u.de), pb = P(u.para); if (!pa || !pb) continue
          ctx.fillStyle = u.cor; ctx.shadowColor = u.cor; ctx.shadowBlur = 8; ctx.beginPath(); ctx.arc(pa[0] + (pb[0] - pa[0]) * u.t, pa[1] + (pb[1] - pa[1]) * u.t, 2, 0, 6.29); ctx.fill(); ctx.shadowBlur = 0
        }
        st.arcos = st.arcos.filter((u) => u.t <= 1)
        st.agentes.forEach((a, i) => {
          if (i / st.agentes.length > vis) return
          const p = st.rede.get(a.id); if (!p) return
          const x = p.nx * W, y = p.ny * H, cor = rgb(a.r), r = (p.inf ? 3.4 : 1.7) * Math.min(2, W / 900 + 0.6)
          if (a.r || p.inf) { const gg = ctx.createRadialGradient(x, y, 0, x, y, r * 4); gg.addColorStop(0, `rgba(${cor},.45)`); gg.addColorStop(1, `rgba(${cor},0)`); ctx.fillStyle = gg; ctx.beginPath(); ctx.arc(x, y, r * 4, 0, 6.29); ctx.fill() }
          ctx.globalAlpha = st.calor ? 0.35 : 1
          ctx.fillStyle = `rgb(${cor})`; ctx.beginPath(); ctx.arc(x, y, r, 0, 6.29); ctx.fill()
          if (a.id === st.sel) { ctx.strokeStyle = '#C6F135'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(x, y, r + 5, 0, 6.29); ctx.stroke() }
          ctx.globalAlpha = 1
        })
        if (!quieto) raf = requestAnimationFrame(desenhar)
        return
      }

      // Praça
      const c0 = proj(W, H, s, 0, 0, 0)
      ctx.save(); ctx.translate(c0[0], c0[1]); ctx.scale(1, 0.577)
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, s * 3); g.addColorStop(0, 'rgba(198,241,53,.28)'); g.addColorStop(1, 'rgba(198,241,53,0)')
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, s * 3.2, 0, 6.29); ctx.fill()
      ctx.strokeStyle = 'rgba(198,241,53,.55)'; ctx.setLineDash([4, 6]); ctx.beginPath(); ctx.arc(0, 0, s * 2.3, 0, 6.29); ctx.stroke(); ctx.setLineDash([]); ctx.restore()
      if (st.calor) grupos.forEach((_, gi) => {
        const k = statsGrupo(gi); if (!k.tot) return
        const f = k.a / k.tot, con = k.c / k.tot
        const a0 = (gi / grupos.length) * Math.PI * 2 - Math.PI, a1 = ((gi + 1) / grupos.length) * Math.PI * 2 - Math.PI
        ctx.beginPath()
        for (let t = 0; t <= 24; t++) { const a = a0 + ((a1 - a0) * t) / 24; const q = proj(W, H, s, Math.cos(a) * 12.2, Math.sin(a) * 12.2, 0); if (t) ctx.lineTo(q[0], q[1]); else ctx.moveTo(q[0], q[1]) }
        for (let t = 24; t >= 0; t--) { const a = a0 + ((a1 - a0) * t) / 24; const q = proj(W, H, s, Math.cos(a) * 2.9, Math.sin(a) * 2.9, 0); ctx.lineTo(q[0], q[1]) }
        ctx.closePath(); ctx.fillStyle = `rgba(${f >= con ? '76,141,255' : '255,90,78'},${Math.min(1, Math.abs(f - con) * 1.1) * 0.5 + 0.12})`; ctx.fill()
        ctx.strokeStyle = 'rgba(20,22,25,.9)'; ctx.lineWidth = 3; ctx.stroke()
      })
      const rastros: [number, number, boolean][] = st.cometas.map((k) => { const a = k.f + tempo * k.v; const x = Math.cos(a) * k.r, y = Math.sin(a) * k.r; const q = proj(W, H, s, x, y, k.h + Math.sin(a) * 0.4); return [q[0], q[1], x + y > 0] })
      const cometa = ([x, y]: [number, number, boolean]) => { ctx.fillStyle = '#F4FFD6'; ctx.shadowColor = '#C6F135'; ctx.shadowBlur = 10; ctx.beginPath(); ctx.arc(x, y, 2.3, 0, 6.29); ctx.fill(); ctx.shadowBlur = 0 }
      rastros.filter((r) => !r[2]).forEach(cometa)
      const pul = 0.5 + 0.5 * Math.sin(tempo * 2)
      // Luiz, 18/12/2026 19h36 ("mais dinamismo, como uma história"): cada pessoa anda devagar pela praça (mais na conversa),
      // a ideia manda raios com um ponto andando até quem está olhando, e na conversa sempre há alguém falando com alguém.
      const andar = (id: string, p: { x: number; y: number }) => {
        let f = st.sementes.get(id)
        if (f === undefined) { let h = 0; for (let k = 0; k < id.length; k++) h = (h * 31 + id.charCodeAt(k)) | 0; f = ((h >>> 0) % 1000) / 1000 * 6.28; st.sementes.set(id, f) }
        const amp = st.fase === 'conversa' ? 0.55 : 0.3
        return { x: p.x + Math.sin(tempo * 0.45 + f) * amp, y: p.y + Math.cos(tempo * 0.38 + f * 1.7) * amp }
      }
      if (!quieto && st.fase === 'conversa' && st.ligas.length && st.arcos.length < 8 && agoraMs - st.conversaEm > 350) {
        st.conversaEm = agoraMs
        const [a, b] = st.ligas[Math.floor(Math.random() * st.ligas.length)]
        st.arcos.push({ de: a, para: b, cor: `rgb(${rgb(st.porId.get(a)?.r ?? null)})`, t: 0 })
      }
      const cubo = (cx: number, cy: number, w: number, d: number, h: number, alfa: number) => {
        const p = (x: number, y: number, z: number) => proj(W, H, s, x, y, z)
        const b = [p(cx - w, cy - d, 0), p(cx + w, cy - d, 0), p(cx + w, cy + d, 0), p(cx - w, cy + d, 0)], tp = [p(cx - w, cy - d, h), p(cx + w, cy - d, h), p(cx + w, cy + d, h), p(cx - w, cy + d, h)]
        const face = (pts: [number, number][], f: string) => { ctx.beginPath(); pts.forEach((q, i) => (i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]))); ctx.closePath(); ctx.fillStyle = f; ctx.fill(); ctx.setLineDash([5, 5]); ctx.strokeStyle = `rgba(198,241,53,${alfa})`; ctx.lineWidth = 1.2; ctx.stroke() }
        face([b[1], b[2], tp[2], tp[1]], 'rgba(198,241,53,.07)'); face([b[2], b[3], tp[3], tp[2]], 'rgba(198,241,53,.04)'); face(tp, `rgba(198,241,53,${0.09 + pul * 0.05})`); ctx.setLineDash([])
      }
      cubo(0, 0, 1.15, 1.15, 2.6, 0.45 + pul * 0.25)
      // Luiz, 18/12/2026 19h34: só o cubo (a torre de dentro parecia outra coisa).
      const lista = st.agentes.map((a) => [a, pos.get(a.id)] as const).filter(([, p]) => p).sort((x, y) => (x[1]!.x + x[1]!.y) - (y[1]!.x + y[1]!.y))
      lista.forEach(([a, p], i) => {
        if (i / lista.length > vis) return
        const w = andar(a.id, p!)
        const q = proj(W, H, s, w.x, w.y, 0)
        const k = s * 0.22 * p!.alt
        ctx.globalAlpha = st.calor ? 0.3 : 1
        ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.beginPath(); ctx.ellipse(q[0], q[1], k * 0.9, k * 0.4, 0, 0, 6.29); ctx.fill()
        ctx.fillStyle = corDe(st.fase === 'criando' ? null : a.r)
        ctx.beginPath(); ctx.roundRect(q[0] - k * 0.55, q[1] - k * 2.1, k * 1.1, k * 2, k * 0.5); ctx.fill()
        ctx.beginPath(); ctx.arc(q[0], q[1] - k * 2.55, k * 0.5, 0, 6.29); ctx.fill()
        ctx.globalAlpha = 1
      })
      if (st.fase === 'olhando' && !st.calor) {
        const topo = proj(W, H, s, 0, 0, 2.6)
        ctx.lineWidth = 1
        lista.forEach(([a, p], i) => {
          if ((i + Math.floor(tempo * 2)) % (a.r ? 11 : 5)) return
          const w = andar(a.id, p!)
          const q = proj(W, H, s, w.x, w.y, 0.4)
          ctx.strokeStyle = a.r ? `rgba(${rgb(a.r)},.35)` : 'rgba(198,241,53,.32)'; ctx.beginPath(); ctx.moveTo(topo[0], topo[1]); ctx.lineTo(q[0], q[1]); ctx.stroke()
          const fr = (tempo * 1.3 + i * 0.17) % 1
          ctx.fillStyle = '#F4FFD6'; ctx.shadowColor = '#C6F135'; ctx.shadowBlur = 8; ctx.beginPath(); ctx.arc(topo[0] + (q[0] - topo[0]) * fr, topo[1] + (q[1] - topo[1]) * fr, 2.2, 0, 6.29); ctx.fill(); ctx.shadowBlur = 0
        })
      }
      if (st.calor) grupos.forEach((nomeG, gi) => { const a = ((gi + 0.5) / grupos.length) * Math.PI * 2 - Math.PI; const q = proj(W, H, s, Math.cos(a) * 7.6, Math.sin(a) * 7.6, 0); rotulo(q[0], q[1], nomeG, statsGrupo(gi)) })
      if (!st.calor) {
        for (const u of st.arcos) {
          u.t += quieto ? 1 : 0.012
          if (u.t < 0 || u.t > 1) continue
          const de0 = pos.get(u.de), para0 = pos.get(u.para); if (!de0 || !para0) continue
          const de = andar(u.de, de0), para = andar(u.para, para0)
          const pa = proj(W, H, s, de.x, de.y, 0.7), pb = proj(W, H, s, para.x, para.y, 0.7)
          const d = Math.hypot(pb[0] - pa[0], pb[1] - pa[1]); const mx = (pa[0] + pb[0]) / 2, my = (pa[1] + pb[1]) / 2 - d * 0.35
          const al = Math.sin(u.t * Math.PI)
          ctx.strokeStyle = u.cor.replace('rgb', 'rgba').replace(')', `,${0.55 * al})`); ctx.lineWidth = 1.4
          ctx.beginPath(); ctx.moveTo(pa[0], pa[1]); ctx.quadraticCurveTo(mx, my, pb[0], pb[1]); ctx.stroke()
          const t = u.t, x = (1 - t) * (1 - t) * pa[0] + 2 * (1 - t) * t * mx + t * t * pb[0], y = (1 - t) * (1 - t) * pa[1] + 2 * (1 - t) * t * my + t * t * pb[1]
          ctx.fillStyle = '#fff'; ctx.shadowColor = u.cor; ctx.shadowBlur = 12; ctx.beginPath(); ctx.arc(x, y, 2.6, 0, 6.29); ctx.fill(); ctx.shadowBlur = 0
        }
        st.arcos = st.arcos.filter((u) => u.t <= 1)
      }
      rastros.filter((r) => r[2]).forEach(cometa)
      // O nome fica embaixo do cubo, sem cruzar o desenho (19h34).
      const pb0 = proj(W, H, s, 1.15, 1.15, 0)
      const pl: [number, number] = [pb0[0], pb0[1] + Math.max(14, s * 0.95)]
      ctx.font = `600 ${Math.max(10, s * 0.42)}px "Geist Mono Variable", "Geist Mono", monospace`; ctx.fillStyle = 'rgba(198,241,53,.9)'; ctx.textAlign = 'center'
      ctx.fillText(`${nome.toUpperCase()} · IDEIA`, pl[0], pl[1]); ctx.textAlign = 'start'
      if (!quieto) raf = requestAnimationFrame(desenhar)
    }
    raf = requestAnimationFrame(desenhar)
    return () => { cancelAnimationFrame(raf); ro?.disconnect() }
  }, [pos, grupos, nome])

  const escolher = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (vista !== 'rede') return
    const r = e.currentTarget.getBoundingClientRect()
    if (!r.width || !r.height) return
    const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height
    let m: string | null = null, d = 1e9
    for (const [id, p] of rede) { const dd = (p.nx - x) ** 2 + (p.ny - y) ** 2; if (dd < d) { d = dd; m = id } }
    setSel(m && d <= 0.0015 ? m : null)
  }
  const trocarVista = (v: 'praca' | 'rede') => { setVista(v); setSel(null); setBaloes([]) }
  const escolhido = sel ? porId.get(sel) : null
  const total = agentes.length || 1
  const usaria = agentes.filter((a) => a.r === 'usaria').length
  const nao = agentes.filter((a) => a.r === 'nao').length
  return (
    <div className={`ti-cena${vista === 'rede' ? ' rede' : ''}`}>
      <canvas ref={cv} role="img" onClick={escolher} aria-label={`${vista === 'rede' ? 'Rede' : 'Praça'}: ${agentes.length} agentes de IA olhando ${nome}. ${usaria} usariam, ${nao} não usariam.`} />
      {!calor && baloes.map((b) => b.tipo === 'bal'
        ? <span key={b.id} className="ti-bal" style={{ left: `${b.x}%`, top: `${b.y}%`, ['--c' as string]: b.cor }}>{b.texto}</span>
        : <span key={b.id} className="ti-card-op" style={{ left: `${b.x}%`, top: `${b.y}%`, ['--c' as string]: b.cor }}>{b.quem && <small>{b.quem}</small>}“{b.texto}”</span>)}
      {hud && <div className="ti-hud"><span>{hud.rotulo}</span><b>{mil(hud.n)}</b><span>DE {mil(hud.de)} PESSOAS</span></div>}
      <div className="ti-ctl">
        <button type="button" aria-pressed={vista === 'praca'} onClick={() => trocarVista('praca')}>Praça</button>
        <button type="button" aria-pressed={vista === 'rede'} onClick={() => trocarVista('rede')}>Rede</button>
        <button type="button" aria-pressed={calor} title="Mostra quais grupos de perfil gostaram e quais não" onClick={() => { setCalor((x) => !x); setBaloes([]) }}>Mapa de calor por grupo</button>
        {onPausar && fase !== 'pronto' && <button type="button" onClick={pausado ? onContinuar : onPausar}>{pausado ? 'Continuar' : 'Pausar'}</button>}
        <button type="button" onClick={() => { estado.current.t0 = performance.now(); lancar(eventos.slice(-24)) }}>Ver de novo</button>
      </div>
      <div className="ti-contadores" aria-label="A conversa entre os agentes">
        <span>postam <b>{mil(cont.postam)}</b></span><span>comentam <b>{mil(cont.comentam)}</b></span><span>discutem <b>{mil(cont.discutem)}</b></span><span className="mud">mudam de opinião <b>{mil(cont.mudam)}</b></span>
      </div>
      {escolhido && (
        <div className="ti-no" role="status">
          <span className="ti-r ti-rl">QUEM É</span>
          <b>{escolhido.nome}, {escolhido.idade}</b>
          <span>{Object.values(escolhido.tracos).slice(0, 3).join(' · ')}</span>
          <q>{escolhido.fala ? `“${escolhido.fala}”` : 'Ainda pensando…'}</q>
          <span className="ti-nota">{rede.get(escolhido.id)?.lig ?? 0} ligações{rede.get(escolhido.id)?.inf ? ' · influente' : ''}</span>
          <button type="button" onClick={() => setSel(null)}>Fechar ✕</button>
        </div>
      )}
      <div className="ti-fas" aria-label="Fãs e contra"><span className="ti-r">FÃS</span><div className="ti-fbar"><i style={{ width: `${(usaria / total) * 100}%`, background: '#4C8DFF' }} /><i style={{ width: `${(nao / total) * 100}%`, background: '#FF5A4E', marginLeft: 'auto' }} /></div><span className="ti-r">CONTRA</span></div>
      <div className="ti-legenda"><span><i style={{ background: COR.usaria }} />usaria</span><span><i style={{ background: COR.nao }} />não usaria</span><span><i style={{ background: '#8E968C' }} />pensando</span><span><i style={{ background: '#C6F135' }} />ideia · ainda não construída</span></div>
    </div>
  )
}
