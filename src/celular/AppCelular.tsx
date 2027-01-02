// M33 — o Atlas no celular (PWA em /app). Fiel a prototipo/celular (M00 a M09).
// O celular é o controle remoto do notebook do cliente: daqui saem os pedidos (ideia, visual, ajustes, nome, construir, pausar)
// e aqui chegam o estado do notebook, o progresso, as telas e o status das obras. Quem desenha e constrói é sempre o Claude
// do cliente, no notebook dele. As telas recebidas são NÃO confiáveis: só aparecem num iframe com sandbox vazio.
import { AgenteCelular, type TelaDoCelular } from './AgenteCelular'
import { SucessoCelular } from './SucessoCelular'
import type { Faltou } from '../app/ponte-ideia'
import { linhaDecisao, nomeDoAssunto, recomendadaDe, respondida, respostaDe, type Resposta } from '../app/decisoes'
import { PerguntaCidade } from '../app/PerguntaCidade'
import { ChipPerfil, EscolherPerfil, FolhaPerfis } from './PerfisDoApp'
import { guardarUltimoPerfil, listaDePerfis, ultimoPerfil, type IdPerfil, type PontePerfis } from './perfis'
import { paisDoNavegador } from '../web/paises'
import { CartaoUsar } from './UsarCelular'
import { lerToques, ordenarPorToque, tocar } from './ordem-obras'
import { CartaoNuvem, JeitoNaConta, rotuloDoLugar, type AcaoNuvem } from './NuvemCelular'
import { idiomaAntesDeAtivar, usarIdiomaNaTela } from '../i18n/app'
import type { Idioma } from '../i18n/idioma'
import { Fragment, lazy, Suspense, useCallback, useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react'
import { FilaAvisos, temAvisos } from './FilaAvisos'
import { Icone } from '../ui/Icone'
import { useVoz } from '../ui/voz'
import { Monograma } from '../marca/Marca'
import canteiro from '../assets/canteiro-3d.jpg'
import type { ObraStatus } from '../web/obras-status'
import type { ApiCelular, AtividadeObra, EstadoCelular, LugarDaObra, PedidoResumo, Projeto, TipoPedido } from './api'
import { apagarRascunho, guardarRascunho, lerRascunho, type Rascunho } from './rascunho'
import { textoAvanco } from '../app/avanco'
import { ambienteDoNavegador, desligarAvisos, ligarAvisos, situacaoDosAvisos, type SituacaoAvisos } from './avisos'
import { semFaceId, type FaceId } from './faceid'
import { ObraViva } from './ObraViva'
import { vigiarVersaoNova } from './versao-nova'
import { CartaoTestar, TelaTestar } from './TestarCelular'
import { PlanoCelular, cortesiaAcabando, fraseCortesia, type Cortesia } from './PlanoCelular'
import { CartaoMomento, FolhaAjuda, precisaAgir } from './MomentoCelular'
import { ID_NOTEBOOK, type MomentoCelular, type NotebookCelular } from '../app/celular-remoto'
import { AppsProntos } from '../app/AppsProntos'
import { SeuNotebook } from './SeuNotebook'
import { CartaoMelhoriaLogin, CartaoMudanca, CartaoNoAr, CartaoOcorrencia, CartaoRevisao, CartaoTrava, FolhaContas, contasFaltando, type Pedir } from './TudoCelular'
import { leitorComCache } from './ponte-testar-celular'
import type { ResumoTesteCelular } from '../app/teste-celular'
import './celular.css'
import { localDaTela, fusoDaTela } from '../i18n/formato'
import { Alca } from './Alca'
import { useSemZoom } from './travar-zoom'
import { ContextoForcaCelular, FolhaForca, LinkForca, RaioForca } from './ForcaCelular'
import { telaComPalavras } from '../app/forca-contexto'
// Os painéis do representante e do administrador só carregam para quem entra nesses perfis.
const PerfilRepresentante = lazy(() => import('../web/PaineisNoApp').then((m) => ({ default: m.PerfilRepresentante })))
const JeitosCelular = lazy(() => import('./JeitosCelular').then((m) => ({ default: m.JeitosCelular })))
const PerfilAdmin = lazy(() => import('../web/PaineisNoApp').then((m) => ({ default: m.PerfilAdmin })))

type Tela = 'entrar' | 'faceid-ligar' | 'faceid-abrir' | 'obras' | 'rascunho' | 'mesma-ideia' | 'ideia' | 'visual' | 'projeto' | 'obra' | 'notebook' | 'testar' | 'prontos' | 'plano'
type Aba = 'andamento' | 'concluidas' | 'paradas' | 'excluidas'

const protegido = (d: string) => d.startsWith('<!doctype html><meta http-equiv="Content-Security-Policy" content="default-src \'none\'')
const hora = (iso: string) => new Date(iso).toLocaleTimeString(localDaTela(), { timeZone: fusoDaTela(), hour: '2-digit', minute: '2-digit' }).replace(/^(\d\d):(\d\d)$/, '$1h$2')

function Voltar({ onClick, rotulo }: { onClick: () => void; rotulo: string }) {
  return <button type="button" className="cel-voltar" aria-label={rotulo} onClick={onClick}><Icone nome="chevron" /></button>
}

function Cabecalho({ rotulo, onVoltar, voltarRotulo, etapa }: { rotulo: string; onVoltar: () => void; voltarRotulo: string; etapa?: number }) {
  return (
    <>
      <header className="cel-topo"><Voltar onClick={onVoltar} rotulo={voltarRotulo} /><span className="cel-rotulo">{rotulo}</span><RaioForca /></header>
      {etapa && <div className="cel-etapas" aria-hidden="true">{[1, 2, 3].map((n) => <span key={n} className={n <= etapa ? 'on' : ''} />)}</div>}
    </>
  )
}

/** Microfone grande que junta o que foi falado ao texto. */
function MicFalar({ aoFalar, titulo, sub, pequeno }: { aoFalar: (t: string) => void; titulo?: string; sub?: string; pequeno?: boolean }) {
  const { gravando, alternar, suportado } = useVoz(aoFalar)
  const botao = (
    <button type="button" className={`cel-mic ${pequeno ? 'cel-mic--p' : ''} ${gravando ? 'cel-mic--grava' : ''}`} aria-pressed={gravando} aria-label={gravando ? 'Parar de gravar' : 'Falar'} onClick={alternar} disabled={!suportado}>
      <Icone nome="microfone" tamanho={pequeno ? 22 : 28} />
    </button>
  )
  if (!titulo) return botao
  return (
    <div className="cel-falar">
      {botao}
      <div><span className="cel-forte">{gravando ? 'Estou ouvindo' : titulo}</span><span className="cel-sub">{gravando ? 'Toque para terminar' : suportado ? sub : 'Este navegador não escuta a voz. Pode digitar.'}</span></div>
    </div>
  )
}

// ── M00 Entrar ──
// O tamanho do código é o do e-mail (o Supabase manda de 6 a 8 números): a tela não promete um número de dígitos.
const CODIGO_OK = /^\d{6,8}$/

function Entrar({ api, onEntrou }: { api: ApiCelular; onEntrou: (email: string) => void }) {
  const [email, setEmail] = useState('')
  const [codigo, setCodigo] = useState('')
  const [fase, setFase] = useState<'email' | 'codigo'>('email')
  const [erro, setErro] = useState('')
  const [indo, setIndo] = useState(false)
  const idE = useId(), idC = useId()
  const agir = async (f: () => Promise<void>) => { setErro(''); setIndo(true); try { await f() } catch (e) { setErro((e as Error).message || 'Não deu certo: o servidor do Atlas não respondeu (pode ser a internet do celular). Confira a conexão e tente de novo.') } finally { setIndo(false) } }
  return (
    <main className="cel">
      <header className="cel-topo"><span className="cel-marca"><Monograma largura={34} altura={19} />ATLAS</span><RaioForca comNome /></header>
      <div className="cel-corpo">
        <img src={canteiro} alt="O canteiro do Atlas: um prédio subindo" style={{ width: '100%', height: 220, objectFit: 'cover', borderRadius: 20 }} />
        <h1 className="cel-titulo">A sua obra, no bolso.</h1>
        <p className="cel-texto">Conte a ideia, veja as telas e acompanhe a construção daqui. Quem trabalha é o seu notebook, ligado no escritório.</p>
        {fase === 'email' ? (
          <div className="cel-campo"><label htmlFor={idE} className="cel-rotulo">E-mail da sua compra</label><input id={idE} type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></div>
        ) : (
          <div className="cel-campo">
            <label htmlFor={idC} className="cel-rotulo">Código que chegou no e-mail</label>
            <input id={idC} inputMode="numeric" autoComplete="one-time-code" value={codigo} onChange={(e) => setCodigo(e.target.value)} style={{ fontFamily: "'Geist Mono', monospace", letterSpacing: '.3em', fontSize: 22 }} />
            <span className="cel-sub">Mandamos para {email}</span>
            {(() => { const sa = api.ultimaSaida?.(); return sa ? <span className="cel-sub cel-saida">O login caiu sozinho em {new Date(sa.quando).toLocaleString(localDaTela(), { timeZone: fusoDaTela(), day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })} · código {sa.motivo}. Se acontecer de novo, mande uma foto desta linha.</span> : null })()}
          </div>
        )}
        {erro && <p className="cel-erro" role="alert">{erro}</p>}
      </div>
      <footer className="cel-rodape">
        {fase === 'email'
          ? <button type="button" className="cel-botao" disabled={indo || !email.includes('@')} onClick={() => agir(async () => { await api.pedirCodigo(email.trim()); setFase('codigo') })}>Receber o código</button>
          : <button type="button" className="cel-botao" disabled={indo || !CODIGO_OK.test(codigo.replace(/\D/g, ''))} onClick={() => agir(async () => { await api.entrar(email.trim(), codigo); onEntrou(email.trim()) })}>Entrar</button>}
      </footer>
    </main>
  )
}

// ── M01 Minhas obras ──
function selo(o: ObraStatus): { texto: string; classe: string } {
  if (o.estado === 'pronta' || o.estado === 'no_ar') return { texto: o.estado === 'no_ar' ? 'No ar' : 'Pronta', classe: 'cel-selo--neutro' }
  if (o.estado === 'aguardando_aprovacao') return { texto: 'Sua vez', classe: 'cel-selo--vez' }
  if (o.estado === 'pausada') return { texto: 'Parada', classe: 'cel-selo--vez' }
  return { texto: 'Construindo', classe: '' }
}
const SELO_FASE: Record<Projeto['fase'], string> = {
  jeitos: 'Sua vez', na_fila: 'No computador', perguntas: 'Sua vez', visual_no_computador: 'No computador', desenhando: 'Desenhando', telas_prontas: 'Sua vez', ajustando: 'Ajustando', pensando_nomes: 'Pensando', nomes_prontos: 'Sua vez', pronto_para_construir: 'Sua vez', construindo: 'Construindo', erro: 'Deu erro',
}
const ETAPA_FASE: Record<Projeto['fase'], string> = {
  jeitos: 'Projeto · escolher o jeito do sistema', na_fila: 'Projeto · escolher o visual no computador', perguntas: 'Projeto · faltou decidir', visual_no_computador: 'Projeto · escolher o visual no computador', desenhando: 'Projeto · desenhando as telas', telas_prontas: 'Projeto · as telas estão prontas', ajustando: 'Projeto · ajustando as telas',
  pensando_nomes: 'Projeto · pensando nos nomes', nomes_prontos: 'Projeto · escolha o nome', pronto_para_construir: 'Projeto · pronto para construir', construindo: 'Obra começando', erro: 'Projeto · algo deu errado',
}

/** M41: ligar os avisos da obra neste celular (a cota do Claude voltou, a obra parou, a obra ficou pronta). */
function CartaoAvisos({ api }: { api: ApiCelular }) {
  const amb = ambienteDoNavegador()
  const [sit, setSit] = useState<SituacaoAvisos>(() => situacaoDosAvisos(amb))
  const [erro, setErro] = useState('')
  const [mudando, setMudando] = useState(false)
  const [desligou, setDesligou] = useState(false)
  useEffect(() => {
    if (!amb.suporta || amb.permissao !== 'granted') return
    navigator.serviceWorker.ready.then((r) => r.pushManager.getSubscription()).then((s) => { if (s) setSit('ligado') }, () => {})
  }, [amb.suporta, amb.permissao])
  if (!api.avisos || sit === 'sem-suporte') return null
  const ligar = async () => {
    const r = await ligarAvisos({
      pedirPermissao: () => Notification.requestPermission(),
      chave: () => api.avisos!.chave(),
      assinar: async (o) => (await navigator.serviceWorker.ready).pushManager.subscribe(o),
      enviar: (a) => api.avisos!.assinar(a),
    })
    setSit(r)
    setDesligou(false)
  }
  const desligar = async () => {
    const r = await desligarAvisos({
      atual: async () => (await navigator.serviceWorker.ready).pushManager.getSubscription(),
      enviar: async (endpoint) => { await api.avisos!.desligar?.(endpoint) },
    })
    setSit(r)
    setDesligou(true)
  }
  // Luiz, 07/12/2026: "não era para ativar ou desativar avisos?" — um botão de liga e desliga, nos dois sentidos.
  const trocar = async () => {
    setErro('')
    setMudando(true)
    try { await (sit === 'ligado' ? desligar() : ligar()) }
    catch (e) { setErro((e as Error).message || (sit === 'ligado' ? 'Não consegui desligar os avisos agora: confira a internet do celular e tente de novo.' : 'Não consegui ligar os avisos: confira se o celular está com internet e se os avisos do navegador estão permitidos, e tente de novo.')) }
    finally { setMudando(false) }
  }
  const textos: Record<Exclude<SituacaoAvisos, 'sem-suporte'>, string> = {
    'pode-ligar': desligou ? 'Ligue de novo quando quiser.' : 'Ligue para receber um aviso quando a cota do Claude voltar, quando a obra parar ou quando ficar pronta.',
    ligado: 'O Atlas avisa quando a cota voltar, quando a obra parar ou ficar pronta.',
    bloqueado: 'Os avisos estão bloqueados neste celular. Libere nas configurações do navegador para o Atlas poder avisar.',
    'iphone-tela-inicio': 'No iPhone, os avisos só chegam com o Atlas na Tela de Início: no Safari, toque em Compartilhar e em "Adicionar à Tela de Início".',
  }
  const temChave = sit === 'ligado' || sit === 'pode-ligar'
  return (
    <div className="cel-cartao cel-linha" style={{ flexDirection: 'row', alignItems: 'center' }} role="region" aria-label="Avisos da obra neste celular">
      <span className={`cel-bolinha ${sit === 'ligado' ? '' : 'cel-bolinha--aviso'}`}><Icone nome="sino" /></span>
      <span style={{ display: 'flex', flexDirection: 'column', gap: 6, flex: 1, minWidth: 0 }}>
        <span className="cel-forte">Avisos da obra</span>
        {temChave && <span className={`cel-estado${sit === 'ligado' ? ' cel-estado--on' : ''}`}>{sit === 'ligado' ? 'Ligados' : 'Desligados'}</span>}
        <span className="cel-sub">{textos[sit as Exclude<SituacaoAvisos, 'sem-suporte'>]}</span>
        {erro && <span className="cel-sub" role="alert">{erro}</span>}
      </span>
      {temChave && <button type="button" role="switch" aria-checked={sit === 'ligado'} aria-label="Avisos da obra" className={`cel-chave${sit === 'ligado' ? ' cel-chave--on' : ''}`} disabled={mudando} onClick={() => { void trocar() }}><i /></button>}
    </div>
  )
}

const NOME_CONTA = { github: 'o GitHub', hosp: 'a Vercel', supabase: 'o Supabase', fly: 'o Fly.io', pagamento: 'o pagamento da obra' } as const
/** Luiz, 08/12/2026: diz qual conta falta (uma) ou quantas (várias). */
function textoContasFaltando(f: (keyof typeof NOME_CONTA)[]): string {
  return f.length === 1 ? `Falta ligar ${NOME_CONTA[f[0]]} neste notebook. Dá para ligar daqui.` : `Falta ligar ${f.length} contas. Dá para ligar daqui.`
}

function Obras({ perfilTopo, estado, obras, nome, onNova, onProntos, onAbrirObra, onAbrirProjeto, onNotebook, menu, pedirNotebook, contasAbertas, onContas, rascunho, onRascunho, cortesia, onPlano }: {
  /** Cortesia perto do fim ou vencida (Luiz, 28/12/2026). */ cortesia?: Cortesia | null; onPlano?: () => void
  rascunho?: Rascunho | null; onRascunho?: () => void; perfilTopo?: ReactNode; api?: ApiCelular; onProntos?: () => void; contasAbertas?: boolean; onContas?: (aberta: boolean) => void; estado: EstadoCelular | null; obras: ObraStatus[]; nome: string; onNova: () => void; onAbrirObra: (id: string) => void; onAbrirProjeto: (id: string) => void; onNotebook: () => void; menu: ReactNode
  /** Pedido que vale para o notebook todo (ligar uma conta). */
  pedirNotebook?: (tipo: TipoPedido, dados?: Record<string, unknown>) => Promise<void>
}) {
  const [aba, setAba] = useState<Aba>('andamento')
  const [contasLocal, setContasLocal] = useState(false)
  const contas = contasAbertas ?? contasLocal
  const setContas = onContas ?? setContasLocal
  const idsObras = new Set(obras.map((o) => o.id))
  // Luiz (10/12/2026): desenho que já virou obra não aparece de novo como projeto (o FIO no ar aparecia a 20%).
  const projetos = (estado?.projetos ?? []).filter((p) => !idsObras.has(p.obra_id))
  // João (14/12/2026): a ideia mandada com o notebook desligado não aparecia em lugar nenhum; ele falou de novo e virou 3 obras.
  // Agora ela aparece aqui, esperando o notebook ligar.
  const idsProjetos = new Set(projetos.map((p) => p.obra_id))
  const ideiasEsperando = (estado?.pedidos ?? []).filter((p) => p.tipo === 'obra_nova' && p.estado === 'pendente' && !idsObras.has(p.obra_id) && !idsProjetos.has(p.obra_id))
  const lista: Record<Aba, Array<{ id: string; nome: string; etapa: string; selo: { texto: string; classe: string }; pct: number; quando: string; abrir: () => void; em?: string }>> = {
    andamento: [
      ...ideiasEsperando.map((p) => ({ id: p.obra_id, nome: 'Ideia nova', etapa: estado?.computador.ligado ? 'O notebook está pegando a sua ideia' : 'Esperando o notebook ligar', selo: { texto: 'Esperando o notebook', classe: '' }, pct: 0, quando: `Mandada às ${hora(p.criado_em)}`, em: p.criado_em, abrir: () => onAbrirProjeto(p.obra_id) })),
      ...projetos.map((p) => ({ id: p.obra_id, nome: p.nome || 'Obra nova', etapa: ETAPA_FASE[p.fase], selo: { texto: SELO_FASE[p.fase], classe: ['telas_prontas', 'nomes_prontos', 'pronto_para_construir', 'erro'].includes(p.fase) ? 'cel-selo--vez' : '' }, pct: p.progresso.total ? Math.round((p.progresso.feitas / p.progresso.total) * 20) : 0, quando: `Atualizado às ${hora(p.atualizado_em)}`, em: p.atualizado_em, abrir: () => onAbrirProjeto(p.obra_id) })),
      ...obras.filter((o) => o.estado === 'construindo' || o.estado === 'aguardando_aprovacao').map((o) => ({ id: o.id, nome: o.nome, etapa: `Etapa ${o.etapa_atual.numero} de ${o.total_etapas} · ${o.etapa_atual.rotulo}`, selo: selo(o), pct: o.percentual, quando: o.ultima_noticia, em: o.quando, abrir: () => onAbrirObra(o.id) })),
    ],
    concluidas: obras.filter((o) => o.estado === 'pronta' || o.estado === 'no_ar').map((o) => ({ id: o.id, nome: o.nome, etapa: o.estado === 'no_ar' ? 'No ar' : 'Pronta', selo: selo(o), pct: 100, quando: `Desde ${new Date(o.quando).toLocaleDateString(localDaTela(), { timeZone: fusoDaTela() })}`, abrir: () => onAbrirObra(o.id) })),
    paradas: obras.filter((o) => o.estado === 'pausada').map((o) => ({ id: o.id, nome: o.nome, etapa: `Etapa ${o.etapa_atual.numero} de ${o.total_etapas}`, selo: selo(o), pct: o.percentual, quando: o.ultima_noticia, abrir: () => onAbrirObra(o.id) })),
    excluidas: [],
  }
  // Luiz, 11/12/2026 15h40: a obra que a pessoa abriu por último fica no topo.
  const listaOrdenada = ordenarPorToque(lista[aba], lerToques())
  const vazios: Record<Aba, string> = {
    andamento: 'Nenhuma obra em andamento. Toque em "Começar uma obra nova" e conte a sua ideia.',
    concluidas: 'Nenhuma obra concluída ainda.',
    paradas: 'Nenhuma obra parada. Se a cota do Claude acabar ou o notebook desligar, a obra aparece aqui e continua sozinha depois.',
    excluidas: 'Nenhuma obra excluída.',
  }
  const c = estado?.computador
  return (
    <main className="cel">
      <header className="cel-topo"><span className="cel-marca"><Monograma largura={34} altura={19} />ATLAS</span><span className="cel-topo__dir"><RaioForca comNome />{perfilTopo}</span></header>
      <div className="cel-corpo">
        <div><span className="cel-rotulo">{nome && nome !== 'Convidado' ? `Olá, ${nome}` : 'Olá'}</span><h1 className="cel-titulo">Minhas obras</h1></div>
        <button type="button" className="cel-cartao cel-linha" style={{ flexDirection: 'row', textAlign: 'left', cursor: 'pointer', color: 'inherit', fontFamily: 'inherit' }} onClick={onNotebook}>
          <span className={`cel-bolinha ${c && !c.ligado ? 'cel-bolinha--aviso' : ''}`}><Icone nome="computador" /></span>
          <span style={{ display: 'flex', flexDirection: 'column', gap: 3, flex: 1 }}>
            <span className="cel-forte">Notebook do escritório</span>
            <span className="cel-sub"><span className={`cel-ponto ${c?.ligado ? 'cel-ponto--vivo' : 'cel-ponto--off'}`} />{!c ? 'Conferindo…' : c.ligado ? `Ligado · Atlas aberto${c.ocupado ? ` · ${c.ocupado.toLowerCase()}` : ''}` : 'Desligado ou com o Atlas fechado'}</span>
          </span>
          <Icone nome="chevron" style={{ transform: 'rotate(180deg)' }} />
        </button>
        {cortesia && cortesiaAcabando(cortesia) && onPlano && (
          <button type="button" className="cel-cartao cel-cartao--aviso cel-linha" style={{ flexDirection: 'row', textAlign: 'left', cursor: 'pointer', color: 'inherit', fontFamily: 'inherit' }} onClick={onPlano}>
            <span className="cel-bolinha cel-bolinha--aviso"><Icone nome="presente" /></span>
            <span style={{ display: 'flex', flexDirection: 'column', gap: 3, flex: 1 }}><span className="cel-forte">{fraseCortesia(cortesia)}</span><span className="cel-sub">{cortesia.vencida ? 'Toque para assinar e voltar a construir.' : 'Toque para assinar. Assim o Atlas não para.'}</span></span>
          </button>
        )}
        {estado?.notebook?.versaoNova && pedirNotebook && <AtualizarNotebook versao={estado.notebook.versaoNova} pedir={pedirNotebook} />}
        {/* Luiz (10/12/2026, 05h45): a cobrança é ligada quando o dono quiser (no ar sem cobrança vale): não vira aviso aqui. */}
        {contasFaltando(estado?.notebook).filter((c) => c !== 'pagamento').length > 0 && (
          <button type="button" className="cel-cartao cel-cartao--aviso cel-linha" style={{ flexDirection: 'row', textAlign: 'left', cursor: 'pointer', color: 'inherit', fontFamily: 'inherit' }} onClick={() => setContas(true)}>
            <span className="cel-bolinha cel-bolinha--aviso"><Icone nome="alerta" /></span>
            <span style={{ display: 'flex', flexDirection: 'column', gap: 3, flex: 1 }}><span className="cel-forte">Suas contas</span><span className="cel-sub">{textoContasFaltando(contasFaltando(estado?.notebook).filter((c) => c !== 'pagamento'))}</span></span>
          </button>
        )}
        {contas && pedirNotebook && <FolhaContas notebook={estado?.notebook} ligado={!!c?.ligado} pedir={pedirNotebook} onFechar={() => setContas(false)} />}
        {/* Opção A (07/12/2026): os avisos moram em Conta; a tela inicial fica com o que pede ação e as obras. */}
        <button type="button" className="cel-novo" onClick={onNova}>
          <span className="cel-bolinha"><Icone nome="microfone" tamanho={24} /></span>
          <span><b>Começar uma obra nova</b><span>Conte a ideia falando. O notebook desenha as telas.</span></span>
        </button>
        {onProntos && <button type="button" className="cel-link cel-link--centro" onClick={onProntos}>Ou comece de um app pronto</button>}
        {rascunho && onRascunho && (
          <article className="cel-obra" aria-label={`Rascunho: ${rascunho.relato.slice(0, 40)}`}>
            <span style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
              <span style={{ display: 'flex', flexDirection: 'column', gap: 4 }}><span className="cel-obra__nome">Ideia guardada</span><span className="cel-sub">Ideia contada · ainda não mandou</span></span>
              <span className="cel-selo">RASCUNHO</span>
            </span>
            <span className="cel-sub">{rascunho.relato.length > 90 ? `${rascunho.relato.slice(0, 89).trimEnd()}…` : rascunho.relato}</span>
            <button type="button" className="cel-botao" onClick={onRascunho}>Continuar de onde parei</button>
          </article>
        )}
        <div className="cel-abas" role="tablist" aria-label="Situação das obras">
          {([['andamento', 'Em andamento'], ['concluidas', 'Concluídas'], ['paradas', 'Paradas'], ['excluidas', 'Excluídas']] as const).map(([id, n]) => (
            <button key={id} type="button" role="tab" className="cel-aba" aria-selected={aba === id} onClick={() => setAba(id)}>{n} <span style={{ fontFamily: "'Geist Mono', monospace", opacity: 0.75 }}>{lista[id].length}</span></button>
          ))}
        </div>
        {listaOrdenada.map((o) => (
          <button key={o.id} type="button" className="cel-obra" onClick={o.abrir}>
            <span style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
              <span style={{ display: 'flex', flexDirection: 'column', gap: 4 }}><span className="cel-obra__nome">{o.nome}</span><span className="cel-sub">{o.etapa}</span></span>
              <span className={`cel-selo ${o.selo.classe}`}>{o.selo.texto}</span>
            </span>
            <span className="cel-barra" aria-hidden="true"><span style={{ width: `${o.pct}%` }} /></span>
            <span className="cel-sub" style={{ justifyContent: 'space-between' }}><span>{o.quando}</span><span style={{ fontFamily: "'Geist Mono', monospace", color: 'var(--text)' }}>{textoAvanco(o.pct)}%</span></span>
          </button>
        ))}
        {lista[aba].length === 0 && <div className="cel-vazio">{vazios[aba]}</div>}
      </div>
      {menu}
    </main>
  )
}

// ── M02 Etapa 1: a ideia ──
function Ideia({ relato, setRelato, onVoltar, onContinuar }: { relato: string; setRelato: (t: string) => void; onVoltar: () => void; onContinuar: () => void }) {
  const [escrevendo, setEscrevendo] = useState(relato.length > 0)
  const id = useId()
  const juntar = useCallback((t: string) => { setEscrevendo(true); setRelato([relato, t].filter(Boolean).join(' ')) }, [relato, setRelato])
  return (
    <main className="cel">
      <Cabecalho rotulo="Etapa 1 de 3 · A ideia" onVoltar={onVoltar} voltarRotulo="Voltar para Minhas obras" etapa={1} />
      <div className="cel-corpo">
        <h1 className="cel-titulo">Conte tudo o que você imagina.</h1>
        <p className="cel-texto">Fale como se estivesse com um amigo na mesa de um restaurante. Quanto mais detalhe, mais certeiras ficam as telas.</p>
        {!escrevendo ? (
          <>
            {/* Luiz (17/12/2026, teste da ZOE CLINIC): falar e escrever com o mesmo peso, lado a lado. */}
            <div className="cel-jeitos" role="group" aria-label="Como você quer contar">
              <div className="cel-jeito cel-jeito--on"><MicFalar aoFalar={juntar} /><b>Falar</b></div>
              <button type="button" className="cel-jeito" aria-label="Escrever" onClick={() => setEscrevendo(true)}><span className="cel-jeito__icone"><Icone nome="lapis" tamanho={26} /></span><b>Escrever</b></button>
            </div>
            <span className="cel-rotulo">Ideias do que contar</span>
            <div className="cel-chips">{['Como é hoje, no papel', 'Quem usa e o que cada um vê', 'As regras da casa', 'Tem dinheiro ou avisos', 'Relatórios, fotos e arquivos', 'O que você já usa hoje'].map((c) => <span key={c}>{c}</span>)}</div>
          </>
        ) : (
          <div className="cel-campo">
            <label htmlFor={id} className="cel-rotulo">O que o Atlas escreveu · pode mexer</label>
            <textarea id={id} autoFocus value={relato} onChange={(e) => setRelato(e.target.value)} />
            <span className="cel-sub">Esqueceu algo? Toque no microfone e continue falando: o Atlas junta ao que já está aqui.</span>
          </div>
        )}
      </div>
      <footer className="cel-rodape" style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <div style={{ flex: 1 }}>{escrevendo && <MicFalar aoFalar={juntar} titulo="Falar mais" sub="Junta ao texto acima" />}</div>
        {relato.trim().length >= 20 && <button type="button" className="cel-botao" style={{ width: 'auto', padding: '0 18px', height: 52, minHeight: 52 }} onClick={onContinuar}>Continuar</button>}
      </footer>
    </main>
  )
}

// ── Luiz (14/12/2026): as perguntas que mudam a construção, uma por tela (as mesmas da tela do computador) ──
function PerguntasCelular({ perguntas, onVoltar, onMandar }: { perguntas: Faltou[]; onVoltar: () => void; onMandar: (linhas: string[]) => Promise<void> }) {
  const total = perguntas.length
  const [i, setI] = useState(-1) // -1 = antes; total = as decisões
  const [resp, setResp] = useState<Resposta[]>(() => perguntas.map(() => ({ decidiu: false, escolhas: [], texto: '' })))
  const [mandando, setMandando] = useState(false)
  const [erro, setErro] = useState('')
  const idTexto = useId()
  const mudar = (k: number, r: Partial<Resposta>) => setResp((a) => a.map((x, j) => (j === k ? { ...x, ...r } : x)))
  const decidirResto = () => { setResp((a) => a.map((x) => (respondida(x) ? x : { ...x, decidiu: true }))); setI(total) }
  const mandar = async () => {
    setMandando(true); setErro('')
    try { await onMandar(perguntas.map((f, k) => linhaDecisao(f, resp[k])).filter(Boolean)) } catch (e) { setErro((e as Error).message || 'Não foi. Tente de novo.'); setMandando(false) }
  }
  if (i < 0) {
    return (
      <main className="cel">
        <Cabecalho rotulo="Projeto · faltou decidir" onVoltar={onVoltar} voltarRotulo="Voltar para Minhas obras" />
        <div className="cel-corpo">
          <span className="cel-rotulo">Falta pouco</span>
          <h1 className="cel-titulo">{total === 1 ? 'Só faltou 1 pergunta.' : `Só faltaram ${total} perguntas.`}</h1>
          <p className="cel-texto">Você contou a ideia. Agora o Atlas pergunta só o que ainda não sabe e que faria a obra sair diferente. Toda pergunta tem uma resposta recomendada.</p>
          <ul className="cel-perg-vem" aria-label="Os assuntos das perguntas">{perguntas.map((f) => <li key={f.pergunta}><span className="cel-bolinha cel-bolinha--lima"><Icone nome="check" /></span><b>{nomeDoAssunto(f)}</b></li>)}</ul>
        </div>
        <footer className="cel-rodape">
          <button type="button" className="cel-botao" onClick={() => setI(0)}>Começar as perguntas</button>
          <button type="button" className="cel-link" onClick={decidirResto}>Pular: o Atlas decide tudo</button>
        </footer>
      </main>
    )
  }
  if (i >= total) {
    return (
      <main className="cel">
        <Cabecalho rotulo="Projeto · suas decisões" onVoltar={() => setI(total - 1)} voltarRotulo="Voltar para a última pergunta" />
        <div className="cel-corpo">
          <span className="cel-rotulo">Suas decisões</span>
          <h1 className="cel-titulo">É assim que vai funcionar.</h1>
          <p className="cel-texto">A equipe de IA não vai perguntar isso de novo, e as telas já nascem desse jeito.</p>
          <ul className="cel-perg-dec" aria-label="Suas decisões">
            {perguntas.map((f, k) => (
              <li key={f.pergunta} aria-label={nomeDoAssunto(f)}>
                {/* Protótipo "decisões mais claras" (Luiz, 16/12/2026): o assunto pequeno, a resposta grande, quem decidiu e "Mudar". */}
                <span className="cel-bolinha cel-bolinha--lima cel-perg-dec__ico" aria-hidden="true"><Icone nome="check" /></span>
                <span className="cel-perg-dec__txt">
                  <span className="cel-rotulo">{nomeDoAssunto(f)}</span>
                  <b>{resp[k].decidiu ? (recomendadaDe(f) || 'O jeito mais simples') : respostaDe(f, resp[k])}</b>
                  <small>{resp[k].decidiu ? 'O Atlas decide' : 'Você decidiu'}</small>
                </span>
                <button type="button" className="cel-link" onClick={() => setI(k)}>Mudar</button>
              </li>
            ))}
          </ul>
          {erro && <p className="cel-erro" role="alert">{erro}</p>}
        </div>
        <footer className="cel-rodape"><button type="button" className="cel-botao" disabled={mandando} onClick={() => void mandar()}>{mandando ? 'Mandando…' : 'Está certo, mandar desenhar'}</button></footer>
      </main>
    )
  }
  const f = perguntas[i]
  const r = resp[i]
  const marcar = (k: number) => mudar(i, { escolhas: f.varias ? (r.escolhas.includes(k) ? r.escolhas.filter((y) => y !== k) : [...r.escolhas, k].sort((a, b) => a - b)) : r.escolhas.includes(k) ? [] : [k] })
  const ultima = i === total - 1
  return (
    <main className="cel">
      <Cabecalho rotulo={`Pergunta ${i + 1} de ${total}`} onVoltar={() => setI(i - 1)} voltarRotulo="Voltar" />
      <div className="cel-corpo">
        <div className="cel-perg-prog"><span aria-hidden="true"><i style={{ width: `${((i + 1) / total) * 100}%` }} /></span><b>{i + 1} DE {total}</b></div>
        <span className="cel-rotulo">{nomeDoAssunto(f)}</span>
        <h1 className="cel-titulo">{f.pergunta}</h1>
        {f.porque && <p className="cel-perg-porque"><b>Por que perguntamos:</b> {f.porque}</p>}
        {r.decidiu ? (
          <div className="cel-cartao">
            <b>O Atlas decide.</b>
            <span className="cel-sub">{recomendadaDe(f) ? `Fica com a recomendada: ${recomendadaDe(f)}. Dá para mudar no protótipo.` : 'Fica com o jeito mais simples. Dá para mudar no protótipo.'}</span>
            <button type="button" className="cel-link" style={{ alignSelf: 'flex-start' }} onClick={() => mudar(i, { decidiu: false })}>Responder eu mesmo</button>
          </div>
        ) : (
          <>
            {f.opcoes?.map((o, k) => (
              <button key={o.titulo} type="button" className="cel-opcao" aria-pressed={r.escolhas.includes(k)} onClick={() => marcar(k)}>
                <span><b>{o.titulo}{k === (f.recomendada ?? 0) && <em className="cel-perg-rec">RECOMENDADO</em>}</b>{o.detalhe && <small>{o.detalhe}</small>}</span>
              </button>
            ))}
            {f.varias && <span className="cel-sub">Pode marcar mais de uma.</span>}
            <div className="cel-campo">
              <label htmlFor={idTexto} className="cel-rotulo">{f.opcoes ? 'Outro jeito? Fale ou escreva' : 'Fale ou escreva a sua resposta'}</label>
              <textarea id={idTexto} value={r.texto} onChange={(e) => mudar(i, { texto: e.target.value })} rows={2} />
              <MicFalar pequeno aoFalar={(t) => mudar(i, { texto: [r.texto, t].filter(Boolean).join(' ') })} />
            </div>
            <p className="cel-sub">Não sabe? <button type="button" className="cel-link" onClick={() => mudar(i, { decidiu: true })}>Deixa o Atlas decidir</button></p>
          </>
        )}
      </div>
      <footer className="cel-rodape">
        <button type="button" className="cel-botao" disabled={!respondida(r)} onClick={() => setI(i + 1)}>{ultima ? 'Ver as minhas decisões' : 'Próxima'}</button>
        {!ultima && <button type="button" className="cel-link" onClick={decidirResto}>O Atlas decide o resto</button>}
      </footer>
    </main>
  )
}

// ── M03 Etapa 2: o visual ──

/** Reduz a foto no próprio celular (até 1600 px, JPEG) antes de mandar: chega rápido e cabe no limite de 2 MB. */
async function reduzirFoto(arquivo: File, esperaMs = 8000): Promise<string> {
  const url = URL.createObjectURL(arquivo)
  try {
    const img = await new Promise<HTMLImageElement | null>((ok) => { const i = new Image(); const t = setTimeout(() => ok(null), esperaMs); i.onload = () => { clearTimeout(t); ok(i) }; i.onerror = () => { clearTimeout(t); ok(null) }; i.src = url })
    // Não deu para abrir a imagem aqui: manda a original, se couber no limite (2 MB).
    if (!img) {
      if (arquivo.size > 2_000_000) throw new Error('Essa foto é grande demais. Tente outra.')
      return await new Promise<string>((ok, erro) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = () => erro(new Error('Essa foto não foi. Tente outra.')); r.readAsDataURL(arquivo) })
    }
    const escala = Math.min(1, 1600 / Math.max(img.width, img.height))
    const c = document.createElement('canvas')
    c.width = Math.round(img.width * escala); c.height = Math.round(img.height * escala)
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
    return c.toDataURL('image/jpeg', 0.82)
  } finally { URL.revokeObjectURL(url) }
}

/** Luiz (18/12/2026 06h16): pelo celular, o visual se escolhe no computador, entre os 10 jeitos, na tela grande. A ideia fica guardada. */
function VisualNoComputador({ relato, ligado, onVoltar, onMandar, enviando, erro }: { relato: string; ligado: boolean; onVoltar: () => void; onMandar: () => void; enviando: boolean; erro: string }) {
  const trecho = relato.trim().length > 140 ? `${relato.trim().slice(0, 139).trimEnd()}…` : relato.trim()
  return (
    <main className="cel">
      <Cabecalho rotulo="Etapa 2 de 3 · O visual" onVoltar={onVoltar} voltarRotulo="Voltar para a ideia" etapa={2} />
      <div className="cel-corpo">
        <h1 className="cel-titulo">Agora, o jeito do seu sistema</h1>
        <p className="cel-texto">O Atlas prepara 10 jeitos bem diferentes, já com as palavras da sua ideia. Você escolhe aqui pelo celular ou no computador.</p>
        <div className={`cel-cartao cel-linha${ligado ? '' : ' cel-cartao--aviso'}`} style={{ flexDirection: 'row', alignItems: 'center' }}>
          <span className={`cel-bolinha${ligado ? '' : ' cel-bolinha--aviso'}`}><Icone nome="computador" /></span>
          <span style={{ display: 'flex', flexDirection: 'column', gap: 3, flex: 1 }}>
            <span className="cel-forte">{ligado ? 'Seu computador está ligado' : 'Seu computador está desligado'}</span>
            <span className="cel-sub">{ligado ? 'É ele que prepara os 10 jeitos. Leva cerca de 1 minuto.' : 'Os 10 jeitos aparecem aqui quando ele ligar e abrir o Atlas.'}</span>
          </span>
        </div>
        <div className="cel-cartao" style={{ gap: 8 }}>
          <span className="cel-selo cel-selo--vez" style={{ alignSelf: 'flex-start' }}>SUA IDEIA ESTÁ GUARDADA</span>
          <span className="cel-texto">{`"${trecho}"`}</span>
          <span className="cel-sub">Mesmo se você fechar o app, nada se perde.</span>
        </div>
        <span className="cel-sub">Depois de escolher, o Atlas desenha as telas e você navega nelas aqui pelo celular.</span>
        {erro && <p className="cel-erro" role="alert">{erro}</p>}
      </div>
      <footer className="cel-rodape">
        <button type="button" className="cel-botao" disabled={enviando} onClick={onMandar}><Icone nome="seta" />{enviando ? 'Mandando…' : 'Ver os 10 jeitos'}</button>
      </footer>
    </main>
  )
}

/** A obra nasceu no celular e espera o visual no computador (no lugar de "o seu notebook está desenhando", que não era verdade). */
function SuaVezNoComputador({ projeto, ligado, onVoltar }: { projeto: Projeto | null; ligado: boolean; onVoltar: () => void }) {
  const passos: Array<[string, string, 'feito' | 'agora' | 'depois']> = [
    ['A ideia', 'guardada', 'feito'], ['O visual', 'os 10 jeitos, aqui ou no computador', 'agora'], ['O nome', 'aqui pelo celular', 'depois'], ['O protótipo', 'você navega aqui pelo celular', 'depois'],
  ]
  return (
    <main className="cel">
      <Cabecalho rotulo={projeto?.nome || 'Obra nova'} onVoltar={onVoltar} voltarRotulo="Voltar para Minhas obras" />
      <div className="cel-corpo">
        <span className="cel-selo cel-selo--vez" style={{ alignSelf: 'flex-start' }}>SUA VEZ · NO COMPUTADOR</span>
        <h1 className="cel-titulo">{ligado ? 'Preparando os 10 jeitos' : 'Ligue o computador para ver os 10 jeitos'}</h1>
        <p className="cel-texto">{ligado ? 'O computador está escrevendo os 10 jeitos com as palavras da sua ideia. Eles aparecem aqui em cerca de 1 minuto.' : 'É ele que prepara os 10 jeitos. Quando ligar e abrir o Atlas, eles aparecem aqui para você escolher.'}</p>
        <ol className="cel-cartao cel-passos-obra" aria-label="Os passos da obra">
          {passos.map(([t, d, f], i) => (
            <li key={t} data-fase={f}><span aria-hidden="true">{f === 'feito' ? <Icone nome="check" tamanho={14} /> : i + 1}</span><span><b>{t}</b><span className="cel-sub">{d}</span></span></li>
          ))}
        </ol>
      </div>
      <footer className="cel-rodape"><button type="button" className="cel-botao cel-botao--sec" onClick={onVoltar}>Ir para Minhas obras</button></footer>
    </main>
  )
}

/** "Nova obra" com uma ideia guardada: continuar ela ou começar outra (Luiz, 18/12/2026). */
function MesmaIdeia({ texto, onMesma, onOutra, onVoltar }: { texto: string; onMesma: () => void; onOutra: () => void; onVoltar: () => void }) {
  return (
    <main className="cel">
      <Cabecalho rotulo="Nova obra" onVoltar={onVoltar} voltarRotulo="Voltar para Minhas obras" />
      <div className="cel-corpo">
        <h1 className="cel-titulo">Você já tem uma ideia esperando o notebook</h1>
        {texto && <div className="cel-cartao"><span className="cel-texto">{texto.length > 200 ? `${texto.slice(0, 199).trimEnd()}…` : texto}</span></div>}
        <p className="cel-sub">Ela vira obra quando o notebook ligar. Se for a mesma ideia, não precisa mandar de novo.</p>
      </div>
      <footer className="cel-rodape">
        <button type="button" className="cel-botao" onClick={onMesma}>É a mesma ideia: ver ela</button>
        <button type="button" className="cel-botao cel-botao--sec" onClick={onOutra}>É outra ideia: começar</button>
      </footer>
    </main>
  )
}

function TemRascunho({ rascunho, onContinuar, onOutra, onVoltar }: { rascunho: Rascunho; onContinuar: () => void; onOutra: () => void; onVoltar: () => void }) {
  return (
    <main className="cel">
      <Cabecalho rotulo="Nova obra" onVoltar={onVoltar} voltarRotulo="Voltar para Minhas obras" />
      <div className="cel-corpo">
        <h1 className="cel-titulo">Você tem uma ideia guardada</h1>
        <div className="cel-cartao"><span className="cel-texto">{rascunho.relato.length > 200 ? `${rascunho.relato.slice(0, 199).trimEnd()}…` : rascunho.relato}</span></div>
      </div>
      <footer className="cel-rodape">
        <button type="button" className="cel-botao" onClick={onContinuar}>Continuar de onde parei</button>
        <button type="button" className="cel-botao cel-botao--sec" onClick={onOutra}>Começar outra</button>
      </footer>
    </main>
  )
}

// ── M04 a M07: o projeto, conforme a fase que o notebook publicou ──
// Luiz, 18/12/2026 19h07: as contas enquanto o notebook desenha, também no celular (a mesma folha "Suas contas" de sempre).
// A ordem é a da trilha das contas no computador: GitHub → Supabase → Vercel.
const ORDEM_CONTAS_DESENHO = [
  { conta: 'github', nome: 'GitHub', papel: 'onde fica o código', depois: '' },
  { conta: 'supabase', nome: 'Supabase', papel: 'onde ficam os dados', depois: 'Depois do GitHub' },
  { conta: 'hosp', nome: 'Vercel', papel: 'onde o sistema fica no ar', depois: 'Depois do Supabase' },
] as const
const CHAVE_CONTAS_DEPOIS = 'atlas.cel.contas.depois'
const contasDepois = (obra: string) => { try { const v = JSON.parse(localStorage.getItem(CHAVE_CONTAS_DEPOIS) || '[]'); return Array.isArray(v) && v.includes(obra) } catch { return false } }
function guardarContasDepois(obra: string) {
  try {
    const v = JSON.parse(localStorage.getItem(CHAVE_CONTAS_DEPOIS) || '[]')
    const l = Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []
    localStorage.setItem(CHAVE_CONTAS_DEPOIS, JSON.stringify([...new Set([...l, obra])].slice(-50)))
  } catch { /* sem armazenamento: só não fica lembrado */ }
}

function ContasNoDesenhoCelular({ obra, notebook, onLigar }: { obra: string; notebook: NotebookCelular | null | undefined; onLigar: () => void }) {
  const [depois, setDepois] = useState(() => contasDepois(obra))
  const c = notebook?.contas
  if (!c || depois) return null
  if (ORDEM_CONTAS_DESENHO.every((x) => c[x.conta].ligado)) return <div className="cel-cartao" role="status"><span className="cel-forte">Contas ligadas.</span><span className="cel-sub">GitHub, Supabase e Vercel prontos.</span></div>
  const vez = ORDEM_CONTAS_DESENHO.find((x) => !c[x.conta].ligado)
  const titulo = 'Vamos ligando as contas enquanto o Atlas constrói as suas telas'
  return (
    <section className="cel-cartao" aria-label={titulo}>
      <span className="cel-rotulo">ENQUANTO O ATLAS DESENHA</span>
      <span className="cel-forte" style={{ fontSize: 18 }}>{titulo}</span>
      <span className="cel-sub">São as contas onde o seu sistema vai morar. Ligando agora, quando você aprovar as telas a construção começa na hora, sem esperar. As telas continuam sendo desenhadas enquanto isso.</span>
      <ul className="cel-mapa" style={{ margin: 0, padding: 0 }}>
        {ORDEM_CONTAS_DESENHO.map((x, i) => {
          const ok = c[x.conta].ligado
          return <li key={x.conta} className={ok ? 'pronta' : x === vez ? 'agora' : ''}><i aria-hidden="true" />{`${i + 1}. ${x.nome} · ${x.papel}`}<small style={{ marginLeft: 'auto' }}>{ok ? 'Ligada' : x === vez ? 'Falta entrar e autorizar' : x.depois}</small></li>
        })}
      </ul>
      <button type="button" className="cel-botao" onClick={onLigar}>Ligar agora</button>
      <span className="cel-sub">Prefere depois? <button type="button" className="cel-link" onClick={() => { guardarContasDepois(obra); setDepois(true) }}>Ligo depois de aprovar as telas</button>, como antes.</span>
    </section>
  )
}

function Desenhando({ projeto, ligado, onVoltar, onVerTelas, obra, notebook, pedir }: { projeto: Projeto | null; ligado: boolean; onVoltar: () => void; onVerTelas: () => void; obra?: string; notebook?: NotebookCelular | null; pedir?: Pedir }) {
  const [contas, setContas] = useState(false)
  const g = projeto?.progresso
  const pct = g && g.total ? Math.round((g.feitas / g.total) * 100) : 0
  const prontas = g?.telas.filter((t) => t.pronta).length ?? 0
  return (
    <main className="cel">
      <Cabecalho rotulo="As telas" onVoltar={onVoltar} voltarRotulo="Voltar para Minhas obras" />
      <div className="cel-corpo">
        <span className="cel-sub"><span className={`cel-ponto ${ligado ? 'cel-ponto--vivo' : 'cel-ponto--off'}`} />{ligado ? (projeto ? 'Notebook do escritório · desenhando agora' : 'Notebook do escritório · pegando o seu pedido') : 'Notebook desligado: o pedido está guardado e começa quando ele ligar'}</span>
        <h1 className="cel-titulo" style={{ fontSize: 26 }}>O seu notebook está desenhando as telas.</h1>
        <div className="cel-cartao" role="status">
          <span style={{ display: 'flex', justifyContent: 'space-between' }}><span className="cel-forte">{g && g.total ? `Tela ${Math.min(g.feitas + 1, g.total)} de ${g.total}${g.atual ? ` · ${g.atual}` : ''}` : 'Lendo a sua ideia e as referências'}</span><span style={{ fontFamily: "'Geist Mono', monospace", color: 'var(--lime)' }}>{pct}%</span></span>
          <span className="cel-barra cel-barra--grossa"><span style={{ width: `${pct}%` }} /></span>
          <span className="cel-sub">Costuma levar uns 12 minutos. Pode fechar o app: as telas ficam aqui quando ficarem prontas.</span>
        </div>
        {g && g.telas.length > 0 && (
          <>
            <span className="cel-rotulo">Mapa de telas</span>
            <ul className="cel-mapa" style={{ margin: 0, padding: 0 }}>
              {g.telas.map((t, i) => <li key={i} className={t.pronta ? 'pronta' : i === prontas ? 'agora' : ''}><i aria-hidden="true" />{t.nome}{t.pronta ? '' : i === prontas ? ' · desenhando' : ''}</li>)}
            </ul>
          </>
        )}
        {obra && pedir && <ContasNoDesenhoCelular obra={obra} notebook={notebook} onLigar={() => setContas(true)} />}
        {contas && pedir && <FolhaContas notebook={notebook} ligado={ligado} pedir={pedir} onFechar={() => setContas(false)} />}
      </div>
      {prontas > 0 && projeto?.telas_token && <footer className="cel-rodape"><button type="button" className="cel-botao cel-botao--sec" onClick={onVerTelas}>Ver as telas prontas</button></footer>}
    </main>
  )
}

/** Luiz (16/12/2026): o protótipo ocupando o telefone inteiro, como se fosse o aplicativo de verdade. Abre a qualquer hora
 *  (obra em construção ou pronta). O documento só vive dentro do quadro com sandbox vazio, igual ao visor das telas. */
function PrototipoCheio({ api, nome, token, doc: pronto, onFechar }: { api: ApiCelular; nome: string; token: string | null; doc?: string | null; onFechar: () => void }) {
  const [doc, setDoc] = useState<string | null>(pronto && protegido(pronto) ? pronto : null)
  const [erro, setErro] = useState(false)
  useEffect(() => {
    let vivo = true
    if (doc || !token) return
    api.telas(token).then((d) => { if (!vivo) return; if (protegido(d)) setDoc(d); else setErro(true) }, () => { if (vivo) setErro(true) })
    return () => { vivo = false }
  }, [api, token, doc])
  return (
    <div className="cel-cheio" role="dialog" aria-modal="true" aria-label={`Protótipo · ${nome}`}>
      {doc ? <iframe className="cel-cheio__quadro" title={`Protótipo · ${nome}`} sandbox="" srcDoc={doc} referrerPolicy="no-referrer" />
        : <div className="cel-carregando" role="status">{erro || !token ? 'Essas telas não abriram agora. Feche e tente de novo em instantes.' : 'Abrindo o protótipo…'}</div>}
      <button type="button" className="cel-cheio__fechar" aria-label="Fechar o protótipo" onClick={onFechar}><Icone nome="x" /><span>Fechar</span></button>
    </div>
  )
}

/** O botão que abre o protótipo da obra em tela cheia (só aparece quando o protótipo já chegou ao celular). */
function CartaoPrototipo({ onAbrir }: { onAbrir: () => void }) {
  return (
    <button type="button" className="cel-cartao cel-vproto" onClick={onAbrir}>
      <span className="cel-vproto__bola"><Icone nome="celular" /></span>
      <span style={{ display: 'flex', flexDirection: 'column', gap: 2, flex: 1, textAlign: 'left' }}><b>Ver o protótipo</b><span className="cel-sub">As telas do seu sistema, em tela cheia, para navegar aqui no celular.</span></span>
      <Icone nome="seta" />
    </button>
  )
}

/** Grupo D2 (Luiz, 17/12/2026): o protótipo ocupa o telefone inteiro, sem borda nem moldura, como o aplicativo de verdade.
 *  Só as telas de celular vêm para cá (o notebook separa). "Pedir mudança" flutua embaixo e abre a gaveta com o campo,
 *  o microfone e a lista "Seus pedidos" (ENVIADO, FAZENDO e PRONTO, pelo que o notebook conta da obra). */
interface PedidoCel { id: number; texto: string; estado: 'enviado' | 'pronto' }
function PrototipoTela({ api, projeto, onVoltar, onAjuste, onAprovar }: { api: ApiCelular; projeto: Projeto; onVoltar: () => void; onAjuste: (t: string) => Promise<void>; onAprovar: () => void }) {
  const [doc, setDoc] = useState<string | null>(null)
  const [erro, setErro] = useState('')
  const [texto, setTexto] = useState('')
  const [gaveta, setGaveta] = useState(false)
  const [pedidos, setPedidos] = useState<PedidoCel[]>([])
  const [enviando, setEnviando] = useState(false)
  const seq = useRef(0)
  const id = useId()
  useEffect(() => {
    let vivo = true
    if (!projeto.telas_token) return
    api.telas(projeto.telas_token).then((d) => { if (vivo) { if (protegido(d)) { setDoc(d); setErro('') } else setErro('Essas telas não abriram.') } }, (e) => { if (vivo) setErro((e as Error).message) })
    return () => { vivo = false }
  }, [api, projeto.telas_token])
  const ajustando = projeto.fase === 'ajustando'
  // O notebook terminou de ajustar (saiu de "ajustando"): o que foi enviado até ali ficou pronto.
  const [faseVista, setFaseVista] = useState(projeto.fase)
  if (faseVista !== projeto.fase) {
    if (faseVista === 'ajustando') setPedidos((ps) => ps.map((p) => ({ ...p, estado: 'pronto' })))
    setFaseVista(projeto.fase)
  }
  const mandar = async (t: string) => {
    const txt = t.trim()
    if (!txt || enviando) return
    setEnviando(true)
    try {
      await onAjuste(txt)
      setPedidos((ps) => [...ps, { id: ++seq.current, texto: txt, estado: 'enviado' as const }].slice(-12))
      setTexto('')
      setGaveta(false)
    } finally { setEnviando(false) }
  }
  const estadoDe = (p: PedidoCel) => (p.estado === 'pronto' ? 'PRONTO' : ajustando ? 'FAZENDO' : 'ENVIADO')
  return (
    <main className="cel-protocheio">
      {doc ? <iframe className="cel-protocheio__quadro" title={`Protótipo · ${projeto.nome}`} sandbox="" srcDoc={doc} referrerPolicy="no-referrer" />
        : <div className="cel-carregando" role="status">{erro || 'Abrindo as telas…'}</div>}
      <div className="cel-protocheio__topo">
        <button type="button" className="cel-protocheio__redondo" aria-label="Voltar para Minhas obras" onClick={onVoltar}><Icone nome="x" /></button>
        <button type="button" className="cel-protocheio__aprovar" disabled={ajustando} onClick={onAprovar}>Aprovar</button>
      </div>
      {ajustando && !gaveta && <span className="cel-protocheio__aviso" role="status"><span className="cel-ponto cel-ponto--vivo" />O notebook está ajustando as telas…</span>}
      {!gaveta && <button type="button" className="cel-protocheio__pedir" aria-label="Pedir mudança" onClick={() => setGaveta(true)}><Icone nome="lapis" />Pedir mudança{pedidos.length ? ` · ${pedidos.length}` : ''}</button>}
      {gaveta && (
        <>
          <div className="cel-protocheio__veu" onClick={() => setGaveta(false)} aria-hidden="true" />
          <section className="cel-gaveta" role="dialog" aria-modal="true" aria-label="Pedir mudança">
            <i className="cel-gaveta__alca" aria-hidden="true" />
            <div className="cel-gaveta__cab">
              <label htmlFor={id} className="cel-gaveta__tit">O que você quer mudar?</label>
              <button type="button" className="cel-protocheio__redondo cel-protocheio__redondo--p" aria-label="Fechar o pedido" onClick={() => setGaveta(false)}><Icone nome="x" /></button>
            </div>
            <textarea id={id} className="cel-gaveta__campo" rows={3} maxLength={1000} value={texto} onChange={(e) => setTexto(e.target.value)} />
            <div className="cel-gaveta__acoes">
              <MicFalar pequeno aoFalar={(t) => setTexto((x) => [x.trim(), t].filter(Boolean).join(' '))} />
              <button type="button" className="cel-botao" disabled={!texto.trim() || enviando} onClick={() => void mandar(texto)}><Icone nome="enviar" />Enviar pedido</button>
            </div>
            {pedidos.length > 0 && (
              <section className="cel-gaveta__lista" aria-label="Seus pedidos">
                <span className="cel-rotulo">SEUS PEDIDOS · {pedidos.length}</span>
                {[...pedidos].reverse().map((p) => (
                  <div key={p.id} className="cel-gaveta__pedido"><span>{p.texto}</span><b className={`cel-gaveta__estado cel-gaveta__estado--${estadoDe(p).toLowerCase()}`}>{estadoDe(p)}</b></div>
                ))}
              </section>
            )}
          </section>
        </>
      )}
    </main>
  )
}

function NomeTela({ projeto, onVoltar, onUsar }: { projeto: Projeto; onVoltar: () => void; onUsar: (nome: string) => Promise<void> }) {
  const [sel, setSel] = useState(0)
  const [outro, setOutro] = useState('')
  const [indo, setIndo] = useState(false)
  const id = useId()
  const pronto = projeto.fase === 'nomes_prontos'
  const escolhido = outro.trim() || projeto.nomes[sel]?.nome || ''
  const sigla = (n: string) => n.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]).join('').toUpperCase()
  return (
    <main className="cel">
      <Cabecalho rotulo="Etapa 3 de 3 · O nome" onVoltar={onVoltar} voltarRotulo="Voltar para Minhas obras" etapa={3} />
      <div className="cel-corpo">
        <h1 className="cel-titulo">Como vai se chamar o seu sistema?</h1>
        {!pronto ? <div className="cel-cartao" role="status"><span className="cel-sub"><span className="cel-ponto cel-ponto--vivo" />O notebook está pensando em 3 nomes a partir da sua ideia…</span></div> : (
          <>
            <p className="cel-texto">O notebook pensou em 3 nomes a partir da sua ideia. Escolha um ou diga o seu.</p>
            {projeto.nomes.map((n, i) => (
              <button key={n.nome} type="button" className="cel-opcao" aria-pressed={!outro && sel === i} onClick={() => { setSel(i); setOutro('') }}>
                <span className="cel-sigla" aria-hidden="true">{sigla(n.nome)}</span><span><b style={{ fontSize: 18 }}>{n.nome}</b><small>{n.porque}</small></span>
              </button>
            ))}
          </>
        )}
        <div className="cel-campo">
          <label htmlFor={id} className="cel-rotulo">Ou diga o seu</label>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <input id={id} placeholder="Ex.: Agenda do Zé" value={outro} maxLength={60} onChange={(e) => setOutro(e.target.value)} style={{ height: 50 }} />
            <MicFalar pequeno aoFalar={(t) => setOutro(t.slice(0, 60))} />
          </div>
        </div>
      </div>
      <footer className="cel-rodape">
        <button type="button" className="cel-botao" disabled={!escolhido || indo || (!pronto && !outro.trim())} onClick={async () => { setIndo(true); try { await onUsar(escolhido) } finally { setIndo(false) } }}>{escolhido ? `Usar “${escolhido}”` : 'Escolha um nome'}</button>
      </footer>
    </main>
  )
}

function AprovarTela({ projeto, ligado, onVoltar, onConstruir, teste, onTestar, notebook, pedir, onVerPrototipo }: { onVerPrototipo?: () => void; projeto: Projeto; ligado: boolean; onVoltar: () => void; onConstruir: (modo: 'auto' | 'passo', tampa: boolean) => Promise<void>; teste?: ResumoTesteCelular | null; onTestar?: () => void; notebook?: NotebookCelular | null; pedir?: (tipo: TipoPedido, dados?: Record<string, unknown>) => Promise<void> }) {
  const [modo, setModo] = useState<'auto' | 'passo'>('auto')
  const [indo, setIndo] = useState(false)
  // As contas antes de construir (como no computador): sem elas a obra para no primeiro passo.
  const faltam = contasFaltando(notebook)
  const [contas, setContas] = useState(false)
  // A tampa (TP1Tampa): o notebook trabalha com a tampa fechada, na tomada. null = não é Windows.
  const [tampa, setTampa] = useState(true)
  return (
    <main className="cel">
      <Cabecalho rotulo="Projeto pronto" onVoltar={onVoltar} voltarRotulo="Voltar para Minhas obras" />
      <div className="cel-corpo">
        <h1 className="cel-titulo">Tudo certo para a obra começar.</h1>
        <div className="cel-cartao cel-linha" style={{ flexDirection: 'row' }}>
          <span className="cel-sigla">{projeto.nome.slice(0, 2).toUpperCase()}</span>
          <span style={{ display: 'flex', flexDirection: 'column', gap: 4 }}><span className="cel-forte" style={{ fontSize: 19 }}>{projeto.nome}</span><span className="cel-sub">{projeto.progresso.telas.length || 'As'} telas aprovadas</span></span>
        </div>
        <div className="cel-dupla">
          <div className="cel-cartao"><span className="cel-rotulo">Quem constrói</span><span className="cel-forte">O seu notebook</span><span className="cel-sub"><span className={`cel-ponto ${ligado ? '' : 'cel-ponto--off'}`} />{ligado ? 'ligado agora' : 'desligado agora'}</span></div>
          <div className="cel-cartao"><span className="cel-rotulo">Prazo</span><span className="cel-forte">O notebook calcula</span><span className="cel-sub">no seu plano do Claude</span></div>
        </div>
        <span className="cel-rotulo">Como você quer acompanhar</span>
        <div className="cel-dupla">
          {([['auto', 'Automático', 'O Atlas segue sozinho e te avisa de cada etapa.'], ['passo', 'Etapa por etapa', 'Para no fim de cada etapa para você ver.']] as const).map(([m, t, s]) => (
            <button key={m} type="button" className="cel-opcao" style={{ flexDirection: 'column', alignItems: 'flex-start', gap: 4 }} aria-pressed={modo === m} onClick={() => setModo(m)}><b>{t}</b><small>{s}</small></button>
          ))}
        </div>
        {faltam.length > 0 && (
          <div className="cel-cartao cel-cartao--aviso">
            <span className="cel-forte cel-momento__selo"><Icone nome="alerta" />Falta ligar {faltam.length === 1 ? 'uma conta' : `${faltam.length} contas`}</span>
            <span className="cel-momento__txt">A obra guarda o código no GitHub, publica na Vercel e guarda os dados no Supabase, tudo nas suas contas. Dá para ligar daqui.</span>
            {pedir && <button type="button" className="cel-botao" onClick={() => setContas(true)}>Ligar as contas pelo celular</button>}
          </div>
        )}
        {notebook?.tampa === false && (
          <label className="cel-cartao cel-linha" style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <input type="checkbox" checked={tampa} onChange={(e) => setTampa(e.target.checked)} style={{ width: 22, height: 22, accentColor: '#C6F135' }} />
            <span style={{ display: 'flex', flexDirection: 'column', gap: 2 }}><b className="cel-forte">Trabalhar com a tampa fechada</b><span className="cel-sub">Na tomada, o notebook continua a obra mesmo fechado. Volta ao normal quando a obra acabar.</span></span>
          </label>
        )}
        {onVerPrototipo && <CartaoPrototipo onAbrir={onVerPrototipo} />}
        {onTestar && <CartaoTestar resumo={teste ?? null} nome={projeto.nome} convite onAbrir={onTestar} />}
        {contas && pedir && <FolhaContas notebook={notebook} ligado={ligado} pedir={pedir} onFechar={() => setContas(false)} />}
      </div>
      <footer className="cel-rodape">
        <button type="button" className="cel-botao" disabled={indo} onClick={async () => { setIndo(true); try { await onConstruir(modo, notebook?.tampa === false && tampa) } finally { setIndo(false) } }}><Icone nome="play" />Deixar o Atlas construir</button>
        {faltam.length > 0 && <span className="cel-sub" style={{ justifyContent: 'center' }}>Sem as contas, a obra começa e para pedindo para ligar.</span>}
        <span className="cel-sub" style={{ justifyContent: 'center' }}>Você pode pausar a qualquer hora, daqui ou do notebook.</span>
      </footer>
    </main>
  )
}

// ── M08 Acompanhar a obra ──
/** O que o celular diz do último "Pausar"/"Continuar" desta obra (achado em 26/11/2026: a pausa não chegava e ninguém sabia). */
function avisoDoPedido(p: PedidoResumo | null, obra: ObraStatus | null): { texto: string; erro: boolean } | null {
  if (!p) return null
  const pausa = p.tipo === 'pausar'
  if (p.estado === 'erro') return { texto: `O notebook não conseguiu ${pausa ? 'pausar' : 'continuar'}: ${p.mensagem || 'ele não disse o motivo.'}`, erro: true }
  if (p.estado === 'feito') return (pausa ? obra?.estado === 'pausada' : obra?.estado !== 'pausada') ? null : { texto: `O notebook ${pausa ? 'pausou' : 'continuou'} a obra. Atualizando…`, erro: false }
  return { texto: pausa ? 'Pedido de pausa enviado. O notebook para em até 1 minuto (ele precisa estar ligado e com o Atlas aberto).' : 'Pedido enviado. O notebook continua a obra em até 1 minuto (ele precisa estar ligado e com o Atlas aberto).', erro: false }
}

/** Luiz, 11/12/2026: o topo da obra não diz "Construindo agora" com o notebook desligado; diz desde quando.
 *  Luiz, 29/12/2026: "Sem sinal", e não "desligado": o celular só sabe que o notebook parou de responder (pode ser a internet dele). */
function notebookDesligado(vistoEm: string | null) {
  const d = vistoEm ? new Date(vistoEm) : null
  if (!d || Number.isNaN(d.getTime())) return 'Sem sinal do notebook'
  const hoje = new Date().toDateString() === d.toDateString()
  const h = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' }).replace(':', 'h')
  return hoje ? `Sem sinal do notebook desde ${h}` : `Sem sinal do notebook desde ${d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', timeZone: 'America/Sao_Paulo' })}`
}

function ObraTela({ atualizando = false, abasLembradas, atividade = null, vistoEm = null, falhaPublicar = '', esperando = [], obra, projeto, pedido, onVoltar, onPausar, onContinuar, teste, onTestar, momento, ligado = true, pedir, notebook, abrirDesenho, mandarFoto, subirArquivo, nuvem, acaoNuvem, onVerPrototipo }: { /** O Atlas do notebook está se atualizando agora. */ atualizando?: boolean; /** A aba de cada obra, lembrada enquanto o app está aberto. */ abasLembradas?: Map<string, AbaObra>; onVerPrototipo?: () => void; atividade?: AtividadeObra | null; vistoEm?: string | null; falhaPublicar?: string; esperando?: PedidoResumo[]; nuvem?: LugarDaObra | null; acaoNuvem?: AcaoNuvem; abrirDesenho?: () => Promise<string>; mandarFoto?: (f: File) => Promise<string>; subirArquivo?: (c: { k: string; iv: string; c: string }) => Promise<string>; obra: ObraStatus | null; projeto: Projeto | null; pedido: PedidoResumo | null; onVoltar: () => void; onPausar: () => Promise<void>; onContinuar: () => Promise<void>; teste?: ResumoTesteCelular | null; onTestar?: () => void; momento?: MomentoCelular | null; ligado?: boolean; pedir?: (tipo: TipoPedido, dados?: Record<string, unknown>) => Promise<void>; notebook?: NotebookCelular | null }) {
  const aviso = avisoDoPedido(pedido, obra)
  const [contas, setContas] = useState(false)
  const [indo, setIndo] = useState(false)
  const [folha, setFolha] = useState<'falar' | null>(null)
  const [recadoMudanca, setRecadoMudanca] = useState('')
  const pausada = obra?.estado === 'pausada'
  const pronta = obra?.estado === 'pronta'
  const faseNoAr = momento?.noar?.fase
  const usarSimples = !!obra && (faseNoAr === 'noar' || (pronta && (!faseNoAr || (faseNoAr === 'parado' && !momento?.noar?.aviso))))
  const nome = obra?.nome ?? projeto?.nome ?? 'Obra'
  const pct = obra?.percentual ?? 0
  const agir = async (f: () => Promise<void>) => { setIndo(true); try { await f() } finally { setIndo(false) } }
  const total = obra?.total_etapas ?? 0
  const prontos = !obra ? 0 : obra.estado === 'pronta' ? total : Math.max(0, Math.min(total, obra.etapa_atual.numero - 1))
  const avisosDaObra = pedir ? [
    momento?.ocorrencia ? <Fragment key="oc"><CartaoOcorrencia oc={momento.ocorrencia} notebook={notebook} ligado={ligado} pedir={pedir} subirArquivo={subirArquivo} />{precisaAgir(momento) && <CartaoMomento m={momento} ligado={ligado} pedir={pedir} onContas={() => setContas(true)} soBotoes />}</Fragment>
      : precisaAgir(momento) ? <CartaoMomento key="momento" m={momento} ligado={ligado} pedir={pedir} onContas={() => setContas(true)} /> : null,
    momento?.trava ? <CartaoTrava key="trava" trava={momento.trava} ligado={ligado} pedir={pedir} onContas={() => setContas(true)} /> : null,
  ] : []
  const comAviso = temAvisos(avisosDaObra)
  // Luiz (25/12/2026 14h52, protótipo "Obra no celular", opção A): 4 abas embaixo e o Pedir mudança redondo no meio.
  // A aba fica lembrada por obra: voltar do teste da ideia ou do protótipo cai onde a pessoa estava.
  const chaveAba = obra?.id ?? projeto?.obra_id ?? ''
  const [aba, setAbaEstado] = useState<AbaObra>(() => abasLembradas?.get(chaveAba) ?? 'obra')
  const setAba = (a: AbaObra) => { abasLembradas?.set(chaveAba, a); setAbaEstado(a) }
  const mud = momento?.mudanca ?? null
  const temMudancas = !!momento?.noar && !!mud
  const pendMudanca = temMudancas && (!!mud?.plano || (mud?.pedidos ?? []).some((q) => q.status === 'para-conferir') || (mud?.lista ?? []).some((x) => x.estado === 'pronto'))
  const pendUsar = !!momento?.noar && (momento.noar.fase === 'erro' || !!momento.noar.aviso)
  const pend: Record<AbaObra, boolean> = { obra: comAviso || (!precisaAgir(momento) && !!obra && (obra.estado === 'aguardando_aprovacao' || /Precisa de você/.test(obra.ultima_noticia))) || !!momento?.melhoriaLogin || !!momento?.revisao, mudancas: pendMudanca, usar: pendUsar, ajustes: false }
  const painel = (id: AbaObra, conteudo: ReactNode) => aba === id ? <div role="tabpanel" id={`obra-aba-${id}`} aria-label={ROTULO_ABA[id]} className="cel-corpo cel-obra">{conteudo}</div> : null
  const nadaAqui = (t: string) => <p className="cel-vazio">{t}</p>
  const usarConteudo = <>
    {usarSimples && pedir && <CartaoUsar nome={nome} noar={momento?.noar} ligado={ligado} naNuvem={!!nuvem && !nuvem.pausada} pedir={pedir} />}
    {momento?.noar && pedir && !usarSimples && <CartaoNoAr noar={momento.noar} ligado={ligado || (!!nuvem && !nuvem.pausada)} pedir={pedir} onContas={() => setContas(true)} />}
    {onVerPrototipo && <CartaoPrototipo onAbrir={onVerPrototipo} />}
    {onTestar && <CartaoTestar resumo={teste ?? null} nome={nome} onAbrir={onTestar} />}
  </>
  return (
    <main className="cel cel--obra-abas">
      <header className="cel-topo">
        <Voltar onClick={onVoltar} rotulo="Voltar para Minhas obras" />
        <span style={{ flex: 1, display: 'flex', flexDirection: 'column' }}><span className="cel-forte" style={{ fontSize: 17 }}>{nome}</span>
          <span className="cel-sub"><span className={`cel-ponto ${pausada ? 'cel-ponto--off' : 'cel-ponto--vivo'}`} />{!obra ? 'Começando a obra no notebook' : pausada ? 'Parada' : obra.estado === 'pronta' ? 'Pronta' : rotuloDoLugar(nuvem, !ligado ? notebookDesligado(vistoEm) : obra.ativa_agora ? 'Construindo agora no notebook' : 'Em andamento no notebook')}</span></span>
        <RaioForca />
      </header>
      {painel('obra', <>
        {/* Luiz, 11/12/2026 09h26 (protótipo "B com C"): anel de avanço, equipe trabalhando agora e a linha do tempo dos andares. */}
        <ObraViva nome={nome} pct={pct} total={total} prontos={prontos} pronta={obra?.estado === 'pronta'} etapaAtual={obra?.etapa_atual ?? { numero: 1, rotulo: 'Preparando o canteiro' }}
          atividade={ligado && !pausada ? atividade : null}
          noticia={obra ? obra.ultima_noticia.replace(/\s*Abra o Atlas no\s+notebook[^.]*\./g, '').trim() : 'As notícias da obra aparecem aqui assim que o notebook começar.'} quando={obra?.quando ?? ''} viva={pausada ? null : momento?.viva ?? null} />
        {pausada && <button type="button" className="cel-botao" disabled={indo || !obra} onClick={() => agir(onContinuar)}>Continuar a obra</button>}
        {/* Luiz (22/12/2026, "um problema, um botão"): um aviso por vez, o mais urgente primeiro. */}
        <FilaAvisos avisos={avisosDaObra} />
        {/* Agente de sucesso (27/12/2026): com um aviso urgente aberto, ele espera; nunca dois destaques. */}
        {momento?.sucesso && pedir && !comAviso && !pausada && <SucessoCelular s={momento.sucesso} ligado={ligado} pedir={pedir} onIr={setAba} onAjuda={() => setFolha('falar')} abrirSistema={momento.noar?.endereco ?? null} />}
        {!precisaAgir(momento) && obra && (obra.estado === 'aguardando_aprovacao' || /Precisa de você/.test(obra.ultima_noticia)) && (
          <AvisoNotebookAntigo obra={obra} ligado={ligado} pedir={pedir} />
        )}
        {/* Revisão geral (07/12/2026): os especialistas conferem o sistema inteiro; o dono decide o conserto. */}
        {momento?.melhoriaLogin && pedir && <CartaoMelhoriaLogin texto={momento.melhoriaLogin.texto} ligado={ligado} pedir={pedir} />}
        {momento?.revisao && pedir && <CartaoRevisao revisao={momento.revisao} ligado={ligado} pedir={pedir} />}
        {pronta && usarSimples && <button type="button" className="cel-cartao cel-item" onClick={() => setAba('usar')}><span className="cel-bolinha"><Icone nome="celular" /></span><span className="cel-item__txt"><span className="cel-forte">{`Usar o ${nome}`}</span><span className="cel-sub">Abrir, instalar no celular e mandar o link</span></span><Icone nome="seta" /></button>}
      </>)}
      {painel('mudancas', temMudancas && pedir
        ? <CartaoMudanca atualizando={atualizando} noar={momento?.noar ?? null} falhaPublicar={falhaPublicar} esperando={esperando} mudanca={mud} ligado={ligado} pedir={pedir} abrirDesenho={abrirDesenho} mandarFoto={mandarFoto} paradaPorVoce={!!momento?.ocorrencia || precisaAgir(momento)} notebook={notebook} subirArquivo={subirArquivo} />
        : nadaAqui('As mudanças aparecem aqui depois que o sistema estiver no ar. Para pedir uma, toque no microfone aqui embaixo.'))}
      {painel('usar', (usarSimples && pedir) || (momento?.noar && pedir) || onVerPrototipo || onTestar ? usarConteudo : nadaAqui('Quando a obra terminar, é aqui que você abre e usa o sistema.'))}
      {painel('ajustes', <>
        <CartaoNuvem nuvem={nuvem} ligado={ligado} acao={acaoNuvem} pronta={pronta} obraParada={pausada} onContinuar={onContinuar ? () => { void onContinuar() } : undefined} />
        {momento?.modo && pedir && obra && obra.estado !== 'pronta' && <ModoDaObra modo={momento.modo} pedir={pedir} />}
        {obra && !pausada && obra.estado !== 'pronta' && (
          <button type="button" className="cel-cartao cel-menu__item" disabled={indo} onClick={() => void agir(onPausar)}>
            <span className="cel-bolinha"><Icone nome="pausa" /></span>
            <span className="cel-menu__txt"><span className="cel-forte">Pausar a obra</span>
              <span className="cel-sub">Só se precisar: para guardar a cota do Claude ou os minutos do GitHub, ou liberar o notebook. A obra termina o passo e para. Volta quando você tocar em Continuar.</span></span>
          </button>
        )}
      </>)}
      {contas && pedir && <FolhaContas notebook={notebook} ligado={ligado} pedir={pedir} onFechar={() => setContas(false)} />}
      {(aviso || recadoMudanca) && <div className="cel-obra__recados">
        {aviso && <p role={aviso.erro ? 'alert' : 'status'} className={`cel-sub${aviso.erro ? ' cel-erro' : ''}`}>{aviso.texto}</p>}
        {recadoMudanca && <p role="status" className="cel-sub">{recadoMudanca}</p>}
      </div>}
      <nav className="cel-menu cel-obra__abas" role="tablist" aria-label="Partes da obra">
        {(['obra', 'mudancas'] as const).map((id) => <BotaoAba key={id} id={id} atual={aba} pend={pend[id]} onClick={() => setAba(id)} />)}
        {/* Luiz (25/12/2026 16h39, protótipo aprovado): "Falar com o Atlas", uma porta só para pergunta e mudança. */}
        <button type="button" className="cel-obra__pedir" aria-label="Falar com o Atlas" disabled={!obra || !pedir} onClick={() => { setRecadoMudanca(''); setFolha('falar') }}><span className="cel-obra__pedir-bola" aria-hidden="true"><Icone nome="microfone" /></span><span className="cel-obra__pedir-rot" aria-hidden="true">Falar com o Atlas</span></button>
        {(['usar', 'ajustes'] as const).map((id) => <BotaoAba key={id} id={id} atual={aba} pend={pend[id]} onClick={() => setAba(id)} />)}
      </nav>
      {folha === 'falar' && pedir && <FolhaAjuda falar ligado={ligado} pedir={pedir} onFechar={() => setFolha(null)}
        m={momento ?? { nivel: 'esperando', selo: '', rotulo: '', titulo: nome, texto: '', acoes: [], ajuda: [] }}
        extra={<FalarExtra momento={momento} ligado={ligado} pedir={pedir} />} />}
    </main>
  )
}

type AbaObra = 'obra' | 'mudancas' | 'usar' | 'ajustes'

/** "Falar com o Atlas" (Luiz, 25/12/2026 16h39): embaixo da conversa, a mudança entendida com "Pode fazer" e "Não era isso"; sem
 *  mudança, depois de uma resposta, o atalho "Na verdade quero mudar o sistema" (o Atlas pode ter tomado a mudança por pergunta). */
function FalarExtra({ momento, ligado, pedir }: { momento?: MomentoCelular | null; ligado: boolean; pedir: (tipo: TipoPedido, dados?: Record<string, unknown>) => Promise<void> }) {
  const [indo, setIndo] = useState(false)
  const [recado, setRecado] = useState<{ texto: string; erro: boolean } | null>(null)
  const pl = momento?.mudanca?.plano ?? null
  const conversa = momento?.ajuda ?? []
  const ultimaDoCliente = [...conversa].reverse().find((t) => t.de === 'cliente')?.texto ?? ''
  const respondeu = conversa.length > 0 && conversa[conversa.length - 1].de === 'atlas'
  const fazer = async (dados: Record<string, unknown>, ok: string) => {
    setIndo(true); setRecado(null)
    try { await pedir('mudanca', dados); setRecado({ texto: `${ok} ${ligado ? 'O notebook recebe em até 20 segundos.' : 'O notebook recebe assim que ligar.'}`, erro: false }) }
    catch (e) { setRecado({ texto: e instanceof Error ? e.message : 'Não deu para mandar agora.', erro: true }) } finally { setIndo(false) }
  }
  const nota = recado && <p role={recado.erro ? 'alert' : 'status'} className={`cel-sub${recado.erro ? ' cel-erro' : ''}`}>{recado.texto}</p>
  if (pl) return (
    <div className="cel-cartao cel-falar__plano" role="group" aria-label="Mudança no sistema">
      <span className="cel-falar__selo">Mudança no sistema</span>
      <b>O Atlas entendeu assim:</b>
      <span className="cel-sub">{pl.entendi}</span>
      {pl.passos.length > 0 && <ol className="cel-ocorrencia__passos">{pl.passos.map((x) => <li key={x}>{x}</li>)}</ol>}
      {pl.bloqueado ? <p className="cel-sub cel-erro" role="alert">{pl.bloqueado}</p> : <span className="cel-sub">Leva uns {pl.minutos || 30} minutos. O sistema no ar só muda quando você publicar.</span>}
      {!pl.bloqueado && <button type="button" className="cel-botao" disabled={indo} onClick={() => void fazer({ etapa: 'fazer' }, 'Combinado: o Atlas começa a mudança.')}>Pode fazer</button>}
      <button type="button" className="cel-botao cel-botao--sec" disabled={indo} onClick={() => void fazer({ etapa: 'descartar_guardado' }, 'Combinado: nada muda. Conte de novo do seu jeito.')}>Não era isso</button>
      {nota}
    </div>
  )
  if (respondeu && ultimaDoCliente) return (
    <div className="cel-falar__virar">
      <button type="button" className="cel-link" disabled={indo} onClick={() => void fazer({ etapa: 'entender', texto: ultimaDoCliente }, 'Combinado: virou um pedido de mudança. Acompanhe na aba Pedidos.')}>Na verdade quero mudar o sistema</button>
      {nota}
    </div>
  )
  return nota || null
}
const ROTULO_ABA: Record<AbaObra, string> = { obra: 'Obra', mudancas: 'Pedidos', usar: 'Usar', ajustes: 'Ajustes' }
const ICONE_ABA: Record<AbaObra, 'obra' | 'lista' | 'celular' | 'ajustes'> = { obra: 'obra', mudancas: 'lista', usar: 'celular', ajustes: 'ajustes' }
function BotaoAba({ id, atual, pend, onClick }: { id: AbaObra; atual: AbaObra; pend: boolean; onClick: () => void }) {
  return (
    <button type="button" role="tab" aria-selected={atual === id} aria-controls={`obra-aba-${id}`} aria-label={pend ? `${ROTULO_ABA[id]} · precisa de você` : ROTULO_ABA[id]} aria-current={atual === id ? 'page' : undefined} onClick={onClick}>
      <span className="cel-obra__aba-ic"><Icone nome={ICONE_ABA[id]} />{pend && <i className="cel-obra__ponto" aria-hidden="true" />}</span>{ROTULO_ABA[id]}
    </button>
  )
}

/** Notebook com um Atlas antigo (não manda o motivo nem os botões): o que dá para fazer daqui (Luiz, 28/11/2026, vídeo das 11h37). */
function AvisoNotebookAntigo({ obra, ligado, pedir }: { obra: ObraStatus; ligado: boolean; pedir?: (tipo: TipoPedido, dados?: Record<string, unknown>) => Promise<void> }) {
  const [enviado, setEnviado] = useState<string | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const noticia = obra.ultima_noticia.replace(/\s*Abra o Atlas no\s+notebook[^.]*\./g, '').trim()
  return (
    <section className="cel-cartao cel-cartao--aviso cel-momento" aria-label="O que a obra precisa">
      <span className="cel-forte cel-momento__selo"><Icone nome="alerta" />Precisa de você</span>
      {noticia && <b className="cel-momento__tit">{noticia}</b>}
      <span className="cel-momento__txt">Os detalhes desta parada ainda não chegaram do notebook. Toque em “Tentar de novo”: o notebook manda o motivo e as opções para cá em alguns segundos.</span>
      {pedir && <button type="button" className="cel-botao" onClick={() => { setErro(null); void pedir('continuar').then(() => setEnviado(ligado ? 'Pedido enviado: o notebook tenta de novo em até 20 segundos.' : 'O notebook está desligado: ele tenta de novo assim que ligar.'), (e) => setErro(e instanceof Error ? e.message : 'Não deu para mandar agora.')) }}>Tentar de novo</button>}
      {enviado && <p role="status" className="cel-sub cel-momento__nota">{enviado}</p>}
      {erro && <p role="alert" className="cel-sub cel-erro cel-momento__nota">{erro}</p>}
    </section>
  )
}

/** Automático ou etapa por etapa, no meio da obra (o mesmo do painel do computador). */
function ModoDaObra({ modo, pedir }: { modo: 'auto' | 'passo'; pedir: (tipo: TipoPedido, dados?: Record<string, unknown>) => Promise<void> }) {
  const [pedido, setPedido] = useState<'auto' | 'passo' | null>(null)
  const atual = pedido ?? modo
  return (
    <div className="cel-cartao" role="group" aria-label="Como acompanhar a obra">
      <span className="cel-rotulo">Como acompanhar</span>
      <div className="cel-dupla">
        {([['auto', 'Automático', 'Segue sozinho e avisa.'], ['passo', 'Etapa por etapa', 'Para no fim de cada etapa.']] as const).map(([m, t, s]) => (
          <button key={m} type="button" className="cel-opcao" style={{ flexDirection: 'column', alignItems: 'flex-start', gap: 4 }} aria-pressed={atual === m} onClick={() => { if (m === atual) return; setPedido(m); void pedir('modo', { modo: m }).catch(() => setPedido(null)) }}><b>{t}</b><small>{s}</small></button>
        ))}
      </div>
    </div>
  )
}

/** Versão nova do Atlas já baixada no notebook: atualizar daqui, sem tocar no notebook. */
function AtualizarNotebook({ versao, pedir }: { versao: string; pedir: (tipo: TipoPedido, dados?: Record<string, unknown>) => Promise<void> }) {
  const [enviado, setEnviado] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  return (
    <section className="cel-cartao cel-momento" aria-label="Versão nova do Atlas">
      <span className="cel-forte cel-momento__selo"><Icone nome="alerta" />Versão nova do Atlas no notebook</span>
      <span className="cel-momento__txt">A versão {versao} já chegou no notebook. Atualizar fecha o Atlas por uns 2 minutos; as obras continuam sozinhas quando ele voltar.</span>
      {enviado ? <p role="status" className="cel-sub cel-momento__nota">Pedido enviado. O notebook atualiza em até 20 segundos.</p>
        : <button type="button" className="cel-botao" onClick={() => { setErro(null); void pedir('atualizar').then(() => setEnviado(true), (e) => setErro(e instanceof Error ? e.message : 'Não deu para mandar agora.')) }}>Atualizar agora</button>}
      {erro && <p role="alert" className="cel-sub cel-erro cel-momento__nota">{erro}</p>}
    </section>
  )
}

// ── M09 Notebook desligado ──
function Desligado({ visto, onVoltar }: { visto: string | null; onVoltar: () => void }) {
  return (
    <main className="cel">
      <Cabecalho rotulo="O seu canteiro" onVoltar={onVoltar} voltarRotulo="Voltar para Minhas obras" />
      <div className="cel-corpo">
        <span className="cel-bolinha cel-bolinha--aviso" style={{ width: 72, height: 72, borderRadius: 36 }}><Icone nome="computador" tamanho={34} /></span>
        <h1 className="cel-titulo" style={{ fontSize: 27 }}>O notebook do escritório está desligado.</h1>
        <p className="cel-texto">{visto ? `Visto pela última vez às ${hora(visto)}. ` : ''}Quem desenha e constrói é ele, então a obra espera por ele.</p>
        <div className="cel-cartao"><span className="cel-forte">Seus pedidos ficam guardados</span><span className="cel-sub" style={{ lineHeight: 1.45 }}>O que você pedir daqui vai para o notebook assim que ele ligar, e começa sozinho.</span></div>
        <span className="cel-rotulo">Para voltar a andar</span>
        <ol className="cel-lista">
          <li><span className="cel-num">1</span>Ligue o notebook do escritório</li>
          <li><span className="cel-num">2</span>Abra o Atlas pelo ícone</li>
          <li><span className="cel-num">3</span>Pronto: a bolinha fica verde aqui</li>
        </ol>
        <p className="cel-sub" style={{ lineHeight: 1.5 }}>Dica: no notebook, deixe a energia em “nunca suspender” enquanto houver obra.</p>
      </div>
      <footer className="cel-rodape"><button type="button" className="cel-botao cel-botao--sec" onClick={onVoltar}>Ir para Minhas obras</button></footer>
    </main>
  )
}

// ── M09b / M10 / M11 Face ID (protótipo aprovado em 25/11/2026) ──
function LigarFaceId({ onLigar, onAgoraNao }: { onLigar: () => Promise<void>; onAgoraNao: () => void }) {
  const [indo, setIndo] = useState(false)
  return (
    <main className="cel">
      <header className="cel-topo"><span className="cel-marca"><Monograma largura={34} altura={19} />ATLAS</span><RaioForca comNome /></header>
      <div className="cel-corpo cel-face">
        <span className="cel-face-ico" aria-hidden="true"><Icone nome="rosto" tamanho={44} /></span>
        <span className="cel-rotulo cel-face-rot">Você entrou</span>
        <h1 className="cel-titulo">Da próxima vez, é só olhar para o celular</h1>
        <p className="cel-texto">Ligue o Face ID e o Atlas abre direto nas suas obras, sem código no e-mail. Ninguém mais consegue abrir pelo seu celular.</p>
      </div>
      <footer className="cel-rodape cel-face-pe">
        <button type="button" className="cel-botao" disabled={indo} onClick={() => { setIndo(true); void onLigar().finally(() => setIndo(false)) }}>Ligar o Face ID</button>
        <button type="button" className="cel-botao cel-botao--sec" onClick={onAgoraNao}>Agora não</button>
        <span className="cel-sub cel-face-nota">O seu rosto fica só no iPhone: o Atlas nunca recebe a imagem. Dá para desligar quando quiser, em Sair.</span>
      </footer>
    </main>
  )
}

function AbrirComFaceId({ nome, onConferir, onCodigo }: { nome: string; onConferir: () => Promise<boolean>; onCodigo: () => void }) {
  const [falhou, setFalhou] = useState(false)
  const [indo, setIndo] = useState(false)
  return (
    <main className="cel">
      <header className="cel-topo"><span className="cel-marca"><Monograma largura={34} altura={19} />ATLAS</span><RaioForca comNome /></header>
      <div className="cel-corpo cel-face">
        <img src={canteiro} alt="" style={{ width: '100%', height: 200, objectFit: 'cover', borderRadius: 20, opacity: 0.9 }} />
        <span className={`cel-face-ico${falhou ? ' cel-face-ico--falhou' : ' cel-face-pulso'}`} aria-hidden="true"><Icone nome="rosto" tamanho={44} /></span>
        <h1 className="cel-titulo">{falhou ? 'Não reconheci' : `Olá${nome ? `, ${nome.split(' ')[0]}` : ''}`}</h1>
        <p className="cel-texto" role={falhou ? 'alert' : undefined}>{falhou ? 'Tente de novo olhando para a tela, ou entre com o código do e-mail.' : 'Olhe para o celular para abrir as suas obras.'}</p>
      </div>
      <footer className="cel-rodape cel-face-pe">
        <button type="button" className="cel-botao" disabled={indo} onClick={() => { setIndo(true); void onConferir().then((ok) => { if (!ok) setFalhou(true) }).finally(() => setIndo(false)) }}>{falhou ? 'Tentar de novo' : 'Entrar com o Face ID'}</button>
        <button type="button" className="cel-botao cel-botao--sec" onClick={onCodigo}>Entrar com o código do e-mail</button>
      </footer>
    </main>
  )
}

// ── O app ──
const CHAVE_IDIOMA = 'atlas_celular_idioma'

const RECARREGAR = () => window.location.reload()

interface PropsApp { api: ApiCelular; intervalo?: number; faceId?: FaceId; recarregar?: () => void; perfis?: PontePerfis }
/** O app do dono, com o agente de sucesso olhando por cima de qualquer tela (Luiz, 27/12/2026). */
export function AppCelular(props: PropsApp) {
  useSemZoom()
  const [t, setT] = useState<TelaDoCelular | null>(null)
  const [demora, setDemora] = useState(false)
  // Força total (Luiz, 02/01/2027): abre de qualquer tela do app. null = fechado; a obra é a da tela (ou a da conversa com o Claude).
  const [forca, setForca] = useState<{ obra: string | null } | null>(null)
  const abrirForca = useCallback((obra?: string | null) => setForca({ obra: obra ?? null }), [])
  const obraDaForca = forca?.obra ?? t?.obraId ?? null
  return <ContextoForcaCelular.Provider value={abrirForca}>{demora && <p className="cel-rede" role="status">A internet do celular oscilou. Seu pedido está guardado aqui e vai sozinho assim que ela voltar.</p>}<TelasDoApp {...props} aoMudar={setT} aoDemorar={setDemora} />{t && <AgenteCelular t={t} api={props.api} />}{forca && <FolhaForca nome={(obraDaForca && (t?.estado?.projetos.find((p) => p.obra_id === obraDaForca)?.nome || t?.estado?.momentos[obraDaForca]?.forca?.nome)) || ''} tela={telaComPalavras(t?.tela === 'projeto' ? 'telas' : t?.tela ?? '')} momento={obraDaForca ? t?.estado?.momentos[obraDaForca] : null} idioma={(() => { try { return localStorage.getItem(CHAVE_IDIOMA) === 'en' ? 'en' as const : 'pt' as const } catch { return 'pt' as const } })()} pedir={obraDaForca ? (dados) => props.api.pedir('ajuda', obraDaForca, dados) : null} onFechar={() => setForca(null)} />}</ContextoForcaCelular.Provider>
}
function TelasDoApp({ api, intervalo = 4000, faceId = semFaceId, recarregar = RECARREGAR, perfis, aoMudar, aoDemorar }: PropsApp & { aoMudar: (t: TelaDoCelular | null) => void; /** Um pedido está demorando a sair (internet do celular). */ aoDemorar?: (d: boolean) => void }) {
  // Luiz (09/12/2026, 22h27): o iPhone volta o app de onde parou, sem recarregar, e ele ficava na versão velha.
  // Voltando depois de 30 min fora, recarrega (a página nunca é guardada pelo service worker: vem a versão publicada).
  useEffect(() => {
    let saiu = 0
    const mudou = () => {
      if (document.visibilityState === 'hidden') { saiu = Date.now(); return }
      if (saiu && Date.now() - saiu > 30 * 60_000) recarregar()
      saiu = 0
    }
    document.addEventListener('visibilitychange', mudou)
    return () => document.removeEventListener('visibilitychange', mudou)
  }, [recarregar])
  // Luiz (11/12/2026, 09h53): voltou ao app e saiu versão nova (mesmo depois de pouco tempo fora)? Recarrega na versão nova.
  useEffect(() => vigiarVersaoNova(), [])
  const abasLembradas = useRef(new Map<string, AbaObra>())
  const [tela, setTela] = useState<Tela>(!api.logado() ? 'entrar' : faceId.ligado() && !faceId.destravado() ? 'faceid-abrir' : 'obras')
  const [estado, setEstado] = useState<EstadoCelular | null>(null)
  const [agoraMs, setAgoraMs] = useState(0) // a hora da última leitura do servidor
  const [obras, setObras] = useState<ObraStatus[]>([])
  const [nome, setNome] = useState('')
  const [cortesia, setCortesia] = useState<Cortesia | null>(null)
  const [pedirCidade, setPedirCidade] = useState(false)
  const [obraId, setObraId] = useState<string | null>(null)
  const [protoAberto, setProtoAberto] = useState(false)
  // Luiz (18/12/2026 06h16): a ideia contada fica guardada no celular na hora; nada se perde ao voltar ou fechar o app.
  const [relato, setRelatoEstado] = useState(() => lerRascunho()?.relato ?? '')
  const setRelato = useCallback((t: string) => { setRelatoEstado(t); guardarRascunho(t) }, [])
  const [rascunho, setRascunho] = useState<Rascunho | null>(() => lerRascunho())
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState('')
  const [emailEntrou, setEmailEntrou] = useState('')
  const logado = tela !== 'entrar' && tela !== 'faceid-abrir'
  const viva = useRef(true)
  // Perfis no app (Luiz, 13/12/2026): depois de entrar, o servidor diz os perfis do e-mail. null = ainda perguntando.
  const [quais, setQuais] = useState<{ lista: IdPerfil[]; consulta: boolean } | null>(null)
  const [perfil, setPerfil] = useState<IdPerfil | null>(null)
  const [trocando, setTrocando] = useState(false)
  useEffect(() => {
    if (!perfis || !logado || quais) return
    let vivo = true
    perfis.ver().then((r) => {
      if (!vivo) return
      // Sem resposta (servidor antigo, sem internet) ou sem perfil nenhum: abre como cliente, como sempre foi.
      const lista = r.ok ? listaDePerfis(r) : []
      const l: IdPerfil[] = lista.length ? lista : ['cliente']
      const ult = ultimoPerfil()
      setQuais({ lista: l, consulta: r.ok && r.admin && !r.representante })
      setPerfil(l.length === 1 ? l[0] : ult && l.includes(ult) ? ult : null)
    }, () => { if (vivo) { setQuais({ lista: ['cliente'], consulta: false }); setPerfil('cliente') } })
    return () => { vivo = false }
  }, [perfis, logado, quais])
  const comoCliente = !perfis || perfil === 'cliente'
  // M31: o idioma da licença. Lembrado no celular para a tela de entrar da próxima vez já sair no idioma certo.
  const [idioma, setIdioma] = useState<Idioma>(() => { try { if (localStorage.getItem(CHAVE_IDIOMA) === 'en') return 'en' } catch { /* sem armazenamento */ } return idiomaAntesDeAtivar() })
  useEffect(() => usarIdiomaNaTela(idioma), [idioma])

  // Luiz, 11/12/2026: com a tela da obra aberta, o estado avisa "estou olhando" (o notebook manda a atividade ao vivo).
  const olhando = useRef<string | null>(null)
  useEffect(() => { olhando.current = tela === 'obra' && obraId ? obraId : null }, [tela, obraId])
  const atualizar = useCallback(async () => {
    const [e, o] = await Promise.all([api.estado(olhando.current ?? undefined).catch(() => null), api.obras().catch(() => null)])
    if (!viva.current) return
    if (e) { setEstado(e); setAgoraMs(Date.now()) }
    if (o) setObras(o)
    if (!api.logado()) setTela('entrar')
  }, [api])

  useEffect(() => {
    viva.current = true
    if (!logado || !comoCliente) return
    void (async () => { await atualizar() })()
    void api.nome().then((n) => { if (viva.current) setNome(n) }, () => {})
    void api.plano?.conta().then((c) => { if (viva.current) setCortesia(c.licenca.cortesia ?? null) }, () => {})
    // Luiz, 11/12/2026 21h49: quem ainda não disse a cidade é perguntado ao entrar (só quem não tem).
    void api.faltaCidade?.().then((f) => { if (viva.current) setPedirCidade(f) }, () => {})
    void api.idioma?.().then((i) => {
      if (!viva.current) return
      setIdioma(i)
      try { if (i === 'en') localStorage.setItem(CHAVE_IDIOMA, 'en'); else localStorage.removeItem(CHAVE_IDIOMA) } catch { /* sem armazenamento */ }
    }, () => {})
    const t = setInterval(() => void atualizar(), intervalo)
    // Luiz, 26/11/2026: abriu o app (ou voltou para ele depois de fechar), busca o andamento na hora.
    const voltou = () => { if (document.visibilityState !== 'hidden') void atualizar() }
    document.addEventListener('visibilitychange', voltou)
    window.addEventListener('pageshow', voltou)
    window.addEventListener('focus', voltou)
    return () => { viva.current = false; clearInterval(t); document.removeEventListener('visibilitychange', voltou); window.removeEventListener('pageshow', voltou); window.removeEventListener('focus', voltou) }
  }, [logado, comoCliente, api, atualizar, intervalo])

  const pedir = async (tipo: Parameters<ApiCelular['pedir']>[0], id: string | null, dados: object = {}) => {
    // Passou de 4 segundos: o Atlas está tentando de novo sozinho, e a pessoa precisa saber.
    const aviso = setTimeout(() => aoDemorar?.(true), 4_000)
    let r: Awaited<ReturnType<ApiCelular['pedir']>>
    try { r = await api.pedir(tipo, id, dados) } finally { clearTimeout(aviso); aoDemorar?.(false) }
    await atualizar()
    return r
  }
  const projeto = (obraId && estado?.projetos.find((p) => p.obra_id === obraId)) || null
  // O protótipo da obra aberta, para ver em tela cheia a qualquer hora (Luiz, 16/12/2026).
  const tokenProto = (obraId && estado?.prototipos?.[obraId]) || null
  const nomeProto = (obraId && (obras.find((o) => o.id === obraId)?.nome || projeto?.nome)) || 'Protótipo'
  // Testar a ideia: leitura do estado com cache, para as partes da tela do teste não martelarem o servidor.
  const lerTestes = useMemo(() => leitorComCache(api), [api])
  const [voltaTestar, setVoltaTestar] = useState<'obra' | 'projeto'>('obra')
  const ligado = estado?.computador.ligado ?? false
  const irObras = () => { setTela('obras'); setObraId(null); setRascunho(lerRascunho()) }
  // Luiz (21/12/2026 17h59): "uma ideia precisa ir como uma ideia". Com ideia esperando o notebook, pergunta antes se é a mesma.
  const ideiaEsperando = (estado?.pedidos ?? []).filter((p) => p.tipo === 'obra_nova' && p.estado === 'pendente').sort((a, b) => b.criado_em.localeCompare(a.criado_em))[0] ?? null
  const comecarIdeia = () => { const r = lerRascunho(); if (r) { setRascunho(r); setTela('rascunho'); return } setRelato(''); setTela('ideia') }
  const novaObra = () => { if (ideiaEsperando) { setTela('mesma-ideia'); return } comecarIdeia() }
  // M58: a foto vai para a Ajuda do Atlas no computador (o notebook baixa e mostra na conversa).
  const [avisoFoto, setAvisoFoto] = useState('')
  const [folha, setFolha] = useState<'ajuda' | 'conta' | null>(null)
  const [claudeObra, setClaudeObra] = useState<string | null>(null)
  const [contasAbertas, setContasAbertas] = useState(false)
  const fotoAjuda = async (f: File | undefined) => {
    if (!f) return
    setAvisoFoto('Mandando a foto…')
    try {
      const id = await api.foto(await reduzirFoto(f, 2500))
      await api.pedir('foto_ajuda', 'ajuda', { referencia: id })
      setAvisoFoto('A foto foi para o Claude no computador. Ela aparece lá quando o computador estiver ligado.')
    } catch (e) { setAvisoFoto((e as Error).message || 'Essa foto não foi. Tente outra.') }
  }
  // Opção A (Luiz, 07/12/2026): 4 itens de uma ou duas palavras. Foto vai para dentro de Ajuda; plano, contas, avisos e Sair, para
  // dentro de Conta; apps prontos viram um link embaixo de "Começar uma obra nova".
  const barraMenu = (
    <nav className="cel-menu" aria-label="Menu">
      <button type="button" aria-current={tela === 'obras' && !folha ? 'page' : undefined} onClick={() => { setFolha(null); irObras() }}><Icone nome="obra" />Obras</button>
      <button type="button" onClick={() => { setFolha(null); novaObra() }}><Icone nome="microfone" />Nova obra</button>
      <button type="button" aria-current={folha === 'ajuda' ? 'page' : undefined} onClick={() => setFolha('ajuda')}><Icone nome="brilho" />Claude</button>
      <button type="button" aria-current={folha === 'conta' ? 'page' : undefined} onClick={() => setFolha('conta')}><Icone nome="pessoas" />Conta</button>
    </nav>
  )
  // Luiz, 09/12/2026 ("Faça as 2"): a aba Claude, a um toque. Ele olha a obra inteira (pelo notebook, com a conta do cliente).
  const obrasClaude = [...obras.map((o) => ({ obra_id: o.id, nome: o.nome })), ...(estado?.projetos ?? []).filter((p) => !obras.some((o) => o.id === p.obra_id))]
  const obraClaude = obrasClaude.find((p) => p.obra_id === (claudeObra ?? obraId))?.obra_id ?? obrasClaude[0]?.obra_id ?? null
  const nomeClaude = obrasClaude.find((p) => p.obra_id === obraClaude)?.nome
  const fotoClaude = (
    <label className="cel-cartao cel-item">
      <span className="cel-bolinha"><Icone nome="imagem" /></span>
      <span className="cel-item__txt"><span className="cel-forte">Mandar uma foto</span><span className="cel-sub">Tire uma foto do que deu errado. Ela vai para o Claude.</span></span>
      <input type="file" accept="image/*" capture="environment" aria-label="Foto para o Claude" onChange={(e) => void fotoAjuda(e.target.files?.[0])} />
    </label>
  )
  const topoClaude = (
    <div className="cel-claude__topo">
      <span className="cel-bolinha"><Icone nome="brilho" /></span>
      <span className="cel-item__txt">
        <span className="cel-forte">Claude</span>
        <span className="cel-sub">com a sua conta do Claude{obraClaude ? <> · olhando o <select className="cel-claude__obra" aria-label="Obra que o Claude está olhando" value={obraClaude} onChange={(e) => setClaudeObra(e.target.value)}>{obrasClaude.map((p) => <option key={p.obra_id} value={p.obra_id}>{p.nome}</option>)}</select></> : ''}</span>
      </span>
    </div>
  )
  const folhaMenu = folha === 'ajuda' ? (obraClaude ? (
    <FolhaAjuda
      m={{ nivel: 'esperando', selo: '', rotulo: '', titulo: nomeClaude ?? '', texto: '', acoes: [], ajuda: estado?.momentos[obraClaude]?.ajuda ?? [], forca: estado?.momentos[obraClaude]?.forca }}
      ligado={ligado}
      pedir={async (tipo, dados) => { await pedir(tipo, obraClaude, dados) }}
      onFechar={() => setFolha(null)}
      cabecalho={topoClaude}
      onFoto={(f) => void fotoAjuda(f)}
      obraId={obraClaude}
      extra={avisoFoto ? <p className="cel-sub" role="status">{avisoFoto}</p> : undefined}
    />
  ) : (
    <div className="cel-folha" role="dialog" aria-label="Claude">
      <div className="cel-folha__fundo" onClick={() => setFolha(null)} />
      <div className="cel-folha__in cel-folha__in--curta">
        <Alca onFechar={() => setFolha(null)} />
        <div className="cel-folha__topo">{topoClaude}<button type="button" className="cel-voltar" aria-label="Fechar o Claude" onClick={() => setFolha(null)}>✕</button></div>
        <p className="cel-sub">Comece uma obra em Nova obra: o Claude acompanha e resolve daqui.</p>
        {fotoClaude}
        <LinkForca />
        {avisoFoto && <p className="cel-sub" role="status">{avisoFoto}</p>}
      </div>
    </div>
  )) : folha === 'conta' ? (
    <div className="cel-folha" role="dialog" aria-label="Conta">
      <div className="cel-folha__fundo" onClick={() => setFolha(null)} />
      <div className="cel-folha__in cel-folha__in--curta">
        <Alca onFechar={() => setFolha(null)} />
        <div className="cel-folha__topo"><span className="cel-rotulo">Conta</span><button type="button" className="cel-voltar" aria-label="Fechar a conta" onClick={() => setFolha(null)}>✕</button></div>
        <div className="cel-folha__chat">
          {/* Luiz, 08/12/2026: plano e computadores numa tela do próprio app (sem o site, que não tinha como voltar). */}
          {api.plano ? <button type="button" className="cel-cartao cel-item" onClick={() => { setFolha(null); setTela('plano') }}><span className="cel-bolinha"><Icone nome="computador" /></span><span className="cel-item__txt"><span className="cel-forte">Plano e computadores</span><span className="cel-sub">O que você assinou e onde o Atlas está ligado</span></span></button> : <a className="cel-cartao cel-item" href="/conta"><span className="cel-bolinha"><Icone nome="computador" /></span><span className="cel-item__txt"><span className="cel-forte">Plano e computadores</span><span className="cel-sub">O que você assinou e onde o Atlas está ligado</span></span></a>}
          <button type="button" className="cel-cartao cel-item" onClick={() => { setFolha(null); irObras(); setContasAbertas(true) }}><span className="cel-bolinha"><Icone nome="cadeado" /></span><span className="cel-item__txt"><span className="cel-forte">Suas contas</span><span className="cel-sub">GitHub, Vercel e Supabase, ligadas no seu computador</span></span></button>
          {api.nuvem && estado?.nuvem && Object.keys(estado.nuvem).length > 0 && <JeitoNaConta pausada={Object.values(estado.nuvem).some((n) => n.pausada)} acao={async (a) => { await api.nuvem!(a) }} />}
          <CartaoAvisos api={api} />
          <button type="button" className="cel-cartao cel-item" onClick={() => { setFolha(null); sairDoApp() }}><span className="cel-bolinha cel-bolinha--neutra"><Icone nome="x" /></span><span className="cel-item__txt"><span className="cel-forte">Sair</span><span className="cel-sub">Desligar este celular do Atlas</span></span></button>
        </div>
      </div>
    </div>
  ) : null
  // Agente de sucesso: que tela é esta e o que dá para fazer daqui. Na conversa com o Claude, ele não interrompe.
  useEffect(() => {
    if (!logado || !comoCliente) { aoMudar(null); return }
    aoMudar({
      tela: contasAbertas ? 'contas' : tela === 'faceid-ligar' ? 'entrar' : tela, papel: contasAbertas || tela === 'notebook' ? 'passo' : 'livre', obraId, estado, pausado: folha === 'ajuda',
      abrirContas: () => { setFolha(null); setTela('obras'); setObraId(null); setContasAbertas(true) },
      abrirObra: (id) => { setFolha(null); setContasAbertas(false); setObraId(id); setTela(estado?.projetos.some((p) => p.obra_id === id && p.fase !== 'construindo') ? 'projeto' : 'obra') },
      abrirNotebook: () => { setFolha(null); setContasAbertas(false); setTela('notebook') },
      conversar: (obra, mensagem) => { const id = obra ?? obraClaude; if (id) { setClaudeObra(id); void api.pedir('ajuda', id, { mensagem }).then(atualizar, () => {}) } setFolha('ajuda') },
    })
  }, [aoMudar, api, atualizar, comoCliente, contasAbertas, estado, folha, logado, obraClaude, obraId, tela])
  const menu = <>{barraMenu}{folhaMenu}</>
  function sairDoApp() { api.sair(); faceId.desligar(); setQuais(null); setPerfil(null); setTela('entrar') }
  let chipCliente: ReactNode = null

  if (tela === 'entrar') return <Entrar api={api} onEntrou={(em) => { setEmailEntrou(em); void faceId.disponivel().then((d) => setTela(d && !faceId.ligado() ? 'faceid-ligar' : 'obras'), () => setTela('obras')) }} />
  if (tela === 'faceid-ligar') return <LigarFaceId onAgoraNao={() => setTela('obras')} onLigar={async () => { await faceId.ligar(emailEntrou, nome); setTela('obras') }} />
  if (tela === 'faceid-abrir') return <AbrirComFaceId nome={nome} onCodigo={() => { api.sair(); faceId.desligar(); setTela('entrar') }} onConferir={async () => { const ok = await faceId.conferir(); if (ok) setTela('obras'); return ok }} />
  if (perfis && logado) {
    if (!quais) return <main className="cel"><div className="cel-corpo"><p role="status" className="cel-sub">Abrindo…</p></div></main>
    if (!perfil) return <EscolherPerfil perfis={quais.lista} consulta={quais.consulta} onEscolher={(p, lembrar) => { guardarUltimoPerfil(lembrar ? p : null); setPerfil(p) }} />
    const folhaPerfis = trocando && <FolhaPerfis perfis={quais.lista} atual={perfil} consulta={quais.consulta} onFechar={() => setTrocando(false)} onSair={() => { setTrocando(false); sairDoApp() }}
      onEscolher={(p) => { setTrocando(false); if (ultimoPerfil()) guardarUltimoPerfil(p); setPerfil(p) }} />
    const chip = quais.lista.length > 1 ? <ChipPerfil atual={perfil} onClick={() => setTrocando(true)} /> : null
    if (perfil === 'representante') return <Suspense fallback={null}><PerfilRepresentante key={`rep-${quais.consulta}`} ponte={perfis} consulta={quais.consulta} topo={chip} onSair={sairDoApp} />{folhaPerfis}</Suspense>
    if (perfil === 'admin') return <Suspense fallback={null}><PerfilAdmin ponte={perfis} topo={chip} onSair={sairDoApp} />{folhaPerfis}</Suspense>
    chipCliente = <>{chip}{folhaPerfis}</>
  }
  if (tela === 'ideia') return <Ideia relato={relato} setRelato={setRelato} onVoltar={irObras} onContinuar={() => setTela('visual')} />
  if (tela === 'mesma-ideia' && ideiaEsperando) return <MesmaIdeia texto={ideiaEsperando.texto ?? ''} onVoltar={irObras} onMesma={() => { setObraId(ideiaEsperando.obra_id); setTela('projeto') }} onOutra={comecarIdeia} />
  if (tela === 'rascunho' && rascunho) return <TemRascunho rascunho={rascunho} onVoltar={irObras} onContinuar={() => { setRelatoEstado(rascunho.relato); setTela('ideia') }} onOutra={() => { setRelato(''); setRascunho(null); setTela('ideia') }} />
  if (tela === 'visual') {
    return <VisualNoComputador relato={relato} ligado={ligado} onVoltar={() => setTela('ideia')} enviando={enviando} erro={erro} onMandar={async () => {
      setEnviando(true); setErro('')
      try {
        const { obra_id } = await pedir('obra_nova', null, { relato: relato.trim(), visual: { modo: 'computador' } })
        // Mandou: a ideia agora mora na obra (no computador); o rascunho sai do celular.
        apagarRascunho(); setRelatoEstado(''); setRascunho(null)
        setObraId(obra_id); setTela('projeto')
      } catch (e) { setErro((e as Error).message) } finally { setEnviando(false) }
    }} />
  }
  // M82: apps prontos pelo celular. Montar como obra é um pedido ao notebook (ele busca os arquivos e grava na pasta das obras).
  if (tela === 'prontos' && api.appsProntos) {
    return (
      <div className="cel-prontos">
        {menu}
        <AppsProntos apps={api.appsProntos} abrirPagamento={async (url) => { window.location.assign(url) }}
          onMontar={async (segmento, nome) => {
            await api.pedir('app_pronto', ID_NOTEBOOK, { segmento, nome })
            return ligado ? `O notebook vai montar o app ${nome} agora. Ele aparece em Obras quando ficar pronto.` : `O notebook vai montar o app ${nome} assim que ele ligar. Ele aparece em Obras quando ficar pronto.`
          }} />
      </div>
    )
  }
  if (tela === 'plano' && api.plano) return <PlanoCelular ponte={api.plano} onVoltar={irObras} abrirPagamento={(url) => window.location.assign(url)} />
  if (tela === 'notebook' && !estado?.computador.ligado) return <Desligado visto={estado?.computador.visto_em ?? null} onVoltar={irObras} />
  if (tela === 'notebook') {
    const nb = estado?.notebook ?? null
    const noNotebook = async (tipo: TipoPedido, dados?: Record<string, unknown>) => { await pedir(tipo, '_notebook', dados) }
    // O último pedido da tampa que não deu: o motivo aparece aqui (um pedido novo apaga).
    const ultimaTampa = (estado?.pedidos ?? []).filter((p) => p.tipo === 'tampa').reduce<PedidoResumo | null>((a, p) => (!a || String(p.criado_em) >= String(a.criado_em) ? p : a), null)
    const fazendo = [
      ...(estado?.projetos ?? []).filter((p) => p.fase === 'desenhando').map((p) => ({ id: p.obra_id, nome: p.nome || 'Obra nova', texto: 'Desenhando as telas' })),
      ...obras.filter((o) => o.estado === 'construindo' && estado?.nuvem?.[o.id]?.com !== 'nuvem').map((o) => {
        const m = estado?.momentos[o.id]?.mudanca?.pedidos.find((x) => x.fila === 'agora')
        return { id: o.id, nome: o.nome, texto: m ? `${m.titulo || m.nome}${typeof m.pct === 'number' ? ` · ${m.pct}%` : ''}${m.terminaEm ? ` · termina por volta das ${hora(m.terminaEm)}` : ''}` : `Construindo · ${Math.round(o.percentual)}%` }
      }),
    ]
    return (
      <main className="cel">
        <Cabecalho rotulo="Seu notebook" onVoltar={irObras} voltarRotulo="Voltar para Minhas obras" />
        <div className="cel-corpo">
          <SeuNotebook notebook={nb} fazendo={fazendo} construindo={obras.some((o) => o.estado === 'construindo' && estado?.nuvem?.[o.id]?.com !== 'nuvem')} onContas={() => setContasAbertas(true)} onTampa={() => noNotebook('tampa')}
            atualizar={nb?.versaoNova ? <AtualizarNotebook versao={nb.versaoNova} pedir={noNotebook} /> : undefined}
            onAbrirObra={(id) => { tocar(id); setObraId(id); setTela(obras.some((o) => o.id === id) ? 'obra' : 'projeto') }} />
          {ultimaTampa?.estado === 'erro' && nb?.tampa === false && <p role="alert" className="cel-sub cel-erro">{ultimaTampa.mensagem}</p>}
        </div>
        {contasAbertas && <FolhaContas notebook={nb} ligado pedir={noNotebook} onFechar={() => setContasAbertas(false)} />}
      </main>
    )
  }
  if ((tela === 'obra' || (tela === 'projeto' && projeto?.fase === 'construindo')) && obraId) {
    const obra = obras.find((o) => o.id === obraId) ?? null
    // O mais novo (o servidor manda do mais novo para o mais velho; pela data, para não depender da ordem).
    const pedidoDaObra = (estado?.pedidos ?? []).filter((p) => p.obra_id === obraId && (p.tipo === 'pausar' || p.tipo === 'continuar'))
      .sort((a, b) => b.criado_em.localeCompare(a.criado_em) || b.id.localeCompare(a.id))[0] ?? null
    // Só o ÚLTIMO pedido de publicar conta: um novo pedido (esperando ou feito) apaga o recado do anterior.
    const ultimoPublicar = (estado?.pedidos ?? []).filter((p) => p.obra_id === obraId && p.tipo === 'publicar').reduce<PedidoResumo | null>((a, p) => (!a || String(p.criado_em) >= String(a.criado_em) ? p : a), null)
    // Com a hora (Luiz, 27/12/2026 14h51): sem ela, a falha de uma hora atrás parecia ser de agora.
    const falhaPublicar = ultimoPublicar?.estado === 'erro' ? `A publicação das ${hora(ultimoPublicar.criado_em)} não começou: ${String(ultimoPublicar.mensagem || 'o notebook não disse o motivo.').slice(0, 280)}` : ''
    const esperando = (estado?.pedidos ?? []).filter((p) => p.obra_id === obraId && p.tipo === 'mudanca' && (p.estado === 'pendente' || p.estado === 'entregue') && (!!p.texto || !!p.arquivos?.length))
    // Luiz (27/12/2026 16h22): pediu com o Atlas se atualizando (uns 2 minutos fechado). Sem sinal desde então: ainda não voltou.
    const visto = Date.parse(estado?.computador.visto_em ?? '')
    const atualizando = (estado?.pedidos ?? []).some((p) => p.tipo === 'atualizar' && p.estado === 'feito' && agoraMs - Date.parse(p.criado_em) < 5 * 60_000) && Number.isFinite(visto) && agoraMs - visto > 25_000
    return <><ObraTela atualizando={atualizando} abasLembradas={abasLembradas.current} onVerPrototipo={tokenProto ? () => setProtoAberto(true) : undefined} atividade={estado?.atividades?.[obraId] ?? null} vistoEm={estado?.computador.visto_em ?? null} falhaPublicar={falhaPublicar} esperando={esperando} nuvem={estado?.nuvem?.[obraId] ?? null} acaoNuvem={api.nuvem ? async (a) => { await api.nuvem!({ ...a, obra_id: obraId }) } : undefined} obra={obra} projeto={projeto} pedido={pedidoDaObra} onVoltar={irObras} onPausar={async () => { await pedir('pausar', obraId) }} onContinuar={async () => { await pedir('continuar', obraId) }} teste={estado?.testes[obraId] ?? null} onTestar={() => { setVoltaTestar('obra'); setTela('testar') }} momento={estado?.momentos[obraId] ?? null} ligado={ligado} pedir={async (tipo, dados) => { await pedir(tipo, obraId, dados) }} notebook={estado?.notebook ?? null} mandarFoto={async (f) => api.foto(await reduzirFoto(f, 2500))} subirArquivo={api.arquivo ? (c) => api.arquivo!(c) : undefined} abrirDesenho={projeto?.telas_token ? async () => { const d = await api.telas(projeto.telas_token!); if (!protegido(d)) throw new Error('O desenho não abriu.'); return d } : undefined} />{protoAberto && tokenProto && <PrototipoCheio api={api} nome={nomeProto} token={tokenProto} onFechar={() => setProtoAberto(false)} />}</>
  }
  if (tela === 'testar' && obraId) {
    const nomeObra = obras.find((o) => o.id === obraId)?.nome ?? projeto?.nome ?? 'Obra'
    // Luiz, 11/12/2026 18h57: com a nuvem ligada na obra, o teste roda lá com o notebook desligado (a tela é a mesma).
    const nuvemDoTeste = estado?.nuvem?.[obraId]
    return <TelaTestar api={api} obraId={obraId} nome={nomeObra} ler={lerTestes} ligado={ligado || (!!nuvemDoTeste && !nuvemDoTeste.pausada)} onVoltar={() => setTela(voltaTestar)} />
  }
  if (tela === 'projeto' && obraId) {
    const f = projeto?.fase ?? 'na_fila'
    if (f === 'jeitos' && projeto?.jeitos) return <Suspense fallback={null}><JeitosCelular nome={projeto.nome || 'Obra nova'} jeitos={projeto.jeitos} ligado={ligado} onVoltar={irObras} pedir={async (tipo, dados) => { await pedir(tipo, obraId, dados) }} /></Suspense>
    if (f === 'visual_no_computador' || f === 'na_fila') return <SuaVezNoComputador projeto={projeto} ligado={ligado} onVoltar={irObras} />
    if (!projeto || f === 'desenhando') return <Desenhando projeto={projeto} ligado={ligado} onVoltar={irObras} onVerTelas={() => {}} obra={obraId} notebook={estado?.notebook ?? null} pedir={async (tipo, dados) => { await pedir(tipo, obraId, dados) }} />
    if (f === 'erro') {
      return (
        <main className="cel">
          <Cabecalho rotulo="O seu projeto" onVoltar={irObras} voltarRotulo="Voltar para Minhas obras" />
          <div className="cel-corpo">
            <h1 className="cel-titulo">Algo deu errado no notebook.</h1>
            <p className="cel-texto">{projeto.mensagem || 'O notebook não conseguiu terminar este passo.'}</p>
            {/* Tudo pelo celular (28/11/2026): tentar de novo e a Ajuda daqui, sem mandar abrir o notebook. */}
            {/* 22/12/2026 ("um problema, um botão"): um destaque só (o Claude); tentar de novo fica discreto. */}
            <CartaoMomento semDepois m={{ nivel: 'defeito', selo: 'Com defeito', rotulo: 'DEU ERRO', titulo: 'Quer ajuda para entender?', texto: 'O Claude sabe o que aconteceu, explica e corrige daqui.', acoes: ['ajuda'], ajuda: estado?.momentos[obraId]?.ajuda ?? [] }} ligado={ligado} pedir={async (tipo, dados) => { await pedir(tipo, obraId, dados) }} />
            <button type="button" className="cel-link cel-link--centro" onClick={() => void pedir('repetir', obraId)}>ou tentar de novo</button>
          </div>
          <footer className="cel-rodape">
            <button type="button" className="cel-botao cel-botao--sec" onClick={irObras}>Voltar para Minhas obras</button>
          </footer>
        </main>
      )
    }
    if (f === 'perguntas') return <PerguntasCelular perguntas={projeto.perguntas ?? []} onVoltar={irObras} onMandar={async (linhas) => { await pedir('decisoes', obraId, { linhas }) }} />
    if (f === 'telas_prontas' || f === 'ajustando') return <PrototipoTela api={api} projeto={projeto} onVoltar={irObras} onAjuste={async (t) => { await pedir('ajuste', obraId, { texto: t }) }} onAprovar={() => void pedir('aprovar_telas', obraId)} />
    if (f === 'pensando_nomes' || f === 'nomes_prontos') return <NomeTela projeto={projeto} onVoltar={irObras} onUsar={async (n) => { await pedir('nome', obraId, { nome: n }) }} />
    return <><AprovarTela onVerPrototipo={tokenProto ? () => setProtoAberto(true) : undefined} projeto={projeto} ligado={ligado} onVoltar={irObras} onConstruir={async (modo, tampa) => { await pedir('construir', obraId, { modo, tampa }); setTela('obra') }} teste={estado?.testes[obraId] ?? null} onTestar={() => { setVoltaTestar('projeto'); setTela('testar') }} notebook={estado?.notebook ?? null} pedir={async (tipo, dados) => { await pedir(tipo, obraId, dados) }} />{protoAberto && tokenProto && <PrototipoCheio api={api} nome={nomeProto} token={tokenProto} onFechar={() => setProtoAberto(false)} />}</>
  }
  return (
    <>
    <Obras cortesia={cortesia} onPlano={api.plano ? () => setTela('plano') : undefined} api={api} estado={estado} obras={obras} nome={nome} menu={menu} perfilTopo={chipCliente} contasAbertas={contasAbertas} onContas={setContasAbertas}
      onProntos={api.appsProntos ? () => setTela('prontos') : undefined}
      onNova={novaObra}
      rascunho={rascunho} onRascunho={() => setTela('ideia')}
      onAbrirObra={(id) => { tocar(id); abasLembradas.current.delete(id); setObraId(id); setTela('obra') }}
      onAbrirProjeto={(id) => { tocar(id); setObraId(id); setTela('projeto') }}
      onNotebook={() => { if (estado) setTela('notebook') }}
      pedirNotebook={async (tipo, dados) => { await pedir(tipo, '_notebook', dados) }} />
    {pedirCidade && api.guardarCidade && <PerguntaCidade paisInicial={idioma === 'en' ? paisDoNavegador() ?? '' : 'BR'} onGuardar={async (c, u, p) => { await api.guardarCidade!(c, u, p); setPedirCidade(false) }} onAgoraNao={() => setPedirCidade(false)} />}
    </>
  )
}
