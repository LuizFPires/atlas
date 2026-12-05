import { useCallback, useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react'
import { DndContext, DragOverlay, KeyboardSensor, PointerSensor, useDroppable, useSensor, useSensors, type DragEndEvent, type DragStartEvent } from '@dnd-kit/core'
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { CampoFalado } from '../ui'
import { juntarFalaEmail } from './compra'
import { ESTADOS } from './mapa-brasil'
import type { RepresentanteApi } from './representante-api'
import { destinoAoSoltar, ETAPAS, etapaDe, filtrarContatos, numerosDoCrm, porEtapa, posicaoAoSoltar, SITUACOES_CONTATO, situacaoDoPrazo, TIPOS_ATIVIDADE, type Atividade, type Contato, type EtapaNegocio, type Negocio, type SituacaoContato, type TipoAtividade } from './representante-crm'

// M91 parte 2 — CRM do representante (Luiz, 05/12/2026), aproveitando o Pipeflow CRM dele.
// O quadro é o pipeline-board do Pipeflow (mesma biblioteca de arrastar, mesma conta de posição, mesma volta atrás quando o
// servidor recusa), reescrito com a identidade do Atlas. No celular, cada cartão tem "Mover", porque arrastar em tela pequena é ruim.

const reais = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 2, maximumFractionDigits: 2 })
const pct = (v: number) => `${(v * 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`
const diaDoPrazo = (p: string) => { const [a, m, d] = p.split('-'); return `${d}/${m}/${a}` }
const diaHora = (iso: string) => new Date(iso).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
const quantos = (n: number) => (n === 1 ? '1 negócio' : `${n} negócios`)

interface Crm { contatos: Contato[]; negocios: Negocio[] }
/** Carrega o CRM de quem está logado. `recarregar` busca de novo depois de uma mudança. */
function useCrm(api: RepresentanteApi) {
  const [crm, setCrm] = useState<Crm | null>(null)
  const [erro, setErro] = useState('')
  const aplicar = useCallback((r: Awaited<ReturnType<RepresentanteApi['crm']>>) => {
    if (r.ok) { setCrm({ contatos: r.contatos, negocios: r.negocios }); setErro('') } else setErro(r.mensagem)
  }, [])
  const recarregar = useCallback(async () => { aplicar(await api.crm()) }, [api, aplicar])
  useEffect(() => {
    let vivo = true
    api.crm().then((r) => { if (vivo) aplicar(r) })
    return () => { vivo = false }
  }, [api, aplicar])
  return { crm, setCrm, erro, setErro, recarregar }
}

function Prazo({ n }: { n: Negocio }) {
  if (!n.prazo) return <span className="ad-mute2">sem prazo</span>
  const s = situacaoDoPrazo(n.prazo, n.etapa)
  return <span className={`crm-prazo crm-prazo--${s}`}>{s === 'vencido' ? 'Venceu em' : 'Vence em'} {diaDoPrazo(n.prazo)}</span>
}

// ───────────────────────────── Propostas (o quadro) ─────────────────────────────

export function Propostas({ api, podeMexer }: { api: RepresentanteApi; podeMexer: boolean }) {
  const { crm, setCrm, erro, setErro, recarregar } = useCrm(api)
  const [arrastando, setArrastando] = useState<string | null>(null)
  const [form, setForm] = useState<{ negocio?: Negocio } | null>(null)
  const [apagando, setApagando] = useState<Negocio | null>(null)
  const [aviso, setAviso] = useState('')
  const sensores = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }))
  const colunas = useMemo(() => porEtapa(crm?.negocios ?? []), [crm])
  const cartaoNoAr = crm?.negocios.find((n) => n.id === arrastando) ?? null

  /** Muda o cartão de lugar na hora (otimista) e desfaz se o servidor recusar: o mesmo desenho do Pipeflow. */
  const mover = async (id: string, etapa: EtapaNegocio, posicao: number) => {
    const atual = crm?.negocios.find((n) => n.id === id)
    if (!crm || !atual) return
    const antes = { etapa: atual.etapa, posicao: atual.posicao }
    setCrm({ ...crm, negocios: crm.negocios.map((n) => (n.id === id ? { ...n, etapa, posicao } : n)) })
    setErro(''); setAviso('')
    const r = await api.moverNegocio(id, etapa, posicao)
    if (!r.ok) {
      setCrm((c) => (c ? { ...c, negocios: c.negocios.map((n) => (n.id === id ? { ...n, ...antes } : n)) } : c))
      setErro(r.mensagem)
      return
    }
    if (etapa !== antes.etapa) setAviso(`Negócio movido para ${etapaDe(etapa).nome}.`)
  }
  const aoSoltar = (ev: DragEndEvent) => {
    setArrastando(null)
    const destino = destinoAoSoltar(crm?.negocios ?? [], String(ev.active.id), ev.over ? String(ev.over.id) : null)
    if (destino) void mover(String(ev.active.id), destino.etapa, destino.posicao)
  }
  const moverParaOFim = (n: Negocio, etapa: EtapaNegocio) => {
    if (etapa === n.etapa) return
    const coluna = colunas[etapa]
    void mover(n.id, etapa, posicaoAoSoltar(coluna[coluna.length - 1]?.posicao, undefined))
  }
  const apagar = async () => {
    if (!apagando) return
    const r = await api.apagarNegocio(apagando.id)
    setApagando(null)
    if (!r.ok) { setErro(r.mensagem); return }
    setAviso('Negócio apagado.')
    await recarregar()
  }

  return (
    <>
      <div className="ad-titulo"><h1>Propostas</h1><span className="ad-mute">os seus negócios, etapa por etapa</span></div>
      {erro && <p role="alert" className="ad-erro">{erro}</p>}
      {!crm && !erro && <p role="status" className="ad-mute">Carregando o seu quadro…</p>}
      {crm && (
        <>
          <div className="ad-linha">
            {podeMexer && <button type="button" className="ad-botao ad-botao--lime" onClick={() => { setForm({}); setAviso('') }}>Novo negócio</button>}
            {aviso && <span role="status" className="ad-mute">{aviso}</span>}
          </div>
          {form && <FormNegocio api={api} negocio={form.negocio} contatos={crm.contatos} onFechar={() => setForm(null)} onSalvo={async () => { setForm(null); setAviso('Negócio guardado.'); await recarregar() }} />}
          {apagando && (
            <div role="alertdialog" aria-label="Apagar o negócio?" className="ad-rep-confirma">
              <b>Apagar o negócio?</b>
              <p className="ad-p">“{apagando.titulo}” sai do seu quadro. Isso não dá para desfazer. O contato continua na sua lista.</p>
              <div className="ad-linha">
                <button type="button" className="ad-botao ad-botao--aviso" onClick={() => void apagar()}>Sim, apagar</button>
                <button type="button" className="ad-botao" onClick={() => setApagando(null)}>Não apagar</button>
              </div>
            </div>
          )}
          <p className="ad-mute2">{podeMexer ? 'Arraste um cartão para mudar de etapa ou de ordem. No celular, use “Mover” no próprio cartão.' : 'A sua parceria foi encerrada: o quadro fica só para consulta.'}</p>
          <DndContext sensors={sensores} onDragStart={(ev: DragStartEvent) => setArrastando(String(ev.active.id))} onDragEnd={aoSoltar} onDragCancel={() => setArrastando(null)}>
            <div className="crm-quadro">
              {ETAPAS.map((e) => (
                <Coluna key={e.id} etapa={e.id} negocios={colunas[e.id]}>
                  {colunas[e.id].map((n) => (
                    <CartaoArrastavel key={n.id} n={n} travado={!podeMexer}>
                      <Cartao n={n} podeMexer={podeMexer} onEditar={() => { setForm({ negocio: n }); setAviso('') }} onApagar={() => setApagando(n)} onMover={(etapa) => moverParaOFim(n, etapa)} />
                    </CartaoArrastavel>
                  ))}
                </Coluna>
              ))}
            </div>
            <DragOverlay>{cartaoNoAr ? <div className="crm-cartao crm-cartao--no-ar"><b>{cartaoNoAr.titulo}</b><span className="ad-num">{reais(cartaoNoAr.valor)}</span></div> : null}</DragOverlay>
          </DndContext>
        </>
      )}
    </>
  )
}

function Coluna({ etapa, negocios, children }: { etapa: EtapaNegocio; negocios: Negocio[]; children: ReactNode }) {
  const meta = etapaDe(etapa)
  const { setNodeRef, isOver } = useDroppable({ id: etapa })
  const total = negocios.reduce((s, n) => s + n.valor, 0)
  return (
    <section ref={setNodeRef} className={`crm-coluna ${meta.classe} ${isOver ? 'crm-coluna--alvo' : ''}`} aria-label={`Coluna ${meta.nome}`}>
      <div className="crm-coluna-cab"><span className="crm-ponto" aria-hidden="true" /><b>{meta.nome}</b><span className="ad-mute2">{quantos(negocios.length)}</span></div>
      <div className="crm-coluna-total ad-num">{`Total ${reais(total)}`}</div>
      <div className="crm-coluna-corpo">
        <SortableContext items={negocios.map((n) => n.id)} strategy={verticalListSortingStrategy}>
          {negocios.length > 0 ? children : <div className="crm-vazia">{isOver ? 'Solte aqui' : 'Sem negócios'}</div>}
        </SortableContext>
      </div>
    </section>
  )
}

function CartaoArrastavel({ n, travado, children }: { n: Negocio; travado: boolean; children: ReactNode }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: n.id, disabled: travado })
  return (
    <div ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition }} {...attributes} {...(travado ? {} : listeners)} role="group" aria-label={n.titulo} aria-roledescription={travado ? undefined : 'cartão que pode ser arrastado'} className={`crm-cartao ${etapaDe(n.etapa).classe} ${isDragging ? 'crm-cartao--saindo' : ''} ${travado ? '' : 'crm-cartao--pega'}`}>
      {children}
    </div>
  )
}

function Cartao({ n, podeMexer, onEditar, onApagar, onMover }: { n: Negocio; podeMexer: boolean; onEditar: () => void; onApagar: () => void; onMover: (e: EtapaNegocio) => void }) {
  // Os controles ficam dentro do cartão arrastável: parar o "pointerdown" impede que tocar neles comece um arrasto.
  const naoArrastar = { onPointerDown: (e: React.PointerEvent) => e.stopPropagation(), onKeyDown: (e: React.KeyboardEvent) => e.stopPropagation() }
  return (
    <>
      <b className="crm-cartao-titulo">{n.titulo}</b>
      <span className="crm-cartao-valor ad-num">{reais(n.valor)}</span>
      <span className="ad-mute2">{n.contato_nome ? [n.contato_nome, n.contato_empresa].filter(Boolean).join(' · ') : 'sem contato ligado'}</span>
      <Prazo n={n} />
      {podeMexer && (
        <div className="crm-cartao-acoes" {...naoArrastar}>
          <label className="crm-mover"><span className="crm-so-leitor">{`Mover ${n.titulo} para`}</span>
            <select aria-label={`Mover ${n.titulo} para`} value={n.etapa} onChange={(e) => onMover(e.target.value as EtapaNegocio)}>
              {ETAPAS.map((e) => <option key={e.id} value={e.id}>{e.id === n.etapa ? `Mover (está em ${e.nome})` : e.nome}</option>)}
            </select>
          </label>
          <button type="button" className="ad-link" aria-label={`Editar ${n.titulo}`} onClick={onEditar}>Editar</button>
          <button type="button" className="ad-link crm-link-apagar" aria-label={`Apagar ${n.titulo}`} onClick={onApagar}>Apagar</button>
        </div>
      )}
    </>
  )
}

function FormNegocio({ api, negocio, contatos, contatoFixo, onFechar, onSalvo }: { api: RepresentanteApi; negocio?: Negocio; contatos: Contato[]; contatoFixo?: string; onFechar: () => void; onSalvo: () => void | Promise<void> }) {
  const [d, setD] = useState({ titulo: negocio?.titulo ?? '', valor: negocio ? negocio.valor.toLocaleString('pt-BR', { minimumFractionDigits: 2 }) : '', contato: negocio?.contato_id ?? contatoFixo ?? '', etapa: negocio?.etapa ?? ('novo' as EtapaNegocio), prazo: negocio?.prazo ?? '' })
  const [erro, setErro] = useState('')
  const [enviando, setEnviando] = useState(false)
  const pronto = d.titulo.trim().length >= 2
  const titulo = negocio ? 'Editar o negócio' : 'Novo negócio'
  const enviar = async (e: FormEvent) => {
    e.preventDefault()
    if (!pronto || enviando) return
    setEnviando(true)
    const r = await api.salvarNegocio({ id: negocio?.id, titulo: d.titulo, valor: d.valor, etapa: d.etapa, prazo: d.prazo || null, contato_id: d.contato || null })
    setEnviando(false)
    if (r.ok) await onSalvo(); else setErro(r.mensagem)
  }
  return (
    <form className="ad-card ad-rep-form" aria-label={titulo} onSubmit={enviar}>
      <span className="ad-rotulo">{titulo.toUpperCase()}</span>
      <div className="ad-rep-campos">
        <CampoFalado rotulo="Nome do negócio" valor={d.titulo} onChange={(titulo) => setD({ ...d, titulo })} placeholder="Plano Team da Loja da Ju" />
        <CampoFalado rotulo="Valor (R$)" valor={d.valor} onChange={(valor) => setD({ ...d, valor })} placeholder="297,00" />
        <label className="ad-campo-data">Contato
          <select value={d.contato} onChange={(e) => setD({ ...d, contato: e.target.value })} disabled={!!contatoFixo}>
            <option value="">Sem contato ligado</option>
            {contatos.map((c) => <option key={c.id} value={c.id}>{c.empresa ? `${c.nome} · ${c.empresa}` : c.nome}</option>)}
          </select>
        </label>
        <label className="ad-campo-data">Etapa
          <select value={d.etapa} onChange={(e) => setD({ ...d, etapa: e.target.value as EtapaNegocio })}>
            {ETAPAS.map((e) => <option key={e.id} value={e.id}>{e.nome}</option>)}
          </select>
        </label>
        <label className="ad-campo-data">Prazo
          <input type="date" value={d.prazo} onChange={(e) => setD({ ...d, prazo: e.target.value })} />
        </label>
      </div>
      <p className="ad-mute2">O valor é quanto o cliente vai pagar por mês (ou no ano). O prazo é o dia em que você combinou de dar retorno; o cartão avisa quando estiver perto.</p>
      {erro && <p role="alert" className="ad-erro">{erro}</p>}
      <div className="ad-linha">
        <button type="submit" className="ad-botao ad-botao--lime" disabled={!pronto || enviando}>Salvar o negócio</button>
        <button type="button" className="ad-botao" onClick={onFechar}>Não salvar</button>
        {!pronto && <span className="ad-mute2">Dê um nome ao negócio para liberar o botão.</span>}
      </div>
    </form>
  )
}

// ───────────────────────────── Contatos ─────────────────────────────

export function Contatos({ api, podeMexer }: { api: RepresentanteApi; podeMexer: boolean }) {
  const { crm, erro, recarregar } = useCrm(api)
  const [busca, setBusca] = useState('')
  const [filtro, setFiltro] = useState<SituacaoContato | 'todas'>('todas')
  const [criando, setCriando] = useState(false)
  const [aberto, setAberto] = useState<string | null>(null)
  const [aviso, setAviso] = useState('')
  const contatoAberto = crm?.contatos.find((c) => c.id === aberto)
  if (crm && contatoAberto) {
    return <UmContato api={api} contato={contatoAberto} negocios={crm.negocios.filter((n) => n.contato_id === contatoAberto.id)} podeMexer={podeMexer} onMudou={recarregar} onVoltar={(msg) => { setAberto(null); setAviso(msg); void recarregar() }} />
  }
  const visiveis = filtrarContatos(crm?.contatos ?? [], busca, filtro)
  return (
    <>
      <div className="ad-titulo"><h1>Contatos</h1><span className="ad-mute">as pessoas com quem você está falando</span></div>
      {erro && <p role="alert" className="ad-erro">{erro}</p>}
      {!crm && !erro && <p role="status" className="ad-mute">Carregando os seus contatos…</p>}
      {crm && (
        <>
          <div className="ad-linha crm-filtros">
            <CampoFalado rotulo="Buscar contato" valor={busca} onChange={setBusca} placeholder="Nome, empresa, e-mail ou telefone" />
            <label className="ad-campo-data">Mostrar
              <select value={filtro} onChange={(e) => setFiltro(e.target.value as SituacaoContato | 'todas')}>
                <option value="todas">Todos</option>
                {SITUACOES_CONTATO.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}
              </select>
            </label>
            {podeMexer && <button type="button" className="ad-botao ad-botao--lime" onClick={() => { setCriando(true); setAviso('') }}>Novo contato</button>}
          </div>
          {aviso && <p role="status" className="ad-mute">{aviso}</p>}
          {criando && <FormContato api={api} onFechar={() => setCriando(false)} onSalvo={async (c) => { setCriando(false); setAviso(`${c.nome} entrou nos seus contatos.`); await recarregar() }} />}
          <section className="ad-card" aria-label="Seus contatos">
            {crm.contatos.length === 0 && <p className="ad-mute">Você ainda não tem contatos. Toque em “Novo contato” para guardar o primeiro: pode ser só o nome.</p>}
            {crm.contatos.length > 0 && visiveis.length === 0 && <p className="ad-mute">Nenhum contato com essa busca. Apague o que escreveu ou escolha “Todos”.</p>}
            {visiveis.map((c) => {
              const s = SITUACOES_CONTATO.find((x) => x.id === c.situacao) ?? SITUACOES_CONTATO[0]
              return (
                <button key={c.id} type="button" className="ad-tabela ad-tabela--cart ad-rep-linha" aria-label={`Abrir ${c.nome}`} onClick={() => { setAberto(c.id); setAviso('') }}>
                  <span><b>{c.nome}</b><br /><span className="ad-mute2">{[c.empresa, c.cargo].filter(Boolean).join(' · ') || 'sem empresa'}</span></span>
                  <span className="ad-mute2">{[c.telefone, c.email].filter(Boolean).join(' · ') || 'sem telefone nem e-mail'}</span>
                  <span className="ad-dir ad-mute2">{c.origem === 'site' ? 'veio pelo site' : ''}</span>
                  <span className="ad-dir"><span className={`ad-st ${s.classe}`}>{s.nome}</span></span>
                </button>
              )
            })}
          </section>
        </>
      )}
    </>
  )
}

function FormContato({ api, contato, onFechar, onSalvo }: { api: RepresentanteApi; contato?: Contato; onFechar: () => void; onSalvo: (c: Contato) => void | Promise<void> }) {
  const [d, setD] = useState({ nome: contato?.nome ?? '', email: contato?.email ?? '', telefone: contato?.telefone ?? '', empresa: contato?.empresa ?? '', cargo: contato?.cargo ?? '', cidade: contato?.cidade ?? '', uf: contato?.uf ?? '' })
  const [erro, setErro] = useState('')
  const [enviando, setEnviando] = useState(false)
  const pronto = d.nome.trim().length >= 2
  const titulo = contato ? 'Editar o contato' : 'Novo contato'
  const enviar = async (e: FormEvent) => {
    e.preventDefault()
    if (!pronto || enviando) return
    setEnviando(true)
    const r = await api.salvarContato({ id: contato?.id, ...d })
    setEnviando(false)
    if (r.ok) await onSalvo(r.contato); else setErro(r.mensagem)
  }
  return (
    <form className="ad-card ad-rep-form" aria-label={titulo} onSubmit={enviar}>
      <span className="ad-rotulo">{titulo.toUpperCase()}</span>
      <div className="ad-rep-campos">
        <CampoFalado rotulo="Nome" valor={d.nome} onChange={(nome) => setD({ ...d, nome })} placeholder="Nome e sobrenome" />
        <CampoFalado rotulo="Telefone (WhatsApp)" valor={d.telefone} onChange={(telefone) => setD({ ...d, telefone })} placeholder="(31) 90000-0000" />
        <CampoFalado rotulo="E-mail" type="email" valor={d.email} onChange={(email) => setD({ ...d, email })} placeholder="nome@exemplo.com.br" juntar={juntarFalaEmail} />
        <CampoFalado rotulo="Empresa" valor={d.empresa} onChange={(empresa) => setD({ ...d, empresa })} placeholder="Loja da Ju" />
        <CampoFalado rotulo="Cargo" valor={d.cargo} onChange={(cargo) => setD({ ...d, cargo })} placeholder="Dona" />
        <CampoFalado rotulo="Cidade" valor={d.cidade} onChange={(cidade) => setD({ ...d, cidade })} placeholder="Belo Horizonte" />
        <label className="ad-campo-data">Estado
          <select value={d.uf} onChange={(e) => setD({ ...d, uf: e.target.value })}>
            <option value="">Escolha</option>
            {ESTADOS.map((uf) => <option key={uf.uf} value={uf.uf}>{uf.nome}</option>)}
          </select>
        </label>
      </div>
      {erro && <p role="alert" className="ad-erro">{erro}</p>}
      <div className="ad-linha">
        <button type="submit" className="ad-botao ad-botao--lime" disabled={!pronto || enviando}>Salvar o contato</button>
        <button type="button" className="ad-botao" onClick={onFechar}>Não salvar</button>
        {!pronto && <span className="ad-mute2">Só o nome é obrigatório. O resto você completa depois.</span>}
      </div>
    </form>
  )
}

function UmContato({ api, contato, negocios, podeMexer, onMudou, onVoltar }: { api: RepresentanteApi; contato: Contato; negocios: Negocio[]; podeMexer: boolean; onMudou: () => Promise<void>; onVoltar: (aviso: string) => void }) {
  const [atividades, setAtividades] = useState<Atividade[] | null>(null)
  const [erro, setErro] = useState('')
  const [aviso, setAviso] = useState('')
  const [editando, setEditando] = useState(false)
  const [confirmando, setConfirmando] = useState(false)
  const [nova, setNova] = useState<{ tipo: TipoAtividade; descricao: string }>({ tipo: 'whatsapp', descricao: '' })
  const aplicar = useCallback((r: Awaited<ReturnType<RepresentanteApi['historico']>>) => { if (r.ok) setAtividades(r.atividades); else setErro(r.mensagem) }, [])
  useEffect(() => {
    let vivo = true
    api.historico(contato.id).then((r) => { if (vivo) aplicar(r) })
    return () => { vivo = false }
  }, [api, contato.id, aplicar])

  const guardar = async (e: FormEvent) => {
    e.preventDefault()
    if (!nova.descricao.trim()) return
    const r = await api.criarAtividade({ contato_id: contato.id, tipo: nova.tipo, descricao: nova.descricao })
    if (!r.ok) { setErro(r.mensagem); return }
    setErro(''); setNova({ ...nova, descricao: '' })
    aplicar(await api.historico(contato.id))
  }
  const mudarSituacao = async (situacao: SituacaoContato) => {
    const r = await api.salvarContato({ id: contato.id, nome: contato.nome, situacao })
    if (!r.ok) { setErro(r.mensagem); return }
    setErro(''); setAviso('Situação guardada.')
    await onMudou()
  }
  const apagar = async () => {
    const r = await api.apagarContato(contato.id)
    setConfirmando(false)
    if (!r.ok) { setErro(r.mensagem); return }
    onVoltar(`${contato.nome} saiu dos seus contatos.`)
  }
  const nomeDoTipo = (t: TipoAtividade) => TIPOS_ATIVIDADE.find((x) => x.id === t)?.nome ?? t
  return (
    <>
      <button type="button" className="ad-botao ad-rep-voltar" onClick={() => onVoltar('')}>← Voltar aos contatos</button>
      <div className="ad-titulo"><h1>{contato.nome}</h1><span className="ad-mute">{[contato.empresa, contato.cargo].filter(Boolean).join(' · ')}</span></div>
      {erro && <p role="alert" className="ad-erro">{erro}</p>}
      {aviso && <p role="status" className="ad-mute">{aviso}</p>}
      <section className="ad-card" aria-label="Dados do contato">
        <span className="ad-rotulo">DADOS</span>
        <p className="ad-p">{[contato.telefone, contato.email, [contato.cidade, contato.uf].filter(Boolean).join(', ')].filter(Boolean).join(' · ') || 'Ainda sem telefone, e-mail nem cidade.'}</p>
        {contato.origem === 'site' && <p className="ad-mute2">Este contato marcou uma conversa pelo site do Atlas.</p>}
        {podeMexer && (
          <div className="ad-linha">
            <label className="ad-campo-data">Situação do contato
              <select value={contato.situacao} onChange={(e) => void mudarSituacao(e.target.value as SituacaoContato)}>
                {SITUACOES_CONTATO.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}
              </select>
            </label>
            <button type="button" className="ad-botao" onClick={() => setEditando(true)}>Editar os dados</button>
            <button type="button" className="ad-botao ad-botao--aviso" onClick={() => setConfirmando(true)}>Apagar este contato</button>
          </div>
        )}
        {confirmando && (
          <div role="alertdialog" aria-label={`Apagar ${contato.nome}?`} className="ad-rep-confirma">
            <b>Apagar {contato.nome}?</b>
            <p className="ad-p">O histórico dele vai junto e não dá para desfazer. Os negócios ligados a ele continuam no quadro, sem contato.</p>
            <div className="ad-linha">
              <button type="button" className="ad-botao ad-botao--aviso" onClick={() => void apagar()}>Sim, apagar</button>
              <button type="button" className="ad-botao" onClick={() => setConfirmando(false)}>Não apagar</button>
            </div>
          </div>
        )}
      </section>
      {editando && <FormContato api={api} contato={contato} onFechar={() => setEditando(false)} onSalvo={async () => { setEditando(false); setAviso('Dados guardados.'); await onMudou() }} />}

      <section className="ad-card" aria-label="Negócios deste contato">
        <span className="ad-rotulo">NEGÓCIOS DESTE CONTATO</span>
        {negocios.length === 0 && <p className="ad-mute">Nenhum negócio ligado a este contato. Crie um em “Propostas” e escolha este contato.</p>}
        {negocios.map((n) => (
          <div key={n.id} className="ad-tabela ad-tabela--cart">
            <span><b>{n.titulo}</b></span>
            <span className="ad-mute">{etapaDe(n.etapa).nome}</span>
            <span className="ad-dir ad-num">{reais(n.valor)}</span>
            <span className="ad-dir"><Prazo n={n} /></span>
          </div>
        ))}
      </section>

      <section className="ad-card" aria-label="Histórico">
        <span className="ad-rotulo">HISTÓRICO</span>
        {podeMexer && (
          <form className="crm-nova-atividade" onSubmit={guardar}>
            <label className="ad-campo-data">O que aconteceu?
              <select value={nova.tipo} onChange={(e) => setNova({ ...nova, tipo: e.target.value as TipoAtividade })}>
                {TIPOS_ATIVIDADE.map((t) => <option key={t.id} value={t.id}>{t.nome}</option>)}
              </select>
            </label>
            <CampoFalado rotulo="Conte com as suas palavras" valor={nova.descricao} onChange={(descricao) => setNova({ ...nova, descricao })} placeholder="Liguei e ela pediu a proposta até sexta." />
            <button type="submit" className="ad-botao ad-botao--lime" disabled={!nova.descricao.trim()}>Guardar no histórico</button>
          </form>
        )}
        {!atividades && !erro && <p role="status" className="ad-mute">Carregando o histórico…</p>}
        {atividades && atividades.length === 0 && <p className="ad-mute">Nada no histórico ainda. Anote cada conversa: daqui a um mês você vai agradecer.</p>}
        {atividades && atividades.length > 0 && (
          <ul className="crm-historico">
            {atividades.map((a) => <li key={a.id}><span className="ad-st ad-st--ok">{nomeDoTipo(a.tipo)}</span><span className="ad-mute2">{diaHora(a.ocorreu_em)}</span><p className="ad-p">{a.descricao}</p></li>)}
          </ul>
        )}
      </section>
    </>
  )
}

// ───────────────────────────── Números no Início ─────────────────────────────

export function NegociosNoInicio({ api }: { api: RepresentanteApi }) {
  const { crm } = useCrm(api)
  if (!crm) return null
  const n = numerosDoCrm(crm.negocios, crm.contatos.length)
  const maior = Math.max(1, ...n.funil.map((f) => f.quantos))
  return (
    <>
      <div className="ad-kpis" role="group" aria-label="Seus negócios">
        <div className="ad-kpi"><span className="ad-kpi-nome">Negócios em aberto</span><span className="ad-kpi-v">{n.abertos}</span><span className="ad-mute2">no seu quadro de Propostas</span></div>
        <div className="ad-kpi"><span className="ad-kpi-nome">Valor em aberto</span><span className="ad-kpi-v">{reais(n.valor_aberto)}</span><span className="ad-mute2">soma dos negócios ainda não fechados</span></div>
        <div className="ad-kpi"><span className="ad-kpi-nome">Você fecha</span><span className="ad-kpi-v">{pct(n.conversao)}</span><span className="ad-mute2">dos negócios que chegam ao fim</span></div>
        <div className="ad-kpi"><span className="ad-kpi-nome">Contatos</span><span className="ad-kpi-v">{n.contatos.toLocaleString('pt-BR')}</span><span className="ad-mute2">pessoas na sua lista</span></div>
      </div>
      <div className="crm-duas">
        <section className="ad-card" aria-label="Funil dos seus negócios">
          <span className="ad-rotulo">FUNIL DOS SEUS NEGÓCIOS</span>
          {n.funil.map((f) => (
            <div key={f.etapa} className={`crm-funil-linha ${f.classe}`}>
              <span>{f.nome}</span>
              <span className="crm-funil-trilho" aria-hidden="true"><span className="crm-funil-barra" style={{ width: `${(f.quantos / maior) * 100}%` }} /></span>
              <span className="ad-num">{f.quantos}</span>
            </div>
          ))}
        </section>
        <section className="ad-card" aria-label="Próximos prazos">
          <span className="ad-rotulo">PRÓXIMOS PRAZOS</span>
          {n.proximos.length === 0 && <p className="ad-mute">Nenhum negócio em aberto com prazo. Ponha um prazo no cartão para não esquecer do retorno.</p>}
          {n.proximos.length > 0 && <ul className="crm-historico">{n.proximos.map((x) => <li key={x.id}><b>{x.titulo}</b><span className="ad-mute2">{etapaDe(x.etapa).nome} · {reais(x.valor)}</span><Prazo n={x} /></li>)}</ul>}
        </section>
      </div>
    </>
  )
}
