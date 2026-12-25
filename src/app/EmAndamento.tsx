// Luiz (24/12/2026, FIO): "o pedido já foi feito e deveria ficar ali na tela principal da obra o status da mudança ou correção em
// andamento... em fila se tiver mais de um pedido". Um cartão só leitura: o que está sendo feito (com % e previsão) e a fila.
// Nada de botão para aprovar: o que está aqui já foi autorizado.
import type { PedidoAnterior } from './ponte-posobra'
import type { EstadoObra } from './ponte-painel'
import './em-andamento.css'

const hora = (iso: string | undefined) => {
  const d = iso ? new Date(iso) : null
  if (!d || Number.isNaN(d.getTime())) return ''
  return d.toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' }).replace(':', 'h')
}

interface Props {
  pedidos: readonly PedidoAnterior[]
  onVerAoVivo?: () => void
  /** Luiz (25/12/2026 09h53): a obra está parada (ninguém trabalhando); o motivo curto. O cartão diz a verdade em vez de "Sendo feita agora". */
  parada?: string | null
  /** Para os testes. */
  agora?: Date
}

/** O que dizer quando ninguém está trabalhando na obra agora (null = está trabalhando). */
export function paradaDaObra(e: EstadoObra | null | undefined): string | null {
  if (!e || e.agora.some((q) => q.tom === 'ativo')) return null
  if (e.pausadaPorVoce) return 'pausada por você'
  if (e.vigia?.situacao === 'precisa-voce' || e.parada === 'voce' || e.parada === 'billing') return 'a obra precisa de você (veja na tela da obra)'
  if (e.parada === 'cota') return 'esperando a cota do Claude voltar; continua sozinha'
  return 'ninguém trabalhando agora; o Atlas religa sozinho'
}

export function EmAndamento({ pedidos, onVerAoVivo, parada = null }: Props) {
  const andando = pedidos.filter((p) => p.status === 'em-andamento')
  if (andando.length === 0) return null
  const agoraMesmo = andando.filter((p) => p.fila !== 'fila')
  const fila = andando.filter((p) => p.fila === 'fila').sort((a, b) => (a.posicao ?? 99) - (b.posicao ?? 99))
  return (
    <section className="at-ea" aria-label="Mudanças em andamento">
      <div className="at-ea__topo">
        <span className="at-ea__rot">{andando.length > 1 ? `EM ANDAMENTO · ${andando.length} PEDIDOS` : 'EM ANDAMENTO'}</span>
        {onVerAoVivo && agoraMesmo.length > 0 && <button type="button" className="at-ea__link" onClick={onVerAoVivo}>{parada ? 'Ver o que falta' : 'Ver ao vivo'}</button>}
      </div>
      {agoraMesmo.map((p) => {
        const pct = Math.max(0, Math.min(100, Math.round(p.pct ?? 0)))
        const fim = hora(p.terminaEm)
        return (
          <div key={p.id} className={`at-ea__item${parada ? ' at-ea__item--parada' : ''}`}>
            <b className="at-ea__nome">{p.titulo || p.nome}</b>
            <div className="at-ea__barra" role="progressbar" aria-label={`Quanto já andou: ${p.titulo || p.nome}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}><span style={{ width: `${pct}%` }} /></div>
            <small className="at-ea__txt">{parada ? `Parada · ${pct}% · ${parada}` : `Sendo feita agora · ${pct}%${fim ? ` · termina por volta das ${fim}` : ''}`}</small>
          </div>
        )
      })}
      {fila.map((p) => {
        const comeca = hora(p.comecaEm)
        return (
          <div key={p.id} className="at-ea__item at-ea__item--fila">
            <b className="at-ea__nome">{p.titulo || p.nome}</b>
            <small className="at-ea__txt">{p.posicao ? `${p.posicao}º da fila` : 'Na fila'} · começa sozinho{comeca ? ` por volta das ${comeca}` : ' quando o anterior terminar'}</small>
          </div>
        )
      })}
      {!parada && <small className="at-ea__nota">Já está autorizado: você não precisa fazer nada. O sistema no ar só muda quando você conferir e aprovar.</small>}
    </section>
  )
}
