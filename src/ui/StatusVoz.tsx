import { useSyncExternalStore } from 'react'
import { Esperando } from './Progresso'
import { BarraEscrito } from './BarraEscrito'
import { Icone } from './Icone'
import { assinarVoz, definirEstadoVoz, estadoVoz } from './voz-motor'
import { assinarBolhas, bolhasAbertas } from './Microfone'
import './status-voz.css'

/** Aviso único da voz, para o app inteiro: ouvindo, preparando (primeira vez, com barra), escrevendo ou erro. */
/** Só o fim do rascunho (cabe numa linha e acompanha a fala). */
const ultimasPalavras = (t: string) => { const p = t.trim().split(/\s+/); return p.length > 14 ? `…${p.slice(-14).join(' ')}` : t.trim() }

/** embutido: dentro de um painel (a gaveta da Ajuda, D1), sem flutuar sobre o app. */
export function StatusVoz({ embutido = false }: { embutido?: boolean }) {
  const e = useSyncExternalStore(assinarVoz, estadoVoz, estadoVoz)
  const bolhas = useSyncExternalStore(assinarBolhas, bolhasAbertas, bolhasAbertas)
  if (e.fase === 'livre') return null
  // Enquanto ouve, quem mostra é a bolha junto do microfone (não repete aqui em cima).
  // Enquanto ouve e enquanto escreve, quem mostra é a bolha junto do microfone que gravou (Luiz, 29/11/2026).
  // Guilherme (03/12/2026): também dentro da Ajuda (embutido), senão o mesmo "Ouvindo" aparecia duas vezes, um atrás do outro.
  if ((e.fase === 'ouvindo' || e.fase === 'escrevendo' || e.fase === 'preparando') && bolhas > 0) return null
  if (e.fase === 'erro') {
    return (
      <div className={`at-svoz at-svoz--erro${embutido ? ' at-svoz--embutido' : ''}`} role="alert">
        <Icone nome="alerta" tamanho={18} />
        <span>{e.recado}</span>
        <button type="button" className="at-svoz__x" aria-label="Fechar o aviso" onClick={() => definirEstadoVoz({ fase: 'livre' })}><Icone nome="x" tamanho={14} /></button>
      </div>
    )
  }
  const pct = e.progresso ?? 0
  return (
    <div className={`at-svoz at-svoz--${e.fase}${embutido ? ' at-svoz--embutido' : ''}`} role="status">
      {e.fase === 'ouvindo' && !e.rascunho && <><span className="at-svoz__ponto" aria-hidden="true" /><span><b>Ouvindo…</b> Fale à vontade: o texto vai aparecendo a cada pausa. Quando terminar, aperte o microfone de novo.</span></>}
      {/* Rascunho ao vivo (Luiz, 23/11/2026: "sem delay na fala"): as últimas palavras faladas, já escritas; o campo recebe a versão revisada. */}
      {e.fase === 'ouvindo' && e.rascunho && <><span className="at-svoz__ponto" aria-hidden="true" /><span className="at-svoz__rascunho"><b>Ouvindo…</b> <span>{ultimasPalavras(e.rascunho)}</span></span></>}
      {e.fase === 'escrevendo' && <span className="at-svoz__prep"><b>✓ Áudio registrado.</b> Pode seguir: o texto vai aparecendo no campo.{e.escrito && e.escrito.total > 0 ? <BarraEscrito escrito={e.escrito} /> : <Esperando rotulo="Escrevendo a fala" agora="Transformando a fala em texto" costume={[2, 10]} />}</span>}
      {e.fase === 'preparando' && (
        <div className="at-svoz__prep">
          <span><b>Preparando a voz do Atlas…</b> Isso acontece só na primeira vez. Depois, funciona até sem internet.</span>
          <div className="at-svoz__barra" role="progressbar" aria-label="Preparando a voz" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}><i style={{ width: `${pct}%` }} /></div>
        </div>
      )}
    </div>
  )
}
