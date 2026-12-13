// Perfis no aplicativo (Luiz, 13/12/2026): dentro do app do celular os painéis do representante e do administrador usam a
// barra de baixo (como o resto do app), com as abas mais usadas e "Mais" para as outras.
import { useState } from 'react'
import { Icone, type NomeIcone } from '../ui/Icone'

export interface ItemDoMenu<A extends string> { id: A; nome: string; icone: NomeIcone }

export function MenuDeBaixo<A extends string>({ rotulo, itens, principais, aba, onAba }: { rotulo: string; itens: ReadonlyArray<ItemDoMenu<A>>; principais: readonly A[]; aba: A; onAba: (a: A) => void }) {
  const [mais, setMais] = useState(false)
  const frente = principais.map((id) => itens.find((i) => i.id === id)).filter((i): i is ItemDoMenu<A> => !!i)
  const resto = itens.filter((i) => !principais.includes(i.id))
  const noResto = resto.some((i) => i.id === aba)
  return (
    <>
      <nav aria-label={rotulo} className="app-baixo">
        {frente.map((i) => (
          <button key={i.id} type="button" aria-current={aba === i.id ? 'page' : undefined} onClick={() => { setMais(false); onAba(i.id) }}><Icone nome={i.icone} tamanho={22} /><span>{i.nome}</span></button>
        ))}
        {resto.length > 0 && <button type="button" aria-current={noResto ? 'page' : undefined} aria-expanded={mais} onClick={() => setMais(!mais)}><Icone nome="pontos" tamanho={22} /><span>Mais</span></button>}
      </nav>
      {mais && (
        <div className="app-folha-fundo" onClick={() => setMais(false)}>
          <div role="dialog" aria-modal="true" aria-label="Mais" className="app-folha" onClick={(e) => e.stopPropagation()}>
            <span className="app-folha-puxa" aria-hidden="true" />
            {resto.map((i) => (
              <button key={i.id} type="button" className={`app-folha-item ${aba === i.id ? 'app-folha-item--on' : ''}`} onClick={() => { setMais(false); onAba(i.id) }}><Icone nome={i.icone} tamanho={20} /><span>{i.nome}</span></button>
            ))}
          </div>
        </div>
      )}
    </>
  )
}
