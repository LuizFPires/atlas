// Funil de órbitas (Luiz, 13/12/2026, 15h40 — "F + C", leads acumulando no centro): cada nível é uma órbita em perspectiva;
// os leads descem pelo meio e se juntam num bloco de quadradinhos no centro de cada órbita, com a quantidade real. Quem
// se perde desliza para fora; quem fecha desce para o núcleo, que cresce e mostra quanto rende por mês.
// Toca uma vez e para no fim (o "Ver de novo" repete). Quem pediu menos movimento no aparelho vê direto o fim.
// O desenho é só enfeite para quem vê: os mesmos números estão em texto logo abaixo (para leitor de tela).
import { useEffect, useRef } from 'react'

export interface NivelDoFunil { nome: string; quantos: number }

const ease = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x))
const reais0 = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 })

interface Lead { para: number; i: number; v: number[]; lado: number; jit: number }

/** Os leads (ou grupos de leads, se forem muitos) e a vaga de cada um em cada nível. Sorteio fixo: o desenho não muda à toa. */
function montarLeads(N: number[]) {
  const K = N.length
  const ate: number[] = []
  N.forEach((n, k) => { const f = k < K - 1 ? n - N[k + 1] : n; for (let q = 0; q < f; q++) ate.push(k) })
  let sd = 11
  const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647
  for (let i = ate.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [ate[i], ate[j]] = [ate[j], ate[i]] }
  const vaga = N.map(() => 0)
  return ate.map((para, i): Lead => { const v: number[] = []; for (let k = 0; k <= para; k++) v.push(vaga[k]++); return { para, i, v, lado: rnd() < 0.5 ? -1 : 1, jit: rnd() } })
}

export function FunilOrbitas({ niveis, valorMes, versao = 0 }: { niveis: NivelDoFunil[]; valorMes: number; versao?: number }) {
  const caixa = useRef<HTMLDivElement>(null)
  const tela = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const cv = tela.current, box = caixa.current
    const g = cv?.getContext('2d')
    if (!cv || !box || !g) return
    const reais = niveis.map((n) => n.quantos)
    // Muitos leads: cada quadradinho vale um grupo, para o desenho caber (e a legenda avisa).
    const porQuadrado = Math.max(1, Math.ceil((reais[0] ?? 0) / 180))
    const N = reais.map((n) => Math.ceil(n / porQuadrado))
    const K = N.length
    const pts = montarLeads(N)
    const ENTRA = Math.min(0.09, 6 / Math.max(1, pts.length)), PASSO = 0.85
    const DUR = pts.length * ENTRA + K * PASSO + 3.2
    const cor = (nome: string, padrao: string) => getComputedStyle(box).getPropertyValue(nome).trim() || padrao
    let W = 0, H = 0
    const tam = () => { const S = Math.min(window.devicePixelRatio || 1, 2); W = box.clientWidth; H = box.clientHeight; cv.width = W * S; cv.height = H * S; g.setTransform(S, 0, 0, S, 0, 0) }
    tam()
    const movel = () => W < 640
    const cx = () => (movel() ? W / 2 : W * 0.6)
    const orb = (k: number) => {
      const R0 = movel() ? Math.min(W * 0.44, 180) : Math.min(W * 0.26, 320), passoY = movel() ? Math.min(54, (H * 0.62) / K) : Math.min(74, (H * 0.62) / K)
      return { R: R0 * (1 - k * 0.15), y: H * 0.12 + k * passoY }
    }
    const noNivel = (k: number, j: number): [number, number] => {
      const o = orb(k), maxCols = Math.max(4, Math.floor((o.R * 1.5) / 9)), linhas = Math.max(3, Math.ceil(N[k] / maxCols)), cols = Math.ceil(N[k] / linhas)
      const lin = j % linhas, col = Math.floor(j / linhas), span = (cols - 1) * 9
      return [cx() - span / 2 + col * 9, o.y + (lin - (linhas - 1) / 2) * 6.5]
    }
    const nucleo = (): [number, number] => [cx(), orb(K - 1).y + 70]
    type Pos = { x: number; y: number; nivel: number; a: number; fechou?: boolean; perdeu?: boolean }
    const posicao = (p: Lead, t: number): Pos | null => {
      const t0 = p.i * ENTRA
      if (t < t0) return null
      const s = (t - t0) / PASSO
      if (s < 1) { const b = noNivel(0, p.v[0]), de = [cx() + (p.jit - 0.5) * 30, b[1] - 120], u = ease(s); return { x: de[0] + (b[0] - de[0]) * u, y: de[1] + (b[1] - de[1]) * u, nivel: s > 0.98 ? 0 : -1, a: 1 } }
      const nv = Math.min(Math.floor(s) - 1, K - 1), u = s - Math.floor(s)
      if (nv >= p.para) {
        const a = noNivel(p.para, p.v[p.para]), w = s - 1 - p.para
        if (w < 1) return { x: a[0], y: a[1], nivel: p.para, a: 1 }
        const z = Math.min(1, (w - 1) / 1.1)
        if (p.para === K - 1) { const alvo = nucleo(); return { x: a[0] + (alvo[0] - a[0]) * ease(z), y: a[1] + (alvo[1] - a[1]) * ease(z), nivel: K - 1, a: 1, fechou: z >= 1 } }
        const dist = orb(p.para).R + 60
        return { x: a[0] + p.lado * dist * ease(z), y: a[1] - 0.15 * dist * ease(z), nivel: p.para, a: 1 - z * z, perdeu: true }
      }
      const a = noNivel(nv, p.v[nv]), b = noNivel(nv + 1, p.v[nv + 1])
      if (u < 0.45) return { x: a[0], y: a[1], nivel: nv, a: 1 }
      const e = ease((u - 0.45) / 0.55)
      return { x: a[0] + (b[0] - a[0]) * e, y: a[1] + (b[1] - a[1]) * e - Math.sin(e * Math.PI) * 18, nivel: (u - 0.45) / 0.55 > 0.97 ? nv + 1 : nv, a: 1 }
    }

    const desenha = (t: number) => {
      const TXT = cor('--text', '#EDEFEA'), MUTE = cor('--mute', '#8E968C'), LIME = cor('--lime', '#C6F135')
      g.clearRect(0, 0, W, H)
      const fim = t >= DUR
      const centro = nucleo()
      // brilho do núcleo, estrutura (órbitas, espinha e laterais)
      g.globalAlpha = 0.1; const rg = g.createRadialGradient(centro[0], centro[1], 4, centro[0], centro[1], 300); rg.addColorStop(0, LIME); rg.addColorStop(1, 'transparent'); g.fillStyle = rg; g.fillRect(0, 0, W, H)
      g.lineWidth = 1
      for (let k = 0; k < K; k++) { const o = orb(k); g.globalAlpha = k === K - 1 ? 0.45 : 0.12; g.strokeStyle = k === K - 1 ? LIME : TXT; g.beginPath(); g.ellipse(cx(), o.y, o.R, o.R * 0.3, 0, 0, 7); g.stroke() }
      g.strokeStyle = TXT; g.globalAlpha = 0.08; g.beginPath(); g.moveTo(cx(), orb(0).y - 50); g.lineTo(cx(), centro[1]); g.stroke()
      for (const lado of [-1, 1]) { g.beginPath(); for (let k = 0; k < K; k++) { const o = orb(k); if (k) g.lineTo(cx() + lado * o.R, o.y); else g.moveTo(cx() + lado * o.R, o.y) } g.stroke() }
      // quantos já chegaram em cada nível; as vagas acendem e ficam acesas
      const cont = N.map(() => 0); let fech = 0
      const vivos: Array<[Lead, Pos]> = [], aceso = N.map(() => new Set<number>())
      if (fim) { N.forEach((n, k) => { cont[k] = n; for (let j = 0; j < n; j++) aceso[k].add(j) }); fech = N[K - 1] ?? 0 }
      else for (const p of pts) { const q = posicao(p, t); if (!q) continue; vivos.push([p, q]); for (let k = 0; k <= Math.min(q.nivel, p.para); k++) { cont[k]++; aceso[k].add(p.v[k]) } if (q.fechou) fech++ }
      for (let k = 0; k < K; k++) for (let j = 0; j < N[k]; j++) {
        const s = noNivel(k, j), on = aceso[k].has(j), q = on ? 4 : 2.4
        g.fillStyle = on && k === K - 1 ? LIME : TXT; g.globalAlpha = on ? (k === K - 1 ? 0.95 : 0.62) : 0.1
        g.fillRect(s[0] - q / 2, s[1] - q / 2, q, q)
      }
      for (const [p, q] of vivos) {
        if (q.fechou) continue
        const fechou = p.para === K - 1 && q.nivel === K - 1
        g.fillStyle = q.perdeu ? MUTE : fechou ? LIME : TXT; g.globalAlpha = q.perdeu ? Math.max(0, q.a) * 0.8 : 0.9
        g.fillRect(q.x - 2.4, q.y - 2.4, 4.8, 4.8)
      }
      // núcleo e quanto rende
      const rr = 3 + Math.sqrt(fech) * 3
      g.globalAlpha = 0.5; const gl = g.createRadialGradient(centro[0], centro[1], 0, centro[0], centro[1], rr * 5); gl.addColorStop(0, LIME); gl.addColorStop(1, 'transparent'); g.fillStyle = gl; g.beginPath(); g.arc(centro[0], centro[1], rr * 5, 0, 7); g.fill()
      g.globalAlpha = 1; g.fillStyle = LIME; g.beginPath(); g.arc(centro[0], centro[1], rr, 0, 7); g.fill()
      g.textAlign = 'center'; g.textBaseline = 'middle'
      const vy = centro[1] + (movel() ? 48 : 58), totalFech = N[K - 1] || 1
      g.fillStyle = TXT; g.font = `200 ${movel() ? 30 : 40}px Geist, system-ui, sans-serif`; g.fillText(reais0(N[K - 1] ? (fech / totalFech) * valorMes : 0), cx(), vy)
      const fechReais = fim ? reais[K - 1] : Math.round((fech / totalFech) * (reais[K - 1] ?? 0))
      g.fillStyle = MUTE; g.font = '500 11px "Geist Mono", ui-monospace, monospace'; g.fillText(`POR MÊS · ${fechReais} ${fechReais === 1 ? 'CLIENTE FECHOU' : 'CLIENTES FECHARAM'}`, cx(), vy + 28)
      // nomes e números de cada nível à esquerda (no celular, os botões logo abaixo do desenho fazem esse papel)
      g.textAlign = 'left'
      if (!movel()) niveis.forEach((nv, k) => {
        const real = fim ? reais[k] : Math.min(reais[k], Math.round(cont[k] * porQuadrado))
        const x = movel() ? 16 + (k % 3) * ((W - 32) / 3) : 24, y = movel() ? H - 96 + Math.floor(k / 3) * 46 : orb(k).y
        if (!movel()) { const span = ((Math.ceil(N[k] / Math.max(3, Math.ceil(N[k] / Math.max(4, Math.floor((orb(k).R * 1.5) / 9))))) - 1) * 9) / 2; g.strokeStyle = TXT; g.globalAlpha = 0.07; g.beginPath(); g.moveTo(x + 210, y); g.lineTo(cx() - span - 18, y); g.stroke() }
        g.globalAlpha = 1
        g.fillStyle = k === K - 1 ? LIME : TXT; g.font = `300 ${movel() ? 20 : 30}px Geist, system-ui, sans-serif`; g.fillText(String(real), x, y)
        g.fillStyle = MUTE; g.font = `500 ${movel() ? 9 : 10.5}px "Geist Mono", ui-monospace, monospace`
        const ant = reais[k - 1] ?? 0
        const sub = k ? (ant ? `${Math.round((reais[k] / ant) * 100)}% · −${ant - reais[k]}` : '—') : 'entraram'
        if (movel()) g.fillText(`${nv.nome.split(' ')[0].toUpperCase()} ${sub}`, x, y + 18)
        else { g.fillText(nv.nome.toUpperCase(), x + 64, y - 8); g.fillText(sub, x + 64, y + 10) }
      })
      if (porQuadrado > 1) { g.textAlign = 'right'; g.fillStyle = MUTE; g.font = '400 12px Geist, system-ui, sans-serif'; g.fillText(`cada quadradinho = ${porQuadrado} leads`, W - 12, 14) }
      g.globalAlpha = 1
    }

    const calmo = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let t = calmo ? DUR : 0, quadro = 0, antes = performance.now()
    const loop = (agora: number) => {
      t += Math.min(0.05, (agora - antes) / 1000); antes = agora
      desenha(t)
      if (t < DUR) quadro = requestAnimationFrame(loop)
    }
    const obs = typeof ResizeObserver === 'function' ? new ResizeObserver(() => { tam(); if (t >= DUR) desenha(t) }) : null
    obs?.observe(box)
    if (t >= DUR) desenha(t); else quadro = requestAnimationFrame(loop)
    return () => { cancelAnimationFrame(quadro); obs?.disconnect() }
  }, [niveis, valorMes, versao])
  return <div ref={caixa} className="an-funil-tela" aria-hidden="true"><canvas ref={tela} /></div>
}
