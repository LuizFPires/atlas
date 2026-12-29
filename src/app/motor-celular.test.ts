// O motor (app/adaptadores/motor-celular.cjs) manda o andamento quando a janela fica muda: tem de ser igual ao que a janela manda.
import { createRequire } from 'node:module'
import { expect, test, vi } from 'vitest'
import { ligarCelularRemoto, pedidoParaCelular, vivaParaCelular } from './celular-remoto'
import type { PedidoAnterior } from './ponte-posobra'

const motor = createRequire(import.meta.url)('../../app/adaptadores/motor-celular.cjs')

test('o motor manda o pedido e a obra andando iguais aos da janela', () => {
  const cheio = {
    id: 'p040', nome: 'n'.repeat(200), data: '29/12', status: 'em-andamento', fila: 'agora', podeCancelar: true, podeDescartar: false, texto: 't'.repeat(900), combinado: Array(7).fill('c'.repeat(300)),
    titulo: 'i'.repeat(90), origem: 'pedido', pct: 36, prontoEm: '2026-12-29T14:31:00Z', terminaEm: '2026-12-29T16:13:00Z', temPrint: true, prova: undefined, tentouTestar: true, motivoTeste: 'x',
    respostaTeste: 'r'.repeat(900), veredito: 'funcionou', etapa: 'testando', desenhou: true, andamento: 'teste', posicao: 1, comecaEm: '2026-12-29T16:13:00Z',
  } as unknown as PedidoAnterior
  const vazio = { id: 'p1', nome: 'a', data: '', status: 'no-ar' } as PedidoAnterior
  for (const p of [cheio, vazio]) expect(motor.pedidoParaCelular(p)).toEqual(pedidoParaCelular(p))
  const e = { agora: [{ sigla: 'PEDR', quem: 'Pedro', oque: 'o'.repeat(120), tom: 'a' }], sinal: '2026-12-29T14:45:00Z', etapas: [{ n: 1, nome: 'Base', feitas: 1, total: 2 }], restante: '1 h' } as never
  expect(motor.vivaParaCelular(e)).toEqual(vivaParaCelular(e))
})

test('o motor pede uma batida: a janela fala com o servidor na hora; ao desligar, para de ouvir', () => {
  const nada = async () => {}
  const ex = { religarDepoisDeAtualizar: nada, batida: vi.fn(nada), publicarStatus: vi.fn(nada), publicarTestes: nada, publicarAtividade: nada, publicarPrototipos: nada, publicarObrasVivas: nada, rapido: () => false }
  let acordar = () => {}
  const soltar = vi.fn()
  const desligar = ligarCelularRemoto(ex as never, (f) => { acordar = f; return soltar })
  acordar()
  expect(ex.batida).toHaveBeenCalledTimes(2)
  expect(ex.publicarStatus).toHaveBeenCalledTimes(2)
  desligar()
  expect(soltar).toHaveBeenCalled()
})
