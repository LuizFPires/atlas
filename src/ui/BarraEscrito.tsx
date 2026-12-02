import { Progresso } from './Progresso'

/** Progresso de verdade da escrita (Luiz, 02/12/2026: "o percentual devia acompanhar a velocidade da transcrição"). */
export function BarraEscrito({ escrito, en = false }: { escrito: { feitos: number; total: number }; en?: boolean }) {
  const pct = Math.min(99, Math.round((escrito.feitos / Math.max(1, escrito.total)) * 100))
  const falta = Math.max(0, Math.round(escrito.total - escrito.feitos))
  const agora = en ? (falta > 0 ? `${falta} s of speech left to write` : 'Finishing') : falta > 0 ? `Faltam ${falta} s de fala para escrever` : 'Terminando'
  const pulso = en ? `${Math.round(escrito.feitos)} of ${Math.round(escrito.total)} s written, in the order you spoke.` : `${Math.round(escrito.feitos)} de ${Math.round(escrito.total)} s já escritos, na ordem em que você falou.`
  return <Progresso rotulo={en ? 'Writing' : 'Escrevendo a fala'} agora={agora} pct={pct} pulso={pulso} />
}
