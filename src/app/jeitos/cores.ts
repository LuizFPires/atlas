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

/** Luminância relativa (a medida usada para contraste de leitura). */
const luminancia = (c: string): number => {
  const [r, g, b] = rgb(c).map((v) => { const x = v / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4 })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** Contraste entre duas cores: 1 (iguais) a 21 (preto no branco). Texto comum pede 4,5 ou mais. */
export const contraste = (a: string, b: string): number => {
  const [x, y] = [luminancia(a), luminancia(b)]
  return Math.round(((Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)) * 100) / 100
}

/** Contraste mínimo de qualquer texto das telas. */
export const CONTRASTE_MINIMO = 4.5

/** O texto (claro ou escuro) que melhor se lê em cima da cor; se nenhum dos dois bastar, branco ou preto puros. */
export function melhorTexto(fundo: string, claro = '#ffffff', escuro = '#17181b'): string {
  const m = contraste(claro, fundo) >= contraste(escuro, fundo) ? claro : escuro
  if (contraste(m, fundo) >= CONTRASTE_MINIMO) return m
  return contraste('#ffffff', fundo) >= contraste('#000000', fundo) ? '#ffffff' : '#000000'
}

/** Leva a cor em direção ao preto (fundo claro) ou ao branco (fundo escuro) até ela se ler em cima do fundo. */
export function legivel(cor: string, fundo: string): string {
  const alvo = contraste('#000000', fundo) >= contraste('#ffffff', fundo) ? '#000000' : '#ffffff'
  for (let t = 0; t <= 1.0001; t += 0.05) {
    const c = misturar(cor, alvo, Math.min(1, t))
    if (contraste(c, fundo) >= CONTRASTE_MINIMO) return c
  }
  return alvo
}

/** Texto que se lê em cima da cor. */
export const sobre = (c: string): string => melhorTexto(c)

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
  const txt = melhorTexto(a, '#f2f3f5', '#17181b')
  const escuro = claridade(txt) > 0.5
  const prit = melhorTexto(c, '#ffffff', '#111111')
  const menut = melhorTexto(b)
  const cartao = escuro ? misturar(a, '#ffffff', 0.07) : misturar(a, '#ffffff', 0.7)
  return {
    ...base,
    bg: a,
    // O cartão nunca pode atrapalhar a leitura do texto.
    card: contraste(txt, cartao) >= CONTRASTE_MINIMO ? cartao : a,
    b: misturar(a, txt, 0.13),
    txt,
    mute: legivel(misturar(txt, a, 0.42), a),
    pri: c,
    prit,
    // Destaque usado como texto precisa se ler em cima do fundo.
    prid: legivel(c, a),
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
