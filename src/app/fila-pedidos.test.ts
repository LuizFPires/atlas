// Luiz, 18/12/2026 19h38: a revisão que vem do teste com agentes entra na MESMA fila de pedidos (a aba Protótipo mostra o
// Atlas trabalhando nela). Quem pediu espera o pedido ficar pronto e recebe a versão nova.
import { pedirEEsperar } from './fila-pedidos'
import type { FilaDePedidos } from './ponte-prototipo'

test('pedirEEsperar: põe na fila e resolve quando aquele pedido fica pronto; erro rejeita com o código', async () => {
  let lista: FilaDePedidos = { pedidos: [], estimadoMs: 1 }
  const pedir = async (_t: string | null, texto: string) => { lista = { ...lista, pedidos: [...lista.pedidos, { id: 'a', tela: null, texto, estado: 'fila', criadoEm: 1 }] }; return lista }
  const ler = async () => lista
  const p = pedirEEsperar({ pedir, ler }, null, 'Ideias do teste', 'completo', 5)
  await new Promise((r) => setTimeout(r, 20))
  lista = { ...lista, pedidos: [{ ...lista.pedidos[0], estado: 'pronto' }] }
  await expect(p).resolves.toBeUndefined()
  lista = { pedidos: [], estimadoMs: 1 }
  const q = pedirEEsperar({ pedir, ler }, null, 'x', 'y', 5)
  await new Promise((r) => setTimeout(r, 20))
  lista = { ...lista, pedidos: [{ ...lista.pedidos[0], estado: 'erro', erro: 'telas-invalidas' }] }
  await expect(q).rejects.toThrow('telas-invalidas')
})
