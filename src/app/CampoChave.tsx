// O campo de colar uma chave, igual em todas as telas (Luiz, 26/12/2026 21h40): vazio, sem exemplo, escondido, e com o botão "Colar",
// que troca o que estava no campo (nunca emenda duas colagens) e diz quando não há texto copiado.
import { useState, type InputHTMLAttributes } from 'react'
import './campo-chave.css'

export interface PonteArea { ler(): Promise<{ texto: string } | { vazio: 'nada' | 'imagem' }> }
const pontePadrao = (): PonteArea | undefined => (window as unknown as { atlasDesktop?: { area?: PonteArea } }).atlasDesktop?.area

export function CampoChave({ valor, onMudar, area = pontePadrao(), ...resto }: { valor: string; onMudar: (v: string) => void; area?: PonteArea } & Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type' | 'placeholder'>) {
  const [aviso, setAviso] = useState('')
  const colar = async () => {
    setAviso('')
    const r = await area!.ler().catch(() => ({ vazio: 'nada' as const }))
    if ('texto' in r) onMudar(r.texto.trim())
    else setAviso(r.vazio === 'imagem' ? 'O que está copiado é uma imagem (um print), e não a chave. Copie a chave no site e toque em Colar de novo.' : 'Não há nada copiado ainda. Copie a chave no site e toque em Colar de novo.')
  }
  return (
    <div className="at-chave">
      <input {...resto} type="password" autoComplete="off" spellCheck={false} value={valor} onChange={(e) => { setAviso(''); onMudar(e.target.value) }} />
      {area && <button type="button" className="at-chave__colar" disabled={resto.disabled} onClick={() => void colar()}>Colar a chave copiada</button>}
      {aviso && <span className="at-chave__aviso" role="status">{aviso}</span>}
    </div>
  )
}
