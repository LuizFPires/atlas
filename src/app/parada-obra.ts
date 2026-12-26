// O que dizer de uma mudança quando ninguém está trabalhando na obra (Luiz, 25 e 26/12/2026, FIO).
import type { EstadoObra } from './ponte-painel'

/** "Com o Atlas" (Luiz, 26/12/2026 08h33): "se está parado e porque está". Por que parou, o que acontece agora e se depende dele. */
export interface ParadaExplicada { porque: string; agora: string; voce: boolean; botao?: string }
export function explicarParada(e: EstadoObra | null | undefined): ParadaExplicada | null {
  if (!e || e.agora.some((q) => q.tom === 'ativo')) return null
  if (e.pausadaPorVoce) return { porque: 'você pausou a obra.', agora: 'Ela espera você mandar continuar. Continua de onde parou.', voce: true, botao: 'Continuar a obra' }
  if (e.vigia?.situacao === 'precisa-voce' || e.parada === 'voce' || e.parada === 'billing') return { porque: 'o Atlas precisa de uma resposta ou de um clique seu.', agora: 'Na tela da obra está o passo a passo. Depois, ela continua sozinha de onde parou.', voce: true, botao: 'Ver o que fazer' }
  if (e.parada === 'cota') {
    const d = e.voltaEm ? new Date(e.voltaEm) : null
    const hora = d && !Number.isNaN(d.getTime()) ? d.toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' }).replace(':', 'h') : ''
    return { porque: 'o limite de uso do seu plano do Claude acabou por agora.', agora: hora ? `O Atlas continua sozinho às ${hora}, de onde parou. Você não precisa fazer nada.` : 'O Atlas continua sozinho quando o limite voltar, de onde parou. Você não precisa fazer nada.', voce: false }
  }
  if (e.naFila) return { porque: `o Atlas está trabalhando em outra obra: ${e.naFila.nome}.`, agora: 'Esta começa sozinha quando a outra terminar. Você não precisa fazer nada.', voce: false }
  return { porque: 'ninguém está trabalhando nela neste momento.', agora: 'O Atlas religa sozinho em alguns instantes. Você não precisa fazer nada.', voce: false }
}
