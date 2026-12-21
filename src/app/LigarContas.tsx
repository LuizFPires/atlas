import { useEffect, useRef, useState } from 'react'
import { Esperando, Progresso, useRelogio } from '../ui/Progresso'
import { textoDaTrava, comMotivo } from './explicar-trava'
import { palavras } from './plataforma'
import { Botao, Icone } from '../ui'
import type { PonteNavegador, Retangulo } from './ponte-navegador'
import { paginaSupabase } from './ligar-passo'
import { PASSO_ORGANIZACAO_SUPABASE, type ContaLigavel, type EstadoLigacao, type PonteLigarContas } from './ponte-ligar-contas'
import './app.css'
import './claude.css'
import './contas.css'
import './ligar-contas.css'
import { ResendConta } from './ResendConta'
import type { PonteResend } from './ponte-resend'

/** As três contas, na ordem do protótipo (C1Contas). "Ligar a Vercel" e não "o Vercel": é a vitrine. */
const LINHAS: { id: ContaLigavel; nome: string; artigo: 'o' | 'a'; papel: string; tipo: 'codigo' | 'chave'; dica: { en: string; pt: string } }[] = [
  { id: 'github', nome: 'GitHub', artigo: 'o', papel: 'o cofre', tipo: 'codigo', dica: { en: 'Device Activation', pt: 'Ligar um aparelho' } },
  { id: 'supabase', nome: 'Supabase', artigo: 'o', papel: 'o caderno', tipo: 'chave', dica: { en: 'Generate new token', pt: 'Criar uma chave nova' } },
  { id: 'hosp', nome: 'Vercel', artigo: 'a', papel: 'a vitrine', tipo: 'codigo', dica: { en: 'Connect a device', pt: 'Ligar um aparelho' } },
]

type Linha = { estado: EstadoLigacao; usuario: string | null; codigo?: string; copiado?: boolean; desde?: number }

/** O código de ligação (GitHub e Vercel) vale 15 minutos. */
const VALIDADE_CODIGO_S = 900
const agoraMs = () => Date.now()

interface Props {
  ponte: PonteLigarContas
  onContinuar: () => void
  onVoltar: () => void
  /** Navegador dentro do Atlas: posiciona e fecha o site ao lado (só no Atlas instalado). */
  navegador?: PonteNavegador
  /** De quanto em quanto tempo o Atlas confere se a pessoa já confirmou no site. */
  sondagemMs?: number
  /** Texto do botão final (dentro de uma obra: "voltar à obra"). */
  rotuloContinuar?: string
  /** Resend, o carteiro (28/11/2026): 4ª conta, opcional. Sem ela a tela mostra só as três. */
  resend?: PonteResend
}

const ret = (el: HTMLElement | null): Retangulo => {
  const r = el?.getBoundingClientRect()
  return { x: r?.left ?? 0, y: r?.top ?? 0, width: r?.width ?? 1, height: r?.height ?? 1 }
}

/**
 * C1 · Ligar as contas a este computador (aprovada pelo Luiz em 24/11/2026). Depois de criar as contas nos sites, o Atlas liga
 * cada uma aqui: GitHub e Vercel mostram um código que a pessoa cola no site ao lado; o Supabase pede uma chave colada aqui.
 * A pessoa nunca digita comando nem senha. O último passo só aparece com as três ligadas.
 */
export function LigarContas({ ponte, onContinuar, onVoltar, navegador, sondagemMs = 3000, rotuloContinuar = 'Tudo ligado · Último passo →', resend }: Props) {
  const [linhas, setLinhas] = useState<Record<ContaLigavel, Linha>>({ github: { estado: 'pendente', usuario: null }, supabase: { estado: 'pendente', usuario: null }, hosp: { estado: 'pendente', usuario: null } })
  const [chave, setChave] = useState('')
  const [avisoChave, setAvisoChave] = useState('')
  const [aviso, setAviso] = useState('')
  const [testando, setTestando] = useState(false)
  const [colarChave, setColarChave] = useState(false)
  const area = useRef<HTMLDivElement>(null)
  // Em que página o site ao lado está: a instrução do Supabase segue o que aparece na tela (Luiz, 29/11/2026).
  const [urlSite, setUrlSite] = useState('')
  useEffect(() => navegador?.aoMudarPagina((p) => { if (!p.conta && !p.guia) setUrlSite(p.url) }), [navegador])

  const mudar = (c: ContaLigavel, l: Partial<Linha>) => setLinhas((x) => ({ ...x, [c]: { ...x[c], ...l } }))

  // Ao abrir: o que já está ligado (nas próximas obras, normalmente tudo).
  useEffect(() => {
    let vivo = true
    void ponte.situacao().then((s) => {
      if (!vivo) return
      setLinhas((x) => {
        const n = { ...x }
        for (const l of LINHAS) if (s[l.id].ligado) n[l.id] = { estado: 'ligado', usuario: s[l.id].usuario }
        return n
      })
    }, () => {})
    return () => { vivo = false }
  }, [ponte])

  // Enquanto alguma conta espera a confirmação no site, confere de tempos em tempos.
  const esperando = LINHAS.filter((l) => linhas[l.id].estado === 'esperando').map((l) => l.id).join(',')
  useEffect(() => {
    if (!esperando) return
    const ids = esperando.split(',') as ContaLigavel[]
    const t = setInterval(() => {
      for (const c of ids) {
        void ponte.estado(c).then(async (e) => {
          if (e === 'ligado') {
            const s = await ponte.situacao().catch(() => null)
            mudar(c, { estado: 'ligado', usuario: s?.[c].usuario ?? null })
          } else if (e === 'erro') mudar(c, { estado: 'erro' })
        }, () => {})
      }
    }, sondagemMs)
    return () => clearInterval(t)
  }, [esperando, ponte, sondagemMs])

  // Ao sair da tela: fecha o site ao lado e para logins pela metade.
  useEffect(() => () => {
    void navegador?.fechar().catch(() => {})
    for (const l of LINHAS) void ponte.cancelar(l.id).catch(() => {})
  }, [ponte, navegador])

  const ligar = async (c: ContaLigavel) => {
    setAviso('')
    // Luiz, 11/12/2026 20h36: a Vercel liga por chave (serve ao computador e à nuvem do GitHub). Atlas antigo: login com código.
    if (c === 'hosp' && vercelPorChave) {
      mudar(c, { estado: 'esperando', desde: agoraMs() })
      setAvisoVercel('')
      try { await ponte.abrirVercel!(ret(area.current)) } catch { /* sem site ao lado: o plano B abre no navegador */ }
      return
    }
    if (c === 'supabase') {
      mudar(c, { estado: 'esperando' })
      setColarChave(false)
      try { await (ponte.supabaseEntrar ? ponte.supabaseEntrar(ret(area.current)) : ponte.abrirChaves(ret(area.current))) } catch { /* sem site ao lado: o botão "abrir no meu navegador" resolve */ }
      return
    }
    mudar(c, { estado: 'esperando', codigo: undefined, copiado: false })
    try {
      const { codigo } = await ponte.ligar(c, ret(area.current))
      let copiado = false
      try { await navigator.clipboard?.writeText(codigo); copiado = true } catch { /* sem área de transferência: a pessoa copia da tela */ }
      mudar(c, { codigo, copiado, desde: agoraMs() })
    } catch (e) {
      mudar(c, { estado: 'erro' })
      setAviso(comMotivo(e, 'Não consegui começar a ligação agora. Confira a internet e tente de novo.'))
    }
  }

  const vercelPorChave = !!(ponte.abrirVercel && ponte.chaveVercel)
  const [chaveVercel, setChaveVercel] = useState('')
  const [avisoVercel, setAvisoVercel] = useState('')
  const enviarChaveVercel = async () => {
    setAvisoVercel('')
    setTestando(true)
    try {
      const r = await ponte.chaveVercel!(chaveVercel)
      if (r.ok) { setChaveVercel(''); mudar('hosp', { estado: 'ligado', usuario: r.usuario ?? null }) }
      else setAvisoVercel(r.motivo === 'formato'
        ? 'Essa não parece a chave da Vercel. Ela é um código comprido de letras e números. Copie de novo pelo botão Copy do site.'
        : r.motivo === 'sem-internet'
          ? 'Não consegui falar com a Vercel agora para conferir a chave (a chave pode estar certa). Confira a internet e toque em Pronto de novo.'
          : 'A Vercel não aceitou esta chave. Crie outra no site (Create Token) e cole de novo.')
    } catch (e) { setAvisoVercel(textoDaTrava(e, 'Não consegui conferir a chave.')) } finally { setTestando(false) }
  }

  const enviarChave = async () => {
    setAvisoChave('')
    setTestando(true)
    try {
      const r = await ponte.chaveSupabase(chave)
      if (r.ok && r.semOrganizacao) setAvisoChave(PASSO_ORGANIZACAO_SUPABASE)
      else if (r.ok) { setChave(''); mudar('supabase', { estado: 'ligado', usuario: null }) }
      else setAvisoChave(r.motivo === 'formato'
        ? 'Essa não parece a chave. A chave do Supabase começa com sbp_ e tem 44 letras e números. Copie de novo pelo botão de copiar do site.'
        : r.motivo === 'sem-internet'
          ? 'Não consegui falar com o Supabase agora para conferir a chave (a chave pode estar certa). Confira a internet e toque em Pronto de novo.'
          : 'O Supabase não aceitou esta chave. Gere outra no site (Generate new token) e cole de novo.')
    } catch (e) { setAvisoChave(textoDaTrava(e, 'Não consegui conferir a chave.')) } finally { setTestando(false) }
  }

  const feitas = LINHAS.filter((l) => linhas[l.id].estado === 'ligado').length
  const faltam = LINHAS.length - feitas
  const foco = LINHAS.find((l) => linhas[l.id].estado === 'esperando') ?? null
  const temFoco = !!foco
  // O site ao lado acompanha a tela: ao rolar, ao mudar o tamanho da janela ou o tamanho da área (Luiz, 29/11/2026: "rolou a
  // tela do Atlas e o Supabase ficou para trás").
  useEffect(() => {
    if (!navegador || !temFoco) return
    let quadro = 0
    const mover = () => { cancelAnimationFrame(quadro); quadro = requestAnimationFrame(() => { void navegador.posicionar(ret(area.current)).catch(() => {}) }) }
    window.addEventListener('scroll', mover, true)
    window.addEventListener('resize', mover)
    const ro = typeof ResizeObserver !== 'undefined' && area.current ? new ResizeObserver(mover) : null
    if (ro && area.current) ro.observe(area.current)
    return () => { cancelAnimationFrame(quadro); window.removeEventListener('scroll', mover, true); window.removeEventListener('resize', mover); ro?.disconnect() }
  }, [navegador, temFoco])
  // Foco (Luiz, 28/11/2026, opção A, depois do Rafael não achar onde clicar): só o próximo passo fica aceso; o resto desfoca.
  const alvo = foco ?? LINHAS.find((l) => linhas[l.id].estado !== 'ligado') ?? null
  const comFoco = faltam > 0 && !!alvo
  const fora = (sim: boolean) => (comFoco && sim ? ' at-ligar__fora' : '')
  const anterior = LINHAS.filter((l) => linhas[l.id].estado === 'ligado').pop() ?? null

  return (
    <div className="at-contas-tela">
      <div className="at-contas">
        <section className="at-contas__corpo">
          <div className={`at-claude__cab${fora(true)}`}>
            <span className="at-claude__rotulo">AS CONTAS · LIGAR A ESTE COMPUTADOR · {feitas} DE 3</span>
            <h1>Agora o Atlas liga as suas contas a este computador.</h1>
            <span className="at-ativ__txt">Criar a conta no site não basta: o Atlas precisa da sua permissão para guardar, anotar e publicar o seu sistema daqui. É um clique em cada site, e <b>tudo acontece aqui dentro do Atlas</b>: você não precisa abrir o navegador.</span>
          </div>
          <div className="at-contas__grade at-contas__grade--nav">
            <div className="at-ligar__lista">
              {LINHAS.map((l) => {
                const x = linhas[l.id]
                const nomeCom = `${l.artigo} ${l.nome}`
                return (
                  <div key={l.id} className={`at-ligar__linha${x.estado === 'esperando' ? ' at-ligar__linha--ativa' : ''}${comFoco && alvo?.id === l.id && x.estado !== 'esperando' ? ' at-ligar__alvo' : ''}${fora(alvo?.id !== l.id)}`}>
                    <div className="at-ligar__topo">
                      <span className={`at-ligar__bola at-ligar__bola--${x.estado}`} aria-hidden="true">{x.estado === 'ligado' ? <Icone nome="check" tamanho={16} /> : x.estado === 'esperando' ? '…' : x.estado === 'erro' ? '!' : '○'}</span>
                      <div className="at-ligar__nome">
                        <b>{l.nome} <span>· {l.papel}</span></b>
                        <span className={x.estado === 'ligado' ? 'at-ligar__ok' : 'at-ligar__sub'}>
                          {x.estado === 'ligado' ? (x.usuario ? `Ligado como ${x.usuario}` : 'Ligado')
                            : x.estado === 'esperando' ? 'O Atlas abriu o site aqui ao lado'
                              : x.estado === 'erro' ? 'Não deu certo desta vez. Nada se perdeu.' : 'Ainda não ligado'}
                        </span>
                      </div>
                      {x.estado === 'pendente' && <Botao onClick={() => void ligar(l.id)} aria-label={`Ligar ${nomeCom}`}>Ligar →</Botao>}
                      {x.estado === 'erro' && <Botao onClick={() => void ligar(l.id)} aria-label={`Tentar de novo ${nomeCom}`}>Tentar de novo</Botao>}
                    </div>
                    {comFoco && alvo?.id === l.id && x.estado !== 'esperando' && (
                      <>
                        <span className="at-ligar__pulso" aria-hidden="true" />
                        <div className="at-ligar__balao" role="note">
                          <b>{anterior ? `${anterior.nome} ligado! Agora ${nomeCom}.` : 'Comece aqui: toque em “Ligar”.'}</b>
                          <span>O site {l.artigo === 'a' ? 'da' : 'do'} {l.nome} abre aqui ao lado, dentro do Atlas. Não precisa abrir o navegador.</span>
                        </div>
                      </>
                    )}

                    {x.estado === 'esperando' && l.id === 'hosp' && vercelPorChave && (
                      <div className="at-ligar__caixa">
                        <ol className="at-ligar__passos">
                          <li>No site ao lado, toque em <b>Create Token</b>.</li>
                          <li>Em nome, escreva <b>Atlas nuvem</b>. Em Scope, deixe <b>Full Account</b>.</li>
                          <li>Toque em <b>Create</b>, depois em <b>Copy</b>, e cole a chave aqui embaixo.</li>
                        </ol>
                        <div className="at-ligar__validade" role="note" aria-label="Atenção à validade da chave">
                          <b>ATENÇÃO À VALIDADE</b>
                          <span>Em <b>Expiration</b>, escolha <b>No expiration</b> (sem validade). Se escolher uma data, a chave vence nesse dia e colocar no ar pelo celular para de funcionar até você trocar a chave. O Atlas avisa antes.</span>
                        </div>
                        <div className="at-ligar__campo">
                          <label htmlFor="chave-vercel" className="at-ligar__oculto">Chave da Vercel</label>
                          <input id="chave-vercel" type="password" autoComplete="off" spellCheck={false} placeholder="Cole a chave aqui" value={chaveVercel} onChange={(e) => setChaveVercel(e.target.value)} />
                          <Botao onClick={() => void enviarChaveVercel()} disabled={!chaveVercel.trim() || testando}>{testando ? 'Conferindo…' : 'Pronto'}</Botao>
                        </div>
                        {avisoVercel && <p className="at-ativ__erro" role="alert">{avisoVercel}</p>}
                        <span className="at-ativ__txt">A chave fica guardada {palavras().cofre} e no cofre do seu GitHub (para a nuvem colocar no ar pelo celular), nunca num arquivo nem no servidor do Atlas.</span>
                        <PlanoB desde={x.desde ?? null} onAbrir={() => void ponte.siteFora('hosp')} />
                      </div>
                    )}

                    {x.estado === 'esperando' && l.tipo === 'codigo' && !(l.id === 'hosp' && vercelPorChave) && (
                      <div className="at-ligar__caixa">
                        {x.codigo ? (
                          <>
                            <span>{x.copiado ? <>Já copiamos o código. No site ao lado, toque no <b>campo aceso</b>, cole (<b>{palavras().sistema === 'o Mac' ? '⌘ + V' : 'Ctrl + V'}</b>) e toque em <b>Continue</b>.</> : <>No site ao lado, escreva este código no <b>campo aceso</b> e toque em <b>Continue</b>.</>}</span>
                            <div className="at-ligar__codigo"><span>{x.codigo}</span>{x.copiado && <em>✓ COPIADO</em>}</div>
                            <span className="at-ligar__espera" role="status"><b>Esperando você confirmar no site… o Atlas percebe sozinho.</b><ValidadeCodigo desde={x.desde ?? null} cadaS={Math.max(1, Math.round(sondagemMs / 1000))} /></span>
                          </>
                        ) : <span className="at-ligar__espera" role="status"><Esperando rotulo="Preparando o código" agora="Pedindo o código à conta" costume={[2, 15]} /></span>}
                        <PlanoB desde={x.desde ?? null} onAbrir={() => void ponte.siteFora(l.id)} />
                      </div>
                    )}

                    {x.estado === 'esperando' && l.tipo === 'chave' && (
                      ponte.supabaseEntrar && ponte.supabaseCodigo && !colarChave ? (
                      <div className="at-ligar__caixa">
                        <EntrarSupabase ponte={ponte} idCampo="codigo-supabase" abrir={() => ponte.supabaseEntrar!(ret(area.current))} onLigado={() => mudar('supabase', { estado: 'ligado', usuario: null })} onColarChave={() => { setColarChave(true); void ponte.abrirChaves(ret(area.current)).catch(() => {}) }} />
                        <PlanoB desde={x.desde ?? null} onAbrir={() => void ponte.supabaseEntrar!(null)} />
                      </div>
                      ) : (
                      <div className="at-ligar__caixa">
                        <PassoSupabase pagina={paginaSupabase(urlSite)} dica={l.dica} onAbrirChaves={() => void ponte.abrirChaves(ret(area.current)).catch(() => {})} />
                        <div className="at-ligar__campo">
                          <label htmlFor="chave-supabase" className="at-ligar__oculto">Chave do Supabase</label>
                          <input id="chave-supabase" type="password" autoComplete="off" spellCheck={false} placeholder="sbp_…" value={chave} onChange={(e) => setChave(e.target.value)} />
                          <Botao onClick={() => void enviarChave()} disabled={!chave.trim() || testando}>{testando ? 'Conferindo…' : 'Pronto'}</Botao>
                        </div>
                        {avisoChave && <p className="at-ativ__erro" role="alert">{avisoChave}</p>}
                        <span className="at-ativ__txt">A chave fica guardada {palavras().cofre}, nunca num arquivo. Dá para apagar quando quiser, no próprio site.</span>
                        <PlanoB desde={x.desde ?? null} onAbrir={() => void ponte.siteFora('supabase')} />
                      </div>
                      )
                    )}
                  </div>
                )
              })}
              {resend && <div className={fora(true).trim() || undefined}><ResendConta ponte={resend} onde={() => ret(area.current)} /></div>}
              {aviso && <p className="at-ativ__erro" role="alert">{aviso}</p>}
              <div className={`at-ativ__rodape at-claude__acoes${fora(true)}`}>
                <Botao variante="secundario" onClick={onVoltar}>← Voltar</Botao>
                {faltam === 0
                  ? <Botao onClick={onContinuar}>{rotuloContinuar}</Botao>
                  : <span className="at-ativ__txt">{faltam === 1 ? 'Falta 1 conta' : `Faltam ${faltam} contas`}. Sem elas o Atlas constrói, mas não consegue guardar nem publicar.</span>}
              </div>
            </div>
            <div className={`at-ligar__site${foco ? ' at-ligar__site--aceso' : fora(true)}`}>
              {foco
                ? <div className="at-ligar__aqui" role="status"><span className="at-ligar__pulso at-ligar__pulso--dentro" aria-hidden="true" /><span><b>É aqui.</b> Este é o site {foco.artigo === 'a' ? 'da' : 'do'} {foco.nome}, aberto dentro do Atlas. Toque no que está aceso.</span></div>
                : <span className="at-ativ__txt">O site de cada conta abre aqui quando você clicar em Ligar.</span>}
              <div ref={area} className="at-ligar__area" aria-hidden={!foco}>
                {!foco && <span className="at-ativ__txt">Você nunca digita comando nem senha aqui. O Atlas só recebe a permissão que você der no site.</span>}
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  )
}

/** "Abrir no meu navegador" é o plano B: só aparece depois de 1 minuto, para não puxar o olhar para fora do Atlas (Rafael, 28/11/2026). */
export function PlanoB({ desde, onAbrir }: { desde: number | null; onAbrir: () => void }) {
  const agora = useRelogio()
  if (desde !== null && agora - desde < 60_000) return null
  return <button type="button" className="at-ativ__link at-ligar__planob" onClick={onAbrir}>O site não abriu direito? Abrir no meu navegador</button>
}

/** Quanto o código ainda vale (a barra esvazia) e o sinal de vida da conferência automática. */
export function ValidadeCodigo({ desde, cadaS }: { desde: number | null; cadaS: number }) {
  const agora = useRelogio()
  const resta = desde ? Math.max(0, VALIDADE_CODIGO_S - Math.floor((agora - desde) / 1000)) : VALIDADE_CODIGO_S
  const mmss = `${Math.floor(resta / 60)}:${String(resta % 60).padStart(2, '0')}`
  return (
    <Progresso rotulo="Validade do código" semPct relogio={agora} pct={(resta / VALIDADE_CODIGO_S) * 100}
      agora={resta > 0 ? `Código vale mais ${mmss}` : 'O código venceu'}
      pulso={resta > 0 ? `Conferindo a cada ${cadaS} s se você já confirmou` : 'Toque em Tentar de novo para pegar um código novo'} />
  )
}

/** A instrução do Supabase de acordo com a página aberta ao lado. Antes era sempre "Generate new token", mesmo com o site no "entrar". */
const ERRO_CODIGO_SUPABASE: Record<string, string> = {
  codigo: 'O Supabase não reconheceu esse código. Confira no site ao lado e digite de novo, igualzinho.',
  'sem-pedido': 'Esse código já passou do tempo. Abri a página de novo: digite o código novo que apareceu.',
  'sem-internet': 'Não consegui falar com o Supabase agora. Confira a internet e toque em Pronto de novo.',
  resposta: 'O Supabase respondeu de um jeito que eu não esperava. Toque em "Abrir a página de novo" e digite o código novo.',
  recusada: 'O Supabase criou a chave, mas recusou na conferência. Toque em "Abrir a página de novo" e digite o código novo.',
  formato: 'O Supabase respondeu de um jeito que eu não esperava. Toque em "Abrir a página de novo" e digite o código novo.',
}

/**
 * Supabase sem criar chave (Luiz, 03/12/2026): a pessoa entra na conta no site e digita o código curto que aparece. O Supabase
 * cria a chave e o Atlas guarda sozinho. Código vencido: o Atlas abre a página de novo e pede o código novo.
 */
export function EntrarSupabase({ ponte, abrir, onLigado, onColarChave, idCampo, intervaloMs = 1500 }: { ponte: PonteLigarContas; abrir: () => Promise<void>; onLigado: () => void; onColarChave: () => void; idCampo: string; intervaloMs?: number }) {
  // O cliente só entra na conta (Luiz, 04/12/2026): o Atlas lê o código no site ao lado e liga sozinho. A tela pergunta de tempos
  // em tempos se já ligou; o campo do código fica como reserva (site aberto no navegador do computador, ou leitura que não achou).
  const ligou = useRef(onLigado)
  useEffect(() => { ligou.current = onLigado }, [onLigado])
  useEffect(() => {
    if (!ponte.supabaseSozinho) return
    let vivo = true
    const t = setInterval(() => { void ponte.supabaseSozinho!().then((r) => { if (vivo && r.ligado) { vivo = false; clearInterval(t); ligou.current() } }, () => {}) }, intervaloMs)
    return () => { vivo = false; clearInterval(t) }
  }, [ponte, intervaloMs])
  const [codigo, setCodigo] = useState('')
  const [aviso, setAviso] = useState('')
  const [conferindo, setConferindo] = useState(false)
  const enviar = async () => {
    setAviso(''); setConferindo(true)
    try {
      const r = await ponte.supabaseCodigo!(codigo.trim())
      if (r.ok) { setCodigo(''); onLigado(); return }
      if (r.motivo === 'sem-pedido') { setCodigo(''); void abrir().catch(() => {}) }
      setAviso(ERRO_CODIGO_SUPABASE[r.motivo] ?? ERRO_CODIGO_SUPABASE.resposta)
    } catch (e) { setAviso(textoDaTrava(e, 'Não consegui conferir o código.')) } finally { setConferindo(false) }
  }
  return <>
    {ponte.supabaseSozinho
      ? <>
          <span>No site ao lado, entre na sua conta do Supabase. É só isso: o Atlas pega o código que o site mostra e liga sozinho.</span>
          <span className="at-ativ__txt">Se não ligar alguns segundos depois de você entrar, digite aqui embaixo o código curto que o site mostrar.</span>
        </>
      : <span>No site ao lado, entre na sua conta do Supabase. Logo depois o site mostra um <b>código curto</b>: digite ele aqui embaixo e pronto.</span>}
    <span className="at-ativ__txt">Você não precisa criar nem copiar chave nenhuma: o Supabase cria e o Atlas guarda sozinho, {palavras().cofre}.</span>
    <div className="at-ligar__campo">
      <label htmlFor={idCampo} className="at-ligar__oculto">Código do Supabase</label>
      <input id={idCampo} autoComplete="off" spellCheck={false} placeholder="Ex.: ab12cd34" value={codigo} onChange={(e) => setCodigo(e.target.value)} />
      <Botao onClick={() => void enviar()} disabled={!codigo.trim() || conferindo}>{conferindo ? 'Conferindo…' : 'Pronto'}</Botao>
    </div>
    {aviso && <p className="at-ativ__erro" role="alert">{aviso}</p>}
    <span className="at-ligar__reserva">
      <button type="button" className="at-ligar__link" onClick={() => { setAviso(''); void abrir().catch(() => {}) }}>Abrir a página de novo</button>
      <button type="button" className="at-ligar__link" onClick={onColarChave}>Prefiro colar uma chave</button>
    </span>
  </>
}

export function PassoSupabase({ pagina, dica, onAbrirChaves }: { pagina: ReturnType<typeof paginaSupabase>; dica: { en: string; pt: string }; onAbrirChaves: () => void }) {
  if (pagina === 'entrar') return <>
    <span>Primeiro, entre no Supabase: no site ao lado, clique em <b>Continue with GitHub</b> (o botão aceso). Depois o site mostra a página das chaves.</span>
    <span className="at-ligar__trad"><b>Continue with GitHub</b> quer dizer <b>"Entrar com o GitHub"</b></span>
  </>
  if (pagina === 'github-entrar') return <span>O GitHub pediu para você entrar. No site ao lado, escreva o seu e-mail e a sua senha do GitHub e clique em <b>Sign in</b>. A senha vai direto para o GitHub: o Atlas não vê.</span>
  if (pagina === 'autorizar') return <>
    <span>No site ao lado, clique no botão verde <b>Authorize supabase</b>. Isso só deixa o Supabase saber quem você é.</span>
    <span className="at-ligar__trad"><b>Authorize</b> quer dizer <b>"Permitir"</b></span>
  </>
  if (pagina === 'painel') return <>
    <span>Pronto, você entrou! Agora toque aqui para o site ao lado ir até a página das chaves.</span>
    <Botao variante="secundario" onClick={onAbrirChaves}>Abrir a página das chaves</Botao>
  </>
  return <>
    <span>No site ao lado, clique em <b>Generate new token</b>, escreva <b>Atlas</b> no nome, clique em <b>Generate token</b> e copie a chave. Depois cole aqui.</span>
    <span className="at-ligar__trad"><b>{dica.en}</b> quer dizer <b>"{dica.pt}"</b></span>
  </>
}
