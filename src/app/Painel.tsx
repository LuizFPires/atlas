import { caminhoDaObra } from './caminho-obra'
import { SucessoDaObra } from './SucessoDaObra'
import type { ObjetivoDaObra, PonteObjetivo } from './ponte-objetivo'
import { textoDaObra } from './ponte-cota'
import { textoHoras } from './Aprovar'
import { mensagemPolitica } from './ponte-politica'
import { motivoDoTravamento } from './motivo-travou'
import { textoAvanco } from './avanco'
import type { PedidoAnterior } from './ponte-posobra'
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { Botao, Icone } from '../ui'
import { Canteiro3D } from './Canteiro3D'
import type { ModoObra, PonteModoObra } from './ponte-construcao'
import { situacaoDaObra, type EstadoObra, type LinhaDiario, type PontePainel, type ProjetoDaObra, type Situacao } from './ponte-painel'
import { momentoDaObra, type AcaoObra, type MomentoObra } from './momento-obra'
import { Pausa } from './Pausa'
import { Ocorrencia } from './Ocorrencia'
import type { PonteOcorrencias } from './ponte-ocorrencia'
import { vezesQueACotaAcabou, type PonteCota } from './ponte-cota'
import type { ObraDoEstilo } from './Estilo'
import { FaixaTrava, FichaTrava, GavetaTrava, SeloTrava, useTravaVista } from './FichaTrava'
import { fichaDaTrava } from './travas'
import type { PonteTravas } from './ponte-travas'
import type { PonteNavegador } from './ponte-navegador'
import type { PonteArquivos } from './ponte-arquivos'
import { EscolherComeco } from './EscolherComeco'
import type { EstadoFila, PonteConstrucao } from './ponte-construcao'
import type { Plano } from './ponte-claude'
import { ConviteRevisao, GavetaRevisao, useRevisao } from './RevisaoGeral'
import { resumoRevisao, type PonteRevisao } from './ponte-revisao'
import type { EstadoMelhoriaLogin, PonteMelhoria } from './ponte-melhoria'
import type { JeitoDeTrabalhar, NuvemDaObra, PonteNuvem } from './ponte-nuvem'
import { AvisoNuvemObra } from './AvisoNuvemObra'
import { BarraObra } from './BarraObra'
import { textoMinutos } from './nuvem-textos'
import { AvisoNoArNuvem, ConfirmacaoNuvem, SeloNuvem, confirmacaoDaNuvemPendente, fecharConfirmacaoDaNuvem } from './Nuvem'
import './painel.css'
import { localDaTela } from '../i18n/formato'

interface Props {
  obra: ObraDoEstilo
  /** Eduardo (01/12/2026): quando a obra pede algo à pessoa (um arquivo que o Atlas não consegue baixar), ela entrega ali mesmo. */
  arquivos?: PonteArquivos
  /** M50 (PalcoObra): as abas da obra entram na MESMA linha do título, como no protótipo (sobra altura para o prédio). */
  abas?: ReactNode
  /** M50: "← Canteiro de obras" acima do título (no lugar da linha separada das abas). */
  onCanteiro?: () => void
  painel: PontePainel
  /** O mesmo armazém do modo que a tela de aprovar (F08) grava: `<obra>\.atlas\modo.json`. */
  modos: PonteModoObra
  /** "Publicar o sistema" (F13a, do M20). */
  onPublicar?: () => void
  /** Obra já publicada: "Publicar agora ↑" abre o painel que publica o que está pronto sem esperar a fila (27/11/2026). */
  onPublicarAgora?: () => void
  /** Conta religada: faixa verde dizendo que a obra continuou sozinha (27/11/2026). */
  contaVoltou?: { servicos: string[]; continuou: boolean } | null
  onFecharContaVoltou?: () => void
  /** Cota do plano (F10): quando a cota acaba, a tela de pausa calma aparece e a obra volta sozinha ao renovar. */
  cota?: PonteCota
  /** Ocorrências (F11): a única parada que exige o cliente; vale nos dois modos. */
  ocorrencias?: PonteOcorrencias
  /** Abre a Ajuda do Atlas (F11). */
  /** Sem argumento: abre o Claude. Com pedido (Luiz, 09/12/2026, opção C): abre o Claude já pedindo (e com o motivo da parada). */
  onPedirAjuda?: (c?: { pedido?: string; erro?: string; origem?: 'tela'; tela?: string; onde?: string; naoAparece?: string }) => void
  /** Abre o site do Claude nos planos (F10). */
  onVerMax?: () => void
  /** De quanto em quanto tempo relê o andamento (ms); 0 desliga (testes). */
  sondagemMs?: number
  /** Fichas de trava (T1Travas): site da trava, "deixar público". */
  travas?: PonteTravas
  navegador?: PonteNavegador
  /** Conta desligada: abre a tela das contas. */
  onLigarContas?: () => void
  /** M43: "Ver no cronograma" na gaveta dos andares leva à aba Cronograma. */
  onVerCronograma?: () => void
  /** M54: com outra obra trabalhando, "Tentar agora"/"Continuar" oferece fila, ao mesmo tempo ou esta primeiro (como na M51). */
  filaObras?: Pick<PonteConstrucao, 'fila' | 'mudarVez'>
  plano?: Plano
  /** Opção A (07/12/2026): "Pedir mudança" na coluna de ações leva à parte Pedir mudança da obra. */
  onPedirMudanca?: () => void
  /** Luiz (24/12/2026): pedidos de mudança/correção desta obra (para o cartão Em andamento no topo). */
  mudancas?: (pasta: string) => Promise<PedidoAnterior[]>
  /** Luiz (25/12/2026): a lista de pedidos da obra, para a tela de parada mostrar a mudança pronta que pode resolver. */
  /** Luiz (25/12/2026 10h52): o sistema no ar; passo da parada que manda entrar nele ganha "Abrir o <nome>". */
  sistema?: { nome: string; abrir: () => void }
  listaMudancas?: (pasta: string) => Promise<ReadonlyArray<{ id: string; titulo: string; estado: string }>>
  /** Opção A: "Gasto da cota" no diário leva ao Desempenho (que deixou de ser aba). */
  onVerDesempenho?: () => void
  /** Revisão geral (07/12/2026): os especialistas conferem o sistema inteiro; o dono decide o conserto. */
  revisao?: PonteRevisao
  /** Melhoria no login (07/12/2026, caminho 2): obra que manda link por e-mail ganha o cartão com o pedido já escrito. */
  melhoria?: PonteMelhoria
  /** "Aplicar": leva ao Pedir mudança com o texto pronto (o dono confere a prévia antes). */
  onAplicarMelhoria?: (texto: string) => void
  /** M96 partes 6, 7 e 9: obra com a nuvem do GitHub ligada (onde trabalha, minutos, jeito de trabalhar). */
  nuvem?: PonteNuvem
  /** Quem instalou antes da nuvem (07/12/2026): abre a tela "computador ou nuvem" (tela 1 aprovada). */
  onLigarNuvem?: () => void
  /** Agente de sucesso (27/12/2026): o objetivo da obra e a prova. Com ele, o topo diz o próximo passo em vez de "no ar e funcionando". */
  objetivos?: PonteObjetivo
}

/** "10:05" no horário de Brasília. */

export const recadoDoErroPainel = (e: unknown) => {
  const politica = mensagemPolitica(e instanceof Error ? e.message : '')
  if (politica) return politica
  switch (e instanceof Error ? e.message : '') {
    case 'ja-rodando': return 'Outra obra está trabalhando agora neste computador. Escolha se esta espera na fila, trabalha junto ou vai primeiro.'
    case 'indisponivel': return 'Quem acompanha a obra ainda não está ligado neste computador. Quando estiver, esta tela passa a mostrar a obra de verdade; você não precisa refazer nada.'
    default: { const c = e instanceof Error ? e.message : ''; return motivoDoTravamento(c, 'Não consegui fazer isso agora.') }
  }
}

/** Como a obra aparece no selo do topo. */


/** F09: painel da obra. O prédio, o %, o prazo e o "agora na obra"; detalhes técnicos só em "ver detalhes". */
/**
 * Luiz, 08/12/2026: antes do 1º avanço medido, o prazo mostra a previsão que o plano já tinha na tela "Pronto para a obra"
 * (mesma conta de previsaoPorEtapas, em app/adaptadores/construcao.cjs), em vez de "Calculando…".
 */
// Luiz, 10/12/2026 21h04: a tela do plano dizia "≈ 9 h" e o painel "Cerca de 2 dias". Agora é a MESMA conta da tela do plano
// (previsaoPorEtapas + duracaoPrevista: minutos por etapa conforme o plano do Claude) e o MESMO jeito de dizer (textoHoras).
const MIN_POR_ETAPA = { max: 45, pro: 90 } as const
export function previsaoDoPlano(etapas: number, plano: 'pro' | 'max'): string {
  return textoHoras(Math.max(1, Math.round((Math.max(1, etapas) * MIN_POR_ETAPA[plano]) / 60)))
}

// Luiz (24/12/2026 19h30): com pedido sendo feito, o término esperado é o do pedido (o mesmo número do cartão Em andamento).
function prazoDoPedido(h: readonly PedidoAnterior[], agoraMs: number): { previsao: string; restante: string } | null {
  const p = h.find((x) => x.status === 'em-andamento' && x.fila !== 'fila' && x.terminaEm)
  const fim = p?.terminaEm ? Date.parse(p.terminaEm) : NaN
  if (!Number.isFinite(fim)) return null
  const min = Math.max(1, Math.round((fim - agoraMs) / 60_000))
  const d = new Date(fim)
  const hhmm = d.toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' }).replace(':', 'h').replace(/^0/, '')
  const dia = (x: Date) => x.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })
  return { previsao: `${dia(d) === dia(new Date(agoraMs)) ? 'Hoje' : 'Amanhã'}, ~${hhmm}`, restante: min < 60 ? `≈ ${min} min` : `≈ ${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')}` }
}

export function Painel({ obra, arquivos, abas, onCanteiro, filaObras, plano = 'pro', painel, modos, cota, ocorrencias, onPublicar, onPublicarAgora, contaVoltou, onFecharContaVoltou, onVerMax, onPedirAjuda, sondagemMs = 5000, travas, navegador, onLigarContas, onVerCronograma, onPedirMudanca, sistema, listaMudancas, mudancas, onVerDesempenho, revisao, melhoria, onAplicarMelhoria, nuvem, onLigarNuvem, objetivos }: Props) {
  const [estado, setEstado] = useState<EstadoObra | null>(null)
  // Revisão geral (07/12/2026): os ganchos ficam aqui no alto, antes de qualquer retorno antecipado (ocorrência, pausa).
  const rev = useRevisao(revisao, obra.pasta, sondagemMs)
  const [revAberta, setRevAberta] = useState(false)
  const [revIndo, setRevIndo] = useState(false)
  const [revErro, setRevErro] = useState('')
  const [nv, setNv] = useState<NuvemDaObra | null>(null)
  // M156 (Luiz, 12/12/2026): depois de ligar a nuvem, a obra confirma uma vez; o selo fica enquanto ela estiver ligada.
  const [cfgNuvem, setCfgNuvem] = useState<{ ligada: boolean; claude: boolean; chaves: boolean } | null>(null)
  const [githubOk, setGithubOk] = useState<boolean | null>(null)
  const [confirmarNuvem, setConfirmarNuvem] = useState(confirmacaoDaNuvemPendente)
  const lerNuvem = useCallback(() => { if (nuvem?.obra) nuvem.obra(obra.pasta).then(setNv, () => undefined) }, [nuvem, obra.pasta])
  useEffect(() => {
    lerNuvem()
    if (!sondagemMs || !nuvem?.obra) return
    const id = setInterval(lerNuvem, Math.max(sondagemMs, 15_000))
    return () => clearInterval(id)
  }, [lerNuvem, nuvem, sondagemMs])
  const [pedidosObra, setPedidosObra] = useState<PedidoAnterior[]>([])
  const [travaAberta, setTravaAberta] = useState(false)
  const [travaVista, marcarTravaVista] = useTravaVista(obra.pasta, estado?.trava)
  const [prazoPedido, setPrazoPedido] = useState<{ previsao: string; restante: string } | null>(null)
  useEffect(() => {
    if (!mudancas) return
    let vivo = true
    const ler = () => { mudancas(obra.pasta).then((h) => { if (vivo) { setPedidosObra(h); setPrazoPedido(prazoDoPedido(h, Date.now())) } }, () => undefined) }
    ler()
    const id = sondagemMs ? setInterval(ler, Math.max(sondagemMs, 10_000)) : undefined
    return () => { vivo = false; if (id) clearInterval(id) }
  }, [mudancas, obra.pasta, sondagemMs])
  const [objetivo, setObjetivo] = useState<ObjetivoDaObra | null>(null)
  useEffect(() => {
    if (!objetivos) return
    let vivo = true
    const ler = () => { objetivos.ler(obra.pasta).then((o) => { if (vivo) setObjetivo(o) }, () => undefined) }
    ler()
    const id = sondagemMs ? setInterval(ler, Math.max(sondagemMs, 10_000)) : undefined
    return () => { vivo = false; if (id) clearInterval(id) }
  }, [objetivos, obra.pasta, sondagemMs])
  const [prontasLista, setProntasLista] = useState<Array<{ id: string; titulo: string }>>([])
  useEffect(() => {
    if (!listaMudancas) return
    let vivo = true
    const ler = () => { listaMudancas(obra.pasta).then((l) => { if (vivo) setProntasLista(l.filter((x) => x.estado === 'pronto').map((x) => ({ id: x.id, titulo: x.titulo }))) }, () => undefined) }
    ler()
    const id = sondagemMs ? setInterval(ler, Math.max(sondagemMs, 10_000)) : undefined
    return () => { vivo = false; if (id) clearInterval(id) }
  }, [listaMudancas, obra.pasta, sondagemMs])
  const [semEscolha, setSemEscolha] = useState(false)
  // Luiz, 11/12/2026 20h24: quem já usa a nuvem e ainda não respondeu vê "A nuvem agora também coloca no ar" (uma vez só).
  const [perguntarNoAr, setPerguntarNoAr] = useState(false)
  useEffect(() => {
    let vivo = true
    if (nuvem) nuvem.config().then((c) => { if (!vivo) return; if (onLigarNuvem) setSemEscolha(c.escolha !== 'nuvem') /* Luiz, 18/12/2026: quem ficou só no computador também liga depois */; setPerguntarNoAr(!!nuvem.liberarNoAr && c.ligada && !c.noarPerguntado); setCfgNuvem({ ligada: c.ligada, claude: c.claudeAutorizado, chaves: !!c.noar }) }, () => undefined)
    // M156: o app do GitHub pode não estar liberado (ou não dar para saber agora): a confirmação só marca o que está pronto.
    if (nuvem) nuvem.app().then((a) => { if (vivo) setGithubOk(a ? a.app_instalado : null) }, () => undefined)
    return () => { vivo = false }
  }, [nuvem, onLigarNuvem])
  const nuvemLigada = !!cfgNuvem?.ligada && !nv?.pausada
  const fecharConfirmacao = () => { fecharConfirmacaoDaNuvem(); setConfirmarNuvem(false) }
  const trocarJeito = (j: JeitoDeTrabalhar) => { if (nuvem?.jeito) void nuvem.jeito(j).then(lerNuvem, () => undefined) }
  // 18/12/2026: a chave computador ↔ nuvem do topo. Obra ligada: liga e desliga com um toque. Nunca escolheu a nuvem (ou ficou só no
  // computador): abre os passos de ligar. Escolheu, mas esta obra não ligou: tenta ligar agora.
  const chaveNuvem = () => {
    if (nv) { trocarJeito(nv.pausada ? 'nuvem' : 'computador'); return }
    if (semEscolha && onLigarNuvem) { onLigarNuvem(); return }
    if (nuvem?.ligarAgora) void nuvem.ligarAgora(obra.pasta).then(lerNuvem, () => undefined)
  }
  const [melh, setMelh] = useState<EstadoMelhoriaLogin | null>(null)
  useEffect(() => {
    let vivo = true
    if (melhoria) melhoria.login(obra.pasta).then((m) => { if (vivo) setMelh(m) }, () => undefined)
    return () => { vivo = false }
  }, [melhoria, obra.pasta])
  const [modo, setModo] = useState<ModoObra | null>(null)
  const [modoLido, setModoLido] = useState(false)
  const [erro, setErro] = useState('')
  const [aviso, setAviso] = useState('')
  const [dispensada, setDispensada] = useState<Situacao | null>(null)
  const [diarioAberto, setDiarioAberto] = useState(false)
  const [andares, setAndares] = useState(false)
  // Luiz (29/12/2026 16h11, protótipo aprovado): o que a obra precisa vira um alerta no canto do canteiro; o conteúdo abre numa gaveta.
  const [avisosAberta, setAvisosAberta] = useState(false)
  const [avisoLigacao, setAvisoLigacao] = useState(false)
  const alertaRef = useRef<HTMLButtonElement>(null)
  // O projeto da obra (05/12/2026): o dono vê se quiser. Lido junto com o estado, até ficar escrito.
  const [projeto, setProjeto] = useState<ProjetoDaObra | null>(null)
  const [verProjeto, setVerProjeto] = useState(false)
  const liberada = useRef<number | null>(null)
  const palcoRef = useRef<HTMLElement | null>(null)
  // M50: o protótipo foi desenhado num palco de ~1136 × 794. Em telas menores (notebook com zoom do Windows) os cartões encolhem na
  // mesma proporção, para o prédio continuar sendo o centro da tela.
  useEffect(() => {
    const el = palcoRef.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(() => { const r = el.getBoundingClientRect(); if (!r.width || !r.height) return; el.style.setProperty('--k', String(Math.max(0.6, Math.min(1, r.width / 1136, r.height / 794)).toFixed(3))) })
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const lerProjeto = useCallback(() => { if (painel.projeto) painel.projeto(obra.pasta).then((p) => setProjeto((antes) => (antes?.estado === 'escrito' && p?.estado === 'escrito' ? antes : p)), () => undefined) }, [painel, obra.pasta])
  const atualizar = useCallback(async () => {
    try { setEstado(await painel.ler(obra.pasta)) } catch (x) { setErro(recadoDoErroPainel(x)) }
    lerProjeto()
  }, [painel, obra.pasta, lerProjeto])

  useEffect(() => {
    let vivo = true
    painel.ler(obra.pasta).then((e) => { if (vivo) setEstado(e) }, (x) => { if (vivo) setErro(recadoDoErroPainel(x)) })
    lerProjeto()
    modos.ler(obra.pasta).then((m) => { if (vivo) { setModo(m); setModoLido(true) } }, () => { if (vivo) setModoLido(true) })
    if (!sondagemMs) return () => { vivo = false }
    const id = setInterval(() => { void atualizar() }, sondagemMs)
    return () => { vivo = false; clearInterval(id) }
  }, [painel, modos, obra.pasta, sondagemMs, atualizar])

  // Sem modo guardado o painel não adivinha: trata como passo a passo (nada segue sem o OK) e pede a escolha.
  const modoEfetivo: ModoObra = modo ?? 'passo-a-passo'
  const sit: Situacao | null = estado ? situacaoDaObra(modoEfetivo, estado) : null

  // AUTOMÁTICO: o fim de etapa não pede nada. O painel libera a próxima sozinho (as únicas paradas são as reais).
  const etapaPronta = estado?.etapaPronta ?? null
  useEffect(() => {
    if (!modoLido || modo !== 'automatico' || !etapaPronta || liberada.current === etapaPronta.n) return
    liberada.current = etapaPronta.n
    painel.aprovarEtapa(obra.pasta).then(atualizar, (x) => setErro(recadoDoErroPainel(x)))
  }, [modoLido, modo, etapaPronta, painel, obra.pasta, atualizar])

  const [escolhendo, setEscolhendo] = useState<EstadoFila | null>(null)
  // Eduardo (01/12/2026): a cota acabava muitas vezes porque ele usava o Claude fora do Atlas ao mesmo tempo. Na pausa, o Atlas conta.
  const [vezesCota, setVezesCota] = useState(0)
  const pausaPorCota = sit === 'cota'
  useEffect(() => {
    if (!pausaPorCota || !painel.diario) return
    let vivo = true
    painel.diario(obra.pasta).then((l) => { if (vivo) setVezesCota(vezesQueACotaAcabou(l, new Date())) }, () => {})
    return () => { vivo = false }
  }, [pausaPorCota, painel, obra.pasta])
  const agir = async (fn: () => Promise<void>) => {
    setErro('')
    try { await fn(); await atualizar() } catch (x) {
      // M54 (Guilherme, 25/11/2026: "Tentar agora" respondia "Não consegui" porque outra obra trabalhava): oferece a escolha.
      if (x instanceof Error && x.message === 'ja-rodando' && filaObras?.fila) {
        const f = await filaObras.fila().catch(() => null)
        if (f && f.trabalhando.some((t) => t.pasta !== obra.pasta)) { setEscolhendo(f); return }
      }
      setErro(recadoDoErroPainel(x))
    }
  }

  const trocarModo = async (novo: ModoObra) => {
    if (novo === modo) return
    setErro('')
    setAviso('')
    try {
      await modos.gravar(obra.pasta, novo)
      await painel.aplicarModo(obra.pasta, novo)
      setModo(novo)
      setAviso(novo === 'automatico' ? 'Pronto: a obra segue sozinha daqui para frente.' : 'Pronto: ao fim de cada etapa o Atlas para e espera o seu OK.')
    } catch (x) { setErro(recadoDoErroPainel(x)) }
  }

  // O cliente só "volta ao painel" enquanto a parada dura; mudou a situação, a tela dedicada vale de novo.
  if (dispensada && sit !== dispensada) setDispensada(null)

  if (sit === 'cota' && cota && dispensada !== 'cota') {
    return <Pausa pasta={obra.pasta} cota={cota} vezesNaSemana={vezesCota} onVoltar={() => setDispensada('cota')} onRetomou={() => { void atualizar() }} onVerMax={onVerMax} sondagemMs={sondagemMs} />
  }

  if (sit === 'precisa-de-voce' && ocorrencias && dispensada !== 'precisa-de-voce') {
    // Luiz (25/12/2026 10h53): a tela de parada fica DENTRO da obra, com o título e as abas (Usar o sistema etc.).
    return <div className="at-pn at-pn--parada">
      <div className="at-pn__topo">
        <div className="at-pn__titulo">
          {onCanteiro
            ? <button type="button" className="at-pn__voltar" onClick={onCanteiro}><Icone nome="seta-esquerda" tamanho={12} />Canteiro de obras</button>
            : <span className="at-pn__rotulo">OBRA</span>}
          <h1><span className="at-pn__nome">{obra.nome}</span></h1>
        </div>
        {abas}
      </div>
      <Ocorrencia sistema={sistema} pasta={obra.pasta} ocorrencias={ocorrencias} navegador={navegador} onResolvida={() => { void atualizar() }} onAdiada={() => { setDispensada('precisa-de-voce'); void atualizar() }} onPedirAjuda={onPedirAjuda} ajudaAberta prontas={prontasLista} onVerMudancas={onPedirMudanca} enviarArquivo={arquivos ? async () => { const a = await arquivos.escolher('documento'); if (!a) return null; return (await arquivos.guardar(obra.pasta, 'arquivos', a.token)).nome } : undefined} />
    </div>
  }

  const concluida = sit === 'concluida'
  const travaAtiva = !concluida ? estado?.trava ?? null : null
  const fichaAtiva = travaAtiva ? fichaDaTrava(travaAtiva) : null
  // Luiz, 08/12/2026 (FIO): etapas originais prontas e só faltando consertos (Pós-obra / Correção pela Ajuda), que precisam do
  // sistema no ar para testar. Sem publicar, uma esperava a outra para sempre. Só antes da 1ª publicação (depois há "Publicar agora").
  const faltaSoConserto = !concluida && !!estado?.etapas.length && estado.etapas.every((e) => e.pct >= 100 || /^(Pós-obra|Correção pela Ajuda)\b/i.test(e.nome)) && estado.etapas.some((e) => e.pct < 100)
  const soConserto = faltaSoConserto && !onPublicarAgora
  // Luiz, 09/12/2026 (FIO no ar e no celular, mas aparecia "Trabalhando · 95,31%"): já publicado e só conferindo consertos.
  const noAr = faltaSoConserto && !!onPublicarAgora
  const consertos = noAr ? estado!.etapas.filter((e) => e.pct < 100).length : 0
  const pct = estado?.pct ?? 0
  const pctTxt = textoAvanco(concluida ? 100 : pct)
  const momento: MomentoObra | null = estado && sit ? momentoDaObra(estado, sit) : null
  // Luiz (24/12/2026 19h29, FIO): o topo e o cartão do lado falam da mesma coisa. "Está conferindo" só com a equipe trabalhando.
  const nConsertos = consertos === 1 ? '1 conserto' : `${consertos} consertos`
  const conferindoAgora = momento?.nivel === 'trabalhando'
  const fraseConserto = conferindoAgora
    ? `O Atlas está conferindo ${nConsertos} no sistema no ar. Quando terminar, a obra vai a 100%. Você já pode usar o sistema.`
    : momento?.nivel === 'precisa' || momento?.nivel === 'defeito'
      ? `Falta conferir ${nConsertos}, e ${consertos === 1 ? 'ele precisa' : 'eles precisam'} de você (toque no aviso, embaixo à esquerda). Você já pode usar o sistema.`
      : momento?.rotulo === 'NINGUÉM TRABALHANDO'
        ? `Falta conferir ${nConsertos}. A equipe não está trabalhando nele agora: o Atlas religa sozinho (toque no aviso, embaixo à esquerda). Você já pode usar o sistema.`
        : `Falta conferir ${nConsertos}. A equipe não está trabalhando nele agora (o motivo está no aviso, embaixo à esquerda). Você já pode usar o sistema.`
  // O agente de sucesso ocupa o lugar das faixas verdes: "no ar" não é "funcionando" enquanto o dono não testar.
  const caminho = objetivos && objetivo && estado && sit && momento ? caminhoDaObra({ estado, sit, momento, noAr: !!onPublicarAgora, pedidos: pedidosObra, prontas: prontasLista, objetivo }) : null
  const irPara = (a: 'no-ar' | 'publicar' | 'pedidos') => (a === 'no-ar' ? onPublicar : a === 'publicar' ? onPublicarAgora : onPedirMudanca)?.()
  const fazer = (a: AcaoObra) => {
    switch (a) {
      case 'tentar': return agir(() => painel.continuar(obra.pasta))
      case 'continuar': return agir(() => painel.continuar(obra.pasta))
      case 'planos': return onVerMax?.()
      case 'esperar': return setAviso('Combinado: a obra volta sozinha. O Atlas avisa quando voltar.')
      case 'ajuda': return onPedirAjuda?.()
      case 'resolver': return momento?.claude === 'publicar' ? (onPublicarAgora ?? onPublicar)?.() : onPedirAjuda?.({ pedido: PEDIDO_RESOLVER, ...(momento?.fala ? { erro: momento.fala } : {}) })
      case 'explicar': return onPedirAjuda?.({ pedido: PEDIDO_EXPLICAR, ...(momento?.fala ? { erro: momento.fala } : {}) })
      case 'contas': return onLigarContas?.()
      case 'diario': return setDiarioAberto(true)
      case 'ok': return agir(() => painel.aprovarEtapa(obra.pasta))
      case 'teste': return agir(() => painel.abrirTeste(obra.pasta))
      case 'publicar': return (onPublicarAgora ?? onPublicar)?.()
      case 'pausar': return agir(() => painel.pausar(obra.pasta))
    }
  }
  const revAgir = async (f: () => Promise<unknown>) => {
    setRevIndo(true); setRevErro('')
    try { await f(); await rev.ler() } catch (x) { setRevErro(recadoDoErroPainel(x)) } finally { setRevIndo(false) }
  }
  const comMomento = !!momento && momento.nivel !== 'pronta' && momento.nivel !== 'trabalhando'
  const semModo = modoLido && !modo && !concluida
  const temAviso = comMomento || semModo || (!!revisao && !!rev.estado?.convite) || (!!nuvem?.ligacao && !concluida && avisoLigacao) || (!!nuvem && perguntarNoAr)
    || (!!nuvem && nuvemLigada && confirmarNuvem && !!cfgNuvem) || (!nv && semEscolha && !!onLigarNuvem) || (!!melhoria && !!onAplicarMelhoria && !!melh?.mostrar && !!melh.texto)
  // Resolvido o que havia, a gaveta fecha; o próximo aviso espera o toque da pessoa.
  if (!temAviso && avisosAberta) setAvisosAberta(false)
  const fecharAvisos = () => { setAvisosAberta(false); alertaRef.current?.focus({ preventScroll: true }) }
  const tomAlerta = comMomento ? momento.nivel : semModo ? 'precisa' : 'convite'
  const textoAlerta = comMomento ? (momento.opcoes ? 'A obra espera a sua escolha' : momento.titulo) : semModo ? 'A obra espera o seu OK' : 'O Atlas tem uma sugestão'
  const pendencia = momento?.nivel === 'precisa' || momento?.nivel === 'defeito' || sit === 'precisa-de-voce' || sit === 'billing' ? 'tem uma pendência sua' : sit === 'espera-ok' ? 'esperando o seu OK' : 'nenhuma pendência sua'

  return (
    <div className="at-pn">
      <div className="at-pn__topo">
        <div className="at-pn__titulo">
          {onCanteiro
            ? <button type="button" className="at-pn__voltar" onClick={onCanteiro}><Icone nome="seta-esquerda" tamanho={12} />Canteiro de obras</button>
            : <span className="at-pn__rotulo">OBRA 1 DE 1</span>}
          <h1><span className="at-pn__nome">{obra.nome}</span>{nuvemLigada && nv && <SeloNuvem />}{travaAtiva && travas && !fichaAtiva?.precisaDeVoce && (travaVista || fichaAtiva?.resolvido) && <SeloTrava trava={travaAtiva} onAbrir={() => setTravaAberta(true)} />}</h1>
        </div>
        {abas}
        {/* 18/12/2026: a situação já aparece por cima do canteiro; aqui fica só para leitor de tela. */}
        {momento && noAr && momento.nivel === 'trabalhando' && <span className="at-pn__sr" role="status" aria-label="Situação da obra: No ar · funcionando">● No ar · funcionando</span>}
        {momento && !(noAr && momento.nivel === 'trabalhando') && <span className="at-pn__sr" role="status" aria-label={`Situação da obra: ${momento.selo}`}>● {momento.selo}{momento.nivel !== 'pronta' ? ` · ${pctTxt}%` : ''}</span>}
        <BarraObra
          pausa={sit === 'andando' || sit === 'espera-ok' ? 'pausar' : sit === 'pausada' ? 'continuar' : null}
          onPausa={() => { void fazer(sit === 'pausada' ? 'continuar' : 'pausar') }}
          onDiario={() => setDiarioAberto(true)}
          onCronograma={onVerCronograma}
          onGasto={onVerDesempenho}
          teste={estado?.temTeste ? { nome: concluida ? 'Ver como ficou' : 'Ver como está ficando', on: () => { void agir(() => painel.abrirTeste(obra.pasta)) } } : null}
          onPedirMudanca={onPedirMudanca}
          pedidosAndando={pedidosObra.filter((x) => x.status === 'em-andamento').length}
          revisao={revisao && rev.estado ? { resumo: resumoRevisao(rev.estado), on: () => setRevAberta(true) } : null}
          onPublicarAgora={onPublicarAgora}
          onContas={onLigarContas && !concluida ? onLigarContas : undefined}
          modo={{ valor: modo, lido: modoLido, on: (m) => { void trocarModo(m) } }}
          nuvem={nuvem ? { ligada: !!nv && !nv.pausada, agora: ondeAgora(nv), minutos: nv?.minutos && !nv.pausada ? `Minutos grátis do GitHub: ${textoMinutos(nv.minutos)}` : undefined, on: chaveNuvem } : null}
        />
      </div>

      {contaVoltou && contaVoltou.servicos.length > 0 && (
        <div className="at-pn__voltou" role="status">
          <span className="at-pn__voltou-ic" aria-hidden="true">✓</span>
          <div>
            <b>{contaVoltou.servicos.join(' e ')} ligado de novo.{contaVoltou.continuou ? ' A obra continuou sozinha.' : ''}</b>
            <span>{contaVoltou.continuou ? 'O aviso e a pergunta que dependiam dele foram fechados. Não precisa fazer mais nada.' : 'O aviso foi fechado. A obra está pausada por você: toque em Continuar quando quiser.'}</span>
          </div>
          {onFecharContaVoltou && <button type="button" className="at-pn__voltou-ok" onClick={onFecharContaVoltou}>Entendi</button>}
        </div>
      )}


      {erro && <p className="at-pn__erro" role="alert">{erro}</p>}
      {erro && onPedirAjuda && <button type="button" className="at-pn__destravar" onClick={() => onPedirAjuda()}>Pedir ao Atlas para destravar</button>}
      {!estado && !erro && <p role="status">O Atlas está olhando a obra…</p>}

      {/* Luiz (25/12/2026 17h42): o cartão grande só para a trava que precisa de você; a outra é uma faixa e depois um selo. */}
      {travaAtiva && travas && (fichaAtiva?.precisaDeVoce
        ? <FichaTrava key={`${travaAtiva.tipo}-${travaAtiva.id}`} pasta={obra.pasta} trava={travaAtiva} ponte={travas} navegador={navegador} onLigarContas={onLigarContas} />
        : !travaVista && !fichaAtiva?.resolvido && <FaixaTrava trava={travaAtiva} onEntendi={marcarTravaVista} onDetalhes={() => setTravaAberta(true)} />)}
      {travaAberta && travaAtiva && travas && <GavetaTrava servico={travaAtiva.servico} onFechar={() => setTravaAberta(false)}><FichaTrava key={`g-${travaAtiva.tipo}-${travaAtiva.id}`} pasta={obra.pasta} trava={travaAtiva} ponte={travas} navegador={navegador} onLigarContas={onLigarContas} /></GavetaTrava>}

      {caminho && objetivos && objetivo && (
        <SucessoDaObra key={obra.pasta} caminho={caminho} objetivo={objetivo} onIr={irPara} abrirSistema={sistema?.abrir}
          onGravar={async (t) => setObjetivo(await objetivos.gravar(obra.pasta, t))} onProvar={async (s) => setObjetivo(await objetivos.provar(obra.pasta, s))}
          onNaoFuncionou={onPedirAjuda ? () => onPedirAjuda({ pedido: `Testei o sistema no ar e ainda não funcionou. O que ele precisa fazer: ${textoDaObra(objetivo.texto, 300)}. Descubra o motivo e me diga o próximo passo.` }) : undefined}
          onExplicar={onPedirAjuda ? () => onPedirAjuda({ pedido: `Me explique este passo, como para quem nunca fez: ${caminho.titulo}.` }) : undefined} />
      )}
      {!caminho && soConserto && onPublicar && (
        <div className="at-pn__pronta" role="status">
          <span className="at-pn__pronta-bola"><Icone nome="check" tamanho={24} /></span>
          <div className="at-pn__pronta-txt"><b>As etapas da obra estão prontas. Os consertos que faltam são testados com o sistema no ar.</b><span>Publique agora: depois que ele estiver no ar, a obra termina os consertos e testa de verdade.</span></div>
          <Botao className="at-pn__publicar" onClick={onPublicar}>Publicar o sistema →</Botao>
        </div>
      )}
      {!caminho && noAr && (
        <div className="at-pn__pronta" role="status">
          <span className="at-pn__pronta-bola"><Icone nome="check" tamanho={24} /></span>
          <div className="at-pn__pronta-txt"><b>O {obra.nome} está no ar.</b><span>{fraseConserto}</span></div>
        </div>
      )}
      {!caminho && concluida && onPublicarAgora && (
        <div className="at-pn__pronta" role="status">
          <span className="at-pn__pronta-bola"><Icone nome="check" tamanho={24} /></span>
          <div className="at-pn__pronta-txt"><b>O {obra.nome} está pronto e no ar.</b><span>Quer mudar algo? Toque em Pedidos: o Atlas mostra como vai ficar antes de mexer.</span></div>
        </div>
      )}
      {!caminho && concluida && !onPublicarAgora && (
        <div className="at-pn__pronta" role="status">
          <span className="at-pn__pronta-bola"><Icone nome="check" tamanho={24} /></span>
          <div className="at-pn__pronta-txt"><b>Obra pronta! Falta só escolher onde o seu sistema vai morar.</b><span>Endereço grátis, domínio próprio, app no celular ou nas lojas. Você escolhe no próximo passo.</span></div>
          <Botao className="at-pn__publicar" onClick={onPublicar}>Publicar o sistema →</Botao>
        </div>
      )}

      {/* Luiz, 18/12/2026 12h13–12h24 (protótipo aprovado): sai a coluna da direita e o canteiro ocupa a tela até embaixo. O que
          precisa do dono é um alerta embaixo à esquerda, que abre a gaveta; "Agora na obra" fica no mesmo canto; o diário ocupa a altura
          toda, à direita (Luiz, 29/12/2026 16h11). As ações moram na barra do topo. */}
      {/* M43 (PalcoObra aprovado em 24/11/2026): o prédio é o palco; os números flutuam por cima dele. */}
      <section className="at-pn__palco at-pn__palco--cheio" aria-label="Palco da obra" ref={palcoRef}>
        <Canteiro3D endereco={painel.enderecoCanteiro(obra.pasta)} pct={pct} balao={null} />
        <section className="at-pn__hud at-pn__hud--esq" aria-label="Avanço da obra">
          {momento && <span className={`at-pn__hud-rot at-pn__hud-rot--${momento.nivel}`}>{momento.nivel === 'trabalhando' && <span className="at-pn__faixa-pulso" aria-hidden="true" />}{momento.selo.toLocaleUpperCase('pt-BR')}{momento.sinal ? ` · ${momento.sinal.toLocaleUpperCase('pt-BR')}` : ''}</span>}
          <span className="at-pn__hud-pct">{caminho && onPublicarAgora && (noAr || concluida) ? (caminho.tom === 'funcionando' ? 'Funcionando' : 'Falta provar') : noAr ? 'No ar' : `${pctTxt}%`}</span>
          {/* M50: como no protótipo, só a etapa (sem a contagem de tarefas e sem barra: o % já diz o avanço). */}
          <span className="at-pn__hud-sub" title={estado ? `${concluida ? estado.tarefas : estado.feitas} de ${estado.tarefas} tarefas` : undefined}>{noAr ? (conferindoAgora ? `Conferindo ${nConsertos} no sistema no ar` : `Falta conferir ${nConsertos}`) : estado?.etapa ? `Etapa M${estado.etapa.n} de ${estado.etapas.length} · ${estado.etapa.nome}` : concluida ? 'Todas as etapas prontas' : ''}</span>
          {estado && estado.etapas.length > 0 && (
            <button type="button" className="at-pn__chip-andares" aria-haspopup="dialog" onClick={() => setAndares(true)}>
              <Icone nome="obra" tamanho={16} />Andares · {estado.etapas.filter((e) => e.total > 0 && e.feitas === e.total).length} de {estado.etapas.length} prontos
            </button>
          )}
          {projeto?.estado === 'escrevendo' && <span className="at-pn__chip-projeto at-pn__chip-projeto--escrevendo" role="status"><span className="at-pn__faixa-pulso" aria-hidden="true" />Escrevendo o projeto da obra…</span>}
          {projeto?.estado === 'escrito' && (
            <button type="button" className="at-pn__chip-andares at-pn__chip-projeto" aria-haspopup="dialog" aria-label={`Ver o projeto da obra: ${plural(projeto.dados, 'tipo de dado', 'tipos de dado')} e ${plural(projeto.regras, 'regra', 'regras')}`} onClick={() => setVerProjeto(true)}>
              <Icone nome="livro" tamanho={16} />Projeto · {plural(projeto.regras, 'regra', 'regras')}
            </button>
          )}
          <section className="at-pn__prazo" aria-label="Prazo da obra">
            <span className="at-pn__mini">TÉRMINO ESPERADO</span>
            <b>{prazoPedido?.previsao ?? estado?.previsao ?? (concluida ? 'Pronta' : estado?.etapas.length ? previsaoDoPlano(estado.etapas.length, plano) : 'Calculando…')}</b>
            <span className="at-pn__hud-sub">{prazoPedido ? `faltam ${prazoPedido.restante} de trabalho` : estado?.restante ? `faltam ${estado.restante} de trabalho` : concluida ? 'Nada falta' : estado?.etapas.length ? 'previsão do plano · fica exata depois da 1ª etapa' : 'aparece depois do 1º avanço medido'}</span>
          </section>
        </section>


        <div className="at-pn__pe">
          {aviso && <span className="at-pn__aviso-modo" role="status">{aviso}</span>}
          {nv?.devolvendo && <span className="at-pn__aviso-modo" role="status">A nuvem termina a etapa que estava fazendo, guarda no GitHub e entrega a obra para este computador. Leva no máximo 10 minutos.</span>}
          {momento?.nivel === 'trabalhando' && (
            <section className="at-pn__agora" role="status" aria-label="O que está acontecendo agora">
              <span className="at-pn__faixa-pulso" aria-hidden="true" />
              <span><span className="at-pn__mini at-pn__agora-rot">AGORA NA OBRA</span><b>{momento.titulo}</b></span>
            </section>
          )}
          {temAviso && (
            <button type="button" ref={alertaRef} className={`at-pn__alerta at-pn__alerta--${tomAlerta}`} aria-haspopup="dialog" aria-expanded={avisosAberta} onClick={() => setAvisosAberta(true)}>
              <span className="at-pn__alerta-bola" aria-hidden="true"><Icone nome={tomAlerta === 'convite' ? 'brilho' : tomAlerta === 'esperando' || tomAlerta === 'pausada' ? 'relogio' : 'alerta'} tamanho={20} /></span>
              <span><b>{textoAlerta}</b><small>Toque para ver</small></span>
            </button>
          )}
        </div>

        <section className="at-pn__vidro" aria-label="Diário da obra">
          <span className="at-pn__vidro-cab"><span className="at-pn__mini">DIÁRIO DA OBRA · AO VIVO</span><span className="at-pn__vidro-ponto" aria-hidden="true" /></span>
          {(estado?.diario ?? []).length === 0
            ? <span className="at-pn__diario-vazio">O diário começa quando a obra der o primeiro passo.</span>
            : <span className="at-pn__vidro-lista">{[...(estado?.diario ?? [])].reverse().map((l, i) => <span key={`${l.em}-${i}`} className="at-pn__diario-linha"><span className="at-pn__diario-hora">{horaDe(l.em)}</span>{l.texto}</span>)}</span>}
        </section>
      </section>

      {/* Sempre montada (o que a pessoa já abriu ou enviou não se perde); fechada, o CSS a tira da tela, do teclado e do leitor de tela. */}
      <div className={`at-pn__gaveta-fundo at-pn__gaveta-avisos${avisosAberta ? '' : ' at-pn__gaveta-avisos--fechada'}`} onClick={fecharAvisos} onKeyDown={(e) => { if (e.key === 'Escape') fecharAvisos() }}>
        <div className="at-pn__gaveta at-pn__gaveta--avisos" {...(avisosAberta ? { role: 'dialog', 'aria-modal': true, 'aria-label': 'O que a obra precisa' } : {})} onClick={(e) => e.stopPropagation()}>
          <div className="at-pn__gaveta-cab">
            <span className="at-pn__rotulo">AVISOS DA OBRA</span>
            {avisosAberta && <button type="button" className="at-pn__gaveta-x" aria-label="Fechar os avisos" autoFocus onClick={fecharAvisos}><Icone nome="x" tamanho={18} /></button>}
          </div>
          <aside className="at-pn__avisos" aria-label="Situação e ações da obra">
            {semModo && (
              <section className="at-pn__precisa" aria-label="Precisa de você">
                <span className="at-pn__precisa-cab"><Icone nome="alerta" tamanho={18} /><b>Precisa de você</b></span>
                <span>A obra espera o seu OK a cada etapa porque você ainda não escolheu o modo. Quer que ela siga sozinha?</span>
                <span className="at-pn__precisa-acoes">
                  <Botao className="at-pn__btn" onClick={() => void trocarModo('automatico')}>Seguir sozinha</Botao>
                  <Botao variante="secundario" className="at-pn__btn" onClick={() => void trocarModo('passo-a-passo')}>Eu aprovo cada etapa</Botao>
                </span>
              </section>
            )}
            {comMomento && (
              <FaixaDoMomento m={momento} fazer={(a) => { setAvisosAberta(false); return fazer(a) }} semAcoes={sit === 'pausada'} pode={{ planos: !!onVerMax, ajuda: !!onPedirAjuda, contas: !!onLigarContas, publicar: !!(onPublicarAgora ?? onPublicar), pausar: false }} recentes={[]} escolher={painel.decidir ? (r) => { setAvisosAberta(false); void agir(() => painel.decidir!(obra.pasta, r)); if (r === 'Fiz, mas deu erro' && onPedirAjuda) onPedirAjuda(momento?.fala ? { erro: momento.fala } : {}) } : undefined} enviarArquivo={arquivos ? async () => { const a = await arquivos.escolher('documento'); if (!a) return null; return (await arquivos.guardar(obra.pasta, 'arquivos', a.token)).nome } : undefined} />
            )}
            {revisao && rev.estado?.convite && <ConviteRevisao indo={revIndo} onFazer={() => { void revAgir(() => revisao.iniciar(obra.pasta)); setRevAberta(true) }} onAgoraNao={() => void revAgir(() => revisao.dispensar(obra.pasta))} />}
            {nuvem?.ligacao && !concluida && <AvisoNuvemObra nuvem={nuvem} pasta={obra.pasta} nome={obra.nome} onMostra={setAvisoLigacao} />}
            {nuvem && perguntarNoAr && <AvisoNoArNuvem nuvem={nuvem} onFechar={() => setPerguntarNoAr(false)} />}
            {nuvem && nuvemLigada && confirmarNuvem && cfgNuvem && (
              <ConfirmacaoNuvem claude={cfgNuvem.claude} github={githubOk} chaves={cfgNuvem.chaves} onde={nv} pausada={sit === 'pausada'} onEntendi={fecharConfirmacao}
                onContinuar={() => { void agir(() => painel.continuar(obra.pasta)) }} onLiberarGithub={() => { void nuvem.instalarApp() }} />
            )}
            {!nv && semEscolha && onLigarNuvem && (
              <section className="at-rg__convite" aria-label="Trabalhar com o computador desligado">
                {/* Luiz, 16/12/2026 10h48: a nuvem é o padrão do Atlas. O cartão diz o que falta para ligar, não oferece uma novidade. */}
                <span className="at-rg__cab"><span className="at-pn__acao-bola"><Icone nome="nuvem" tamanho={17} /></span><span><b>A obra ainda para quando o computador desliga</b><small>Falta ligar a nuvem, o jeito padrão do Atlas.</small></span></span>
                <span>Ligada, a obra segue na nuvem do seu GitHub quando o computador desliga, e você manda pelo celular. São 2 autorizações, cerca de 1 minuto.</span>
                <Botao className="at-pn__btn" onClick={onLigarNuvem}>Ligar agora (1 minuto)</Botao>
              </section>
            )}
            {melhoria && onAplicarMelhoria && melh?.mostrar && melh.texto && (
              <CartaoMelhoriaLogin onAplicar={() => onAplicarMelhoria(melh.texto!)} onAgoraNao={() => { setMelh(null); void melhoria.dispensarLogin(obra.pasta).catch(() => undefined) }} />
            )}
          </aside>
          <span className="at-pn__gaveta-nota">Pode fechar e decidir depois. O aviso continua no canteiro.</span>
        </div>
      </div>

      {verProjeto && projeto?.estado === 'escrito' && <GavetaProjeto projeto={projeto} onFechar={() => setVerProjeto(false)} onPedirAjuda={onPedirAjuda ? () => { setVerProjeto(false); onPedirAjuda() } : undefined} />}
      {andares && estado && <GavetaAndares etapas={estado.etapas} onFechar={() => setAndares(false)} onVerCronograma={onVerCronograma ? () => { setAndares(false); onVerCronograma() } : undefined} />}
      {revAberta && revisao && rev.estado && <GavetaRevisao estado={rev.estado} indo={revIndo} erro={revErro} onFechar={() => setRevAberta(false)} onFazer={() => void revAgir(() => revisao.iniciar(obra.pasta))} onConsertar={(ids) => void revAgir(() => revisao.consertar(obra.pasta, ids))} />}
      {diarioAberto && <DiarioCompleto pasta={obra.pasta} painel={painel} recentes={estado?.diario ?? []} onFechar={() => setDiarioAberto(false)} />}

      {escolhendo && filaObras?.mudarVez && (() => {
        const outra = escolhendo.trabalhando.find((t) => t.pasta !== obra.pasta)!
        return <EscolherComeco nova={obra.nome} atual={outra} novaH={estado?.restanteMin != null ? estado.restanteMin / 60 : null} plano={plano} textoCancelar="Deixar como está"
          onCancelar={() => setEscolhendo(null)}
          onEscolher={(c) => { setEscolhendo(null); void agir(() => filaObras.mudarVez!(obra.pasta, c)) }} />
      })()}
      <div className="at-pn__rodape"><span className="at-pn__ponto" />Salvo a cada passo · pode desligar o computador quando quiser · {pendencia}</div>
    </div>
  )
}

/** O que a chave computador ↔ nuvem diz, no hover, sobre onde a obra trabalha agora. */
function ondeAgora(n: NuvemDaObra | null): string {
  if (!n) return 'Agora: esta obra trabalha só neste computador.'
  if (n.pausada) return 'Agora: a nuvem está desligada nesta obra.'
  if (n.devolvendo) return 'Agora: voltando da nuvem para este computador.'
  if (n.com === 'nuvem') return 'Agora: trabalhando na nuvem do seu GitHub.'
  if (n.com === 'computador') return 'Agora: trabalhando neste computador.'
  return 'Agora: ninguém trabalhando; a obra continua de onde parou.'
}

/** Luiz, 09/12/2026 (opção C): o que vai para o Claude ao tocar em "Resolver agora" / "Me explica". */
export const PEDIDO_RESOLVER = 'Ache a causa deste problema e resolva.'
export const PEDIDO_EXPLICAR = 'Me explica o que aconteceu, de um jeito simples.'
const NOME_ACAO: Record<AcaoObra, string> = { resolver: 'Resolver agora', explicar: 'Me explica', tentar: 'Tentar agora', continuar: 'Continuar obra', pausar: 'Pausar obra', planos: 'Ver planos do Claude', esperar: 'Esperar, volta sozinha', ajuda: 'Chamar o Claude', contas: 'Ligar a conta', diario: 'Ver o diário completo', ok: 'Pode seguir', teste: 'Ver versão de teste', publicar: 'Publicar agora ↑' }

/** M41: a faixa do momento. Sempre uma frase do que está acontecendo e pelo menos uma ação (a obra nunca fica no escuro). */
function FaixaDoMomento({ m, fazer, pode, recentes = [], escolher, semAcoes = false, enviarArquivo }: { m: MomentoObra; fazer: (a: AcaoObra) => void; pode: { planos: boolean; ajuda: boolean; contas: boolean; publicar?: boolean; /** Luiz, 15/12/2026: obra andando = dá para pausar daqui. */ pausar?: boolean }; recentes?: LinhaDiario[]; escolher?: (rotulo: string) => void; semAcoes?: boolean; enviarArquivo?: () => Promise<string | null> }) {
  const [recebidos, setRecebidos] = useState<string[]>([])
  const [erroArquivo, setErroArquivo] = useState('')
  const pegarArquivo = async () => {
    if (!enviarArquivo) return
    try {
      const nome = await enviarArquivo()
      if (nome) { setRecebidos((l) => [...l, nome]); setErroArquivo('') }
    } catch (x) {
      const c = x instanceof Error ? x.message : ''
      setErroArquivo(c === 'tipo-nao-aceito' ? 'Esse tipo de arquivo eu não aceito. Mande um zip, planilha, PDF, Word ou texto.'
        : c === 'grande-demais' ? 'Esse arquivo passa de 200 MB. Mande só a parte que a obra precisa.'
          : 'Não consegui pegar esse arquivo. Tente de novo.')
    }
  }
  const alerta = m.nivel === 'precisa' || m.nivel === 'defeito'
  // Luiz, 09/12/2026 ("Depois"): o aviso fecha, mas a obra nunca fica sem botão: vira a faixa "1 coisa esperando você".
  const chave = `${m.titulo}|${m.texto}`
  const [adiado, setAdiado] = useState<string | null>(null)
  const [lerTudo, setLerTudo] = useState(false)
  const [outras, setOutras] = useState(false)
  if (m.claude && pode.ajuda && !semAcoes && adiado === chave) {
    return (
      <section className="at-pn__faixa at-pn__faixa--esperando at-pn__faixa--compacta at-pn__adiado" role="status" aria-label="Coisa esperando você">
        <span className="at-pn__faixa-bola" aria-hidden="true"><Icone nome="brilho" tamanho={22} /></span>
        <div className="at-pn__faixa-txt"><b>1 coisa esperando você</b><span>O Claude viu um problema e sabe resolver. A obra espera por você.</span></div>
        <div className="at-pn__faixa-acoes">
          <Botao className="at-pn__btn" onClick={() => fazer('resolver')}>Resolver agora</Botao>
          <Botao variante="secundario" className="at-pn__btn" onClick={() => setAdiado(null)}>Ver o aviso</Botao>
        </div>
      </section>
    )
  }
  // Luiz, 09/12/2026 (opção C): parada vista pelo Claude: "Resolver agora" primeiro, "Me explica" depois, e o resto (sem repetir).
  const base: AcaoObra[] = m.claude && pode.ajuda ? ['resolver', 'explicar', ...m.acoes.filter((a) => a !== 'ajuda' && a !== 'publicar')] : m.acoes
  // Luiz, 15/12/2026 (protótipo aprovado às 08h13): o Pausar obra mora no cartão, logo antes do diário.
  const acoes = [...base.filter((a) => a !== 'diario'), ...(pode.pausar ? ['pausar' as AcaoObra] : []), 'diario' as AcaoObra].filter((a) => (a === 'planos' ? pode.planos : a === 'ajuda' ? pode.ajuda : a === 'contas' ? pode.contas : a === 'publicar' ? !!pode.publicar : true))
  const nome = (a: AcaoObra) => (a === 'contas' && m.conta ? `Ligar o ${m.conta}` : a === 'ajuda' && m.nivel === 'defeito' ? 'Corrigir com a Ajuda do Atlas' : NOME_ACAO[a])
  // M50 (PalcoObra): sem opções nem conferências, a faixa é UMA linha — a frase à esquerda e os botões à direita.
  const compacta = !(m.opcoes && escolher) && !m.checagens && !m.fala
  // Luiz (22/12/2026, "um problema, um botão"): num aviso, só a primeira ação fica à vista; o resto mora em "Outras opções" (fechado).
  const juntar = ((m.claude && pode.ajuda) || m.nivel === 'defeito') && acoes.length > 1
  const vistas = juntar ? acoes.slice(0, 1) : acoes
  const guardadas = juntar ? acoes.slice(1) : []
  const botaoDe = (a: AcaoObra, i: number) => <Botao key={a} variante={i === 0 && !(m.opcoes && escolher) && a !== 'diario' && a !== 'esperar' && a !== 'pausar' ? undefined : 'secundario'} className="at-pn__btn" onClick={() => fazer(a)}>{nome(a)}</Botao>
  const botoes = !semAcoes && acoes.length > 0 && (
    <div className="at-pn__faixa-acoes">
      {vistas.map(botaoDe)}
      {guardadas.length > 0 && <button type="button" className="at-pn__outras" aria-expanded={outras} onClick={() => setOutras((v) => !v)}>Outras opções</button>}
      {!juntar && m.claude && pode.ajuda && <Botao variante="secundario" className="at-pn__btn" onClick={() => setAdiado(chave)}>Depois</Botao>}
      {acoes.includes('pausar') && m.nivel === 'trabalhando' && <span className="at-pn__faixa-nota">Nada se perde: quando você toca em Continuar obra, ela segue de onde parou.</span>}
      {outras && guardadas.length > 0 && <div className="at-pn__faixa-mais" role="group" aria-label="Outras opções">{guardadas.map((a) => botaoDe(a, 1))}</div>}
    </div>
  )
  const fecharX = !semAcoes && juntar && m.claude && pode.ajuda && <button type="button" className="at-pn__faixa-x" aria-label="Depois" title="Depois" onClick={() => setAdiado(chave)}>×</button>
  return (
    <section className={`at-pn__faixa at-pn__faixa--${m.nivel}${compacta ? ' at-pn__faixa--compacta' : ''}`} role={alerta ? 'alert' : 'status'} aria-label="O que está acontecendo agora">
      {fecharX}
      <span className="at-pn__faixa-bola" aria-hidden="true">{m.nivel === 'trabalhando' ? <span className="at-pn__faixa-pulso" /> : <Icone nome={m.nivel === 'esperando' || m.nivel === 'pausada' ? 'relogio' : 'alerta'} tamanho={22} />}</span>
      <div className="at-pn__faixa-txt">
        <span className="at-pn__faixa-rot">{m.rotulo}</span>
        <b>{m.titulo}</b>
        <span>{m.texto}</span>
        {recentes.length > 0 && <span className="at-pn__faixa-recentes">{recentes.map((l) => `${horaDe(l.em)} ${l.texto}`).join(' · ')}</span>}
        {m.fala && <span className="at-pn__vigia-fala">“{lerTudo && m.falaToda ? m.falaToda : m.fala}”{m.falaToda && <button type="button" className="at-pn__ler" aria-expanded={lerTudo} onClick={() => setLerTudo((x) => !x)}>{lerTudo ? 'Ler menos' : 'Ler tudo'}</button>}</span>}
        {m.nivel === 'precisa' && m.fala && enviarArquivo && (
          <div className="at-pn__arquivo">
            <Botao variante="secundario" className="at-pn__btn" onClick={() => void pegarArquivo()}><Icone nome="clipe" tamanho={16} /> Enviar arquivo</Botao>
            {recebidos.length > 0 && <span role="status">Recebido: {recebidos.join(', ')}. O Atlas usa na obra quando você seguir.</span>}
            {erroArquivo && <span role="alert">{erroArquivo}</span>}
          </div>
        )}
        {m.opcoes && escolher && (
          <div className="at-pn__opcoes" role="group" aria-label="Escolha como seguir">
            {m.opcoes.map((o) => (
              <button key={o.rotulo} type="button" className={`at-pn__opcao${o.recomendada ? ' at-pn__opcao--rec' : ''}`} onClick={() => escolher(o.rotulo)}>
                <span className="at-pn__opcao-topo"><b>{o.rotulo}</b>{o.recomendada && <span className="at-pn__opcao-selo">Recomendado</span>}</span>
                {o.explica && <span className="at-pn__opcao-exp">{o.explica}</span>}
                {(o.tempo || o.consumo) && <span className="at-pn__opcao-est">{o.tempo && <span>Tempo: {o.tempo}</span>}{o.tempo && o.consumo && ' · '}{o.consumo && <span>Consumo: {o.consumo}</span>}</span>}
                <span className="at-pn__opcao-ir">Seguir com esta <Icone nome="seta" tamanho={14} /></span>
              </button>
            ))}
          </div>
        )}
        {m.checagens && (
          <ul className="at-pn__checagens" aria-label="O que o Atlas conferiu">
            {m.checagens.map((c) => (
              <li key={c.nome} data-ok={c.ok ? 'sim' : 'nao'} className={`at-pn__checagem${c.ok ? '' : ' at-pn__checagem--ruim'}`}>
                <Icone nome={c.ok ? 'check' : 'x'} tamanho={14} /><span><b>{c.nome}</b>{!c.ok && c.dica && <em>{c.dica}</em>}</span>
              </li>
            ))}
          </ul>
        )}
        {!compacta && botoes}
      </div>
      {compacta && botoes}
      {m.sinal && <span className="at-pn__faixa-sinal">{m.sinal}</span>}
    </section>
  )
}

const horaDe = (iso: string) => new Date(iso).toLocaleTimeString(localDaTela(), { hour: '2-digit', minute: '2-digit' })
const diaEHora = (iso: string) => { const d = new Date(iso); const hoje = new Date().toDateString() === d.toDateString(); return hoje ? `hoje ${horaDe(iso)}` : `${d.toLocaleDateString(localDaTela(), { day: '2-digit', month: '2-digit' })} ${horaDe(iso)}` }

const FILTROS: { id: string; nome: string; tipos: LinhaDiario['tipo'][] | null }[] = [
  { id: 'tudo', nome: 'Tudo', tipos: null },
  { id: 'paradas', nome: 'Paradas', tipos: ['parada', 'defeito', 'retomada'] },
  { id: 'pedidos', nome: 'Pedidos a você', tipos: ['pedido'] },
  { id: 'entregas', nome: 'Entregas', tipos: ['entrega'] },
]

/** M41: gaveta com o diário completo e filtros. */
function DiarioCompleto({ pasta, painel, recentes, onFechar }: { pasta: string; painel: PontePainel; recentes: LinhaDiario[]; onFechar: () => void }) {
  const [linhas, setLinhas] = useState<LinhaDiario[]>(recentes)
  const [filtro, setFiltro] = useState('tudo')
  useEffect(() => {
    let vivo = true
    if (painel.diario) painel.diario(pasta).then((l) => { if (vivo) setLinhas(l) }, () => {})
    return () => { vivo = false }
  }, [painel, pasta])
  const f = FILTROS.find((x) => x.id === filtro)!
  const vistas = linhas.filter((l) => !f.tipos || f.tipos.includes(l.tipo)).slice().reverse()
  return (
    <div className="at-pn__gaveta-fundo" onClick={onFechar}>
      <aside className="at-pn__gaveta at-pn__gaveta--diario" role="dialog" aria-modal="true" aria-label="Diário completo da obra" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => { if (e.key === 'Escape') onFechar() }}>
        <div className="at-pn__gaveta-cab">
          <span className="at-pn__rotulo">DIÁRIO DA OBRA</span>
          <button type="button" className="at-pn__gaveta-x" aria-label="Fechar o diário" autoFocus onClick={onFechar}><Icone nome="x" tamanho={18} /></button>
        </div>
        <span className="at-pn__texto">Tudo o que aconteceu na obra, em português simples. Senhas e chaves nunca aparecem aqui.</span>
        <div className="at-pn__filtros" role="group" aria-label="Filtrar o diário">
          {FILTROS.map((x) => <button key={x.id} type="button" aria-pressed={filtro === x.id} className={`at-pn__filtro${filtro === x.id ? ' at-pn__filtro--on' : ''}`} onClick={() => setFiltro(x.id)}>{x.nome}</button>)}
        </div>
        {vistas.length === 0
          ? <span className="at-pn__texto">Nada por aqui ainda.</span>
          : <ol className="at-pn__diario-lista at-pn__diario-lista--longa">{vistas.map((l, i) => <li key={`${l.em}-${i}`} className={`at-pn__diario-item at-pn__diario-item--${l.tipo}`}><span className="at-pn__diario-hora">{diaEHora(l.em)}</span><span className="at-pn__diario-bola" aria-hidden="true" /><span>{l.texto}{l.detalhe && <em className="at-pn__diario-detalhe">{l.detalhe}</em>}</span></li>)}</ol>}
      </aside>
    </div>
  )
}

/** M43: a gaveta dos andares. Cada etapa é um andar, de baixo (térreo) para cima: pronto verde, atual piscando, os que faltam apagados. */
const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`

/** O projeto da obra, para quem quiser ver (05/12/2026). Só leitura: para corrigir, o dono fala com o Atlas. */
function GavetaProjeto({ projeto, onFechar, onPedirAjuda }: { projeto: Extract<ProjetoDaObra, { estado: 'escrito' }>; onFechar: () => void; onPedirAjuda?: () => void }) {
  return (
    <div className="at-pn__gaveta-fundo" onClick={onFechar}>
      <aside className="at-pn__gaveta at-pn__gaveta--projeto" role="dialog" aria-modal="true" aria-label="Projeto da obra" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => { if (e.key === 'Escape') onFechar() }}>
        <div className="at-pn__gaveta-cab">
          <div><span className="at-pn__rotulo">PROJETO DA OBRA</span><b className="at-pn__gaveta-tit">O que o seu sistema guarda e as regras dele</b></div>
          <button type="button" className="at-pn__gaveta-x" aria-label="Fechar o projeto" autoFocus onClick={onFechar}><Icone nome="x" tamanho={18} /></button>
        </div>
        <span className="at-pn__texto">O Atlas escreveu sozinho quando a obra começou. Você não precisa ler nem aprovar. Quem constrói cada etapa segue este projeto.</span>
        {(projeto.suposicoes ?? 0) > 0 && <span className="at-pn__proj-sup-nota">{`Em ${plural(projeto.suposicoes ?? 0, 'ponto', 'pontos')} o Atlas supôs o mais simples, porque você não tinha contado. Se estiver errado, é só falar.`}</span>}
        {projeto.partes.map((p) => (
          <section key={p.titulo} className="at-pn__proj-parte">
            <h3 className="at-pn__rotulo at-pn__proj-tit">{p.titulo}</h3>
            <ul className="at-pn__proj-linhas">{p.linhas.map((l) => <li key={l.forte + l.texto}>{l.forte && <b>{l.forte}</b>}{l.forte && l.texto ? ' ' : ''}<span>{l.texto}</span>{l.suposicao && <em className="at-pn__proj-sup">suposição do Atlas</em>}</li>)}</ul>
          </section>
        ))}
        {onPedirAjuda && <Botao variante="secundario" onClick={onPedirAjuda}>Algo está errado? Chamar o Claude</Botao>}
      </aside>
    </div>
  )
}

function GavetaAndares({ etapas, onFechar, onVerCronograma }: { etapas: EstadoObra['etapas']; onFechar: () => void; onVerCronograma?: () => void }) {
  const atual = etapas.find((e) => !(e.total > 0 && e.feitas === e.total))
  const andares = etapas.map((e) => {
    const pronta = e.total > 0 && e.feitas === e.total
    const st = pronta ? 'feito' : atual && e.n === atual.n ? 'agora' : 'falta'
    return { ...e, st, sub: st === 'feito' ? 'Entregue e revisada' : st === 'agora' ? `Em obra agora · ${e.pct}%` : 'Ainda não começou' }
  }).reverse()
  return (
    <div className="at-pn__gaveta-fundo" onClick={onFechar}>
      <aside className="at-pn__gaveta at-pn__gaveta--andares" role="dialog" aria-modal="true" aria-label="Os andares da obra" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => { if (e.key === 'Escape') onFechar() }}>
        <div className="at-pn__gaveta-cab">
          <div><span className="at-pn__rotulo">OS ANDARES DA OBRA</span><b className="at-pn__gaveta-tit">Cada etapa é um andar</b></div>
          <button type="button" className="at-pn__gaveta-x" aria-label="Fechar os andares" autoFocus onClick={onFechar}><Icone nome="x" tamanho={18} /></button>
        </div>
        <span className="at-pn__texto">O prédio sobe de baixo para cima: cada andar fica verde quando a etapa é entregue e revisada. O que pisca é o andar em obra agora.</span>
        <ol className="at-pn__andares">
          {andares.map((a) => (
            <li key={a.n} className={`at-pn__andar at-pn__andar--${a.st}`}>
              <b className="at-pn__andar-n">M{a.n}</b>
              <span className="at-pn__andar-txt"><span>{a.nome}</span><em>{a.sub}</em></span>
              <span className="at-pn__andar-tarefas">{a.feitas}/{a.total}</span>
            </li>
          ))}
        </ol>
        <div className="at-pn__andares-pe">
          <span className="at-pn__mini">▲ TÉRREO EMBAIXO, COBERTURA NO TOPO</span>
          {onVerCronograma && <button type="button" className="at-pn__link" onClick={onVerCronograma}>Ver no cronograma</button>}
        </div>
      </aside>
    </div>
  )
}

/** Melhoria no login (caminho 2): o Atlas achou que o sistema manda link por e-mail; oferece trocar por código, com o pedido pronto. */
function CartaoMelhoriaLogin({ onAplicar, onAgoraNao }: { onAplicar: () => void; onAgoraNao: () => void }) {
  return (
    <section className="at-rg__convite" aria-label="Melhoria no login">
      <span className="at-rg__cab"><span className="at-pn__acao-bola"><Icone nome="link" tamanho={17} /></span><span><b>Melhoria no login</b><small>O Atlas ficou melhor desde que este sistema foi construído.</small></span></span>
      <span>Hoje o sistema manda um link por e-mail para entrar e criar a senha nova. Esse link pode chegar vencido. Trocando por um código de 6 números, a pessoa digita o código e entra.</span>
      <small>O pedido já vem escrito. Você vê como a tela vai ficar antes de aprovar.</small>
      <Botao className="at-pn__btn" onClick={onAplicar}>Aplicar</Botao>
      <button type="button" className="at-rg__agora-nao" onClick={onAgoraNao}>Agora não</button>
    </section>
  )
}
