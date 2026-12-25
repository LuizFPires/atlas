// O que dizer de uma mudança "da vez" quando ninguém está trabalhando na obra (Luiz, 25/12/2026, FIO). Era do cartão "Em andamento"
// do topo da obra, que saiu no mesmo dia: os pedidos moram em "Pedidos".
import type { EstadoObra } from './ponte-painel'

/** O que dizer quando ninguém está trabalhando na obra agora (null = está trabalhando). */
export function paradaDaObra(e: EstadoObra | null | undefined): string | null {
  if (!e || e.agora.some((q) => q.tom === 'ativo')) return null
  if (e.pausadaPorVoce) return 'pausada por você'
  if (e.vigia?.situacao === 'precisa-voce' || e.parada === 'voce' || e.parada === 'billing') return 'a obra precisa de você (veja na tela da obra)'
  if (e.parada === 'cota') return 'esperando a cota do Claude voltar; continua sozinha'
  return 'ninguém trabalhando agora; o Atlas religa sozinho'
}
