// M89: o cliente chega pelo link do representante (/r/<código>). O código fica lembrado neste aparelho, sem prazo,
// e vale o último link aberto. É ele que segue junto com a compra.
import { beforeEach, describe, expect, it } from 'vitest'
import { codigoDoRepresentante, esquecerRepresentante, guardarCodigoDaBusca, guardarLinkDoRepresentante } from './representante-link'
import { iniciarCompra } from './compra'

beforeEach(() => localStorage.clear())

describe('link do representante', () => {
  it('/r/MARINA guarda "marina" e avisa que era um link de representante', () => {
    expect(guardarLinkDoRepresentante('/r/MARINA')).toBe(true)
    expect(codigoDoRepresentante()).toBe('marina')
  })
  it('vale o último link aberto', () => {
    guardarLinkDoRepresentante('/r/marina')
    guardarLinkDoRepresentante('/r/caio/')
    expect(codigoDoRepresentante()).toBe('caio')
  })
  it('caminho que não é link de representante não guarda nada nem apaga o que já estava', () => {
    guardarLinkDoRepresentante('/r/marina')
    for (const c of ['/', '/conta', '/r', '/r/', '/r/a b', '/r/marina/outra', '/r/ab']) expect(guardarLinkDoRepresentante(c)).toBe(false)
    expect(codigoDoRepresentante()).toBe('marina')
  })
  it('valor estragado no aparelho é ignorado', () => {
    localStorage.setItem('atlas.representante', '<script>')
    expect(codigoDoRepresentante()).toBeNull()
  })
})

// Luiz (12/12/2026, 21h50): o código vai junto no endereço (?r=), para "Abrir no Safari" e o link repassado não perderem a venda.
describe('código no endereço (?r=)', () => {
  it('?r=LUIZ10 guarda "luiz10"; endereço sem ?r= ou com código estragado não mexe no que já estava', () => {
    expect(guardarCodigoDaBusca('?r=LUIZ10')).toBe('luiz10')
    expect(codigoDoRepresentante()).toBe('luiz10')
    for (const b of ['', '?x=1', '?r=', '?r=a%20b', '?r=<b>']) expect(guardarCodigoDaBusca(b)).toBeNull()
    expect(codigoDoRepresentante()).toBe('luiz10')
  })
  it('"Não foi ele": esquecer apaga o código deste aparelho', () => {
    guardarCodigoDaBusca('?r=luiz10')
    esquecerRepresentante()
    expect(codigoDoRepresentante()).toBeNull()
  })
})

describe('a compra leva o código', () => {
  const cfg = { api: 'https://api.test', contaId: 'conta-1' }
  const servidor = () => {
    const corpos: Array<Record<string, unknown>> = []
    const f = (async (_u: string, init: RequestInit) => { corpos.push(JSON.parse(String(init.body))); return new Response(JSON.stringify({ url: 'https://checkout.stripe.com/x' }), { status: 200 }) }) as unknown as typeof fetch
    return { corpos, f }
  }
  it('com link aberto antes, o pedido vai com representante', async () => {
    guardarLinkDoRepresentante('/r/marina')
    const s = servidor()
    await iniciarCompra('ju@loja.com', cfg, s.f, '1.5', 1, undefined, undefined, undefined, '529.982.247-25', { plano: 'team', ciclo: 'mensal' })
    expect(s.corpos[0].representante).toBe('marina')
  })
  it('sem link, o pedido não leva o campo', async () => {
    const s = servidor()
    await iniciarCompra('ju@loja.com', cfg, s.f, '1.5', 1, undefined, undefined, undefined, '529.982.247-25', { plano: 'team', ciclo: 'mensal' })
    expect('representante' in s.corpos[0]).toBe(false)
  })
})
