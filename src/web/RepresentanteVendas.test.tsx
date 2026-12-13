// Luiz (12/12/2026, 21h50, proposta aprovada): faixa "Você está sendo atendido por" nos planos, "Indicado por" na compra
// (com "Não foi ele") e, para quem chegou sem o link, o campo do código que confirma o nome antes de pagar.
import { act, fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { FaixaRepresentante, IndicacaoCompra } from './RepresentanteVendas'
import type { RepPublico } from './representante-publico'

const LUIZ: RepPublico = { nome: 'Luiz Pires', cidade: 'Belo Horizonte', uf: 'MG' }
const ANA: RepPublico = { nome: 'Ana Souza', cidade: 'Recife', uf: 'PE' }
const buscar = vi.fn(async (c: string) => (c === 'luiz10' ? LUIZ : c === 'ana1' ? ANA : null))
beforeEach(() => { localStorage.clear(); buscar.mockClear() })

describe('faixa nos planos', () => {
  it('chegou pelo link: mostra quem está atendendo, com a cidade', async () => {
    localStorage.setItem('atlas.representante', 'luiz10')
    render(<FaixaRepresentante buscar={buscar} />)
    const f = await screen.findByRole('status')
    expect(f).toHaveTextContent('Você está sendo atendido por Luiz Pires')
    expect(f).toHaveTextContent('Belo Horizonte · MG')
  })
  it('em inglês', async () => {
    localStorage.setItem('atlas.representante', 'luiz10')
    render(<FaixaRepresentante buscar={buscar} en />)
    expect(await screen.findByRole('status')).toHaveTextContent('You’re being helped by Luiz Pires')
  })
  it('sem código, ou código que não vale: não mostra nada (nem pergunta ao servidor sem código)', async () => {
    const { container, unmount } = render(<FaixaRepresentante buscar={buscar} />)
    await act(async () => {})
    expect(container).toBeEmptyDOMElement()
    expect(buscar).not.toHaveBeenCalled()
    unmount()
    localStorage.setItem('atlas.representante', 'ninguem')
    const r = render(<FaixaRepresentante buscar={buscar} />)
    await act(async () => {})
    expect(r.container).toBeEmptyDOMElement()
  })
})

describe('indicação na compra', () => {
  it('chegou pelo link: "Indicado por Luiz Pires" e nenhum campo de código', async () => {
    localStorage.setItem('atlas.representante', 'luiz10')
    render(<IndicacaoCompra buscar={buscar} />)
    expect(await screen.findByText(/Indicado por/)).toHaveTextContent('Indicado por Luiz Pires')
    expect(screen.queryByLabelText(/código/i)).toBeNull()
  })
  it('"Não foi ele" apaga o código deste aparelho e oferece digitar outro', async () => {
    localStorage.setItem('atlas.representante', 'luiz10')
    render(<IndicacaoCompra buscar={buscar} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Não foi ele' }))
    expect(localStorage.getItem('atlas.representante')).toBeNull()
    expect(screen.getByRole('button', { name: 'Alguém te indicou o Atlas? Digite o código' })).toBeInTheDocument()
  })
  it('sem link: o campo fica escondido atrás de um link discreto', async () => {
    render(<IndicacaoCompra buscar={buscar} />)
    await act(async () => {})
    expect(screen.queryByRole('textbox')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Alguém te indicou o Atlas? Digite o código' }))
    expect(screen.getByRole('textbox', { name: /código/i })).toBeInTheDocument()
  })
  it('código digitado que existe: confirma o nome e passa a valer na compra', async () => {
    render(<IndicacaoCompra buscar={buscar} espera={0} />)
    fireEvent.click(screen.getByRole('button', { name: /Digite o código/ }))
    fireEvent.change(screen.getByRole('textbox', { name: /código/i }), { target: { value: 'ANA1' } })
    expect(await screen.findByText('Ana Souza · Recife, PE')).toBeInTheDocument()
    expect(localStorage.getItem('atlas.representante')).toBe('ana1')
  })
  it('código digitado que não existe: avisa e não vale', async () => {
    render(<IndicacaoCompra buscar={buscar} espera={0} />)
    fireEvent.click(screen.getByRole('button', { name: /Digite o código/ }))
    fireEvent.change(screen.getByRole('textbox', { name: /código/i }), { target: { value: 'xyz9' } })
    expect(await screen.findByText('Não achamos esse código. Confira com quem te indicou.')).toBeInTheDocument()
    expect(localStorage.getItem('atlas.representante')).toBeNull()
  })
})
