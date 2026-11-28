// Entrevistas na gaveta lateral, com a mesma cara do protótipo aprovado (TI1TestarIdeia, Luiz em 28/11/2026): uma etiqueta
// para cada conversa aberta (com quantas perguntas), a conversa do agente escolhido com o histórico salvo no teste, e a lista
// para procurar outro agente (prós e contras) sem perder nada. No celular vira uma folha que sobe de baixo (CSS).
import { useEffect, useMemo, useRef, useState } from 'react'
import { Microfone, useVoz } from '../ui'
import { textoDaTrava } from './explicar-trava'
import type { AgenteNaCena, MensagemEntrevista, PonteTestar } from './ponte-testar'

type Filtro = 'todos' | 'usaria' | 'nao' | 'duvida' | 'mudou'
const FILTROS: { id: Filtro; nome: string }[] = [{ id: 'todos', nome: 'Todos' }, { id: 'usaria', nome: 'A favor' }, { id: 'nao', nome: 'Contra' }, { id: 'duvida', nome: 'Em dúvida' }, { id: 'mudou', nome: 'Mudou de ideia' }]
const SUGESTOES: Record<'usaria' | 'nao' | 'duvida', string[]> = {
  usaria: ['O que mais te agradou?', 'Quanto pagaria, de verdade?', 'O que faria você desistir?'],
  nao: ['Por que você não usaria?', 'O que faria você mudar de ideia?', 'Quanto pagaria, de verdade?'],
  duvida: ['O que falta para você decidir?', 'O que mais te incomodou?', 'Quanto pagaria, de verdade?'],
}
const rotulo = (a: AgenteNaCena) => (a.mudou ? 'MUDOU DE IDEIA' : a.r === 'usaria' ? 'A FAVOR' : a.r === 'nao' ? 'CONTRA' : 'EM DÚVIDA')
const cor = (a: AgenteNaCena) => (a.r === 'usaria' ? 'var(--azul)' : a.r === 'nao' ? 'var(--verm)' : '#6B7280')
const quem = (a: AgenteNaCena) => `${a.nome}, ${a.idade}`
const sobre = (a: AgenteNaCena) => Object.values(a.tracos).slice(0, 2).join(' · ')
const Selo = ({ a }: { a: AgenteNaCena }) => <span className={`ti-tag${a.mudou ? ' ok' : ''}`} style={{ marginLeft: 'auto', ...(a.mudou ? {} : { color: cor(a) }) }}>{rotulo(a)}</span>

interface Props { pasta: string; n: number; ponte: PonteTestar; agentes: AgenteNaCena[]; aberto: string | 'lista'; busca?: string; onFechar: () => void }

export function GavetaEntrevistas({ pasta, n, ponte, agentes, aberto, busca = '', onFechar }: Props) {
  const [conversas, setConversas] = useState<Record<string, MensagemEntrevista[]>>({})
  const [abertos, setAbertos] = useState<string[]>(aberto === 'lista' ? [] : [aberto])
  const [atual, setAtual] = useState<string | 'lista'>(aberto)
  const [campo, setCampo] = useState('')
  const [esperando, setEsperando] = useState<string | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [q, setQ] = useState(busca)
  const [filtro, setFiltro] = useState<Filtro>('todos')
  const fim = useRef<HTMLDivElement>(null)
  const porId = useMemo(() => new Map(agentes.map((a) => [a.id, a])), [agentes])
  const { gravando, alternar, suportado } = useVoz((falado) => setCampo((c) => [c, falado].filter(Boolean).join(' ')))

  // conversas já salvas neste teste viram etiquetas
  useEffect(() => {
    let vivo = true
    ponte.entrevistas(pasta, n).then((c) => {
      if (!vivo) return
      setConversas(c)
      setAbertos((ab) => [...ab, ...Object.keys(c).filter((id) => !ab.includes(id) && c[id]?.length)])
    }, () => {})
    return () => { vivo = false }
  }, [ponte, pasta, n])
  useEffect(() => { fim.current?.scrollIntoView?.({ block: 'end' }) }, [conversas, atual, esperando])
  useEffect(() => { const f = (e: KeyboardEvent) => { if (e.key === 'Escape') onFechar() }; window.addEventListener('keydown', f); return () => window.removeEventListener('keydown', f) }, [onFechar])

  const abrir = (id: string) => { setAbertos((ab) => (ab.includes(id) ? ab : [...ab, id])); setAtual(id); setErro(null) }
  const perguntar = (texto: string) => {
    if (atual === 'lista' || esperando) return
    const id = atual
    const t = texto.trim()
    if (!t) return
    setEsperando(id); setErro(null); setCampo('')
    ponte.entrevistar(pasta, n, id, t).then(
      ({ resposta }) => { const em = new Date().toISOString(); setConversas((c) => ({ ...c, [id]: [...(c[id] ?? []), { de: 'voce', texto: t, em }, { de: 'agente', texto: resposta, em }] })); setEsperando(null) },
      (e) => { setCampo(t); setErro(textoDaTrava(e, 'A entrevista')); setEsperando(null) },
    )
  }
  const a = atual === 'lista' ? null : porId.get(atual) ?? null
  const msgs = a ? conversas[a.id] ?? [] : []
  const termo = q.trim().toLocaleLowerCase('pt-BR')
  const lista = agentes.filter((x) => (filtro === 'todos' || (filtro === 'mudou' ? x.mudou : x.r === filtro)) && (!termo || `${x.nome} ${x.idade} ${Object.values(x.tracos).join(' ')} ${x.fala ?? ''}`.toLocaleLowerCase('pt-BR').includes(termo)))

  return (
    <>
      <div className="ti-sombra" onClick={onFechar} />
      <aside className="ti-gv" role="dialog" aria-label="Entrevistas com os agentes">
        <div className="ti-gv-topo"><span className="ti-r">CONVERSAS · TESTE {n}</span><button type="button" className="ti-bt mini" onClick={onFechar}>Fechar ✕</button></div>
        <div className="ti-gv-tips" role="tablist">
          {abertos.map((id) => {
            const x = porId.get(id)
            if (!x) return null
            const perguntas = Math.floor((conversas[id]?.length ?? 0) / 2)
            return <button key={id} type="button" role="tab" aria-label={quem(x)} aria-selected={atual === id} className="ti-tip" onClick={() => setAtual(id)}><i style={{ ['--c' as string]: cor(x) }}>{x.nome.charAt(0)}</i>{x.nome} <small>{perguntas}</small></button>
          })}
          <button type="button" role="tab" aria-selected={atual === 'lista'} className="ti-tip" onClick={() => setAtual('lista')}>+ outro agente</button>
        </div>
        {atual === 'lista' ? (
          <div className="ti-gv-lista">
            <div className="ti-gv-busca">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Procurar por nome, profissão, cidade ou o que disse…" aria-label="Procurar agente" />
            </div>
            <div className="ti-gv-filtros">{FILTROS.map((f) => <button key={f.id} type="button" aria-pressed={filtro === f.id} onClick={() => setFiltro(f.id)}>{f.nome}</button>)}</div>
            <div className="ti-gv-itens">
              {lista.slice(0, 80).map((x) => (
                <button key={x.id} type="button" className="ti-gv-it" onClick={() => abrir(x.id)}>
                  <span className="ti-av" style={{ ['--c' as string]: cor(x) }}>{x.nome.charAt(0)}</span>
                  <b>{quem(x)}</b>
                  <span className="ti-tag" style={x.mudou ? { color: 'var(--lime)' } : { color: cor(x) }}>{rotulo(x)}</span>
                  <q>{sobre(x)}{x.fala ? ` · “${x.fala}”` : ''}</q>
                </button>
              ))}
              {lista.length === 0 && <span className="ti-nota">Ninguém com essa busca.</span>}
              {lista.length > 80 && <span className="ti-nota">Mostrando 80 de {lista.length}. Procure pelo nome para achar outro.</span>}
            </div>
          </div>
        ) : a && (
          <>
            <div className="ti-gv-quem"><span className="ti-av" style={{ ['--c' as string]: cor(a) }}>{a.nome.charAt(0)}</span><div><b>{quem(a)}</b>{Object.values(a.tracos).join(' · ')}</div><Selo a={a} /></div>
            <div className="ti-gv-chat" aria-live="polite">
              {a.fala && <div className="ti-msg ela"><small>Ao olhar as telas</small>{a.fala}</div>}
              {msgs.map((m, i) => <div key={i} className={`ti-msg ${m.de === 'voce' ? 'eu' : 'ela'}`}>{m.texto}</div>)}
              {esperando === a.id && <div className="ti-msg ela esp">{a.nome} está pensando…</div>}
              <div ref={fim} />
            </div>
            {erro && <p className="ti-erro" role="alert">{erro}</p>}
            <div className="ti-gv-sug">{SUGESTOES[a.r ?? 'duvida'].map((s) => <button key={s} type="button" disabled={!!esperando} onClick={() => perguntar(s)}>{s}</button>)}</div>
            <form className="ti-gv-in" onSubmit={(e) => { e.preventDefault(); perguntar(campo) }}>
              <textarea className="ti-gv-campo" value={campo} onChange={(e) => setCampo(e.target.value)} rows={1} placeholder="Pergunte ou fale pelo microfone…" aria-label="Sua pergunta" onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); perguntar(campo) } }} />
              {suportado && <Microfone gravando={gravando} onAlternar={alternar} />}
              <button type="submit" className="ti-bt lime" disabled={!!esperando || !campo.trim()}>Perguntar</button>
            </form>
          </>
        )}
        <span className="ti-nota">É um agente de IA fazendo um papel, não uma pessoa real. As conversas ficam salvas neste teste.</span>
      </aside>
    </>
  )
}
