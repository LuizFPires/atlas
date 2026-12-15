import { useId, useState, useSyncExternalStore } from 'react'
import { Microfone } from './Microfone'
import { useVoz } from './voz'
import { assinarVoz, estadoVoz } from './voz-motor'
import './ui.css'

interface Props {
  rotulo: string
  obs?: string
  valor: string
  onChange: (valor: string) => void
  placeholder?: string
  ajuda?: string
  type?: 'text' | 'email'
  autoComplete?: string
  /** Como juntar o que foi falado ao que já está escrito (padrão: separa com espaço). */
  juntar?: (atual: string, falado: string) => string
  /** M31: campo da página em inglês (voz em inglês e avisos em inglês). */
  en?: boolean
  /** Luiz, 15/12/2026: false = sem microfone (cadastro curto, tela limpa). */
  falar?: boolean
}

/** Campo de texto com microfone: "tudo pode ser falado". A transcrição cai no campo e continua editável. */
export function CampoFalado({ rotulo, obs, valor, onChange, placeholder, ajuda, type = 'text', autoComplete, juntar, en = false, falar = true }: Props) {
  const id = useId()
  const { gravando, alternar, suportado } = useVoz((falado) => onChange(juntar ? juntar(valor, falado) : [valor, falado].filter(Boolean).join(' ')), en ? 'en-US' : 'pt-BR')
  // Palavras ouvidas em cinza junto do campo de quem está falando (02/12/2026), enquanto ouve e enquanto escreve.
  const voz = useSyncExternalStore(assinarVoz, estadoVoz, estadoVoz)
  // Este campo é o que gravou? (vários campos na mesma tela: o cinza só aparece no de quem falou)
  const [gravou, setGravou] = useState(false)
  if (gravando && !gravou) setGravou(true)
  else if (!gravando && gravou && voz.fase !== 'escrevendo') setGravou(false)
  const cinza = (gravando || (gravou && voz.fase === 'escrevendo')) && (voz.fase === 'ouvindo' || voz.fase === 'escrevendo') ? (voz.rascunho ?? '').trim() : ''
  return (
    <div className="at-campo">
      <label htmlFor={id} className="at-campo-rotulo">{rotulo} {obs && <span>{obs}</span>}</label>
      <div className="at-campo-linha">
        <input id={id} type={type} value={valor} placeholder={placeholder} autoComplete={autoComplete} onChange={(e) => onChange(e.target.value)} />
        {falar && <Microfone gravando={gravando} onAlternar={alternar} className="at-mic--campo" en={en} />}
      </div>
      {cinza && <span className="at-campo-cinza" aria-live="polite">{cinza}</span>}
      {falar && !suportado && <span className="at-campo-ajuda">{en ? 'This browser can’t hear your voice. Just type instead.' : 'Este navegador não escuta a sua voz. Pode digitar normalmente.'}</span>}
      {ajuda && <span className="at-campo-ajuda">{ajuda}</span>}
    </div>
  )
}
