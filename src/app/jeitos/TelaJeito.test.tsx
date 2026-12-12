import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { TelaJeito } from './TelaJeito'
import { FRASES } from './moldes'
import { JEITOS } from './jeitos'

describe('TelaJeito: a tela de verdade de um jeito, reduzida para caber', () => {
  it('mostra a tela do celular em tamanho de verdade (390 × 844) reduzida para a largura pedida', () => {
    render(<TelaJeito jeito={JEITOS[1]} tipo="celular" n={0} largura={195} />)
    const q = screen.getByRole('img', { name: 'Painel · Apresentar, no celular' })
    expect(q.style.width).toBe('195px')
    expect(q.style.height).toBe('422px')
    expect((q.firstElementChild as HTMLElement).style.transform).toBe('scale(0.5)')
    expect(q.textContent).toContain('Barbearia do Zé')
  })

  it('mostra a tela do computador (1280 × 800) com o nome nas palavras da ideia', () => {
    const minhas = FRASES.map((f) => (f === 'Clientes' ? 'Pacientes' : f))
    render(<TelaJeito jeito={JEITOS[0]} tipo="computador" n={1} largura={640} frases={minhas} />)
    const q = screen.getByRole('img', { name: 'Vitrine · Pacientes, no computador' })
    expect(q.style.width).toBe('640px')
    expect(q.style.height).toBe('400px')
  })

  it('as cores do cliente (60 · 30 · 10) entram como variáveis de estilo da tela', () => {
    render(<TelaJeito jeito={JEITOS[1]} tipo="celular" n={1} largura={200} trio={{ a: '#f5f1e8', b: '#542c5f', c: '#c7e84b' }} />)
    const q = screen.getByRole('img', { name: /Painel · Descobrir/ })
    expect(q.style.getPropertyValue('--s-bg')).toBe('#f5f1e8')
    expect(q.style.getPropertyValue('--s-pri')).toBe('#c7e84b')
  })

  it('sem troca de cor, vale o tema do próprio jeito', () => {
    render(<TelaJeito jeito={JEITOS[4]} tipo="celular" n={0} largura={200} />)
    expect(screen.getByRole('img', { name: /Um de cada vez/ }).style.getPropertyValue('--s-pri')).toBe('#ffd60a')
  })
})
