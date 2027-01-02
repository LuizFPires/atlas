import { useCallback, useEffect, useState, type MouseEvent } from 'react'
import { createPortal } from 'react-dom'
import { Icone } from '../ui'
import { textoDaTrava } from './explicar-trava'
import type { Turno } from './ponte-ajuda'
import { SEM_FORCA, type EstadoForca, type PonteForca, type VoltaDaForca } from './ponte-forca'
import './forca-total.css'

export interface UsoDaForca {
  forca: PonteForca
  /** Sem obra (ativando, criando conta): null. */
  pasta: string | null
  /** Em que tela a pessoa está, com as palavras dela ("criar as contas"). */
  tela: string
  historico: () => Turno[]
  /** O Claude terminou: o Atlas confere (obra) ou mostra as telas novas (protótipo). Devolve o recado. */
  onVoltou: (v: VoltaDaForca) => Promise<string>
  /** "Baixar o Claude": a página oficial, aberta pelo Atlas. */
  onBaixar: () => void
}

/** Lê e guarda o estado do Força total da obra da tela. */
export function useForca(forca: PonteForca | undefined, pasta: string | null) {
  const [lido, setLido] = useState<{ de: string | null; e: EstadoForca } | null>(null)
  useEffect(() => {
    if (!forca) return
    let vivo = true
    void forca.estado(pasta).then((e) => { if (vivo) setLido({ de: pasta, e }) }, () => {})
    return () => { vivo = false }
  }, [forca, pasta])
  const mudar = useCallback((e: EstadoForca) => setLido({ de: pasta, e }), [pasta])
  return [lido && lido.de === pasta ? lido.e : SEM_FORCA, mudar] as const
}

const EXPLICA = {
  conversa: 'O Claude abre no seu computador, na sua conta, já sabendo em que passo você está. Ele te leva passo a passo até destravar. Depois é só voltar aqui e continuar.',
  prototipo: 'O Claude abre no seu computador, na sua conta, já com as telas do seu protótipo. Vocês ajustam juntos até você gostar. A versão de agora fica guardada.',
  construcao: 'O Claude abre no seu computador, na sua conta, já sabendo o que aconteceu e o que o Atlas tentou. A obra fica em pausa enquanto ele trabalha.',
}
const DEPOIS = {
  conversa: '',
  prototipo: 'Quando terminar, volte aqui: as telas novas viram mais uma versão, e dá para desfazer.',
  construcao: 'Quando terminar, volte aqui: o Atlas confere tudo antes de colocar no ar.',
}

/** O cartão do Força total: explica, abre o Claude de verdade e, na volta, confere. O mesmo no chat, no menu e nas telas sem menu. */
export function CartaoForca({ uso, estado, onEstado, principal = true, onAgoraNao }: { uso: UsoDaForca; estado: EstadoForca; onEstado: (e: EstadoForca) => void
  /** Falso quando a tela já tem outra ação em destaque (no máximo uma por vez). */
  principal?: boolean
  onAgoraNao?: () => void }) {
  const [fazendo, setFazendo] = useState<'' | 'abrindo' | 'voltando'>('')
  const [erro, setErro] = useState<{ texto: string; falta: boolean } | null>(null)
  const [recado, setRecado] = useState('')
  const falhou = (e: unknown, padrao: string) => setErro({ texto: textoDaTrava(e, padrao), falta: e instanceof Error && e.message.includes('claude-app-falta') })
  const abrir = async () => {
    if (fazendo) return
    setFazendo('abrindo'); setErro(null); setRecado('')
    try {
      const e = await uso.forca.abrir(uso.pasta, { historico: uso.historico(), tela: uso.tela })
      onEstado(e)
      setRecado('O Claude abriu com a mensagem já escrita. Lá, confirme a pasta (se ele pedir) e toque em enviar.')
    } catch (e) { falhou(e, 'Não consegui abrir o Claude.') } finally { setFazendo('') }
  }
  const voltar = async (resolveu: boolean) => {
    if (fazendo || !uso.pasta) return
    setFazendo('voltando'); setErro(null); setRecado('')
    try {
      const v = await uso.forca.voltou(uso.pasta, resolveu)
      onEstado(await uso.forca.estado(uso.pasta))
      setRecado(!resolveu ? 'Tudo bem. A obra voltou para o Atlas. Me conte no Chamar o Claude o que ainda está errado, ou abra o Força total de novo quando quiser.'
        : v.mudou ? await uso.onVoltou(v)
          : 'Não vi nenhuma mudança feita pelo Claude. Se ele ainda não terminou, abra de novo e peça para ele guardar o que fez. Se era só uma dúvida, está tudo certo: a obra voltou ao normal.')
    } catch (e) { falhou(e, 'Não consegui conferir agora.') } finally { setFazendo('') }
  }
  const forte = principal ? 'at-forca__bt at-forca__bt--forte' : 'at-forca__bt'
  return (
    <section className="at-forca" aria-label="Força total">
      <b className="at-forca__tit"><Icone nome="raio" tamanho={18} /> Força total</b>
      {estado.aberta ? <>
        <p>O Claude direto está com {estado.aberta.fase === 'prototipo' ? 'as suas telas' : 'esta obra, e ela está em pausa'}. Quando ele terminar, é só tocar aqui embaixo.</p>
        <div className="at-forca__acoes">
          <button type="button" className={forte} disabled={!!fazendo} onClick={() => void voltar(true)}>{fazendo === 'voltando' ? 'Conferindo…' : 'Já resolveu: conferir agora'}</button>
          <button type="button" className="at-forca__link" disabled={!!fazendo} onClick={() => void abrir()}>Abrir o Claude de novo</button>
          <button type="button" className="at-forca__link" disabled={!!fazendo} onClick={() => void voltar(false)}>Não resolveu, voltar para o Atlas</button>
        </div>
      </> : <>
        {estado.destaque && <p>O Atlas já tentou {estado.tentativas} vezes e este problema continua. Agora vale chamar o Claude direto.</p>}
        <p>{EXPLICA[estado.fase]}</p>
        {!estado.destaque && <p className="at-forca__sub">É o recurso máximo. Tente primeiro pelo Chamar o Claude, aqui no Atlas: costuma ser mais rápido. Se não resolver, ou se você preferir, use agora.</p>}
        {DEPOIS[estado.fase] && <p className="at-forca__sub">{DEPOIS[estado.fase]}</p>}
        <div className="at-forca__acoes">
          <button type="button" className={forte} disabled={!!fazendo} onClick={() => void abrir()}>{fazendo === 'abrindo' ? 'Abrindo…' : 'Abrir o Claude com força total'}</button>
          {onAgoraNao && <button type="button" className="at-forca__link" onClick={onAgoraNao}>Agora não</button>}
        </div>
      </>}
      {recado && <p role="status" className="at-forca__recado">{recado}</p>}
      {erro && <p role="alert" className="at-forca__erro">{erro.texto}{erro.falta && <> <button type="button" className="at-forca__link" onClick={uso.onBaixar}>Baixar o Claude</button></>}</p>}
    </section>
  )
}

/** A janela do Força total, aberta pelo menu ou pelo botão das telas sem menu. */
export function JanelaForca({ uso, onFechar }: { uso: UsoDaForca; onFechar: () => void }) {
  const [estado, setEstado] = useForca(uso.forca, uso.pasta)
  useEffect(() => {
    const sair = (e: KeyboardEvent) => { if (e.key === 'Escape') onFechar() }
    window.addEventListener('keydown', sair)
    return () => window.removeEventListener('keydown', sair)
  }, [onFechar])
  return createPortal(
    <div className="at-forca__fundo" onClick={onFechar}>
      <div className="at-forca__janela" role="dialog" aria-modal="true" aria-label="Força total" onClick={(e: MouseEvent) => e.stopPropagation()}>
        <button type="button" className="at-forca__x" aria-label="Fechar" onClick={onFechar}><Icone nome="x" tamanho={18} /></button>
        <CartaoForca uso={uso} estado={estado} onEstado={setEstado} />
      </div>
    </div>, document.body)
}

/** O botão sempre à vista nas telas que não têm o menu lateral (ativar, entrar no Claude, contas, passo a passo). */
export function BotaoForca({ onClick }: { onClick: () => void }) {
  return <button type="button" className="at-forca__pill" onClick={onClick}><Icone nome="raio" tamanho={15} /> Força total</button>
}
