import { useEffect, useState } from 'react'
import { Esperando } from '../ui/Progresso'
import { Botao } from '../ui'
import { textoDaTrava } from './explicar-trava'
import { palavras } from './plataforma'
import { paginaSupabase } from './ligar-passo'
import { PassoSupabase, PlanoB, ValidadeCodigo } from './LigarContas'
import type { Retangulo } from './ponte-navegador'
import type { ContaLigavel, PonteLigarContas } from './ponte-ligar-contas'
import './ligar-contas.css'

/**
 * Ligar a conta a este computador LOGO DEPOIS de criá-la, na mesma tela (Luiz, 29/11/2026: "cria e liga o GitHub, depois cria e
 * liga o Supabase… fica menos confuso"). Mesmo caminho da tela "Ligar as contas" (PonteLigarContas): GitHub e Vercel por código,
 * Supabase pela chave. O site usado é o mesmo aberto ao lado.
 */
export function LigarAqui({ ponte, conta, nome, onde, urlSite, onLigado, onEstado, sondagemMs = 3000 }: {
  ponte: PonteLigarContas
  conta: ContaLigavel
  /** "o GitHub", "o Supabase", "a Vercel". */
  nome: string
  onde: () => Retangulo
  urlSite: string
  onLigado: (usuario: string | null) => void
  /** Para a tela saber onde está a ação (o botão aqui ou o site ao lado) e acender a borda certa. */
  onEstado?: (e: 'pendente' | 'esperando' | 'erro') => void
  sondagemMs?: number
}) {
  const [estado, setEstado] = useState<'pendente' | 'esperando' | 'erro'>('pendente')
  const [codigo, setCodigo] = useState<string | null>(null)
  const [copiado, setCopiado] = useState(false)
  const [desde, setDesde] = useState<number | null>(null)
  const [chave, setChave] = useState('')
  const [aviso, setAviso] = useState('')
  const [testando, setTestando] = useState(false)
  useEffect(() => { onEstado?.(estado) }, [estado, onEstado])

  // Código: confere de tempos em tempos se a pessoa já confirmou no site.
  useEffect(() => {
    if (estado !== 'esperando' || conta === 'supabase') return
    const t = setInterval(() => {
      void ponte.estado(conta).then(async (e) => {
        if (e === 'ligado') { const s = await ponte.situacao().catch(() => null); onLigado(s?.[conta].usuario ?? null) }
        else if (e === 'erro') setEstado('erro')
      }, () => {})
    }, sondagemMs)
    return () => clearInterval(t)
  }, [estado, conta, ponte, sondagemMs, onLigado])
  useEffect(() => () => { void ponte.cancelar(conta).catch(() => {}) }, [ponte, conta])

  const ligar = async () => {
    setAviso('')
    setEstado('esperando')
    setDesde(Date.now())
    if (conta === 'supabase') { try { await ponte.abrirChaves(onde()) } catch { /* o plano B resolve */ } return }
    setCodigo(null)
    try {
      const r = await ponte.ligar(conta, onde())
      let ok = false
      try { await navigator.clipboard?.writeText(r.codigo); ok = true } catch { /* a pessoa copia da tela */ }
      setCodigo(r.codigo); setCopiado(ok)
    } catch { setEstado('erro'); setAviso('Não consegui começar a ligação agora. Confira a internet e tente de novo.') }
  }

  const enviarChave = async () => {
    setAviso(''); setTestando(true)
    try {
      const r = await ponte.chaveSupabase(chave)
      if (r.ok) { setChave(''); onLigado(null) }
      else setAviso(r.motivo === 'formato'
        ? 'Essa não parece a chave. A chave do Supabase começa com sbp_ e tem 44 letras e números. Copie de novo pelo botão de copiar do site.'
        : r.motivo === 'sem-internet'
          ? 'Não consegui falar com o Supabase agora para conferir a chave (a chave pode estar certa). Confira a internet e toque em Pronto de novo.'
          : 'O Supabase não aceitou esta chave. Gere outra no site (Generate new token) e cole de novo.')
    } catch (e) { setAviso(textoDaTrava(e, 'Não consegui conferir a chave.')) } finally { setTestando(false) }
  }

  return (
    <section className="at-claude__passo at-contas__ligar" aria-label={`Ligar ${nome} a este computador`}>
      {/* Mesmo jeito dos passos de criar (Luiz, 29/11/2026: "um padrão único para todas as etapas"). */}
      <div className="at-claude__prog"><span className="at-claude__prog-n">ÚLTIMO PASSO · LIGAR</span><span className="at-contas__selo at-contas__selo--voce">VOCÊ</span></div>
      {estado !== 'esperando' ? (
        <>
          <span className="at-claude__faca">Conta pronta! Agora ligue {nome} a este computador.</span>
          <span className="at-ativ__txt">É a permissão para o Atlas guardar, anotar e publicar daqui.</span>
          <Botao className="at-contas__chama" onClick={() => void ligar()}>{estado === 'erro' ? 'Tentar de novo' : `Ligar ${nome} →`}</Botao>
        </>
      ) : conta === 'supabase' ? (
        <>
          <PassoSupabase pagina={paginaSupabase(urlSite)} dica={{ en: 'Generate new token', pt: 'Criar uma chave nova' }} onAbrirChaves={() => void ponte.abrirChaves(onde()).catch(() => {})} />
          <div className="at-ligar__campo">
            <label htmlFor="chave-supabase-aqui" className="at-ligar__oculto">Chave do Supabase</label>
            <input id="chave-supabase-aqui" type="password" autoComplete="off" spellCheck={false} placeholder="sbp_…" value={chave} onChange={(e) => setChave(e.target.value)} />
            <Botao onClick={() => void enviarChave()} disabled={!chave.trim() || testando}>{testando ? 'Conferindo…' : 'Pronto'}</Botao>
          </div>
          <span className="at-ativ__txt">A chave fica guardada {palavras().cofre}, nunca num arquivo.</span>
          <PlanoB desde={desde} onAbrir={() => void ponte.siteFora('supabase')} />
        </>
      ) : codigo ? (
        <>
          <span>{copiado ? <>Já copiamos o código. No site ao lado, toque no <b>campo aceso</b>, cole (<b>{palavras().sistema === 'o Mac' ? '⌘ + V' : 'Ctrl + V'}</b>) e toque em <b>Continue</b>.</> : <>No site ao lado, escreva este código no <b>campo aceso</b> e toque em <b>Continue</b>.</>}</span>
          <div className="at-ligar__codigo"><span>{codigo}</span>{copiado && <em>✓ COPIADO</em>}</div>
          <span className="at-ligar__espera" role="status"><b>Esperando você confirmar no site… o Atlas percebe sozinho.</b><ValidadeCodigo desde={desde} cadaS={Math.max(1, Math.round(sondagemMs / 1000))} /></span>
          <PlanoB desde={desde} onAbrir={() => void ponte.siteFora(conta)} />
        </>
      ) : <span className="at-ligar__espera" role="status"><Esperando rotulo="Preparando o código" agora="Pedindo o código à conta" costume={[2, 15]} /></span>}
      {aviso && <p className="at-ativ__erro" role="alert">{aviso}</p>}
    </section>
  )
}
