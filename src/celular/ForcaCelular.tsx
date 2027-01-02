import { createContext, useContext, useState } from 'react'
import { Icone } from '../ui'
import { Alca } from './Alca'
import { linkDoCelular } from './forca-link'
import type { MomentoCelular } from '../app/celular-remoto'
import type { Idioma } from '../i18n/idioma'

/** Abre o Força total de qualquer tela do app (null: fora do app do dono). */
export const ContextoForcaCelular = createContext<((obraId?: string | null) => void) | null>(null)

/** O raio no alto de cada tela (Luiz, 02/01/2027: "em qualquer momento da criação"). */
export function RaioForca({ comNome = false }: { comNome?: boolean }) {
  const abrir = useContext(ContextoForcaCelular)
  return abrir ? <button type="button" className={comNome ? 'cel-raio cel-raio--nome' : 'cel-raio'} aria-label="Força total: abrir o Claude direto" onClick={() => abrir()}><Icone nome="raio" />{comNome && <span>Força total</span>}</button> : <span style={{ width: 44 }} />
}

/** Dentro da conversa com o Claude: discreto; com 3 consertos sem resolver (ou com o Claude já na obra), vira botão. */
export function LinkForca({ forca, obraId }: { forca?: MomentoCelular['forca']; obraId?: string | null }) {
  const noContexto = useContext(ContextoForcaCelular)
  if (!noContexto) return null
  const abrir = () => noContexto(obraId)
  if (forca?.aberta) return <button type="button" className="cel-botao cel-botao--sec" onClick={abrir}>O Claude direto está com a obra: ver</button>
  if ((forca?.tentativas ?? 0) >= 3) return <button type="button" className="cel-botao cel-botao--sec" onClick={abrir}>Já tentei {forca!.tentativas} vezes. Usar o Força total</button>
  return <button type="button" className="cel-link cel-link--centro cel-forca__discreto" onClick={abrir}>Não resolveu? Força total: abrir o Claude</button>
}

export function FolhaForca({ nome, tela, momento, idioma, pedir, onFechar }: { nome: string; tela: string; momento?: MomentoCelular | null; idioma: Idioma; pedir: ((dados: Record<string, unknown>) => Promise<unknown>) | null; onFechar: () => void }) {
  const forca = momento?.forca ?? null
  const noCodigo = !!(forca?.repo && forca.fase === 'construcao' && pedir)
  const [fazendo, setFazendo] = useState(false)
  const [recado, setRecado] = useState('')
  const [erro, setErro] = useState('')
  const mandar = async (acao: 'forca_abriu' | 'forca_voltou' | 'forca_nao', dito: string) => {
    if (!pedir || fazendo) return
    setFazendo(true); setErro('')
    try { await pedir({ acao }); setRecado(dito) } catch (e) { setErro(e instanceof Error ? e.message : 'Não deu para mandar agora.') } finally { setFazendo(false) }
  }
  const link = linkDoCelular({ nome, tela, idioma, historico: momento?.ajuda ?? [], tentativas: forca?.tentativas ?? 0, repo: noCodigo ? forca!.repo : null })
  const abrirAgora = (rotulo: string, classe: string) => <a className={`${classe} cel-forca__abrir`} href={link} target="_blank" rel="noopener noreferrer" onClick={() => { if (noCodigo && !forca?.aberta) void mandar('forca_abriu', 'O Claude abriu com a mensagem pronta: é só enviar. A obra fica em pausa enquanto ele trabalha.') }}>{rotulo}</a>
  // Fica por cima de qualquer tela, fora do <main className="cel">: sem este embrulho as cores do app não chegam aqui.
  return (
    <div className="cel" style={{ display: 'contents' }}><div className="cel-folha" role="dialog" aria-label="Força total">
      <div className="cel-folha__fundo" onClick={onFechar} />
      <div className="cel-folha__in cel-folha__in--curta">
        <Alca onFechar={onFechar} />
        <div className="cel-folha__topo"><span className="cel-forte cel-forca__tit"><Icone nome="raio" /> Força total</span><button type="button" className="cel-voltar" aria-label="Fechar" onClick={onFechar}>✕</button></div>
        {forca?.aberta && !recado ? <>
          <p className="cel-texto">O Claude direto está com esta obra, e ela está em pausa. Quando ele terminar, toque aqui embaixo.</p>
          <button type="button" className="cel-botao" disabled={fazendo} onClick={() => void mandar('forca_voltou', 'Recebido. O Atlas vai conferir tudo o que o Claude mudou antes de colocar no ar. Acompanhe pela obra.')}>Já resolveu: conferir agora</button>
          {abrirAgora('Abrir o Claude de novo', 'cel-link cel-link--centro')}
          <button type="button" className="cel-link cel-link--centro" disabled={fazendo} onClick={() => void mandar('forca_nao', 'Tudo bem. A obra voltou para o Atlas.')}>Não resolveu, voltar para o Atlas</button>
        </> : <>
          <p className="cel-texto">{noCodigo ? 'O aplicativo do Claude abre na sua conta, já com a sua obra e o que aconteceu. A obra fica em pausa enquanto ele trabalha.' : 'O aplicativo do Claude abre na sua conta, já sabendo em que passo você está. Ele te leva até destravar. Depois é só voltar aqui.'}</p>
          {!recado && <p className="cel-sub">É o recurso máximo. Tente primeiro pelo Claude aqui do Atlas. Se não resolver, ou se você preferir, use agora.</p>}
          {abrirAgora('Abrir o Claude com força total', 'cel-botao')}
        </>}
        {recado && <p role="status" className="cel-sub">{recado}</p>}
        {erro && <p role="alert" className="cel-sub cel-erro">{erro}</p>}
      </div>
    </div></div>
  )
}
