import { useEffect, useState } from 'react'
import type { NivelEscolhido, PonteSucesso, ResumoSucesso } from './ponte-sucesso'
import './agente-sucesso.css'

const NIVEIS: { id: NivelEscolhido; nome: string; texto: string }[] = [
  { id: 'auto', nome: 'Automático', texto: 'No plano Max o Claude olha de tempos em tempos; no Pro, só quando algo parece travado.' },
  { id: 'sempre', nome: 'Olhar mais', texto: 'O Claude olha de tempos em tempos enquanto você usa. Gasta mais do seu plano.' },
  { id: 'sinais', nome: 'Só quando algo parece travado', texto: 'O Claude só entra quando há sinal de dificuldade.' },
  { id: 'certezas', nome: 'Sem gastar o Claude', texto: 'Avisa só o que o Atlas já sabe sozinho.' },
]
const quando = (em: string) => { const d = new Date(em); return Number.isNaN(d.getTime()) ? '' : d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) }

/** "O que o Atlas conferiu": o agente trabalha calado, mas nada fica escondido. E quanto ele olha, a pessoa escolhe. */
export function OQueConferiu({ ponte, onNivel }: { ponte: PonteSucesso; onNivel?: (n: NivelEscolhido) => void }) {
  const [r, setR] = useState<ResumoSucesso | null>(null)
  useEffect(() => { let vivo = true; void ponte.resumo?.().then((x) => { if (vivo) setR(x) }, () => {}); return () => { vivo = false } }, [ponte])
  if (!r) return null
  const escolher = (n: NivelEscolhido) => { void ponte.mudarNivel?.(n).then((x) => { setR(x); onNivel?.(x.nivel) }, () => {}) }
  return (
    <details className="at-agente-hist">
      <summary>O que o Atlas conferiu para você</summary>
      <span>{`Hoje o Claude olhou ${r.hoje} de até ${r.limite} vezes.`}</span>
      {r.historico.length === 0 ? <span>Nada ainda. Ele só aparece quando você pode precisar de ajuda.</span> : (
        <ul>{r.historico.map((h) => <li key={`${h.em}${h.tela}`}><span>{quando(h.em)}</span><b>{h.titulo ?? 'Olhou e estava tudo certo'}</b></li>)}</ul>
      )}
      <span role="radiogroup" aria-label="Quanto o Atlas olha" className="at-agente-hist">
        {NIVEIS.map((n) => <label key={n.id}><input type="radio" name="nivel-agente" checked={r.nivel === n.id} onChange={() => escolher(n.id)} /><span><b>{n.nome}</b><br />{n.texto}</span></label>)}
      </span>
    </details>
  )
}
