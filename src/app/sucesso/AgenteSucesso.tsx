import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Botao, Icone } from '../../ui'
import { BOTOES, normalizarAviso, type AcaoSucesso, type AvisoSucesso, type PonteSucesso } from './ponte-sucesso'
import { criarSentinela, type Nivel, type PapelDaTela, type Sinal } from './sinais'
import './agente-sucesso.css'

interface Props {
  ponte: PonteSucesso
  tela: string
  papel: PapelDaTela
  pasta?: string
  /** Só o que dá para fazer daqui agora; o Claude escolhe entre estas. */
  acoes: Partial<Record<AcaoSucesso, () => void>>
  /** Leva o aviso para a conversa ("Resolver com o Claude" e "Não é isso"). */
  onConversar: (aviso: AvisoSucesso) => void
  /** A conversa ou a compra está aberta: não olha nem fala. */
  pausado?: boolean
  nivel?: Nivel
  intervaloMs?: number
  /** No celular: por cima do menu, e só com o app à vista. */
  celular?: boolean
  /** O computador percebeu com a pessoa longe dele: já chega pronto. */
  chegou?: AvisoSucesso | null
  onVisto?: () => void
  /** Percebeu e a pessoa não está olhando esta janela. */
  onLonge?: (a: AvisoSucesso) => void
}

const textoDe = (el: Element | null) => (el ? ((el as HTMLElement).innerText ?? el.textContent ?? '') : '')
/** O que está escrito na tela, sem o próprio cartão do agente. O que a pessoa digita nos campos não entra (não é texto da página). */
function lerTela() {
  const meu = document.querySelector('.at-agente')
  const avisos = [...document.querySelectorAll('[role="alert"]')].filter((a) => !meu?.contains(a)).map(textoDe).join(' ').trim()
  let t = textoDe(document.getElementById('root') ?? document.body)
  if (meu) t = t.replace(textoDe(meu), '')
  return { alerta: avisos, conteudo: t }
}

/** Agente de sucesso: percebe quando a pessoa trava, investiga com o Claude dela e fala primeiro. Trabalha calado; só aparece com algo a dizer. */
export function AgenteSucesso({ ponte, tela, papel, pasta, acoes, onConversar, pausado = false, nivel = 'sinais', intervaloMs = 5000, celular = false, chegou = null, onVisto, onLonge }: Props) {
  const [aviso, setAviso] = useState<(AvisoSucesso & { tela: string }) | null>(null)
  const agora = useRef({ ponte, tela, papel, pasta, acoes, pausado, nivel, onLonge })
  useEffect(() => { agora.current = { ponte, tela, papel, pasta, acoes, pausado, nivel, onLonge } })
  const [sentinela] = useState(() => criarSentinela())
  const temAviso = useRef(false)
  useEffect(() => { temAviso.current = aviso !== null && aviso.tela === tela })

  useEffect(() => {
    let vivo = true
    let interagiu = Date.now()
    let investigando = false
    const tratar = async (s: Sinal | null) => {
      if (!s || investigando || temAviso.current) return
      const c = agora.current
      const ids = [...(Object.keys(c.acoes) as AcaoSucesso[]).filter((a) => c.acoes[a]), 'conversar' as const]
      investigando = true
      try {
        const r = normalizarAviso(await c.ponte.investigar({ sinal: s.tipo, ...(s.detalhe ? { detalhe: s.detalhe } : {}), tela: s.tela, ...(c.pasta ? { pasta: c.pasta } : {}), texto: lerTela().conteudo.slice(0, 3500), acoes: ids }), ids)
        // A pessoa já saiu dali (ou abriu a conversa): o aviso chegaria atrasado.
        if (vivo && r && agora.current.tela === s.tela && !agora.current.pausado) { setAviso({ ...r, tela: s.tela }); if (!document.hasFocus()) agora.current.onLonge?.(r) }
      } catch { /* sem o agente, a tela segue igual */ } finally { investigando = false }
    }
    const mexeu = () => { interagiu = Date.now() }
    const clicou = (e: Event) => {
      mexeu()
      const b = e.target instanceof Element ? e.target.closest('button') : null
      if (!b || agora.current.pausado || b.closest('.at-agente')) return
      void tratar(sentinela.clicou(b.getAttribute('aria-label') || textoDe(b), Date.now()))
    }
    const olhar = () => {
      const c = agora.current
      if (c.pausado || (celular && document.hidden)) return
      void tratar(sentinela.observar({ agora: Date.now(), tela: c.tela, papel: c.papel === 'espera' && !document.querySelector('[role="progressbar"]') ? 'passo' : c.papel, interagiu, nivel: c.nivel, ...lerTela() }))
    }
    olhar()
    const t = window.setInterval(olhar, intervaloMs)
    document.addEventListener('click', clicou, true)
    document.addEventListener('keydown', mexeu, true)
    return () => { vivo = false; window.clearInterval(t); document.removeEventListener('click', clicou, true); document.removeEventListener('keydown', mexeu, true) }
  }, [sentinela, intervaloMs, celular])

  const daqui = aviso && aviso.tela === tela ? aviso : null
  const mostrar = daqui ?? chegou
  if (!mostrar || pausado) return null
  const fechar = () => { if (daqui) setAviso(null); else onVisto?.() }
  const fazer = () => { fechar(); if (mostrar.acao === 'conversar') onConversar(mostrar); else acoes[mostrar.acao]?.() }
  const cartao = (
    <section className="at-agente" role="status" aria-label="O Atlas percebeu uma dificuldade">
      <span className="at-agente__rot"><Icone nome="brilho" tamanho={14} /> O ATLAS PERCEBEU</span>
      <b className="at-agente__tit">{mostrar.titulo}</b>
      <span className="at-agente__txt">{mostrar.texto}</span>
      {mostrar.passos.length > 0 && <ol className="at-agente__passos">{mostrar.passos.map((p) => <li key={p}>{p}</li>)}</ol>}
      <div className="at-agente__acoes">
        <Botao onClick={fazer}>{BOTOES[mostrar.acao]}</Botao>
        {mostrar.acao !== 'conversar' && <button type="button" className="at-agente__link" onClick={() => { fechar(); onConversar(mostrar) }}>Não é isso</button>}
        <button type="button" className="at-agente__link" onClick={() => { sentinela.calar(Date.now()); fechar() }}>Agora não</button>
      </div>
    </section>
  )
  // Telas com o site de verdade ao lado: o cartão entra na coluna do passo (o site cobriria um cartão solto).
  const vaga = document.querySelector('[data-agente]')
  return vaga ? createPortal(cartao, vaga) : <div className={`at-agente-solto${celular ? ' at-agente-solto--cel' : ''}`}>{cartao}</div>
}
