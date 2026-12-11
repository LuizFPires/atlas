// Luiz, 11/12/2026 15h40: "Vamos sempre deixar no topo, por ordem das últimas interações do usuário com o Atlas".
import { describe, expect, it } from 'vitest'
import { lerToques, ordenarPorToque, tocar } from './ordem-obras'

const memoria = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v) } } }

describe('ordem das obras no celular', () => {
  it('a obra que a pessoa abriu por último vai para o topo; as nunca abertas seguem pela atualização mais nova', () => {
    const itens = [
      { id: 'carta', em: '2026-12-11T18:32:00Z' },
      { id: 'prateleira', em: '2026-12-11T18:31:00Z' },
      { id: 'talkin', em: '2026-12-11T14:35:00Z' },
      { id: 'barbearia', em: '2026-12-11T15:48:00Z' },
    ]
    const toques = { talkin: Date.parse('2026-12-11T18:02:00Z'), barbearia: Date.parse('2026-12-10T10:00:00Z') }
    expect(ordenarPorToque(itens, toques).map((x) => x.id)).toEqual(['talkin', 'barbearia', 'carta', 'prateleira'])
  })

  it('tocar guarda a hora e sobrevive a dado estragado', () => {
    const s = memoria()
    s.setItem('atlas:celular:toques', '{quebrado')
    expect(lerToques(s)).toEqual({})
    tocar('talkin', s, () => 1000)
    expect(lerToques(s)).toEqual({ talkin: 1000 })
    tocar('talkin', null, () => 2000) // sem armazenamento: não quebra
  })
})
