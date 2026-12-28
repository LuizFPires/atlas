import { explicarParada, type ParadaExplicada } from './parada-obra'
import { juntarRepetidas, textoDaEscolha } from './mudancas-prontas'
import type { EsperaVoce } from './ponte-ocorrencia'
import { CartaoFazendo, CartaoPublicar } from './QuadroMudancas'
import type { EstadoObra } from './ponte-painel'
import { BloqueioPolitica } from './BloqueioPolitica'
import { textoDaTrava } from './explicar-trava'
import { motivoDoTravamento } from './motivo-travou'
import { politicaIndisponivel, type PontePolitica, type ResultadoPolitica } from './ponte-politica'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Icone, Microfone, useVoz } from '../ui'
import { Trabalhando } from '../ui/Trabalhando'
import { textoDaObra } from './ponte-cota'
import type { PonteArquivos } from './ponte-arquivos'
import { type DecisaoTela, type PreviaPosObra, SemLicencaError, TIPOS_PEDIDO, executarComLicenca, recadoLicenca, type PonteLicenca, type ItemLista, type PedidoAnterior, type PedidoPosObra, type PedidoGuardado, type PlanoPosObra, type PontePosObra, type StatusPedido, type TipoPedido, TEXTO_ANDAMENTO } from './ponte-posobra'
import { NOME_CONTA_NOVA, pedirContas, type ContaNova } from './contas-pedidas'
import { CarrosselTelas } from './CarrosselTelas'
import { telasParaVer } from './telas-para-ver'
import { RecadoPedido } from './RecadoPedido'
import { ListaPedidos } from './ListaPedidos'
import './posobra.css'

interface Props {
  /** Luiz (25/12/2026 09h53): o estado da obra, para o cartão Em andamento dizer "parada" quando ninguém trabalha. */
  estadoObra?: (pasta: string) => Promise<EstadoObra>
  /** O pedido já escrito (ex.: a primeira melhoria de um sistema trazido). */
  textoInicial?: string
  obra: { nome: string; pasta: string }
  posobra: PontePosObra
  arquivos?: PonteArquivos
  /** Licença em dia (S4 /verificar): conferida ANTES de mexer na obra. */
  licenca: PonteLicenca
  /** Depois que a correção virou versão de teste: ver o andamento no painel da obra. */
  onAcompanhar?: () => void
  /** M65: análise quando o pedido é bloqueado pela política. */
  politica?: PontePolitica
  /** Destravar pelo app: abre o Chamar o Claude com o motivo de o pedido não ter saído. */
  onAjuda?: (contexto: { onde: string; erro?: string }) => void
  /** Aprovar antes (Luiz, 27/11/2026): abre a versão de teste neste computador para conferir. */
  onVerTeste?: () => Promise<void>
  /** Aprovar antes: publica as mudanças conferidas (Colocar no ar). */
  onColocarNoAr?: (ids?: string[], todas?: boolean) => Promise<void>
  /** Conta nova pedida pela mudança (Fly.io, 29/11/2026): já está ligada neste computador? */
  contaLigada?: (conta: ContaNova) => Promise<boolean>
  /** Abre a trilha das contas só com esta conta. */
  onLigarConta?: (conta: ContaNova) => void
  /** Obra terminando um passo na nuvem: de quanto em quanto tempo o ajuste guardado é tentado de novo (padrão 30 s). */
  nuvemTentarMs?: number
  /** Veio do "Ver a proposta" do Claude: já manda o pedido para montar Como vai ficar (sem mexer na obra). */
  comecarJa?: boolean
  /** O que espera o dono (livro de ocorrências), mesmo com a obra trabalhando em outra parte. */
  esperas?: { ler: () => Promise<EsperaVoce[]>; feito: (id: number) => Promise<void> }
  /** Veio de um botão "pedir mudança": já abre o formulário. */
  abrirPedido?: boolean
  onPedidoAberto?: () => void
  /** Como está a publicação desta obra agora (null = não está publicando). */
  publicacao?: () => Promise<'rodando' | 'corrigindo' | null>
}

const ROTULO_STATUS: Record<StatusPedido, string> = { 'no-ar': 'No ar', 'para-conferir': 'Para conferir', 'em-andamento': 'Em andamento', cancelada: 'Cancelada', descartada: 'Descartada' }
const SO_PARA_VER = ['servico', 'pronto', 'aprovado', 'erro', 'bloqueado'] as const
const SO_ANDANDO = ['fila', 'desenhando'] as const
const rotuloDe = (h: PedidoAnterior) => (h.status === 'em-andamento' && h.andamento === 'publicar' ? 'Falta publicar' : h.status === 'em-andamento' && h.andamento === 'teste' ? 'Feita · falta o teste' : h.status === 'em-andamento' && h.andamento === 'publicando' ? 'Pausada enquanto publica' : h.status === 'em-andamento' && h.fila === 'agora' ? 'Sendo feita' : h.status === 'em-andamento' && h.fila === 'fila' ? (h.posicao ? `${h.posicao}ª da fila` : 'Na fila') : ROTULO_STATUS[h.status])
/** Cancelar e descartar (Guilherme, 27/11/2026): o que acontece, em português, antes de confirmar. */
const textoConfirmar = (h: PedidoAnterior) => h.status === 'para-conferir'
  ? 'Ela não vai para o ar e o Atlas desfaz na versão de teste. O que está no ar não muda.'
  : h.fila === 'agora'
    ? 'O Atlas para agora o que está fazendo nela e descarta o que ainda não ficou pronto. A fila segue com o próximo pedido.'
    : 'Ainda não começou: sai da fila e nada muda no sistema.'
const ERROS_CONTROLE: Record<string, string> = {
  'obra-trabalhando': 'A obra está trabalhando em outra mudança agora. Pause a obra e tente de novo.',
  'descartar-conflito': 'Essa mudança se misturou com outras que vieram depois, então não dá para tirar sozinha. Peça aqui em cima o que você quer desfazer.',
  'descartar-nao-achou': 'Não achei essa mudança na versão de teste. Peça aqui em cima o que você quer desfazer.',
  'ja-pronta': 'Essa mudança acabou de ficar pronta. Quando ela aparecer para conferir, use Descartar.',
  'ja-rodando': 'O Atlas ainda está terminando outra ação nesta obra. Tente de novo em instantes.',
}

/**
 * F14: pós-obra. O cliente conta, com as palavras dele, o que quer mudar (falando, escrevendo ou mandando um print).
 * Tudo o que ele diz é DADO para o Claude (o adaptador delimita); o print é só uma imagem guardada na pasta da obra.
 */
/** Hora (Brasília) em que o pedido foi guardado; hoje só a hora, outro dia com a data. */
function horaGuardado(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const fmt = (o: Intl.DateTimeFormatOptions) => d.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', ...o })
  const hoje = new Date().toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' }) === fmt({ day: '2-digit', month: '2-digit', year: 'numeric' })
  return hoje ? fmt({ hour: '2-digit', minute: '2-digit' }) : fmt({ day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
}

export function PosObra({ obra, posobra, arquivos, licenca, onAcompanhar, politica = politicaIndisponivel, onAjuda, onVerTeste, onColocarNoAr, textoInicial, contaLigada, onLigarConta, nuvemTentarMs = 30_000, comecarJa = false, estadoObra, esperas, abrirPedido = false, onPedidoAberto, publicacao: lerPublicacao }: Props) {
  // Contas novas que esta mudança pede e ainda não estão ligadas (o aviso some quando liga).
  const [faltaConta, setFaltaConta] = useState<ContaNova[]>([])
  const [avisoHist, setAvisoHist] = useState('')
  const [avisoPub, setAvisoPub] = useState('') // teste e publicação: ao lado do botão, não no topo da tela (Luiz, 26/12/2026 11h27)
  // Eduardo (09/12/2026): ajuste que esbarrou na obra trabalhando na nuvem fica guardado e é tentado de novo (botão e sozinho).
  const [ajusteNaNuvem, setAjusteNaNuvem] = useState(false)
  const [abrindo, setAbrindo] = useState<'teste' | 'noar' | 'testar' | null>(null)
  const agirHist = async (qual: 'teste' | 'noar' | 'testar', f?: () => Promise<void>) => {
    if (!f) return
    setAvisoPub(''); setAbrindo(qual)
    try { await f() } catch (e) { if (vivo.current) setAvisoPub(textoDaEscolha(e, prontas) ?? textoDaTrava(e, qual === 'teste' ? 'Não consegui abrir a versão de teste agora.' : qual === 'testar' ? 'Não consegui começar o teste agora.' : 'Não consegui começar a colocar no ar agora.')) } finally { if (vivo.current) setAbrindo(null) }
  }
  /** "Pedir uma mudança" (26/12/2026): o formulário abre quando a pessoa pede; a tela começa pelo que espera por ela. */
  const [formAberto, setFormAberto] = useState(!!textoInicial || comecarJa || abrirPedido)
  const campo = useRef<HTMLTextAreaElement>(null)
  const abrirForm = () => { setFormAberto(true); setTimeout(() => { campo.current?.scrollIntoView?.({ block: 'center' }); campo.current?.focus() }, 0) }
  const [verNoAr, setVerNoAr] = useState(false)
  const [bloqueio, setBloqueio] = useState<ResultadoPolitica | null>(null)
  const [tipo, setTipo] = useState<TipoPedido>('mudar')
  const [texto, setTexto] = useState(textoInicial ?? '')
  const [prints, setPrints] = useState<string[]>([])
  const [anexos, setAnexos] = useState<string[]>([])
  const [erro, setErro] = useState('')
  const [travou, setTravou] = useState<string | null>(null) // código do último "Pode fazer" que não saiu
  // O plano carrega o SNAPSHOT do pedido que foi explicado: "Pode fazer" executa exatamente isso.
  const [explicado, setExplicado] = useState<{ plano: PlanoPosObra; pedido: PedidoPosObra } | null>(null)
  const plano = explicado?.plano ?? null
  /** Aprovar tela por tela (26/12/2026): neste caminho (um pedido por vez) as decisões valem enquanto a tela está aberta. */
  const [decisoes, setDecisoes] = useState<Record<string, DecisaoTela>>({})
  const [vendoTelas, setVendoTelas] = useState(false)
  const setPlano = () => setExplicado(null)
  const reqId = useRef(0)
  const [rodando, setRodando] = useState(false)
  const [recadoLic, setRecadoLic] = useState('')
  const [feito, setFeito] = useState<string | null>(null)
  const [naFila, setNaFila] = useState(false) // a obra ainda trabalhava: o pedido entrou na fila (revisão geral, 02/12/2026)
  const [entendendo, setEntendendo] = useState(false)
  // Luiz (09/12/2026, pedido do Rafael que se perdeu): o pedido fica guardado no computador do "Enviar" até o "Pode fazer".
  const [guardado, setGuardado] = useState<PedidoGuardado | null>(null)
  // Rafael (10/12/2026): o desenho que ficou sem decisão volta com "Continuar", sem desenhar de novo.
  const [previaGuardada, setPreviaGuardada] = useState<PreviaPosObra | null>(null)
  const [versaoLista, setVersaoLista] = useState(0)
  const [recadoLista, setRecadoLista] = useState('')
  // Prévia desenhada (Luiz, 01/12/2026): mudança que mexe na tela é desenhada ANTES de construir.
  const [previa, setPrevia] = useState<PreviaPosObra | null>(null)
  const [desenhando, setDesenhando] = useState(false)
  const [nDesenho, setNDesenho] = useState(0)
  const [ajustandoDesenho, setAjustandoDesenho] = useState(false)
  const [ajusteDesenho, setAjusteDesenho] = useState('')
  const [pendente, setPendente] = useState(false)
  // "Não ficou assim" numa mudança para conferir.
  const [naoFicouDe, setNaoFicouDe] = useState<PedidoAnterior | null>(null)
  const [naoFicouTxt, setNaoFicouTxt] = useState('')
  const [ajustandoMudanca, setAjustandoMudanca] = useState(false)
  // Pedido aberto no histórico (o texto inteiro; o nome corta em 40 letras).
  const [aberto, setAberto] = useState<string | null>(null)
  const [historico, setHistorico] = useState<PedidoAnterior[]>([])
  // Quadro (protótipo B): a lista de pedidos é lida uma vez e cada coluna mostra os dela.
  const [listaItens, setListaItens] = useState<ItemLista[]>([])
  const [confirmar, setConfirmar] = useState<string | null>(null)
  const [controlando, setControlando] = useState(false)
  const [recadoHist, setRecadoHist] = useState('')
  const controlar = async (h: PedidoAnterior) => {
    const descartar = h.status === 'para-conferir'
    const f = descartar ? posobra.descartar : posobra.cancelar
    if (!f) return
    setControlando(true); setAvisoHist(''); setRecadoHist('')
    try {
      const r = await f.call(posobra, obra.pasta, h.id)
      if (!vivo.current) return
      setConfirmar(null)
      const nome = textoDaObra(h.nome, 60)
      setRecadoHist(descartar ? `Descartada. “${nome}” não vai para o ar.`
        : h.fila === 'agora' ? (('continuou' in r && r.continuou) ? `Cancelado. O Atlas parou “${nome}” e já começou o próximo pedido.` : `Cancelado. O Atlas parou “${nome}”.`)
          : `Cancelado. “${nome}” saiu da fila.`)
      setHistorico(await posobra.historico(obra.pasta).catch(() => historico))
    } catch (e) {
      const c = e instanceof Error ? e.message : String(e)
      if (vivo.current) setAvisoHist(ERROS_CONTROLE[c] ?? 'Não consegui agora. Tente de novo em instantes.')
    } finally { if (vivo.current) setControlando(false) }
  }
  const vivo = useRef(true)
  const desistir = async () => {
    setPrevia(null); setNDesenho(0); setAjustandoDesenho(false); setPendente(false)
    try { await posobra.descartarPrevia?.(obra.pasta) } catch { /* a planta volta na próxima vez */ }
  }
  const mudouPedido = () => { reqId.current++; setEntendendo(false); setPlano(); setRecadoLic(''); setFeito(null); setFaltaConta([]); if (previa) void desistir() }
  // Microfone: a transcrição cai no campo e continua editável antes de enviar.
  const { gravando, alternar, suportado } = useVoz((falado) => { if (!entendendo) { setTexto((t) => [t, falado].filter(Boolean).join(' ')); mudouPedido() } })

  useEffect(() => {
    vivo.current = true
    posobra.historico(obra.pasta).then((h) => { if (vivo.current) setHistorico(h) }, () => {})
    posobra.previaPendente?.(obra.pasta).then((p) => { if (vivo.current && p) { setPendente(true); setPreviaGuardada(p) } }, () => {})
    if (!comecarJa) posobra.guardado?.(obra.pasta).then((g) => { if (vivo.current && g) setGuardado(g) }, () => {})
    return () => { vivo.current = false }
  }, [posobra, obra.pasta])
  const listaAndando = listaItens.some((x) => x.estado === 'fila' || x.estado === 'desenhando')
  useEffect(() => {
    if (!posobra.listaPedidos) return
    const ler = () => { posobra.listaPedidos!(obra.pasta).then((l) => { if (vivo.current) setListaItens(l) }, () => {}) }
    const t0 = setTimeout(ler, 0)
    const t = setInterval(ler, listaAndando ? 4000 : 16000)
    return () => { clearTimeout(t0); clearInterval(t) }
  }, [posobra, obra.pasta, versaoLista, listaAndando])
  // Luiz (FIO, 26/12/2026 14h39): um pedido saiu da lista (foi construir, pela tela ou pelo celular): lê de novo as mudanças na
  // hora. Sem isso, com tudo no ar, nada relia o histórico e o pedido sumia até sair da tela e voltar.
  const idsDaLista = listaItens.map((x) => x.id).join(',')
  useEffect(() => {
    posobra.historico(obra.pasta).then((h) => { if (vivo.current) setHistorico(h) }, () => {})
  }, [posobra, obra.pasta, idsDaLista, versaoLista])
  // Luiz (26/12/2026 18h12): "como o usuário saberia disso sem você avisar?" O que espera o dono aparece sempre em "Com você".
  const [pedeVoce, setPedeVoce] = useState<EsperaVoce[]>([])
  const lerEsperas = useRef(esperas?.ler)
  useEffect(() => { lerEsperas.current = esperas?.ler })
  const olharEsperas = useCallback(async () => { const l = await lerEsperas.current?.().catch(() => null); if (l && vivo.current) setPedeVoce(l) }, [])
  useEffect(() => { const t0 = setTimeout(() => void olharEsperas(), 0); const t = setInterval(() => void olharEsperas(), 10_000); return () => { clearTimeout(t0); clearInterval(t) } }, [olharEsperas, obra.pasta])
  // Luiz (28/12/2026 19h38): publicação parada esperando a correção da vistoria. O cartão não oferece "Publicar" de novo.
  const [publicacao, setPublicacao] = useState<'rodando' | 'corrigindo' | null>(null)
  const lerPub = useRef(lerPublicacao)
  useEffect(() => { lerPub.current = lerPublicacao })
  useEffect(() => {
    const ler = () => { lerPub.current?.().then((f) => { if (vivo.current) setPublicacao(f) }, () => {}) }
    const t0 = setTimeout(ler, 0)
    const t = setInterval(ler, 10_000)
    return () => { clearTimeout(t0); clearInterval(t) }
  }, [obra.pasta])
  // Luiz (24/12/2026): com pedido andando, a % e a previsão do cartão Em andamento se atualizam sozinhas.
  const temAndando = historico.some((h) => h.status === 'em-andamento' || h.prova === 'conferindo')
  const [parada, setParada] = useState<ParadaExplicada | null>(null)
  const [sinal, setSinal] = useState<string | null>(null)
  const [agora, setAgora] = useState(() => Date.now())
  useEffect(() => {
    if (!temAndando) return
    const lerParada = () => { estadoObra?.(obra.pasta).then((e) => { if (vivo.current) { setParada(explicarParada(e)); setSinal(e.sinal ?? null); setAgora(Date.now()) } }, () => {}) }
    lerParada()
    const id = setInterval(() => { posobra.historico(obra.pasta).then((h) => { if (vivo.current) setHistorico(h) }, () => {}); lerParada() }, 10_000)
    return () => clearInterval(id)
  }, [temAndando, posobra, obra.pasta, estadoObra])

  const anexar = async () => {
    if (!arquivos) return
    try {
      const a = await arquivos.escolher('imagem')
      if (!a) return
      const g = await arquivos.guardar(obra.pasta, 'posobra/prints', a.token)
      setPrints((l) => [...l, g.nome])
      setPlano()
      setErro('')
    } catch (x) {
      setErro(x instanceof Error && x.message === 'tipo-nao-aceito'
        ? 'Esse arquivo eu não consigo olhar. Mande um print em PNG, JPG ou WEBP, ou conte com palavras.'
        : textoDaTrava(x, 'Não consegui pegar essa imagem (você pode contar com palavras).'))
    }
  }

  // Eduardo (01/12/2026): o arquivo que a obra precisa e o Atlas não consegue baixar sozinho (zip do SINAPI, tabela, contrato).
  // Fica em arquivos-do-cliente, fora do git; segue junto com o pedido.
  const enviarArquivo = async () => {
    if (!arquivos) return
    try {
      const a = await arquivos.escolher('documento')
      if (!a) return
      const g = await arquivos.guardar(obra.pasta, 'arquivos', a.token)
      setAnexos((l) => [...l, g.nome])
      setPlano()
      setErro('')
    } catch (x) {
      setErro(x instanceof Error && x.message === 'tipo-nao-aceito'
        ? 'Esse tipo de arquivo eu não aceito. Mande um zip, planilha, PDF, Word ou texto.'
        : x instanceof Error && x.message === 'grande-demais'
          ? 'Esse arquivo passa de 200 MB. Mande só a parte que a obra precisa (por exemplo, a tabela do seu estado).'
          : textoDaTrava(x, 'Não consegui pegar esse arquivo. Tente de novo.'))
    }
  }

  // O Atlas explica ANTES de mexer: nada é executado aqui. O plano vale só para o que o cliente enviou; se ele mexer no pedido, o plano some.
  const enviar = async (deGuardado?: PedidoPosObra) => {
    if (!deGuardado && ((!texto.trim() && prints.length === 0 && anexos.length === 0) || entendendo)) return
    const id = ++reqId.current
    const pedido: PedidoPosObra = deGuardado ?? { tipo, texto, prints: [...prints], ...(anexos.length ? { arquivos: [...anexos] } : {}) }
    // Lista de pedidos (Luiz, 10/12/2026 20h45): mudança vai para a lista na hora; o Atlas desenha e a pessoa já pede a próxima.
    if (!deGuardado && pedido.tipo === 'mudar' && posobra.adicionarPedido) {
      setErro('')
      try {
        const novo = await posobra.adicionarPedido(obra.pasta, pedido)
        if (!vivo.current) return
        setTexto(''); setPrints([]); setAnexos([]); setPlano()
        setVersaoLista((v) => v + 1)
        setRecadoLista(novo.id)
      } catch (x) { setErro(textoDaTrava(x, 'Não consegui pôr o pedido na lista. Tente de novo.')) }
      return
    }
    setGuardado(null)
    setEntendendo(true)
    setErro('')
    try {
      const p = await posobra.entender(obra.pasta, pedido)
      if (id !== reqId.current || !vivo.current) return
      if (p.politica?.bloqueia) { setBloqueio(p.politica); setPlano(); return }
      setExplicado({ plano: p, pedido })
      setFaltaConta([])
      if (p.mexeNaTela && pedido.tipo === 'mudar' && posobra.previa) void desenhar(pedido, p)
      if (p.contasNovas?.length) {
        const falta: ContaNova[] = []
        for (const c of p.contasNovas) if (!(await (contaLigada?.(c) ?? Promise.resolve(false)).catch(() => false))) falta.push(c)
        if (id !== reqId.current || !vivo.current) return
        if (falta.length) { pedirContas(falta, obra.nome); setFaltaConta(falta) }
      }
    } catch (x) {
      if (id !== reqId.current) return
      setPlano()
      setErro(x instanceof Error && x.message === 'pedido-vazio'
        ? 'Conte o que você quer mudar, com as suas palavras, ou mande um print.'
        : textoDaTrava(x, 'Não consegui entender o pedido (você pode contar de outro jeito).'))
    } finally { if (id === reqId.current) setEntendendo(false) }
  }

  const trazerGuardado = (g: PedidoGuardado) => {
    setTipo(g.pedido.tipo); setTexto(g.pedido.texto); setPrints([...g.pedido.prints]); setAnexos([...(g.pedido.arquivos ?? [])]); setGuardado(null); setErro(''); setFormAberto(true)
  }
  const continuarGuardado = (g: PedidoGuardado) => {
    trazerGuardado(g)
    if (g.etapa === 'entendido' && g.plano) {
      setExplicado({ plano: g.plano, pedido: g.pedido })
      if (previaGuardada) { setPrevia(previaGuardada); setVendoTelas(true); setNDesenho(1); setPendente(false) }
      else if (g.plano.mexeNaTela && g.pedido.tipo === 'mudar' && posobra.previa) void desenhar(g.pedido, g.plano)
    } else void enviar(g.pedido)
  }
  const descartarGuardado = async () => {
    setGuardado(null)
    try { await posobra.descartarGuardado?.(obra.pasta) } catch { /* volta na próxima vez; o cliente descarta de novo */ }
  }

  const desenhar = async (pedido: PedidoPosObra, pl: PlanoPosObra, ajuste?: string) => {
    if (!posobra.previa) return
    setDesenhando(true); setErro('')
    try {
      const pv = await posobra.previa(obra.pasta, pedido, pl, ajuste)
      if (!vivo.current) return
      setPrevia(pv); setDecisoes({}); setVendoTelas(true); setNDesenho((n) => n + 1); setAjustandoDesenho(false); setAjusteDesenho(''); setPendente(false)
    } catch (x) {
      if (vivo.current) setErro(textoDaTrava(x, 'Não consegui desenhar como vai ficar. Você pode pedir de outro jeito ou tentar de novo.'))
    } finally { if (vivo.current) setDesenhando(false) }
  }
  const pedirAjusteMudanca = async () => {
    if (!naoFicouDe || !posobra.naoFicou || !naoFicouTxt.trim() || ajustandoMudanca) return
    setAjustandoMudanca(true); setAvisoHist(''); setRecadoHist(''); setAjusteNaNuvem(false)
    try {
      const r = await posobra.naoFicou(obra.pasta, naoFicouDe.id, naoFicouTxt, [])
      if (!vivo.current) return
      setNaoFicouDe(null); setNaoFicouTxt('')
      setRecadoHist(`Combinado: o Atlas está ajustando “${textoDaObra(naoFicouDe.nome, 60)}”. Quando ficar pronto, ela aparece de novo para você conferir.`)
      void r
      setHistorico(await posobra.historico(obra.pasta).catch(() => historico))
    } catch (x) {
      const c = x instanceof Error ? x.message : ''
      if (!vivo.current) return
      if (c === 'obra-na-nuvem') { setAjusteNaNuvem(true); setAvisoHist('A obra está terminando um passo na nuvem do seu GitHub, e só um lugar trabalha por vez. Seu pedido está guardado: o Atlas tenta de novo sozinho a cada 30 segundos, ou toque em Tentar de novo.'); return }
      setAvisoHist(x instanceof SemLicencaError || c === 'sem-licenca' ? 'A licença do Atlas não está em dia, então ele não pode mexer agora.' : textoDaTrava(x, 'Não consegui pedir o ajuste agora. Tente de novo em instantes.'))
    } finally { if (vivo.current) setAjustandoMudanca(false) }
  }

  const avisarAberto = useRef(onPedidoAberto)
  useEffect(() => { if (abrirPedido) avisarAberto.current?.() }, [abrirPedido])
  const comecou = useRef(false)
  useEffect(() => {
    if (!comecarJa || comecou.current || !textoInicial?.trim()) return
    comecou.current = true
    void enviar()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- uma vez, ao abrir pelo "Ver a proposta"
  }, [])
  const tentarAjuste = useRef(pedirAjusteMudanca)
  useEffect(() => { tentarAjuste.current = pedirAjusteMudanca })
  useEffect(() => {
    if (!ajusteNaNuvem || ajustandoMudanca) return
    const t = setTimeout(() => void tentarAjuste.current(), nuvemTentarMs)
    return () => clearTimeout(t)
  }, [ajusteNaNuvem, ajustandoMudanca, nuvemTentarMs])

  // "Pode fazer": confere a licença e SÓ ENTÃO roda a correção pelo mesmo pipeline da obra. Sem licença em dia, nada roda.
  const aprovar = async () => {
    if (!explicado || rodando) return
    setRodando(true)
    setErro('')
    setTravou(null)
    setRecadoLic('')
    try {
      const r = await executarComLicenca(licenca, posobra, obra.pasta, explicado.pedido, previa ? { ...explicado.plano, previa: { versao: previa.versao } } : explicado.plano)
      setFeito(r.nome)
      setNaFila(!!r.naFila)
      setPlano()
      setPrevia(null); setNDesenho(0)
      setTexto('')
      setPrints([])
      setAnexos([])
      setHistorico(await posobra.historico(obra.pasta).catch(() => historico))
    } catch (x) {
      if (x instanceof SemLicencaError) setRecadoLic(recadoLicenca(x.motivo))
      else {
        const codigo = x instanceof Error ? x.message : ''
        setTravou(codigo)
        setErro(motivoDoTravamento(codigo, 'Não consegui começar. Nada foi mexido no seu sistema.'))
      }
    } finally { setRodando(false) }
  }

  if (bloqueio) {
    return (
      <main className="at-pos">
        <BloqueioPolitica modo={bloqueio.situacao === 'embargada' || bloqueio.situacao === 'recusada' ? 'embargada' : 'pedido'} sinais={bloqueio.sinais} obra={obra.pasta} politica={politica} onVoltar={() => { setBloqueio(null); setTexto(''); setPrints([]); setAnexos([]) }} />
      </main>
    )
  }

  /** "Não ficou assim" e a confirmação de tirar: as mesmas perguntas no cartão de publicar e na lista. */
  const extrasHist = (h: PedidoAnterior, verbo: string) => (
            <>
              {naoFicouDe?.id === h.id && (
                <section className="at-pos__naoficou" aria-label="O que ficou diferente">
                  <label htmlFor={`naoficou-${h.id}`}>O que ficou diferente do que você queria? O Atlas corrige esta mesma mudança.</label>
                  <textarea id={`naoficou-${h.id}`} rows={3} value={naoFicouTxt} disabled={ajustandoMudanca} onChange={(e) => setNaoFicouTxt(e.target.value)} placeholder="Ex.: ao tocar na foto ela abre pequena; queria grande, no meio da tela" />
                  <div>
                    <button type="button" className="at-pos__sec" disabled={ajustandoMudanca} onClick={() => setNaoFicouDe(null)}>Voltar</button>
                    <button type="button" className="at-pos__ok" disabled={ajustandoMudanca || !naoFicouTxt.trim()} onClick={() => void pedirAjusteMudanca()}>{ajustandoMudanca ? 'Pedindo…' : 'Ajustar esta mudança →'}</button>
                  </div>
                </section>
              )}
              {confirmar === h.id && (
                <div className="at-pos__confirma" role="group" aria-label={`Confirmar: ${verbo.toLowerCase()} ${textoDaObra(h.nome, 60)}`}>
                  <span><b>{verbo} “{textoDaObra(h.nome, 60)}”?</b> {textoConfirmar(h)}</span>
                  <div>
                    <button type="button" className="at-pos__sec" disabled={controlando} onClick={() => setConfirmar(null)}>Manter</button>
                    <button type="button" className="at-pos__perigo" disabled={controlando} onClick={() => void controlar(h)}>{controlando ? 'Fazendo…' : `Sim, ${verbo.toLowerCase()}`}</button>
                  </div>
                </div>
              )}
            </>
  )
  const fichaHist = (h: PedidoAnterior) => {
          const pode = (h.podeCancelar && !!posobra.cancelar) || (h.podeDescartar && !!posobra.descartar)
          const verbo = h.status === 'para-conferir' ? 'Tirar' : 'Cancelar'
          return (
            <div key={h.id} className={`at-pos__hist${h.fila === 'agora' ? ' at-pos__hist--agora' : ''}${h.status === 'cancelada' || h.status === 'descartada' ? ' at-pos__hist--fora' : ''}`}>
              <div>
                {h.texto || h.combinado ? (
                  <button type="button" className="at-pos__hist-nome" aria-expanded={aberto === h.id} onClick={() => setAberto((x) => (x === h.id ? null : h.id))}><b>{textoDaObra(h.titulo || h.nome, 60)}</b><span className="at-pos__hist-mais" aria-hidden="true">{aberto === h.id ? '▴' : '▾'}</span></button>
                ) : <b>{textoDaObra(h.titulo || h.nome, 60)}</b>}
                <span className={`at-pos__st at-pos__st--${h.status}${h.fila ? ` at-pos__st--${h.fila}` : ''}`}>{rotuloDe(h)}</span>
              </div>
              {h.status === 'em-andamento' && h.andamento && <p className={`at-pos__prova at-pos__prova--${h.andamento === 'demorando' || h.andamento === 'teste' ? 'vista' : 'sem-prova'}`}>{TEXTO_ANDAMENTO[h.andamento]}</p>}
              {aberto === h.id && (
                <div className="at-pos__hist-todo">
                  {h.texto && <><span className="at-pos__plano-rot">{h.origem === 'vistoria' ? 'O QUE O ATLAS ACHOU' : 'O QUE VOCÊ PEDIU'}</span><p>{textoDaObra(h.texto, 4000)}</p></>}
                  {h.combinado && h.combinado.length > 0 && <><span className="at-pos__plano-rot">O QUE O ATLAS COMBINOU</span><p>{textoDaObra(h.combinado[0], 400)}</p><ol>{h.combinado.slice(1).map((c, i) => <li key={i}>{textoDaObra(c, 400)}</li>)}</ol></>}
                </div>
              )}
              <div className="at-pos__hist-pe">
                <span>{h.data}</span>
                {(h.status === 'para-conferir' || h.status === 'no-ar') && posobra.naoFicou && naoFicouDe?.id !== h.id && <button type="button" className="at-pos__cancelar" disabled={controlando || ajustandoMudanca} onClick={() => { setNaoFicouDe(h); setNaoFicouTxt(''); setConfirmar(null); setRecadoHist(''); setAvisoHist('') }}>Não ficou assim</button>}
                {pode && confirmar !== h.id && <button type="button" className="at-pos__cancelar" disabled={controlando} onClick={() => { setConfirmar(h.id); setRecadoHist(''); setAvisoHist('') }} aria-label={`${verbo} ${textoDaObra(h.nome, 60)}`}>{verbo}</button>}
              </div>
              {extrasHist(h, verbo)}
            </div>
          )
  }

  const telasDaPrevia = telasParaVer(previa)
  const prontas = historico.filter((h) => h.status === 'para-conferir')
  /** Construída, esperando só você publicar para o Atlas testar no ar (Luiz, FIO, 26/12/2026 17h52). */
  const faltaPublicar = historico.filter((h) => h.status === 'em-andamento' && h.andamento === 'publicar')
  const andandoHist = historico.filter((h) => h.status === 'em-andamento' && h.andamento !== 'publicar')
  /** A da vez (ou feita, faltando só o teste com dados reais). */
  const daVez = andandoHist.filter((h) => h.fila === 'agora' || h.andamento === 'teste')
  const naFilaHist = andandoHist.filter((h) => !daVez.includes(h)).sort((a, b) => (a.posicao ?? 99) - (b.posicao ?? 99))
  const noArHist = historico.filter((h) => h.status === 'no-ar')
  const guardadoAVista = !!guardado && !explicado && !entendendo && !feito && !(pendente && guardado.plano)
  const comVoce = (juntarRepetidas(prontas).length ? 1 : 0) + faltaPublicar.length + pedeVoce.length + listaItens.filter((x) => (SO_PARA_VER as readonly string[]).includes(x.estado)).length + (parada?.voce && !pedeVoce.length ? daVez.length : 0) + (guardadoAVista ? 1 : 0)
  const comAtlas = (parada?.voce && !pedeVoce.length ? 0 : daVez.length) + naFilaHist.length + listaItens.filter((x) => (SO_ANDANDO as readonly string[]).includes(x.estado)).length
  const mostraForm = formAberto || entendendo || !!plano || !!feito || !!erro || desenhando || (pendente && !previa)
  // Os botões de decisão da prévia, no cartão (o carrossel decide tela por tela).
  const decisao = previa && (
    <div className="at-pos__plano-acoes">
      {telasDaPrevia.length > 0
        ? <button type="button" className="at-pos__ok" onClick={() => setVendoTelas(true)} disabled={rodando || desenhando}>{rodando ? 'Conferindo a licença…' : 'Ver e aprovar tela por tela'}</button>
        : <button type="button" className="at-pos__ok" onClick={() => void aprovar()} disabled={rodando || desenhando}>{rodando ? 'Conferindo a licença…' : 'Está assim, pode construir →'}</button>}
      <button type="button" className="at-pos__sec" onClick={() => setAjustandoDesenho(true)} disabled={rodando || desenhando}>{previa.real ? 'Ajustar como vai ficar' : 'Ajustar o desenho'}</button>
      <button type="button" className="at-pos__nao" onClick={() => { void desistir(); setPlano() }} disabled={rodando || desenhando}>Desistir</button>
    </div>
  )
  return (
    <main className="at-pos">
      <header className="at-pos__topo">
        <div className="at-pos__tit">
          <span className="at-pos__rotulo">PEDIDOS DE MUDANÇA</span>
          <h1>{textoDaObra(obra.nome, 60)}</h1>
        </div>
      </header>
      {mostraForm && <div className="at-pos__col">
        <div className="at-pos__form-topo"><h2>O que você quer mudar?</h2>{formAberto && !entendendo && !plano && <button type="button" className="at-pos__sec" onClick={() => setFormAberto(false)}>Fechar</button>}</div>
        <div className="at-pos__tipos" role="group" aria-label="Tipo de pedido">
          {TIPOS_PEDIDO.map((k) => (
            <button key={k.id} type="button" aria-pressed={k.id === tipo} className={`at-pos__tipo ${k.id === tipo ? 'at-pos__tipo--on' : ''}`} disabled={entendendo} onClick={() => { setTipo(k.id); mudouPedido() }}>{k.nome}</button>
          ))}
        </div>
        {entendendo && <Trabalhando titulo="O Claude está lendo o seu pedido" segundos={45} etapas={['Ler o seu pedido e os prints', 'Olhar as telas e o código da obra', 'Montar o que vai mudar, em passos']} />}
        <div className="at-pos__card">
          <div className="at-pos__fala">
            <Microfone gravando={gravando} onAlternar={alternar} className="at-pos__mic" destaque />
            <div className="at-pos__fala-txt">
              <label htmlFor="pedido">Aperte e fale, como se contasse para um amigo no restaurante</label>
              <span>Ou escreva, se preferir. O Atlas escreve o que você falar aqui embaixo.</span>
            </div>
          </div>
          <textarea ref={campo} id="pedido" rows={2} value={texto} disabled={entendendo} onChange={(e) => { setTexto(e.target.value); mudouPedido() }} />
          {!suportado && <span className="at-pos__dica">Este navegador não escuta a sua voz. Pode digitar normalmente.</span>}
          {prints.length > 0 && <span className="at-pos__dica"><Icone nome="imagem" tamanho={14} /> Vai junto: {prints.join(', ')}</span>}
          {anexos.length > 0 && <span className="at-pos__dica"><Icone nome="clipe" tamanho={14} /> Arquivo junto: {anexos.join(', ')}</span>}
          {tipo === 'mudar' && prints.length === 0 && <span className="at-pos__dica"><Icone nome="imagem" tamanho={14} /> Tem um exemplo? Mande um print de um app que faz do jeito que você quer: o Atlas desenha igual.</span>}
          <div className="at-pos__acoes">
            <button type="button" className="at-pos__sec" onClick={() => void anexar()} disabled={!arquivos || entendendo}>Anexar print</button>
            <button type="button" className="at-pos__sec" onClick={() => void enviarArquivo()} disabled={!arquivos || entendendo}>Enviar arquivo</button>
            <button type="button" className="at-pos__enviar" onClick={() => void enviar()} disabled={(!texto.trim() && prints.length === 0 && anexos.length === 0) || entendendo}>{entendendo ? 'Lendo o seu pedido…' : tipo === 'mudar' && posobra.adicionarPedido ? 'Mandar para a lista' : 'Enviar para o Claude'}</button>
          </div>
        </div>
        {recadoLista && tipo === 'mudar' && <RecadoPedido id={recadoLista} itens={listaItens} />}
        {erro && <p className="at-pos__erro" role="alert">{erro}</p>}
        {erro && travou !== null && plano && (
          <div className="at-pos__destravar">
            <button type="button" className="at-pos__sec" disabled={rodando} onClick={() => void aprovar()}>Tentar de novo</button>
            {onAjuda && <button type="button" className="at-pos__sec" onClick={() => onAjuda({ onde: 'o pedido de mudança da obra', erro: travou || 'sem-codigo' })}>Pedir ao Atlas para destravar</button>}
          </div>
        )}
        {recadoLic && <p className="at-pos__licenca" role="status">{recadoLic}</p>}
        {feito && (
          <p className="at-pos__licenca" role="status">
            {naFila
              ? <>Combinado! “{feito}” está na fila: a obra está terminando o que já estava fazendo e começa o seu pedido logo em seguida, sozinha. O sistema no ar só muda quando você aprovar.{' '}</>
              : <>Combinado! Comecei “{feito}” numa versão de teste. O sistema no ar só muda quando você aprovar.{' '}</>}
            {onAcompanhar && <button type="button" className="at-pos__nao" onClick={onAcompanhar}>Ver como está indo</button>}
          </p>
        )}
        {(plano || feito) && faltaConta.map((c) => (
          // Conta nova (Luiz, 29/11/2026): antes do OK só explica; depois do "Pode fazer" a mudança já anda e a conta é criada
          // e ligada enquanto isso (o pedido explicado não se perde ao abrir as contas).
          <section key={c} className="at-pos__conta" aria-label="Esta mudança precisa de uma conta nova">
            <span className="at-pos__plano-rot">ESTA MUDANÇA PRECISA DE UMA CONTA NOVA</span>
            <b>{NOME_CONTA_NOVA[c]}, o funcionário dos fundos.</b>
            <span>É onde fica o robô que faz isso sozinho, na hora certa. A conta é sua, com o seu GitHub; o Atlas guia clique por clique.</span>
            <span className="at-pos__conta-nota">Se deixar para depois, a mudança é construída e testada do mesmo jeito. Só o Colocar no ar fica esperando.</span>
            {plano
              ? <span className="at-pos__conta-nota">Toque em Pode fazer: a mudança começa e, enquanto isso, você cria e liga o {NOME_CONTA_NOVA[c]}.</span>
              : onLigarConta && <button type="button" className="at-pos__ok" onClick={() => onLigarConta(c)}>Criar e ligar o {NOME_CONTA_NOVA[c]} →</button>}
          </section>
        ))}
        {plano && (
          <section className="at-pos__plano" aria-label="O que o Claude entendeu">
            <span className="at-pos__plano-rot">O CLAUDE ENTENDEU ASSIM</span>
            <p>{plano.entendi}</p>
            <ol>{plano.passos.map((p) => <li key={p}>{p}</li>)}</ol>
            <span className="at-pos__plano-min">{plano.pequeno ? 'Conserto pequeno: vai pela via expressa. ' : ''}Leva cerca de {plano.minutos} minutos. O sistema no ar só muda quando você aprovar.</span>
            {plano.avisoCelular && (
              // Quadro AvisosPedir (29/11/2026): o canal padrão é grátis e não pede conta nova; o WhatsApp oficial é à parte.
              <div className="at-pos__aviso" role="note" aria-label="Aviso no celular">
                <span className="at-pos__aviso-ic" aria-hidden="true"><Icone nome="sino" tamanho={20} /></span>
                <span className="at-pos__aviso-txt">
                  <span className="at-pos__plano-rot">AVISO NO CELULAR · GRÁTIS, SEM CONTA NOVA</span>
                  <b>O aviso chega no celular de quem usa o seu sistema, como uma mensagem de app.</b>
                  <span>Não precisa criar conta nenhuma: o Atlas prepara tudo no seu Supabase. No iPhone, o aviso chega quando o cliente instala o sistema na tela de início (pelo QR); o sistema já mostra esse passo para ele.</span>
                  <span className="at-pos__conta-nota">Quer pelo WhatsApp também? Peça depois: o WhatsApp oficial é uma conta nova, que o Atlas abre quando precisar.</span>
                </span>
              </div>
            )}
            {!(plano.mexeNaTela && tipo === 'mudar' && posobra.previa) && (
              <div className="at-pos__plano-acoes">
                <button type="button" className="at-pos__ok" onClick={() => void aprovar()} disabled={rodando}>{rodando ? 'Conferindo a licença…' : 'Pode fazer'}</button>
                <button type="button" className="at-pos__nao" onClick={() => setPlano()} disabled={rodando}>Não é isso</button>
              </div>
            )}
          </section>
        )}
        {/* Luiz (09/12/2026, 22h57): espera longa sempre com barra, etapas e relógio; tela parada parece que deu problema. */}
        {desenhando && <Trabalhando titulo="Preparando como vai ficar" segundos={210} etapas={['Abrir o seu sistema numa cópia de teste', 'Aplicar a mudança na cópia', 'Tirar o print de como vai ficar', 'Mostrar aqui, lado a lado']} />}
        {desenhando && <p className="at-pos__licenca">Leva uns 2 a 5 minutos. Nada muda no seu sistema enquanto isso.</p>}
        {plano && previa && explicado && (
          <section className="at-pos__previa" aria-label="Como vai ficar">
            <div className="at-pos__previa-topo"><span className="at-pos__plano-rot">{previa.real ? <>COMO VAI FICAR · NO SEU SISTEMA</> : <>COMO VAI FICAR · DESENHO {nDesenho}</>}</span><span className="at-pos__previa-nota">Confira antes: o Atlas só constrói depois do seu OK.</span></div>
            {telasDaPrevia.length === 0 && <><span className="at-pos__previa-nota">Este pedido não muda nenhuma tela: é só por dentro do sistema. Por isso não tem “como está × como vai ficar”.</span></>}
            {vendoTelas && telasDaPrevia.length > 0 && (
              <CarrosselTelas key={previa.versao} pedido={explicado.plano.titulo || explicado.pedido.texto || 'Mudança pelo print'} previa={previa} decisoes={decisoes}
                onDecidir={async (tela, d, quer) => setDecisoes((x) => ({ ...x, [tela]: d === 'aprovada' ? { d } : { d, quer: quer ?? '' } }))}
                onConcluir={async (acao) => {
                  setVendoTelas(false)
                  if (acao === 'construir') return aprovar()
                  void desenhar(explicado.pedido, explicado.plano, telasDaPrevia.flatMap((t) => { const d = decisoes[t.id]; return d?.d === 'ajustar' ? [`Na tela "${t.nome}": ${d.quer}`] : d ? [`A tela "${t.nome}" está aprovada: não mude nada nela.`] : [] }).join('\n'))
                }}
                onFechar={() => setVendoTelas(false)} />
            )}
            {ajustandoDesenho ? (
              <div className="at-pos__previa-ajuste">
                <label htmlFor="ajusteDesenho">{previa.real ? 'O que mudar em como vai ficar' : 'O que mudar no desenho'}</label>
                <textarea id="ajusteDesenho" rows={3} value={ajusteDesenho} disabled={desenhando} onChange={(e) => setAjusteDesenho(e.target.value)} placeholder="Ex.: as setas maiores e a foto ocupando a tela toda" />
                <div className="at-pos__plano-acoes">
                  <button type="button" className="at-pos__ok" disabled={desenhando || !ajusteDesenho.trim()} onClick={() => void desenhar(explicado.pedido, explicado.plano, ajusteDesenho)}>{desenhando ? 'Refazendo…' : previa.real ? 'Refazer o print' : 'Redesenhar'}</button>
                  <button type="button" className="at-pos__nao" disabled={desenhando} onClick={() => setAjustandoDesenho(false)}>Voltar</button>
                </div>
              </div>
            ) : decisao}
            <span className="at-pos__previa-nota">{previa.real ? '“Hoje” é a foto do seu sistema de verdade. “Como vai ficar” é desenho: nada mudou no seu sistema ainda.' : 'Ao construir, este desenho passa a fazer parte do protótipo da obra. Desistir volta o protótipo como estava.'}</span>
          </section>
        )}
        {pendente && !previa && (
          guardado?.plano && !explicado
            ? <p className="at-pos__licenca at-pos__semdecisao" role="status">Ficou um desenho de mudança sem decisão{guardado.pedido.texto ? `: “${textoDaObra(guardado.pedido.texto, 120)}”` : ''}. <button type="button" className="at-pos__enviar" onClick={() => continuarGuardado(guardado)}>Continuar</button> <button type="button" className="at-pos__nao" onClick={() => { void desistir(); void descartarGuardado() }}>desfazer o desenho</button></p>
            : <p className="at-pos__licenca" role="status">Ficou um desenho de mudança sem decisão. Peça a mudança de novo para continuar, ou <button type="button" className="at-pos__nao" onClick={() => void desistir()}>desfaça o desenho</button>.</p>
        )}
      </div>}
      {(avisoHist || recadoHist) && (
        <div className="at-pos__recados">
          {avisoHist && (
            <div className="at-pos__erro-caixa">
              <span className="at-pos__erro" role="alert">{avisoHist}</span>
              {naoFicouDe && <div className="at-pos__erro-acoes"><button type="button" className="at-pos__sec" disabled={ajustandoMudanca} onClick={() => void pedirAjusteMudanca()}>{ajustandoMudanca ? 'Tentando…' : 'Tentar de novo'}</button></div>}
            </div>
          )}
          {recadoHist && <span className="at-pos__recado" role="status">{recadoHist}</span>}
        </div>
      )}
      {/* Protótipo aprovado (Luiz, 26/12/2026 09h16): dois lados. Cada pedido aparece UMA vez. */}
      <div className="at-qm">
        <section className="at-qm__lado" aria-label="Com você">
          <div className="at-qm__tit"><h2>Com você</h2><span>{comVoce === 0 ? 'nada espera você agora' : comVoce === 1 ? '1 coisa espera você' : `${comVoce} coisas esperam você`}</span></div>
          {parada?.voce && !pedeVoce.length && daVez.map((h) => <CartaoFazendo key={h.id} h={h} parada={parada} agora={agora} onVerObra={onAcompanhar} />)}
          {guardadoAVista && guardado && (
          <section className="at-pos__guardado" aria-label="Pedido guardado">
            <span className="at-pos__rotulo">PEDIDO GUARDADO · {horaGuardado(guardado.criadoEm)}</span>
            <b>{guardado.pedido.texto ? `“${textoDaObra(guardado.pedido.texto, 300)}”` : 'Pedido pelo print'}</b>
            <span>O Atlas guardou o seu pedido neste computador: ele não se perde se o Atlas fechar, atualizar ou der erro. Onde parou: <b>{guardado.etapa === 'entendido' ? 'o Claude já entendeu o pedido e estava esperando o seu OK' : 'o Claude estava lendo o pedido'}</b>.</span>
            <div className="at-pos__guardado-acoes">
              <button type="button" className="at-pos__enviar" onClick={() => continuarGuardado(guardado)}>Continuar de onde parou</button>
              <button type="button" className="at-pos__sec" onClick={() => trazerGuardado(guardado)}>Mudar o texto</button>
              <button type="button" className="at-pos__sec" onClick={() => void descartarGuardado()}>Descartar</button>
            </div>
          </section>
        )}
          {faltaPublicar.map((h) => (
            <article key={h.id} className="at-qm__cartao at-qm__cartao--vez" aria-label={`Falta publicar: ${textoDaObra(h.titulo || h.nome, 80)}`}>
              <div><h3>{textoDaObra(h.titulo || h.nome, 80)}</h3><p>{TEXTO_ANDAMENTO.publicar} Vai só o que está pronto; o que está sendo feito continua depois.</p></div>
              {onColocarNoAr && <div className="at-qm__acoes"><button type="button" className="at-qm__ok" disabled={abrindo !== null} onClick={() => void agirHist('noar', () => onColocarNoAr(undefined, true))}>Publicar agora</button></div>}
              {avisoPub && <p role="alert">{avisoPub}</p>}
            </article>
          ))}
          {pedeVoce.map((e, k) => (
            <article key={e.id} className="at-qm__cartao at-qm__cartao--vez" aria-label="O Atlas espera você">
              <div><h3>O Atlas espera você</h3><p>É rápido, e o resto da obra continua enquanto isso.</p></div>
              <ol className="at-qm__faca">{e.passos.map((x) => <li key={x}>{textoDaObra(x, 220)}</li>)}</ol>
              <div className="at-qm__acoes">
                {e.comChave
                  ? <button type="button" className={k === 0 && !faltaPublicar.length ? 'at-qm__ok' : 'at-qm__sec'} onClick={onAcompanhar}>Abrir o passo a passo</button>
                  : <button type="button" className={k === 0 && !faltaPublicar.length ? 'at-qm__ok' : 'at-qm__sec'} disabled={abrindo !== null} onClick={() => void agirHist('teste', async () => { await esperas!.feito(e.id); await olharEsperas() })}>Já fiz e funcionou</button>}
                {onAjuda && <button type="button" className="at-qm__sec" onClick={() => onAjuda({ onde: `o que o Atlas pediu: ${e.passos.join(' ')}`.slice(0, 400) })}>Não deu certo</button>}
              </div>
            </article>
          ))}
          <CartaoPublicar publicacao={publicacao} prontas={prontas} ocupado={abrindo} acoes={(h) => <>
            {naoFicouDe?.id !== h.id && confirmar !== h.id && (
              <div className="at-qm__acoes">
                {posobra.naoFicou && <button type="button" className="at-qm__sec" disabled={controlando || ajustandoMudanca} onClick={() => { setNaoFicouDe(h); setNaoFicouTxt(''); setConfirmar(null); setRecadoHist(''); setAvisoHist('') }}>Não ficou assim</button>}
                {h.podeDescartar && posobra.descartar && <button type="button" className="at-qm__sec" disabled={controlando} onClick={() => { setConfirmar(h.id); setRecadoHist(''); setAvisoHist('') }}>Tirar esta mudança</button>}
              </div>
            )}
            {extrasHist(h, 'Tirar')}
          </>}
            onTestar={posobra.testarProntas ? () => void agirHist('testar', async () => { await posobra.testarProntas!(obra.pasta); const h = await posobra.historico(obra.pasta); if (vivo.current) setHistorico(h) }) : undefined}
            onOlhar={onVerTeste ? () => void agirHist('teste', onVerTeste) : undefined}
            aviso={avisoPub} onPublicar={onColocarNoAr ? (ids, todas) => void agirHist('noar', () => onColocarNoAr(ids, todas)) : undefined} />
          <ListaPedidos pasta={obra.pasta} posobra={posobra} versao={versaoLista} dados={listaItens} so={SO_PARA_VER} onLigarConta={onLigarConta ? () => onLigarConta('fly') : undefined} onMudou={() => setVersaoLista((v) => v + 1)} onImplementou={() => { setRecadoLista(''); onAcompanhar?.() }} />
          {comVoce === 0 && <p className="at-qm__vazio">Quando o Atlas precisar de um clique seu, ele aparece aqui.</p>}
        </section>
        <section className="at-qm__lado" aria-label="Com o Atlas">
          <div className="at-qm__tit"><h2>Com o Atlas</h2><span>{comAtlas === 0 ? 'nada sendo feito agora' : `${parada && daVez.length ? 'parado' : 'trabalhando'} em ${comAtlas === 1 ? '1 pedido' : `${comAtlas} pedidos`}`}</span></div>
          {(!parada?.voce || pedeVoce.length > 0) && daVez.map((h) => h.andamento === 'teste' ? fichaHist(h) : (
            <CartaoFazendo key={h.id} h={h} publicaDepois={publicacao === 'corrigindo'} parada={parada} sinal={sinal} agora={agora}>
              {h.podeCancelar && !!posobra.cancelar && confirmar !== h.id && <button type="button" className="at-pos__cancelar" disabled={controlando} onClick={() => { setConfirmar(h.id); setRecadoHist(''); setAvisoHist('') }} aria-label={`Cancelar ${textoDaObra(h.nome, 60)}`}>Cancelar</button>}
              {extrasHist(h, 'Cancelar')}
            </CartaoFazendo>
          ))}
          {naFilaHist.map(fichaHist)}
          <ListaPedidos pasta={obra.pasta} posobra={posobra} versao={versaoLista} dados={listaItens} so={SO_ANDANDO} onMudou={() => setVersaoLista((v) => v + 1)} />
          {!formAberto && <button type="button" className="at-qm__pedir" onClick={abrirForm}><Icone nome="microfone" tamanho={20} />Pedir uma mudança</button>}
        </section>
      </div>
      <section className="at-qm__noar" aria-label="Já no ar">
        <button type="button" aria-expanded={verNoAr} onClick={() => setVerNoAr((v) => !v)}>Já no ar: {noArHist.length === 1 ? '1 mudança' : `${noArHist.length} mudanças`} <span>{verNoAr ? 'esconder' : 'ver'}</span></button>
        {verNoAr && noArHist.map(fichaHist)}
        {verNoAr && historico.some((h) => h.status === 'cancelada' || h.status === 'descartada') && (
          <details className="at-pos__fora"><summary>Canceladas e descartadas</summary>{historico.filter((h) => h.status === 'cancelada' || h.status === 'descartada').map(fichaHist)}</details>
        )}
      </section>
    </main>
  )
}
