import { render, screen } from '@testing-library/react'
import { CartaoMudanca } from './TudoCelular'
import type { MudancaCelular } from '../app/celular-remoto'
import type { PedidoResumo } from './api'

// Luiz (28/12/2026 06h38, FIO): "o desenho são de 3 arquivos, mas está marcando 4 ali".
test('o pedido que já entrou na lista conta uma vez só na aba Desenho', () => {
  const item = (n: number, estado: 'fila' | 'desenhando') => ({ id: `l${n}`, titulo: `Fio ${n}`, texto: `Siga o que está no arquivo que mandei: fio-${n}.md.`, arquivos: [`fio-${n}.md`], estado, desde: `2026-12-28T09:38:1${n}Z`, ajustes: 0 })
  const mandado = (n: number): PedidoResumo => ({ id: `p${n}`, tipo: 'mudanca', obra_id: 'fio', estado: 'entregue', mensagem: '', criado_em: `2026-12-28T09:37:5${n}+00:00`, texto: '', arquivos: [`fio-${n}.md`] })
  const mudanca: MudancaCelular = { plano: null, pedidos: [], lista: [item(1, 'desenhando'), item(2, 'fila')] }
  render(<CartaoMudanca mudanca={mudanca} ligado esperando={[mandado(3), mandado(2)]} pedir={async () => {}} />)
  expect(screen.getByRole('button', { name: /Desenho/ })).toHaveTextContent('3')
  const lendo = screen.getAllByRole('group', { name: 'Pedido esperando o notebook' })
  expect(lendo).toHaveLength(1)
  expect(lendo[0]).toHaveTextContent('fio-3.md')
})
