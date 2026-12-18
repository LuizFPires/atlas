import { useEffect, useId, useState } from 'react'
import { CampoFalado, Icone, Microfone, useVoz } from '../ui'
import { Esperando } from '../ui/Progresso'
import './ver-prototipo.css'

type Estado = { fase: 'carregando' } | { fase: 'ok'; nome: string; documento: string; ate: string; comentar: boolean } | { fase: 'erro'; texto: string }

/** O documento tem de ser o protótipo do Atlas (CSP sem script logo no começo); qualquer outra coisa não é mostrada. */
const protegido = (d: unknown): d is string => typeof d === 'string' && /^<!doctype html><meta http-equiv="Content-Security-Policy" content="default-src 'none'/.test(d)

/** Nomes das telas a partir dos ids das seções (tela-agenda-do-dia → "Agenda do dia"), para a pessoa dizer de qual fala. */
export function telasDoDocumento(doc: string): string[] {
  const nomes = new Set<string>()
  for (const m of doc.matchAll(/<section id="tela-([a-z0-9][a-z0-9-]{0,40})"/g)) {
    const t = m[1].replace(/-+/g, ' ').trim()
    if (t) nomes.add(t.charAt(0).toUpperCase() + t.slice(1))
    if (nomes.size >= 200) break
  }
  return [...nomes]
}

/**
 * /p/<token>: o protótipo navegável que o cliente mandou para o celular (link provisório de 7 dias).
 * O HTML é NÃO confiável: só vive dentro de um iframe com sandbox vazio (sem script), em tela cheia.
 * Grupo A2 (17/12/2026): quem recebeu o link pode comentar; o comentário vai para o computador de quem fez o protótipo.
 */
export function VerPrototipo({ token, api = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/+$/, ''), buscar = fetch }: { token: string; api?: string; buscar?: typeof fetch }) {
  const [e, setE] = useState<Estado>({ fase: 'carregando' })
  const [comentando, setComentando] = useState(false)
  useEffect(() => {
    let vivo = true
    void (async () => {
      try {
        if (!api) throw new Error('sem-api')
        const r = await buscar(`${api}/prototipo/ver`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token }) })
        const d = (await r.json().catch(() => ({}))) as { nome?: string; documento?: unknown; expira_em?: string; mensagem?: string; comentar?: boolean }
        if (!vivo) return
        if (!r.ok) { setE({ fase: 'erro', texto: d.mensagem ?? 'Esse link não existe.' }); return }
        if (!protegido(d.documento)) { setE({ fase: 'erro', texto: 'Esse protótipo não pôde ser aberto.' }); return }
        const ate = d.expira_em ? new Date(d.expira_em).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit' }) : ''
        setE({ fase: 'ok', nome: String(d.nome ?? 'Protótipo').slice(0, 60), documento: d.documento, ate, comentar: d.comentar === true })
      } catch { if (vivo) setE({ fase: 'erro', texto: 'Não consegui abrir o protótipo agora. Confira a internet e tente de novo.' }) }
    })()
    return () => { vivo = false }
  }, [token, api, buscar])

  if (e.fase === 'carregando') return <main className="vp vp--msg"><p role="status">Abrindo o protótipo…</p><div className="vp__prog"><Esperando rotulo="Abrindo o protótipo" agora="Buscando as telas" costume={[1, 8]} /></div></main>
  if (e.fase === 'erro') return <main className="vp vp--msg"><b>ATLAS</b><p role="alert">{e.texto}</p></main>
  return (
    <main className="vp">
      <header className="vp__faixa">
        <b>ATLAS</b><span>Protótipo · {e.nome}{e.ate && ` · vale até ${e.ate}`}</span>
        {e.comentar && <button type="button" className="vp__comentar" aria-expanded={comentando} onClick={() => setComentando((c) => !c)}><Icone nome="lapis" tamanho={14} /> Comentar</button>}
      </header>
      <iframe className="vp__quadro" title={`Protótipo do ${e.nome}`} sandbox="" srcDoc={e.documento} referrerPolicy="no-referrer" />
      {e.comentar && comentando && <Comentario token={token} api={api!} buscar={buscar} telas={telasDoDocumento(e.documento)} onFechar={() => setComentando(false)} />}
    </main>
  )
}

function Comentario({ token, api, buscar, telas, onFechar }: { token: string; api: string; buscar: typeof fetch; telas: string[]; onFechar: () => void }) {
  const idTela = useId(), idTexto = useId()
  const [nome, setNome] = useState('')
  const [tela, setTela] = useState('')
  const [texto, setTexto] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [recado, setRecado] = useState<{ ok: boolean; texto: string } | null>(null)
  const { gravando, alternar } = useVoz((falado) => setTexto((t) => [t, falado].filter(Boolean).join(' ')), 'pt-BR')
  const pode = !!nome.trim() && !!texto.trim() && !enviando
  const mandar = async () => {
    if (!pode) return
    setEnviando(true); setRecado(null)
    try {
      const r = await buscar(`${api}/prototipo/comentar`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token, nome: nome.trim(), tela, texto: texto.trim() }) })
      const d = (await r.json().catch(() => ({}))) as { mensagem?: string }
      if (!r.ok) { setRecado({ ok: false, texto: d.mensagem ?? 'Não deu para mandar agora. Tente de novo em instantes.' }); return }
      setTexto('')
      setRecado({ ok: true, texto: 'Comentário enviado. Quem fez o protótipo vai ver no Atlas.' })
    } catch { setRecado({ ok: false, texto: 'Não deu para mandar agora. Confira a internet e tente de novo.' }) } finally { setEnviando(false) }
  }
  return (
    <section className="vp__painel" aria-label="Comentar o protótipo">
      <div className="vp__painel-cab"><b>Comentar o protótipo</b><button type="button" className="vp__x" aria-label="Fechar o comentário" onClick={onFechar}><Icone nome="x" tamanho={16} /></button></div>
      <form onSubmit={(ev) => { ev.preventDefault(); void mandar() }}>
        <CampoFalado rotulo="Seu nome" valor={nome} onChange={setNome} autoComplete="name" falar={false} />
        <label className="vp__rotulo" htmlFor={idTela}>Sobre qual tela</label>
        <select id={idTela} className="vp__select" value={tela} onChange={(ev) => setTela(ev.target.value)}>
          <option value="">No geral</option>
          {telas.map((t) => <option key={t} value={t}>{t}</option>)}
        </select>
        <label className="vp__rotulo" htmlFor={idTexto}>Seu comentário</label>
        <div className="vp__texto">
          <textarea id={idTexto} rows={4} maxLength={1000} value={texto} onChange={(ev) => setTexto(ev.target.value)} />
          <Microfone gravando={gravando} onAlternar={alternar} className="at-mic--campo" />
        </div>
        {recado && <p className={recado.ok ? 'vp__ok' : 'vp__erro'} role={recado.ok ? 'status' : 'alert'}>{recado.texto}</p>}
        <button type="submit" className="vp__mandar" disabled={!pode}>{enviando ? 'Mandando…' : 'Mandar comentário'}</button>
      </form>
    </section>
  )
}
