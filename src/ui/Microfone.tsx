import { useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import { Icone } from './Icone'
import { assinarVoz, estadoVoz } from './voz-motor'
import './ui.css'

// Bolhas "ouvindo agora" abertas (o aviso global da voz não repete o "Ouvindo…" quando há uma).
let abertas = 0
const ouvintesBolha = new Set<() => void>()
const mudouBolha = (d: number) => { abertas += d; ouvintesBolha.forEach((f) => f()) }
export const assinarBolhas = (f: () => void) => { ouvintesBolha.add(f); return () => { ouvintesBolha.delete(f) } }
export const bolhasAbertas = () => abertas

/** Últimas palavras do rascunho ao vivo (cabe em duas linhas e acompanha a fala). */
const fimDaFala = (t: string) => { const p = t.trim().split(/\s+/).filter(Boolean); return p.length > 24 ? `…${p.slice(-24).join(' ')}` : p.join(' ') }

/**
 * Botão de microfone: vermelho e pulsando enquanto grava. A transcrição editável fica no campo que o usa.
 * Luiz (29/11/2026): o mesmo jeito de falar em todo o Atlas. Enquanto grava, uma bolha junto do botão mostra as palavras ao vivo
 * ("OUVINDO AGORA") e como terminar; ela nunca cobre o próprio botão. `semBolha`: a tela já mostra o ao vivo do seu jeito.
 */
export function Microfone({ gravando, onAlternar, className = '', en = false, semBolha = false }: { gravando: boolean; onAlternar: () => void; className?: string; en?: boolean; semBolha?: boolean }) {
  const botao = useRef<HTMLButtonElement>(null)
  const [pos, setPos] = useState<{ left: number; top: number; embaixo: boolean } | null>(null)
  const voz = useSyncExternalStore(assinarVoz, estadoVoz, estadoVoz)
  const mostrar = gravando && !semBolha
  useLayoutEffect(() => {
    if (!mostrar) return
    const medir = () => {
      const r = botao.current?.getBoundingClientRect()
      if (!r) return
      const embaixo = r.top < 150
      setPos({ left: Math.min(Math.max(12, r.left + r.width / 2 - 200), window.innerWidth - 412), top: embaixo ? r.bottom + 10 : r.top - 10, embaixo })
    }
    medir()
    mudouBolha(1)
    window.addEventListener('resize', medir)
    window.addEventListener('scroll', medir, true)
    return () => { mudouBolha(-1); window.removeEventListener('resize', medir); window.removeEventListener('scroll', medir, true) }
  }, [mostrar])
  const rascunho = voz.fase === 'ouvindo' && voz.rascunho ? fimDaFala(voz.rascunho) : ''
  return (
    <>
      <button ref={botao} type="button" className={`at-mic ${gravando ? 'at-mic--gravando' : ''} ${className}`} aria-pressed={gravando} aria-label={en ? (gravando ? 'Stop recording' : 'Speak') : gravando ? 'Parar de gravar' : 'Falar'} onClick={onAlternar}>
        <Icone nome="microfone" />
      </button>
      {mostrar && pos && typeof document !== 'undefined' && createPortal(
        <div className={`at-mic-aovivo${pos.embaixo ? ' at-mic-aovivo--embaixo' : ''}`} style={{ left: pos.left, top: pos.top }} aria-live="polite">
          <span className="at-mic-aovivo__rot"><i aria-hidden="true" />{en ? 'LISTENING' : 'OUVINDO AGORA'}</span>
          <span className="at-mic-aovivo__txt">{rascunho || (en ? 'Speak freely: the text shows up as you talk.' : 'Fale à vontade: o texto vai aparecendo enquanto você fala.')}</span>
          <span className="at-mic-aovivo__fim">{en ? 'Tap the microphone again to finish.' : 'Para terminar, toque de novo no microfone.'}</span>
        </div>,
        document.body,
      )}
    </>
  )
}
