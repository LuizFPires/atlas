import { useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react'
import { ContasNoDesenho } from './ContasNoDesenho'
import { PerguntasNoDesenho } from './PerguntasNoDesenho'
import type { SituacaoContas } from './ponte-ligar-contas'
import { andamentoDaFila } from './fila-pedidos'
import '../ui/progresso.css'
import { textoDaTrava } from './explicar-trava'
import { Botao, Icone, Microfone, Trabalhando, useVoz } from '../ui'
import { andamentoDoDesenho } from './andamento-telas'
import { JanelaCelular } from './JanelaCelular'
import { DicaDoAtlas } from './DicaDoAtlas'
import { VersoesDaTela } from './VersoesDaTela'
import { GavetaVersoes } from './GavetaVersoes'
import { QuadroDeTelas, type LocalizarPedaco } from './QuadroDeTelas'
import { Acao, Chave } from './BarraObra'
import { UsarSistema } from './UsarSistema'
import { ALTURA_CELULAR, ALTURA_COMPUTADOR, LARGURA_CELULAR, LARGURA_COMPUTADOR } from './tamanhos-tela'
import { dicasDaTela } from './dicas-do-atlas'
import { conferirTelas, pedidoDaConferencia } from './conferencia-telas'
import type { PonteArquivos } from './ponte-arquivos'
import type { EstiloProposto } from './ponte-estilo'
import { textoAprovar } from './texto-aprovar'
import { aparelhoDaTela, MAX_DOC_CELULAR, montarNavegavel, montarSrcDoc, SANDBOX_NAVEGAVEL, SANDBOX_PREVIEW, type Aparelho, type ComentarioEquipe, type EstadoProto, type FilaDePedidos, type ItemConferencia, type PontePrototipo, type ProgressoProto, type TelaDesenhada, type VersaoDaTela } from './ponte-prototipo'
import type { ObraDoEstilo } from './Estilo'
import './prototipo.css'

interface Props {
  obra: ObraDoEstilo
  /** O estilo escolhido no M14 (null se o cliente trouxe a própria identidade). */
  estilo: EstiloProposto | null
  prototipo: PontePrototipo
  /** Para mandar um print ou foto junto do pedido (opcional). */
  arquivos?: PonteArquivos
  onVoltar: () => void
  /** Segue para a próxima etapa do caminho: as contas (5). */
  onConcluir?: () => void
  /** Como o protótipo abre: o quadro negro com todas as telas (P4, padrão) ou uma tela por vez. */
  vistaInicial?: 'quadro' | 'navegar'
  /** Pedido já escrito na caixa de mudar (vem do "Quero mudar algo" da tela de aprovar, quando falta uma tela). */
  pedidoInicial?: string
  /** Luiz, 18/12/2026: dentro da obra, as abas (Obra · Protótipo) moram na linha do título, como no painel. */
  abas?: ReactNode
  onCanteiro?: () => void
  /** "Testar a ideia com agentes de IA" vira um ícone do topo. */
  onTestarIdeia?: () => void
  /** Apontar e falar: acha o pedaço tocado na tela marcada (troca nos testes). */
  localizarPedaco?: LocalizarPedaco
  /** Luiz, 18/12/2026 (canvas EsperaContas): enquanto desenha, o convite para ir ligando as contas (abre a trilha de sempre). */
  contasNoDesenho?: { situacao: () => Promise<SituacaoContas>; onLigar: () => void }
  /** Teste grátis do site (19/12/2026): o próximo passo é ver o sistema funcionando, não abrir as contas. */
  teste?: boolean
}

/** Pedidos em paralelo (17/12/2026): cada pedido tem o seu estado; a pergunta curta do Atlas traz opções e o pedido de origem. */
interface Msg { quem: 'CLAUDE' | 'VOCÊ'; txt: string; id?: number; estado?: 'fazendo' | 'pronto' | 'erro'; opcoes?: string[]; origem?: { texto: string; tela: string | null } }

export const recadoDoErroProto = (e: unknown) => {
  switch (e instanceof Error ? e.message : '') {
    case 'indisponivel': return 'O Claude que desenha as telas ainda não está ligado neste computador. Quando estiver, esta tela passa a funcionar; por enquanto, não há nada que você precise refazer.'
    case 'pedido-vazio': return 'Escreva ou fale o que você quer mudar.'
    default: return textoDaTrava(e, 'Não consegui fazer isso agora.')
  }
}

export { LARGURA_CELULAR, ALTURA_CELULAR, LARGURA_COMPUTADOR, ALTURA_COMPUTADOR } from './tamanhos-tela'

/** Quanto reduzir o telefone para caber INTEIRO na moldura (pedido do Luiz, 23/11/2026: nada de rolar para o lado). Nunca aumenta. */
export function escalaDoCelular(largura: number, altura: number): number {
  if (!(largura > 0) || !(altura > 0)) return 1
  return Math.min(1, largura / LARGURA_CELULAR, altura / ALTURA_CELULAR)
}

/** M35 (P1Computador): a prévia conta qual tela está aberta (só o script do Atlas, com nonce) e volta a uma tela a pedido. */
export type AvisoDaTela = { nonce: string; onTela: (id: string) => void; irPara: { id: string; n: number } | null
  /** Modo Editar (17/12/2026): tocar num texto não navega; a prévia conta qual texto foi tocado. */
  editar?: boolean; onToque?: (texto: string) => void }
function useAvisoDaTela(quadro: RefObject<HTMLIFrameElement | null>, aviso?: AvisoDaTela) {
  const onTela = aviso?.onTela
  const onToque = aviso?.onToque
  useEffect(() => {
    if (!onTela) return
    const ouvir = (ev: MessageEvent) => {
      const janela = quadro.current?.contentWindow
      if (!janela || ev.source !== janela) return
      const d = ev.data as { tipo?: unknown; id?: unknown } | null
      if (d && d.tipo === 'atlas:tela' && typeof d.id === 'string' && /^[a-z0-9][a-z0-9-]{0,80}$/.test(d.id)) onTela(d.id)
      const tx = (d as { texto?: unknown } | null)?.texto
      if (d && d.tipo === 'atlas:toque' && typeof tx === 'string' && onToque) onToque(tx.slice(0, 200))
    }
    window.addEventListener('message', ouvir)
    return () => window.removeEventListener('message', ouvir)
  }, [quadro, onTela, onToque])
  // Só quem tem o modo Editar (o carrossel) manda o aviso; a prévia comum não muda nada.
  const editar = aviso?.editar
  useEffect(() => {
    if (editar === undefined) return
    const mandar = () => { try { quadro.current?.contentWindow?.postMessage({ tipo: 'atlas:editar', ligado: editar }, '*') } catch { /* a prévia não respondeu */ } }
    mandar()
    const f = quadro.current
    f?.addEventListener('load', mandar)
    return () => f?.removeEventListener('load', mandar)
  }, [quadro, editar])
  const ir = aviso?.irPara
  useEffect(() => {
    if (!ir) return
    try { quadro.current?.contentWindow?.postMessage({ tipo: 'atlas:ir', id: ir.id }, '*') } catch { /* a prévia não respondeu */ }
  }, [quadro, ir])
}

/** Preview do celular: o HTML (gerado/importado, NÃO confiável) só vive dentro de um iframe com sandbox vazio. Nunca no DOM do app.
 *  O iframe tem SEMPRE o tamanho de um telefone de verdade (390 × 844) e é reduzido para caber: a tela fica igual à do celular,
 *  sem rolagem de lado nem texto quebrando diferente (antes ele tinha a largura da moldura, ~220 px num notebook). */
export function CelularPreview({ html, titulo, telas, inicial, realce = false, aviso }: { html: string; titulo: string; telas?: TelaDesenhada[]; inicial?: string; realce?: boolean; aviso?: AvisoDaTela }) {
  // Com todas as telas: protótipo NAVEGÁVEL (tocar num botão leva à outra tela). Sem elas: só esta tela.
  // Memo: com muitas telas o documento é grande; não remonta a cada render, só quando as telas ou a tela inicial mudam.
  const nonce = aviso?.nonce
  const doc = useMemo(() => (telas && inicial ? montarNavegavel(telas, inicial, { realce, avisar: nonce }) : montarSrcDoc(html)), [telas, inicial, realce, html, nonce])
  const quadro = useRef<HTMLIFrameElement>(null)
  useAvisoDaTela(quadro, telas && inicial ? aviso : undefined)
  const vidro = useRef<HTMLDivElement>(null)
  const [escala, setEscala] = useState(1)
  useEffect(() => {
    const el = vidro.current
    if (!el) return
    const medir = () => setEscala(escalaDoCelular(el.clientWidth, el.clientHeight))
    medir()
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(medir) : null
    ro?.observe(el)
    return () => ro?.disconnect()
  }, [])
  return (
    <div className="at-proto__celular">
      <div className="at-proto__vidro" ref={vidro}>
        {doc === null
          ? <div className="at-proto__seguro" role="img" aria-label="Tela grande demais para mostrar">Esta tela é grande demais para eu mostrar aqui com segurança. O Claude vai deixá-la mais leve.</div>
          : <iframe ref={quadro} className="at-proto__tela" title={titulo} sandbox={nonce && telas && inicial ? SANDBOX_NAVEGAVEL : SANDBOX_PREVIEW} srcDoc={doc} referrerPolicy="no-referrer"
              style={{ width: `${LARGURA_CELULAR}px`, height: `${ALTURA_CELULAR}px`, transform: `scale(${escala})` }} />}
      </div>
    </div>
  )
}


/** Prévia no computador: janela de navegador com a tela em 1280 × 800, reduzida para caber inteira (nunca rola de lado). */
export function ComputadorPreview({ telas, inicial, titulo, realce = false, aviso }: { telas: TelaDesenhada[]; inicial: string; titulo: string; realce?: boolean; aviso?: AvisoDaTela }) {
  const nonce = aviso?.nonce
  const doc = useMemo(() => montarNavegavel(telas, inicial, { realce, avisar: nonce }), [telas, inicial, realce, nonce])
  const quadro = useRef<HTMLIFrameElement>(null)
  useAvisoDaTela(quadro, aviso)
  const vidro = useRef<HTMLDivElement>(null)
  const [escala, setEscala] = useState(1)
  useEffect(() => {
    const el = vidro.current
    if (!el) return
    const medir = () => setEscala(el.clientWidth > 0 && el.clientHeight > 0 ? Math.min(1, el.clientWidth / LARGURA_COMPUTADOR, el.clientHeight / ALTURA_COMPUTADOR) : 1)
    medir()
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(medir) : null
    ro?.observe(el)
    return () => ro?.disconnect()
  }, [])
  return (
    <div className="at-proto__computador">
      <div className="at-proto__janela" aria-hidden="true"><span /><span /><span /></div>
      <div className="at-proto__vidro at-proto__vidro--computador" ref={vidro}>
        {doc === null
          ? <div className="at-proto__seguro" role="img" aria-label="Tela grande demais para mostrar">Esta tela é grande demais para eu mostrar aqui com segurança. O Claude vai deixá-la mais leve.</div>
          : <iframe ref={quadro} className="at-proto__tela" title={titulo} sandbox={nonce ? SANDBOX_NAVEGAVEL : SANDBOX_PREVIEW} srcDoc={doc} referrerPolicy="no-referrer"
              style={{ width: `${LARGURA_COMPUTADOR}px`, height: `${ALTURA_COMPUTADOR}px`, transform: `scale(${escala})` }} />}
      </div>
    </div>
  )
}

const PAROU = 'O desenho parou no meio: sem internet ou o Claude não respondeu. Nada se perdeu: o protótipo continua sozinho quando der. Deixe o Atlas aberto.'

/** F07: telas desenhadas com o Claude no estilo escolhido, com o celular ao lado. */
export function Prototipo({ obra, estilo, prototipo, arquivos, onVoltar, onConcluir, vistaInicial = 'quadro', pedidoInicial = '', abas, onCanteiro, onTestarIdeia, localizarPedaco, contasNoDesenho, teste = false }: Props) {
  // Apontar e falar (Luiz, 18/12/2026): o pedaço tocado na tela marcada ("cartão \"Votorantim\"") vai junto do pedido.
  const [apontado, setApontado] = useState<{ tela: string; pedaco: string } | null>(null)
  const [aparelhoQ, setAparelhoQ] = useState<'celular' | 'computador' | null>(null) // a chave celular ↔ computador do topo
  const [estado, setEstado] = useState<EstadoProto>({ versoes: [], atual: 0 })
  // A fila de pedidos da obra (Luiz, 18/12/2026 19h38): lida a cada 3 s; quando um fica pronto, as telas daqui mudam sozinhas.
  const [filaProto, setFilaProto] = useState<FilaDePedidos | null>(null)
  const [relogioFila, setRelogioFila] = useState(() => Date.now())
  const prontosProto = useRef<number | null>(null)
  useEffect(() => {
    if (!prototipo.filaPedidos) return
    let vivo = true
    const olhar = () => void prototipo.filaPedidos!(obra.pasta).then((l) => {
      if (!vivo) return
      setFilaProto(l); setRelogioFila(Date.now())
      const n = l.pedidos.filter((p) => p.estado === 'pronto').length
      if (prontosProto.current !== null && n > prontosProto.current) void prototipo.estado(obra.pasta).then((e) => { if (vivo) setEstado((x) => (e.versoes.length >= x.versoes.length ? e : x)) }, () => {})
      prontosProto.current = n
    }, () => {})
    olhar()
    const t = setInterval(olhar, 3000)
    return () => { vivo = false; clearInterval(t) }
  }, [prototipo, obra.pasta])
  const [aba, setAba] = useState('')
  const [msgs, setMsgs] = useState<Msg[]>([])
  const [erro, setErro] = useState('')
  const [pronto, setPronto] = useState(false)
  // Obra sem telas: primeiro o RELATO livre do cliente (falado), que vira a base de todas as telas.
  const [pedeRelato, setPedeRelato] = useState(false)
  const [relato, setRelato] = useState('')
  const [desenhando, setDesenhando] = useState(false)
  const [andamento, setAndamento] = useState<ProgressoProto | null>(null)
  const [vista] = useState<'quadro' | 'navegar'>(vistaInicial) // "Uma tela por vez" só para os testes antigos (vistaInicial)
  // P4/P5: a tela marcada no quadro (vira "TELA N" no pedido) e o Play em tela cheia (a partir de qual tela).
  const [marcada, setMarcada] = useState<string | null>(null)
  const [playEm, setPlayEm] = useState<string | null>(null)
  const [contasResolvidas, setContasResolvidas] = useState(false) // as perguntas das regras entram depois das contas (canvas EsperaPerguntas)
  const [realce, setRealce] = useState(false)
  // M35: Voltar e caminho acima da prévia. O nonce é sorteado uma vez por tela aberta; o caminho recomeça ao trocar de tela ou aparelho.
  const [nonce] = useState(() => Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join(''))
  const [caminho, setCaminho] = useState<{ de: string; ids: string[] }>({ de: '', ids: [] })
  const [irParaTela, setIrParaTela] = useState<{ id: string; n: number } | null>(null)
  const voltando = useRef(false)
  const [semDicas, setSemDicas] = useState(false)
  const [comparando, setComparando] = useState<string | null>(null)
  const [celular, setCelular] = useState(false)
  const iniciou = useRef(false)
  const [pedido, setPedido] = useState(pedidoInicial)
  const [prints, setPrints] = useState<string[]>([])
  // Luiz (29/11/2026): o "Print de exemplo" fica, mas explicado. A dica aparece até a pessoa fechar ou mandar o primeiro print.
  // Luiz (29/11/2026): só o microfone no canto de baixo à esquerda; tocar abre a gaveta da direita (altura inteira) onde a fala vira
  // texto, com o histórico dos pedidos (o mais recente em cima). O clipe fica discreto, com a explicação no passar do mouse.
  const [gaveta, setGaveta] = useState(false)
  const [vistas, setVistas] = useState(0) // mensagens já vistas: a última do Claude aparece num balão junto do microfone
  const abrirGaveta = (falar: boolean) => {
    setGaveta(true)
    setVistas(Number.MAX_SAFE_INTEGER)
    if (falar && suportado && !gravando) alternar()
    requestAnimationFrame(() => document.getElementById('pedido')?.focus())
  }
  const [ocupado, setOcupado] = useState(false)
  // Mudança pequena em segundos (17/12/2026): o aviso "Pronto" com Desfazer, que volta à versão de antes.
  const [pronta, setPronta] = useState<{ resposta: string; antes: number } | null>(null)
  // Modos do carrossel (17/12/2026): as regras anotadas em cada tela e as telas aprovadas.
  const [regras, setRegras] = useState<Record<string, string[]>>({})
  const [aprovacao, setAprovacao] = useState<{ aprovadas: string[]; total: number } | null>(null)
  // Microfone: a transcrição cai no campo e continua editável antes de enviar.
  const { gravando, alternar, suportado } = useVoz((falado) => setPedido((p) => [p, falado].filter(Boolean).join(' ')))
  const vozRelato = useVoz((falado) => setRelato((r) => [r, falado].filter(Boolean).join(' ')))

  // Estimativa real (andamento-telas.ts): quando o desenho começou e quando o mapa de telas saiu.
  const inicioDesenho = useRef(0)
  const mapaSaiuEm = useRef<number | null>(null)

  const mostrarPrimeiras = (e: EstadoProto) => {
    setMsgs([{ quem: 'CLAUDE', txt: estilo ? 'Fiz as primeiras telas no estilo que você escolheu, a partir do que você contou. Toque nos botões do celular ao lado para navegar e me diga o que quer mudar.' : 'Fiz as primeiras telas com a sua identidade visual, a partir do que você contou. Toque nos botões do celular ao lado para navegar e me diga o que quer mudar.' }])
    setEstado(e)
    setAba(e.versoes.find((v) => v.numero === e.atual)?.telas[0]?.id ?? '')
  }

  // Caminho novo: 'mapa' = mapa pronto e nada pintado (começa a pintar agora, com o estilo escolhido);
  // 'mapeando'/'pintando' = o Atlas já está trabalhando: só acompanha até a 1ª versão aparecer.
  const seguirSegundoPlano = async (fase: NonNullable<ProgressoProto['fase']>) => {
    setErro('')
    setDesenhando(true)
    inicioDesenho.current = 0
    mapaSaiuEm.current = null
    const espiar = () => prototipo.progresso?.(obra.pasta).then((a) => {
      if (!a) return
      const agora = Date.now()
      if (inicioDesenho.current === 0) inicioDesenho.current = agora - 1500
      if (a.mapa.length > 0 && mapaSaiuEm.current === null) mapaSaiuEm.current = (agora - inicioDesenho.current) / 1000
      setAndamento(a)
    }, () => {})
    if (fase === 'mapa' && prototipo.pintar) {
      const t = setInterval(() => { void espiar() }, 1500)
      let ok = false
      try { mostrarPrimeiras(await prototipo.pintar(obra.pasta, obra.nome, estilo ?? null)); ok = true } catch { /* sem internet ou o Claude parou: o Atlas tenta de novo sozinho */ } finally { clearInterval(t) }
      if (ok) { setDesenhando(false); setAndamento(null); setPronto(true); return }
      setErro(PAROU)
    }
    let refazer = false
    let semResposta = 0 // espiadas seguidas sem resposta (uma só pode ser um tropeço da leitura; luizfsap, 02/12/2026)
    await new Promise<void>((fim) => {
      const t = setInterval(() => {
        void (async () => {
          await espiar()
          const e = await prototipo.estado(obra.pasta).catch(() => null)
          if (e?.versoes.length) { clearInterval(t); mostrarPrimeiras(e); fim(); return }
          const a = await prototipo.progresso?.(obra.pasta).catch(() => null)
          semResposta = a ? 0 : semResposta + 1
          if (a?.fase === 'mapa' && !a.parado && prototipo.pintar) { clearInterval(t); fim(); void seguirSegundoPlano('mapa') }
          else if (a?.fase === 'mapa' && a.parado) setErro(PAROU) // o Atlas tenta de novo sozinho (a cada 2 min); segue acompanhando
          else if (a?.fase === 'pintando') setErro('')
          // O trabalho em segundo plano morreu (ex.: o Claude falhou). Luiz (28/11/2026): não pede para contar de novo; desenha
          // de novo a partir do que o cliente já contou (prototipo/relato.md segue junto no pedido). Só pede o relato se falhar.
          else if (!a && semResposta >= 4) { clearInterval(t); refazer = true; fim() } // ~6 s sem notícia: aí sim sumiu
        })()
      }, 1500)
    })
    if (refazer) { retomou.current = true; void desenhar(); return }
    setDesenhando(false)
    setAndamento(null)
    setPronto(true)
  }

  useEffect(() => {
    if (iniciou.current) return
    iniciou.current = true
    void (async () => {
      try {
        const e = await prototipo.estado(obra.pasta)
        if (!e.versoes.length) {
          // Caminho novo: o mapa (e talvez as telas) já está saindo em segundo plano. Acompanha em vez de pedir o relato de novo.
          const a = prototipo.progresso ? await prototipo.progresso(obra.pasta).catch(() => null) : null
          if (a?.fase) { void seguirSegundoPlano(a.fase); return }
          // (seguirSegundoPlano é estável o bastante: só lê props da obra aberta; a tela é remontada ao trocar de obra)
          setPedeRelato(true)
          return
        }
        setEstado(e)
        setAba(e.versoes.find((v) => v.numero === e.atual)?.telas[0]?.id ?? '')
      } catch (x) { setErro(recadoDoErroProto(x)) } finally { setPronto(true) }
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- roda uma vez por obra (iniciou); seguirSegundoPlano muda a cada render
  }, [prototipo, obra])

  // Sem telas, sem desenho acompanhado e sem pedir o relato (ex.: o trabalho em segundo plano ainda não tinha começado ao abrir):
  // continua olhando e passa a acompanhar assim que o Atlas começa (Luiz, 28/11/2026: a tela parecia parada).
  const esperandoInicio = pronto && !estado.versoes.length && !desenhando && !pedeRelato
  useEffect(() => {
    if (!esperandoInicio || !prototipo.progresso) return
    const t = setInterval(() => {
      void prototipo.progresso?.(obra.pasta).then((a) => { if (a?.fase) { clearInterval(t); void seguirSegundoPlano(a.fase) } }, () => {})
    }, 2000)
    return () => clearInterval(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- seguirSegundoPlano muda a cada render
  }, [esperandoInicio, prototipo, obra.pasta])

  // Desenha a partir do relato. Sem um dos 3 estilos (veio de "Já tenho a minha identidade visual"): o Claude segue o design-system.md.
  const retomou = useRef(false)
  /** Espia o trabalho em segundo plano por até `ms`: a fase, se ele aparecer; senão null. */
  const esperarFase = async (ms: number): Promise<NonNullable<ProgressoProto['fase']> | null> => {
    for (let i = 0; i < Math.ceil(ms / 1500); i++) {
      const a = await prototipo.progresso?.(obra.pasta).catch(() => null)
      if (a?.fase) return a.fase
      await new Promise((r) => setTimeout(r, 1500))
    }
    return null
  }
  const desenhar = async () => {
    setPedeRelato(false)
    setPronto(false)
    setDesenhando(true)
    setAndamento(null)
    setErro('')
    // Ao vivo: o mapa e cada tela pronta aparecem no palco enquanto o Claude desenha o resto.
    inicioDesenho.current = 0
    mapaSaiuEm.current = null
    const espiar = prototipo.progresso ? setInterval(() => {
      void prototipo.progresso?.(obra.pasta).then((a) => {
        if (!a) return
        const agora = Date.now()
        if (inicioDesenho.current === 0) inicioDesenho.current = agora - 1500 // a 1ª espiada sai 1,5 s depois do início
        if (a.mapa.length > 0 && mapaSaiuEm.current === null) mapaSaiuEm.current = (agora - inicioDesenho.current) / 1000
        setAndamento(a)
      }, () => {})
    }, 1500) : null
    try {
      const e = await prototipo.desenhar(obra.pasta, obra.nome, estilo ?? null, relato.trim())
      setMsgs([{ quem: 'CLAUDE', txt: estilo ? 'Fiz as primeiras telas no estilo que você escolheu, a partir do que você contou. Toque nos botões do celular ao lado para navegar e me diga o que quer mudar.' : 'Fiz as primeiras telas com a sua identidade visual, a partir do que você contou. Toque nos botões do celular ao lado para navegar e me diga o que quer mudar.' }])
      setEstado(e)
      setAba(e.versoes.find((v) => v.numero === e.atual)?.telas[0]?.id ?? '')
    } catch (x) {
      // 'ocupado' = o Atlas já está desenhando esta obra em segundo plano (ex.: retomou sozinho): acompanha, sem erro.
      if (/\bocupado\b/.test(x instanceof Error ? x.message : String(x))) { if (espiar) clearInterval(espiar); void seguirSegundoPlano('mapeando'); return }
      // O Atlas já religou o desenho sozinho em segundo plano? Então acompanha em vez de dizer que parou (luizfsap, 02/12/2026).
      if (retomou.current) {
        const volta = await esperarFase(15_000)
        if (volta) { if (espiar) clearInterval(espiar); retomou.current = false; void seguirSegundoPlano(volta); return }
      }
      setErro(retomou.current ? 'O desenho das telas parou duas vezes. Conte de novo o que você imagina e o Atlas tenta outra vez.' : recadoDoErroProto(x)); retomou.current = false; setPedeRelato(true)
    }
    if (espiar) clearInterval(espiar); setDesenhando(false); setAndamento(null); setPronto(true)
  }

  const anexar = async () => {
    if (!arquivos) return
    try {
      const a = await arquivos.escolher('imagem')
      if (!a) return
      const g = await arquivos.guardar(obra.pasta, 'estilo/referencias', a.token)
      setPrints((l) => [...l, g.nome])
      setErro('')
    } catch (e) { setErro(textoDaTrava(e, 'Não consegui pegar essa imagem (você pode descrever com palavras).')) }
  }

  // Pedidos em paralelo (Luiz, 17/12/2026): manda o próximo sem esperar o anterior; cada um mostra se está fazendo ou pronto.
  const seq = useRef(0)
  const mandar = async ({ completo, mostrar, tela, campo, sozinho = false }: { completo: string; mostrar: string; tela: string | null; campo?: string; sozinho?: boolean }) => {
    setErro('')
    const id = ++seq.current
    setMsgs((m) => [...m, { quem: 'VOCÊ', txt: mostrar, id, estado: 'fazendo' }])
    const marcar = (e: Msg['estado']) => setMsgs((m) => m.map((x) => (x.id === id ? { ...x, estado: e } : x)))
    const antes = estado.atual
    setPronta(null)
    try {
      const r = await prototipo.ajustar(obra.pasta, completo, tela ? { tela } : undefined)
      // Respostas podem chegar fora de ordem: fica sempre a versão mais nova.
      setEstado((e) => (r.estado.versoes.length >= e.versoes.length ? r.estado : e))
      marcar('pronto')
      // Luiz, 20/12/2026: o recado da conferência que o Atlas fez sozinho diz que foi sozinho e que não há nada a fazer.
      const txt = sozinho ? `Conferi as telas sozinho e mandei arrumar o que achei. ${r.resposta} Você não precisa fazer nada: as telas mudam aqui sozinhas.` : r.resposta
      setMsgs((m) => [...m, r.pergunta ? { quem: 'CLAUDE', txt: r.pergunta.texto, opcoes: r.pergunta.opcoes, origem: { texto: completo, tela } } : { quem: 'CLAUDE', txt }])
      if (r.rapido) setPronta({ resposta: (r.rapido.telas ?? 0) > 1 ? `${r.resposta} Valeu para ${r.rapido.telas} telas.` : r.resposta, antes })
      return r
    } catch (x) { marcar('erro'); setErro(recadoDoErroProto(x)); if (campo) setPedido((p) => p || campo); return null }
  }
  const enviar = async () => {
    const texto = pedido.trim()
    if (!texto) return
    // O pedido (e os nomes dos prints) são DADO para o Claude: o adaptador monta com comoDado/blocoDoCliente.
    const atual = estado.versoes.find((v) => v.numero === estado.atual)
    const alvo = marcada && atual ? atual.telas.findIndex((t) => t.id === marcada) : -1
    const pedaco = apontado && apontado.tela === marcada ? `, no pedaço ${apontado.pedaco}` : ''
    const comTela = alvo >= 0 && atual ? `Na tela ${alvo + 1} (${atual.telas[alvo].nome})${pedaco}: ${texto}` : texto
    const completo = [comTela, ...prints.map((n) => `print guardado: ${n}`)].join('\n')
    const tela = marcada ?? (aba || null)
    setMarcada(null); setApontado(null); setPedido(''); setPrints([])
    await mandar({ completo, mostrar: texto, tela, campo: texto })
  }
  const responder = (m: Msg, escolha: string) => {
    if (!m.origem) return
    const origem = m.origem
    setMsgs((ms) => ms.map((x) => (x === m ? { ...x, opcoes: undefined } : x)))
    void mandar({ completo: `${origem.texto}\nResposta do cliente à pergunta do Atlas: ${escolha}`, mostrar: escolha, tela: origem.tela })
  }

  // Conferência (Luiz, 17/12/2026): caminho sem saída e detalhes o Atlas arruma sozinho, uma vez por versão (a versão do conserto
  // não é consertada de novo: sem laço). O que falta (relato sem tela, situações) vem do Claude, com "Criar".
  // Lembrado no navegador da sessão: abrir a obra de novo não manda arrumar a mesma versão outra vez.
  const chaveAuto = `atlas:conferencia-auto:${obra.pasta}`
  const autoFeito = useRef(new Set<number>((() => { try { return JSON.parse(sessionStorage.getItem(chaveAuto) ?? '[]') as number[] } catch { return [] } })()))
  const lembrarAuto = (n: number) => { autoFeito.current.add(n); try { sessionStorage.setItem(chaveAuto, JSON.stringify([...autoFeito.current].slice(-50))) } catch { /* sem lembrar */ } }
  const [arrumando, setArrumando] = useState(false)
  const [falta, setFalta] = useState<{ faltam: ItemConferencia[]; estados: ItemConferencia[] } | null>(null)
  const versaoAtual = estado.versoes.find((v) => v.numero === estado.atual)
  useEffect(() => {
    if (!versaoAtual || desenhando) return
    const n = versaoAtual.numero
    const pontos = conferirTelas(versaoAtual.telas)
    if (pontos.length && !autoFeito.current.has(n)) {
      lembrarAuto(n)
      setArrumando(true)
      void mandar({ completo: pedidoDaConferencia(pontos), mostrar: `Arrumar ${pontos.length === 1 ? '1 ponto' : `${pontos.length} pontos`} que conferi (sozinho)`, tela: null, sozinho: true }).then((r) => {
        if (r) lembrarAuto(r.estado.atual)
        setArrumando(false)
      })
    }
    if (prototipo.conferir) prototipo.conferir(obra.pasta).then(setFalta, () => setFalta(null))
    // eslint-disable-next-line react-hooks/exhaustive-deps -- confere a cada versão nova
  }, [versaoAtual?.numero, desenhando])
  // Comentários da equipe pelo link (grupo A2, Luiz 17/12/2026): busca agora e a cada 2 minutos enquanto o protótipo está aberto.
  const [equipe, setEquipe] = useState<ComentarioEquipe[]>([])
  useEffect(() => {
    if (!prototipo.comentariosEquipe) return
    let vivo = true
    const buscar = () => prototipo.comentariosEquipe!(obra.pasta).then((l) => { if (vivo) setEquipe(l) }, () => { /* tenta de novo depois */ })
    void buscar()
    const t = setInterval(() => { void buscar() }, 120_000)
    return () => { vivo = false; clearInterval(t) }
  }, [obra.pasta, prototipo])
  const tirarDaEquipe = (c: ComentarioEquipe, virar: boolean) => {
    setEquipe((l) => l.filter((x) => x.id !== c.id))
    prototipo.tirarComentarioEquipe?.(obra.pasta, c.id).catch(() => { /* sai da lista mesmo assim */ })
    if (!virar) return
    // O comentário é DADO de quem tinha o link: vai como pedido do dono, que decidiu mandar (o adaptador cerca com comoDado).
    const alvo = versaoAtual?.telas.find((t) => t.nome === c.tela)
    void mandar({ completo: `Comentário de ${c.nome}, da equipe, pelo link do protótipo${c.tela ? ` (sobre a tela ${c.tela})` : ''}: ${c.texto}`, mostrar: `${c.nome} (equipe): ${c.texto}`, tela: alvo?.id ?? null })
  }
  // Regras e aprovação: carregadas de novo a cada versão (a tela que mudou volta a pedir aprovação).
  useEffect(() => {
    if (!versaoAtual) return
    prototipo.regras?.(obra.pasta).then(setRegras, () => {})
    prototipo.aprovacao?.(obra.pasta).then(setAprovacao, () => {})
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a cada versão nova
  }, [versaoAtual?.numero])
  // "Sua marca" (grupo D3, Luiz 17/12/2026): só a logo entra na hora, sem gastar; a identidade inteira vira um pedido de mudança.
  const [marcaAberta, setMarcaAberta] = useState(false)
  // Modo Aprovar (17/12/2026): faltando telas, seguir aprova as que faltam (o dono já viu e quer seguir).
  const faltamAprovar = aprovacao ? Math.max(0, aprovacao.total - aprovacao.aprovadas.length) : 0
  const seguirParaContas = async () => { if (faltamAprovar && prototipo.aprovar) { try { setAprovacao(await prototipo.aprovar(obra.pasta, 'todas')) } catch { /* segue mesmo assim */ } } if (onConcluir) onConcluir(); else onVoltar() }
  const [cores, setCores] = useState<{ aberto: boolean; principal: string; destaque: string }>({ aberto: false, principal: estilo?.topo ?? '#2B4C7E', destaque: estilo?.destaque ?? '#C48A2C' })
  const [marcaRecado, setMarcaRecado] = useState('')
  const [logoNova, setLogoNova] = useState(false)
  const podeMarca = !!(prototipo.usarLogo && arquivos)
  const recadoMarca = (x: unknown) => {
    const m = x instanceof Error ? x.message : ''
    if (m === 'tipo-nao-aceito' || m === 'logo-invalida') return 'Esse arquivo não serve aqui. A logo pode ser PNG, JPG ou WebP, de até 2 MB; o manual também pode ser PDF.'
    if (m === 'grande-demais') return 'Esse arquivo é grande demais. Tente um menor, de até 20 MB.'
    return textoDaTrava(x, 'Não consegui pegar esse arquivo. Tente de novo.')
  }
  const colocarLogo = async () => {
    if (!arquivos || !prototipo.usarLogo) return
    setMarcaRecado('')
    try {
      const a = await arquivos.escolher('imagem')
      if (!a) return
      const g = await arquivos.guardar(obra.pasta, 'estilo/identidade', a.token)
      const e = await prototipo.usarLogo(obra.pasta, g.nome)
      setEstado(e); setMarcaAberta(false)
      setLogoNova(true); setTimeout(() => setLogoNova(false), 6000)
    } catch (x) { setMarcaRecado(recadoMarca(x)) }
  }
  const pedirIdentidade = (completo: string, mostrar: string) => { setMarcaAberta(false); setCores((c) => ({ ...c, aberto: false })); void mandar({ completo, mostrar, tela: null }) }
  const mandarArquivoDaMarca = async (tipo: 'manual' | 'imagem', oque: string) => {
    if (!arquivos) return
    setMarcaRecado('')
    try {
      const a = await arquivos.escolher(tipo)
      if (!a) return
      const g = await arquivos.guardar(obra.pasta, 'estilo/identidade', a.token)
      pedirIdentidade(`Aplique a identidade visual da marca do cliente em todas as telas, a partir do arquivo estilo/identidade/${g.nome} (${oque}). Use as cores, as letras e a logo dele e mantenha tudo o que já foi pedido.`, `Aplicar a identidade visual (${oque})`)
    } catch (x) { setMarcaRecado(recadoMarca(x)) }
  }
  const criar = (itens: ItemConferencia[]) => {
    setFalta((f) => (f ? { faltam: f.faltam.filter((x) => !itens.includes(x)), estados: f.estados.filter((x) => !itens.includes(x)) } : f))
    void mandar({ completo: itens.map((x) => x.pedido).join('\n'), mostrar: itens.length === 1 ? itens[0].titulo : `Criar ${itens.length}: ${itens.map((x) => x.titulo).join(', ')}`, tela: null })
  }

  // 3 versões de uma tela: "Quero esta" e "Misturar" (o misturar é um ajuste que cita as versões guardadas na obra).
  const escolherVersao = async (telaId: string, v: VersaoDaTela) => {
    if (!prototipo.escolherVersao) return
    const e = await prototipo.escolherVersao(obra.pasta, telaId, v.html, v.titulo)
    setEstado(e)
    setMsgs((m) => [...m, { quem: 'CLAUDE', txt: `Pronto: fiquei com "${v.titulo}". Está na versão ${e.atual}; a anterior continua guardada.` }])
    setComparando(null)
  }
  const misturarVersoes = async (t: TelaDesenhada, texto: string) => {
    const pedidoMistura = `Na tela "${t.nome}" (id ${t.id}), misture as 3 versões que eu comparei (estão em prototipo/comparar/${t.id}-1.html, ${t.id}-2.html e ${t.id}-3.html): ${texto}`
    setMsgs((m) => [...m, { quem: 'VOCÊ', txt: texto }])
    const r = await prototipo.ajustar(obra.pasta, pedidoMistura)
    setEstado(r.estado)
    setMsgs((m) => [...m, { quem: 'CLAUDE', txt: r.resposta }])
    setComparando(null)
  }

  const versao = estado.versoes.find((v) => v.numero === estado.atual)
  // Gaveta das Versões (Luiz, 03/12/2026, protótipo aprovado): antes de voltar, o cliente vê o que muda.
  const [verVersoes, setVerVersoes] = useState(false)

  // Desfazer: só muda a versão que o cliente está vendo. Nada é apagado, então dá para voltar para a mais nova também.
  const irPara = async (numero: number) => {
    if (numero === estado.atual || ocupado) return
    setOcupado(true)
    setErro('')
    try {
      const saiu = estado.atual
      const e = await prototipo.voltar(obra.pasta, numero)
      setEstado(e)
      setVerVersoes(false)
      const nova = e.versoes.find((v) => v.numero === e.atual)
      setMsgs((m) => [...m, { quem: 'CLAUDE', txt: `Pronto: o protótipo voltou para a versão ${numero}. A versão ${saiu} continua em Versões; dá para ir e voltar quando quiser.` }])
      if (nova && !nova.telas.some((t) => t.id === aba)) setAba(nova.telas[0]?.id ?? '')
    } catch (x) { setErro(recadoDoErroProto(x)) } finally { setOcupado(false) }
  }
  const tela = versao?.telas.find((t) => t.id === aba) ?? versao?.telas[0]
  // Celular ou computador (Luiz, 23/11/2026): mostra só as telas do aparelho da tela aberta; a chave troca de aparelho.
  const aparelho = tela ? aparelhoDaTela(tela) : 'celular'
  const doAparelho = (a: Aparelho) => versao?.telas.filter((t) => aparelhoDaTela(t) === a) ?? []
  const telasAqui = doAparelho(aparelho)
  const deCaminho = tela ? `${aparelho}:${tela.id}` : ''
  const idsCaminho = caminho.de === deCaminho && caminho.ids.length ? caminho.ids : tela ? [tela.id] : []
  const telaId = tela?.id
  const aoMudarTela = (id: string) => {
    setCaminho((c) => {
      const ids = c.de === deCaminho && c.ids.length ? c.ids : telaId ? [telaId] : []
      if (voltando.current) { voltando.current = false; const i = ids.lastIndexOf(id); return { de: deCaminho, ids: i >= 0 ? ids.slice(0, i + 1) : [...ids, id] } }
      return { de: deCaminho, ids: ids[ids.length - 1] === id ? ids : [...ids, id].slice(-20) }
    })
  }
  const aviso: AvisoDaTela = { nonce, onTela: aoMudarTela, irPara: irParaTela }
  const nomeNoCaminho = (id: string) => (id === 'falta' ? 'Ainda não desenhada' : telasAqui.find((t) => t.id === id)?.nome ?? id)
  const temOsDois = doAparelho('celular').length > 0 && doAparelho('computador').length > 0

  const barra = (inicio: boolean) => (
    <form className="at-proto__barra" onSubmit={(e) => { e.preventDefault(); if (inicio) { if (relato.trim() && !vozRelato.gravando) void desenhar() } else void enviar() }}>
      <Microfone gravando={inicio ? vozRelato.gravando : gravando} onAlternar={inicio ? vozRelato.alternar : alternar} className="at-proto__barra-mic" />
      {inicio
        ? <>
            <label htmlFor="relato" className="at-proto__so-leitor">Conte tudo o que você imagina</label>
            <textarea id="relato" rows={2} value={relato} onChange={(e) => setRelato(e.target.value)} placeholder="Aperte o microfone e conte tudo. O que você falar aparece aqui e dá para corrigir." />
            <Botao type="submit" disabled={!relato.trim() || vozRelato.gravando}>Desenhar as telas</Botao>
          </>
        : <>
            <label htmlFor="pedido" className="at-proto__so-leitor">Pedir ajuste</label>
            {marcada && versao && (() => { const n = versao.telas.findIndex((t) => t.id === marcada); return n >= 0 ? <span className="at-proto__chip-tela"><span>{apontado && apontado.tela === marcada ? `TELA ${n + 1} · ${apontado.pedaco}` : `TELA ${n + 1}`}</span><button type="button" aria-label="Tirar a tela do pedido" onClick={() => { setMarcada(null); setApontado(null) }}><Icone nome="x" tamanho={12} /></button></span> : null })()}
            <textarea id="pedido" rows={1} value={pedido} onChange={(e) => setPedido(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void enviar() } }} placeholder="Fale o que quer mudar: “troque a cor”, “crie uma tela de estoque”…" />
            {arquivos && <button type="button" className="at-proto__clipe at-proto__clipe--txt" aria-label="Mandar foto ou print" title="Mande o print de um app ou site que você gosta, como exemplo do que quer no seu" onClick={() => void anexar()}><Icone nome="clipe" tamanho={18} /> Print de exemplo</button>}
            <Botao type="submit" disabled={!pedido.trim() || !versao}>Enviar</Botao>
          </>}
    </form>
  )
  const mapaAoVivo = andamento?.mapa ?? []
  // Luiz (02/12/2026, protótipo do Elias): cada tela ao vivo no seu aparelho; com os dois, uma aba para cada.
  const [abaAoVivo, setAbaAoVivo] = useState<Aparelho | null>(null)
  const nCelular = mapaAoVivo.filter((m) => aparelhoDaTela(m) === 'celular').length
  const nComputador = mapaAoVivo.length - nCelular
  const aoVivoDosDois = nCelular > 0 && nComputador > 0
  const abaVista: Aparelho = abaAoVivo ?? (nComputador > nCelular ? 'computador' : 'celular')
  const mapaVisto = aoVivoDosDois ? mapaAoVivo.filter((m) => aparelhoDaTela(m) === abaVista) : mapaAoVivo
  const prontasAoVivo = new Map((andamento?.telas ?? []).map((t) => [t.id, t]))
  // Navegar já (Luiz, 17/12/2026): as telas prontas, na ordem do caminho (mapa), já dão para usar enquanto o resto é desenhado.
  const prontasEmOrdem = mapaAoVivo.map((m) => prontasAoVivo.get(m.id)).filter((t): t is TelaDesenhada => !!t)
  const telasDoPlay = versao ? versao.telas : desenhando ? prontasEmOrdem : []

  // A chave celular ↔ computador (18/12/2026): começa onde há mais telas, como as abas do quadro faziam.
  const quadroNPc = versao ? versao.telas.filter((t) => aparelhoDaTela(t) === 'computador').length : 0
  const quadroNCel = versao ? versao.telas.length - quadroNPc : 0
  const quadroDosDois = quadroNPc > 0 && quadroNCel > 0
  const aparelhoVisto: 'celular' | 'computador' = aparelhoQ ?? (quadroNPc > quadroNCel ? 'computador' : 'celular')

  const mexendo = andamentoDaFila(filaProto, relogioFila)
  return (
    <div className="at-proto">
      {/* Luiz, 18/12/2026 19h38: a aba Protótipo mostra o Atlas mexendo nas telas (pedidos e a revisão do teste com agentes). */}
      {mexendo && !playEm && (
        <div className="at-proto__mexendo" role="status" aria-label="O Atlas está mexendo nas telas">
          <span className="at-prog__vivo" aria-hidden="true" />
          <span className="at-proto__mexendo-txt"><b>{`Fazendo agora: ${mexendo.fazendo}`}</b><small>{mexendo.restam === 1 ? '1 pedido na fila' : `${mexendo.restam} pedidos na fila`} · as telas mudam aqui sozinhas quando ficar pronto</small></span>
          <span className="at-proto__mexendo-barra" role="progressbar" aria-label="Andamento do pedido de agora" aria-valuemin={0} aria-valuemax={100} aria-valuenow={mexendo.pct}><i style={{ width: `${mexendo.pct}%` }} /></span>
        </div>
      )}
      <header className="at-proto__cab">
        <div className="at-proto__tit">
          {/* Luiz, 18/12/2026 16h35–16h40 (protótipo aprovado): uma linha só no topo, como no painel da obra. */}
          <span className="at-proto__rotulo">{onCanteiro && <><button type="button" className="at-proto__canteiro" onClick={onCanteiro}>← Canteiro de obras</button> · </>}O protótipo{estilo ? ` · Estilo "${estilo.nome}"` : ''}{versao ? ` · Versão ${versao.numero}` : ''}</span>
          <h1>{obra.nome}</h1>
        </div>
        {abas}
        {/* Luiz (29/11/2026): sempre o quadro (sem "Uma tela por vez"); sem "← Voltar" (a faixa das etapas faz isso);
            "Telas aprovadas" desce para o canto de baixo à direita. 18/12/2026: as ações viram ícones com nome e frase no hover. */}
        <div className="at-bo at-proto__acoes" role="toolbar" aria-label="Ações do protótipo">
          <span className="at-bo__grupo">
            {estado.versoes.length > 1 && <Acao icone="relogio" nome={`Versões · ${estado.versoes.length}`} frase="Cada vez que as telas mudam, o Atlas guarda uma versão. Volte a qualquer uma com um toque." onClick={() => { if (!ocupado) setVerVersoes(true) }} />}
            {versao && <Acao icone="play" nome="Testar" frase="Abre o sistema em tela cheia para você tocar e navegar como se já estivesse pronto." onClick={() => setPlayEm(marcada ?? versao.telas[0].id)} />}
            {versao && prototipo.linkCelular && <Acao icone="qrcode" nome="Ver no celular" frase="Mostra um código para abrir as telas no seu celular e mandar para a equipe comentar." onClick={() => setCelular(true)} />}
            {versao && podeMarca && <Acao icone="paleta" nome="Sua marca" frase="Coloque a sua logo ou a identidade visual inteira (cores, letras e logo) nas telas." onClick={() => setMarcaAberta(true)} />}
            {versao && onTestarIdeia && <Acao icone="robo" nome="Testar a ideia com agentes de IA" frase="Agentes de IA fazem o papel dos seus clientes e dizem o que acharam da ideia, antes de construir." onClick={onTestarIdeia} />}
          </span>
          {versao && quadroDosDois && <>
            <i className="at-bo__sep" aria-hidden="true" />
            <Chave nome="Celular ou computador" esquerda="celular" direita="computador" ligada={aparelhoVisto === 'computador'} onClick={() => setAparelhoQ(aparelhoVisto === 'computador' ? 'celular' : 'computador')}>
              <b>Celular:</b> as telas do app no celular.<br /><b>Computador:</b> as telas do sistema no computador.<br />{`Agora: ${aparelhoVisto === 'computador' ? (quadroNPc === 1 ? '1 tela de computador' : `${quadroNPc} telas de computador`) : (quadroNCel === 1 ? '1 tela de celular' : `${quadroNCel} telas de celular`)}.`}
            </Chave>
          </>}
        </div>
      </header>
      {logoNova && <p className="at-proto__logo-nova" role="status"><Icone nome="check" tamanho={16} /> A logo entrou em todas as telas.</p>}
      {marcaAberta && (
        <div className="at-proto__marca-fundo" onClick={() => setMarcaAberta(false)}>
          <section className="at-proto__marca" role="dialog" aria-modal="true" aria-label="Sua marca no sistema" onClick={(e) => e.stopPropagation()}>
            <div className="at-proto__marca-cab"><span>SUA MARCA NO SISTEMA · ESCOLHA UM JEITO</span><button type="button" aria-label="Fechar" onClick={() => setMarcaAberta(false)}><Icone nome="x" tamanho={16} /></button></div>
            <div className="at-proto__marca-jeitos">
              <div className="at-proto__marca-jeito">
                <span className="at-proto__marca-selo">NA HORA · SEM GASTAR</span>
                <b>Só a logomarca</b>
                <p>Entra no topo de todas as telas na hora. Nada é refeito.</p>
                <button type="button" className="at-proto__marca-prim" onClick={() => void colocarLogo()}><Icone nome="imagem" tamanho={16} /> Escolher o arquivo da logo</button>
                <small>PNG, JPG ou WebP</small>
              </div>
              <div className="at-proto__marca-jeito">
                <span className="at-proto__marca-selo at-proto__marca-selo--sec">CERCA DE 20 MIN</span>
                <b>A identidade visual inteira</b>
                <p>{`Cores, letras e logo. O Atlas redesenha as ${versao?.telas.length ?? 0} telas e mantém tudo o que você já pediu.`}</p>
                <button type="button" className="at-proto__marca-sec" onClick={() => void mandarArquivoDaMarca('manual', 'manual da marca')}><Icone nome="livro" tamanho={16} /> Mandar o manual da marca</button>
                <button type="button" className="at-proto__marca-sec" onClick={() => void mandarArquivoDaMarca('imagem', 'print do site ou do Instagram')}><Icone nome="camera" tamanho={16} /> Print do seu site ou Instagram</button>
                <button type="button" className="at-proto__marca-sec" aria-expanded={cores.aberto} onClick={() => setCores((c) => ({ ...c, aberto: !c.aberto }))}><Icone nome="paleta" tamanho={16} /> Escolher as cores</button>
                {cores.aberto && (
                  <div className="at-proto__marca-cores">
                    <label>Cor principal <input type="color" value={cores.principal} onChange={(e) => setCores((c) => ({ ...c, principal: e.target.value }))} /></label>
                    <label>Cor de destaque <input type="color" value={cores.destaque} onChange={(e) => setCores((c) => ({ ...c, destaque: e.target.value }))} /></label>
                    <button type="button" className="at-proto__marca-prim" onClick={() => pedirIdentidade(`Aplique a identidade visual do cliente em todas as telas: cor principal ${cores.principal} e cor de destaque ${cores.destaque}. Ajuste fundos, botões e textos para combinar e mantenha tudo o que já foi pedido.`, `Aplicar as cores ${cores.principal} e ${cores.destaque}`)}>Aplicar as cores em todas as telas</button>
                  </div>
                )}
                <small>Vira um pedido na lista "Seus pedidos". A versão de antes fica guardada: dá para voltar.</small>
              </div>
            </div>
            {marcaRecado && <p className="at-nova__erro" role="alert">{marcaRecado}</p>}
          </section>
        </div>
      )}
      {versao && !gaveta && (() => {
        const ok = new Set(aprovacao?.aprovadas ?? [])
        const falta = aprovacao ? versao.telas.filter((t) => !ok.has(t.id)) : []
        const faltamPc = falta.filter((t) => aparelhoDaTela(t) === 'computador').length
        // A contagem do servidor manda; a divisão por aparelho só aparece quando bate com ela.
        const [cel, pc] = falta.length === faltamAprovar ? [falta.length - faltamPc, faltamPc] : [faltamAprovar, 0]
        return <Botao className="at-proto__aprovadas" onClick={() => void seguirParaContas()}>{textoAprovar(cel, pc, teste ? 'ver o sistema funcionando' : 'abrir as contas')}</Botao>
      })()}

      {erro && <p className="at-nova__erro" role="alert">{erro}</p>}
      {celular && versao && prototipo.linkCelular && (
        <JanelaCelular
          gerar={async () => {
            // Vai o protótipo NAVEGÁVEL (o mesmo do celular ao lado), começando na primeira tela.
            const doc = montarNavegavel(versao.telas, versao.telas[0].id)
            if (!doc) throw new Error('prototipo-invalido')
            if (doc.length > MAX_DOC_CELULAR) throw new Error('grande-para-celular')
            return prototipo.linkCelular!(obra.nome, doc, obra.pasta)
          }}
          whatsapp={prototipo.whatsapp ? (u) => prototipo.whatsapp!(u) : undefined}
          onFechar={() => setCelular(false)}
        />
      )}

      {pedeRelato && (
        <section className="at-proto__convite" aria-label="Conte tudo o que você imagina">
          <div className="at-proto__convite-centro">
            <span className="at-proto__convite-selo">O PROTÓTIPO NASCE DA SUA VOZ</span>
            <h2>Conte tudo o que você imagina.</h2>
            <p>Fale o tempo que quiser, sem pressa, como se contasse para um amigo: o que o sistema faz, quem usa, cada tela, cada botão, o que aparece em cada lista. O Claude desenha <b>todas</b> as telas que você contar, e elas vão aparecendo aqui, uma a uma.</p>
            <span className="at-proto__convite-conta">{relato.trim() ? `${relato.trim().split(/\s+/).length} palavras até agora` : 'Comece pelo microfone aqui embaixo'}</span>
          </div>
          {!vozRelato.suportado && <span className="at-proto__dica">Este computador não liberou o microfone. Pode digitar normalmente.</span>}
          {barra(true)}
        </section>
      )}

      {pronto && !versao && !desenhando && !pedeRelato && (
        <section className="at-proto__palco at-proto__palco--obra" aria-label="Telas sendo desenhadas">
          <Trabalhando titulo="O Atlas está começando a desenhar as suas telas" segundos={480} etapas={['Lendo tudo o que você contou', 'Montando o mapa de telas', 'Desenhando as telas no seu estilo']} />
          <p className="at-proto__ja-contou">Você já contou a sua ideia na etapa 1. Aqui é só acompanhar: as telas aparecem uma a uma e, quando ficarem prontas, <strong className="at-proto__destaque">você navega e pede o que quiser mudar.</strong></p>
        </section>
      )}

      {desenhando && (
        <section className="at-proto__palco at-proto__palco--obra" aria-label="Telas sendo desenhadas">
          <Trabalhando titulo="O Claude está desenhando as telas" segundos={480} andamento={prototipo.progresso ? (seg) => { const prontas = mapaAoVivo.filter((m) => prontasAoVivo.has(m.id)).length; return andamento?.tempo ? andamentoDoDesenho({ agoraMs: Date.now(), total: mapaAoVivo.length, prontas, tempo: andamento.tempo }) : andamentoDoDesenho({ segundos: seg, total: mapaAoVivo.length, prontas, segundosAteMapa: mapaSaiuEm.current, parado: !!andamento?.parado }) } : undefined} etapas={['Lendo tudo o que você contou', 'Montando o mapa de telas: nada do que você falou fica de fora', 'Desenhando as telas, em lotes, no seu estilo', 'Ligando as telas entre si para dar para navegar', 'Caprichando nos detalhes e conferindo tudo']} />
          <p className="at-proto__ja-contou">Você já contou a sua ideia na etapa 1. Aqui é só acompanhar: as telas aparecem uma a uma e, quando ficarem prontas, <strong className="at-proto__destaque">você navega e pede o que quiser mudar.</strong></p>
          {prontasEmOrdem.length > 0 && mapaAoVivo.length > 0 && (
            <div className="at-proto__ja-navegar" role="status" aria-label="Já dá para navegar">
              <div>
                <b>{prontasEmOrdem.length} de {mapaAoVivo.length} telas prontas · o caminho principal primeiro</b>
                <span>Você já pode tocar, navegar e pedir mudança. Não precisa esperar as {mapaAoVivo.length}: as outras aparecem uma a uma.</span>
              </div>
              <Botao onClick={() => setPlayEm(prontasEmOrdem[0].id)}><Icone nome="play" tamanho={16} /> Navegar agora</Botao>
            </div>
          )}
          {contasNoDesenho && <ContasNoDesenho pasta={obra.pasta} situacao={contasNoDesenho.situacao} onLigar={contasNoDesenho.onLigar} aoResolver={setContasResolvidas} />}
          {/* Luiz, 18/12/2026 (canvas EsperaPerguntas): depois das contas, as perguntas das regras do negócio. */}
          {prototipo.perguntasDasRegras && prototipo.responderRegra && (!contasNoDesenho || contasResolvidas) && (
            <PerguntasNoDesenho pasta={obra.pasta} carregar={(x) => prototipo.perguntasDasRegras!(x)} responder={(x, id, r) => prototipo.responderRegra!(x, id, r)} passo={contasNoDesenho ? '2 DE 2' : undefined} />
          )}
          {aoVivoDosDois && (
            <div className="at-proto__abas-vivo" role="tablist" aria-label="Telas por aparelho">
              {(['celular', 'computador'] as const).map((a) => (
                <button key={a} type="button" role="tab" aria-selected={a === abaVista} className={`at-proto__aparelho ${a === abaVista ? 'at-proto__aparelho--on' : ''}`} onClick={() => setAbaAoVivo(a)}>
                  <Icone nome={a === 'celular' ? 'celular' : 'computador'} tamanho={18} />
                  <span>{a === 'celular' ? `Celular · ${nCelular}` : `Computador · ${nComputador}`}</span>
                </button>
              ))}
            </div>
          )}
          {mapaAoVivo.length > 0
            ? <ul className={`at-proto__galeria ${abaVista === 'computador' && (aoVivoDosDois || nComputador > 0) ? 'at-proto__galeria--computador' : ''}`} aria-label="Mapa de telas">
                {mapaVisto.map((m) => {
                  const pronta = prontasAoVivo.get(m.id)
                  const doc = pronta ? montarSrcDoc(pronta.html) : null
                  return (
                    <li key={m.id} className={`at-proto__miniatura ${pronta ? 'at-proto__miniatura--pronta' : ''}`}>
                      <div className={aparelhoDaTela(m) === 'computador' ? 'at-proto__mini-computador' : 'at-proto__mini-celular'}>
                        {doc ? <iframe title={`Miniatura: ${m.nome}`} sandbox={SANDBOX_PREVIEW} srcDoc={doc} referrerPolicy="no-referrer" tabIndex={-1} /> : <div className="at-proto__mini-vazio"><span className="at-prog__vivo" aria-hidden="true" /><span className="at-proto__mini-fila">na fila</span></div>}
                      </div>
                      <span>{m.nome}</span>
                    </li>
                  )
                })}
              </ul>
            // Luiz (18/12/2026 05h47): sem a cena do pintor. Antes do mapa, as molduras já aparecem com o laser passando.
            : <ul className={`at-proto__galeria ${abaVista === 'computador' ? 'at-proto__galeria--computador' : ''}`} aria-label="Preparando o mapa de telas">
                {[0, 1, 2, 3, 4].map((n) => (
                  <li key={n} className="at-proto__miniatura">
                    <div className={abaVista === 'computador' ? 'at-proto__mini-computador' : 'at-proto__mini-celular'}>
                      <div className="at-proto__mini-vazio"><span className="at-prog__vivo" aria-hidden="true" /><span className="at-proto__mini-fila">lendo a ideia</span></div>
                    </div>
                    <span aria-hidden="true">{'\u00a0'}</span>
                  </li>
                ))}
              </ul>}
        </section>
      )}

      {versao && comparando && prototipo.versoesDaTela && (() => {
        const t = versao.telas.find((x) => x.id === comparando)
        return t ? <VersoesDaTela tela={t} carregar={() => prototipo.versoesDaTela!(obra.pasta, t.id)} onEscolher={(v) => escolherVersao(t.id, v)} onMisturar={(x) => misturarVersoes(t, x)} onFechar={() => setComparando(null)} /> : null
      })()}

      {pronta && (
        <div className="at-proto__pronta" role="status" aria-label="Mudança pronta">
          <Icone nome="check" tamanho={18} />
          <span><b>Pronto.</b> {pronta.resposta}</span>
          <button type="button" onClick={() => { const n = pronta.antes; setPronta(null); void prototipo.voltar(obra.pasta, n).then(setEstado, (x) => setErro(recadoDoErroProto(x))) }}><Icone nome="seta-esquerda" tamanho={14} /> Desfazer</button>
          <button type="button" className="at-proto__pronta-x" aria-label="Fechar o aviso" onClick={() => setPronta(null)}><Icone nome="x" tamanho={14} /></button>
        </div>
      )}
      {versao && !comparando && vista === 'navegar' && tela && (
        <section className={`at-proto__palco${pronta ? ' at-proto__palco--mudou' : ''}`} aria-label="Preview do celular">
          {temOsDois && (
            <div className="at-proto__aparelhos" role="group" aria-label="Ver o protótipo em">
              {(['celular', 'computador'] as const).map((a) => {
                const n = doAparelho(a).length
                return (
                  <button key={a} type="button" aria-pressed={a === aparelho} className={`at-proto__aparelho ${a === aparelho ? 'at-proto__aparelho--on' : ''}`}
                    onClick={() => { if (a !== aparelho) setAba(doAparelho(a)[0]?.id ?? '') }}>
                    <Icone nome={a === 'celular' ? 'celular' : 'computador'} tamanho={18} />
                    {a === 'celular' ? 'Celular' : 'Computador'} · {n} {n === 1 ? 'tela' : 'telas'}
                  </button>
                )
              })}
            </div>
          )}
          <div className="at-proto__abas" role="tablist" aria-label="Telas do sistema">
            {telasAqui.map((t) => (
              <button key={t.id} type="button" role="tab" aria-selected={t.id === tela.id} className={`at-proto__aba ${t.id === tela.id ? 'at-proto__aba--on' : ''}`} onClick={() => setAba(t.id)} title={t.origem ? `Veio da aba ${t.origem} da sua planilha` : undefined}>{t.nome}</button>
            ))}
          </div>
          {(() => {
            const pontos = conferirTelas(versao.telas)
            const grupo = (rotulo: string, itens: ItemConferencia[], prim: boolean) => itens.length > 0 && (
              <div className="at-proto__conf-grupo" role="group" aria-label={rotulo}>
                <div className="at-proto__conf-cab"><b>{rotulo}</b>{itens.length > 1 && <button type="button" className={prim ? 'at-proto__conf-todos' : 'at-proto__conf-todos at-proto__conf-todos--sec'} onClick={() => criar(itens)}>Criar {itens.length === 2 ? 'as 2' : `as ${itens.length}`}</button>}</div>
                <ul>{itens.map((x) => <li key={x.titulo}><span>{x.titulo}</span><button type="button" aria-label={`Criar: ${x.titulo}`} onClick={() => criar([x])}><Icone nome="mais" tamanho={12} /> Criar</button></li>)}</ul>
              </div>
            )
            return (
              <>
                <div className={`at-proto__conf${pontos.length ? ' at-proto__conf--pontos' : ''}`} role="status" aria-label="Conferência do Atlas">
                  <Icone nome={pontos.length && !arrumando ? 'alerta' : 'check'} tamanho={16} />
                  {pontos.length === 0
                    ? <span>Conferi as {versao.telas.length} telas: tudo certo (botões, larguras e letras).</span>
                    : arrumando
                      ? <span><b>{pontos.length === 1 ? '1 ponto' : `${pontos.length} pontos`}:</b> {pontos.slice(0, 2).map((p) => `${p.tela}: ${p.texto}`).join(' ')} O Atlas está arrumando sozinho.</span>
                      : <>
                          <span><b>{pontos.length === 1 ? '1 ponto para conferir' : `${pontos.length} pontos para conferir`}:</b> {pontos.slice(0, 3).map((p) => `${p.tela}: ${p.texto}`).join(' ')}{pontos.length > 3 ? ' …' : ''}</span>
                          <button type="button" className="at-proto__conf-btn" onClick={() => setPedido(pedidoDaConferencia(pontos))}>Pedir para corrigir</button>
                        </>}
                </div>
                {falta && (falta.faltam.length > 0 || falta.estados.length > 0) && (
                  <div className="at-proto__conf-falta">
                    {grupo('Você falou, mas ainda não tem tela', falta.faltam, true)}
                    {grupo('Situações que faltam', falta.estados, false)}
                  </div>
                )}
                {equipe.length > 0 && (
                  <div className="at-proto__conf-falta">
                    <div className="at-proto__conf-grupo at-proto__equipe" role="group" aria-label="A equipe comentou pelo link">
                      <div className="at-proto__conf-cab"><b>A equipe comentou pelo link</b></div>
                      <ul>{equipe.map((c) => (
                        <li key={c.id}>
                          <span><b>{c.nome}</b>{c.tela ? ` · ${c.tela}` : ''}: {c.texto}</span>
                          <span className="at-proto__equipe-acoes">
                            <button type="button" aria-label={`Virar pedido: ${c.texto}`} onClick={() => tirarDaEquipe(c, true)}><Icone nome="mais" tamanho={12} /> Virar pedido</button>
                            <button type="button" className="at-proto__equipe-nao" aria-label={`Agora não: ${c.texto}`} onClick={() => tirarDaEquipe(c, false)}>Agora não</button>
                          </span>
                        </li>
                      ))}</ul>
                    </div>
                  </div>
                )}
              </>
            )
          })()}
          <div className="at-proto__ferramentas">
            <button type="button" className="at-proto__voltar" aria-label="Voltar à tela anterior" disabled={idsCaminho.length < 2}
              onClick={() => { if (idsCaminho.length < 2) return; voltando.current = true; setIrParaTela((p) => ({ id: idsCaminho[idsCaminho.length - 2], n: (p?.n ?? 0) + 1 })) }}><Icone nome="seta-esquerda" tamanho={16} /></button>
            <nav className="at-proto__caminho" aria-label="Caminho">
              {idsCaminho.slice(-3).map((id, i, l) => (
                <span key={`${id}-${i}`}>{i > 0 && <span className="at-proto__caminho-sep" aria-hidden="true">›</span>}{i === l.length - 1 ? <b>{nomeNoCaminho(id)}</b> : nomeNoCaminho(id)}</span>
              ))}
            </nav>
            <button type="button" aria-pressed={realce} className={`at-proto__ferr ${realce ? 'at-proto__ferr--on' : ''}`} onClick={() => setRealce((r) => !r)}><Icone nome="alvo" tamanho={16} />Onde dá para tocar?</button>
          </div>
          {aparelho === 'computador'
            ? <ComputadorPreview telas={telasAqui} inicial={tela.id} realce={realce} aviso={aviso} titulo={`Tela ${tela.nome} no computador (dá para clicar e navegar)`} />
            : <CelularPreview html={tela.html} telas={telasAqui} inicial={tela.id} realce={realce} aviso={aviso} titulo={`Tela ${tela.nome} no celular (dá para tocar e navegar)`} />}
          {!semDicas && (
            <DicaDoAtlas key={tela.id} dicas={dicasDaTela(tela, versao.telas)} onDispensar={() => setSemDicas(true)}
              onUsar={(d) => { if (d.tipo === 'versoes' && prototipo.versoesDaTela) { setComparando(tela.id); return } setPedido(d.pedido); setGaveta(true); requestAnimationFrame(() => { const c = document.getElementById('pedido') as HTMLTextAreaElement | null; c?.focus(); c?.setSelectionRange(c.value.length, c.value.length) }) }} />
          )}
        </section>
      )}

      {verVersoes && estado.versoes.length > 1 && (
        <GavetaVersoes versoes={estado.versoes} atual={estado.atual} ocupado={ocupado} onVoltar={irPara} onFechar={() => setVerVersoes(false)} />
      )}

      {versao && !comparando && vista === 'quadro' && (
        <QuadroDeTelas telas={versao.telas} aparelho={quadroDosDois ? aparelhoVisto : undefined} marcada={marcada} onMarcar={(id) => { setMarcada(id); setApontado(null); if (id) abrirGaveta(false) }}
          onApontar={(tela, pedaco) => setApontado(pedaco ? { tela, pedaco } : null)} localizar={localizarPedaco} onUsar={(id) => setPlayEm(id)} />
      )}

      {playEm && telasDoPlay.length > 0 && (
        <UsarSistema obraNome={obra.nome} telas={telasDoPlay} inicial={playEm} onFechar={() => setPlayEm(null)}
          regras={regras} aprovadas={aprovacao?.aprovadas}
          onSeguir={() => { setPlayEm(null); void seguirParaContas() }} rotuloSeguir={teste ? 'Próximo passo: ver o sistema funcionando →' : undefined}
          historico={[...estado.versoes].sort((x, y) => x.numero - y.numero).slice(1).map((v) => ({ texto: v.pedido || v.resumo, em: v.em }))}
          fila={prototipo.pedir && prototipo.filaPedidos ? { pedir: (tela, texto, completo) => prototipo.pedir!(obra.pasta, tela, texto, completo), ler: () => prototipo.filaPedidos!(obra.pasta), refazer: prototipo.refazerPedido ? (id) => prototipo.refazerPedido!(obra.pasta, id) : undefined } : undefined}
          onPedidosProntos={() => { void prototipo.estado(obra.pasta).then((e) => setEstado((x) => (e.versoes.length >= x.versoes.length ? e : x)), () => {}) }}
          onTrocarTexto={prototipo.trocarTexto ? async (tela, de, para) => {
            const antes = estado.atual
            const r = await prototipo.trocarTexto!(obra.pasta, tela, de, para)
            if (!r) return null
            setEstado(r.estado)
            return { rapido: true, desfazer: async () => { setEstado(await prototipo.voltar(obra.pasta, antes)) } }
          } : undefined}
          onTrocarCor={prototipo.trocarCor ? async (cor) => {
            const antes = estado.atual
            const r = await prototipo.trocarCor!(obra.pasta, cor)
            if (!r) return null
            setEstado(r.estado)
            return { rapido: true, telas: r.rapido?.telas, desfazer: async () => { setEstado(await prototipo.voltar(obra.pasta, antes)) } }
          } : undefined}
          onSalvarPrevia={prototipo.escolherVersao ? async (tela, html, resumo) => {
            const antes = estado.atual
            setEstado(await prototipo.escolherVersao!(obra.pasta, tela, html, resumo, 'edicao'))
            return { rapido: true, desfazer: async () => { setEstado(await prototipo.voltar(obra.pasta, antes)) } }
          } : undefined}
          onAnotarRegra={prototipo.anotarRegra ? async (tela, texto) => { setRegras(await prototipo.anotarRegra!(obra.pasta, tela, texto)) } : undefined}
          onTirarRegra={prototipo.tirarRegra ? async (tela, k) => { setRegras(await prototipo.tirarRegra!(obra.pasta, tela, k)) } : undefined}
          onAprovar={prototipo.aprovar ? async (ids) => { setAprovacao(await prototipo.aprovar!(obra.pasta, ids)) } : undefined}
          missoes={prototipo.missoes ? () => prototipo.missoes!(obra.pasta) : undefined}
          onMandar={async (texto, telaId) => {
            setErro('')
            setMsgs((m) => [...m, { quem: 'VOCÊ', txt: 'Mandei um pedido de mudança do teste do protótipo.' }])
            const antes = estado.atual
            try {
              const r = await prototipo.ajustar(obra.pasta, texto, telaId ? { tela: telaId } : undefined)
              // Grupo D: pedidos andam juntos e podem voltar fora de ordem; fica sempre a versão mais nova.
              setEstado((e) => (r.estado.versoes.length >= e.versoes.length ? r.estado : e))
              setMsgs((m) => [...m, { quem: 'CLAUDE', txt: r.resposta }])
              // Mudança pequena (17/12/2026): Desfazer volta à versão de antes, sem apagar nada.
              return r.rapido ? { rapido: true, telas: r.rapido.telas, desfazer: async () => { setEstado(await prototipo.voltar(obra.pasta, antes)) } } : undefined
            } catch (x) { if (!/\bocupado\b/.test(String((x as Error)?.message ?? x))) setErro(recadoDoErroProto(x)); throw x }
          }} />
      )}

      {!pedeRelato && !desenhando && pronto && versao && !gaveta && (
        <div className="at-proto__fala" role="group" aria-label="Pedir mudança nas telas">
          {(() => { const ult = [...msgs].reverse().find((m) => m.quem === 'CLAUDE'); return ult && msgs.length > vistas ? <div className="at-proto__fala-balao" role="status"><b>CLAUDE</b><span>{ult.txt}</span><button type="button" aria-label="Fechar o recado" onClick={() => setVistas(msgs.length)}><Icone nome="x" tamanho={14} /></button></div> : null })()}
          <button type="button" className="at-proto__fala-mic" aria-label="Pedir mudança falando" onClick={() => abrirGaveta(true)}><Icone nome="microfone" tamanho={26} /></button>
          {/* 18/12/2026: uma barra de vidro no centro, embaixo; os pedidos já feitos viram um número discreto. */}
          <button type="button" className="at-proto__fala-txt" aria-label="Pedir mudança escrevendo: Fale o que quer mudar nas telas" onClick={() => abrirGaveta(false)}>Fale o que quer mudar nas telas</button>
          {msgs.some((m) => m.quem === 'VOCÊ') && <span className="at-proto__fala-conta">{msgs.filter((m) => m.quem === 'VOCÊ').length === 1 ? '1 pedido' : `${msgs.filter((m) => m.quem === 'VOCÊ').length} pedidos`}</span>}
        </div>
      )}
      {!pedeRelato && gaveta && (
        <aside className="at-proto__gaveta" aria-label="Pedidos ao Atlas">
          <div className="at-proto__gaveta-cab">
            <b>Pedir mudança</b>
            <button type="button" className="at-proto__gaveta-x" aria-label="Fechar os pedidos" onClick={() => { if (gravando) alternar(); setGaveta(false); setVistas(msgs.length) }}><Icone nome="x" tamanho={18} /></button>
          </div>
          <form className="at-proto__gaveta-form" onSubmit={(e) => { e.preventDefault(); void enviar() }}>
            {marcada && versao && (() => { const n = versao.telas.findIndex((t) => t.id === marcada); return n >= 0 ? <span className="at-proto__chip-tela"><span>{apontado && apontado.tela === marcada ? `TELA ${n + 1} · ${apontado.pedaco}` : `TELA ${n + 1}`}</span><button type="button" aria-label="Tirar a tela do pedido" onClick={() => { setMarcada(null); setApontado(null) }}><Icone nome="x" tamanho={12} /></button></span> : null })()}
            {marcada && !(apontado && apontado.tela === marcada) && <span className="at-proto__dica">Toque num pedaço da tela marcada para dizer exatamente o que mudar, ou fale sobre a tela toda.</span>}
            <label htmlFor="pedido" className="at-proto__so-leitor">Pedir ajuste</label>
            <textarea id="pedido" value={pedido} onChange={(e) => setPedido(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void enviar() } }} placeholder="Fale ou escreva o que quer mudar: “troque a cor”, “crie uma tela de estoque”…" />
            {!suportado && <span className="at-proto__dica">Este computador não liberou o microfone. Pode digitar normalmente.</span>}
            {prints.length > 0 && <span className="at-proto__dica">Vai junto: {prints.join(', ')}</span>}
            <div className="at-proto__gaveta-acoes">
              <Microfone gravando={gravando} onAlternar={alternar} className="at-proto__gaveta-mic" />
              {arquivos && (
                <span className="at-proto__clipe-dica">
                  <button type="button" className="at-proto__clipe" aria-label="Mandar foto ou print" aria-describedby="at-dica-clipe" onClick={() => void anexar()}><Icone nome="clipe" tamanho={18} /></button>
                  <span role="tooltip" id="at-dica-clipe">Print de exemplo: mande o print de um app ou site que você gosta e diga o que quer igual. O Claude olha a imagem ao ajustar as telas.</span>
                </span>
              )}
              <Botao type="submit" disabled={!pedido.trim() || !versao}>Enviar</Botao>
            </div>
          </form>
          {msgs.length > 0 && (
            <section className="at-proto__historico" aria-label="Seus pedidos">
              <span className="at-proto__historico-tit">SEUS PEDIDOS</span>
              <ul className="at-proto__msgs" aria-live="polite" aria-label="Conversa com o Claude">
                {[...msgs].reverse().map((m, i) => (
                  <li key={`${msgs.length - i}`} className={`at-proto__msg ${m.quem === 'VOCÊ' ? 'at-proto__msg--eu' : ''}`}>
                    <b>{m.quem}</b>{m.txt}
                    {m.estado && <span className={`at-proto__msg-estado at-proto__msg-estado--${m.estado}`}>{m.estado === 'fazendo' ? 'FAZENDO' : m.estado === 'pronto' ? 'PRONTO' : 'NÃO DEU'}</span>}
                    {m.opcoes && m.opcoes.length > 0 && (
                      <span className="at-proto__msg-opcoes">{m.opcoes.map((o) => <button key={o} type="button" onClick={() => responder(m, o)}>{o}</button>)}</span>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </aside>
      )}
    </div>
  )
}
