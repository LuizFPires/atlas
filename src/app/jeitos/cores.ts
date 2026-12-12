// Cores dos jeitos pela regra 60 · 30 · 10 (Luiz, 12/12/2026): 60% fundo, 30% apoio, 10% destaque.
// O cliente aceita uma combinação pronta ou troca qualquer uma das três cores; o resto do tema (cartão, linhas, texto,
// tom suave, menu) é calculado aqui, por regra fixa, sem IA. Fonte: docs/prototipos/modelos-de-design (temaDe).

/** As três cores que o cliente escolhe. */
export interface Trio { a: string; b: string; c: string }

/** Tema de um jeito: é o que os moldes leem (variáveis --s-*). */
export interface Tema {
  bg: string; card: string; b: string
  pri: string; prit: string; prid: string
  soft: string; txt: string; mute: string
  menu: string; menut: string
  r: string; rb?: string; sh?: string
  f: string; ft: string
  mon?: string; mont?: string
  /** Apoio forte (30%) e o texto sobre ele. Sem troca de cor, vale o texto e o fundo do jeito. */
  sec?: string; sect?: string
  /** Tela de abertura: fundo (2 tons), texto, botão e texto do botão. */
  wl?: string; wl2?: string; wlt?: string; wlb?: string; wlbt?: string
}

const HEX = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i

/** Só cor em código (#abc ou #aabbcc): nada que venha do cliente entra no estilo sem passar por aqui. */
export const corValida = (c: unknown): c is string => typeof c === 'string' && HEX.test(c)

/** Sempre 6 dígitos, minúsculas. */
export const cor6 = (c: string): string => {
  const h = c.toLowerCase()
  return h.length === 4 ? `#${h[1]}${h[1]}${h[2]}${h[2]}${h[3]}${h[3]}` : h
}

const rgb = (c: string) => { const h = cor6(c); return [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) }

/** Anda de `a` até `b` (t de 0 a 1). */
export const misturar = (a: string, b: string, t: number): string => {
  const [x, y] = [rgb(a), rgb(b)]
  return `#${x.map((v, i) => Math.round(v * (1 - t) + y[i] * t).toString(16).padStart(2, '0')).join('')}`
}

/** Claridade de 0 (preto) a 1 (branco). */
export const claridade = (c: string): number => { const [r, g, b] = rgb(c); return (0.299 * r + 0.587 * g + 0.114 * b) / 255 }

/** Texto que se lê em cima da cor. */
export const sobre = (c: string): string => (claridade(c) > 0.6 ? '#17181b' : '#ffffff')

/** Combinações prontas (além das cores do próprio jeito). */
export const SUGESTOES: readonly (Trio & { nome: string })[] = Object.freeze([
  { nome: 'Ameixa e lima', a: '#f5f1e8', b: '#542c5f', c: '#c7e84b' },
  { nome: 'Azul fresco', a: '#fff4dc', b: '#a8d5ba', c: '#3155ff' },
  { nome: 'Terra e energia', a: '#fbf1d9', b: '#24211f', c: '#e85d3f' },
  { nome: 'Neutro', a: '#f7f7f5', b: '#a3a3a3', c: '#0f0f0f' },
])

/** O trio que o próprio jeito já usa, para mostrar no gráfico antes de qualquer troca. */
export function trioDoTema(t: Tema): Trio {
  const menuServe = Math.abs(claridade(t.menu) - claridade(t.bg)) > 0.12
  return { a: cor6(t.bg), b: menuServe ? cor6(t.menu) : misturar(t.soft, t.pri, 0.3), c: cor6(t.pri) }
}

/** O tema com as cores do cliente. Sem trio (ou com cor inválida), o tema do jeito fica como está. */
export function temaDoTrio(base: Tema, trio: Trio | null | undefined): Tema {
  if (!trio || !corValida(trio.a) || !corValida(trio.b) || !corValida(trio.c)) return base
  const a = cor6(trio.a), b = cor6(trio.b), c = cor6(trio.c)
  const escuro = claridade(a) < 0.4
  const txt = escuro ? '#f2f3f5' : '#17181b'
  const prit = claridade(c) > 0.6 ? '#111111' : '#ffffff'
  const menut = sobre(b)
  return {
    ...base,
    bg: a,
    card: escuro ? misturar(a, '#ffffff', 0.07) : misturar(a, '#ffffff', 0.7),
    b: misturar(a, txt, 0.13),
    txt,
    mute: misturar(txt, a, 0.42),
    pri: c,
    prit,
    // Destaque usado como texto precisa se ler em cima do fundo.
    prid: escuro ? (claridade(c) > 0.5 ? c : misturar(c, '#ffffff', 0.45)) : (claridade(c) < 0.45 ? c : misturar(c, '#000000', 0.5)),
    soft: misturar(b, a, 0.78),
    menu: b, menut,
    mon: c, mont: prit,
    sec: b, sect: menut,
    wl: b, wl2: escuro ? misturar(b, '#ffffff', 0.12) : misturar(b, '#000000', 0.28), wlt: menut, wlb: c, wlbt: prit,
  }
}

const MEDIDA = /^\d{1,3}px$/
const SOMBRA = /^(none|[\d\s.,pxrgba()#a-f-]{1,80})$/i
const FONTE = /^[\w\s,'"-]{1,120}$/
const cor = (c: string | undefined, reserva: string) => (corValida(c) ? cor6(c) : reserva)

/** As variáveis de estilo que os moldes leem. Só passa cor conferida, medida em px e nome de fonte simples. */
export function cssDoTema(t: Tema): string {
  const v: [string, string][] = [
    ['wl', cor(t.wl, cor(t.pri, '#111111'))], ['wl2', cor(t.wl2, cor(t.prid, '#111111'))], ['wl-t', cor(t.wlt, cor(t.prit, '#ffffff'))],
    ['wl-b', cor(t.wlb, cor(t.prit, '#ffffff'))], ['wl-bt', cor(t.wlbt, cor(t.prid, '#111111'))],
    ['sec', cor(t.sec, cor(t.txt, '#111111'))], ['sec-t', cor(t.sect, cor(t.bg, '#ffffff'))],
    ['bg', cor(t.bg, '#ffffff')], ['card', cor(t.card, '#ffffff')], ['b', cor(t.b, '#e5e5e5')],
    ['pri', cor(t.pri, '#111111')], ['pri-t', cor(t.prit, '#ffffff')], ['pri-d', cor(t.prid, '#111111')],
    ['soft', cor(t.soft, '#eeeeee')], ['txt', cor(t.txt, '#111111')], ['mute', cor(t.mute, '#777777')],
    ['menu', cor(t.menu, '#ffffff')], ['menu-t', cor(t.menut, '#111111')],
    ['r', MEDIDA.test(t.r) ? t.r : '14px'], ['rb', t.rb && MEDIDA.test(t.rb) ? t.rb : '999px'],
    ['sh', t.sh && SOMBRA.test(t.sh) ? t.sh : '0 1px 2px rgba(0,0,0,.04)'],
    ['f', FONTE.test(t.f) ? t.f : 'system-ui'], ['ft', FONTE.test(t.ft) ? t.ft : 'system-ui'],
    ['mon', cor(t.mon, cor(t.pri, '#111111'))], ['mon-t', cor(t.mont, cor(t.prit, '#ffffff'))],
  ]
  return v.map(([k, x]) => `--s-${k}:${x}`).join(';')
}
