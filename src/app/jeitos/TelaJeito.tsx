import type { CSSProperties } from 'react'
import { cssDoTema, temaDoTrio, type Trio } from './cores'
import type { TemaArte } from './arte'
import { PASSOS, paginaDoDesenho, telaCelular, telaComputador, telasDoComputador, type DesenhoJeito, type Jeito } from './jeitos'
import './jeitos.css'
import './tela-jeito.css'

interface Props {
  jeito: Jeito
  tipo: 'celular' | 'computador'
  /** Celular: passo de 0 a 4. Computador: tela de 0 a 2. */
  n: number
  /** Largura na tela, em px. A tela é desenhada em tamanho de verdade e só depois reduzida. */
  largura: number
  /** Frases já limpas (limparFrases). Sem elas, valem as do Atlas. */
  frases?: readonly string[]
  /** Cores do cliente pela regra 60 · 30 · 10. Sem elas, vale o tema do jeito. */
  trio?: Trio | null
  /** O assunto das imagens (arte.ts). Sem ele, o exemplo da barbearia. */
  tema?: TemaArte
  /** Jeito novo desenhado do zero pelo Claude (Luiz, 19/12/2026): as telas dele, num quadro fechado. */
  desenho?: DesenhoJeito | null
}

const TAMANHO = { celular: [390, 844], computador: [1280, 800] } as const

/** Uma tela de um jeito, do tamanho que ela terá de verdade, reduzida para caber (o texto nunca se espreme). */
export function TelaJeito({ jeito, tipo, n, largura, frases, trio, tema = 'barbearia', desenho }: Props) {
  const [w, h] = TAMANHO[tipo]
  const k = largura / w
  const vars = Object.fromEntries(cssDoTema(temaDoTrio(jeito.tema, trio)).split(';').map((par) => { const i = par.indexOf(':'); return [par.slice(0, i), par.slice(i + 1)] }))
  const nome = tipo === 'celular' ? PASSOS[n]?.nome : telasDoComputador(frases)[n]
  if (desenho) {
    const doc = paginaDoDesenho(desenho, tipo, n, cssDoTema(temaDoTrio(jeito.tema, trio)))
    return (
      <div className={`at-jeito at-jeito--${tipo}`} role="img" aria-label={`${jeito.nome} · ${nome ?? ''}, no ${tipo}`} style={{ width: `${Math.round(largura)}px`, height: `${Math.round(h * k)}px` }}>
        <iframe className="at-jeito__real" title={`${jeito.nome} · ${nome ?? ''}`} sandbox="" srcDoc={doc} tabIndex={-1} style={{ width: `${w}px`, height: `${h}px`, border: 0, transform: `scale(${k})`, pointerEvents: 'none' }} />
      </div>
    )
  }
  // Os moldes só recebem frases escapadas (jeitos.ts): o que vem de fora entra como texto.
  const html = tipo === 'celular' ? telaCelular(jeito.k, n, frases, tema) : telaComputador(jeito.k, n, frases, tema)
  return (
    <div className={`at-jeito at-jeito--${tipo}${trio || tema !== 'barbearia' ? ' at-jeito--cores' : ''}`} role="img" aria-label={`${jeito.nome} · ${nome ?? ''}, no ${tipo}`}
      style={{ width: `${Math.round(largura)}px`, height: `${Math.round(h * k)}px`, ...vars } as CSSProperties}>
      <div className="at-jeito__real" style={{ transform: `scale(${k})` }} dangerouslySetInnerHTML={{ __html: html }} />
    </div>
  )
}
