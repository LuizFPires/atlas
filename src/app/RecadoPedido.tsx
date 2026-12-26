// O recado de "pedido na lista" com a barra de andamento à direita (Luiz, 26/12/2026 06h37): a pessoa acompanha a preparação ali
// mesmo, sem procurar na coluna Andando.
import { useEffect, useState } from 'react'
import { pctDoDesenho } from './andamento-desenho'
import type { ItemLista } from './ponte-posobra'

export function RecadoPedido({ id, itens, tiqueMs = 1000 }: { id: string; itens: ItemLista[]; tiqueMs?: number }) {
  const [agora, setAgora] = useState(() => Date.now())
  const pos = itens.findIndex((x) => x.id === id)
  const it = itens[pos]
  const fazendo = itens.find((x) => x.estado === 'desenhando')
  const andando = !it || it.estado === 'fila' || it.estado === 'desenhando'
  useEffect(() => {
    if (!andando) return
    const t = setInterval(() => setAgora(Date.now()), tiqueMs)
    return () => clearInterval(t)
  }, [andando, tiqueMs])
  const frente = it?.estado === 'fila' ? itens.slice(0, pos).filter((x) => x.estado === 'fila' || x.estado === 'desenhando').length : 0
  const pct = andando && fazendo ? pctDoDesenho(fazendo.desde, agora) : null
  const texto = !it ? 'Pedido na lista. O Atlas já vai preparar como vai ficar: pode pedir o próximo.'
    : it.estado === 'pronto' || it.estado === 'aprovado' ? 'Pronto! Veja como vai ficar em “Para você ver”.'
      : it.estado === 'erro' || it.estado === 'bloqueado' ? 'Não deu para desenhar este pedido. Veja o motivo em “Para você ver”.'
        : it.estado === 'fila' && frente > 0 ? (frente === 1 ? 'Pedido na lista, com 1 pedido na frente. Pode pedir o próximo.' : `Pedido na lista, com ${frente} pedidos na frente. Pode pedir o próximo.`)
          : pct !== null && pct >= 95 ? 'O Atlas ainda está preparando como vai ficar. Está levando um pouco mais que o previsto.'
            : 'O Atlas está preparando como vai ficar. Pode pedir o próximo.'
  return (
    <div className="at-pos__licenca at-pos__preparo">
      <span role="status">{texto}</span>
      {pct !== null && (
        <span className="at-pos__preparo-barra">
          <span className="at-pos__preparo-trilho" role="progressbar" aria-label={it?.estado === 'desenhando' ? 'Preparando o seu pedido' : 'Preparando o pedido da frente'} aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${pct}%` }} /></span>
          <span className="at-pos__preparo-pct" aria-hidden="true">{pct}%</span>
        </span>
      )}
    </div>
  )
}
