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

// Luiz, 19/12/2026 04h25: o jeito novo é desenhado do zero pelo Claude. As telas dele aparecem num quadro fechado (sem script,
// nada de fora), com as cores do cliente como variáveis.
describe('TelaJeito: jeito desenhado do zero', () => {
  const desenho = { css: '.x{color:var(--s-pri)}', celular: ['<div class="x">Ordem 1</div>', '<p>2</p>', '<p>3</p>', '<p>4</p>', '<p>5</p>'], computador: ['<p>A</p>', '<p>Pessoas</p>', '<p>C</p>'] }
  it('mostra a tela do desenho num quadro sem script, do tamanho certo, com as variáveis de cor', () => {
    render(<TelaJeito jeito={{ ...JEITOS[4], nome: 'Pregão' }} tipo="celular" n={0} largura={195} desenho={desenho} trio={{ a: '#0f1512', b: '#1c2a22', c: '#c8f04a' }} />)
    const q = screen.getByRole('img', { name: 'Pregão · Apresentar, no celular' })
    expect(q.style.height).toBe('422px')
    const f = q.querySelector('iframe')!
    expect(f).toHaveAttribute('sandbox', '')
    const doc = f.getAttribute('srcdoc')!
    expect(doc).toContain('Ordem 1')
    expect(doc).toContain('.x{color:var(--s-pri)}')
    expect(doc).toContain('--s-pri:#c8f04a')
    expect(doc).toContain("default-src 'none'")
  })
})
