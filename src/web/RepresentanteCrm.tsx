import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { DndContext, DragOverlay, KeyboardSensor, PointerSensor, useDroppable, useSensor, useSensors, type DragEndEvent, type DragStartEvent } from '@dnd-kit/core'
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { CampoFalado } from '../ui'
import { juntarFalaEmail } from './compra'
import { ESTADOS } from './mapa-brasil'
import type { RepresentanteApi } from './representante-api'
import { MENSAL, PLANOS, type Ciclo, type IdPlano } from './planos'
import { Icone } from '../ui/Icone'
import { contatoParecido, destinoAoSoltar, largurasDoQuadro, diaDoRetorno, ETAPAS, etapaDe, faltaNoCartao, filtrarContatos, NOME_DO_PLANO, planoDoValor, retornoPorExtenso, tituloDoNegocio, valorDoPlano, numerosDoCrm, porEtapa, posicaoAoSoltar, SITUACOES_CONTATO, situacaoDoPrazo, TIPOS_ATIVIDADE, type Atividade, type Contato, type EtapaNegocio, type Negocio, type SituacaoContato, type TipoAtividade } from './representante-crm'

// M91 parte 2 — CRM do representante (Luiz, 05/12/2026), aproveitando o Pipeflow CRM dele.
// O quadro é o pipeline-board do Pipeflow (mesma biblioteca de arrastar, mesma conta de posição, mesma volta atrás quando o
// servidor recusa), reescrito com a identidade do Atlas. No celular, cada cartão tem "Mover", porque arrastar em tela pequena é ruim.

const reais = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 2, maximumFractionDigits: 2 })
const pct = (v: number) => `${(v * 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`
const diaDoPrazo = (p: string) => { const [a, m, d] = p.split('-'); return `${d}/${m}/${a}` }
const diaHora = (iso: string) => new Date(iso).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })

interface Crm { contatos: Contato[]; negocios: Negocio[] }
/** Carrega o CRM de quem está logado. `recarregar` busca de novo depois de uma mudança. */
export function useCrm(api: RepresentanteApi) {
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

function Prazo({ n, retorno = false }: { n: Negocio; retorno?: boolean }) {
  if (!n.prazo) return <span className="ad-mute2">sem prazo</span>
  const s = situacaoDoPrazo(n.prazo, n.etapa)
  const rot = retorno ? (s === 'vencido' ? 'Era para falar em' : 'Falar de novo em') : s === 'vencido' ? 'Venceu em' : 'Vence em'
  return <span className={`crm-prazo crm-prazo--${s}`}>{rot} {diaDoPrazo(n.prazo)}</span>
}

// ───────────────────────────── Novos clientes (o quadro) ─────────────────────────────
// Luiz, 13/12/2026 ("3 com 1"): o quadro se chamou Novos clientes e virou "Funil de vendas" (Luiz, 13/12/2026). "Novo cliente" abre o cadastro rápido (nome e WhatsApp);
// tocar no cartão abre a ficha completa (quem é, plano, etapa, retorno). Sem microfone nos campos curtos (decisão do Luiz):
// ele fica só na observação, que é texto longo.

const nomeDoCartao = (n: Negocio) => n.contato_nome ?? n.titulo
const quantosClientes = (n: number) => (n === 1 ? '1 cliente' : `${n} clientes`)
const valorParaEnviar = (v: number) => String(v)

export function Propostas({ api, podeMexer }: { api: RepresentanteApi; podeMexer: boolean }) {
  const { crm, setCrm, erro, setErro, recarregar } = useCrm(api)
  const [arrastando, setArrastando] = useState<string | null>(null)
  const [rapido, setRapido] = useState(false)
  const [ficha, setFicha] = useState<{ negocio?: Negocio; nome?: string; telefone?: string } | null>(null)
  const [aviso, setAviso] = useState('')
  const sensores = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }))
  const colunas = useMemo(() => porEtapa(crm?.negocios ?? []), [crm])
  const cartaoNoAr = crm?.negocios.find((n) => n.id === arrastando) ?? null
  const contatoDe = (n: Negocio) => crm?.contatos.find((c) => c.id === n.contato_id) ?? null
  const { medir, medidas, fixas, entrar, abrir, sair, fixar } = useSanfona()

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
    if (etapa !== antes.etapa) setAviso(`${nomeDoCartao(atual)} foi para ${etapaDe(etapa).nome}.`)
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
  const fechouFicha = async (msg: string) => { setFicha(null); setAviso(msg); await recarregar() }

  return (
    <div className={`nc-tela ${ficha ? 'nc-tela--com-ficha' : ''}`}>
      <div className="nc-quadro">
        <div className="ad-titulo nc-topo"><h1>Funil de vendas</h1><span className="ad-mute">do primeiro contato até fechar</span>
          {podeMexer && crm && <button type="button" className="ad-botao ad-botao--lime nc-novo" aria-label="Novo cliente" onClick={() => { setRapido(true); setAviso('') }}><Icone nome="mais" tamanho={18} /><span>Novo cliente</span></button>}
        </div>
        {erro && <p role="alert" className="ad-erro">{erro}</p>}
        {!crm && !erro && <p role="status" className="ad-mute">Carregando o seu quadro…</p>}
        {aviso && <p role="status" className="ad-mute">{aviso}</p>}
        {crm && (
          <>
            <p className="ad-mute2">{podeMexer ? 'Toque no cartão para ver e completar a ficha. Arraste para mudar de etapa; no celular, use “Mover”.' : 'A sua parceria foi encerrada: o quadro fica só para consulta.'}</p>
            <DndContext sensors={sensores} onDragStart={(ev: DragStartEvent) => setArrastando(String(ev.active.id))} onDragEnd={aoSoltar} onDragCancel={() => setArrastando(null)}>
              <div ref={medir} className={`crm-quadro ${medidas ? 'crm-quadro--sanfona' : ''} ${medidas?.rola ? 'crm-quadro--rola' : ''}`} onMouseLeave={sair}>
                {ETAPAS.map((e, i) => (
                  <Coluna key={e.id} etapa={e.id} negocios={colunas[e.id]} largura={medidas?.larguras[i]} fina={!!medidas?.finas[i]} fixa={fixas.has(e.id)} onEntrar={() => entrar(i)} onAbrir={() => abrir(i)} onFixar={() => fixar(e.id)}>
                    {colunas[e.id].map((n) => (
                      <CartaoArrastavel key={n.id} n={n} travado={!podeMexer} aberto={ficha?.negocio?.id === n.id}>
                        <Cartao n={n} contato={contatoDe(n)} podeMexer={podeMexer} onAbrir={() => { setFicha({ negocio: n }); setAviso('') }} onMover={(etapa) => moverParaOFim(n, etapa)} />
                      </CartaoArrastavel>
                    ))}
                  </Coluna>
                ))}
              </div>
              <DragOverlay>{cartaoNoAr ? <div className="crm-cartao crm-cartao--no-ar"><b>{nomeDoCartao(cartaoNoAr)}</b><span className="ad-num">{reais(cartaoNoAr.valor)}</span></div> : null}</DragOverlay>
            </DndContext>
          </>
        )}
      </div>
      {crm && rapido && (
        <CadastroRapido api={api} contatos={crm.contatos}
          onFechar={() => setRapido(false)}
          onSalvo={async (nome) => { setRapido(false); setAviso(`${nome} entrou no seu quadro.`); await recarregar() }}
          onCompleto={(nome, telefone) => { setRapido(false); setFicha({ nome, telefone }) }} />
      )}
      {crm && ficha && (
        <FichaCliente key={ficha.negocio?.id ?? 'novo'} api={api} negocio={ficha.negocio} contato={ficha.negocio ? contatoDe(ficha.negocio) : null} nomeInicial={ficha.nome} telefoneInicial={ficha.telefone}
          onFechar={() => setFicha(null)} onSalvo={(nome) => fechouFicha(`${nome}: ficha guardada.`)} onTirado={(nome) => fechouFicha(`${nome} saiu do quadro.`)} />
      )}
    </div>
  )
}

const CHAVE_FIXAS = 'atlas.representante.colunas-fixas'
const lerFixas = (): Set<EtapaNegocio> => { try { const v = JSON.parse(localStorage.getItem(CHAVE_FIXAS) ?? '[]'); return new Set(Array.isArray(v) ? v.filter((x): x is EtapaNegocio => ETAPAS.some((e) => e.id === x)) : []) } catch { return new Set() } }
const ESPERA_ABRIR_MS = 120

/** Quadro sanfona (Luiz, 13/12/2026): mede a largura do quadro, guarda a coluna do mouse (com uma espera curta, para a tela
 *  não pular quando o mouse só passa) e as colunas com alfinete (no aparelho). No celular fica o jeito antigo: uma coluna por vez. */
function useSanfona() {
  const [largura, setLargura] = useState(0)
  const [mouse, setMouse] = useState<number | null>(null)
  const [fixas, setFixas] = useState<Set<EtapaNegocio>>(lerFixas)
  const espera = useRef<ReturnType<typeof setTimeout> | null>(null)
  const parar = () => { if (espera.current) clearTimeout(espera.current); espera.current = null }
  useEffect(() => () => parar(), [])
  const medir = useCallback((el: HTMLDivElement | null) => {
    if (!el) return
    const ler = () => setLargura(window.innerWidth <= 760 ? 0 : el.clientWidth)
    ler()
    if (typeof ResizeObserver !== 'undefined') new ResizeObserver(ler).observe(el)
    else window.addEventListener('resize', ler)
  }, [])
  const abertas = new Set<number>(ETAPAS.map((e, i) => (fixas.has(e.id) ? i : -1)).filter((i) => i >= 0))
  if (mouse !== null) abertas.add(mouse)
  const medidas = largurasDoQuadro(largura, ETAPAS.length, abertas)
  return {
    medir, medidas, fixas,
    entrar: (i: number) => { parar(); espera.current = setTimeout(() => setMouse(i), ESPERA_ABRIR_MS) },
    abrir: (i: number) => { parar(); setMouse(i) },
    sair: () => { parar(); setMouse(null) },
    fixar: (id: EtapaNegocio) => setFixas((f) => {
      const n = new Set(f)
      if (n.has(id)) n.delete(id); else n.add(id)
      try { localStorage.setItem(CHAVE_FIXAS, JSON.stringify([...n])) } catch { /* sem armazenamento: vale só nesta visita */ }
      return n
    }),
  }
}

function Coluna({ etapa, negocios, largura, fina, fixa, onEntrar, onAbrir, onFixar, children }: { etapa: EtapaNegocio; negocios: Negocio[]; largura?: number; fina: boolean; fixa: boolean; onEntrar: () => void; onAbrir: () => void; onFixar: () => void; children: ReactNode }) {
  const meta = etapaDe(etapa)
  const { setNodeRef, isOver } = useDroppable({ id: etapa })
  const total = negocios.reduce((s, n) => s + n.valor, 0)
  const estilo = largura ? { flex: `0 0 ${largura}px`, width: largura } : undefined
  // Coluna estreita (todas dividindo a tela): só o número de clientes, e o alfinete aparece ao passar o mouse.
  const compacta = largura !== undefined && largura < 220
  return (
    <section ref={setNodeRef} style={estilo} onMouseEnter={onEntrar} className={`crm-coluna ${meta.classe} ${isOver ? 'crm-coluna--alvo' : ''} ${fina ? 'crm-coluna--fina' : ''} ${fixa ? 'crm-coluna--fixa' : ''}`} aria-label={`Coluna ${meta.nome}`}>
      {fina && (
        <button type="button" className="crm-tira" aria-label={`Abrir a coluna ${meta.nome}, ${quantosClientes(negocios.length)}`} onClick={onAbrir}>
          <span className="crm-ponto" aria-hidden="true" />
          <span className="crm-tira-n ad-num">{negocios.length}</span>
          <span className="crm-tira-nome">{meta.nome}</span>
          <span className="crm-tira-mini" aria-hidden="true">{negocios.slice(0, 8).map((n) => <i key={n.id} />)}</span>
        </button>
      )}
      <div className="crm-coluna-dentro" hidden={fina}>
        <div className="crm-coluna-cab"><span className="crm-ponto" aria-hidden="true" /><b>{meta.nome}</b><span className="ad-mute2" title={quantosClientes(negocios.length)}>{compacta ? negocios.length : quantosClientes(negocios.length)}</span>
          {largura !== undefined && (!compacta || fixa) && <button type="button" className={`crm-alfinete ${fixa ? 'crm-alfinete--on' : ''}`} aria-pressed={fixa} aria-label={fixa ? `Soltar a coluna ${meta.nome}` : `Deixar a coluna ${meta.nome} aberta`} title={fixa ? 'Soltar a coluna' : 'Deixar sempre aberta'} onClick={onFixar}><Icone nome="alfinete" tamanho={14} /></button>}
        </div>
        <div className="crm-coluna-total ad-num">{`Total ${reais(total)}`}</div>
        <div className="crm-coluna-corpo">
          <SortableContext items={negocios.map((n) => n.id)} strategy={verticalListSortingStrategy}>
            {negocios.length > 0 ? children : <div className="crm-vazia">{isOver ? 'Solte aqui' : 'Ninguém aqui'}</div>}
          </SortableContext>
        </div>
      </div>
    </section>
  )
}

function CartaoArrastavel({ n, travado, aberto, children }: { n: Negocio; travado: boolean; aberto: boolean; children: ReactNode }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: n.id, disabled: travado })
  return (
    <div ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition }} {...attributes} {...(travado ? {} : listeners)} role="group" aria-label={nomeDoCartao(n)} aria-roledescription={travado ? undefined : 'cartão que pode ser arrastado'} className={`crm-cartao ${etapaDe(n.etapa).classe} ${isDragging ? 'crm-cartao--saindo' : ''} ${travado ? '' : 'crm-cartao--pega'} ${aberto ? 'crm-cartao--aberto' : ''}`}>
      {children}
    </div>
  )
}

function Cartao({ n, contato, podeMexer, onAbrir, onMover }: { n: Negocio; contato: Contato | null; podeMexer: boolean; onAbrir: () => void; onMover: (e: EtapaNegocio) => void }) {
  const naoArrastar = { onPointerDown: (e: React.PointerEvent) => e.stopPropagation(), onKeyDown: (e: React.KeyboardEvent) => e.stopPropagation() }
  const nome = nomeDoCartao(n)
  const pl = planoDoValor(n.valor)
  const linha = [n.contato_empresa, pl ? `${NOME_DO_PLANO[pl.plano]} ${pl.ciclo}` : null].filter(Boolean).join(' · ')
  const falta = podeMexer ? faltaNoCartao(n, n.contato_id ? contato : null) : []
  const corpo = (
    <>
      <b className="crm-cartao-titulo">{nome}</b>
      {linha && <span className="ad-mute2">{linha}</span>}
      {n.valor > 0 && <span className="crm-cartao-valor ad-num">{reais(n.valor)}</span>}
      {n.prazo && <Prazo n={n} retorno />}
      {falta.length > 0 && <span className="nc-falta">{falta.map((f) => <span key={f}>{`+ ${f}`}</span>)}</span>}
    </>
  )
  return (
    <>
      {podeMexer ? <button type="button" className="nc-abrir" aria-label={`Abrir ${nome}`} onClick={onAbrir}>{corpo}</button> : corpo}
      {podeMexer && (
        <div className="crm-cartao-acoes" {...naoArrastar}>
          <label className="crm-mover"><span className="crm-so-leitor">{`Mover ${nome} para`}</span>
            <select aria-label={`Mover ${nome} para`} value={n.etapa} onChange={(e) => onMover(e.target.value as EtapaNegocio)}>
              {ETAPAS.map((e) => <option key={e.id} value={e.id}>{e.id === n.etapa ? `Mover (está em ${e.nome})` : e.nome}</option>)}
            </select>
          </label>
        </div>
      )}
    </>
  )
}

/** Campo de texto curto, sem microfone (Luiz, 13/12/2026). */
function Campo({ rotulo, obs, valor, onChange, placeholder, type = 'text', autoFocus, autoComplete }: { rotulo: string; obs?: string; valor: string; onChange: (v: string) => void; placeholder?: string; type?: string; autoFocus?: boolean; autoComplete?: string }) {
  return (
    <label className="nc-campo"><span className="nc-rot">{rotulo}{obs && <span> {obs}</span>}</span>
      <input type={type} value={valor} placeholder={placeholder} autoFocus={autoFocus} autoComplete={autoComplete} onChange={(e) => onChange(e.target.value)} />
    </label>
  )
}

function CadastroRapido({ api, contatos, onFechar, onSalvo, onCompleto }: { api: RepresentanteApi; contatos: Contato[]; onFechar: () => void; onSalvo: (nome: string) => void | Promise<void>; onCompleto: (nome: string, telefone: string) => void }) {
  const [nome, setNome] = useState('')
  const [telefone, setTelefone] = useState('')
  const [usar, setUsar] = useState<Contato | null>(null)
  const [erro, setErro] = useState('')
  const [enviando, setEnviando] = useState(false)
  const parecido = usar ? null : contatoParecido(contatos, nome)
  const pronto = nome.trim().length >= 2
  const salvar = async (e: FormEvent) => {
    e.preventDefault()
    if (!pronto || enviando) return
    setEnviando(true); setErro('')
    let contatoId = usar?.id
    if (!contatoId) {
      const c = await api.salvarContato({ nome: nome.trim(), telefone: telefone.trim() })
      if (!c.ok) { setEnviando(false); setErro(c.mensagem); return }
      contatoId = c.contato.id
    }
    const r = await api.salvarNegocio({ titulo: nome.trim(), valor: '0', etapa: 'novo', prazo: null, contato_id: contatoId })
    setEnviando(false)
    if (r.ok) await onSalvo(nome.trim()); else setErro(r.mensagem)
  }
  return (
    <div className="nc-fundo" onClick={onFechar}>
      <form role="dialog" aria-modal="true" aria-label="Novo cliente" className="nc-folha" onClick={(e) => e.stopPropagation()} onSubmit={salvar}>
        <span className="nc-puxa" aria-hidden="true" />
        <div className="nc-cab"><h2>Novo cliente</h2><button type="button" className="nc-x" aria-label="Fechar" onClick={onFechar}><Icone nome="x" tamanho={16} /></button></div>
        <Campo rotulo="Nome do cliente" valor={nome} onChange={(v) => { setNome(v); setUsar(null) }} placeholder="Nome e sobrenome" autoFocus autoComplete="off" />
        {parecido && (
          <div className="nc-sug">
            <span>Já está nos seus contatos: <b>{[parecido.nome, parecido.empresa].filter(Boolean).join(' · ')}</b></span>
            <button type="button" className="ad-botao ad-botao--lime" aria-label={`Usar ${parecido.nome}`} onClick={() => { setUsar(parecido); setNome(parecido.nome); setTelefone(parecido.telefone ?? '') }}>Usar</button>
          </div>
        )}
        {!usar && <Campo rotulo="WhatsApp" obs="(se tiver)" type="tel" valor={telefone} onChange={setTelefone} placeholder="(31) 90000-0000" autoComplete="off" />}
        {usar && <p className="ad-mute2">{`O negócio fica ligado a ${usar.nome}, que já está nos seus contatos.`}</p>}
        {erro && <p role="alert" className="ad-erro">{erro}</p>}
        <button type="submit" className="ad-botao ad-botao--lime nc-cheio" disabled={!pronto || enviando}>Salvar</button>
        {!usar && <button type="button" className="ad-botao nc-cheio" disabled={!pronto} onClick={() => onCompleto(nome.trim(), telefone.trim())}>Preencher tudo agora</button>}
        <p className="ad-mute2 nc-centro">Plano, etapa e retorno você completa depois, tocando no cartão.</p>
      </form>
    </div>
  )
}

const RETORNOS: ReadonlyArray<{ nome: string; dias: number }> = [{ nome: 'Hoje', dias: 0 }, { nome: 'Amanhã', dias: 1 }, { nome: 'Em 3 dias', dias: 3 }, { nome: 'Em 1 semana', dias: 7 }]

function FichaCliente({ api, negocio, contato, nomeInicial, telefoneInicial, onFechar, onSalvo, onTirado }: { api: RepresentanteApi; negocio?: Negocio; contato: Contato | null; nomeInicial?: string; telefoneInicial?: string; onFechar: () => void; onSalvo: (nome: string) => void | Promise<void>; onTirado: (nome: string) => void | Promise<void> }) {
  const pl = negocio ? planoDoValor(negocio.valor) : null
  const [d, setD] = useState({
    nome: contato?.nome ?? (negocio && !negocio.contato_id ? negocio.titulo : nomeInicial ?? ''),
    telefone: contato?.telefone ?? telefoneInicial ?? '',
    empresa: contato?.empresa ?? '',
    plano: pl?.plano ?? null as IdPlano | null,
    ciclo: pl?.ciclo ?? ('mensal' as Ciclo),
    etapa: negocio?.etapa ?? ('novo' as EtapaNegocio),
    prazo: negocio?.prazo ?? '',
    obs: '',
  })
  const [escolherDia, setEscolherDia] = useState(false)
  const [erro, setErro] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [tirando, setTirando] = useState(false)
  // Valor que não bate com nenhum plano (negócio antigo, desconto): fica como está até escolher um plano.
  const valor = d.plano ? valorDoPlano(d.plano, d.ciclo) : (negocio?.valor ?? 0)
  const pronto = d.nome.trim().length >= 2
  const titulo = `Ficha de ${d.nome.trim() || 'novo cliente'}`
  const tituloFixo = negocio ? `Ficha de ${nomeDoCartao(negocio)}` : (nomeInicial ? `Ficha de ${nomeInicial}` : titulo)
  const zap = d.telefone.replace(/\D/g, '')
  // No celular a ficha ocupa a tela: começa do topo, não de onde o quadro estava rolado.
  const topo = useCallback((el: HTMLFormElement | null) => { el?.scrollIntoView?.({ block: 'start' }) }, [])

  const salvar = async (e: FormEvent) => {
    e.preventDefault()
    if (!pronto || enviando) return
    setEnviando(true); setErro('')
    let contatoId = negocio?.contato_id ?? null
    const dadosContato = { nome: d.nome.trim(), telefone: d.telefone.trim(), empresa: d.empresa.trim() }
    const mudouContato = !contato || contato.nome !== dadosContato.nome || (contato.telefone ?? '') !== dadosContato.telefone || (contato.empresa ?? '') !== dadosContato.empresa
    if (mudouContato) {
      const c = await api.salvarContato(contato ? { id: contato.id, email: contato.email ?? '', cargo: contato.cargo ?? '', cidade: contato.cidade ?? '', uf: contato.uf ?? '', ...dadosContato } : dadosContato)
      if (!c.ok) { setEnviando(false); setErro(c.mensagem); return }
      contatoId = c.contato.id
    }
    const titulo = tituloDoNegocio(d.plano, d.ciclo, d.plano || !negocio ? d.nome : (negocio.contato_id ? d.nome : negocio.titulo))
    const r = await api.salvarNegocio({ id: negocio?.id, titulo: d.plano || !negocio || negocio.contato_id ? titulo : negocio.titulo, valor: valorParaEnviar(valor), etapa: d.etapa, prazo: d.prazo || null, contato_id: contatoId })
    if (!r.ok) { setEnviando(false); setErro(r.mensagem); return }
    if (d.obs.trim() && contatoId) await api.criarAtividade({ contato_id: contatoId, tipo: 'nota', descricao: d.obs.trim() })
    setEnviando(false)
    await onSalvo(d.nome.trim())
  }
  const tirar = async () => {
    if (!negocio) return
    const r = await api.apagarNegocio(negocio.id)
    setTirando(false)
    if (!r.ok) { setErro(r.mensagem); return }
    await onTirado(nomeDoCartao(negocio))
  }

  return (
    <form ref={topo} className="nc-ficha" aria-label={tituloFixo} onSubmit={salvar}>
      <div className="nc-cab">
        <button type="button" className="nc-x nc-so-fone" aria-label="Voltar ao quadro" onClick={onFechar}><Icone nome="seta-esquerda" tamanho={18} /></button>
        <h2>{d.nome.trim() || 'Novo cliente'}</h2>
        <button type="button" className="nc-x nc-so-pc" aria-label="Fechar a ficha" onClick={onFechar}><Icone nome="x" tamanho={16} /></button>
      </div>

      <span className="ad-rotulo">QUEM É</span>
      <Campo rotulo="Nome do cliente" valor={d.nome} onChange={(nome) => setD({ ...d, nome })} placeholder="Nome e sobrenome" autoComplete="off" />
      <div className="nc-dois">
        <Campo rotulo="WhatsApp" type="tel" valor={d.telefone} onChange={(telefone) => setD({ ...d, telefone })} placeholder="(31) 90000-0000" autoComplete="off" />
        <Campo rotulo="Empresa" obs="(se tiver)" valor={d.empresa} onChange={(empresa) => setD({ ...d, empresa })} placeholder="Loja da Ju" autoComplete="off" />
      </div>

      <span className="ad-rotulo">O QUE VAI COMPRAR {!(valor > 0) && <span className="nc-falta-tag">falta</span>}</span>
      <div className="nc-planos" role="group" aria-label="Plano">
        {PLANOS.map((p) => (
          <button key={p} type="button" className={`nc-plano ${d.plano === p ? 'nc-plano--on' : ''}`} aria-pressed={d.plano === p} onClick={() => setD({ ...d, plano: d.plano === p ? null : p })}>
            <b>{NOME_DO_PLANO[p]}</b><span>{`${reais(MENSAL[p]).replace(/,00$/, '')}/mês`}</span>
          </button>
        ))}
      </div>
      <div className="nc-seg" role="group" aria-label="Como vai pagar">
        <button type="button" aria-pressed={d.ciclo === 'mensal'} onClick={() => setD({ ...d, ciclo: 'mensal' })}>Mensal</button>
        <button type="button" aria-pressed={d.ciclo === 'anual'} onClick={() => setD({ ...d, ciclo: 'anual' })}>Anual −20%</button>
      </div>
      <p className="ad-mute2">{valor > 0 ? `Valor: ${reais(valor)} ${d.plano && d.ciclo === 'anual' ? 'por ano' : 'por mês'}.` : 'Toque no plano que o cliente quer: o valor entra sozinho.'}</p>

      <span className="ad-rotulo">PRÓXIMO PASSO {!d.prazo && <span className="nc-falta-tag">falta</span>}</span>
      <span className="nc-rot">Em que pé está</span>
      <div className="nc-chips" role="group" aria-label="Em que pé está">
        {ETAPAS.map((e) => <button key={e.id} type="button" className={`nc-chip ${e.classe}`} aria-pressed={d.etapa === e.id} onClick={() => setD({ ...d, etapa: e.id })}><span className="crm-ponto" aria-hidden="true" />{e.nome}</button>)}
      </div>
      <span className="nc-rot">Quando falar de novo</span>
      <div className="nc-chips" role="group" aria-label="Quando falar de novo">
        {RETORNOS.map((r) => { const dia = diaDoRetorno(r.dias); return <button key={r.nome} type="button" className="nc-chip" aria-pressed={!escolherDia && d.prazo === dia} onClick={() => { setEscolherDia(false); setD({ ...d, prazo: dia }) }}>{r.nome}</button> })}
        <button type="button" className="nc-chip" aria-pressed={escolherDia || (!!d.prazo && !RETORNOS.some((r) => diaDoRetorno(r.dias) === d.prazo))} onClick={() => setEscolherDia(true)}>Escolher o dia</button>
      </div>
      {escolherDia && <label className="nc-campo"><span className="nc-rot">Dia</span><input type="date" value={d.prazo} onChange={(e) => setD({ ...d, prazo: e.target.value })} /></label>}
      {d.prazo && <p className="ad-mute2">{`${retornoPorExtenso(d.prazo)}. O cartão avisa no dia.`}</p>}

      <CampoFalado rotulo="Observação" obs="(se quiser)" valor={d.obs} onChange={(obs) => setD({ ...d, obs })} placeholder="O que o cliente contou, em poucas palavras" />
      {d.obs.trim() && <p className="ad-mute2">Vai para o histórico do contato.</p>}

      {erro && <p role="alert" className="ad-erro">{erro}</p>}
      <div className="ad-linha">
        <button type="submit" className="ad-botao ad-botao--lime nc-salvar" disabled={!pronto || enviando}>Salvar</button>
        <button type="button" className="ad-botao nc-so-pc" onClick={onFechar}>Fechar</button>
      </div>
      {(zap.length >= 10 || negocio) && (
        <div className="nc-rodape">
          {zap.length >= 10 && <a className="ad-botao" href={`https://wa.me/${zap.length <= 11 ? `55${zap}` : zap}`} target="_blank" rel="noreferrer">Chamar no WhatsApp</a>}
          {negocio && <button type="button" className="ad-link crm-link-apagar" onClick={() => setTirando(true)}>Tirar do quadro</button>}
        </div>
      )}
      {tirando && negocio && (
        <div role="alertdialog" aria-label="Tirar do quadro?" className="ad-rep-confirma">
          <b>Tirar do quadro?</b>
          <p className="ad-p">{`O cartão de ${nomeDoCartao(negocio)} sai do quadro e não dá para desfazer. O contato continua na sua lista.`}</p>
          <div className="ad-linha">
            <button type="button" className="ad-botao ad-botao--aviso" onClick={() => void tirar()}>Sim, tirar</button>
            <button type="button" className="ad-botao" onClick={() => setTirando(false)}>Não tirar</button>
          </div>
        </div>
      )}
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

export function FormContato({ api, contato, onFechar, onSalvo }: { api: RepresentanteApi; contato?: Contato; onFechar: () => void; onSalvo: (c: Contato) => void | Promise<void> }) {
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

export function UmContato({ api, contato, negocios, podeMexer, onMudou, onVoltar }: { api: RepresentanteApi; contato: Contato; negocios: Negocio[]; podeMexer: boolean; onMudou: () => Promise<void>; onVoltar: (aviso: string) => void }) {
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
        {negocios.length === 0 && <p className="ad-mute">Nenhum negócio ligado a este contato. Crie um no “Funil de vendas”.</p>}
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
        <div className="ad-kpi"><span className="ad-kpi-nome">Negócios em aberto</span><span className="ad-kpi-v">{n.abertos}</span><span className="ad-mute2">no seu funil de vendas</span></div>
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
