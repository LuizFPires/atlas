import { act, render, screen } from '@testing-library/react'
import { Microfone } from './Microfone'
import { StatusVoz } from './StatusVoz'
import { definirEstadoVoz } from './voz-motor'

// Luiz (29/11/2026): o mesmo jeito de falar em todo o Atlas: enquanto grava, as palavras aparecem ao vivo junto do microfone.
test('gravando: a bolha "ouvindo agora" mostra as palavras ao vivo e como terminar; o aviso de cima não repete', () => {
  const { rerender } = render(<><Microfone gravando={false} onAlternar={() => {}} /><StatusVoz /></>)
  act(() => definirEstadoVoz({ fase: 'ouvindo', rascunho: 'quero ver a agenda do dia' }))
  rerender(<><Microfone gravando onAlternar={() => {}} /><StatusVoz /></>)
  expect(screen.getByText('OUVINDO AGORA')).toBeInTheDocument()
  expect(screen.getByText('quero ver a agenda do dia')).toBeInTheDocument()
  expect(screen.getByText(/toque de novo no microfone/)).toBeInTheDocument()
  expect(screen.queryByText(/Ouvindo…/)).toBeNull()
  rerender(<><Microfone gravando={false} onAlternar={() => {}} /><StatusVoz /></>)
  expect(screen.queryByText('OUVINDO AGORA')).toBeNull()
  act(() => definirEstadoVoz({ fase: 'livre' }))
})
test('semBolha: a tela mostra o ao vivo do seu jeito (sem bolha)', () => {
  render(<Microfone gravando semBolha onAlternar={() => {}} />)
  expect(screen.queryByText('OUVINDO AGORA')).toBeNull()
})
