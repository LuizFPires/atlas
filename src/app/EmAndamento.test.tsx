// Luiz (24/12/2026 19h01/19h04, FIO): o pedido já autorizado fica na tela principal da obra, com o status (fazendo / na fila),
// quanto já andou e a previsão de término. Ninguém precisa "correr atrás" do que já pediu.
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { EmAndamento } from './EmAndamento'
import type { PedidoAnterior } from './ponte-posobra'

const agora = new Date('2026-12-24T22:10:00.000Z')
const fazendo: PedidoAnterior = { id: 'p005', nome: 'Pedido feito na Ajuda…', titulo: 'Ligar a Z-API à entrada de mensagens', data: '24/12', status: 'em-andamento', fila: 'agora', pct: 35, terminaEm: '2026-12-24T22:34:00.000Z' }
const naFila: PedidoAnterior = { id: 'p006', nome: 'Botão de exportar', data: '24/12', status: 'em-andamento', fila: 'fila', posicao: 1, comecaEm: '2026-12-24T22:35:00.000Z' }
const pronto: PedidoAnterior = { id: 'p003', nome: 'Visual premium', data: '10/12', status: 'no-ar' }

test('mostra o pedido sendo feito com a % e a previsão de término (horário de Brasília)', () => {
  render(<EmAndamento pedidos={[fazendo, pronto]} agora={agora} />)
  const card = screen.getByRole('region', { name: 'Mudanças em andamento' })
  expect(card).toHaveTextContent('Ligar a Z-API à entrada de mensagens')
  expect(card).toHaveTextContent('Sendo feita agora · 35%')
  expect(card).toHaveTextContent('termina por volta das 19h34')
  expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '35')
  expect(card).not.toHaveTextContent('Visual premium')
})

test('com mais de um pedido, mostra a fila: posição e quando começa sozinho', () => {
  render(<EmAndamento pedidos={[fazendo, naFila]} agora={agora} />)
  expect(screen.getByText('Botão de exportar')).toBeInTheDocument()
  expect(screen.getByText(/1º da fila · começa sozinho por volta das 19h35/)).toBeInTheDocument()
})

test('sem nada andando, o cartão não aparece', () => {
  const { container } = render(<EmAndamento pedidos={[pronto]} agora={agora} />)
  expect(container).toBeEmptyDOMElement()
})

test('"Ver ao vivo" leva ao canteiro', async () => {
  const onVer = vi.fn()
  render(<EmAndamento pedidos={[fazendo]} agora={agora} onVerAoVivo={onVer} />)
  await userEvent.click(screen.getByRole('button', { name: 'Ver ao vivo' }))
  expect(onVer).toHaveBeenCalled()
})
