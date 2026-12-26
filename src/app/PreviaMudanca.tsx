// Prévia de uma mudança (antes e depois): o print do sistema de verdade (ParReal) ou as telas desenhadas (ParPrevia), com tela
// cheia. Saiu do PosObra (10/12/2026) para a lista de pedidos usar a mesma prévia.
import { type ReactNode, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { textoDaObra } from './ponte-cota'
import { type PreviaReal, type TelaPrevia, imagemDaPrevia } from './ponte-posobra'
import { SANDBOX_PREVIEW, montarSrcDoc } from './ponte-prototipo'
import './posobra.css'

/** Prévia REAL: o print do sistema como está e como vai ficar; abre sozinha em tela cheia, e tocar abre de novo. */
export function ParReal({ real, acoes }: { real: PreviaReal; acoes?: ReactNode }) {
  const [cheia, setCheia] = useState<Lado | null>('depois')
  const antes = imagemDaPrevia(real.antes)
  const depois = imagemDaPrevia(real.depois)
  const cls = `at-pos__previa-print at-pos__previa-print--${real.celular ? 'celular' : 'computador'}`
  const quadro = (qual: Lado, src: string | null, rotulo: string) => (
    src
      ? <button type="button" className={cls} onClick={() => setCheia(qual)} aria-label={`${rotulo}: ver em tela cheia`}><img src={src} alt={rotulo} /></button>
      : <div className={`${cls} at-pos__previa-nova`}>Não consegui mostrar este print.</div>
  )
  return (
    <>
      {real.resumo && <p className="at-pos__previa-resumo">{textoDaObra(real.resumo, 300)}</p>}
      <div className="at-pos__previa-par at-pos__previa-par--real">
        <figure><figcaption>Como está hoje</figcaption>{quadro('antes', antes, 'Seu sistema como está hoje')}</figure>
        <span className="at-pos__previa-seta" aria-hidden="true">→</span>
        <figure><figcaption>Como vai ficar</figcaption>{quadro('depois', depois, 'Seu sistema como vai ficar')}</figure>
      </div>
      {cheia && <TelaCheia nome="Seu sistema" aparelho={real.celular ? 'celular' : 'computador'} docs={{ antes: antes ? { doc: antes, img: true } : null, depois: { doc: depois, img: true } }} inicial={cheia} acoes={acoes} onFechar={() => setCheia(null)} />}
    </>
  )
}

/** Tamanho de verdade de cada aparelho: o desenho é aberto nessa largura e só depois reduzido para caber (nada fica cortado). */
const TAMANHO = { celular: { l: 390, a: 844 }, computador: { l: 1280, a: 800 } } as const

/** Escala para caber num quadro: pela largura (cartão) ou pela largura e pela altura (tela cheia). */
function useEscala(l: number, a: number, porAltura: boolean, inicial: number, chave: unknown = null) {
  const ref = useRef<HTMLDivElement>(null)
  const [escala, setEscala] = useState(inicial)
  useEffect(() => {
    const el = ref.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const medir = () => { const w = el.clientWidth; const h = el.clientHeight; if (w > 0) setEscala(Math.min(1, w / l, porAltura && h > 0 ? h / a : 1)) }
    medir()
    const o = new ResizeObserver(medir)
    o.observe(el)
    return () => o.disconnect()
  }, [l, a, porAltura, chave])
  return { ref, escala }
}

/** A tela inteira, do jeito que vai aparecer no aparelho, reduzida para caber no cartão (iframe sem script, CSP fechada). */
function TelaEmEscala({ srcDoc, aparelho, titulo, onAbrir }: { srcDoc: string; aparelho: 'celular' | 'computador'; titulo: string; onAbrir: () => void }) {
  const { l, a } = TAMANHO[aparelho]
  const { ref, escala } = useEscala(l, a, false, aparelho === 'celular' ? 0.62 : 0.4)
  return (
    <div ref={ref} className={`at-pos__tela at-pos__tela--${aparelho}`} style={{ height: Math.round(a * escala) }}>
      <iframe title={titulo} sandbox={SANDBOX_PREVIEW} srcDoc={srcDoc} referrerPolicy="no-referrer" tabIndex={-1}
        style={{ width: `${l}px`, height: `${a}px`, transform: `scale(${escala})`, transformOrigin: '0 0' }} />
      <button type="button" className="at-pos__tela-ver" onClick={onAbrir} aria-label={`Ver em tela cheia: ${titulo}`}><span>Ver em tela cheia</span></button>
    </div>
  )
}

type Lado = 'antes' | 'depois'
/** Protótipo B (Luiz, 25/12/2026): na tela cheia, por padrão, como está e como vai ficar lado a lado. */
type Vista = Lado | 'ambos'

/** Tela cheia (Luiz, 07/12/2026): a tela web ou do celular ocupa a janela, do jeito que o cliente vai ver. Computador: a
 *  largura toda da janela, com rolagem. Celular: o aparelho em pé, do maior tamanho que cabe. Decide dali mesmo. */
function TelaCheia({ nome, aparelho, docs, inicial, acoes, onFechar }: { nome: string; aparelho: 'celular' | 'computador'; docs: Record<Lado, { doc: string | null; img?: boolean } | null>; inicial: Lado; acoes?: ReactNode; onFechar: () => void }) {
  const [lado, setLado] = useState<Vista>(docs.antes?.doc && docs.depois?.doc ? 'ambos' : docs[inicial]?.doc ? inicial : 'depois')
  const { l, a } = TAMANHO[aparelho]
  const { ref, escala } = useEscala(l, a, true, 0.8, lado)
  useEffect(() => {
    const fechar = (e: KeyboardEvent) => { if (e.key === 'Escape') onFechar() }
    window.addEventListener('keydown', fechar)
    return () => window.removeEventListener('keydown', fechar)
  }, [onFechar])
  // Luiz (26/12/2026 09h00, FIO): "como está" só com a FOTO do sistema. O desenho de antes é um desenho, e a tela diz isso.
  const foto = docs.antes?.img === true
  const desenhar = (qual: Lado) => {
    const atual = docs[qual]
    const titulo = `${nome} · ${qual === 'antes' ? (foto ? 'como está' : 'desenho anterior') : 'como vai ficar'} (tela cheia)`
    return !atual?.doc ? <p className="at-pos__cheia-vazio">Não consegui mostrar esta tela.</p>
    : atual.img ? <img className={`at-pos__cheia-img at-pos__cheia-img--${aparelho}`} src={atual.doc} alt={titulo} />
      : aparelho === 'computador'
        ? <iframe className="at-pos__cheia-web" title={titulo} sandbox={SANDBOX_PREVIEW} srcDoc={atual.doc} referrerPolicy="no-referrer" />
        : <div className="at-pos__cheia-cel" style={{ width: Math.round(l * escala), height: Math.round(a * escala) }}>
            <iframe title={titulo} sandbox={SANDBOX_PREVIEW} srcDoc={atual.doc} referrerPolicy="no-referrer" style={{ width: `${l}px`, height: `${a}px`, transform: `scale(${escala})`, transformOrigin: '0 0' }} />
          </div>
  }
  const conteudo = lado === 'ambos'
    ? (
      <div className="at-pos__cheia-ambos">
        <figure ref={ref}><figcaption>{foto ? 'Como está' : 'Desenho anterior'}</figcaption>{desenhar('antes')}</figure>
        <figure><figcaption className="at-pos__cheia-depois">Como vai ficar</figcaption>{desenhar('depois')}</figure>
      </div>
    )
    : desenhar(lado)
  return createPortal(
    <div className="at-pos__cheia" role="dialog" aria-modal="true" aria-label={`${nome} em tela cheia`}>
      <div className="at-pos__cheia-topo">
        <span className="at-pos__plano-rot">{aparelho === 'celular' ? 'NO CELULAR' : 'NO COMPUTADOR'} · {nome.toUpperCase()}</span>
        {docs.antes?.doc && (
          <div role="tablist" aria-label="Qual versão" className="at-pos__cheia-abas">
            {(['ambos', 'antes', 'depois'] as const).map((x) => <button key={x} type="button" role="tab" aria-selected={lado === x} className={lado === x ? 'at-pos__cheia-aba at-pos__cheia-aba--sel' : 'at-pos__cheia-aba'} onClick={() => setLado(x)}>{x === 'ambos' ? 'Lado a lado' : x === 'antes' ? (foto ? 'Como está' : 'Desenho anterior') : 'Como vai ficar'}</button>)}
          </div>
        )}
        <button type="button" className="at-pos__nao" onClick={onFechar}>Fechar</button>
      </div>
      <div ref={lado === 'ambos' ? undefined : ref} className={`at-pos__cheia-palco at-pos__cheia-palco--${aparelho}`}>{conteudo}</div>
      {acoes && <div className="at-pos__cheia-pe" onClick={(e) => { if ((e.target as HTMLElement).closest('button')) onFechar() }}>{acoes}</div>}
    </div>,
    document.body,
  )
}

/** Uma tela da prévia: como está e como vai ficar. Tela nova aparece sozinha. A primeira abre sozinha em tela cheia. */
/** Luiz (25/12/2026 17h01, FIO): tela com o antes igual ao depois não muda; não se mostra "como está × como vai ficar" igualzinhos. */
const igual = (a: string | null, b: string) => a !== null && a.replace(/\s+/g, ' ').trim() === b.replace(/\s+/g, ' ').trim()
export const telasQueMudam = <T extends Pick<TelaPrevia, 'antes' | 'depois'>>(telas: readonly T[]): T[] => telas.filter((t) => !igual(t.antes, t.depois))

export function ParPrevia({ tela, abrirSozinha = false, acoes }: { tela: TelaPrevia; abrirSozinha?: boolean; acoes?: ReactNode }) {
  const [cheia, setCheia] = useState<Lado | null>(abrirSozinha ? 'depois' : null)
  const antes = tela.antes ? montarSrcDoc(tela.antes) : null
  const depois = tela.depois ? montarSrcDoc(tela.depois) : null
  const nova = tela.antes === null
  const semEspaco = <div className={`at-pos__tela at-pos__tela--${tela.aparelho} at-pos__previa-nova`}>Tela grande demais para mostrar aqui.</div>
  return (
    <>
    {!nova && <p className="at-pos__previa-nota">O “desenho anterior” é o protótipo; não é foto do seu sistema. Para ver as telas de hoje, abra “Usar o sistema”.</p>}
    <div className={`at-pos__previa-par at-pos__previa-par--${tela.aparelho}${nova ? ' at-pos__previa-par--nova' : ''}`}>
      {!nova && (
        <>
          <figure><figcaption>Desenho anterior</figcaption>{antes ? <TelaEmEscala srcDoc={antes} aparelho={tela.aparelho} titulo={`${tela.nome} · desenho anterior`} onAbrir={() => setCheia('antes')} /> : semEspaco}</figure>
          <span className="at-pos__previa-seta" aria-hidden="true">→</span>
        </>
      )}
      <figure><figcaption><>Como vai ficar · <b>{tela.nome}</b></></figcaption>{depois ? <TelaEmEscala srcDoc={depois} aparelho={tela.aparelho} titulo={`${tela.nome} · como vai ficar`} onAbrir={() => setCheia('depois')} /> : semEspaco}</figure>
      {cheia && <TelaCheia nome={tela.nome} aparelho={tela.aparelho} docs={{ antes: antes ? { doc: antes } : null, depois: { doc: depois } }} inicial={cheia} acoes={acoes} onFechar={() => setCheia(null)} />}
    </div>
    </>
  )
}
