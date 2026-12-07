import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { AbasDaObra } from './AbasDaObra'

// Luiz (07/12/2026, opção A aprovada às 06h41): 4 abas em vez de 7. Cronograma e Desempenho moram na Obra (pelo diário);
// Testar a ideia mora no Protótipo. Quem está nelas vê a aba "mãe" acesa e não se perde.
test('dentro da obra: 4 abas (Obra, Protótipo, Pedir mudança, Usar o sistema) e volta ao Canteiro', async () => {
  const onIr = vi.fn()
  const onCanteiro = vi.fn()
  render(<AbasDaObra nome="Meu Ponto" atual="obra" onIr={onIr} onCanteiro={onCanteiro} />)
  expect(screen.getByRole('tablist', { name: 'Partes da obra Meu Ponto' })).toBeInTheDocument()
  expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual(['Obra', 'Protótipo', 'Pedir mudança', 'Usar o sistema'])
  expect(screen.getByRole('tab', { name: 'Obra' })).toHaveAttribute('aria-selected', 'true')
  await userEvent.click(screen.getByRole('tab', { name: 'Protótipo' }))
  expect(onIr).toHaveBeenCalledWith('prototipo')
  await userEvent.click(screen.getByRole('tab', { name: 'Pedir mudança' }))
  expect(onIr).toHaveBeenCalledWith('posobra')
  await userEvent.click(screen.getByRole('button', { name: /Canteiro de obras/ }))
  expect(onCanteiro).toHaveBeenCalled()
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
