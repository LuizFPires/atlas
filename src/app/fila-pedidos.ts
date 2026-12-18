// Luiz, 18/12/2026 19h27–19h38: ajudas da fila de pedidos de mudança (guardada na obra pelo Atlas).
import type { FilaDePedidos } from './ponte-prototipo'

interface Fila { pedir(tela: string | null, texto: string, completo: string): Promise<FilaDePedidos>; ler(): Promise<FilaDePedidos> }

/** Põe o pedido na fila e espera ELE ficar pronto (a revisão do teste com agentes usa isto). Erro: rejeita com o código. */
export async function pedirEEsperar(fila: Fila, tela: string | null, texto: string, completo: string, intervaloMs = 3000): Promise<void> {
  const depois = await fila.pedir(tela, texto, completo)
  const meu = depois.pedidos[depois.pedidos.length - 1]
  if (!meu) throw new Error('pedido-vazio')
  for (;;) {
    await new Promise((ok) => setTimeout(ok, intervaloMs))
    let l: FilaDePedidos
    try { l = await fila.ler() } catch { continue }
    const p = l.pedidos.find((x) => x.id === meu.id)
    if (!p) throw new Error('pedido-sumiu')
    if (p.estado === 'pronto') return
    if (p.estado === 'erro') throw new Error(p.erro || 'erro')
  }
}

/** Andamento da fila em poucas palavras para a aba Protótipo (null = nada andando). */
export function andamentoDaFila(l: FilaDePedidos | null, agoraMs: number): { fazendo: string; restam: number; pct: number } | null {
  if (!l) return null
  const fazendo = l.pedidos.filter((p) => p.estado === 'fazendo')
  const fila = l.pedidos.filter((p) => p.estado === 'fila')
  if (!fazendo.length && !fila.length) return null
  const atual = fazendo[0]
  const pct = atual?.inicioEm ? Math.max(3, Math.min(95, Math.round(((agoraMs - atual.inicioEm) / Math.max(1, l.estimadoMs)) * 100))) : 3
  return { fazendo: (atual ?? fila[0]).texto, restam: fazendo.length + fila.length, pct }
}
