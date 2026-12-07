// Revisão geral da obra no computador (Luiz, 07/12/2026: protótipo aprovado com a revisão permanente, "pronto para todos").
// O convite (uma vez, em obra de antes das melhorias) e a gaveta: começar, acompanhar os passos e o resultado com o conserto.
import { useEffect, useState } from 'react'
import { Botao, Icone } from '../ui'
import { fraseDoResultado, NOME_QUEM, resumoRevisao, type EstadoRevisao, type PonteRevisao } from './ponte-revisao'
import './revisao-geral.css'

export const TEXTO_CONVITE = 'Quer que os especialistas do Atlas confiram o seu sistema inteiro, do começo ao fim? Eles só olham e testam. Nada muda sem você aprovar.'

/** O estado da revisão de uma obra, relido de tempos em tempos enquanto ela roda. */
export function useRevisao(ponte: PonteRevisao | undefined, pasta: string, sondagemMs = 5000) {
  const [estado, setEstado] = useState<EstadoRevisao | null>(null)
  const ler = async () => { if (!ponte) return; try { setEstado(await ponte.estado(pasta)) } catch { /* sem a revisão neste Atlas: some da tela */ } }
  useEffect(() => {
    if (!ponte) return
    let vivo = true
    const buscar = () => { ponte.estado(pasta).then((e) => { if (vivo) setEstado(e) }, () => { /* sem a revisão neste Atlas: some da tela */ }) }
    buscar()
    const t = sondagemMs ? window.setInterval(buscar, sondagemMs) : null
    return () => { vivo = false; if (t) window.clearInterval(t) }
  }, [ponte, pasta, sondagemMs])
  return { estado, ler }
}

export function ConviteRevisao({ onFazer, onAgoraNao, indo }: { onFazer: () => void; onAgoraNao: () => void; indo: boolean }) {
  return (
    <section className="at-rg__convite" aria-label="Convite para a revisão geral">
      <span className="at-rg__cab"><span className="at-pn__acao-bola"><Icone nome="lupa" tamanho={17} /></span><span><b>Revisão geral</b><small>O Atlas ficou mais exigente desde que este sistema foi construído.</small></span></span>
      <span>{TEXTO_CONVITE}</span>
      <small>Leva de 20 a 40 minutos e usa a sua cota do Claude. Pode sair desta tela: o Atlas avisa quando terminar.</small>
      <Botao className="at-pn__btn" disabled={indo} onClick={onFazer}>Fazer a revisão geral</Botao>
      <button type="button" className="at-rg__agora-nao" disabled={indo} onClick={onAgoraNao}>Agora não</button>
    </section>
  )
}

export function GavetaRevisao({ estado: e, onFechar, onFazer, onConsertar, indo, erro }: { estado: EstadoRevisao; onFechar: () => void; onFazer: () => void; onConsertar: (ids: string[] | 'todos') => void; indo: boolean; erro?: string }) {
  const [escolhendo, setEscolhendo] = useState(false)
  const [marcados, setMarcados] = useState<string[]>([])
  const r = e.ultima
  return (
    <div className="at-pn__gaveta-fundo" onClick={onFechar}>
      <aside className="at-pn__gaveta at-rg" role="dialog" aria-modal="true" aria-label="Revisão geral" onClick={(x) => x.stopPropagation()} onKeyDown={(x) => { if (x.key === 'Escape') onFechar() }}>
        <div className="at-pn__gaveta-cab">
          <span className="at-pn__rotulo">REVISÃO GERAL</span>
          <button type="button" className="at-pn__gaveta-x" aria-label="Fechar a revisão geral" autoFocus onClick={onFechar}><Icone nome="x" tamanho={18} /></button>
        </div>
        <span className="at-rg__resumo">{resumoRevisao(e)}</span>
        {e.situacao === 'em-dia' && <span className="at-rg__nota">O sistema é o mesmo que os especialistas já conferiram. Não precisa gastar a sua cota de novo.</span>}
        {e.situacao === 'revisando' && <>
          <span className="at-rg__barra" role="progressbar" aria-label="Avanço da revisão geral" aria-valuenow={e.pct ?? 0} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${e.pct ?? 0}%` }} /></span>
          <ul className="at-rg__passos" aria-label="Passos da revisão">{(e.passos ?? []).map((p) => <li key={p.nome} data-feito={p.feito ? 'sim' : 'nao'}><Icone nome={p.feito ? 'check' : 'relogio'} tamanho={16} />{p.nome}</li>)}</ul>
          <span className="at-rg__nota">O seu sistema continua no ar, igual. A revisão só lê e testa numa cópia neste computador.</span>
        </>}
        {e.situacao === 'nunca' && <span className="at-rg__nota">{TEXTO_CONVITE} Leva de 20 a 40 minutos e usa a sua cota do Claude.</span>}
        {e.conserto && <span className="at-rg__nota">O conserto está na obra (pedido {e.conserto.pedido}). Você acompanha pelo diário e em Pedir mudança.</span>}
        {r && e.situacao !== 'revisando' && <>
          <b className="at-rg__frase">{fraseDoResultado(r)}</b>
          <div className="at-rg__lista">
            {r.achados.map((a) => (
              <div key={a.id} className="at-rg__achado">
                <span className={`at-rg__ponto at-rg__ponto--${a.classe}`} aria-hidden="true" />
                <div>
                  {escolhendo
                    ? <label className="at-rg__escolha"><input type="checkbox" checked={marcados.includes(a.id)} onChange={(x) => setMarcados((m) => x.target.checked ? [...m, a.id] : m.filter((y) => y !== a.id))} /><b>{a.titulo}</b></label>
                    : <b>{a.titulo}</b>}
                  <span className={`at-rg__tag at-rg__tag--${a.classe}`}>{a.classe === 'consertar' ? 'CONSERTAR' : 'MELHORAR'}</span>
                  <small>{a.explica} · {NOME_QUEM[a.quem]}</small>
                </div>
              </div>
            ))}
          </div>
          {r.certo.length > 0 && <div className="at-rg__certo"><span className="at-pn__rotulo">CONFERIDO E CERTO</span><span>{r.certo.join(' · ')}</span></div>}
          {r.achados.length > 0 && <div className="at-rg__acoes">
            <Botao className="at-pn__btn" disabled={indo} onClick={() => onConsertar('todos')}>Consertar tudo</Botao>
            {escolhendo
              ? <Botao variante="secundario" className="at-pn__btn" disabled={indo || marcados.length === 0} onClick={() => onConsertar(marcados)}>Consertar os escolhidos</Botao>
              : <Botao variante="secundario" className="at-pn__btn" onClick={() => setEscolhendo(true)}>Escolher o que consertar</Botao>}
          </div>}
        </>}
        {(e.situacao === 'nunca' || e.situacao === 'pronta') && <Botao className="at-pn__btn" variante={r ? 'secundario' : undefined} disabled={indo} onClick={onFazer}>Fazer a revisão geral</Botao>}
        {erro && <span className="at-rg__erro" role="alert">{erro}</span>}
      </aside>
    </div>
  )
}
