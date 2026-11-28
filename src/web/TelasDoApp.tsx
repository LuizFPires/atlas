// Vitrine dos apps prontos na página de vendas — opção B escolhida pelo Luiz (28/11/2026, prototipo/prateleira/OpcaoB.dc.html):
// ramos agrupados de um lado; do outro, o app do ramo escolhido com as telas LADO A LADO num carrossel (arrasta com o dedo
// ou passa pelas setinhas). Ramo sem telas ainda: avisa que chegam em breve. O preço só aparece dentro do Atlas.
import { useRef, useState } from 'react'
import { Icone } from '../ui'
import { GRUPOS_PRONTO, ROTULO_FORMATO, type ItemPronto, type SegmentoPronto, type TelaPronto } from './conteudo'

const PASSO = 256 // largura de uma tela + espaço

export function VitrineProntos({ itens, telas, en = false, verPlanos }: { itens: ItemPronto[]; telas: Record<SegmentoPronto, TelaPronto[]>; en?: boolean; verPlanos?: string }) {
  const [sel, setSel] = useState<SegmentoPronto | null>(itens[0]?.segmento ?? null)
  const fila = useRef<HTMLDivElement>(null)
  const atual = itens.find((x) => x.segmento === sel) ?? itens[0]
  if (!atual) return null
  const lista = telas[atual.segmento] ?? []
  const rolar = (d: number) => fila.current?.scrollBy?.({ left: d * PASSO, behavior: 'smooth' })
  const escolher = (s: SegmentoPronto) => { setSel(s); fila.current?.scrollTo?.({ left: 0 }) }

  return (
    <div className="v-vitrine">
      <nav className="v-vitrine-ramos" aria-label={en ? 'Industries' : 'Ramos'}>
        {GRUPOS_PRONTO.filter((g) => itens.some((x) => x.grupo === g.id)).map((g) => (
          <div key={g.id} className="v-vitrine-grupo">
            <span className="v-vitrine-grupo-nome">{(en ? g.en : g.pt).toLocaleUpperCase(en ? 'en-US' : 'pt-BR')}</span>
            {itens.filter((x) => x.grupo === g.id).map((x) => (
              <button key={x.segmento} type="button" className="v-vitrine-ramo" aria-current={x.segmento === atual.segmento ? 'true' : undefined} onClick={() => escolher(x.segmento)}>{x.nome}</button>
            ))}
          </div>
        ))}
      </nav>
      <section className="v-vitrine-app">
        <div className="v-vitrine-topo">
          <h3>{atual.nome}</h3>
          <span className="v-pronto-formato">{ROTULO_FORMATO[en ? 'en' : 'pt'][atual.formato]}</span>
        </div>
        <p>{atual.txt}</p>
        {lista.length > 0 ? (
          <>
            <div className="v-vitrine-barra">
              <span>{en ? 'Swipe sideways or use the arrows to see every screen.' : 'Arraste para o lado ou use as setinhas para ver todas as telas.'}</span>
              <div className="v-vitrine-setas">
                <button type="button" className="v-telas-seta" onClick={() => rolar(-1)} aria-label={en ? 'Previous screens' : 'Telas anteriores'}><Icone nome="seta-esquerda" /></button>
                <button type="button" className="v-telas-seta" onClick={() => rolar(1)} aria-label={en ? 'Next screens' : 'Próximas telas'}><Icone nome="seta" /></button>
              </div>
            </div>
            <div className="v-vitrine-fila" ref={fila}>
              {lista.map((t, i) => (
                <figure key={t.src} className="v-vitrine-tela">
                  <img src={t.src} alt={en ? `${atual.nome}: screen ${i + 1}, ${t.nome}` : `${atual.nome}: tela ${i + 1}, ${t.nome}`} width={240} height={416} loading="lazy" decoding="async" />
                  <figcaption>{t.nome}</figcaption>
                </figure>
              ))}
            </div>
          </>
        ) : (
          <p className="v-vitrine-breve">{en ? 'This app’s screens are coming soon.' : 'As telas deste app chegam em breve.'}</p>
        )}
        {verPlanos && <a className="v-acao v-acao--pequeno v-vitrine-planos" href="#preco">{verPlanos} <Icone nome="seta" /></a>}
      </section>
    </div>
  )
}
