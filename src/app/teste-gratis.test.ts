import { describe, expect, it } from 'vitest'
import type { ResumoLicenca } from './licenca-resumo'
import { ehTesteGratis } from './teste-gratis'

// Luiz, 19/12/2026: o teste grátis novo (o sistema funcionando no computador) vale SÓ para quem chegou pelo teste grátis do site.
const agora = '2026-12-19T20:00:00Z'
const r = (x: Partial<ResumoLicenca>): ResumoLicenca => ({ tipo: 'cortesia', origem: null, validade_em: '2026-12-24T20:00:00Z', vencida: false, agora, ...x })

describe('ehTesteGratis: quem recebe o teste grátis novo', () => {
  it('teste grátis pedido no site (cortesia com origem degustação): sim', () => {
    expect(ehTesteGratis(r({ origem: 'degustacao' }))).toBe(true)
  })
  it('cortesia liberada pelo Luiz no painel: nunca', () => {
    expect(ehTesteGratis(r({ origem: null }))).toBe(false)
  })
  it('compra (paga), em dia ou parada: nunca', () => {
    expect(ehTesteGratis({ tipo: 'paga', origem: null, validade_em: null, vencida: false, agora })).toBe(false)
    expect(ehTesteGratis({ tipo: 'paga', origem: null, validade_em: null, vencida: false, parada: true, agora })).toBe(false)
  })
  it('sem resposta do servidor: nunca (na dúvida, o Atlas inteiro)', () => {
    expect(ehTesteGratis(null)).toBe(false)
    expect(ehTesteGratis(undefined)).toBe(false)
  })
  it('resposta torta com origem degustação mas tipo paga: nunca', () => {
    expect(ehTesteGratis({ tipo: 'paga', origem: 'degustacao', validade_em: null, vencida: false, agora } as ResumoLicenca)).toBe(false)
  })
})
