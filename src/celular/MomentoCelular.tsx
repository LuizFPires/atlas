// Destravar a obra pelo celular (Luiz, 28/11/2026: "100% das ações têm que ter a possibilidade de avançar pelo aplicativo").
// O celular mostra o MESMO momento do painel do notebook (motivo, conferências, opções) e os mesmos botões: Tentar de novo,
// Pode seguir, a opção escolhida e a conversa com a Ajuda do Atlas. O notebook faz, o celular acompanha.
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Icone } from '../ui/Icone'
import { Microfone, useVoz } from '../ui'
import type { MomentoCelular } from '../app/celular-remoto'
import type { TipoPedido } from './api'
import { LinkForca } from './ForcaCelular'
import { Alca } from './Alca'

type Pedir = (tipo: TipoPedido, dados?: Record<string, unknown>) => Promise<void>

/** Só aparece quando a obra precisa de alguém (ou parou sozinha e dá para religar). */
export function precisaAgir(m: MomentoCelular | null | undefined): m is MomentoCelular {
  return !!m && (m.nivel === 'precisa' || m.nivel === 'defeito' || (m.nivel === 'esperando' && (m.acoes.includes('tentar') || !!m.fala)))
}

export function CartaoMomento({ m, ligado, pedir, onContas, soBotoes = false, semDepois = false }: { m: MomentoCelular; ligado: boolean; pedir: Pedir; onContas?: () => void; /** O motivo já aparece em outro cartão (ocorrência): só os botões. */ soBotoes?: boolean; /** A tela já tem a saída (Voltar): sem o ×. */ semDepois?: boolean }) {
  const [enviado, setEnviado] = useState<string | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [indo, setIndo] = useState(false)
  const [ajuda, setAjuda] = useState(false)
  const fazer = async (tipo: TipoPedido, dados: Record<string, unknown> | undefined, recado: string) => {
    setIndo(true); setErro(null)
    try { await pedir(tipo, dados); setEnviado(recado) } catch (e) { setErro(e instanceof Error ? e.message : 'Não deu para mandar agora. Tente de novo.') } finally { setIndo(false) }
  }
  const quando = ligado ? 'O notebook faz em até 20 segundos.' : 'O notebook está desligado: ele faz assim que ligar.'
  const aviso = m.nivel === 'precisa' || m.nivel === 'defeito'
  // Luiz, 09/12/2026 ("Depois"): o aviso fecha, mas fica a faixa com o botão para resolver. A obra nunca fica sem saída.
  const [lerTudo, setLerTudo] = useState(false)
  const [adiado, setAdiado] = useState(false)
  const temClaude = m.acoes.includes('ajuda') || m.acoes.includes('resolver') || m.acoes.includes('explicar')
  const podeTentar = m.acoes.includes('tentar') || m.acoes.includes('continuar')
  const temOpcoes = !!m.opcoes && m.opcoes.length > 0
  const principal: 'publicar' | 'ok' | 'contas' | 'claude' | 'tentar' | null = m.acoes.includes('publicar') ? 'publicar' : m.acoes.includes('ok') ? 'ok'
    : m.acoes.includes('contas') && onContas ? 'contas' : temOpcoes ? null : temClaude ? 'claude' : podeTentar ? 'tentar' : null
  const tentar = () => void fazer('continuar', undefined, `Pedido enviado: o Atlas tenta de novo. ${quando}`)
  if (adiado) {
    return (
      <section className="cel-cartao cel-momento cel-adiado" aria-label="Coisa esperando você">
        <span className="cel-forte"><Icone nome="brilho" />1 coisa esperando você</span>
        <span className="cel-sub">O Claude viu um problema e sabe resolver. A obra espera por você.</span>
        <button type="button" className="cel-botao" onClick={() => { setAdiado(false); if (temClaude) setAjuda(true) }}>Resolver agora</button>
      </section>
    )
  }
  return (
    <section className={`cel-cartao cel-momento${aviso && !soBotoes ? ' cel-cartao--aviso' : ''}`} aria-label="O que a obra precisa">
      {aviso && !soBotoes && !semDepois && <button type="button" className="cel-momento__x" aria-label="Depois" title="Depois" onClick={() => setAdiado(true)}>×</button>}
      {!soBotoes && <>
        <span className="cel-forte cel-momento__selo"><Icone nome="alerta" />{m.selo}</span>
        <b className="cel-momento__tit">{m.titulo}</b>
        {m.texto && <span className="cel-momento__txt">{m.texto}</span>}
      </>}
      {m.fala && <q className="cel-momento__fala">{lerTudo && m.falaToda ? m.falaToda : m.fala}</q>}
      {m.falaToda && <button type="button" className="cel-link" aria-expanded={lerTudo} onClick={() => setLerTudo((x) => !x)}>{lerTudo ? 'Ler menos' : 'Ler tudo'}</button>}
      {m.checagens && m.checagens.length > 0 && (
        <ul className="cel-momento__chec">
          {m.checagens.map((c) => <li key={c.nome} className={c.ok ? 'ok' : 'nao'}><span aria-hidden="true">{c.ok ? '✓' : '✗'}</span><span><b>{c.nome}</b>{c.dica ? ` ${c.dica}` : ''}</span></li>)}
        </ul>
      )}
      {m.opcoes && m.opcoes.length > 0 && (
        <div className="cel-momento__opcoes" role="group" aria-label="Escolha como seguir">
          {m.opcoes.map((o) => (
            <button key={o.rotulo} type="button" disabled={indo} className={`cel-momento__opcao${o.recomendada ? ' cel-momento__opcao--rec' : ''}`} onClick={() => void fazer('decidir', { opcao: o.rotulo }, `Escolha enviada: “${o.rotulo}”. ${quando}`)}>
              <b>{o.rotulo}{o.recomendada ? ' · recomendada' : ''}</b>{o.explica && <span>{o.explica}</span>}{(o.tempo || o.consumo) && <span className="cel-momento__est">{o.tempo && <span>Tempo: {o.tempo}</span>}{o.tempo && o.consumo && ' · '}{o.consumo && <span>Consumo: {o.consumo}</span>}</span>}
            </button>
          ))}
        </div>
      )}
      {/* Luiz (22/12/2026, "um problema, um botão"): um destaque só, pela prioridade; o resto fica discreto. */}
      <div className="cel-momento__acoes">
        {principal === 'publicar' && <button type="button" className="cel-botao" disabled={indo} onClick={() => void fazer('publicar', { acao: 'agora' }, `Pedido enviado: o Atlas publica a versão nova. ${quando}`)}>Publicar agora</button>}
        {principal === 'ok' && <button type="button" className="cel-botao" disabled={indo} onClick={() => void fazer('aprovar_etapa', undefined, `Combinado: o Atlas segue para a próxima etapa. ${quando}`)}>Pode seguir</button>}
        {principal === 'contas' && <button type="button" className="cel-botao" onClick={onContas}>Ligar {m.conta ? `o ${m.conta}` : 'a conta'} pelo celular</button>}
        {principal === 'claude' && <button type="button" className="cel-botao" onClick={() => setAjuda(true)}>Resolver com o Claude</button>}
        {principal === 'tentar' && <button type="button" className="cel-botao" disabled={indo} onClick={tentar}>Tentar de novo</button>}
        {podeTentar && principal !== 'tentar' && <button type="button" className="cel-link cel-link--centro" disabled={indo} onClick={tentar}>ou tentar de novo</button>}
        {temClaude && principal !== 'claude' && <button type="button" className="cel-link cel-link--centro" onClick={() => setAjuda(true)}>Não entendeu? Fale com o Claude</button>}
      </div>
      {m.acoes.includes('planos') && <a className="cel-botao cel-botao--sec" href="https://claude.ai/upgrade" target="_blank" rel="noopener noreferrer">Ver os planos do Claude ↗︎</a>}
      {m.acoes.includes('ok') && m.acoes.includes('teste') && <span className="cel-sub cel-momento__nota">A versão de teste roda só dentro do notebook. Se preferir, siga e confira depois: dá para pedir mudança quando quiser.</span>}
      {enviado && <p role="status" className="cel-sub cel-momento__nota">{enviado}</p>}
      {erro && <p role="alert" className="cel-sub cel-erro cel-momento__nota">{erro}</p>}
      {ajuda && <FolhaAjuda m={m} ligado={ligado} pedir={pedir} onFechar={() => setAjuda(false)} />}
    </section>
  )
}

/** A conversa com a Ajuda do Atlas pelo celular. A resposta vem do notebook (ele conversa com o Claude do cliente). */
export function FolhaAjuda({ m, ligado, pedir, onFechar, cabecalho, extra, onFoto, obraId, falar = false }: { /** A obra desta conversa (Força total). */ obraId?: string | null; m: MomentoCelular; ligado: boolean; pedir: Pedir; onFechar: () => void
  /** Luiz (25/12/2026 16h39): "Falar com o Atlas", o botão do meio da obra. A mesma conversa, com o nome e a pergunta da porta. */
  falar?: boolean
  /** Aba Claude (09/12/2026): o topo com a obra que ele olha e o que ele vê; sem isso, o topo da parada. */
  cabecalho?: ReactNode; extra?: ReactNode
  /** Luiz (09/12/2026, 19h00): a câmera fica dentro do campo, como no WhatsApp. */
  onFoto?: (f: File | undefined) => void }) {
  const [campo, setCampo] = useState('')
  const [esperando, setEsperando] = useState<number | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const fim = useRef<HTMLDivElement>(null)
  const { gravando, alternar, suportado } = useVoz((t) => setCampo((c) => [c, t].filter(Boolean).join(' ')))
  const respostas = m.ajuda.filter((t) => t.de === 'atlas').length
  const pensando = esperando !== null && respostas <= esperando
  useEffect(() => { fim.current?.scrollIntoView?.({ block: 'end' }) }, [m.ajuda.length, pensando])
  const enviar = async (texto: string) => {
    const t = texto.trim()
    if (!t || pensando) return
    setErro(null); setCampo('')
    try { await pedir('ajuda', { mensagem: t }); setEsperando(respostas) } catch (e) { setCampo(t); setErro(e instanceof Error ? e.message : 'Não deu para mandar agora.') }
  }
  // Luiz (01/12/2026): o que precisa mexer na obra, o Atlas corrige. Do celular vai só o OK.
  const corrigir = async (acao: 'corrigir' | 'propor' = 'corrigir') => {
    if (pensando) return
    setErro(null)
    try { await pedir('ajuda', { acao }); setEsperando(respostas) } catch (e) { setErro(e instanceof Error ? e.message : 'Não deu para mandar agora.') }
  }
  return (
    <div className="cel-folha" role="dialog" aria-label={falar ? 'Falar com o Atlas' : 'Claude'}>
      <div className="cel-folha__fundo" onClick={onFechar} />
      <div className="cel-folha__in">
        <Alca onFechar={onFechar} />
        <div className="cel-folha__topo">{cabecalho ?? (falar ? <span className="cel-rotulo" style={{ color: 'var(--lime)' }}>Falar com o Atlas</span> : <span className="cel-rotulo">Claude · {m.selo}</span>)}<button type="button" className="cel-voltar" aria-label={falar ? 'Fechar' : 'Fechar o Claude'} onClick={onFechar}>✕</button></div>
        <div className="cel-folha__chat" aria-live="polite">
          {falar ? <div className="cel-folha__msg"><b className="cel-forte" style={{ fontSize: 18 }}>O que você precisa?</b><br />Pode perguntar ou pedir uma mudança, falando ou escrevendo. Pergunta o Atlas responde aqui mesmo. Mudança ele mostra como entendeu antes de mexer na obra.</div>
            : cabecalho ? <div className="cel-folha__msg">Estou olhando a obra inteira. Me diga o que precisa: eu acho a causa, explico e mando a correção para a obra.</div> : <div className="cel-folha__msg"><small>O que aconteceu</small>{m.titulo} {m.texto}</div>}
          {m.ajuda.map((t, i) => (
            <div key={i} className={`cel-folha__msg${t.de === 'cliente' ? ' cel-folha__msg--eu' : ''}`}>
              {t.texto}
              {t.passos && <ol>{t.passos.map((p) => <li key={p}>{p}</li>)}</ol>}
              {t.pagina && <a href={t.pagina} target="_blank" rel="noopener noreferrer">Abrir a página certa ↗︎</a>}
              {t.corrigir && i === m.ajuda.length - 1 && <button type="button" className="cel-botao cel-folha__corrige" disabled={pensando} onClick={() => void corrigir()}>Pode corrigir</button>}
              {/* Luiz (09/12/2026, 19h10): pedido novo é proposta; "Pode corrigir" autorizava mexer sem ver. */}
              {t.propor && i === m.ajuda.length - 1 && <button type="button" className="cel-botao cel-folha__corrige" disabled={pensando} onClick={() => void corrigir('propor')}>Ver a proposta</button>}
            </div>
          ))}
          {pensando && <div className="cel-folha__msg cel-folha__msg--esp">{ligado ? 'O Atlas está pensando… (uns 20 a 40 segundos)' : 'O notebook está desligado. O Claude responde assim que ele ligar.'}</div>}
          <div ref={fim} />
        </div>
        {extra}
        <LinkForca forca={m.forca} obraId={obraId} />
        {erro && <p role="alert" className="cel-sub cel-erro">{erro}</p>}
        {/* Luiz (09/12/2026, 19h00): sem menus rápidos; campo como no WhatsApp (câmera dentro, microfone que vira enviar). */}
        <form className="cel-folha__in-campo cel-zap" onSubmit={(e) => { e.preventDefault(); void enviar(campo) }}>
          <span className="cel-zap__campo">
            <input value={campo} onChange={(e) => setCampo(e.target.value)} placeholder={falar ? undefined : 'Fale ou escreva para o Claude…'} aria-label={falar ? 'Sua mensagem para o Atlas' : 'Sua mensagem para o Claude'} />
            {onFoto && <label className="cel-zap__camera" title="Mandar uma foto"><Icone nome="camera" /><input type="file" accept="image/*" capture="environment" aria-label="Foto para o Claude" onChange={(e) => onFoto(e.target.files?.[0])} /></label>}
          </span>
          {campo.trim() || !suportado
            ? <button type="submit" className="cel-zap__enviar" aria-label="Enviar" disabled={pensando || !campo.trim()}><Icone nome="seta" /></button>
            : <Microfone gravando={gravando} onAlternar={alternar} />}
        </form>
      </div>
    </div>
  )
}
