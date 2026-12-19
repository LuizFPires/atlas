import { describe, expect, it } from 'vitest'
import { corValida, cssDoTema, harmonias, matiz, misturar, temaDoTrio, trioDoTema, type Tema } from './cores'

const BASE: Tema = {
  bg: '#f3f2fd', card: '#ffffff', b: '#e6e3fb', pri: '#5b4bf0', prit: '#ffffff', prid: '#3f31c4', soft: '#e9e6ff',
  txt: '#15131f', mute: '#6f6c85', menu: '#ffffff', menut: '#15131f', r: '18px', f: 'Geist', ft: 'Geist',
}

describe('cores 60 · 30 · 10 dos jeitos', () => {
  it('sem troca de cor, o tema do jeito fica como o Atlas desenhou', () => {
    expect(temaDoTrio(BASE, null)).toEqual(BASE)
  })

  it('o trio de um jeito sai do próprio tema: fundo, apoio e destaque', () => {
    const t = trioDoTema({ ...BASE, menu: '#121118' })
    expect(t.a).toBe('#f3f2fd')
    expect(t.b).toBe('#121118')
    expect(t.c).toBe('#5b4bf0')
  })

  it('menu igual ao fundo não serve de apoio: o apoio sai do tom suave', () => {
    const t = trioDoTema(BASE)
    expect(t.b).not.toBe('#ffffff')
    expect(corValida(t.b)).toBe(true)
  })

  it('60% vira o fundo, 30% o apoio (menu e abertura) e 10% o destaque (botões)', () => {
    const t = temaDoTrio(BASE, { a: '#f5f1e8', b: '#542c5f', c: '#c7e84b' })
    expect(t.bg).toBe('#f5f1e8')
    expect(t.menu).toBe('#542c5f')
    expect(t.pri).toBe('#c7e84b')
    expect(t.wl).toBe('#542c5f')
    expect(t.wlb).toBe('#c7e84b')
  })

  it('o texto do botão é escuro em destaque claro e branco em destaque escuro', () => {
    expect(temaDoTrio(BASE, { a: '#ffffff', b: '#a3a3a3', c: '#c7e84b' }).prit).toBe('#111111')
    expect(temaDoTrio(BASE, { a: '#ffffff', b: '#a3a3a3', c: '#0f0f0f' }).prit).toBe('#ffffff')
  })

  it('fundo escuro ganha texto claro; fundo claro ganha texto escuro', () => {
    expect(temaDoTrio(BASE, { a: '#0d0d0d', b: '#333333', c: '#ffd60a' }).txt).toBe('#f2f3f5')
    expect(temaDoTrio(BASE, { a: '#fbf1d9', b: '#24211f', c: '#e85d3f' }).txt).toBe('#17181b')
  })

  it('o texto do menu acompanha o apoio (claro em apoio escuro)', () => {
    expect(temaDoTrio(BASE, { a: '#fbf1d9', b: '#24211f', c: '#e85d3f' }).menut).toBe('#ffffff')
    expect(temaDoTrio(BASE, { a: '#fff4dc', b: '#a8d5ba', c: '#3155ff' }).menut).toBe('#17181b')
  })

  it('aceita cor com 3 dígitos e sem diferença de maiúsculas', () => {
    expect(temaDoTrio(BASE, { a: '#FFF', b: '#AaA', c: '#111' }).bg).toBe('#ffffff')
  })

  it('cor que não é cor não entra: o tema fica como estava', () => {
    expect(temaDoTrio(BASE, { a: 'red;}body{display:none', b: '#aaaaaa', c: '#111111' })).toEqual(BASE)
    expect(corValida('#12345')).toBe(false)
    expect(corValida('url(x)')).toBe(false)
  })

  // Print "Color harmony" (Luiz, 12/12/2026, 07h37): as sugestões seguem as 5 harmonias da roda de cores.
  it('sugere 5 combinações pelas harmonias da roda de cores, a partir da cor de destaque', () => {
    const h = harmonias('#5b4bf0')
    expect(h.map((x) => x.nome)).toEqual(['Um tom só', 'Cores vizinhas', 'Cores opostas', 'Três cores', 'Opostas suaves'])
    for (const x of h) {
      for (const c of [x.a, x.b, x.c]) expect(corValida(c)).toBe(true)
      expect(x.c).toBe('#5b4bf0')
      expect(x.de.length).toBeGreaterThan(10)
    }
  })

  it('cada harmonia gira a cor de apoio o tanto certo na roda (0, 30, 180, 120 e 150 graus)', () => {
    const base = matiz('#5b4bf0')
    const giro = (c: string) => Math.round((((matiz(c) - base) % 360) + 360) % 360)
    const [mono, viz, opo, tri, sua] = harmonias('#5b4bf0')
    expect(Math.min(giro(mono.b), 360 - giro(mono.b))).toBeLessThanOrEqual(3)
    expect(Math.abs(giro(viz.b) - 30)).toBeLessThanOrEqual(3)
    expect(Math.abs(giro(opo.b) - 180)).toBeLessThanOrEqual(3)
    expect(Math.abs(giro(tri.b) - 120)).toBeLessThanOrEqual(3)
    expect(Math.abs(giro(sua.b) - 150)).toBeLessThanOrEqual(3)
  })

  it('cor que não é cor não gera sugestão', () => {
    expect(harmonias('azul')).toEqual([])
  })

  it('misturar anda de uma cor para a outra', () => {
    expect(misturar('#000000', '#ffffff', 0)).toBe('#000000')
    expect(misturar('#000000', '#ffffff', 1)).toBe('#ffffff')
    expect(misturar('#000000', '#ffffff', 0.5)).toBe('#808080')
  })

  it('o tema vira variáveis de estilo só com cores e medidas conferidas', () => {
    const css = cssDoTema(temaDoTrio(BASE, { a: '#f5f1e8', b: '#542c5f', c: '#c7e84b' }))
    expect(css).toContain('--s-bg:#f5f1e8')
    expect(css).toContain('--s-pri:#c7e84b')
    expect(css).toContain('--s-sec:#542c5f')
    expect(css).not.toMatch(/[<>{}]/)
  })
})

// M152 item 6: a temperatura da cor de destaque de cada jeito.
test('temperatura: amarelo, laranja e rosa são quentes; azul, verde e roxo, frias; preto e cinza, neutras', async () => {
  const { temperatura } = await import('./cores')
  expect(['#ffd60a', '#ff6b35', '#e0245e'].map(temperatura)).toEqual(['quentes', 'quentes', 'quentes'])
  expect(['#2563eb', '#3ddc97', '#6f5ce8'].map(temperatura)).toEqual(['frias', 'frias', 'frias'])
  expect(['#111111', '#1f1b17', 'nada'].map(temperatura)).toEqual(['neutra', 'neutra', 'neutra'])
})
