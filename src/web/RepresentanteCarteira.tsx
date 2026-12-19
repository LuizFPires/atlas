// Carteira do representante (Luiz, 13/12/2026): Contatos e Clientes num menu só, com as abas Leads e Clientes, para
// acompanhar cada um de perto — reunião marcada, último contato, quanto o cliente usa o Atlas — e agir na hora
// (WhatsApp, e-mail, ligar, parabenizar quem usa muito, oferecer ajuda a quem parou). Ideias da referência de CRM do Luiz.
import { localDaTela } from '../i18n/formato'
import { MandarMensagem, ModelosDeMensagem, type Destinatario } from './RepresentanteModelos'
import { modelosProntos, noIdioma, type ModeloMensagem } from './representante-modelos'
import { useEffect, useMemo, useState } from 'react'
import { Icone, type NomeIcone } from '../ui/Icone'
import type { ConversaRep } from './representante-agenda'
import type { MeuCliente, NivelDeUso, PainelDoRepresentante, RepresentanteApi } from './representante-api'
import { enriquecerLeads, type Lead } from './representante-carteira'
import { etapaDe, filtrarContatos, NOME_DO_PLANO } from './representante-crm'
import { FormContato, UmContato, useCrm } from './RepresentanteCrm'

const reais = (v: number) => v.toLocaleString(localDaTela(), { style: 'currency', currency: 'BRL', minimumFractionDigits: 2, maximumFractionDigits: 2 })
const primeiro = (nome: string) => nome.trim().split(/\s+/)[0]
const semAcento = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
const DIA = 86_400_000
const haQuanto = (iso: string | null | undefined, agora = Date.now()) => {
  if (!iso) return 'nunca'
  const d = Math.floor((agora - new Date(iso).getTime()) / DIA)
  if (d <= 0) { const h = Math.floor((agora - new Date(iso).getTime()) / 3600_000); return h <= 1 ? 'agora há pouco' : `há ${h} h` }
  return d === 1 ? 'ontem' : `há ${d} dias`
}
const whatsapp = (tel: string | null | undefined, texto: string) => { const n = (tel ?? '').replace(/\D/g, ''); return n.length >= 10 ? `https://wa.me/${n.length <= 11 ? `55${n}` : n}?text=${encodeURIComponent(texto)}` : null }
const email = (para: string, assunto: string, texto: string) => `mailto:${para}?subject=${encodeURIComponent(assunto)}&body=${encodeURIComponent(texto)}`

export const USO: Record<NivelDeUso, { nome: string; barras: number; cor: string }> = {
  muito_ativo: { nome: 'Muito ativo', barras: 5, cor: 'cr-uso--alto' },
  ativo: { nome: 'Ativo', barras: 4, cor: 'cr-uso--alto' },
  pouco_uso: { nome: 'Pouco uso', barras: 2, cor: 'cr-uso--medio' },
  parado: { nome: 'Parado', barras: 1, cor: 'cr-uso--baixo' },
}
const SITUACAO: Record<MeuCliente['situacao'], { texto: string; classe: string }> = {
  em_dia: { texto: 'Em dia', classe: 'ad-st--ok' }, atrasada: { texto: 'Atrasado', classe: 'ad-st--aviso' }, pausada: { texto: 'Pausado', classe: 'ad-st--aviso' }, cancelada: { texto: 'Cancelou', classe: 'ad-st--erro' },
}

type Aba = 'leads' | 'clientes'
type Jeito = 'lista' | 'cartoes'
const CHAVE_JEITO = 'atlas.representante.carteira-jeito'
const lerJeito = (): Jeito => { try { return localStorage.getItem(CHAVE_JEITO) === 'cartoes' ? 'cartoes' : 'lista' } catch { return 'lista' } }

type FiltroLead = 'todos' | 'reuniao' | 'esquecidos' | 'vencido' | 'sem_whatsapp'
type FiltroCliente = 'todos' | 'muito_ativo' | 'pouco_uso' | 'parado' | 'atrasados' | 'novos'
const FILTROS_LEAD: Array<{ id: FiltroLead; nome: string; f: (l: Lead) => boolean }> = [
  { id: 'todos', nome: 'Todos', f: () => true },
  { id: 'reuniao', nome: 'Reunião marcada', f: (l) => !!l.reuniao },
  { id: 'esquecidos', nome: 'Sem contato há 7+ dias', f: (l) => l.diasSemContato >= 7 },
  { id: 'vencido', nome: 'Retorno vencido', f: (l) => l.retornoVencido },
  { id: 'sem_whatsapp', nome: 'Sem WhatsApp', f: (l) => !(l.contato.telefone ?? '').replace(/\D/g, '') },
]
const FILTROS_CLIENTE: Array<{ id: FiltroCliente; nome: string; f: (c: MeuCliente) => boolean }> = [
  { id: 'todos', nome: 'Todos', f: () => true },
  { id: 'muito_ativo', nome: 'Muito ativos', f: (c) => c.uso === 'muito_ativo' },
  { id: 'pouco_uso', nome: 'Pouco uso', f: (c) => c.uso === 'pouco_uso' },
  { id: 'parado', nome: 'Parados', f: (c) => c.uso === 'parado' && c.situacao !== 'cancelada' },
  { id: 'atrasados', nome: 'Atrasados', f: (c) => c.situacao === 'atrasada' || c.situacao === 'pausada' },
  { id: 'novos', nome: 'Novos (30 dias)', f: (c) => !!c.desde && Date.now() - new Date(c.desde).getTime() <= 30 * DIA },
]

function Barras({ uso }: { uso: NivelDeUso }) {
  const u = USO[uso]
  return <span className={`cr-barras ${u.cor}`} aria-hidden="true">{[1, 2, 3, 4, 5].map((i) => <i key={i} className={i <= u.barras ? 'on' : ''} />)}</span>
}

function Acao({ href, icone, rotulo, texto, tom }: { href: string | null; icone: NomeIcone; rotulo: string; texto?: string; tom?: 'aviso' }) {
  if (!href) return null
  return <a className={`cr-acao ${texto ? 'cr-acao--texto' : ''} ${tom === 'aviso' ? 'cr-acao--aviso' : ''}`} href={href} target={href.startsWith('http') ? '_blank' : undefined} rel="noreferrer" aria-label={rotulo} title={rotulo}><Icone nome={icone} tamanho={16} />{texto && <span>{texto}</span>}</a>
}

export function Carteira({ api, p, podeMexer }: { api: RepresentanteApi; p: PainelDoRepresentante | null; podeMexer: boolean }) {
  const { crm, erro, recarregar } = useCrm(api)
  const [reunioes, setReunioes] = useState<ConversaRep[]>([])
  const [aba, setAba] = useState<Aba>('leads')
  const [jeito, setJeito] = useState<Jeito>(lerJeito)
  const [busca, setBusca] = useState('')
  const [fLead, setFLead] = useState<FiltroLead>('todos')
  const [fCli, setFCli] = useState<FiltroCliente>('todos')
  const [aberto, setAberto] = useState<string | null>(null)
  const [criando, setCriando] = useState(false)
  const [aviso, setAviso] = useState('')
  const [modelos, setModelos] = useState<readonly ModeloMensagem[]>(() => p?.modelos ?? modelosProntos())
  const [mensagem, setMensagem] = useState<Destinatario | null>(null)
  const [editandoModelos, setEditandoModelos] = useState(false)
  useEffect(() => {
    let vivo = true
    api.agenda().then((r) => { if (vivo && r.ok) setReunioes(r.proximas) })
    return () => { vivo = false }
  }, [api])
  const mudarJeito = (j: Jeito) => { setJeito(j); try { localStorage.setItem(CHAVE_JEITO, j) } catch { /* vale só agora */ } }
  const leads = useMemo(() => (crm ? enriquecerLeads(crm.contatos, crm.negocios, reunioes) : []), [crm, reunioes])
  const clientes = p?.clientes ?? []
  const contatoAberto = crm?.contatos.find((c) => c.id === aberto)
  if (crm && contatoAberto) return <UmContato api={api} contato={contatoAberto} negocios={crm.negocios.filter((n) => n.contato_id === contatoAberto.id)} podeMexer={podeMexer} onMudou={recarregar} onVoltar={(msg) => { setAberto(null); setAviso(msg); void recarregar() }} />

  const buscaLeads = new Set(filtrarContatos(crm?.contatos ?? [], busca, 'todas').map((c) => c.id))
  const visiveisLeads = leads.filter((l) => buscaLeads.has(l.contato.id) && FILTROS_LEAD.find((f) => f.id === fLead)!.f(l))
  const q = semAcento(busca.trim())
  const visiveisCli = clientes.filter((c) => (!q || [c.nome, c.email, c.cidade].some((v) => v && semAcento(v).includes(q))) && FILTROS_CLIENTE.find((f) => f.id === fCli)!.f(c))
  const telDoCliente = (c: MeuCliente) => crm?.contatos.find((x) => x.email && x.email.toLowerCase() === c.email.toLowerCase())?.telefone ?? null
  const proximas = leads.filter((l) => l.reuniao).sort((a, b) => a.reuniao!.inicio.localeCompare(b.reuniao!.inicio))
  const atencao = clientes.filter((c) => c.situacao !== 'cancelada' && (c.uso === 'parado' || c.uso === 'pouco_uso' || c.situacao === 'atrasada'))

  return (
    <div className="cr">
      <div className="ad-titulo cr-topo">
        <div><h1>Carteira</h1><span className="ad-mute">os seus leads e os seus clientes, de perto</span></div>
        <label className="cr-busca"><Icone nome="lupa" tamanho={16} /><span className="crm-so-leitor">Buscar na carteira</span><input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar nome, empresa, cidade…" /></label>
        <div className="cr-jeito" role="group" aria-label="Como mostrar">
          <button type="button" aria-pressed={jeito === 'lista'} aria-label="Lista" title="Lista" onClick={() => mudarJeito('lista')}><Icone nome="lista" tamanho={16} /></button>
          <button type="button" aria-pressed={jeito === 'cartoes'} aria-label="Cartões" title="Cartões" onClick={() => mudarJeito('cartoes')}><Icone nome="grade" tamanho={16} /></button>
        </div>
        {podeMexer && <button type="button" className="ad-botao" onClick={() => setEditandoModelos(true)}><Icone nome="email" tamanho={16} />Modelos de mensagem</button>}
        {podeMexer && aba === 'leads' && <button type="button" className="ad-botao ad-botao--lime" onClick={() => { setCriando(true); setAviso('') }}><Icone nome="mais" tamanho={16} />Novo lead</button>}
      </div>
      {mensagem && <MandarMensagem para={mensagem} modelos={modelos} meuNome={p?.representante.nome ?? ''} meuLink={p?.representante.link ?? ''} onFechar={() => setMensagem(null)} />}
      {editandoModelos && <ModelosDeMensagem api={api} modelos={modelos} onFechar={() => setEditandoModelos(false)} onSalvo={(m) => { setModelos(m); setEditandoModelos(false); setAviso('Modelos salvos.') }} />}
      <div className="cr-abas" role="tablist" aria-label="Carteira">
        <button type="button" role="tab" aria-selected={aba === 'leads'} onClick={() => setAba('leads')}>Leads<b>{leads.length}</b></button>
        <button type="button" role="tab" aria-selected={aba === 'clientes'} onClick={() => setAba('clientes')}>Clientes<b>{clientes.length}</b></button>
      </div>
      {erro && <p role="alert" className="ad-erro">{erro}</p>}
      {aviso && <p role="status" className="ad-mute">{aviso}</p>}
      {criando && <FormContato api={api} onFechar={() => setCriando(false)} onSalvo={async (c) => { setCriando(false); setAviso(`${c.nome} entrou nos seus leads.`); await recarregar() }} />}

      {aba === 'leads' && (
        <>
          {proximas.length > 0 && (
            <div className="cr-aviso cr-aviso--az" role="note" aria-label="Reuniões marcadas">
              <Icone nome="calendario" tamanho={16} />
              <span><b>{proximas.length === 1 ? '1 reunião marcada.' : `${proximas.length} reuniões marcadas.`}</b>{' '}{proximas.slice(0, 3).map((l) => `${l.contato.nome} ${l.reuniao!.semana_dia}, ${l.reuniao!.hora}`).join(' · ')}</span>
            </div>
          )}
          <div className="cr-chips" role="group" aria-label="Filtrar leads">
            {FILTROS_LEAD.map((f) => <button key={f.id} type="button" className="nc-chip" aria-pressed={fLead === f.id} onClick={() => setFLead(f.id)}>{f.nome}<b>{leads.filter(f.f).length}</b></button>)}
          </div>
          {!crm && !erro && <p role="status" className="ad-mute">Carregando os seus leads…</p>}
          {crm && leads.length === 0 && <p className="ad-mute">Você ainda não tem leads. Toque em “Novo lead” ou mande o seu link: quem marca conversa pelo site entra aqui sozinho.</p>}
          {crm && leads.length > 0 && visiveisLeads.length === 0 && <p className="ad-mute">Ninguém com esse filtro. Escolha “Todos” ou apague a busca.</p>}
          <section aria-label="Seus leads" className={jeito === 'lista' ? 'cr-lista' : 'cr-cartoes'}>
            {jeito === 'lista' && visiveisLeads.length > 0 && <div className="cr-linha cr-linha--cab" aria-hidden="true"><span>Lead</span><span>No funil</span><span>Reunião</span><span>Último contato</span><span>Retorno</span><span /></div>}
            {visiveisLeads.map((l) => {
              const c = l.contato
              const zap = whatsapp(c.telefone, noIdioma(`Oi, ${primeiro(c.nome)}! Tudo bem?`, `Hi, ${primeiro(c.nome)}! How are you?`))
              return (
                <div key={c.id} className={jeito === 'lista' ? 'cr-linha' : 'cr-cartao'} role="group" aria-label={c.nome}>
                  <button type="button" className="cr-pessoa" aria-label={`Abrir ${c.nome}`} onClick={() => { setAberto(c.id); setAviso('') }}>
                    <span className="cr-av">{c.nome.split(/\s+/).map((x) => x[0]).join('').slice(0, 2).toUpperCase()}</span>
                    <span><b>{c.nome}</b><span className="ad-mute2">{[c.empresa, [c.cidade, c.uf].filter(Boolean).join('/')].filter(Boolean).join(' · ') || 'sem empresa'}</span></span>
                  </button>
                  <span>{l.etapa ? <span className={`cr-etapa ${etapaDe(l.etapa).classe}`}><span className="crm-ponto" aria-hidden="true" />{etapaDe(l.etapa).nome}</span> : <span className="ad-mute2">fora do funil</span>}</span>
                  <span>{l.reuniao ? <span className="cr-tag cr-tag--az">{`${l.reuniao.semana_dia}, ${l.reuniao.hora}`}</span> : <span className="ad-mute2">—</span>}</span>
                  <span className={l.diasSemContato >= 7 ? 'cr-alerta' : 'ad-mute2'}>{c.ultimo_contato ? haQuanto(c.ultimo_contato) : `sem registro (${haQuanto(c.criado_em)})`}</span>
                  <span className={l.retornoVencido ? 'cr-alerta' : 'ad-mute2'}>{l.negocio?.prazo ? `${l.retornoVencido ? 'venceu ' : ''}${l.negocio.prazo.split('-').reverse().slice(0, 2).join('/')}` : '—'}</span>
                  <span className="cr-acoes">
                    {podeMexer && <button type="button" className="cr-acao" aria-label={`Mensagem pronta para ${c.nome}`} title={`Mensagem pronta para ${c.nome}`} onClick={() => setMensagem({ nome: c.nome, empresa: c.empresa, telefone: c.telefone, email: c.email })}><Icone nome="lista" tamanho={16} /></button>}
                    <Acao href={zap} icone="whatsapp" rotulo={`WhatsApp para ${c.nome}`} />
                    <Acao href={c.email ? email(c.email, 'Atlas', noIdioma(`Oi, ${primeiro(c.nome)}! Tudo bem?`, `Hi, ${primeiro(c.nome)}! How are you?`)) : null} icone="email" rotulo={`E-mail para ${c.nome}`} />
                    <Acao href={c.telefone ? `tel:${c.telefone.replace(/[^\d+]/g, '')}` : null} icone="telefone" rotulo={`Ligar para ${c.nome}`} />
                  </span>
                </div>
              )
            })}
          </section>
        </>
      )}

      {aba === 'clientes' && (
        <>
          {atencao.length > 0 && (
            <div className="cr-aviso cr-aviso--av" role="note" aria-label="Pedem atenção">
              <Icone nome="alerta" tamanho={16} />
              <span><b>{atencao.length === 1 ? '1 cliente pede atenção.' : `${atencao.length} clientes pedem atenção.`}</b> {atencao.slice(0, 3).map((c) => `${c.nome}: ${c.situacao === 'atrasada' ? 'pagamento atrasado' : c.uso === 'parado' ? `parou de usar ${c.ultimo_uso ? haQuanto(c.ultimo_uso) : ''}`.trim() : 'usa pouco'}`).join(' · ')}. Uma mensagem agora ajuda o cliente a não desistir.</span>
            </div>
          )}
          <div className="cr-chips" role="group" aria-label="Filtrar clientes">
            {FILTROS_CLIENTE.map((f) => <button key={f.id} type="button" className="nc-chip" aria-pressed={fCli === f.id} onClick={() => setFCli(f.id)}>{f.nome}<b>{clientes.filter(f.f).length}</b></button>)}
          </div>
          {!p && <p role="status" className="ad-mute">Carregando a sua carteira…</p>}
          {p && clientes.length === 0 && <p className="ad-mute">Você ainda não tem clientes. Quem assina pelo seu link aparece aqui.</p>}
          {p && clientes.length > 0 && visiveisCli.length === 0 && <p className="ad-mute">Ninguém com esse filtro. Escolha “Todos” ou apague a busca.</p>}
          <section aria-label="Seus clientes" className={jeito === 'lista' ? 'cr-lista' : 'cr-cartoes'}>
            {jeito === 'lista' && visiveisCli.length > 0 && <div className="cr-linha cr-linha--cli cr-linha--cab" aria-hidden="true"><span>Cliente</span><span>Situação</span><span>Plano</span><span>Uso do Atlas</span><span>Último uso</span><span /></div>}
            {visiveisCli.map((c) => {
              const uso = c.uso ?? 'parado'
              const tel = telDoCliente(c)
              const parabens = noIdioma(`Oi, ${primeiro(c.nome)}! Vi que você está usando bastante o Atlas. Parabéns pelo ritmo! Se precisar de alguma coisa, estou por aqui.`, `Hi, ${primeiro(c.nome)}! I saw you're using Atlas a lot. Great pace! If you need anything, I'm here.`)
              const ajuda = noIdioma(`Oi, ${primeiro(c.nome)}! Tudo bem? Faz uns dias que você não mexe no Atlas. Posso te ajudar em alguma coisa? Se quiser, marcamos 15 minutos.`, `Hi, ${primeiro(c.nome)}! How are you? It's been a few days since you used Atlas. Can I help with anything? If you like, we can book 15 minutes.`)
              const texto = uso === 'muito_ativo' || uso === 'ativo' ? parabens : ajuda
              const destino = whatsapp(tel, texto) ?? email(c.email, uso === 'muito_ativo' || uso === 'ativo' ? noIdioma('Parabéns pelo seu ritmo no Atlas', 'Great pace on Atlas') : noIdioma('Posso te ajudar com o Atlas?', 'Can I help you with Atlas?'), texto)
              return (
                <div key={c.email} className={jeito === 'lista' ? 'cr-linha cr-linha--cli' : 'cr-cartao'} role="group" aria-label={c.nome}>
                  <span className="cr-pessoa"><span className="cr-av">{c.nome.split(/\s+/).map((x) => x[0]).join('').slice(0, 2).toUpperCase()}</span><span><b>{c.nome}</b><span className="ad-mute2">{[c.cidade, c.uf].filter(Boolean).join('/') || c.email}{c.desde ? ` · cliente ${haQuanto(c.desde).replace('há ', 'há ')}` : ''}</span></span></span>
                  <span><span className={`ad-st ${SITUACAO[c.situacao].classe}`}>{SITUACAO[c.situacao].texto}</span></span>
                  <span>{c.plano ? `${NOME_DO_PLANO[c.plano]} ${c.ciclo ?? ''}` : 'sem plano'}<br /><span className="ad-mute2">{`rende ${reais(c.rende_mes)} no mês`}</span></span>
                  <span className="cr-uso"><Barras uso={uso} /><span>{USO[uso].nome}</span>{(c.obras ?? 0) > 0 && <span className="ad-mute2">{c.obras === 1 ? '1 obra' : `${c.obras} obras`}</span>}</span>
                  <span className="ad-mute2">{haQuanto(c.ultimo_uso)}</span>
                  <span className="cr-acoes">
                    {c.situacao !== 'cancelada' && (uso === 'muito_ativo' || uso === 'ativo'
                      ? <Acao href={destino} icone="estrela" rotulo={`Parabenizar ${c.nome}`} texto="Parabenizar" />
                      : <Acao href={destino} icone="atendente" rotulo={`Oferecer ajuda a ${c.nome}`} texto="Oferecer ajuda" tom="aviso" />)}
                    {podeMexer && <button type="button" className="cr-acao" aria-label={`Mensagem pronta para ${c.nome}`} title={`Mensagem pronta para ${c.nome}`} onClick={() => setMensagem({ nome: c.nome, empresa: null, telefone: tel, email: c.email })}><Icone nome="lista" tamanho={16} /></button>}
                    <Acao href={whatsapp(tel, noIdioma(`Oi, ${primeiro(c.nome)}! Tudo bem?`, `Hi, ${primeiro(c.nome)}! How are you?`))} icone="whatsapp" rotulo={`WhatsApp para ${c.nome}`} />
                    <Acao href={email(c.email, 'Atlas', noIdioma(`Oi, ${primeiro(c.nome)}! Tudo bem?`, `Hi, ${primeiro(c.nome)}! How are you?`))} icone="email" rotulo={`E-mail para ${c.nome}`} />
                  </span>
                </div>
              )
            })}
          </section>
          <p className="ad-mute2">O uso do Atlas vem do último sinal das obras do cliente no computador dele: muito ativo (último dia), ativo (última semana), pouco uso (até 3 semanas), parado (mais que isso). O WhatsApp aparece quando o cliente também está nos seus leads, com telefone.</p>
        </>
      )}
    </div>
  )
}
