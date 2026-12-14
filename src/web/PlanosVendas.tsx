import { useEffect, useState } from 'react'
import { Bolinha } from '../ui'
import { TEXTOS_VENDAS } from './textos-vendas'
import { Icone } from '../ui'
import { FaixaRepresentante } from './RepresentanteVendas'
import { APPS_ANUAL, dinheiro, mensalNoAnual, MENSAL, PLANOS, TEXTOS_PLANOS, valorAnual, type Ciclo, type IdPlano } from './planos'

/**
 * Planos na página de vendas (Luiz, 28/11/2026): sem implantação; Start, Team e Master; chave Mensal/Anual (−20%);
 * tabela comparando o que cada um faz, para o cliente entender as diferenças e querer contratar logo.
 */
export function PlanosVendas({ onAssinar, en = false, avisoClaude }: { onAssinar: (plano: IdPlano, ciclo: Ciclo) => void; en?: boolean; avisoClaude: { titulo: string; texto: string; aria: string } }) {
  const T = en ? TEXTOS_PLANOS.en : TEXTOS_PLANOS.pt
  const [ciclo, setCiclo] = useState<Ciclo>('anual')
  // Luiz (14/12/2026): os apps prontos saíram da página; quem vê "app pronto incluso" no plano abre a explicação aqui.
  const [prontos, setProntos] = useState(false)
  const celula = (v: string | boolean) => (v === true
    ? <span className="v-tab-sim" aria-label={T.sim}><Icone nome="check" tamanho={16} /></span>
    : v === false ? <span className="v-tab-nao" aria-label={T.nao}>—</span> : <span>{v}</span>)
  return (
    <section id="preco" className="v-sec v-planos" aria-labelledby="v-planos-t">
      <FaixaRepresentante en={en} />
      <div className="v-cab"><span className="v-mono">{T.mono}</span><h2 id="v-planos-t">{T.titulo}</h2><p>{T.texto}</p></div>
      <div className="v-ciclo" role="group" aria-label={`${T.mensal} / ${T.anual}`}>
        <button type="button" aria-pressed={ciclo === 'mensal'} onClick={() => setCiclo('mensal')}>{T.mensal}</button>
        <button type="button" aria-pressed={ciclo === 'anual'} onClick={() => setCiclo('anual')}>{T.anual} <span className="v-ciclo-selo">{T.selo}</span></button>
      </div>
      <p className="v-ciclo-aviso" aria-live="polite">{T.avisoCiclo[ciclo]}</p>
      <div className="v-planos-grade">
        {PLANOS.map((p) => {
          const t = T.planos[p]
          const apps = ciclo === 'anual' ? APPS_ANUAL[p] : 0
          return (
            <article key={p} className={`v-plano${p === 'team' ? ' v-plano--destaque' : ''}`} aria-label={t.nome}>
              {t.destaque && <span className="v-plano-selo">{t.destaque}</span>}
              <div className="v-plano-topo"><b className="v-plano-nome">{t.nome}</b><span className="v-plano-resumo">{t.resumo}</span></div>
              <div className="v-plano-preco">
                <span className="v-plano-valor">{dinheiro(ciclo === 'anual' ? mensalNoAnual(p) : MENSAL[p], en)}</span><small>{T.porMes}</small>
              </div>
              <span className="v-plano-ciclo">{ciclo === 'anual' ? T.cobradoAnual(dinheiro(valorAnual(p), en)) : ' '}</span>
              <ul className="v-plano-itens">{t.itens.map((x) => <li key={x}><Icone nome="check" tamanho={15} />{x}</li>)}</ul>
              {apps > 0 && <button type="button" className="v-plano-apps v-plano-apps--botao" onClick={() => setProntos(true)}><Icone nome="brilho" tamanho={16} />{T.apps(apps)}<span className="v-plano-apps-oque">{T.oQueE}</span></button>}
              <button type="button" className={`v-acao${p === 'team' ? '' : ' v-acao--contorno'}`} onClick={() => onAssinar(p, ciclo)}>{T.assinar(t.nome)} <Icone nome="seta" /></button>
            </article>
          )
        })}
      </div>
      <details className="v-recolhido">
        <summary>{T.verTudo}</summary>
      <div className="v-tabela-caixa">
        <table className="v-tabela">
          <caption>{T.tabelaTitulo}</caption>
          <thead><tr><th scope="col"><span className="v-sr">{T.tabelaTitulo}</span></th>{PLANOS.map((p) => <th key={p} scope="col">{T.planos[p].nome}<small>{T.planos[p].resumo}</small></th>)}</tr></thead>
          <tbody>
            {T.linhas.map((l) => (
              <tr key={l.item}>
                <th scope="row">{l.item}{l.ajuda && <small>{l.ajuda}</small>}</th>
                {l.valores.map((v, i) => <td key={i} data-plano={T.planos[PLANOS[i]].nome}>{celula(v)}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      </details>
      <details className="v-recolhido">
        <summary>{T.precisaClaude}</summary>
        <div className="v-aviso" role="note" aria-label={avisoClaude.aria}><b>{avisoClaude.titulo}.</b> {avisoClaude.texto} {T.avisoClaude}</div>
      </details>
      {prontos && <ModalProntos en={en} onFechar={() => setProntos(false)} />}
    </section>
  )
}

/** O que são os apps prontos (antes era uma seção da página; agora abre a partir do plano). */
function ModalProntos({ en, onFechar }: { en: boolean; onFechar: () => void }) {
  const V = en ? TEXTOS_VENDAS.en : TEXTOS_VENDAS.pt
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onFechar() }
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [onFechar])
  return (
    <div className="v-fundo" onClick={onFechar}>
      <div className="v-modal v-modal-prontos" role="dialog" aria-modal="true" aria-labelledby="v-prontos-t" onClick={(e) => e.stopPropagation()}>
        <span className="v-mono">{V.pronto.mono}</span>
        <h2 id="v-prontos-t">{V.pronto.titulo}</h2>
        <p>{V.pronto.texto}</p>
        <div className="v-prontos-lista">
          {V.prateleira.map((x) => <div key={x.segmento} className="v-pronto-mini"><Bolinha icone={x.icone} tamanho={36} /><span><b>{x.nome}</b><small>{x.txt}</small></span></div>)}
          <div className="v-pronto-mini v-pronto-mini--mais"><b>{V.prontoMais}</b></div>
        </div>
        <p className="v-pronto-aviso">{V.prontoPreco.comoChega}</p>
        <p className="v-pronto-aviso">{V.prontoPreco.gratis} {V.prontoPreco.dentro}</p>
        <button type="button" className="v-acao" onClick={onFechar} autoFocus>{V.equipe.fechar}</button>
      </div>
    </div>
  )
}
