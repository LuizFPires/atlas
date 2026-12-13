// Luiz, 13/12/2026 (14h22): anotações em cartões (ideia 4 das referências de CRM, tela "Notes" do Venture).
// Tudo o que ele anotou de todos os contatos num quadro só: busca, filtro por tipo e "Nova anotação" (texto com microfone).
import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Icone, Microfone, useVoz, type NomeIcone } from '../ui'
import type { Anotacao, RepresentanteApi } from './representante-api'
import { TIPOS_ATIVIDADE, type Contato, type TipoAtividade } from './representante-crm'

const ICONE: Record<TipoAtividade, NomeIcone> = { whatsapp: 'whatsapp', ligacao: 'telefone', reuniao: 'calendario', email: 'email', nota: 'lista' }
const nomeTipo = (t: TipoAtividade) => TIPOS_ATIVIDADE.find((x) => x.id === t)?.nome ?? t
const semAcento = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
const quando = (iso: string) => new Date(iso).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })

export function Anotacoes({ api, podeMexer }: { api: RepresentanteApi; podeMexer: boolean }) {
  const [lista, setLista] = useState<Anotacao[] | null>(null)
  const [erro, setErro] = useState('')
  const [busca, setBusca] = useState('')
  const [tipo, setTipo] = useState<TipoAtividade | 'todas'>('todas')
  const [nova, setNova] = useState(false)
  const [versao, setVersao] = useState(0)
  useEffect(() => {
    let vivo = true
    void api.anotacoes().then((r) => { if (!vivo) return; if (r.ok) setLista(r.atividades); else setErro(r.mensagem) })
    return () => { vivo = false }
  }, [api, versao])
  const q = semAcento(busca.trim())
  const visiveis = useMemo(() => (lista ?? []).filter((a) => (tipo === 'todas' || a.tipo === tipo) && (!q || semAcento(`${a.descricao} ${a.contato_nome ?? ''} ${a.contato_empresa ?? ''}`).includes(q))), [lista, tipo, q])
  return (
    <div className="cr">
      <div className="ad-titulo cr-topo">
        <div><h1>Anotações</h1><span className="ad-mute">tudo o que você anotou, de todos os contatos</span></div>
        <label className="cr-busca"><Icone nome="lupa" tamanho={16} /><span className="crm-so-leitor">Buscar nas anotações</span><input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar texto, nome, empresa…" /></label>
        {podeMexer && <button type="button" className="ad-botao ad-botao--lime" onClick={() => setNova(true)}><Icone nome="mais" tamanho={16} />Nova anotação</button>}
      </div>
      <div className="cr-chips" role="group" aria-label="Filtrar por tipo">
        <button type="button" className="nc-chip" aria-pressed={tipo === 'todas'} onClick={() => setTipo('todas')}>Todas<b>{lista?.length ?? 0}</b></button>
        {TIPOS_ATIVIDADE.map((t) => <button key={t.id} type="button" className="nc-chip" aria-pressed={tipo === t.id} onClick={() => setTipo(t.id)}>{t.nome}<b>{(lista ?? []).filter((a) => a.tipo === t.id).length}</b></button>)}
      </div>
      {erro && <p role="alert" className="ad-erro">{erro}</p>}
      {!lista && !erro && <p role="status" className="ad-mute">Carregando as suas anotações…</p>}
      {lista && lista.length === 0 && <p className="ad-mute">Nenhuma anotação ainda. Elas aparecem aqui quando você registra uma conversa, uma ligação ou uma nota num contato.</p>}
      {lista && lista.length > 0 && visiveis.length === 0 && <p className="ad-mute">Nada com essa busca ou esse filtro.</p>}
      <section className="an-quadro" aria-label="Suas anotações">
        {visiveis.map((a) => (
          <article key={a.id} className={`an-cartao an--${a.tipo}`}>
            <span className="an-tag"><Icone nome={ICONE[a.tipo]} tamanho={12} />{nomeTipo(a.tipo)}</span>
            <p className="an-texto">{a.descricao}</p>
            <footer><span className="cr-av">{(a.contato_nome ?? '?').split(/\s+/).map((x) => x[0]).join('').slice(0, 2).toUpperCase()}</span><span><b>{a.contato_nome ?? 'Contato apagado'}</b>{a.contato_empresa && <span className="ad-mute2">{a.contato_empresa}</span>}</span><time className="ad-mute2" dateTime={a.ocorreu_em}>{quando(a.ocorreu_em)}</time></footer>
          </article>
        ))}
      </section>
      {nova && <NovaAnotacao api={api} onFechar={() => setNova(false)} onGuardou={() => { setNova(false); setVersao((v) => v + 1) }} />}
    </div>
  )
}

function NovaAnotacao({ api, onFechar, onGuardou }: { api: RepresentanteApi; onFechar: () => void; onGuardou: () => void }) {
  const [contatos, setContatos] = useState<Contato[]>([])
  const [quem, setQuem] = useState('')
  const [texto, setTexto] = useState('')
  const [erro, setErro] = useState('')
  const [indo, setIndo] = useState(false)
  const { gravando, alternar, suportado } = useVoz((falado) => setTexto((t) => [t, falado].filter(Boolean).join(' ')))
  useEffect(() => { void api.crm().then((r) => { if (r.ok) setContatos([...r.contatos].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))) }) }, [api])
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onFechar() }
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [onFechar])
  const guardar = async (e: FormEvent) => {
    e.preventDefault()
    if (!quem || !texto.trim()) { setErro('Escolha de quem é e escreva a anotação.'); return }
    setIndo(true)
    const r = await api.criarAtividade({ contato_id: quem, tipo: 'nota', descricao: texto.trim() })
    setIndo(false)
    if (r.ok) onGuardou(); else setErro(r.mensagem)
  }
  return (
    <div className="ag-gaveta-fundo" onMouseDown={(e) => { if (e.target === e.currentTarget) onFechar() }}>
      <aside className="ag-gaveta" role="dialog" aria-modal="true" aria-label="Nova anotação">
        <div className="ag-gaveta-topo"><h2>Nova anotação</h2><button type="button" className="ad-gaveta-x" aria-label="Fechar" onClick={onFechar}><Icone nome="x" tamanho={18} /></button></div>
        {erro && <p role="alert" className="ad-erro">{erro}</p>}
        <form className="ag-coluna" onSubmit={guardar}>
          <label className="ad-campo"><span>De quem?</span>
            <select value={quem} onChange={(e) => setQuem(e.target.value)}>
              <option value="">Escolha o contato</option>
              {contatos.map((c) => <option key={c.id} value={c.id}>{c.empresa ? `${c.nome} · ${c.empresa}` : c.nome}</option>)}
            </select>
          </label>
          <label className="ad-campo md-texto"><span>Anotação</span>
            <span className="md-texto-caixa">
              <textarea rows={6} value={texto} placeholder="O que ficou combinado, o que ela precisa, quando falar de novo…" onChange={(e) => setTexto(e.target.value)} />
              {suportado && <Microfone gravando={gravando} onAlternar={alternar} className="at-mic--campo md-mic" />}
            </span>
          </label>
          <p className="ad-mute2">A anotação vai para o histórico desse contato e conta como “último contato” na Carteira.</p>
          <button type="submit" className="ad-botao ad-botao--lime" disabled={indo}>{indo ? 'Guardando…' : 'Guardar a anotação'}</button>
        </form>
      </aside>
    </div>
  )
}
