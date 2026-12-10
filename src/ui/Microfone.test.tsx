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

// Luiz (29/11/2026): "custei a ver que estava transcrevendo lá em cima". Depois de parar de gravar, o "escrevendo" fica na mesma
// bolha, junto do microfone, com as palavras que ele já ouviu e o andamento; o aviso de cima não aparece.
test('parou de gravar: a bolha fica junto do microfone mostrando que está escrevendo, com as palavras já ouvidas', () => {
  const { rerender } = render(<><Microfone gravando={false} onAlternar={() => {}} /><StatusVoz /></>)
  act(() => definirEstadoVoz({ fase: 'ouvindo', rascunho: 'gosto da loja da Apple' }))
  rerender(<><Microfone gravando onAlternar={() => {}} /><StatusVoz /></>)
  act(() => definirEstadoVoz({ fase: 'escrevendo' }))
  rerender(<><Microfone gravando={false} onAlternar={() => {}} /><StatusVoz /></>)
  expect(screen.getByText('✓ ÁUDIO REGISTRADO · ESCREVENDO')).toBeInTheDocument()
  expect(screen.getByText('gosto da loja da Apple')).toBeInTheDocument()
  expect(screen.getByText(/aparece no campo/)).toBeInTheDocument()
  expect(screen.queryByText(/Áudio registrado\. Pode seguir/)).toBeNull()
  act(() => definirEstadoVoz({ fase: 'livre' }))
  expect(screen.queryByText('✓ ÁUDIO REGISTRADO · ESCREVENDO')).toBeNull()
})

test('outro microfone da tela que não gravou não mostra a bolha do escrevendo', () => {
  render(<Microfone gravando={false} onAlternar={() => {}} />)
  act(() => definirEstadoVoz({ fase: 'escrevendo' }))
  expect(screen.queryByText('✓ ÁUDIO REGISTRADO · ESCREVENDO')).toBeNull()
  act(() => definirEstadoVoz({ fase: 'livre' }))
})

// Guilherme (03/12/2026, 15:34): a bolha "Ouvindo agora" ficava por cima do campo da Ajuda, junto com outro aviso igual atrás.
test('a bolha "ouvindo agora" tem "Fechar" (o microfone segue gravando) e o aviso embutido não repete por trás', async () => {
  const { default: userEvent } = await import('@testing-library/user-event')
  const { rerender } = render(<><Microfone gravando={false} onAlternar={() => {}} /><StatusVoz embutido /></>)
  act(() => definirEstadoVoz({ fase: 'ouvindo' }))
  rerender(<><Microfone gravando onAlternar={() => {}} /><StatusVoz embutido /></>)
  expect(screen.getByText('OUVINDO AGORA')).toBeInTheDocument()
  expect(screen.queryByText(/Ouvindo…/)).toBeNull()
  await userEvent.click(screen.getByRole('button', { name: 'Fechar o aviso' }))
  expect(screen.queryByText('OUVINDO AGORA')).toBeNull()
  expect(screen.getByRole('button', { name: 'Parar de gravar' })).toBeInTheDocument()
  rerender(<><Microfone gravando={false} onAlternar={() => {}} /><StatusVoz embutido /></>)
  act(() => definirEstadoVoz({ fase: 'livre' }))
})

// Luiz (10/12/2026 08h59): o microfone principal tem que brilhar e pulsar, como o de começar uma obra do zero.
test('destaque: brilha e pulsa parado; gravando volta ao vermelho', () => {
  const { rerender } = render(<Microfone gravando={false} destaque onAlternar={() => {}} />)
  expect(screen.getByRole('button', { name: 'Falar' })).toHaveClass('at-mic--destaque')
  rerender(<Microfone gravando destaque semBolha onAlternar={() => {}} />)
  const b = screen.getByRole('button', { name: 'Parar de gravar' })
  expect(b).toHaveClass('at-mic--gravando')
  expect(b).not.toHaveClass('at-mic--destaque')
})
