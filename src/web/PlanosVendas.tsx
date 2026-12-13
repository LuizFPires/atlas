import { useState } from 'react'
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
              <span className="v-plano-para">{t.para}</span>
              {apps > 0 && <span className="v-plano-apps"><Icone nome="brilho" tamanho={16} />{T.apps(apps)}</span>}
              <button type="button" className={`v-acao${p === 'team' ? '' : ' v-acao--contorno'}`} onClick={() => onAssinar(p, ciclo)}>{T.assinar(t.nome)} <Icone nome="seta" /></button>
            </article>
          )
        })}
      </div>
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
      <div className="v-aviso" role="note" aria-label={avisoClaude.aria}><b>{avisoClaude.titulo}.</b> {avisoClaude.texto} {T.avisoClaude}</div>
    </section>
  )
}
