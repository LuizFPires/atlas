import { useEffect, useRef, useState, type ClipboardEvent, type DragEvent } from 'react'
import { textoDaTrava } from './explicar-trava'
import { Icone, Microfone, StatusVoz, useVoz } from '../ui'
import { textoDaObra } from './ponte-cota'
import { montarCaso, type MotivoCaso, type PonteCasosAdmin } from './ponte-ajuda-casos'
import { AINDA_NAO_DEU, NAO_DEU, PEDIR_TELA, TRAVOU, doAtlas, ehPaginaId, normalizarResposta, semBotaoQueNaoExiste, saudacaoAjuda, type ContaParaLigar, type ContextoAjuda, type PonteAjuda, type PrintAjuda, type RespostaAjuda, type Turno } from './ponte-ajuda'
import './ajuda.css'
import { Trabalhando } from '../ui/Trabalhando'
import { guiaDaAjuda } from './guia-da-ajuda'
import { OQueConferiu } from './sucesso/OQueConferiu'
import type { NivelEscolhido, PonteSucesso } from './sucesso/ponte-sucesso'
import type { Guia } from './guias-site'
import { CartaoForca, useForca } from './ForcaTotal'
import { mesmoProblema, type PonteForca, type VoltaDaForca } from './ponte-forca'

const RECADO_IMAGEM = 'Não consegui usar essa imagem. Mande um print em PNG, JPG ou WebP de até 20 MB, ou conte com palavras.'

interface Props {
  ajuda: PonteAjuda
  /** Para onde vão os casos que o Atlas não resolveu (painel do administrador). */
  casos?: PonteCasosAdmin
  contexto: ContextoAjuda
  /** Primeiro nome do cliente, para o "Oi, Zé". */
  nome?: string
  onFechar: () => void
  /** Muda a cada toque no "Chamar o Claude" do menu com a Ajuda já aberta: liga/desliga o microfone daqui (não recria o painel). */
  toqueVoz?: number
  /** M58: a foto que chegou do celular (pelo app do Atlas no celular). Cada foto nova entra na conversa. */
  fotoCelular?: PrintAjuda | null
  /** Luiz (01/12/2026): o que a Ajuda não resolve conversando, o Atlas corrige na própria obra (mesmo caminho do "Pedir mudança"). */
  corrigir?: (historico: Turno[], oQue: string) => Promise<{ nome: string; naFila?: boolean }>
  /** Luiz (29/12/2026): a obra parou numa pergunta; a pessoa escolhe aqui mesmo, com os botões do aviso da obra. */
  escolher?: (rotulo: string) => Promise<void>
  /** Luiz (09/12/2026): pedido novo (design, função) vira proposta em Pedir mudança, com "Como vai ficar". */
  propor?: (texto: string) => void
  /** Luiz (11/12/2026): "Fiz, deu certo" com a obra parada já volta a obra a trabalhar. Devolve o recado (ou null: nada a religar). */
  onDeuCerto?: () => Promise<string | null>
  /** Luiz (26/12/2026): a conta saiu do computador; liga por aqui, sem sair do Atlas. */
  onLigarConta?: (conta: ContaParaLigar) => void
  /** Luiz (21/12/2026 16h00): com o navegador do Atlas, a "página certa" abre dentro do Atlas, com os passos ao lado. */
  abrirGuia?: (g: Guia) => void
  /** Escondida enquanto o passo a passo da página certa está aberto (a conversa continua viva para a volta). */
  escondida?: boolean
  /** Luiz (25/12/2026 07h22): a conversa anterior desta obra volta quando a Ajuda reabre (nada é mandado de novo). */
  historico?: Mensagem[]
  onConversa?: (m: Mensagem[]) => void
  /** Agente de sucesso: o que ele conferiu e quanto olha. */
  sucesso?: PonteSucesso
  onNivel?: (n: NivelEscolhido) => void
  /** Força total (Luiz, 02/01/2027): o link que abre o Claude de verdade, sempre aqui. Com 3 consertos sem resolver, vira cartão. */
  forca?: PonteForca
  onVoltouForca?: (v: VoltaDaForca, historico: Turno[]) => Promise<string>
  /** O nome da tela em que a pessoa está. */
  telaAtual?: string
}

/** Pedidos prontos (Luiz, 09/12/2026, opção A): mostram o que o Claude sabe fazer, e um toque já manda. */
const PEDIDOS_OBRA = ['Por que a obra parou?', 'Analise o sistema inteiro e me diga o que melhorar', 'Corrija o erro desta tela']
const PEDIDOS_GERAIS = ['O que o Atlas está fazendo agora?', 'Me ajude a ligar uma conta', 'Tenho uma ideia de sistema']
const SEM_CAUSA = 'A Ajuda do Atlas não achou a causa só conversando. Repita o passo do cliente no sistema de verdade, descubra a causa e corrija.'

export type Mensagem =
  | { id: number; de: 'cliente'; texto: string; falado: boolean }
  | { id: number; de: 'atlas'; texto: string; resposta?: RespostaAjuda }

/** Quadro do print: desenhado aqui com texto escapado. Endereço, título e texto são DADO; nunca vira link nem imagem carregada. */
function QuadroPrint({ print }: { print: PrintAjuda }) {
  return (
    <div className="at-ajuda-p__print" aria-label="Print da tela">
      <div className="at-ajuda-p__barra"><i /><i /><i /><span>{textoDaObra(print.url, 80)}</span></div>
      <div className="at-ajuda-p__print-corpo">
        <b>{textoDaObra(print.titulo, 100)}</b>
        {print.detalhe && <span>{textoDaObra(print.detalhe, 240)}</span>}
      </div>
    </div>
  )
}

/**
 * F17: a Ajuda do Atlas (prototipo/F17Ajuda), painel lateral de 520 px. Todo o suporte é o próprio Atlas.
 * A conversa vai pela porta `PonteAjuda` (o Claude por baixo); o que o cliente falou, escreveu ou mostrou é DADO.
 */
export function Ajuda({ toqueVoz = 0, ajuda, casos, contexto, nome, onFechar, fotoCelular = null, corrigir, escolher, propor, onDeuCerto, onLigarConta, abrirGuia, escondida = false, historico: conversaAnterior, onConversa, sucesso, onNivel, forca, onVoltouForca, telaAtual }: Props) {
  const [estadoForca, setEstadoForca] = useForca(forca, contexto.pasta ?? null)
  const [forcaAberta, setForcaAberta] = useState(false)
  const forcaFalha = () => {}
  const [prints, setPrints] = useState<PrintAjuda[]>(contexto.print ? [contexto.print] : [])
  const [ultimaFoto, setUltimaFoto] = useState<PrintAjuda | null>(null)
  if (fotoCelular && fotoCelular !== ultimaFoto) { setUltimaFoto(fotoCelular); setPrints((l) => [...l, fotoCelular]) }
  // MELHORIAS-AJUDA-ATLAS.md (25/12/2026): aberta pelo "Não aparece isso para mim" de um passo, já pede a tela.
  // Luiz (25/12/2026 09h52): numa tela que a pessoa está usando (tela de parada, passo de conta), o chat fica ao lado e a tela segue
  // usável: sem o fundo que embaça e a tela abre espaço para o painel. Aberta pelo menu, segue em foco (D1).
  const aoLado = contexto.origem === 'passo' || /^a tela "/.test(contexto.onde ?? '')
  useEffect(() => {
    if (!aoLado || escondida) return
    document.body.classList.add('at-com-ajuda')
    return () => { document.body.classList.remove('at-com-ajuda') }
  }, [aoLado, escondida])
  const [msgs, setMsgs] = useState<Mensagem[]>(() => [...(conversaAnterior ?? []), ...(contexto.naoAparece ? [{ id: 1 + Math.max(0, ...(conversaAnterior ?? []).map((m) => m.id)), de: 'atlas' as const, texto: PEDIR_TELA }] : [])])
  // O que a pessoa disse que travou, esperando o print para ir ao Claude em modo diagnóstico.
  const [esperandoTela, setEsperandoTela] = useState<string | null>(() => (contexto.naoAparece ? `No passo "${textoDaObra(contexto.naoAparece, 300)}", não aparece isso para mim.` : null))
  const printsNoEnvio = useRef(contexto.print ? 1 : 0)
  const conversaRef = useRef(onConversa)
  useEffect(() => { conversaRef.current = onConversa })
  useEffect(() => { conversaRef.current?.(msgs) }, [msgs])
  const [texto, setTexto] = useState('')
  const [falado, setFalado] = useState(false)
  const [ocupado, setOcupado] = useState(false)
  const [aviso, setAviso] = useState('')
  const [fechado, setFechado] = useState(false) // "Fiz, deu certo": a conversa terminou bem
  // Respostas cuja página já foi aberta: a ação delas passa a ser "Fiz, deu certo".
  const [abertas, setAbertas] = useState<Set<number>>(() => new Set())
  // A conversa que volta quando a Ajuda reabre traz de volta o botão da última resposta (antes, só o texto que mandava tocar nele).
  const [ofertaFeita, setOferta] = useState<{ oQue: string; turnos: Turno[] } | null>(() => {
    const u = conversaAnterior?.[conversaAnterior.length - 1]
    return u?.de === 'atlas' && u.resposta?.corrigir && !u.resposta.barrada ? { oQue: u.resposta.corrigir, turnos: (conversaAnterior ?? []).map((m) => ({ de: m.de, texto: m.texto })) } : null
  })
  const [escolhendo, setEscolhendo] = useState<string | null>(null)
  const [proposta, setProposta] = useState<string | null>(() => { const u = conversaAnterior?.[conversaAnterior.length - 1]; return propor && u?.de === 'atlas' ? u.resposta?.mudar ?? null : null })
  const [corrigindo, setCorrigindo] = useState<'nao' | 'indo' | 'feito'>('nao')
  const podeCorrigir = !!corrigir && !!contexto.pasta
  // A pergunta pode ir ao Claude antes de o Atlas saber se a obra já tem plano ("Resolver agora"): o botão aparece assim que souber.
  const oferta = podeCorrigir ? ofertaFeita : null
  const proximo = useRef(2 + Math.max(0, ...(conversaAnterior ?? []).map((m) => m.id)))
  const caso = useRef<'nao' | 'enviando' | 'enviado'>('nao') // um caso por conversa
  const fim = useRef<HTMLDivElement>(null)
  const reqId = useRef(0)
  const { gravando, alternar, suportado } = useVoz((t) => { setTexto((a) => [a, t].filter(Boolean).join(' ')); setFalado(true) })

  // Luiz (25/12/2026 21h12): o microfone só grava quando a pessoa toca nele. A Ajuda não abre mais já ouvindo (nem pelo
  // "Chamar o Claude"): ouvir o ambiente sem a pessoa pedir não pode acontecer.
  // Opção C (Luiz, 09/12/2026): aberta por "Resolver agora" / "Me explica", o pedido já vai sozinho. Uma vez por abertura.
  const pediu = useRef(false)
  useEffect(() => {
    if (!contexto.pedido || pediu.current) return
    pediu.current = true
    void enviar(contexto.pedido)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- uma vez por abertura, com o pedido de quem abriu
  }, [contexto.pedido])
  const toqueVisto = useRef(toqueVoz)
  useEffect(() => {
    if (toqueVoz === toqueVisto.current) return
    toqueVisto.current = toqueVoz
    // O botão do menu só PARA uma gravação em curso (e manda escrever); nunca liga o microfone (Luiz, 25/12/2026).
    if (suportado && gravando) alternar()
  }, [toqueVoz, suportado, alternar, gravando])

  useEffect(() => { fim.current?.scrollIntoView?.({ block: 'end' }) }, [msgs, ocupado])

  const ultimaAcao = [...msgs].reverse().find((m) => m.de === 'atlas')
  // A frase que manda tocar num botão só aparece junto com o botão (Luiz, 29/12/2026: "onde está isso?").
  const comBotaoNaTela = (m: Mensagem): Mensagem => {
    if (m.de !== 'atlas' || !m.resposta || (!m.resposta.corrigir && !m.resposta.mudar) || (m.id === ultimaAcao?.id && (oferta || proposta))) return m
    const r = semBotaoQueNaoExiste(m.resposta)
    return { ...m, texto: r.texto, resposta: r }
  }
  const ehUltima = (m: Mensagem) => m.id === ultimaAcao?.id
  const escolherOpcao = async (rotulo: string) => {
    if (!escolher || escolhendo) return
    setEscolhendo(rotulo); setAviso('')
    try {
      await escolher(rotulo)
      setFechado(true)
      setMsgs((m) => [...m, { id: proximo.current++, de: 'atlas', texto: `Combinado: "${rotulo}". Sua escolha está guardada e a obra segue sozinha com ela.` }])
    } catch (e) {
      setAviso(e instanceof Error && e.message.includes('opcao-invalida') ? 'Essa pergunta já mudou ou já foi respondida. Me escreva "o que a obra precisa de mim?" que eu olho de novo.' : textoDaTrava(e, 'Não consegui passar a sua escolha para a obra.'))
    } finally { setEscolhendo(null) }
  }
  const historico = (): Turno[] => msgs.map((m) => ({ de: m.de, texto: m.texto }))

  // Caso não resolvido: vai ao painel do administrador (uma vez), sem segredo. Se não deu para anotar, não finge que anotou.
  const anotarCaso = async (motivo: MotivoCaso, turnos: Turno[], avisar: boolean) => {
    if (!casos || caso.current !== 'nao') return
    caso.current = 'enviando'
    try {
      await casos.enviar(montarCaso({ ...contexto, print: prints[prints.length - 1] ?? contexto.print ?? null }, turnos, motivo))
      caso.current = 'enviado'
      if (avisar) setMsgs((m) => [...m, { id: proximo.current++, de: 'atlas', texto: 'Anotei o seu caso, com o print e o passo onde você parou, para o Atlas estudar o que aconteceu. Você pode me contar de outro jeito ou mandar outro print a qualquer hora.' }])
    } catch (e) {
      caso.current = 'nao'
      if (avisar) setMsgs((m) => [...m, { id: proximo.current++, de: 'atlas', texto: `${textoDaTrava(e, 'Não consegui anotar o seu caso.')} Enquanto isso, pode me contar de outro jeito ou mandar outro print, que eu continuo aqui com você.` }])
    }
  }

  // Num passo (tela de parada, passo de conta ou depois de um passo a passo), "travei / não aparece" sem print: primeiro a tela.
  const numPasso = contexto.origem === 'passo' || /^a tela "/.test(contexto.onde ?? '') || !!ultimaAcao?.resposta?.passos
  const pedirTela = (dito: string, falado = false) => {
    setMsgs((m) => [...m, { id: proximo.current++, de: 'cliente', texto: dito, falado }, { id: proximo.current++, de: 'atlas', texto: PEDIR_TELA }])
    setTexto(''); setFalado(false); setAviso('')
  }
  const naoAparece = () => { pedirTela('Não aparece isso para mim.'); setEsperandoTela('O que você me orientou não aparece para mim.') }
  const enviar = async (mensagem: string, vindoDaVoz = false, jaNaTela = false) => {
    const t = mensagem.trim()
    if (!t || ocupado) return
    const temPrintNovo = prints.length > printsNoEnvio.current
    if (!jaNaTela && numPasso && TRAVOU.test(t) && !temPrintNovo && !esperandoTela) { pedirTela(t, vindoDaVoz); setEsperandoTela(t); return }
    const diagnostico = jaNaTela || !!esperandoTela
    if (!jaNaTela) setEsperandoTela(null)
    printsNoEnvio.current = prints.length
    const id = ++reqId.current
    const antes = historico()
    if (!jaNaTela) setMsgs((m) => [...m, { id: proximo.current++, de: 'cliente', texto: t, falado: vindoDaVoz }])
    setTexto('')
    setFalado(false)
    setAviso('')
    setOcupado(true)
    // O dono disse que continua: o conserto que já terminou conta como tentativa (a regra mora no processo principal).
    if (forca && contexto.pasta && NAO_DEU.test(t)) void forca.naoDeu(contexto.pasta).then(setEstadoForca, forcaFalha)
    try {
      // A resposta do Claude é DADO: passa pelo normalizador (texto simples, sem promessa de gente, página só da lista fechada).
      const bruta = await ajuda.conversar({ ...contexto, print: prints[prints.length - 1] ?? null, ...(diagnostico ? { diagnostico: true } : {}) }, antes, t)
      const r: RespostaAjuda = { ...normalizarResposta(bruta), ...doAtlas(bruta) }
      if (id === reqId.current) {
        setMsgs((m) => [...m, { id: proximo.current++, de: 'atlas', texto: r.texto, resposta: r }])
        const turnos = [...antes, { de: 'cliente' as const, texto: t }, { de: 'atlas' as const, texto: r.texto }]
        const vezes = turnos.filter((x) => x.de === 'cliente' && (x.texto === AINDA_NAO_DEU || NAO_DEU.test(x.texto))).length
        if (r.naoResolvido) void anotarCaso('sem-saida', turnos, !podeCorrigir)
        else if (vezes >= 2) void anotarCaso('ainda-nao-deu', turnos, !podeCorrigir)
        // O Atlas é a solução: em vez de parar no "não achei", oferece corrigir na própria obra.
        if (r.mudar && propor) setProposta(r.mudar)
        else if (r.barrada) setOferta(null) // presa: a correção não começaria; a resposta já diz o que destrava
        else if (r.escolha) setOferta(null)
        else if (corrigindo !== 'indo') {
          if (r.corrigir) setOferta({ oQue: r.corrigir, turnos })
          else if (r.naoResolvido || vezes >= 2) setOferta({ oQue: SEM_CAUSA, turnos })
        }
      }
    } catch (e) {
      if (id === reqId.current) setAviso(textoDaTrava(e, 'Não consegui responder.'))
    } finally { if (id === reqId.current) setOcupado(false) }
  }

  // O print chegou depois do "me mostra a tela": o que a pessoa disse vai ao Claude em modo diagnóstico, sem ela digitar de novo.
  const enviarRef = useRef(enviar)
  useEffect(() => { enviarRef.current = enviar })
  useEffect(() => {
    if (!esperandoTela || prints.length <= printsNoEnvio.current || ocupado) return
    const t = esperandoTela
    setEsperandoTela(null)
    void enviarRef.current(t, false, true)
  }, [prints.length, esperandoTela, ocupado])

  const comecarCorrecao = async () => {
    if (!oferta || !corrigir || corrigindo === 'indo') return
    setCorrigindo('indo')
    setAviso('')
    // Problema novo: a contagem do Força total recomeça do zero.
    if (forca && contexto.pasta && !mesmoProblema(oferta.turnos)) void forca.resolvido(contexto.pasta).then(setEstadoForca, forcaFalha)
    try {
      const r = await corrigir(oferta.turnos, oferta.oQue)
      setCorrigindo('feito')
      setOferta(null)
      setFechado(true)
      setMsgs((m) => [...m, { id: proximo.current++, de: 'atlas', texto: r.naFila
        ? 'Combinado. A obra está trabalhando agora: assim que terminar a parte que está fazendo agora, o Atlas começa esta correção sozinho, antes de qualquer outra coisa. Você acompanha no painel da obra.'
        : 'Pronto. O Atlas já está corrigindo isso na obra: ele repete o seu passo, acha a causa, corrige e testa. Você acompanha no painel da obra; quando ficar pronto, a correção aparece para você conferir em Pedir mudança.' }])
    } catch (e) {
      setCorrigindo('nao')
      setAviso(e instanceof Error && e.message === 'politica-bloqueado' ? 'Esse pedido o Atlas não faz (é um sistema que constrói sistemas).' : textoDaTrava(e, 'Não consegui começar a correção.'))
    }
  }

  const abrirPagina = async (id: unknown, r?: RespostaAjuda) => {
    if (!ehPaginaId(id)) return
    const g = abrirGuia && r ? guiaDaAjuda(r) : null
    if (g && abrirGuia) { abrirGuia(g); return }
    try { await ajuda.abrirPagina(id) } catch (e) { setAviso(textoDaTrava(e, 'Não consegui abrir a página.')) }
  }
  const deuCerto = async () => {
    setFechado(true)
    if (forca && contexto.pasta) void forca.resolvido(contexto.pasta).then(setEstadoForca, forcaFalha)
    let recado: string | null = null
    if (onDeuCerto) { try { recado = await onDeuCerto() } catch { recado = null } }
    setMsgs((m) => [...m, { id: proximo.current++, de: 'atlas', texto: recado ?? 'Que bom que deu certo! Se aparecer outra coisa, é só me chamar por aqui.' }])
  }

  // Fechar com a conversa aberta e sem "deu certo": o caso não resolvido também vai ao painel.
  const fechar = () => {
    if (!fechado && msgs.some((m) => m.de === 'cliente')) void anotarCaso('fechou-sem-resolver', historico(), false)
    onFechar()
  }

  const tirar = async () => {
    const p = await ajuda.tirarPrint(contexto.pasta).catch(() => null)
    if (p) setPrints((l) => [...l, p])
    else setAviso('Não consegui tirar o print agora. Você pode anexar uma imagem ou contar com palavras.')
  }
  // Print copiado (Win+Shift+S, WhatsApp) colado com Ctrl+V, ou imagem arrastada: vira anexo pelo mesmo caminho seguro do adaptador.
  const usarDataUrl = async (dataUrl: string) => {
    const p = ajuda.colarImagem ? await ajuda.colarImagem(contexto.pasta, dataUrl).catch(() => null) : null
    if (p) { setAviso(''); setPrints((l) => [...l, p]) } else setAviso(RECADO_IMAGEM)
  }
  // Luiz (25/12/2026 07h16): no Atlas de verdade o Ctrl+V às vezes não traz a imagem no evento; o Atlas lê o print direto da área de transferência.
  const colouImagem = useRef(false)
  const colarCopiado = async (avisarSemPrint: boolean) => {
    if (!ajuda.printCopiado) return
    const d = await ajuda.printCopiado().catch(() => null)
    if (d) await usarDataUrl(d)
    else if (avisarSemPrint) setAviso('Não achei nenhum print copiado. Tire o print (no Windows: Windows + Shift + S) e toque aqui de novo.')
  }
  const usarArquivo = (f: File) => {
    colouImagem.current = true
    if (!/^image\/(png|jpeg|webp)$/.test(f.type)) { setAviso(RECADO_IMAGEM); return }
    const leitor = new FileReader()
    leitor.onload = () => { void usarDataUrl(String(leitor.result)) }
    leitor.onerror = () => setAviso(RECADO_IMAGEM)
    leitor.readAsDataURL(f)
  }
  const imagemDe = (lista: FileList | File[] | null | undefined) => Array.from(lista ?? []).find((f) => f.type.startsWith('image/'))
  // Luiz (24/12/2026): no Windows o print colado às vezes chega só em "items" (sem "files").
  const imagemDoClipboard = (d: DataTransfer | null | undefined) => imagemDe(d?.files) ?? Array.from(d?.items ?? []).filter((it) => it.kind === 'file' && it.type.startsWith('image/')).map((it) => it.getAsFile()).find((f): f is File => !!f)
  const colar = (e: ClipboardEvent<HTMLElement>) => {
    const f = imagemDoClipboard(e.clipboardData)
    if (!f) return // texto: cola normal
    e.preventDefault()
    e.stopPropagation()
    usarArquivo(f)
  }
  // Com o foco fora da Ajuda (na tela de trás), o Ctrl+V vai para a página: com a Ajuda aberta, a imagem vem para cá mesmo assim.
  const usarRef = useRef(usarArquivo)
  const copiadoRef = useRef(colarCopiado)
  useEffect(() => { usarRef.current = usarArquivo; copiadoRef.current = colarCopiado })
  useEffect(() => {
    if (escondida) return
    const naPagina = (e: globalThis.ClipboardEvent) => {
      if (e.defaultPrevented) return
      const f = imagemDoClipboard(e.clipboardData)
      if (!f) return
      e.preventDefault()
      usarRef.current(f)
    }
    // Ctrl+V: se nenhum evento de colar trouxe a imagem, pede o print copiado ao Atlas (área de transferência do computador).
    const naTecla = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 'v') return
      colouImagem.current = false
      window.setTimeout(() => { if (!colouImagem.current) void copiadoRef.current(false) }, 120)
    }
    document.addEventListener('paste', naPagina)
    document.addEventListener('keydown', naTecla)
    return () => { document.removeEventListener('paste', naPagina); document.removeEventListener('keydown', naTecla) }
  }, [escondida])
  const soltar = (e: DragEvent<HTMLElement>) => {
    const f = imagemDe(e.dataTransfer?.files)
    if (!f) return
    e.preventDefault()
    usarArquivo(f)
  }
  const anexar = async () => {
    const p = await ajuda.anexarImagem(contexto.pasta).catch(() => null)
    if (p) setPrints((l) => [...l, p])
  }

  return (
    <>
    {contexto.origem === 'erro' && (
      <div className="at-ajuda-p__erro" role="alert">
        <span aria-hidden="true">!</span>
        <div><b>{textoDaObra(contexto.erro?.titulo, 100) || 'Algo deu errado.'}</b><span>O Claude já abriu ao lado, com o print da tela.</span></div>
      </div>
    )}
    {/* D1: a Ajuda em foco. O resto do Atlas embaça e escurece; tocar nele fecha a Ajuda. */}
    {!aoLado && <div className="at-ajuda-p__fundo" aria-hidden="true" hidden={escondida} onClick={fechar} />}
    <aside className="at-ajuda-p" hidden={escondida} aria-label="Claude" onPaste={colar} onDragOver={(e) => { if (e.dataTransfer?.types?.includes('Files')) e.preventDefault() }} onDrop={soltar}>
      <header className="at-ajuda-p__topo">
        <span className="at-ajuda-p__logo"><Icone nome="brilho" tamanho={22} /></span>
        <div className="at-ajuda-p__tit">
          <b>Claude</b>
          <span>{contexto.obra ? `com a sua conta do Claude · olhando o ${textoDaObra(contexto.obra, 60)}` : 'com a sua conta do Claude · olhando o Atlas'}</span>
        </div>
        <button type="button" className="at-ajuda-p__fechar" aria-label="Fechar a Ajuda" onClick={fechar}><Icone nome="x" tamanho={20} /></button>
      </header>
      <div className="at-ajuda-p__conversa" role="log" aria-live="polite">
        <div className="at-ajuda-p__balao at-ajuda-p__balao--atlas">{saudacaoAjuda(contexto, nome)}</div>
        {msgs.length === 0 && !ocupado && contexto.origem !== 'erro' && (
          <div className="at-ajuda-p__pedidos" role="group" aria-label="Peça qualquer coisa">
            <span className="at-ajuda-p__rot">Peça qualquer coisa</span>
            {(contexto.pasta || contexto.obra ? PEDIDOS_OBRA : PEDIDOS_GERAIS).map((p) => <button key={p} type="button" onClick={() => void enviar(p)}>{p}</button>)}
            {sucesso?.resumo && <OQueConferiu ponte={sucesso} onNivel={onNivel} />}
          </div>
        )}
        {prints.length > 0 && (
          <div className="at-ajuda-p__eu">
            {prints.map((p, i) => <QuadroPrint key={i} print={p} />)}
          </div>
        )}
        {msgs.map(comBotaoNaTela).map((m) => m.de === 'cliente' ? (
          <div key={m.id} className="at-ajuda-p__eu">
            <div className="at-ajuda-p__balao at-ajuda-p__balao--eu">
              {m.falado && <span className="at-ajuda-p__falado"><Icone nome="microfone" tamanho={12} /> falado</span>}
              {m.texto}
            </div>
          </div>
        ) : (
          <div key={m.id} className="at-ajuda-p__balao at-ajuda-p__balao--atlas">
            <span>{m.texto}</span>
            {m.resposta?.passos && !(ehUltima(m) && (oferta || proposta)) && !(corrigindo === 'feito' && m.resposta.corrigir) && (
              <ol className="at-ajuda-p__passos">
                {m.resposta.passos.map((p, i) => <li key={i}><b>{i + 1}.</b> {p}</li>)}
              </ol>
            )}
            {m.resposta?.traducoes && !(ehUltima(m) && (oferta || proposta)) && !(corrigindo === 'feito' && m.resposta.corrigir) && (
              <ul className="at-ajuda-p__trad" aria-label="O que quer dizer">
                {m.resposta.traducoes.map((t) => <li key={t.en}><b>{t.en}</b> quer dizer “{t.pt}”</li>)}
              </ul>
            )}
            {m.resposta?.depois && !(corrigindo === 'feito' && m.resposta.corrigir) && <span className="at-ajuda-p__depois">{m.resposta.depois}</span>}
            {/* Luiz (22/12/2026 06h54): no máximo UMA ação por resposta. Com página, primeiro "Abrir a página certa"; depois de
                abrir, o mesmo lugar vira "Fiz, deu certo". Quando o Atlas mesmo corrige ou propõe, a ação é só a dele (lá embaixo).
                Para dizer que não deu, a pessoa escreve (o Claude entende e vai por outro caminho). */}
            {(m.resposta?.passos || (m.resposta?.ligar && onLigarConta)) && !(ehUltima(m) && (oferta || proposta)) && !(corrigindo === 'feito' && m.resposta.corrigir) && (
              <div className="at-ajuda-p__acoes">
                {m.resposta.ligar && onLigarConta
                  ? <button type="button" className="at-ajuda-p__primario" disabled={fechado || !ehUltima(m)} onClick={() => onLigarConta(m.resposta!.ligar!)}>{m.resposta.ligar === 'GitHub' ? 'Ligar o GitHub' : m.resposta.ligar === 'Vercel' ? 'Ligar a Vercel' : 'Ligar o Supabase'}</button>
                  : m.resposta.pagina && !abertas.has(m.id)
                  ? <button type="button" className="at-ajuda-p__primario" disabled={fechado || !ehUltima(m)} onClick={() => { setAbertas((a) => new Set(a).add(m.id)); void abrirPagina(m.resposta?.pagina, m.resposta) }}>Abrir a página certa</button>
                  : <button type="button" className="at-ajuda-p__primario" disabled={fechado || !ehUltima(m) || ocupado} onClick={() => { void deuCerto() }}><Icone nome="check" tamanho={14} /> Fiz, deu certo</button>}
                {ehUltima(m) && !fechado && <button type="button" className="at-ajuda-p__link" disabled={ocupado} onClick={naoAparece}>Não aparece isso para mim</button>}
              </div>
            )}
            {m.resposta?.escolha && escolher && ehUltima(m) && !fechado && (
              <div className="at-ajuda-p__escolha" role="group" aria-label="Escolha como a obra segue">
                {m.resposta.escolha.map((o, i, todas) => (
                  <div key={o.rotulo}>
                    <button type="button" className={(todas.some((x) => x.recomendada) ? todas.findIndex((x) => x.recomendada) === i : i === 0) ? 'at-ajuda-p__primario' : 'at-ajuda-p__sec'} disabled={!!escolhendo || ocupado} onClick={() => void escolherOpcao(o.rotulo)}>{o.rotulo}</button>
                    {o.explica && <span className="at-ajuda-p__depois">{o.explica}</span>}
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}
        {oferta && corrigindo !== 'feito' && (
          <div className="at-ajuda-p__balao at-ajuda-p__balao--atlas at-ajuda-p__corrige" role="group" aria-label="Corrigir na obra">
            <b>Isso eu corrijo na própria obra.</b>
            <span>O Atlas repete o seu passo no sistema de verdade, acha a causa, corrige e testa. Você acompanha no painel da obra.</span>
            <div className="at-ajuda-p__acoes">
              <button type="button" className="at-ajuda-p__primario" disabled={corrigindo === 'indo'} onClick={() => void comecarCorrecao()}>{corrigindo === 'indo' ? 'Começando…' : 'Pode corrigir'}</button>
            </div>
            {/* Luiz (25/12/2026 19h19): "Começando…" sozinho parecia travado. Abrir a correção na obra leva até um minuto. */}
            {corrigindo === 'indo' && <span role="status" className="at-ajuda-p__depois">Abrindo a correção na obra. Leva até um minuto: pode deixar esta janela aberta.</span>}
          </div>
        )}
        {proposta && propor && (
          <div className="at-ajuda-p__balao at-ajuda-p__balao--atlas at-ajuda-p__corrige" role="group" aria-label="Proposta de mudança">
            <b>Isso vira uma proposta.</b>
            <span>O Atlas mostra como vai ficar em Pedir mudança. Nada muda no seu sistema antes do seu OK.</span>
            <div className="at-ajuda-p__acoes">
              <button type="button" className="at-ajuda-p__primario" onClick={() => { propor(proposta); onFechar() }}>Ver a proposta</button>
            </div>
          </div>
        )}
        {/* Luiz (09/12/2026, 22h57): espera sempre com barra que anda; tela parada parece que deu problema. */}
        {ocupado && <div className="at-ajuda-p__balao at-ajuda-p__balao--atlas at-ajuda-p__trab"><Trabalhando titulo="Estou olhando…" segundos={35} etapas={['Ler a sua mensagem', 'Olhar a obra: código, diário e erros', 'Escrever a resposta']} /></div>}
        {aviso && <p className="at-ajuda-p__aviso" role="alert">{aviso}</p>}
        {forca && (forcaAberta || estadoForca.destaque || estadoForca.aberta) && (
          <CartaoForca estado={estadoForca} onEstado={setEstadoForca} principal={!oferta && !proposta} onAgoraNao={forcaAberta && !estadoForca.destaque ? () => setForcaAberta(false) : undefined}
            uso={{ forca, pasta: contexto.pasta ?? null, tela: contexto.onde ?? telaAtual ?? '', historico, onVoltou: (v) => onVoltouForca?.(v, historico()) ?? Promise.resolve(''), onBaixar: () => void abrirPagina('claude-app') }} />
        )}
        <div ref={fim} />
      </div>
      <footer className="at-ajuda-p__rodape">
        <StatusVoz embutido />
        <div className="at-ajuda-p__chips">
          <button type="button" className="at-ajuda-p__chip" onClick={() => void tirar()}><Icone nome="imagem" tamanho={15} /> Tirar print da tela</button>
          <button type="button" className="at-ajuda-p__chip" onClick={() => void anexar()}><Icone nome="clipe" tamanho={15} /> Anexar imagem</button>
          {ajuda.printCopiado && <button type="button" className="at-ajuda-p__chip" onClick={() => void colarCopiado(true)}><Icone nome="clipe" tamanho={15} /> Colar o print copiado</button>}
          <span className="at-ajuda-p__dica-cel"><Icone nome="clipe" tamanho={15} /> Print copiado? Cole aqui com Ctrl+V ou arraste a imagem</span>
          <span className="at-ajuda-p__dica-cel" title="No app do Atlas no celular, toque em “Foto para a Ajuda” e tire a foto da tela: ela aparece aqui sozinha."><Icone nome="celular" tamanho={15} /> Foto pelo celular: no Atlas do celular, “Foto para a Ajuda”</span>
        </div>
        <form className="at-ajuda-p__linha" onSubmit={(e) => { e.preventDefault(); void enviar(texto, falado) }}>
          <Microfone gravando={gravando} onAlternar={alternar} className="at-ajuda-p__mic" destaque />
          <label htmlFor="msgAjuda" className="at-ajuda-p__so-leitor">Mensagem para o Claude</label>
          <input id="msgAjuda" value={texto} disabled={ocupado} placeholder="Fale ou escreva para o Claude…" onChange={(e) => { setTexto(e.target.value); if (!e.target.value) setFalado(false) }} />
          <button type="submit" className="at-ajuda-p__enviar" aria-label="Enviar" disabled={!texto.trim() || ocupado}><Icone nome="seta" tamanho={18} /></button>
        </form>
        {forca && !forcaAberta && !estadoForca.destaque && !estadoForca.aberta && (
          <button type="button" className="at-forca__discreto" onClick={() => { setForcaAberta(true); requestAnimationFrame(() => fim.current?.scrollIntoView?.({ block: 'end' })) }}><Icone nome="raio" tamanho={14} /> Não resolveu por aqui? <u>Força total: abrir o Claude</u></button>
        )}
        {!suportado && <span className="at-ajuda-p__dica">Este navegador não escuta a sua voz. Pode digitar normalmente.</span>}
      </footer>
    </aside>
    </>
  )
}
