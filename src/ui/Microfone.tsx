import { useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import { Icone } from './Icone'
import { Esperando } from './Progresso'
import { BarraEscrito } from './BarraEscrito'
import { assinarVoz, estadoVoz } from './voz-motor'
import './ui.css'

// Bolhas "ouvindo agora" abertas (o aviso global da voz não repete o "Ouvindo…" quando há uma).
let abertas = 0
const ouvintesBolha = new Set<() => void>()
const mudouBolha = (d: number) => { abertas += d; ouvintesBolha.forEach((f) => f()) }
export const assinarBolhas = (f: () => void) => { ouvintesBolha.add(f); return () => { ouvintesBolha.delete(f) } }
export const bolhasAbertas = () => abertas

/** Onde a bolha fica: começa na borda esquerda do microfone (nunca por cima do menu, que fica à esquerda dele) e não passa da
 *  direita da janela; perto do topo, vai para baixo do botão (Luiz, 29/11/2026). */
export function posicaoBolha(r: { left: number; top: number; width: number; bottom: number }, largura: number) {
  const embaixo = r.top < 150
  return { left: Math.max(12, Math.min(r.left - 8, largura - 412)), top: embaixo ? r.bottom + 10 : r.top - 10, embaixo }
}

/** Últimas palavras do rascunho ao vivo (cabe em duas linhas e acompanha a fala). */
const fimDaFala = (t: string) => { const p = t.trim().split(/\s+/).filter(Boolean); return p.length > 24 ? `…${p.slice(-24).join(' ')}` : p.join(' ') }

/**
 * Botão de microfone: vermelho e pulsando enquanto grava. A transcrição editável fica no campo que o usa.
 * Luiz (29/11/2026): o mesmo jeito de falar em todo o Atlas. Enquanto grava, uma bolha junto do botão mostra as palavras ao vivo
 * ("OUVINDO AGORA") e como terminar; ela nunca cobre o próprio botão. `semBolha`: a tela já mostra o ao vivo do seu jeito.
 * `destaque`: o microfone principal da tela brilha e pulsa em lime, como o de começar uma obra do zero.
 */
export function Microfone({ gravando, onAlternar, className = '', en = false, semBolha = false, destaque = false }: { gravando: boolean; onAlternar: () => void; className?: string; en?: boolean; semBolha?: boolean; destaque?: boolean }) {
  const botao = useRef<HTMLButtonElement>(null)
  const [pos, setPos] = useState<{ left: number; top: number; embaixo: boolean } | null>(null)
  const voz = useSyncExternalStore(assinarVoz, estadoVoz, estadoVoz)
  // Luiz (29/11/2026): depois de parar, o "escrevendo" continua NESTA bolha (só no microfone que gravou), com as palavras já
  // ouvidas; antes ia para um aviso lá em cima, longe dos olhos, e parecia que nada tinha acontecido.
  const [gravou, setGravou] = useState(false)
  const [ouvido, setOuvido] = useState('')
  // Ajuste durante a renderização (padrão do React para estado que segue uma prop): sem efeito, sem ref.
  if (gravando && !gravou) setGravou(true)
  if (!gravando && gravou && (voz.fase === 'livre' || voz.fase === 'erro')) { setGravou(false); setOuvido('') }
  if (gravando && voz.fase === 'ouvindo' && voz.rascunho && voz.rascunho !== ouvido) setOuvido(voz.rascunho)
  const escrevendo = !gravando && gravou && (voz.fase === 'escrevendo' || voz.fase === 'preparando')
  // Guilherme (03/12/2026): a bolha tem "Fechar" (o microfone segue gravando). Fechada, ela continua contando como aberta, para o
  // aviso geral não aparecer no lugar dela; volta na próxima gravação.
  const [fechada, setFechada] = useState(false)
  if (fechada && !gravando && !escrevendo) setFechada(false)
  const ativa = (gravando || escrevendo) && !semBolha
  const mostrar = ativa && !fechada
  useLayoutEffect(() => {
    if (!ativa) return
    const medir = () => {
      const r = botao.current?.getBoundingClientRect()
      if (!r) return
      setPos(posicaoBolha(r, window.innerWidth))
    }
    medir()
    mudouBolha(1)
    window.addEventListener('resize', medir)
    window.addEventListener('scroll', medir, true)
    return () => { mudouBolha(-1); window.removeEventListener('resize', medir); window.removeEventListener('scroll', medir, true) }
  }, [ativa])
  const rascunho = voz.fase === 'ouvindo' && voz.rascunho ? fimDaFala(voz.rascunho) : ''
  return (
    <>
      <button ref={botao} type="button" className={`at-mic ${gravando ? 'at-mic--gravando' : destaque ? 'at-mic--destaque' : ''} ${className}`} aria-pressed={gravando} aria-label={en ? (gravando ? 'Stop recording' : 'Speak') : gravando ? 'Parar de gravar' : 'Falar'} onClick={onAlternar}>
        <Icone nome="microfone" />
      </button>
      {mostrar && pos && typeof document !== 'undefined' && createPortal(
        <div className={`at-mic-aovivo${pos.embaixo ? ' at-mic-aovivo--embaixo' : ''}${escrevendo ? ' at-mic-aovivo--escrevendo' : ''}`} style={{ left: pos.left, top: pos.top }} aria-live="polite">
          <button type="button" className="at-mic-aovivo__x" aria-label={en ? 'Close the notice' : 'Fechar o aviso'} onClick={() => setFechada(true)}><Icone nome="x" tamanho={14} /></button>
          {escrevendo ? (
            <>
              <span className="at-mic-aovivo__rot"><i aria-hidden="true" />{en ? '✓ AUDIO SAVED · WRITING IT DOWN' : '✓ ÁUDIO REGISTRADO · ESCREVENDO'}</span>
              {(voz.rascunho || ouvido) && <span className="at-mic-aovivo__txt">{fimDaFala(voz.rascunho || ouvido)}</span>}
              {voz.fase === 'preparando'
                ? <span className="at-mic-aovivo__fim">{en ? 'Getting the voice ready (first time only).' : `Preparando a voz do Atlas (só na primeira vez)${voz.progresso ? ` · ${voz.progresso}%` : ''}.`}</span>
                : voz.escrito && voz.escrito.total > 0 ? <BarraEscrito escrito={voz.escrito} en={en} /> : <Esperando rotulo={en ? 'Writing' : 'Escrevendo a fala'} agora={en ? 'Turning speech into text' : 'O texto já já aparece no campo'} costume={[2, 10]} />}
            </>
          ) : <>
          <span className="at-mic-aovivo__rot"><i aria-hidden="true" />{en ? 'LISTENING' : 'OUVINDO AGORA'}</span>
          <span className="at-mic-aovivo__txt">{rascunho || (en ? 'Speak freely: the text shows up as you talk.' : 'Fale à vontade: o texto vai aparecendo enquanto você fala.')}</span>
          <span className="at-mic-aovivo__fim">{en ? 'Tap the microphone again to finish.' : 'Para terminar, toque de novo no microfone.'}</span>
          </>}
        </div>,
        document.body,
      )}
    </>
  )
}
