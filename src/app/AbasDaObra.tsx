import { useLayoutEffect, useRef, useState } from 'react'
import { Icone } from '../ui'
import { abasNoCentroBatem } from './abas-centro'
import './abas-da-obra.css'

// Tudo de uma obra mora dentro dela (Milestone 37, Luiz em 23/11/2026): volta ao Canteiro e as partes da obra. O nome da obra
// já é o título de cada parte (painel, protótipo), então aqui não se repete.
export type ParteDaObra = 'obra' | 'cronograma' | 'desempenho' | 'prototipo' | 'testar' | 'posobra' | 'usar'
// Opção A (Luiz, 07/12/2026, 06h41): 4 abas em vez de 7. Cronograma e Desempenho moram na Obra (pelo diário, embaixo do prédio);
// Testar a ideia mora no Protótipo. Os nomes "Pedir mudança" e "Usar o sistema" continuam: são os que os textos do Atlas citam.
const PARTES: { id: ParteDaObra; nome: string }[] = [
  { id: 'obra', nome: 'Obra' },
  { id: 'prototipo', nome: 'Protótipo' },
  { id: 'usar', nome: 'Usar o sistema' }, // U1UsarSistema (Luiz, 28/11/2026): existe desde o início da obra; o pontinho fica verde quando está no ar
]
/** A aba acesa de cada parte: as que não são aba acendem a aba onde moram. */
// Luiz, 18/12/2026: "Pedir mudança" virou o microfone do topo do painel; quem está nela vê a aba Obra acesa.
const MAE: Record<ParteDaObra, ParteDaObra> = { obra: 'obra', cronograma: 'obra', desempenho: 'obra', prototipo: 'prototipo', testar: 'prototipo', posobra: 'obra', usar: 'usar' }

export function AbasDaObra({ nome, atual, onIr, onCanteiro, so, comUsar = false, pronta = false }: { nome: string; atual: ParteDaObra; onIr: (p: ParteDaObra) => void; onCanteiro: () => void; so?: 'abas'; comUsar?: boolean; /** A obra chegou a 100%. */ pronta?: boolean }) {
  // Luiz, 18/12/2026 12h18 (opção 1): antes dos 100% a aba "Usar o sistema" era só uma tela de espera. Ela aparece com a obra pronta,
  // com o sistema já no ar (publicado antes) ou quando a pessoa já está nela.
  const partes = PARTES.filter((p) => p.id !== 'usar' || pronta || comUsar || atual === 'usar')
  // Luiz, 20/12/2026: "um botão atrás do outro" — no centro só quando há espaço; senão, na fila antes da barra (abas-centro.ts).
  const ref = useRef<HTMLDivElement>(null)
  const [naFila, setNaFila] = useState(false)
  useLayoutEffect(() => {
    const el = ref.current
    const pai = el?.parentElement
    if (!el || !pai || typeof ResizeObserver === 'undefined') return
    const conferir = () => {
      const topo = pai.getBoundingClientRect()
      const alt = el.getBoundingClientRect().height
      const meioV = (topo.top + topo.bottom) / 2
      const outros = [...pai.children].filter((c) => c !== el).map((c) => c.getBoundingClientRect())
      setNaFila(abasNoCentroBatem(topo, el.getBoundingClientRect().width, outros, meioV - alt / 2, meioV + alt / 2))
    }
    conferir()
    const ro = new ResizeObserver(conferir)
    ro.observe(pai)
    for (const c of pai.children) ro.observe(c)
    return () => ro.disconnect()
  }, [])
  const abas = (
    <div ref={ref} className={`at-abobra__abas${naFila ? ' at-abobra__abas--fila' : ''}`} role="tablist" aria-label={`Partes da obra ${nome}`}>
      {partes.map((p) => (
        <button key={p.id} type="button" role="tab" aria-selected={p.id === MAE[atual]} className={`at-abobra__aba${p.id === MAE[atual] ? ' at-abobra__aba--on' : ''}`} onClick={() => { if (p.id !== atual) onIr(p.id) }}>{p.id === 'usar' && <span className={`at-abobra__pto${comUsar ? '' : ' at-abobra__pto--off'}`} aria-hidden="true" />}{p.nome}</button>
      ))}
    </div>
  )
  if (so === 'abas') return abas // M50: dentro da linha do título do Painel
  return (
    <div className="at-abobra">
      {/* Luiz, 18/12/2026 19h40: o mesmo topo da Obra e do Protótipo (voltar + nome), para as abas ficarem sempre no mesmo lugar. */}
      <div className="at-abobra__tit">
        <button type="button" className="at-abobra__voltar" onClick={onCanteiro}><Icone nome="seta-esquerda" tamanho={14} />Canteiro de obras</button>
        <span className="at-abobra__nome" aria-hidden="true">{nome}</span>
      </div>
      <div className="at-abobra__linha">
        {abas}
      </div>
    </div>
  )
}
