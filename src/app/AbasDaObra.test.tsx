import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { AbasDaObra } from './AbasDaObra'

// Luiz (07/12/2026, opção A aprovada às 06h41): Cronograma e Desempenho moram na Obra; Testar a ideia mora no Protótipo.
// Luiz (18/12/2026 12h18, opção 1): "Pedir mudança" virou o microfone do topo do painel e saiu das abas; "Usar o sistema" só aparece
// quando a obra chega a 100% (ou se o sistema já foi para o ar antes).
test('dentro da obra: Obra e Protótipo, e volta ao Canteiro; sem a aba Pedir mudança', async () => {
  const onIr = vi.fn()
  const onCanteiro = vi.fn()
  render(<AbasDaObra nome="Meu Ponto" atual="obra" onIr={onIr} onCanteiro={onCanteiro} />)
  expect(screen.getByRole('tablist', { name: 'Partes da obra Meu Ponto' })).toBeInTheDocument()
  expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual(['Obra', 'Protótipo'])
  expect(screen.getByRole('tab', { name: 'Obra' })).toHaveAttribute('aria-selected', 'true')
  await userEvent.click(screen.getByRole('tab', { name: 'Protótipo' }))
  expect(onIr).toHaveBeenCalledWith('prototipo')
  await userEvent.click(screen.getByRole('button', { name: /Canteiro de obras/ }))
  expect(onCanteiro).toHaveBeenCalled()
})

test('"Usar o sistema" aparece com a obra pronta ou já no ar; em Pedir mudança, a aba Obra fica acesa', () => {
  const { rerender } = render(<AbasDaObra nome="X" atual="obra" pronta onIr={() => {}} onCanteiro={() => {}} />)
  expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual(['Obra', 'Protótipo', 'Usar o sistema'])
  rerender(<AbasDaObra nome="X" atual="obra" comUsar onIr={() => {}} onCanteiro={() => {}} />)
  expect(screen.getByRole('tab', { name: 'Usar o sistema' })).toBeInTheDocument()
  rerender(<AbasDaObra nome="X" atual="posobra" onIr={() => {}} onCanteiro={() => {}} />)
  expect(screen.getByRole('tab', { name: 'Obra' })).toHaveAttribute('aria-selected', 'true')
  expect(screen.queryByRole('tab', { name: 'Usar o sistema' })).toBeNull()
})

test('no Cronograma ou no Desempenho a aba Obra fica acesa; no Testar a ideia, a do Protótipo', () => {
  const { rerender } = render(<AbasDaObra nome="X" atual="cronograma" onIr={() => {}} onCanteiro={() => {}} />)
  expect(screen.getByRole('tab', { name: 'Obra' })).toHaveAttribute('aria-selected', 'true')
  rerender(<AbasDaObra nome="X" atual="desempenho" onIr={() => {}} onCanteiro={() => {}} />)
  expect(screen.getByRole('tab', { name: 'Obra' })).toHaveAttribute('aria-selected', 'true')
  rerender(<AbasDaObra nome="X" atual="testar" onIr={() => {}} onCanteiro={() => {}} />)
  expect(screen.getByRole('tab', { name: 'Protótipo' })).toHaveAttribute('aria-selected', 'true')
})

test('dentro de Cronograma, Desempenho ou Testar a ideia, a aba acesa também volta para ela (não fica morta)', async () => {
  const onIr = vi.fn()
  render(<AbasDaObra nome="X" atual="testar" onIr={onIr} onCanteiro={() => {}} />)
  await userEvent.click(screen.getByRole('tab', { name: 'Protótipo' }))
  expect(onIr).toHaveBeenCalledWith('prototipo')
})
