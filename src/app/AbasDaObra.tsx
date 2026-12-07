import { Icone } from '../ui'
import './abas-da-obra.css'

// Tudo de uma obra mora dentro dela (Milestone 37, Luiz em 23/11/2026): volta ao Canteiro e as partes da obra. O nome da obra
// já é o título de cada parte (painel, protótipo), então aqui não se repete.
export type ParteDaObra = 'obra' | 'cronograma' | 'desempenho' | 'prototipo' | 'testar' | 'posobra' | 'usar'
// Opção A (Luiz, 07/12/2026, 06h41): 4 abas em vez de 7. Cronograma e Desempenho moram na Obra (pelo diário, embaixo do prédio);
// Testar a ideia mora no Protótipo. Os nomes "Pedir mudança" e "Usar o sistema" continuam: são os que os textos do Atlas citam.
const PARTES: { id: ParteDaObra; nome: string }[] = [
  { id: 'obra', nome: 'Obra' },
  { id: 'prototipo', nome: 'Protótipo' },
  { id: 'posobra', nome: 'Pedir mudança' },
  { id: 'usar', nome: 'Usar o sistema' }, // U1UsarSistema (Luiz, 28/11/2026): existe desde o início da obra; o pontinho fica verde quando está no ar
]
/** A aba acesa de cada parte: as que não são aba acendem a aba onde moram. */
const MAE: Record<ParteDaObra, ParteDaObra> = { obra: 'obra', cronograma: 'obra', desempenho: 'obra', prototipo: 'prototipo', testar: 'prototipo', posobra: 'posobra', usar: 'usar' }

export function AbasDaObra({ nome, atual, onIr, onCanteiro, so, comUsar = false }: { nome: string; atual: ParteDaObra; onIr: (p: ParteDaObra) => void; onCanteiro: () => void; so?: 'abas'; comUsar?: boolean }) {
  const abas = (
    <div className="at-abobra__abas" role="tablist" aria-label={`Partes da obra ${nome}`}>
      {PARTES.map((p) => (
        <button key={p.id} type="button" role="tab" aria-selected={p.id === MAE[atual]} className={`at-abobra__aba${p.id === MAE[atual] ? ' at-abobra__aba--on' : ''}`} onClick={() => { if (p.id !== atual) onIr(p.id) }}>{p.id === 'usar' && <span className={`at-abobra__pto${comUsar ? '' : ' at-abobra__pto--off'}`} aria-hidden="true" />}{p.nome}</button>
      ))}
    </div>
  )
  if (so === 'abas') return abas // M50: dentro da linha do título do Painel
  return (
    <div className="at-abobra">
      <button type="button" className="at-abobra__voltar" onClick={onCanteiro}><Icone nome="seta-esquerda" tamanho={14} />Canteiro de obras</button>
      <div className="at-abobra__linha">
        {abas}
      </div>
    </div>
  )
}
