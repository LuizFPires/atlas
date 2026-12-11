// Luiz, 11/12/2026 14h24: "essa mesma dinâmica de construção ao vivo que vai ter no mobile… colocar lá na tela… esse monitor".
// O painel da obra no computador mostra as últimas ações do Claude em palavras simples (o mesmo feed do celular), lendo direto
// do processo principal a cada 2 s. Leve: só deslizar e acender; nada se mexe para quem pediu menos movimento.
import { useEffect, useState } from 'react'
import { Icone, type NomeIcone } from '../ui/Icone'
import type { LinhaAtividade, PontePainel } from './ponte-painel'

const ICONE: Record<string, NomeIcone> = { escrever: 'martelo', ler: 'livro', procurar: 'lupa', testar: 'check', guardar: 'pasta', enviar: 'nuvem', equipe: 'pessoas', organizar: 'lista', publicar: 'enviar', trabalhar: 'obra' }
const hora = (iso: string) => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? '' : d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit', timeZone: 'America/Sao_Paulo' }) }

export function MonitorAoVivo({ painel, pasta, intervaloMs = 2000 }: { painel: Pick<PontePainel, 'atividade'>; pasta: string; intervaloMs?: number }) {
  const [linhas, setLinhas] = useState<LinhaAtividade[]>([])
  useEffect(() => {
    if (!painel.atividade) return
    let vivo = true
    const ler = () => { painel.atividade!(pasta).then((l) => { if (vivo) setLinhas((antes) => (JSON.stringify(antes) === JSON.stringify(l) ? antes : l)) }, () => undefined) }
    ler()
    const id = setInterval(ler, intervaloMs)
    return () => { vivo = false; clearInterval(id) }
  }, [painel, pasta, intervaloMs])
  if (!linhas.length) return null
  const feed = [...linhas].reverse().slice(0, 6)
  return (
    <section className="at-pn__card at-mon" aria-label="Monitor da obra">
      <span className="at-mon__rot"><span className="at-mon__ponto" aria-hidden="true" />AGORA NA OBRA · AO VIVO</span>
      <ul className="at-mon__lista" aria-label="Agora na obra, ao vivo">
        {feed.map((l) => (
          <li key={`${l.t}-${l.txt}-${l.arq ?? ''}`} className="at-mon__linha">
            <span className="at-mon__ic" aria-hidden="true"><Icone nome={ICONE[l.ic] ?? 'obra'} tamanho={14} /></span>
            <span className="at-mon__txt"><span>{l.txt}</span>{l.arq && <small>{l.arq}</small>}</span>
            <time>{hora(l.t)}</time>
          </li>
        ))}
      </ul>
    </section>
  )
}
