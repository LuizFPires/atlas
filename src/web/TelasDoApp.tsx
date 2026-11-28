// Telas de um app pronto na página de vendas (Luiz, 28/11/2026): umas 6 por app, uma por vez, setinhas para os lados.
// Sem telas (o app ainda está sendo construído): não mostra nada.
import { useState } from 'react'
import { Icone } from '../ui'

export function TelasDoApp({ nome, telas, en = false }: { nome: string; telas: string[]; en?: boolean }) {
  const [i, setI] = useState(0)
  if (telas.length === 0) return null
  const ir = (d: number) => setI((v) => (v + d + telas.length) % telas.length)
  return (
    <div className="v-telas">
      <button type="button" className="v-telas-seta" onClick={() => ir(-1)} aria-label={en ? `Previous screen of ${nome}` : `Tela anterior de ${nome}`}><Icone nome="seta-esquerda" /></button>
      <figure className="v-telas-quadro">
        <img src={telas[i]} alt={en ? `${nome}: screen ${i + 1}` : `${nome}: tela ${i + 1}`} width={240} height={416} loading="lazy" decoding="async" />
        <figcaption>{en ? `${i + 1} of ${telas.length}` : `${i + 1} de ${telas.length}`}</figcaption>
      </figure>
      <button type="button" className="v-telas-seta" onClick={() => ir(1)} aria-label={en ? `Next screen of ${nome}` : `Próxima tela de ${nome}`}><Icone nome="seta" /></button>
    </div>
  )
}
