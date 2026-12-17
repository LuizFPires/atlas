// "Usar o sistema" (P5, aprovado pelo Luiz em 24/11/2026): o protótipo em tela cheia, como se fosse de verdade. Setas e números
import { Esperando } from '../ui/Progresso'
// passam de tela em tela; a bolinha verde piscando mostra o que já funciona. Ferramentas no canto de baixo à direita (Luiz, 29/11/2026):
// Marcar um ponto, Pedir mudança nesta tela (fica aqui mesmo, falando) e Testar com missões, cada uma com um balão no hover.
// Marcações (Milestone 40): "Marcar um ponto" põe um pino onde a pessoa tocar; o Atlas diz o que há ali (ajustar o que existe,
// desenhar o que falta ou criar algo novo) e sugere a ação (Aceitar, Sugerir outra, Editar por texto ou voz). Todas vão juntas em
// "Mandar para o Atlas fazer", que vira uma versão nova do protótipo. O HTML da tela continua só no iframe (sandbox só com o script do Atlas, por nonce; as telas não rodam script): o ponto
// é medido no quadro de fora (nunca dentro da tela).
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { textoDaTrava } from './explicar-trava'
import { Icone, Microfone, useVoz } from '../ui'
import { CelularPreview, ComputadorPreview } from './Prototipo'
import { aparelhoDaTela, montarSrcDoc, SANDBOX_PREVIEW, type Missao, type SugestaoMarcacao, type TelaDesenhada } from './ponte-prototipo'
import { ALTURA_CELULAR, ALTURA_COMPUTADOR, LARGURA_CELULAR, LARGURA_COMPUTADOR } from './tamanhos-tela'

interface Props {
  obraNome: string
  telas: TelaDesenhada[]
  inicial: string
  onFechar: () => void
  /** O Atlas olha o ponto e sugere. Sem: a marcação pede o texto direto. */
  sugerir?: (telaId: string, x: number, y: number) => Promise<SugestaoMarcacao>
  /** Manda todas as marcações juntas (vira uma versão nova). */
  /** tela = o pedido é de uma tela só (a mudança pequena é feita só nela, em segundos). Rápido: devolve como desfazer (17/12/2026). */
  onMandar?: (pedido: string, tela?: string) => Promise<void | { rapido?: boolean; telas?: number; desfazer?: () => Promise<void> }>
  /** Intervalo entre as tentativas quando o Atlas está ocupado com outro pedido da obra (testes usam pouco). */
  esperaOcupadoMs?: number
  /** Missões de teste (Luiz, 29/11/2026): sem, o botão "Testar com missões" não aparece. */
  missoes?: () => Promise<Missao[]>
  /** Modo Editar · Texto (17/12/2026): troca na hora; null = não achou e a tela pede ao Claude. */
  onTrocarTexto?: (tela: string, de: string, para: string) => Promise<null | { rapido?: boolean; desfazer?: () => Promise<void> }>
  /** Modo Editar · Regra: as regras anotadas em cada tela, e anotar/tirar. */
  regras?: Record<string, string[]>
  onAnotarRegra?: (tela: string, texto: string) => Promise<void>
  onTirarRegra?: (tela: string, indice: number) => Promise<void>
  /** Modo Aprovar: as telas aprovadas (ids) e aprovar uma, várias ou todas. */
  aprovadas?: string[]
  onAprovar?: (ids: string[] | 'todas') => Promise<void>
}

type Modo = 'navegar' | 'editar' | 'aprovar'
type Ferramenta = 'texto' | 'cor' | 'ordem' | 'regra' | 'falar'
const FERRAMENTAS: { id: Ferramenta; nome: string; icone: 'lapis' | 'paleta' | 'lista' | 'alfinete' | 'microfone' }[] = [
  { id: 'texto', nome: 'Texto', icone: 'lapis' }, { id: 'cor', nome: 'Cor', icone: 'paleta' }, { id: 'ordem', nome: 'Ordem', icone: 'lista' },
  { id: 'regra', nome: 'Regra', icone: 'alfinete' }, { id: 'falar', nome: 'Falar', icone: 'microfone' },
]
const SEM_REGRAS: Record<string, string[]> = {}
const NENHUMA: string[] = []
const CORES = ['#6B5443', '#0F6B5C', '#2B4C7E', '#8A3B5C', '#C48A2C', '#1F1F1F']

interface Marca {
  id: number
  telaId: string
  x: number
  y: number
  fase: 'olhando' | 'sugestao' | 'escrevendo' | 'guardada'
  tipo: SugestaoMarcacao['tipo']
  alvo: string
  sugestoes: string[]
  idx: number
  texto: string
  /** A sugestão do Atlas ainda está chegando (em segundo plano; a pessoa já pode falar). */
  buscando?: boolean
  /** Pedido para a tela toda (sem ponto): o microfone do canto, ou o aviso de trava da missão. */
  geral?: boolean
}

const TIPO: Record<SugestaoMarcacao['tipo'], { rotulo: string; classe: string; sobre: (alvo: string) => string; pergunta: string }> = {
  ajustar: { rotulo: 'AJUSTAR O QUE JÁ EXISTE', classe: 'ajustar', sobre: (a) => `${a ? `"${a}"` : 'Isto'} já funciona. Diga o que mudar e o Atlas ajusta.`, pergunta: 'O que você quer mudar aqui?' },
  desenhar: { rotulo: 'DESENHAR O QUE FALTA', classe: 'desenhar', sobre: (a) => `${a ? `"${a}"` : 'Isto'} ainda não leva a lugar nenhum. Diga o que deve acontecer e o Atlas desenha.`, pergunta: 'O que deve acontecer quando tocar aqui?' },
  criar: { rotulo: 'CRIAR ALGO NOVO AQUI', classe: 'criar', sobre: () => 'Aqui não tem nada ainda. Diga o que você quer neste lugar e o que ele faz.', pergunta: 'O que você quer neste lugar?' },
}

const tamanho = (t: TelaDesenhada) => (aparelhoDaTela(t) === 'computador' ? { w: LARGURA_COMPUTADOR, h: ALTURA_COMPUTADOR } : { w: LARGURA_CELULAR, h: ALTURA_CELULAR })

export function UsarSistema({ obraNome, telas, inicial, onFechar, sugerir, onMandar, missoes, esperaOcupadoMs = 5000, onTrocarTexto, regras = SEM_REGRAS, onAnotarRegra, onTirarRegra, aprovadas = NENHUMA, onAprovar }: Props) {
  const aberto = useRef(true)
  useEffect(() => () => { aberto.current = false }, [])
  const [i, setI] = useState(Math.max(0, telas.findIndex((t) => t.id === inicial)))
  const [realce, setRealce] = useState(true)
  const [marcando, setMarcando] = useState(false)
  const [marcas, setMarcas] = useState<Marca[]>([])
  const [ed, setEd] = useState<number | null>(null)
  const [trabalhando, setTrabalhando] = useState(false)
  const [aviso, setAviso] = useState('')
  const [desfazer, setDesfazer] = useState<null | (() => Promise<void>)>(null)
  const [mudou, setMudou] = useState(false)
  // Modos do carrossel (Luiz, 17/12/2026): Navegar, Editar (ferramentas ao lado) e Aprovar.
  const [modo, setModo] = useState<Modo>('navegar')
  const [ferramenta, setFerramenta] = useState<Ferramenta>('texto')
  const [tocado, setTocado] = useState('')
  const [trocarPor, setTrocarPor] = useState('')
  const [novaRegra, setNovaRegra] = useState('')
  const [editou, setEditou] = useState(0)
  const [falha, setFalha] = useState('')
  const [esperando, setEsperando] = useState(false) // o Atlas faz outro pedido desta obra: as marcações vão em seguida
  const [geo, setGeo] = useState({ left: 0, top: 0, escala: 1 })
  // Missões de teste: a lista vem do Atlas; `feitos` = passos já cumpridos da missão da vez; `travou` = aviso de "parece que travou".
  const [mis, setMis] = useState<{ aberto: boolean; lista: Missao[] | null; erro: string; atual: number; feitos: number; fim: Record<string, 'certo' | 'pulada'> }>({ aberto: false, lista: null, erro: '', atual: 0, feitos: 0, fim: {} })
  const [travou, setTravou] = useState<'falta' | 'tempo' | null>(null)
  // Web (Luiz, 30/11/2026, quadro WebJunto): a tela do computador ocupa quase tudo; a numeração vai para uma faixa fina embaixo,
  // com prévia ao passar o mouse, e "Telas" abre o painel com todas. A tela de celular continua como antes.
  const [painelTelas, setPainelTelas] = useState(false)
  const [busca, setBusca] = useState('')
  const [previa, setPrevia] = useState<{ j: number; x: number } | null>(null)
  // Fluidez (Luiz, 29/11/2026: "muito lento"): as vizinhas só desenham depois que a pessoa para de trocar de tela (350 ms).
  const [assentada, setAssentada] = useState(-1)
  // A prévia conta qual tela está aberta (script do Atlas com nonce; o HTML das telas continua sem script). Tocar num botão
  // dentro do protótipo muda `i` sem recarregar; os números e as setas do app mandam a prévia para a tela pedida (irPara).
  const [nonce] = useState(() => Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join(''))
  const [abriu, setAbriu] = useState(() => telas[Math.max(0, telas.findIndex((x) => x.id === inicial))]?.id ?? '')
  const [irPara, setIrPara] = useState<{ id: string; n: number } | null>(null)
  const proximo = useRef(1)
  const fechar = useRef<HTMLButtonElement>(null)
  const aparelho = useRef<HTMLDivElement>(null)
  const t = telas[Math.min(i, telas.length - 1)]
  const total = telas.length
  // Chegou na tela do próximo passo da missão: ele fica verde sozinho; no último, a missão "deu certo".
  const avancar = useCallback((telaId: string) => setMis((x) => {
    const m = x.aberto && x.lista ? x.lista[x.atual] : undefined
    if (!m || x.fim[m.id] || x.feitos >= m.passos.length || m.passos[x.feitos].tela !== telaId) return x
    const feitos = x.feitos + 1
    return { ...x, feitos, fim: feitos >= m.passos.length ? { ...x.fim, [m.id]: 'certo' } : x.fim }
  }), [])
  const vai = useCallback((j: number) => {
    const alvo = telas[j]
    if (!alvo) return
    setI(j)
    avancar(alvo.id)
    const naPrevia = telas.find((x) => x.id === abriu)
    if (naPrevia && aparelhoDaTela(naPrevia) === aparelhoDaTela(alvo)) setIrPara((r) => ({ id: alvo.id, n: (r?.n ?? 0) + 1 }))
    else { setAbriu(alvo.id); setIrPara(null) }
  }, [telas, abriu, avancar])
  const aoMudarTela = useCallback((id: string) => {
    const j = telas.findIndex((x) => x.id === id)
    if (j >= 0) { setI(j); avancar(id) } // "falta" (ainda não desenhada): fica na última tela conhecida
    else if (id === 'falta') setTravou((v) => v ?? 'falta') // na missão, botão sem destino vira aviso (o efeito abaixo filtra)
  }, [telas, avancar])
  const editando = marcas.find((m) => m.id === ed) ?? null
  useEffect(() => { const h = setTimeout(() => setAssentada(i), 350); return () => clearTimeout(h) }, [i])
  // Ao abrir uma marcação, o cursor já vai para o campo: a pessoa fala ou escreve na hora (Luiz, 29/11/2026).
  useEffect(() => { if (ed === null) return; const t = setTimeout(() => document.getElementById('at-nota')?.focus(), 0); return () => clearTimeout(t) }, [ed])
  const voz = useVoz((falado) => {
    if (ed !== null) setMarcas((ms) => ms.map((m) => (m.id === ed ? { ...m, texto: [m.texto, falado].filter(Boolean).join(' ') } : m)))
    else if (modo === 'editar' && ferramenta === 'falar' && falado.trim()) void pedirDireto(falado.trim(), t.id) // Falar: cada fala vira pedido desta tela
  })

  // ---- Modos Editar e Aprovar (Luiz, 17/12/2026) ----
  const [aprovadasAqui, setAprovadasAqui] = useState<string[]>(aprovadas)
  // A lista de fora mudou de verdade (outra versão): fica a de fora (ajuste durante a renderização, sem efeito).
  const chaveAprovadas = aprovadas.join(',')
  const [chaveVista, setChaveVista] = useState(chaveAprovadas)
  if (chaveVista !== chaveAprovadas) { setChaveVista(chaveAprovadas); setAprovadasAqui(aprovadas) }
  const pronto = (r: void | null | { rapido?: boolean; telas?: number; desfazer?: () => Promise<void> }) => {
    setEditou((n) => n + 1)
    if (r && r.rapido) {
      setAviso((r.telas ?? 0) > 1 ? `A mudança já está nas ${r.telas} telas.` : 'A mudança já está na tela.')
      if (r.desfazer) { const d = r.desfazer; setDesfazer(() => d) }
      setMudou(true); setTimeout(() => setMudou(false), 3500)
    } else setAviso('O ajuste foi feito.')
  }
  async function pedirDireto(pedido: string, tela: string) {
    if (!onMandar) return
    setTrabalhando(true); setFalha(''); setAviso(''); setDesfazer(null)
    try { pronto(await onMandar(pedido, tela)) } catch (e) { setFalha(textoDaTrava(e, 'Não consegui fazer essa mudança agora. Tente de novo.')) } finally { setTrabalhando(false) }
  }
  const nomeDaTela = () => `a tela ${i + 1} (${t.nome})`
  const trocarTexto = async () => {
    const de = tocado, para = trocarPor.trim()
    if (!de || !para || de === para) return
    setTocado(''); setTrocarPor('')
    const r = onTrocarTexto ? await onTrocarTexto(t.id, de, para).catch(() => null) : null
    if (r) { pronto(r); return }
    await pedirDireto(`Em ${nomeDaTela()}, troque o texto "${de}" por "${para}".`, t.id)
  }
  const mover = (para: 'cima' | 'baixo' | 'tirar') => {
    const item = tocado
    if (!item) return
    setTocado('')
    void pedirDireto(para === 'tirar' ? `Em ${nomeDaTela()}, tire o item "${item}".` : `Em ${nomeDaTela()}, mova o item "${item}" uma posição para ${para === 'cima' ? 'cima' : 'baixo'}.`, t.id)
  }
  const trocarCor = (cor: string) => void pedirDireto(`Troque a cor de destaque para ${cor} em todas as telas (botões, links e realces), mantendo o resto do visual.`, t.id)
  const anotar = async () => {
    const texto = novaRegra.trim()
    if (!texto || !onAnotarRegra) return
    setNovaRegra('')
    try { await onAnotarRegra(t.id, texto); setEditou((n) => n + 1) } catch (e) { setFalha(textoDaTrava(e, 'Não consegui anotar a regra agora.')) }
  }
  const aprovar = async (ids: string[] | 'todas') => {
    if (!onAprovar) return
    setAprovadasAqui((a) => (ids === 'todas' ? telas.map((x) => x.id) : [...new Set([...a, ...ids])]))
    try { await onAprovar(ids) } catch (e) { setFalha(textoDaTrava(e, 'Não consegui aprovar agora.')) }
    if (ids !== 'todas') { const j = telas.findIndex((x, k) => k > i && !aprovadasAqui.includes(x.id) && !ids.includes(x.id)); if (j >= 0) vai(j) }
  }
  const mudarModo = (m: Modo) => { setModo(m); setTocado(''); setMarcando(false); if (m === 'navegar') setEditou(0) }

  // ---- Missões de teste (Luiz, 29/11/2026: Teste 2 do quadro, aprovado) ----
  const missao = mis.aberto && mis.lista ? mis.lista[mis.atual] ?? null : null
  const terminou = !!missao && mis.feitos >= missao.passos.length
  const naMissao = !!missao && !terminou && !mis.fim[missao.id]
  const comecar = useCallback((lista: Missao[], k: number) => {
    const m = lista[k]
    if (!m) return
    setTravou(null)
    setMis((x) => ({ ...x, lista, atual: k, feitos: 1 }))
    const j = telas.findIndex((x) => x.id === m.passos[0].tela)
    if (j >= 0) vai(j)
  }, [telas, vai])
  // Parado no mesmo passo por 90 s: pergunta se travou (sem tirar a pessoa de onde está).
  useEffect(() => {
    if (!naMissao) return
    const h = setTimeout(() => setTravou((v) => v ?? 'tempo'), 90_000)
    return () => clearTimeout(h)
  }, [naMissao, mis.atual, mis.feitos])
  const abrirMissoes = () => {
    if (!missoes) return
    setMarcando(false); setEd(null)
    if (mis.lista) { setMis((x) => ({ ...x, aberto: true })); return }
    setMis((x) => ({ ...x, aberto: true, erro: '' }))
    missoes().then((lista) => { setMis((x) => ({ ...x, lista })); comecar(lista, 0) }, (e) => setMis((x) => ({ ...x, erro: textoDaTrava(e, 'Não consegui montar as missões agora. Tente de novo daqui a pouco.') })))
  }
  // Tocar num passo: vai para a tela onde ele se faz (a do passo anterior) e retoma dali.
  const irParaPasso = (k: number) => {
    if (!missao) return
    const alvo = k === 0 ? missao.passos[0].tela : missao.passos[k - 1].tela
    setTravou(null)
    setMis((x) => { const fim = { ...x.fim }; delete fim[missao.id]; return { ...x, feitos: Math.max(k, k === 0 ? 1 : k), fim } })
    const j = telas.findIndex((x) => x.id === alvo)
    if (j >= 0) vai(j)
  }
  const esperada = missao ? missao.passos[Math.max(0, Math.min(mis.feitos, missao.passos.length) - 1)].tela : ''
  const foraDoCaminho = naMissao && !!t && t.id !== esperada
  const seguirMissao = (pular: boolean) => {
    if (!mis.lista || !missao) return
    if (pular) setMis((x) => ({ ...x, fim: { ...x.fim, [missao.id]: x.fim[missao.id] ?? 'pulada' } }))
    const k = mis.lista.findIndex((m, idx) => idx > mis.atual && !mis.fim[m.id])
    if (k >= 0) comecar(mis.lista, k)
    else setMis((x) => ({ ...x, atual: x.lista ? x.lista.length : 0 }))
  }

  const anotarTrava = () => {
    if (!t || !missao) return
    const id = proximo.current++
    const prox = missao.passos[mis.feitos]?.texto ?? ''
    const texto = `Na missão "${missao.titulo}", um botão desta tela ainda não leva a lugar nenhum${prox ? ` (o próximo passo era: ${prox})` : ''}. Desenhar o que falta.`
    setMarcas((ms) => [...ms, { id, telaId: t.id, x: 0, y: 0, geral: true, fase: 'guardada', tipo: 'desenhar', alvo: '', sugestoes: [], idx: 0, texto }])
    setTravou(null)
  }
  const falarDaTrava = () => {
    if (!t) return
    const id = proximo.current++
    setMarcas((ms) => [...ms, { id, telaId: t.id, x: 0, y: 0, geral: true, fase: 'escrevendo', tipo: 'criar', alvo: '', sugestoes: [], idx: 0, texto: '' }])
    setEd(id)
    setTravou(null)
  }

  // Onde a tela está desenhada (o iframe reduzido): para pôr os pinos no lugar e medir o toque.
  const medir = useCallback(() => {
    const c = aparelho.current
    const f = c?.querySelector('iframe')
    if (!c || !f || !t) return null
    const rc = c.getBoundingClientRect()
    const rf = f.getBoundingClientRect()
    const escala = rf.width > 0 ? rf.width / tamanho(t).w : 1
    return { rf, g: { left: rf.left - rc.left, top: rf.top - rc.top, escala } }
  }, [t])
  useLayoutEffect(() => {
    const atualizar = () => { const m = medir(); if (m) setGeo(m.g) }
    atualizar()
    window.addEventListener('resize', atualizar)
    return () => window.removeEventListener('resize', atualizar)
  }, [medir, i])

  useEffect(() => {
    fechar.current?.focus()
    const tecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { if (painelTelas) setPainelTelas(false); else if (marcando) setMarcando(false); else onFechar() }
      else if ((e.target as HTMLElement | null)?.tagName === 'TEXTAREA') return
      else if (e.key === 'ArrowRight') vai((i + 1) % total)
      else if (e.key === 'ArrowLeft') vai((i + total - 1) % total)
    }
    document.addEventListener('keydown', tecla)
    return () => document.removeEventListener('keydown', tecla)
  }, [onFechar, total, marcando, vai, i, painelTelas])

  if (!t) return null
  const doMesmo = telas.filter((x) => aparelhoDaTela(x) === aparelhoDaTela(t))
  const web = aparelhoDaTela(t) === 'computador'
  const irPelaLista = (j: number) => { setPainelTelas(false); setBusca(''); setPrevia(null); vai(j) }
  const numeros = (cls: string) => (
    <div className={cls} role="group" aria-label="Telas">
      {web && <span className="at-play__faixa-rot" aria-hidden="true">TELAS</span>}
      {telas.map((x, j) => (
        <button key={x.id} type="button" aria-label={`Ir para a tela ${j + 1}`} aria-current={j === i ? 'true' : undefined} className={`${j === i ? 'at-play__n--on' : ''}${modo === 'aprovar' && aprovadasAqui.includes(x.id) ? ' at-play__n--ok' : ''}`} title={web ? undefined : x.nome} onClick={() => irPelaLista(j)}
          onMouseEnter={web ? (e) => setPrevia({ j, x: e.currentTarget.getBoundingClientRect().left + e.currentTarget.offsetWidth / 2 }) : undefined}
          onMouseLeave={web ? () => setPrevia(null) : undefined}
          onFocus={web ? (e) => setPrevia({ j, x: e.currentTarget.getBoundingClientRect().left + e.currentTarget.offsetWidth / 2 }) : undefined}
          onBlur={web ? () => setPrevia(null) : undefined}>{j + 1}</button>
      ))}
    </div>
  )
  const miniatura = (j: number) => {
    const x = telas[j]
    const doc = montarSrcDoc(x.html)
    return aparelhoDaTela(x) === 'computador'
      ? <div className="at-play__mini-web">{doc && <iframe title={`Miniatura: ${x.nome}`} sandbox={SANDBOX_PREVIEW} srcDoc={doc} referrerPolicy="no-referrer" tabIndex={-1} />}</div>
      : <div className="at-play__mini-web at-play__mini-web--cel">{doc && <iframe title={`Miniatura: ${x.nome}`} sandbox={SANDBOX_PREVIEW} srcDoc={doc} referrerPolicy="no-referrer" tabIndex={-1} />}</div>
  }
  const inicialDaPrevia = doMesmo.some((x) => x.id === abriu) ? abriu : t.id
  const avisoDaPrevia = { nonce, onTela: aoMudarTela, irPara, editar: modo === 'editar' && (ferramenta === 'texto' || ferramenta === 'ordem'), onToque: (tx: string) => { setTocado(tx); setTrocarPor(tx) } }
  // Luiz (29/11/2026): até 2 telas de cada lado, pequenas e sem toque (só olhar), com a legenda embaixo; tocar leva até ela.
  const vizinhas = (lado: -1 | 1) => {
    if (aparelhoDaTela(t) !== 'celular') return null
    if (mis.aberto && lado < 0) return <div className="at-play__vizinhas" />
    const js = (lado < 0 ? [i - 2, i - 1] : [i + 1, i + 2]).filter((j) => j >= 0 && j < total && aparelhoDaTela(telas[j]) === 'celular')
    if (!js.length) return <div className="at-play__vizinhas" />
    return (
      <div className="at-play__vizinhas" role="group" aria-label="Telas vizinhas">
        {js.map((j) => {
          const doc = assentada === i ? montarSrcDoc(telas[j].html) : null
          return (
            <button key={telas[j].id} type="button" className={`at-proto__mini-abrir at-play__vizinha${Math.abs(j - i) > 1 ? ' at-play__vizinha--longe' : ''}`} aria-label={`Ver a tela ${j + 1} · ${telas[j].nome}`} onClick={() => vai(j)}>
              <div className="at-proto__mini-celular">{doc && <iframe title={`Miniatura: ${telas[j].nome}`} sandbox={SANDBOX_PREVIEW} srcDoc={doc} referrerPolicy="no-referrer" tabIndex={-1} />}</div>
              <span className="at-play__legenda">Tela {j + 1} · {telas[j].nome}</span>
            </button>
          )
        })}
      </div>
    )
  }
  const mudar = (id: number, f: (m: Marca) => Marca) => setMarcas((ms) => ms.map((m) => (m.id === id ? f(m) : m)))

  const fincar = (e: React.MouseEvent) => {
    const m = medir()
    if (!m) return
    const { w, h } = tamanho(t)
    const x = Math.round((e.clientX - m.rf.left) / m.g.escala)
    const y = Math.round((e.clientY - m.rf.top) / m.g.escala)
    if (x < 0 || y < 0 || x > w || y > h) return
    setGeo(m.g)
    const id = proximo.current++
    const nova: Marca = { id, telaId: t.id, x, y, fase: 'escrevendo', buscando: !!sugerir, tipo: 'criar', alvo: '', sugestoes: [], idx: 0, texto: '' }
    setMarcas((ms) => [...ms, nova])
    setEd(id)
    setMarcando(false)
    setAviso('')
    if (sugerir) {
      sugerir(t.id, x, y).then(
        (s) => mudar(id, (mm) => ({ ...mm, buscando: false, tipo: s.tipo, alvo: s.alvo, sugestoes: s.sugestoes, idx: 0 })),
        () => mudar(id, (mm) => ({ ...mm, buscando: false })),
      )
    }
  }

  // Microfone do canto: pedido para a tela toda, aqui mesmo (sem voltar para a tela anterior); já começa ouvindo.
  const pedirNaTela = () => {
    const id = proximo.current++
    setMarcas((ms) => [...ms, { id, telaId: t.id, x: 0, y: 0, geral: true, fase: 'escrevendo', tipo: 'ajustar', alvo: '', sugestoes: [], idx: 0, texto: '' }])
    setEd(id)
    setMarcando(false)
    setAviso('')
    if (voz.suportado && !voz.gravando) voz.alternar()
  }
  const alternarMissoes = () => { if (mis.aberto) { setMis((x) => ({ ...x, aberto: false })); setTravou(null) } else abrirMissoes() }

  const guardadas = marcas.filter((m) => m.fase === 'guardada')
  const numero = (m: Marca) => marcas.indexOf(m) + 1
  const telaN = (id: string) => telas.findIndex((x) => x.id === id) + 1

  const mandar = async (junto?: Marca) => {
    const todas = junto ? [...guardadas, junto] : guardadas
    if (!onMandar || !todas.length || trabalhando) return
    const linhas = todas.map((m, k) => {
      const n = telaN(m.telaId)
      const onde = m.geral ? 'na tela toda' : `no ponto x=${m.x}, y=${m.y} [${m.tipo}${m.alvo ? `: ${m.alvo}` : ''}]`
      return `${k + 1}. Tela ${n} (${telas[n - 1]?.nome ?? m.telaId}), ${onde}: ${m.texto}`
    })
    const pedido = ['Marcações do cliente no protótipo. Faça todas: crie o que falta e ajuste o que já existe, ligando as telas entre si.', ...linhas].join('\n')
    setTrabalhando(true)
    setFalha('')
    setDesfazer(null)
    let rapida: { rapido?: boolean; telas?: number; desfazer?: () => Promise<void> } | null
    try {
      // Luiz, 02/12/2026: "código: ocupado" = o Atlas ainda faz outro pedido desta obra. Não é erro: espera e manda sozinho
      // (até uns 30 minutos; fechar a tela cheia desiste e as marcações ficam guardadas).
      const limite = Math.max(1, Math.round(30 * 60_000 / esperaOcupadoMs))
      for (let tentativa = 1; ; tentativa++) {
        try { const r = await onMandar(pedido, todas.every((m) => m.telaId === todas[0].telaId) ? todas[0].telaId : undefined); rapida = r && r.rapido ? r : null; break } catch (e) {
          if (!/\bocupado\b/.test(String((e as Error)?.message ?? e)) || tentativa >= limite || !aberto.current) throw e
          setEsperando(true)
          await new Promise((r) => setTimeout(r, esperaOcupadoMs))
          if (!aberto.current) return
        }
      }
      setEsperando(false)
      const n = todas.length
      setMarcas((ms) => ms.filter((m) => m.fase !== 'guardada' && m.id !== junto?.id))
      setEd(null)
      if (rapida) {
        setAviso((rapida.telas ?? 0) > 1 ? `A mudança já está nas ${rapida.telas} telas.` : 'A mudança já está na tela.')
        if (rapida.desfazer) { const d = rapida.desfazer; setDesfazer(() => d) }
        setMudou(true); setTimeout(() => setMudou(false), 3500)
      } else setAviso(`${n === 1 ? 'O ajuste foi feito' : `Os ${n} ajustes foram feitos`}. As bolinhas novas já estão na tela.`)
    } catch (e) {
      setAviso('')
      setEsperando(false)
      setFalha(textoDaTrava(e, 'Não consegui fazer os ajustes. Suas marcações continuam guardadas.'))
    } finally {
      setTrabalhando(false)
    }
  }

  return (
    <div className={`at-play${mis.aberto ? ' at-play--missoes' : ''}${web ? ' at-play--web' : ''}${modo === 'editar' ? ' at-play--editar' : ''}${modo === 'aprovar' ? ' at-play--aprovar' : ''}`} role="dialog" aria-modal="true" aria-label="Usando o sistema">
      <div className="at-play__topo">
        <button ref={fechar} type="button" className="at-play__fechar" aria-label="Sair da tela cheia" onClick={onFechar}><Icone nome="x" tamanho={18} /></button>
        <div className="at-play__tit"><span>{obraNome.toLocaleUpperCase('pt-BR')} · USANDO O SISTEMA</span><b>{web ? t.nome : `Tela ${i + 1} de ${total} · ${t.nome}`}</b></div>
        <div className="at-play__modos" role="group" aria-label="Modo">
          {([['navegar', 'Navegar', 'olho'], ['editar', 'Editar', 'lapis'], ['aprovar', 'Aprovar', 'check']] as const).map(([m, nome, ic]) => (
            <button key={m} type="button" aria-pressed={modo === m} className={modo === m ? 'at-play__modo--on' : ''} onClick={() => mudarModo(m)}><Icone nome={ic} tamanho={15} />{nome}</button>
          ))}
        </div>
        {web && (
          <div className="at-play__nav-web">
            <button type="button" className="at-play__nav-btn" aria-label="Tela anterior" onClick={() => vai((i + total - 1) % total)}>‹</button>
            <span className="at-play__conta" aria-label={`Tela ${i + 1} de ${total}`}>{i + 1} <i>/ {total}</i></span>
            <button type="button" className="at-play__nav-btn" aria-label="Próxima tela" onClick={() => vai((i + 1) % total)}>›</button>
            <button type="button" className="at-play__telas" aria-expanded={painelTelas} onClick={() => setPainelTelas((v) => !v)}><Icone nome="grade" tamanho={17} />Telas</button>
          </div>
        )}
      </div>
      {marcando && (
        <div className="at-play__faixa" role="status">
          <Icone nome="alvo" tamanho={16} /> Toque no lugar da tela que você quer criar ou mudar
          <button type="button" onClick={() => setMarcando(false)}>Cancelar</button>
        </div>
      )}
      {!web && numeros('at-play__numeros')}
      <div className="at-play__palco">
        {!web && <button type="button" className="at-play__seta" aria-label="Tela anterior" onClick={() => vai((i + total - 1) % total)}>‹</button>}
        {vizinhas(-1)}
        <div className="at-play__foco">
        <div className={`at-play__aparelho${marcando ? ' at-play__aparelho--marcando' : ''}${mudou ? ' at-play__aparelho--mudou' : ''}`} ref={aparelho}>
          {aparelhoDaTela(t) === 'computador'
            ? <ComputadorPreview key={`computador-${inicialDaPrevia}`} telas={doMesmo} inicial={inicialDaPrevia} realce={realce} aviso={avisoDaPrevia} titulo={`Tela ${t.nome} no computador (dá para clicar e navegar)`} />
            : <CelularPreview key={`celular-${inicialDaPrevia}`} html={t.html} telas={doMesmo} inicial={inicialDaPrevia} realce={realce} aviso={avisoDaPrevia} titulo={`Tela ${t.nome} no celular (dá para tocar e navegar)`} />}
          {marcando && <button type="button" className="at-play__alvo" aria-label="Escolher o lugar da marcação" onClick={fincar} />}
          {marcas.filter((m) => m.telaId === t.id && !m.geral).map((m) => (
            <button key={m.id} type="button" className={`at-play__pino${m.id === ed ? ' at-play__pino--on' : ''}`} aria-label={`Marcação ${numero(m)}`}
              style={{ left: geo.left + m.x * geo.escala, top: geo.top + m.y * geo.escala }} onClick={() => { setEd(m.id); setMarcando(false) }}>
              <span>{numero(m)}</span>
            </button>
          ))}
        </div>
        {!web && <span className="at-play__legenda at-play__legenda--foco">Tela {i + 1} · {t.nome}</span>}
        </div>
        {vizinhas(1)}
        {!web && <button type="button" className="at-play__seta" aria-label="Próxima tela" onClick={() => vai((i + 1) % total)}>›</button>}
      </div>

      <div className="at-play__lado">
        {modo === 'editar' && (
          <section className="at-play__editar" aria-label="Ferramentas de edição">
            <span className="at-play__m-rot at-play__m-rot--lime">MODO EDIÇÃO · TELA {i + 1} · {t.nome.toLocaleUpperCase('pt-BR')}</span>
            <div className="at-play__ferr" role="tablist" aria-label="Ferramentas">
              {FERRAMENTAS.map((f) => (
                <button key={f.id} type="button" role="tab" aria-selected={ferramenta === f.id} className={ferramenta === f.id ? 'at-play__ferr--on' : ''} onClick={() => { setFerramenta(f.id); setTocado('') }}><Icone nome={f.icone} tamanho={18} />{f.nome}</button>
              ))}
            </div>
            {ferramenta === 'texto' && (tocado
              ? <form className="at-play__cartao" onSubmit={(e) => { e.preventDefault(); void trocarTexto() }}>
                  <span className="at-play__m-rot">VOCÊ TOCOU EM</span><b>{tocado}</b>
                  <label htmlFor="at-trocar" className="at-play__pergunta">Trocar por</label>
                  <input id="at-trocar" className="at-play__entrada" value={trocarPor} autoFocus onChange={(e) => setTrocarPor(e.target.value)} />
                  <div className="at-play__acoes"><button type="submit" className="at-play__prim" disabled={!trocarPor.trim() || trocarPor.trim() === tocado || trabalhando}>Trocar</button><button type="button" className="at-play__sec" onClick={() => setTocado('')}>Cancelar</button></div>
                </form>
              : <div className="at-play__cartao"><b>Toque no texto da tela e escreva</b><span>Título, botão, rótulo. Muda na hora, sem gastar a assinatura.</span></div>)}
            {ferramenta === 'cor' && (
              <div className="at-play__cartao"><b>Cor de destaque · vale para todas as telas</b>
                <div className="at-play__cores">{CORES.map((c) => <button key={c} type="button" aria-label={`Cor ${c}`} style={{ background: c }} disabled={trabalhando} onClick={() => trocarCor(c)} />)}</div>
              </div>
            )}
            {ferramenta === 'ordem' && (tocado
              ? <div className="at-play__cartao"><span className="at-play__m-rot">VOCÊ TOCOU EM</span><b>{tocado}</b>
                  <div className="at-play__acoes"><button type="button" className="at-play__sec" disabled={trabalhando} onClick={() => mover('cima')}>Subir</button><button type="button" className="at-play__sec" disabled={trabalhando} onClick={() => mover('baixo')}>Descer</button><button type="button" className="at-play__sec" disabled={trabalhando} onClick={() => mover('tirar')}>Tirar</button></div>
                </div>
              : <div className="at-play__cartao"><b>Toque num item da tela para mudar a ordem</b><span>Itens do menu, cartões e campos do formulário.</span></div>)}
            {ferramenta === 'regra' && (
              <form className="at-play__cartao" onSubmit={(e) => { e.preventDefault(); void anotar() }}>
                <b>Regras desta tela · {(regras[t.id] ?? []).length}</b>
                {(regras[t.id] ?? []).length > 0 && <ul className="at-play__regras">{(regras[t.id] ?? []).map((r, k) => <li key={k}><span>{r}</span>{onTirarRegra && <button type="button" aria-label={`Tirar a regra: ${r}`} onClick={() => void onTirarRegra(t.id, k)}><Icone nome="x" tamanho={12} /></button>}</li>)}</ul>}
                <label htmlFor="at-regra" className="at-play__pergunta">Nova regra desta tela</label>
                <div className="at-play__campo"><textarea id="at-regra" rows={2} value={novaRegra} onChange={(e) => setNovaRegra(e.target.value)} /></div>
                <span>A regra não muda o desenho: vai junto para a construção.</span>
                <div className="at-play__acoes"><button type="submit" className="at-play__prim" disabled={!novaRegra.trim()}>Anotar a regra</button></div>
              </form>
            )}
            {ferramenta === 'falar' && (
              <div className="at-play__cartao at-play__cartao--falar">
                <button type="button" className={`at-play__falar${voz.gravando ? ' at-play__falar--on' : ''}`} aria-pressed={voz.gravando} aria-label={voz.gravando ? 'Parar de ouvir' : 'Falar um pedido desta tela'} disabled={!voz.suportado || trabalhando} onClick={voz.alternar}><Icone nome="microfone" tamanho={28} /></button>
                <b>{voz.gravando ? 'Ouvindo esta tela' : 'Toque e fale o que quer mudar'}</b>
                <span>Quando você para, o que falou vira um pedido desta tela.</span>
              </div>
            )}
            {trabalhando && <div className="at-play__olhando" role="status"><span>O Atlas está fazendo a mudança…</span><Esperando rotulo="Fazendo a mudança" agora="Mudando a tela" costume={[10, 60]} /></div>}
            {aviso && <p className="at-play__aviso" role="status" aria-label={desfazer ? 'Mudança pronta' : undefined}><b>Pronto.</b> {aviso}{desfazer && <button type="button" className="at-play__desfazer" onClick={() => { const d = desfazer; setDesfazer(null); setAviso(''); void d() }}>Desfazer</button>}</p>}
            {falha && <p className="at-play__falha" role="alert">{falha}</p>}
            <div className="at-play__editar-fim">
              <span>{editou === 0 ? 'Nenhuma mudança ainda' : editou === 1 ? '1 mudança nesta edição' : `${editou} mudanças nesta edição`}</span>
              <button type="button" className="at-play__prim" onClick={() => mudarModo('navegar')}><Icone nome="check" tamanho={15} /> Concluir e voltar ao carrossel</button>
            </div>
          </section>
        )}
        {modo === 'aprovar' && (
          <section className="at-play__editar" aria-label="Aprovar as telas">
            <b className="at-play__aprov-tit">{aprovadasAqui.filter((id) => telas.some((x) => x.id === id)).length} de {total} telas aprovadas</b>
            <div className="at-play__barra"><i style={{ width: `${Math.round((100 * aprovadasAqui.filter((id) => telas.some((x) => x.id === id)).length) / Math.max(1, total))}%` }} /></div>
            {aprovadasAqui.includes(t.id)
              ? <p className="at-play__aviso" role="status"><b>Aprovada.</b> Esta tela já está aprovada.</p>
              : <div className="at-play__acoes"><button type="button" className="at-play__prim" onClick={() => void aprovar([t.id])}><Icone nome="check" tamanho={15} /> Aprovar esta tela</button></div>}
            <div className="at-play__acoes"><button type="button" className="at-play__sec" onClick={() => mudarModo('editar')}>Quero mudar</button></div>
            {(() => { const faltam = telas.filter((x) => !aprovadasAqui.includes(x.id)).length; return faltam > 0 && <button type="button" className="at-play__link-lime" onClick={() => void aprovar('todas')}>{`Aprovar as ${faltam} que faltam`}</button> })()}
            <span className="at-play__miuda">Aprovou, o carrossel passa para a próxima que falta. Tela que mudar depois volta a pedir aprovação.</span>
          </section>
        )}
        {editando && (() => {
          const k = TIPO[editando.tipo]
          const n = numero(editando)
          return (
            <div className="at-play__balao" role="dialog" aria-label={editando.geral ? `Pedido para a tela ${telaN(editando.telaId)}` : `Marcação ${n}`}>
              <div className="at-play__balao-tit">
                {editando.geral
                  ? <><span className="at-play__bola"><Icone nome="microfone" tamanho={12} /></span><span>PEDIDO PARA A TELA {telaN(editando.telaId)} · A TELA TODA</span></>
                  : <><span className="at-play__bola">{n}</span><span>MARCAÇÃO {n} · TELA {telaN(editando.telaId)}</span></>}
              </div>
              {/* Luiz (29/11/2026): ouvir a pessoa primeiro. O campo com o microfone vem na hora; a sugestão chega embaixo. */}
              <label htmlFor="at-nota" className="at-play__pergunta">{editando.geral ? 'O que você quer mudar nesta tela?' : 'O que você quer aqui?'}</label>
              <div className="at-play__campo">
                <textarea id="at-nota" rows={4} autoFocus value={editando.texto} onChange={(e) => { const v = e.target.value; mudar(editando.id, (m) => ({ ...m, texto: v })) }} placeholder="Fale ou escreva do seu jeito: o que mudar, o que deve acontecer, o que falta." />
                <Microfone gravando={voz.gravando} onAlternar={voz.alternar} className="at-play__mic-campo" />
              </div>
              <div className="at-play__acoes">
                {editando.geral && onMandar
                  ? <>
                      <button type="button" className="at-play__prim" disabled={!editando.texto.trim() || trabalhando} onClick={() => { if (voz.gravando) voz.alternar(); void mandar({ ...editando, fase: 'guardada', texto: editando.texto.trim() }) }}>Mandar para o Atlas fazer</button>
                      <button type="button" className="at-play__sec" disabled={!editando.texto.trim()} onClick={() => { mudar(editando.id, (m) => ({ ...m, fase: 'guardada', texto: m.texto.trim() })); setEd(null) }}>Guardar e marcar mais</button>
                    </>
                  : <button type="button" className="at-play__prim" disabled={!editando.texto.trim()} onClick={() => { mudar(editando.id, (m) => ({ ...m, fase: 'guardada', texto: m.texto.trim() })); setEd(null) }}>{editando.geral ? 'Guardar pedido' : 'Guardar marcação'}</button>}
              </div>
              {editando.buscando && (
                <div className="at-play__olhando" role="status"><span>O Atlas também está olhando este ponto para sugerir…</span><Esperando rotulo="Olhando o ponto marcado" agora="Lendo a tela" costume={[10, 40]} /></div>
              )}
              {!editando.buscando && editando.sugestoes.length > 0 && (
                <>
                  {sugerir && <div className={`at-play__tipo at-play__tipo--${k.classe}`}><b>{k.rotulo}</b><span>{k.sobre(editando.alvo)}</span></div>}
                  <div className="at-play__sug">
                    <span className="at-play__sug-tit"><Icone nome="brilho" tamanho={14} /> O ATLAS SUGERE · {editando.idx + 1} DE {editando.sugestoes.length}</span>
                    <span>{editando.sugestoes[editando.idx]}</span>
                  </div>
                  <div className="at-play__acoes">
                    <button type="button" className="at-play__sec" onClick={() => { mudar(editando.id, (m) => ({ ...m, fase: 'guardada', texto: [m.texto.trim(), m.sugestoes[m.idx]].filter(Boolean).join('. ') })); setEd(null) }}>Aceitar</button>
                    {editando.sugestoes.length > 1 && <button type="button" className="at-play__sec" onClick={() => mudar(editando.id, (m) => ({ ...m, idx: (m.idx + 1) % m.sugestoes.length }))}>Sugerir outra</button>}
                    <button type="button" className="at-play__sec" onClick={() => { mudar(editando.id, (m) => ({ ...m, texto: [m.texto.trim(), m.sugestoes[m.idx]].filter(Boolean).join('. ') })); requestAnimationFrame(() => document.getElementById('at-nota')?.focus()) }}>Editar</button>
                  </div>
                </>
              )}
              <button type="button" className="at-play__tirar" onClick={() => { setMarcas((ms) => ms.filter((m) => m.id !== editando.id)); setEd(null) }}>{editando.geral ? 'Desistir deste pedido' : 'Tirar a marcação'}</button>
            </div>
          )
        })()}
        {modo === 'navegar' && !editando && guardadas.length > 0 && (
          <section className="at-play__lista" aria-label="Suas marcações">
            <span className="at-play__lista-tit">SUAS MARCAÇÕES · {guardadas.length}</span>
            {guardadas.map((m) => (
              <button key={m.id} type="button" className="at-play__item" onClick={() => { vai(telaN(m.telaId) - 1); setEd(m.id) }}>
                <span className="at-play__bola">{numero(m)}</span>
                <span><em>TELA {telaN(m.telaId)} · {m.geral ? 'A TELA TODA' : m.tipo === 'ajustar' ? 'AJUSTAR' : m.tipo === 'desenhar' ? 'DESENHAR' : 'CRIAR'}</em>{m.texto}</span>
              </button>
            ))}
            {trabalhando
              ? <div className="at-play__olhando" role="status"><span>O Atlas está fazendo {guardadas.length === 1 ? 'o ajuste' : `os ${guardadas.length} ajustes`}…</span><Esperando rotulo="Fazendo os ajustes" agora={guardadas.length === 1 ? '1 ajuste' : `${guardadas.length} ajustes`} costume={[60, 60 + 90 * guardadas.length]} /></div>
              : onMandar && <button type="button" className="at-play__prim" onClick={() => void mandar()}>Mandar para o Atlas fazer</button>}
            {esperando && <p className="at-play__aviso" role="status">O Atlas está terminando outro pedido desta obra. Suas marcações vão logo em seguida, sozinhas: pode continuar usando o sistema.</p>}
            {falha && <p className="at-play__falha" role="alert">{falha}</p>}
            <span className="at-play__miuda">O Atlas cria o que falta e ajusta o que já existe, do jeito que você explicou.</span>
          </section>
        )}
        {modo === 'navegar' && !editando && !guardadas.length && aviso && (
          <p className="at-play__aviso" role="status" aria-label={desfazer ? 'Mudança pronta' : undefined}><b>Pronto.</b> {aviso}
            {desfazer && <button type="button" className="at-play__desfazer" onClick={() => { const d = desfazer; setDesfazer(null); setAviso(''); void d().catch((e) => setFalha(textoDaTrava(e, 'Não consegui desfazer agora. Tente de novo.'))) }}>Desfazer</button>}
          </p>
        )}
      </div>

      {mis.aberto && (
        <aside className="at-play__missoes" aria-label="Missões de teste">
          <span className="at-play__m-rot">TESTAR O PROTÓTIPO · MISSÕES</span>
          {!mis.lista && !mis.erro && <div className="at-play__olhando" role="status"><span>O Atlas está montando as missões a partir do que você contou…</span><Esperando rotulo="Montando as missões" agora="Lendo o que você contou" costume={[15, 60]} /></div>}
          {mis.erro && <p className="at-play__falha" role="alert">{mis.erro}</p>}
          {mis.lista && missao && (
            <div className="at-play__m-cartao">
              <span className="at-play__m-rot at-play__m-rot--lime">MISSÃO {mis.atual + 1} DE {mis.lista.length} · COMO {missao.papel.toLocaleUpperCase('pt-BR')}</span>
              <b>{missao.titulo}</b>
              <ol>
                {missao.passos.map((p, k) => (
                  <li key={k} data-estado={k < mis.feitos ? 'feito' : k === mis.feitos ? 'agora' : 'depois'}>
                    <button type="button" aria-label={`Passo ${k + 1}: ${p.texto}`} onClick={() => irParaPasso(k)}><span className="at-play__m-bola" aria-hidden="true" /><span>{p.texto}</span></button>
                  </li>
                ))}
              </ol>
              {foraDoCaminho && (
                <div className="at-play__m-fora" role="status">
                  <span>Esta tela não é a do passo da vez.</span>
                  <button type="button" className="at-play__prim" onClick={() => irParaPasso(mis.feitos)}>Voltar para este passo</button>
                </div>
              )}
              {terminou
                ? <div className="at-play__m-certo" role="status"><b>Deu certo!</b> Você fez a missão inteira.<button type="button" className="at-play__prim" onClick={() => seguirMissao(false)}>{mis.lista.some((m, idx) => idx > mis.atual && !mis.fim[m.id]) ? 'Próxima missão' : 'Ver o resumo'}</button></div>
                : <button type="button" className="at-play__sec" onClick={() => seguirMissao(true)}>Pular esta missão</button>}
            </div>
          )}
          {mis.lista && !missao && (
            <div className="at-play__m-cartao" role="status">
              <b>{Object.values(mis.fim).filter((v) => v === 'certo').length} de {mis.lista.length} missões deram certo</b>
              <span>{guardadas.length ? `${guardadas.length === 1 ? '1 ajuste anotado' : `${guardadas.length} ajustes anotados`}: mande para o Atlas fazer na lista ao lado.` : 'Nenhum ajuste anotado.'}</span>
              <button type="button" className="at-play__sec" onClick={() => mis.lista && comecar(mis.lista, 0)}>Fazer de novo</button>
            </div>
          )}
          <button type="button" className="at-play__m-marcar" aria-pressed={marcando} onClick={() => { setMarcando((v) => !v); setEd(null) }}><Icone nome="alvo" tamanho={16} /> Marcar algo que não gostei</button>
          {mis.lista && (
            <ul className="at-play__m-lista">
              {mis.lista.map((m, k) => {
                const st = mis.fim[m.id] === 'certo' ? 'DEU CERTO' : mis.fim[m.id] === 'pulada' ? 'PULADA' : k === mis.atual ? 'AGORA' : 'A FAZER'
                return <li key={m.id} data-st={st}><em>{st}</em>Como {m.papel.toLocaleLowerCase('pt-BR')}: {m.titulo}</li>
              })}
            </ul>
          )}
        </aside>
      )}
      {naMissao && travou && (
        <div className="at-play__travou" role="alertdialog" aria-label="Parece que você travou aqui">
          <span className="at-play__m-rot at-play__m-rot--laranja">PARECE QUE VOCÊ TRAVOU AQUI</span>
          <span>{travou === 'falta' ? 'Esse botão ainda não leva a lugar nenhum. Posso anotar para o Atlas desenhar o que falta.' : `Faz um tempo que você está nesta tela. O próximo passo era: ${missao?.passos[mis.feitos]?.texto ?? ''}.`}</span>
          <div className="at-play__acoes">
            {travou === 'falta' && <button type="button" className="at-play__prim" onClick={() => anotarTrava()}>Certo, anota</button>}
            <button type="button" className={travou === 'falta' ? 'at-play__sec' : 'at-play__prim'} onClick={() => falarDaTrava()}>Falar do meu jeito</button>
            {travou === 'tempo' && <button type="button" className="at-play__sec" onClick={() => setTravou(null)}>Não, estou olhando</button>}
          </div>
        </div>
      )}

      {web && numeros('at-play__numeros at-play__numeros--faixa')}
      {web && previa && telas[previa.j] && (
        <div className="at-play__previa" aria-hidden="true" style={{ left: Math.max(12, Math.min(previa.x - 118, (typeof window === 'undefined' ? 1440 : window.innerWidth) - 248)) }}>
          {miniatura(previa.j)}
          <span><b>{previa.j + 1}</b> · {telas[previa.j].nome}</span>
        </div>
      )}
      {web && painelTelas && (() => {
        const q = busca.trim().toLocaleLowerCase('pt-BR')
        const achadas = telas.map((x, j) => ({ x, j })).filter(({ x, j }) => !q || x.nome.toLocaleLowerCase('pt-BR').includes(q) || String(j + 1) === q)
        const perto = q ? achadas.slice(0, 8) : telas.map((x, j) => ({ x, j })).slice(Math.max(0, Math.min(i - 3, total - 8)), Math.max(0, Math.min(i - 3, total - 8)) + 8)
        return (
          <div className="at-play__painel" role="dialog" aria-label="Todas as telas">
            <div className="at-play__painel-topo">
              <span className="at-play__painel-rot">TODAS AS TELAS · {total}</span>
              <label className="at-play__busca"><Icone nome="lupa" tamanho={15} /><input type="text" placeholder="Procurar tela pelo nome" aria-label="Procurar tela pelo nome" value={busca} onChange={(e) => setBusca(e.target.value)} /></label>
              <button type="button" className="at-play__nav-btn" aria-label="Fechar a lista de telas" onClick={() => setPainelTelas(false)}><Icone nome="x" tamanho={16} /></button>
            </div>
            <div className="at-play__painel-minis">
              {perto.map(({ x, j }) => (
                <button key={x.id} type="button" className={`at-play__painel-mini${j === i ? ' at-play__painel-mini--on' : ''}`} aria-label={`Ir para a tela ${j + 1} · ${x.nome}`} onClick={() => irPelaLista(j)}>
                  {miniatura(j)}
                  <span><b>{j + 1}</b> · {x.nome}</span>
                </button>
              ))}
              {!perto.length && <span className="at-play__miuda">Nenhuma tela com esse nome.</span>}
            </div>
            {!q && (
              <div className="at-play__painel-nums">
                {telas.map((x, j) => <button key={x.id} type="button" className={j === i ? 'at-play__n--on' : ''} aria-label={`Tela ${j + 1} · ${x.nome}`} title={x.nome} onClick={() => irPelaLista(j)}>{j + 1}</button>)}
              </div>
            )}
            <span className="at-play__miuda">Toque numa tela para ir até ela. As setas ← → do teclado também passam de tela.</span>
          </div>
        )
      })()}
      {modo === 'navegar' && <div className="at-play__rodape">
        {mis.aberto ? <span /> : <button type="button" className="at-play__realce" aria-pressed={realce} onClick={() => setRealce((r) => !r)}>{realce ? 'Esconder as bolinhas' : 'Mostrar as bolinhas'}</button>}
        <div className="at-play__ferramentas" role="toolbar" aria-label="Ferramentas do teste">
          <Ferramenta id="marcar" icone="alvo" curto="Marcar" nome="Marcar um ponto" ligado={marcando} onClick={() => { setMarcando((v) => !v); setEd(null) }}
            dica="Toque num lugar da tela e diga o que quer criar ou mudar ali. O Atlas olha o ponto e sugere." />
          <Ferramenta id="pedir" icone="microfone" curto="Pedir mudança" nome="Pedir mudança nesta tela" destaque ligado={!!editando?.geral} onClick={pedirNaTela}
            dica={`Fale o que quer mudar na tela ${i + 1} inteira. O Atlas faz aqui mesmo, sem sair desta tela.`} />
          {missoes && <Ferramenta id="missoes" icone="bandeira" curto={mis.aberto ? 'Uso livre' : 'Missões'} nome={mis.aberto ? 'Voltar ao uso livre' : 'Testar com missões'} ligado={mis.aberto} onClick={alternarMissoes}
            dica={mis.aberto ? 'Sai das missões e volta a usar o protótipo do seu jeito.' : 'O Atlas dá tarefas curtas, como um cliente de verdade faria, e mostra onde você travou.'} />}
        </div>
      </div>}
    </div>
  )
}

// Botão do canto: ícone + texto curto; o balão (role tooltip) explica no hover e no foco do teclado.
function Ferramenta({ id, icone, curto, nome, dica, ligado, destaque, onClick }: { id: string; icone: 'alvo' | 'microfone' | 'bandeira'; curto: string; nome: string; dica: string; ligado: boolean; destaque?: boolean; onClick: () => void }) {
  return (
    <div className="at-play__ferr">
      <button type="button" className={`at-play__ferr-btn${destaque ? ' at-play__ferr-btn--destaque' : ''}`} aria-label={nome} aria-pressed={ligado} aria-describedby={`at-ferr-${id}`} onClick={onClick}>
        <span className="at-play__ferr-ico" aria-hidden="true"><Icone nome={icone} tamanho={20} /></span>
        <span className="at-play__ferr-txt" aria-hidden="true">{curto}</span>
      </button>
      <span role="tooltip" id={`at-ferr-${id}`} className="at-play__ferr-dica"><b>{nome}</b>{dica}</span>
    </div>
  )
}
