// Luiz (22/12/2026, "um problema, um botão" aprovado): no celular aparece um aviso por vez, o mais urgente (a ordem de quem chama).
// Os outros esperam numa pílula "+N avisos esperando"; quando o primeiro se resolve, o próximo sobe sozinho.
import { useState, type ReactNode } from 'react'

export function FilaAvisos({ avisos }: { avisos: ReactNode[] }) {
  const [aberta, setAberta] = useState(false)
  const lista = avisos.filter((a) => a !== null && a !== undefined && a !== false)
  if (lista.length === 0) return null
  const resto = lista.length - 1
  return (
    <>
      {lista[0]}
      {resto > 0 && !aberta && (
        <button type="button" className="cel-mais-avisos" onClick={() => setAberta(true)}><i aria-hidden="true" />+{resto} {resto === 1 ? 'aviso esperando' : 'avisos esperando'}</button>
      )}
      {aberta && lista.slice(1)}
    </>
  )
}

export const temAvisos = (avisos: ReactNode[]) => avisos.some((a) => a !== null && a !== undefined && a !== false)
