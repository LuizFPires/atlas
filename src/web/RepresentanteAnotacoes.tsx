// Luiz, 13/12/2026 (14h22): anotações em cartões (ideia 4 das referências de CRM, tela "Notes" do Venture).
// Tudo o que ele anotou de todos os contatos num quadro só: busca, filtro por tipo e "Nova anotação" (texto com microfone).
import { fusoDaTela, localDaTela } from '../i18n/formato'
import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Icone, Microfone, useVoz, type NomeIcone } from '../ui'
import type { Anotacao, RepresentanteApi } from './representante-api'
import { TIPOS_ATIVIDADE, type Contato, type TipoAtividade } from './representante-crm'

const ICONE: Record<TipoAtividade, NomeIcone> = { whatsapp: 'whatsapp', ligacao: 'telefone', reuniao: 'calendario', email: 'email', nota: 'lista' }
const nomeTipo = (t: TipoAtividade) => TIPOS_ATIVIDADE.find((x) => x.id === t)?.nome ?? t
const semAcento = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
const hora = (iso: string) => new Date(iso).toLocaleTimeString(localDaTela(), { timeZone: fusoDaTela(), hour: '2-digit', minute: '2-digit' })
const diaDe = (iso: string | number) => new Date(new Date(iso).getTime() - 3 * 3600_000).toISOString().slice(0, 10)
/** Título de cada dia da linha do tempo: "Hoje", "Ontem" ou o dia por extenso (horário de Brasília). */
function nomeDoDia(dia: string): string {
  const hoje = diaDe(Date.now()), ontem = diaDe(Date.now() - 86_400_000)
  if (dia === hoje) return 'Hoje'
  if (dia === ontem) return 'Ontem'
  const txt = new Date(`${dia}T12:00:00Z`).toLocaleDateString(localDaTela(), { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long', ...(dia.slice(0, 4) !== hoje.slice(0, 4) ? { year: 'numeric' } : {}) })
  return txt.charAt(0).toUpperCase() + txt.slice(1)
}

export function Anotacoes({ api, podeMexer }: { api: RepresentanteApi; podeMexer: boolean }) {
  const [lista, setLista] = useState<Anotacao[] | null>(null)
  const [erro, setErro] = useState('')
  const [busca, setBusca] = useState('')
  const [tipo, setTipo] = useState<TipoAtividade | 'todas'>('todas')
  const [nova, setNova] = useState(false)
  const [versao, setVersao] = useState(0)
  // Luiz, 13/12/2026 (17h12): anotação resolvida vai para "Arquivadas"; dá para ver e trazer de volta a qualquer hora.
  const [vista, setVista] = useState<'ativas' | 'arquivadas'>('ativas')
  useEffect(() => {
    let vivo = true
    void api.anotacoes().then((r) => { if (!vivo) return; if (r.ok) setLista(r.atividades); else setErro(r.mensagem) })
    return () => { vivo = false }
  }, [api, versao])
  const q = semAcento(busca.trim())
  const daVista = useMemo(() => (lista ?? []).filter((a) => (vista === 'arquivadas') === !!a.arquivada_em), [lista, vista])
  const visiveis = useMemo(() => daVista.filter((a) => (tipo === 'todas' || a.tipo === tipo) && (!q || semAcento(`${a.descricao} ${a.contato_nome ?? ''} ${a.contato_empresa ?? ''}`).includes(q))), [daVista, tipo, q])
  const dias = useMemo(() => { const g = new Map<string, Anotacao[]>(); for (const a of visiveis) { const d = diaDe(a.ocorreu_em); g.set(d, [...(g.get(d) ?? []), a]) } return [...g.entries()] }, [visiveis])
  const arquivadas = (lista ?? []).filter((a) => a.arquivada_em).length
  const arquivar = async (a: Anotacao, sim: boolean) => {
    const r = await api.arquivarAnotacao(a.id, sim)
    if (!r.ok) { setErro(r.mensagem); return }
    setErro(''); setLista((l) => (l ?? []).map((x) => (x.id === a.id ? { ...x, arquivada_em: r.atividade.arquivada_em ?? null } : x)))
  }
  return (
    <div className="cr">
      <div className="ad-titulo cr-topo">
        <div><h1>Anotações</h1><span className="ad-mute">tudo o que você anotou, de todos os contatos</span></div>
        <label className="cr-busca"><Icone nome="lupa" tamanho={16} /><span className="crm-so-leitor">Buscar nas anotações</span><input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar texto, nome, empresa…" /></label>
        {podeMexer && <button type="button" className="ad-botao ad-botao--lime" onClick={() => setNova(true)}><Icone nome="mais" tamanho={16} />Nova anotação</button>}
      </div>
      <div className="tl-barra">
        <div className="cr-chips" role="group" aria-label="Filtrar por tipo">
          <button type="button" className="nc-chip" aria-pressed={tipo === 'todas'} onClick={() => setTipo('todas')}>Todas<b>{daVista.length}</b></button>
          {TIPOS_ATIVIDADE.map((t) => <button key={t.id} type="button" className="nc-chip" aria-pressed={tipo === t.id} onClick={() => setTipo(t.id)}>{t.nome}<b>{daVista.filter((a) => a.tipo === t.id).length}</b></button>)}
        </div>
        <div className="cr-jeito" role="group" aria-label="Quais anotações">
          <button type="button" aria-pressed={vista === 'ativas'} onClick={() => setVista('ativas')}>Ativas</button>
          <button type="button" aria-pressed={vista === 'arquivadas'} onClick={() => setVista('arquivadas')}>{`Arquivadas (${arquivadas})`}</button>
        </div>
      </div>
      {erro && <p role="alert" className="ad-erro">{erro}</p>}
      {!lista && !erro && <p role="status" className="ad-mute">Carregando as suas anotações…</p>}
      {lista && lista.length === 0 && <p className="ad-mute">Nenhuma anotação ainda. Elas aparecem aqui quando você registra uma conversa, uma ligação ou uma nota num contato.</p>}
      {lista && lista.length > 0 && visiveis.length === 0 && <p className="ad-mute">{vista === 'arquivadas' && !arquivadas ? 'Nenhuma anotação arquivada. Quando uma anotação estiver resolvida, toque em “Arquivar” nela.' : 'Nada com essa busca ou esse filtro.'}</p>}
      <section className="tl" aria-label="Suas anotações">
        {dias.map(([dia, itens]) => (
          <div key={dia} className="tl-dia">
            <h2 className="tl-titulo">{nomeDoDia(dia)}</h2>
            <ol className="tl-lista">
              {itens.map((a) => (
                <li key={a.id}>
                  <article className={`tl-item an--${a.tipo}`}>
                    <time className="tl-hora ad-num" dateTime={a.ocorreu_em}>{hora(a.ocorreu_em)}</time>
                    <span className="tl-ponto" aria-hidden="true"><Icone nome={ICONE[a.tipo]} tamanho={14} /></span>
                    <div className="tl-corpo">
                      <div className="tl-cab"><span className="an-tag">{nomeTipo(a.tipo)}</span><b>{a.contato_nome ?? 'Contato apagado'}</b>{a.contato_empresa && <span className="ad-mute2">{a.contato_empresa}</span>}</div>
                      <p className="an-texto">{a.descricao}</p>
                    </div>
                    {podeMexer && <button type="button" className="ad-link tl-arquivar" aria-label={`${a.arquivada_em ? 'Desarquivar' : 'Arquivar'} a anotação de ${a.contato_nome ?? 'contato apagado'}`} onClick={() => void arquivar(a, !a.arquivada_em)}>{a.arquivada_em ? 'Desarquivar' : 'Arquivar'}</button>}
                  </article>
                </li>
              ))}
            </ol>
          </div>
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
