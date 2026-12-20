import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { textoDaTrava } from './explicar-trava'
import { Botao, CampoFalado, Esperando, Icone, useVoz } from '../ui'
import type { EstadoVoz } from '../ui/voz-motor'
import { useIdioma } from '../i18n/app'
import { assinarVoz, estadoVoz } from '../ui/voz-motor'
import { TOPICOS, type Conferencia, type Faltou, type IdTopico, type MensagemIdeia, type PonteIdeia, type SugestaoIdeia } from './ponte-ideia'
import { BloqueioPolitica } from './BloqueioPolitica'
import { politicaIndisponivel, type PontePolitica } from './ponte-politica'
import { blocoDecisoes, linhaDecisao, nomeDoAssunto, recomendadaDe, respondida as respondidaR, respostaDe as respostaR } from './decisoes'
import './ideia.css'

/** O que a pessoa contou fica guardado (sair pelo menu ou fechar o Atlas não perde nada; pedido do Luiz, 23/11/2026). */
const CHAVE = 'atlas:rascunho:ideia'
type Rascunho = { relato: string; pulados: IdTopico[] }
const lerRascunho = (): Rascunho => {
  try {
    const r = JSON.parse(localStorage.getItem(CHAVE) ?? 'null') as Rascunho | null
    if (r && typeof r.relato === 'string' && Array.isArray(r.pulados)) return r
  } catch { /* sem rascunho */ }
  return { relato: '', pulados: [] }
}
const guardar = (r: Rascunho) => { try { localStorage.setItem(CHAVE, JSON.stringify(r)) } catch { /* sem espaço: segue na memória */ } }
const apagar = () => { try { localStorage.removeItem(CHAVE) } catch { /* nada */ } }

const MIN_PALAVRAS = 15
const palavras = (t: string) => t.split(/\s+/).filter(Boolean).length

interface Props {
  ideia: PonteIdeia
  /** Sem uso desde 29/11/2026 (a faixa das etapas volta). */
  onVoltar?: () => void
  /** relato (com as respostas do que faltou) e o título curto sugerido ('' se o Claude não respondeu). */
  /** paraVender (M64): o cliente confirmou se é para vender a outras empresas (ausente = o Atlas não soube dizer). */
  onConcluir: (r: { relato: string; titulo: string; paraVender?: boolean }) => void | Promise<void>
  /** Voltou do estilo para cá: mostra de novo o que já tinha contado. */
  relatoInicial?: string
  /** Pausa sem digitar/falar antes de conferir o roteiro (teste usa pouco). */
  esperaMs?: number
  /** "Tenho uma planilha" (prototipo/caminho-novo/X1): começa pela planilha que a pessoa já usa. */
  onPlanilha?: () => void
  /** Como a pessoa escolheu contar na tela de obra nova (12/12/2026): 'falar' já liga o microfone; 'escrever' abre o campo. */
  iniciar?: 'falar' | 'escrever'
  /** M65: "Acha que é engano? Explique" quando a ideia é bloqueada pela política. */
  politica?: PontePolitica
  /** Luiz (18/12/2026 09h25): obra nova entra direto aqui. Com o nome, o topo cumprimenta como a tela de antes. */
  nome?: string
  /** "Já tem algo pronto? Trazer protótipo, sistema ou planilha". */
  onTrazer?: () => void
  /** "Como funciona? (1 minuto)". */
  onComoFunciona?: () => void
}

/**
 * Caminho novo, passo 1 (pedido do Luiz, 23/11/2026; protótipo prototipo/caminho-novo/CN1Ideia e CN2Complemento): a pessoa conta a
 * ideia livremente, falando. O roteiro à esquerda é só um guia: a cada pausa o Claude (rápido) diz quais tópicos já foram
 * respondidos e a bolinha fica verde. No fim, o Atlas pergunta só o que faltou.
 */
/** M64: o que muda na construção quando é para vender (vai no relato: o protótipo e os documentos já nascem assim). */
export const ITENS_VENDA = ['Os dados de cada empresa separados desde o começo', 'Cadastro sozinho para quem assinar', 'Planos e limites (grátis, mensal, anual)', 'Termos e privacidade (LGPD) para o público']
export const MARCA_VENDA = '## Para vender a outras empresas'
const BLOCO_VENDA = [`${MARCA_VENDA} (confirmado pelo cliente)`, '- Os dados de cada empresa separados desde o começo (várias empresas no mesmo sistema, cada uma vê só o que é dela).', '- Cadastro sozinho para quem assinar (a empresa e o dono nascem com o pagamento ou no plano grátis).', '- Planos e limites (grátis, mensal, anual).', '- Termos de uso e política de privacidade (LGPD) para o público.'].join('\n')

/** Ideia falada (Luiz, 03/12/2026, protótipo "O que o Atlas entendeu" aprovado): o nome de cada parte no cartão. */
const TITULO_PARTE: Record<IdTopico, string> = { problema: 'O problema', quem: 'Quem usa', primeiro: 'O primeiro passo', essencial: 'Não pode faltar', informacoes: 'O que você quer ver', dinheiro: 'Dinheiro e avisos', hoje: 'O que você usa hoje' }
const ETAPAS_FIM = ['Terminando de ouvir', 'Entendendo a sua ideia', 'Montando o resumo']
export { MARCA_DECISOES } from './decisoes'
const mmss = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
const temVozDoNavegador = () => typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined'

function subDaEtapa(i: number, passo: number, voz: EstadoVoz): string {
  if (i === 0) {
    if (passo > 0) return 'Tudo o que você falou está guardado'
    if (voz.fase === 'preparando') return `Preparando a voz neste computador (só na primeira vez): ${voz.progresso ?? 0}%`
    return voz.escrito && voz.escrito.total > voz.escrito.feitos ? `Faltam uns ${Math.max(1, Math.ceil(voz.escrito.total - voz.escrito.feitos))} segundos do que você falou` : 'Os últimos segundos do que você falou'
  }
  if (i === 1) return 'Separando o que você contou por partes'
  return 'O que entendi e o que faltou perguntar'
}

export function Ideia({ ideia, onConcluir, relatoInicial, esperaMs = 2500, onPlanilha, iniciar, politica = politicaIndisponivel, nome, onTrazer, onComoFunciona }: Props) {
  const [rascunho, setRascunho] = useState<Rascunho>(() => { const r = lerRascunho(); return relatoInicial && !r.relato ? { ...r, relato: relatoInicial } : r })
  const [erro, setErro] = useState('')
  const [cobertos, setCobertos] = useState<Partial<Record<IdTopico, string>>>({})
  const [etapa, setEtapa] = useState<'contar' | 'entendendo' | 'perguntas' | 'sugestoes' | 'entendeu' | 'politica'>('contar')
  const [passo, setPasso] = useState(0)
  const [sinaisPolitica, setSinaisPolitica] = useState<string[]>([])
  const { relato, pulados } = rascunho
  // Escrever (ou ver o texto) é a exceção: a pessoa fala com o microfone grande e o texto não aparece (03/12/2026).
  // "escrever" (tela de obra nova): o cursor já fica no campo, piscando em verde-limão (Luiz, 17/12/2026).
  const campoRelato = useRef<HTMLTextAreaElement>(null)
  useEffect(() => { if (iniciar === 'escrever') campoRelato.current?.focus() }, [iniciar])
  const relatoRef = useRef(relato)
  useEffect(() => { relatoRef.current = relato }, [relato])
  const vozAgora = useSyncExternalStore(assinarVoz, estadoVoz, estadoVoz)
  // M31: quem comprou em inglês fala e ouve em inglês (o Whisper do Atlas instalado já segue o idioma da tela).
  const lingua = useIdioma() === 'en' ? 'en-US' : 'pt-BR'

  const mudar = (r: Partial<Rascunho>) => setRascunho((a) => { const n = { ...a, ...r }; guardar(n); return n })
  // Sem o rascunho cinza (medição de 5 min, 03/12/2026): o processador fica todo para o Whisper bom.
  const voz = useVoz((falado) => {
    const novo = [relatoRef.current, falado].filter(Boolean).join(' ')
    relatoRef.current = novo
    setRascunho((a) => { const n = { ...a, relato: novo }; guardar(n); return n })
  }, lingua, { rascunho: false })

  // Veio do microfone grande da tela de obra nova: já começa a ouvir, uma vez só. Quem já tinha um relato guardado não é atropelado.
  const ligouSozinho = useRef(false)
  useEffect(() => {
    if (ligouSozinho.current || iniciar !== 'falar') return
    ligouSozinho.current = true
    if (!relatoRef.current.trim() && voz.suportado && !voz.gravando) voz.alternar()
  }, [iniciar, voz])

  // Tempo falando (o relógio do microfone grande).
  const [segundos, setSegundos] = useState(0)
  useEffect(() => {
    if (!voz.gravando) return
    const t = setInterval(() => setSegundos((s) => s + 1), 1000)
    return () => clearInterval(t)
  }, [voz.gravando])

  // Conferência do roteiro depois de uma pausa. Uma por vez; o que chegar depois de uma resposta velha não apaga o que já ficou verde.
  const conferindo = useRef(false)
  const adiantada = useRef<{ texto: string; p: Promise<Conferencia> } | null>(null)
  useEffect(() => {
    if (etapa !== 'contar' || !relato.trim()) return
    const t = setTimeout(() => {
      if (conferindo.current) return
      conferindo.current = true
      // Já com o mínimo contado, a conferência da pausa é a COMPLETA (fim): o fim reaproveita se o texto não mudou (Luiz, 29/11/2026).
      const completa = palavras(relato) >= MIN_PALAVRAS
      const p = ideia.conferir(relato, completa)
      if (completa) adiantada.current = { texto: relato, p }
      void p
        // Com menos de 5 palavras não há o que marcar (uma palavra sem sentido marcava "Qual problema"; Luiz, 18/12/2026).
        .then((c) => { if (palavras(relato) < 5) return; setCobertos((a) => { const n = { ...a }; for (const x of c.cobertos) n[x.id] = x.resumo; return n }) }, () => {})
        .finally(() => { conferindo.current = false })
    }, esperaMs)
    return () => clearTimeout(t)
  }, [relato, etapa, ideia, esperaMs])

  const estadoDe = (id: IdTopico) => (cobertos[id] !== undefined ? 'feito' : pulados.includes(id) ? 'pulado' : null)
  const feitos = TOPICOS.filter((t) => estadoDe(t.id) === 'feito').length
  const daVez = TOPICOS.find((t) => !estadoDe(t.id))?.id ?? null
  const pronto = palavras(relato) >= MIN_PALAVRAS
  // Luiz (18/12/2026 09h34): o botão fica disponível assim que há texto; com pouca coisa, ele explica quanto falta.
  const poucoTexto = `Conte um pouco mais: até agora são ${palavras(relato)} palavras. O Atlas precisa de pelo menos ${MIN_PALAVRAS} para entender a ideia.`
  const terminarEscrito = () => { if (pronto) { void terminar(relato); return } setErro(poucoTexto) }

  // Só apaga o rascunho quando a obra foi criada de verdade (falhou: avisa e nada se perde).
  const concluir = async (texto: string, titulo: string, vender: boolean | undefined) => {
    setErro('')
    const relatoFinal = vender ? `${texto}\n\n${BLOCO_VENDA}` : texto
    try { await onConcluir({ relato: relatoFinal, titulo, ...(vender !== undefined ? { paraVender: vender } : {}) }); apagar() } catch (e) {
      setErro(textoDaTrava(e, 'Não consegui criar a pasta da obra. O que você contou está guardado.'))
      setEtapa((x) => (x === 'entendeu' || x === 'perguntas' ? 'entendeu' : 'contar'))
    }
  }

  // O que o Atlas entendeu (cartões) e o que a pessoa ajustou neles.
  const [conf, setConf] = useState<Conferencia | null>(null)
  const [correcoes, setCorrecoes] = useState<Partial<Record<IdTopico, string>>>({})
  const [corrigindo, setCorrigindo] = useState<{ id: IdTopico; texto: string } | null>(null)
  const [respostas, setRespostas] = useState<string[]>([])
  const [decididas, setDecididas] = useState<boolean[]>([])
  const [escolhas, setEscolhas] = useState<number[][]>([])
  /** -1 = a tela de antes ("Só faltaram N perguntas"); 0.. = a pergunta da vez. */
  const [pergunta, setPergunta] = useState(-1)
  const [vender, setVender] = useState<boolean | undefined>(undefined)
  const [verTexto, setVerTexto] = useState(false)

  const terminar = async (texto: string) => {
    setErro(''); setEtapa('entendendo'); setPasso(1)
    const pronta = adiantada.current?.texto === texto ? adiantada.current.p : null
    const c: Conferencia | null = await (pronta ?? ideia.conferir(texto, true)).catch(() => (pronta ? ideia.conferir(texto, true).catch(() => null) : null))
    // O Claude não respondeu: segue mesmo assim, sem travar a pessoa.
    if (!c) { await concluir(texto, '', undefined); return }
    // M65: o Atlas não constrói outro Atlas — a ideia não vira obra.
    if (c.politica?.bloqueia) { setSinaisPolitica(c.politica.sinais); setEtapa('politica'); return }
    setConf(c); setCorrecoes({}); setCorrigindo(null); setVerTexto(false)
    // Protótipo "decisões mais claras" (Luiz, 16/12/2026): "Para quem é" é a última pergunta, já marcada com o que a pessoa contou.
    setRespostas(c.faltam.map(() => '')); setDecididas(c.faltam.map(() => false)); setEscolhas(c.faltam.map(() => [])); setPergunta(c.faltam.length > 0 ? -1 : 0); setVender(c.venda ? c.venda.paraVender : undefined)
    setPasso(2)
    await new Promise((ok) => setTimeout(ok, 350))
    if (c.faltam.length > 0 || c.venda) setEtapa('perguntas'); else irParaRevisao()
  }

  // Sugestões do Atlas (Luiz, 17/12/2026: "o Claude sugere, pergunta, extrapola o raciocínio do cliente"): depois das perguntas e
  // antes da revisão. Nada entra sem "Incluir"; o Claude não respondeu: segue para a revisão sem travar.
  const [sugestoes, setSugestoes] = useState<SugestaoIdeia[] | null>(null)
  const [incluidas, setIncluidas] = useState<string[]>([])
  const [recusadas, setRecusadas] = useState<string[]>([])
  const [conversa, setConversa] = useState<MensagemIdeia[]>([])
  const [mensagem, setMensagem] = useState('')
  const [conversando, setConversando] = useState(false)
  // Luiz, 18/12/2026: o lado só diz em que o pedido virou; as sugestões pedidas sobem para o topo com o selo NOVA.
  const [recado, setRecado] = useState('')
  const [novas, setNovas] = useState<string[]>([])
  const sugeriuPara = useRef<string | null>(null)
  const irParaRevisao = () => {
    if (!ideia.sugerir || sugeriuPara.current === relatoRef.current) { setEtapa(sugestoes && sugestoes.length ? 'sugestoes' : 'entendeu'); return }
    sugeriuPara.current = relatoRef.current
    setSugestoes(null); setIncluidas([]); setRecusadas([]); setConversa([])
    setEtapa('sugestoes')
    ideia.sugerir(relatoRef.current).then((r) => { if (r.sugestoes.length) setSugestoes(r.sugestoes); else setEtapa('entendeu') }, () => setEtapa('entendeu'))
  }
  const mandarConversa = async () => {
    const m = mensagem.trim()
    if (!m || conversando || !ideia.conversar) return
    setConversando(true); setMensagem('')
    const antes = conversa
    setConversa([...antes, { quem: 'eu', texto: m }])
    try {
      const r = await ideia.conversar(relatoRef.current, antes, m)
      setConversa((c) => [...c, { quem: 'atlas', texto: r.resposta }])
      if (r.sugestao) {
        const sg = r.sugestao
        setSugestoes((l) => [sg, ...(l ?? []).filter((x) => x.titulo !== sg.titulo)])
        setRecusadas((l) => l.filter((t) => t !== sg.titulo))
        setNovas((l) => [...l.filter((t) => t !== sg.titulo), sg.titulo])
        setRecado(`Virou a sugestão "${sg.titulo}", no topo da lista.`)
      } else setRecado(r.resposta)
    } catch (e) { setRecado(textoDaTrava(e, 'Não consegui responder agora. Tente de novo.')) } finally { setConversando(false) }
  }
  const ideiasIncluidas = () => (sugestoes ?? []).filter((x) => incluidas.includes(x.titulo))

  // Falando: ao tocar de novo no microfone, o Atlas espera o fim da escrita (por trás) e já segue para entender.
  const fimAoParar = useRef(false)
  const microfone = () => {
    setErro('')
    if (!voz.gravando) { setSegundos(0); voz.alternar(); return }
    fimAoParar.current = true
    setPasso(0); setEtapa('entendendo')
    voz.alternar()
  }
  useEffect(() => {
    if (!fimAoParar.current || (vozAgora.fase !== 'livre' && vozAgora.fase !== 'erro')) return
    fimAoParar.current = false
    const falhou = vozAgora.fase === 'erro' ? vozAgora.recado : ''
    const t = setTimeout(() => {
      const texto = relatoRef.current
      if (palavras(texto) >= MIN_PALAVRAS) { void terminar(texto); return }
      setEtapa('contar')
      setErro(falhou || `Conte um pouco mais: até agora são ${palavras(texto)} palavras. Toque no microfone e continue de onde parou.`)
    }, 0)
    return () => clearTimeout(t)
  })

  if (etapa === 'politica') {
    return (
      <div className="at-ideia at-ideia--faltou">
        <BloqueioPolitica modo="ideia" sinais={sinaisPolitica} obra="nova-obra" politica={politica} onVoltar={() => { mudar({ relato: '' }); setCobertos({}); setEtapa('contar') }} />
      </div>
    )
  }

  if (etapa === 'entendendo') {
    return (
      <div className="at-ideia at-ideia--faltou at-ideia--entendendo">
        <section className="at-ideia__espera" aria-label="Entendendo a sua ideia">
          <div className="at-ideia__cab">
            {segundos > 0 && <span className="at-ideia__rotulo">VOCÊ FALOU {mmss(segundos)}</span>}
            <h1>Pronto, agora é comigo</h1>
            <p>Leva menos de meio minuto. Já já eu mostro o que entendi.</p>
          </div>
          <ol className="at-ideia__etapas" aria-label="O que o Atlas está fazendo">
            {ETAPAS_FIM.map((t, i) => {
              const e = i < passo ? 'feito' : i === passo ? 'agora' : 'depois'
              return (
                <li key={t} data-estado={e} className="at-ideia__etapa">
                  <span className="at-ideia__etapa-bola" aria-hidden="true">{e === 'feito' ? <Icone nome="check" tamanho={15} /> : null}</span>
                  <span><b>{t}</b><span>{subDaEtapa(i, passo, vozAgora)}</span></span>
                </li>
              )
            })}
          </ol>
          {erro && <p className="at-ideia__erro" role="alert">{erro}</p>}
        </section>
      </div>
    )
  }

  // Resposta de cada pergunta, do jeito que vai para o relato e para a lista "Suas decisões".
  const resp = (i: number) => ({ decidiu: !!decididas[i], escolhas: escolhas[i] ?? [], texto: respostas[i] ?? '' })
  const respondida = (i: number) => respondidaR(resp(i))
  const respostaDe = (f: Faltou, i: number) => respostaR(f, resp(i))
  const decidirResto = () => { setDecididas((a) => a.map((x, i) => x || !respondida(i))); irParaRevisao() }
  const nomeVenda = (v: boolean | undefined) => (v ? 'Para vender a outras empresas' : 'Só para a minha empresa')

  if (etapa === 'perguntas' && conf) {
    const total = conf.faltam.length + (conf.venda ? 1 : 0)
    if (pergunta < 0) {
      const partesOk = TOPICOS.filter((t) => conf.cobertos.some((x) => x.id === t.id))
      return (
        <div className="at-ideia at-ideia--faltou at-ideia--perguntas">
          <section className="at-ideia__perg" aria-label="O que faltou decidir">
            <span className="at-ideia__rotulo at-ideia__rotulo--lime">FALTA POUCO</span>
            <h1>{total === 1 ? 'Só faltou 1 pergunta.' : `Só faltaram ${total} perguntas.`}</h1>
            <p className="at-ideia__perg-sub">Você contou a ideia. Agora o Atlas pergunta só o que ainda não sabe e que faria a obra sair diferente. Toda pergunta tem uma resposta recomendada.</p>
            <ul className="at-ideia__vem" aria-label="Os assuntos das perguntas">
              {conf.faltam.map((f) => <li key={f.pergunta}><span className="at-ideia__vem-ico" aria-hidden="true"><Icone nome="check" tamanho={15} /></span><b>{nomeDoAssunto(f)}</b></li>)}
              {conf.venda && <li><span className="at-ideia__vem-ico" aria-hidden="true"><Icone nome="check" tamanho={15} /></span><b>Para quem é</b></li>}
            </ul>
            {partesOk.length > 0 && (
              <div className="at-ideia__ja">
                <span>Da sua fala, o Atlas já entendeu (não vai perguntar de novo):</span>
                <ul aria-label="O que o Atlas já entendeu">{partesOk.map((t) => <li key={t.id}>{TITULO_PARTE[t.id]}</li>)}</ul>
              </div>
            )}
            <div className="at-ideia__perg-acoes">
              <Botao onClick={() => setPergunta(0)}>Começar as perguntas</Botao>
              <button type="button" className="at-ideia__link" onClick={decidirResto}>Pular: o Atlas decide tudo</button>
            </div>
          </section>
        </div>
      )
    }
    const i = Math.min(pergunta, total - 1)
    if (conf.venda && i === conf.faltam.length) {
      const v = conf.venda
      const opcoes = [
        { vende: false, titulo: 'Só para a minha empresa', detalhe: 'Você e a sua equipe usam. Fica mais simples e fica pronto antes.' },
        { vende: true, titulo: 'Para vender a outras empresas', detalhe: 'Outras empresas assinam e pagam. Já nasce com cadastro, cobrança e o seu painel de dono. Leva mais tempo.' },
      ]
      return (
        <div className="at-ideia at-ideia--faltou at-ideia--perguntas">
          <section className="at-ideia__perg" aria-label="Para quem é o sistema">
            <div className="at-ideia__prog"><span className="at-ideia__trilho" aria-hidden="true"><i style={{ width: '100%' }} /></span><span className="at-ideia__rotulo">{total} DE {total}{total > 1 ? ' · ÚLTIMA' : ''}</span></div>
            <span className="at-ideia__rotulo at-ideia__rotulo--lime">PARA QUEM É O SISTEMA</span>
            <h1>Quem vai usar este sistema?</h1>
            <p className="at-ideia__perg-porque"><b>Por que perguntamos:</b> <span>um sistema para vender a outras empresas já nasce com cadastro de clientes, cobrança e painel do dono. Só para a sua empresa, ele fica mais simples e fica pronto antes.</span></p>
            <div className="at-ideia__ops at-ideia__ops--grandes" role="group" aria-label="Respostas prontas">
              {opcoes.map((o) => (
                <button key={o.titulo} type="button" className="at-ideia__op" aria-pressed={vender === o.vende} onClick={() => setVender(o.vende)}>
                  <span className="at-ideia__op-bola" aria-hidden="true" />
                  <span><b>{o.titulo}{o.vende === v.paraVender && <em className="at-ideia__rec">PELO QUE VOCÊ CONTOU</em>}</b><small>{o.vende === v.paraVender && v.motivo ? v.motivo : o.detalhe}</small></span>
                </button>
              ))}
            </div>
            <span className="at-ideia__dica">Dá para mudar depois. Se um sistema da sua empresa virar venda, o Atlas faz uma obra de adaptação.</span>
            <div className="at-ideia__perg-nav">
              <Botao variante="secundario" onClick={() => (i === 0 ? setEtapa('contar') : setPergunta(i - 1))}>← Voltar</Botao>
              <Botao onClick={irParaRevisao} disabled={vender === undefined}>Ver as minhas decisões →</Botao>
            </div>
          </section>
        </div>
      )
    }
    const f = conf.faltam[i]
    const marcadas = escolhas[i] ?? []
    const marcar = (k: number) => setEscolhas((a) => a.map((x, j) => (j !== i ? x : f.varias ? (x.includes(k) ? x.filter((y) => y !== k) : [...x, k].sort((p, q) => p - q)) : x.includes(k) ? [] : [k])))
    const decidir = (v: boolean) => setDecididas((a) => a.map((x, j) => (j === i ? v : x)))
    const ultima = i === total - 1
    return (
      <div className="at-ideia at-ideia--faltou at-ideia--perguntas">
        <section className="at-ideia__perg" aria-label={f.pergunta}>
          <div className="at-ideia__prog"><span className="at-ideia__trilho" aria-hidden="true"><i style={{ width: `${((i + 1) / total) * 100}%` }} /></span><span className="at-ideia__rotulo">{i + 1} DE {total}</span></div>
          <span className="at-ideia__rotulo at-ideia__rotulo--lime">{nomeDoAssunto(f).toLocaleUpperCase('pt-BR')}</span>
          <h1>{f.pergunta}</h1>
          {f.porque && <p className="at-ideia__perg-porque"><b>Por que perguntamos:</b> <span>{f.porque}</span></p>}
          {decididas[i] ? (
            <div className="at-ideia__perg-decidiu">
              <b>O Atlas decide.</b>
              <p>{recomendadaDe(f) ? <>Fica com a recomendada: <b>{recomendadaDe(f)}</b>. Dá para mudar no protótipo.</> : 'Fica com o jeito mais simples. Dá para mudar no protótipo.'}</p>
              <button type="button" className="at-ideia__link" onClick={() => decidir(false)}>Responder eu mesmo</button>
            </div>
          ) : (
            <>
              {f.opcoes && (
                <div className="at-ideia__ops" role="group" aria-label="Respostas prontas">
                  {f.opcoes.map((o, k) => (
                    <button key={o.titulo} type="button" className={`at-ideia__op${f.varias ? ' at-ideia__op--varias' : ''}`} aria-pressed={marcadas.includes(k)} onClick={() => marcar(k)}>
                      <span className="at-ideia__op-bola" aria-hidden="true" />
                      <span><b>{o.titulo}{k === (f.recomendada ?? 0) && <em className="at-ideia__rec">RECOMENDADO</em>}</b>{o.detalhe && <small>{o.detalhe}</small>}</span>
                    </button>
                  ))}
                </div>
              )}
              {f.varias && <span className="at-ideia__dica">Pode marcar mais de uma.</span>}
              <CampoFalado rotulo={f.opcoes ? 'Outro jeito? Fale ou escreva' : 'Fale ou escreva a sua resposta'} valor={respostas[i] ?? ''} onChange={(v) => setRespostas((a) => a.map((x, j) => (j === i ? v : x)))} />
              <p className="at-ideia__perg-naosei">Não sabe? <button type="button" className="at-ideia__link at-ideia__link--lime" onClick={() => decidir(true)}>Deixa o Atlas decidir</button></p>
            </>
          )}
          <div className="at-ideia__perg-nav">
            <Botao variante="secundario" onClick={() => setPergunta(i - 1)}>Voltar</Botao>
            <Botao onClick={() => (ultima ? irParaRevisao() : setPergunta(i + 1))} disabled={!respondida(i)}>{ultima ? 'Ver as minhas decisões →' : 'Próxima →'}</Botao>
          </div>
          {!ultima && <button type="button" className="at-ideia__link at-ideia__perg-resto" onClick={decidirResto}>O Atlas decide o resto</button>}
        </section>
      </div>
    )
  }

  if (etapa === 'sugestoes') {
    const n = incluidas.length
    const ROTULO: Record<SugestaoIdeia['tipo'], string> = { funcionalidade: 'FUNCIONALIDADE', 'boa-pratica': 'BOA PRÁTICA', mercado: 'IDEIA DO MERCADO', pedido: 'VOCÊ PEDIU' }
    return (
      <div className="at-ideia at-ideia--faltou at-ideia--sugestoes">
        <header className="at-ideia__topo">
          <div>
            <span className="at-ideia__rotulo">A IDEIA · DEPOIS DAS SUAS RESPOSTAS</span>
            <h1>Pensei em mais coisas para o seu negócio</h1>
            <span className="at-ideia__sub">Pelo que você contou e pelo que costuma dar certo no seu tipo de negócio. Inclua o que fizer sentido; o resto fica de fora.</span>
          </div>
        </header>
        <div className="at-ideia__sug">
          {sugestoes === null
            ? <div className="at-ideia__sug-lista" role="status"><Esperando rotulo="Pensando em ideias para o seu negócio" agora="Lendo o que você contou" costume={[15, 45]} /></div>
            : <div className="at-ideia__sug-lista">
                {sugestoes.filter((x) => !recusadas.includes(x.titulo)).map((x) => {
                  const ok = incluidas.includes(x.titulo)
                  return (
                    <div key={x.titulo} role="group" aria-label={x.titulo} className={`at-ideia__sug-cartao${ok ? ' at-ideia__sug-cartao--ok' : ''}`}>
                      <span className={`at-ideia__sug-tipo at-ideia__sug-tipo--${x.tipo}`}>{novas.includes(x.titulo) ? `${ROTULO[x.tipo]} · NOVA` : ROTULO[x.tipo]}</span>
                      <b>{x.titulo}</b>
                      {x.porque && <span>{x.porque}</span>}
                      <div className="at-ideia__sug-acoes">
                        {ok
                          ? <><span className="at-ideia__sug-ok"><Icone nome="check" tamanho={12} /> INCLUÍDA</span><button type="button" className="at-ideia__link" onClick={() => setIncluidas((l) => l.filter((t) => t !== x.titulo))}>Tirar</button></>
                          : <><Botao onClick={() => setIncluidas((l) => [...l, x.titulo])}><Icone nome="mais" tamanho={14} /> Incluir</Botao><button type="button" className="at-ideia__link" onClick={() => setRecusadas((l) => [...l, x.titulo])}>Agora não</button></>}
                      </div>
                    </div>
                  )
                })}
              </div>}
          {ideia.conversar && (
            <aside className="at-ideia__conversa at-ideia__conversa--pedir" aria-label="Peça uma ideia ao Atlas">
              <span className="at-ideia__rotulo">PEÇA UMA IDEIA AO ATLAS</span>
              <p className="at-ideia__dica">Quer algo que não está aí? Fale ou escreva do seu jeito. O Atlas transforma o pedido numa sugestão na lista, com o porquê, para você incluir ou não.</p>
              {/* Luiz, 18/12/2026 19h16: o botão diz o que faz (a setinha sozinha parecia "enviar arquivo") e fica embaixo do campo. */}
              <form className="at-ideia__conversa-campo at-ideia__conversa-campo--pilha" onSubmit={(e) => { e.preventDefault(); void mandarConversa() }}>
                <CampoFalado rotulo="Peça uma ideia ao Atlas" valor={mensagem} onChange={setMensagem} />
                <Botao type="submit" disabled={!mensagem.trim() || conversando}>Pedir esta ideia</Botao>
              </form>
              {(conversando || recado) && <p className="at-ideia__recado" role="status">{conversando ? 'Pensando na sua ideia…' : <><Icone nome="check" tamanho={14} /> {recado}</>}</p>}
              <span className="at-ideia__dica at-ideia__dica--peq">Sem conversa comprida: cada pedido vira uma sugestão que você vê ao lado das outras.</span>
            </aside>
          )}
        </div>
        <div className="at-ideia__fim at-ideia__fim--fixo">
          <span className="at-ideia__fim-info"><b>{n === 0 ? 'Nenhuma incluída' : n === 1 ? '1 incluída' : `${n} incluídas`}</b> · vão para o protótipo junto com o que você contou</span>
          <Botao onClick={() => setEtapa('entendeu')}>{n === 0 ? 'Seguir sem ideias →' : n === 1 ? 'Seguir com 1 ideia →' : `Seguir com ${n} ideias →`}</Botao>
        </div>
      </div>
    )
  }

  if (etapa === 'entendeu' && conf) {
    const partes = TOPICOS.map((t) => ({ id: t.id, c: conf.cobertos.find((x) => x.id === t.id) })).filter((x) => x.c)
    const faltaResposta = conf.faltam.some((_, i) => !respondida(i))
    const faltaVenda = !!conf.venda && vender === undefined
    const pendencias = [faltaResposta ? 'responda o que faltou' : '', faltaVenda ? 'diga para quem é o sistema' : ''].filter(Boolean)
    const seguir = () => {
      const corr = partes.filter((p) => correcoes[p.id]?.trim()).map((p) => `Correção do cliente (${TITULO_PARTE[p.id]}): ${correcoes[p.id]!.trim()}`)
      const bloco = blocoDecisoes(conf.faltam.map((f, i) => linhaDecisao(f, resp(i))))
      const ideias = ideiasIncluidas()
      const blocoIdeias = ideias.length ? ['## Ideias do Atlas que o cliente incluiu', ...ideias.map((x) => `- ${x.titulo}: ${x.pedido}`)].join('\n') : ''
      const extras = [bloco, blocoIdeias].filter(Boolean)
      void concluir([relato, ...corr, ...extras].join('\n\n'), conf.titulo ?? '', conf.venda ? vender : undefined)
    }
    const resumoFalado = [conf.frase ?? '', ...partes.map((p) => `${TITULO_PARTE[p.id]}: ${correcoes[p.id] ?? p.c!.resumo}`)].filter(Boolean).join('. ')
    const ouvir = () => { try { const u = new SpeechSynthesisUtterance(resumoFalado); u.lang = lingua; window.speechSynthesis.cancel(); window.speechSynthesis.speak(u) } catch { /* sem voz no computador */ } }
    return (
      <div className="at-ideia at-ideia--faltou at-ideia--entendeu">
        <header className="at-ideia__topo">
          <div>
            <span className="at-ideia__rotulo">NOVA OBRA · 1 · A IDEIA · O QUE O ATLAS ENTENDEU</span>
            <h1>Entendi assim. Está certo?</h1>
            <span className="at-ideia__sub">Confira e toque em “Mudar” no que estiver errado. Nada é construído sem você aprovar.</span>
            {conf.faltam.length === 0 && <span className="at-ideia__sub at-ideia__sub--ok">Nenhuma pergunta: você já contou o que o Atlas precisava.</span>}
          </div>
          <div className="at-ideia__topo-acoes">
            <button type="button" className="at-ideia__link" onClick={() => setVerTexto((v) => !v)}>{verTexto ? 'Esconder o que eu falei' : 'Ver o que eu falei'}</button>
            {temVozDoNavegador() && <Botao variante="secundario" onClick={ouvir}>Ouvir o resumo</Botao>}
          </div>
        </header>
        {verTexto && (
          <section className="at-ideia__texto" aria-label="O que você falou">
            <span className="at-ideia__rotulo">O QUE VOCÊ FALOU</span>
            <p>{relato}</p>
            <button type="button" className="at-ideia__link" onClick={() => { setEtapa('contar'); setTimeout(() => campoRelato.current?.focus(), 0) }}>Corrigir o texto</button>
          </section>
        )}
        {(conf.frase || conf.titulo) && (
          <div className="at-ideia__frase">
            <span className="at-ideia__frase-ico" aria-hidden="true"><Icone nome="brilho" tamanho={20} /></span>
            <div><span className="at-ideia__rotulo at-ideia__rotulo--lime">EM UMA FRASE</span><b>{conf.frase || conf.titulo}</b></div>
          </div>
        )}
        {(conf.faltam.length > 0 || conf.venda) && (
          <section className="at-ideia__decisoes" aria-label="Suas decisões">
            <div className="at-ideia__secao-topo"><span className="at-ideia__rotulo">SUAS DECISÕES</span><span className="at-ideia__secao-dica">O protótipo já nasce assim. A equipe não pergunta de novo.</span></div>
            <ul className="at-ideia__dec-grade" aria-label="Suas decisões">
              {conf.venda && (
                <li aria-label="Para quem é" className="at-ideia__dec">
                  <span className="at-ideia__dec-cab"><span className="at-ideia__dec-ico" aria-hidden="true"><Icone nome="check" tamanho={15} /></span><span className="at-ideia__rotulo">PARA QUEM É</span></span>
                  <b className="at-ideia__dec-resp">{nomeVenda(vender)}</b>
                  <span className="at-ideia__dec-pe"><span>{vender === conf.venda.paraVender ? 'Pelo que você contou' : 'Você decidiu'}</span><button type="button" className="at-ideia__link at-ideia__link--lime" onClick={() => { setPergunta(conf.faltam.length); setEtapa('perguntas') }}>Mudar</button></span>
                </li>
              )}
              {conf.faltam.map((f, i) => (
                <li key={f.pergunta} aria-label={nomeDoAssunto(f)} className="at-ideia__dec">
                  <span className="at-ideia__dec-cab"><span className="at-ideia__dec-ico" aria-hidden="true"><Icone nome="check" tamanho={15} /></span><span className="at-ideia__rotulo">{nomeDoAssunto(f).toLocaleUpperCase('pt-BR')}</span></span>
                  <b className="at-ideia__dec-resp">{decididas[i] ? (recomendadaDe(f) || 'O jeito mais simples') : respostaDe(f, i) || 'Falta responder'}</b>
                  <span className="at-ideia__dec-pe"><span>{decididas[i] ? 'O Atlas decide' : 'Você decidiu'}</span><button type="button" className="at-ideia__link at-ideia__link--lime" onClick={() => { setPergunta(i); setEtapa('perguntas') }}>Mudar</button></span>
                </li>
              ))}
            </ul>
          </section>
        )}
        {partes.length > 0 && <span className="at-ideia__rotulo at-ideia__rotulo--secao">O QUE O ATLAS ENTENDEU DA SUA FALA</span>}
        {partes.length > 0 && (
          <div className="at-ideia__partes">
            {partes.map(({ id, c }) => {
              const corr = correcoes[id]
              const aqui = corrigindo?.id === id
              return (
                <section key={id} className={`at-ideia__parte${corr ? ' at-ideia__parte--corrigida' : ''}${aqui ? ' at-ideia__parte--editando' : ''}`} aria-label={TITULO_PARTE[id]}>
                  <span className="at-ideia__rotulo">{TITULO_PARTE[id].toLocaleUpperCase('pt-BR')}{corr && !aqui && <em className="at-ideia__selo">CORRIGIDO</em>}</span>
                  {aqui ? (
                    <>
                      <CampoFalado rotulo="Como é, nas suas palavras" valor={corrigindo.texto} onChange={(v) => setCorrigindo({ id, texto: v })} placeholder="Toque no microfone ou escreva…" />
                      <div className="at-ideia__parte-acoes">
                        <Botao onClick={() => { const t = corrigindo.texto.trim(); setCorrecoes((a) => { const n = { ...a }; if (t) n[id] = t; else delete n[id]; return n }); setCorrigindo(null) }}>Pronto</Botao>
                        <Botao variante="secundario" onClick={() => setCorrigindo(null)}>Desfazer</Botao>
                      </div>
                    </>
                  ) : (
                    <>
                      <p>{corr ?? c!.resumo}</p>
                      {!corr && c!.trecho && <span className="at-ideia__ouvi">Ouvi: “{c!.trecho}”</span>}
                      <button type="button" className="at-ideia__corrigir" onClick={() => setCorrigindo({ id, texto: '' })}><Icone nome="microfone" tamanho={14} /> Corrigir</button>
                    </>
                  )}
                </section>
              )
            })}
          </div>
        )}
        {erro && <p className="at-ideia__erro" role="alert">{erro}</p>}
        <div className="at-ideia__fim at-ideia__fim--fixo">
          <Botao variante="secundario" onClick={() => setEtapa('contar')}>← Contar mais</Botao>
          <span className="at-ideia__fim-dir">
            {pendencias.length
              ? <button type="button" className="at-ideia__link at-ideia__link--lime" onClick={() => { setPergunta(conf.faltam.findIndex((_, i) => !respondida(i))); setEtapa('perguntas') }}>Falta responder: abrir a pergunta</button>
              : <span className="at-ideia__fim-ok"><i aria-hidden="true" />Tudo respondido</span>}
            <Botao onClick={seguir} disabled={pendencias.length > 0}>Está certo, criar o visual →</Botao>
          </span>
        </div>
      </div>
    )
  }

  return (
    <div className="at-ideia">
      <header className="at-ideia__topo">
        <div>
          <span className="at-ideia__rotulo">NOVA OBRA · PRIMEIRO PASSO</span>
          <h1>{nome ? `O que você quer construir, ${nome}?` : 'Conte a sua ideia para o Atlas'}</h1>
        </div>
        <div className="at-ideia__topo-acoes">
          {onPlanilha && <Botao variante="secundario" onClick={onPlanilha}>Tenho uma planilha →</Botao>}
          {(onTrazer || onComoFunciona) && (
            <nav className="at-ideia__caminhos" aria-label="Outros caminhos">
              {onTrazer && <button type="button" className="at-ideia__caminho" onClick={onTrazer}>Já tem algo pronto? <b>Trazer protótipo, sistema ou planilha</b></button>}
              {onComoFunciona && <button type="button" className="at-ideia__caminho" onClick={onComoFunciona}>Como funciona? (1 minuto)</button>}
            </nav>
          )}
        </div>
      </header>
      {/* Luiz, 20/12/2026: a frase numa linha só, por baixo do título e dos caminhos, para tudo caber sem rolar. */}
      <p className="at-ideia__sub at-ideia__sub--linha">{nome ? 'Aplicativo, sistema ou site: o Atlas faz os três. Pode contar o tempo que quiser, na ordem que quiser: nada é construído antes de você aprovar.' : 'Aplicativo, sistema ou site: o Atlas faz os três.'}</p>
      {/* Luiz (17/12/2026, teste da ZOE CLINIC: a pessoa travou para falar): falar e escrever lado a lado, com o mesmo peso. */}
      <div className="at-ideia__grade at-ideia__grade--dois">
        <section className="at-ideia__cartao at-ideia__falar" aria-label="Conte falando">
          <span className="at-ideia__rotulo at-ideia__rotulo--lime">FALAR</span>
          <h2>Conte falando</h2>
          <span className="at-ideia__sub">Como se contasse a um amigo. Sem pressa: dá para parar e continuar.</span>
          <div className="at-ideia__centro">
            <button type="button" className={`at-ideia__micgrande${voz.gravando ? ' at-ideia__micgrande--on' : ''}`} aria-label={voz.gravando ? 'Terminei de falar' : 'Começar a falar'} aria-pressed={voz.gravando} onClick={microfone} disabled={!voz.suportado}>
              {voz.gravando ? <span className="at-ideia__parar" aria-hidden="true" /> : <Icone nome="microfone" tamanho={64} />}
            </button>
            {voz.gravando ? (
              <div className="at-ideia__falando">
                <span className="at-ideia__onda" aria-hidden="true">{Array.from({ length: 12 }, (_, i) => <i key={i} style={{ animationDelay: `${(i % 6) * 0.12 + (i > 5 ? 0.06 : 0)}s` }} />)}</span>
                <b className="at-ideia__tempo">{mmss(segundos)}</b>
                <b>Estou ouvindo. Toque de novo quando terminar.</b>
                <span>Se ficar em dúvida do que contar, olhe o roteiro ao lado.</span>
              </div>
            ) : (
              <div className="at-ideia__falando">
                <b>{relato.trim() ? 'Toque no microfone e continue de onde parou' : 'Toque no microfone e comece a falar'}</b>
              </div>
            )}
            {!voz.suportado && <span className="at-ideia__dica">Este computador não liberou o microfone. Pode escrever ao lado.</span>}
          </div>
        </section>
        <section className={`at-ideia__cartao at-ideia__escrever${voz.gravando ? ' at-ideia__escrever--quieto' : ''}`} aria-label="Conte escrevendo">
          <span className="at-ideia__rotulo">ESCREVER</span>
          <h2>Conte escrevendo</h2>
          <span className="at-ideia__sub">Do seu jeito, encadeando as ideias. Ou cole um texto que você já tem pronto.</span>
          {voz.gravando
            ? <p className="at-ideia__quieto">Enquanto você fala, o Atlas ouve. Depois, dá para escrever aqui também.</p>
            : <>
                <label htmlFor="at-ideia-relato" className="at-ideia__escondido">O que você contou</label>
                <textarea id="at-ideia-relato" ref={campoRelato} aria-label="O que você contou" className="at-ideia__relato" value={relato} onChange={(e) => { mudar({ relato: e.target.value }); if (erro.startsWith('Conte um pouco mais')) setErro('') }} />
                <div className="at-ideia__rodape">
                  <span className="at-ideia__rotulo">{palavras(relato)} PALAVRAS</span>
                  <span className="at-ideia__espaco" />
                  <Botao onClick={terminarEscrito} disabled={!relato.trim()}>Pronto, terminei →</Botao>
                </div>
              </>}
          {erro && <p className="at-ideia__erro" role="alert">{erro}</p>}
        </section>
        <aside className="at-ideia__roteiro">
          <span className="at-ideia__rotulo">ROTEIRO · {feitos} DE {TOPICOS.length}</span>
          <p>Leia antes e pense no que vai contar. Use como guia, em qualquer ordem: o Atlas marca sozinho o que você já contou. Pode misturar falar e escrever.</p>
          <p className="at-ideia__menos">Quanto mais você contar aqui, menos perguntas o Atlas faz depois.</p>
          <ol aria-label="Roteiro da conversa">
            {TOPICOS.map((t) => {
              const e = estadoDe(t.id) ?? 'depois'
              return (
                <li key={t.id} data-estado={e} className={`at-ideia__topico${t.id === daVez ? ' at-ideia__topico--vez' : ''}`}>
                  <span className="at-ideia__bola" aria-hidden="true">{e === 'feito' ? <Icone nome="check" tamanho={14} /> : null}</span>
                  <div>
                    <b>{t.pergunta}</b>
                    {e === 'depois' && <span className="at-ideia__dica">{t.dica}</span>}
                    {e === 'feito' && <span className="at-ideia__resumo">{cobertos[t.id]}</span>}
                    {e === 'pulado' && <span className="at-ideia__dica">Pulado. Pode falar dele quando quiser.</span>}
                  </div>
                </li>
              )
            })}
          </ol>
          <p className="at-ideia__solta">Lembrou de mais alguma coisa? Pode falar: qualquer ideia solta vale.</p>
        </aside>
      </div>
    </div>
  )
}
