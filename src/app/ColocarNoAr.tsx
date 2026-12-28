import { AcessoDoDono } from './AcessoDoDono'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { predioSvg } from '../celular/predio'
import { motivoDoTravamento } from './motivo-travou'
import { explicarTrava } from './explicar-trava'
import { caminhoQr, enderecoDoSistema, linkWhatsapp, matrizQr, recadoEquipe } from './entrega-dados'
import { DominioProprio } from './DominioProprio'
import { Lojas } from './Lojas'
import type { Guia } from './guias-site'
import type { ContaLoja, PonteLojas } from './ponte-lojas'
import type { DestinoSite } from './ponte-publicar'
import type { EstadoDominio, PonteDominio } from './ponte-dominio'
import { COSTUME_NO_AR, CORRIGIVEIS_NO_AR, PASSOS_NO_AR, explicarErro, passosDaObra, type AntesDoNoAr, type EstadoNoAr, type PonteNoAr, type SituacaoNomeNoAr } from './ponte-no-ar'
import { AnelEtapa, Progresso, duracaoCurta, pctDoProgresso, useRelogio } from '../ui/Progresso'
import { pedirContas } from './contas-pedidas'
import './colocar-no-ar.css'
import { localDaTela, fusoDaTela } from '../i18n/formato'

interface Props {
  obra: { nome: string; pasta: string }
  noAr: PonteNoAr
  /** Etapas da obra (um andar por etapa). */
  andares?: number
  /** Parte do nome sugerido quando o nome da obra já tem dono (ex.: o nome da empresa). */
  extra?: string
  onVoltar?: () => void
  /** Recebem o endereço que já está no ar. */
  onDominio?: (endereco: string | null) => void
  onLojas?: (endereco: string | null) => void
  /** Travou ou deu erro: a Ajuda do Atlas, já sabendo em que passo está. */
  onAjuda?: (contexto: { onde: string; erro?: string }) => void
  /** O erro é de uma conta desligada: abre "As contas" para religar. */
  onLigarContas?: () => void
  /** Luiz (21/12/2026 17h48): no limite grátis do Supabase (2 bancos), o passo a passo para mudar o plano, com o site dentro do Atlas. */
  onGuiaSupabasePlano?: () => void
  /** Conta nova que esta obra precisa (Fly.io, 29/11/2026): abre a trilha das contas só com ela. */
  onLigarConta?: (conta: 'fly' | 'asaas' | 'stripe') => void
  /** De quanto em quanto tempo a tela pergunta como está. */
  intervaloMs?: number
  /** Domínio próprio (M57): com a ponte, "Usar meu domínio" abre aqui mesmo, ao lado do prédio. */
  dominio?: PonteDominio
  abrirRegistro?: () => Promise<void>
  /** M58: o passo a passo do Registro.br com o site ao lado. */
  onGuiaRegistro?: (estado: EstadoDominio) => void
  /** Volta do passo a passo direto no domínio próprio. */
  dominioAberto?: boolean
  /** Lojas (M59): com a ponte, "Colocar na App Store e no Google Play" abre aqui mesmo. */
  lojas?: PonteLojas
  onGuiaLojas?: (guia: Guia, conta?: ContaLoja) => void
  lojasAberto?: boolean
  abrirSiteLojas?: (destino: DestinoSite) => Promise<void>
  /** M60: "Quer vender o [app] para outras empresas?" (opcional; sem tocar, nada muda). */
  onVender?: () => void
  /** No ar (U1UsarSistema, 28/11/2026): o que vem depois mora na aba "Usar o sistema"; a tela leva o cliente até lá. */
  onPronto?: () => void
}

type Tela = 'pronta' | 'endereco'

const ICONE_OK = <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12l5 5L20 7" /></svg>

/**
 * Colocar no ar com um clique (M56; prototipo/caminho-novo/PB1Publicar, PB2Endereco, PB3Publicando, PB4Vistoria e PB5NoAr).
 * O endereço já vem escolhido e as contas são as ligadas no começo da obra: o cliente só aperta "Colocar no ar".
 * Daí em diante o Atlas faz sozinho (vistoria, banco, publicação, GitHub, teste) e a tela só acompanha.
 */
/** Por que a correção da vistoria não saiu, em português. */
export function motivoDaCorrecao(codigo: string): string {
  if (codigo === 'nada-para-corrigir') return 'A vistoria já não tem pontos para corrigir. Toque em Colocar no ar de novo.'
  return motivoDoTravamento(codigo, 'Não consegui mandar as correções.')
}

// Luiz, 19/12/2026 04h24: o colocar no ar vai pela nuvem do GitHub por padrão. Quando vai pelo computador, o motivo em uma linha.
// (Nuvem desligada é escolha do dono: não precisa de explicação.)
const POR_QUE_COMPUTADOR: Record<string, string> = {
  'nuvem-pausada': 'a nuvem desta obra está pausada',
  'nuvem-sem-noar': 'o colocar no ar pela nuvem ainda não foi liberado',
  'nuvem-sem-chaves': 'as chaves da Vercel e do Supabase ainda não estão no cofre do seu GitHub',
  'nuvem-robo': 'o sistema tem um robô',
  'nuvem-cobranca': 'o sistema tem cobrança online',
  'nuvem-recusou': 'a nuvem do seu GitHub não respondeu agora',
  'nuvem-nao-comecou': 'a nuvem do seu GitHub não começou a tempo',
}

const NOMES_CONTA = { supabase: 'Supabase', vercel: 'Vercel', github: 'GitHub' } as const

export function ColocarNoAr({ obra, noAr, andares = 12, extra = '', onVoltar, onDominio, onLojas, onAjuda, onLigarContas, onGuiaSupabasePlano, onLigarConta, intervaloMs = 2000, dominio, abrirRegistro, onGuiaRegistro, dominioAberto = false, lojas, onGuiaLojas, lojasAberto = false, abrirSiteLojas, onVender, onPronto }: Props) {
  const [vendoDominio, setVendoDominio] = useState(dominioAberto)
  const [vendoLojas, setVendoLojas] = useState(lojasAberto)
  const [enderecoDominio, setEnderecoDominio] = useState<string | null>(null)
  useEffect(() => {
    if (!dominio) return
    let vivo = true
    void dominio.estado(obra.pasta).then((e) => { if (vivo && e.fase === 'noar' && e.endereco) setEnderecoDominio(e.endereco) }, () => {})
    return () => { vivo = false }
  }, [dominio, obra.pasta])
  const [estado, setEstado] = useState<EstadoNoAr | null>(null)
  const [tela, setTela] = useState<Tela>('pronta')
  const [nome, setNome] = useState('')
  const [livres, setLivres] = useState<string[]>([])
  const [digitado, setDigitado] = useState('')
  const [conferido, setConferido] = useState<{ nome: string; situacao: SituacaoNomeNoAr } | null>(null)
  const situacao = conferido && conferido.nome === digitado ? conferido.situacao : null
  const [aviso, setAviso] = useState('')
  const vivo = useRef(true)

  const ler = useCallback(async () => {
    try { const e = await noAr.estado(obra.pasta); if (vivo.current) setEstado(e) } catch { /* tenta de novo na próxima */ }
  }, [noAr, obra.pasta])

  // O Atlas é autoexplicativo (26/11/2026): antes do clique, avisa o que pode travar (conta do Supabase e o limite grátis de 2 bancos).
  const [antes, setAntes] = useState<AntesDoNoAr | null>(null)
  useEffect(() => {
    vivo.current = true
    void noAr.estado(obra.pasta).then((e) => { if (vivo.current) setEstado(e) }, () => {})
    void noAr.sugerir(obra.pasta, obra.nome, extra).then((s) => { if (!vivo.current) return; setLivres(s.livres); if (s.nome) { setNome(s.nome); setDigitado(s.nome) } }, () => {})
    void noAr.conferirAntes?.(obra.pasta).then((a) => {
      if (a.precisaRobo && !a.roboLigado) pedirContas(['fly'], obra.nome)
      if (vivo.current) setAntes(a)
    }, () => {})
    return () => { vivo.current = false }
  }, [noAr, obra.pasta, obra.nome, extra])

  const bancoCheio = Boolean(antes?.precisaBanco && antes.bancoNovo && antes.contaLigada && !antes.supabasePago && antes.bancosAtivos !== null && antes.bancosAtivos >= 2)
  const semSupabase = Boolean(antes?.precisaBanco && !antes.contaLigada)
  const semFly = Boolean(antes?.precisaRobo && !antes.roboLigado)
  // Luiz (22/12/2026): uma ação em destaque. Enquanto algo trava a publicação, o destaque é o primeiro que falta, e o "Colocar no ar" fica quieto.
  const falta: 'supabase' | 'fly' | 'plano' | null = semSupabase && onLigarContas ? 'supabase' : semFly && onLigarConta ? 'fly' : bancoCheio && onGuiaSupabasePlano ? 'plano' : null
  const cls = (q: typeof falta) => (falta === q ? 'at-noar__prim' : 'at-noar__sec')
  const semPagamento = Boolean(antes?.precisaPagamento && !antes.pagamentoLigado)
  const comRobo = Boolean(antes?.precisaRobo)

  // Luiz (22/12/2026, "um problema, um botão"): quando o Atlas sabe o conserto, só ele fica em destaque; depois de usar o conserto,
  // o destaque vira "continuar". "Tentar de novo" só aparece sozinho quando não há conserto conhecido.
  const motivoErro = estado?.fase === 'erro' ? estado.erro?.motivo ?? '' : ''
  const contaDoErro = motivoErro ? explicarErro(motivoErro).conta : undefined
  const conserto: 'plano' | 'conta' | 'pagamento' | 'fly' | 'corrigir' | null = !motivoErro ? null
    : motivoErro === 'supabase-limite-gratis' && onGuiaSupabasePlano ? 'plano'
    : contaDoErro && onLigarContas ? 'conta'
    : (motivoErro === 'pagamento-desligado' || motivoErro === 'pagamento-recusada') && onLigarConta ? 'pagamento'
    : motivoErro === 'fly-desligado' && onLigarConta ? 'fly'
    : CORRIGIVEIS_NO_AR.includes(motivoErro) ? 'corrigir'
    : null
  const [consertou, setConsertou] = useState('')
  // A conta que faltava já está ligada (a tela voltou das contas, ou o Atlas reabriu): o erro é velho, falta só continuar (FIO, 26/12/2026).
  const jaLigou = (motivoErro === 'fly-desligado' && antes?.precisaRobo === true && antes.roboLigado === true) || (motivoErro === 'pagamento-desligado' && antes?.pagamentoLigado === true)
  const usouConserto = jaLigou || (consertou !== '' && consertou === motivoErro)
  const usar = (fazer: () => void) => () => { setConsertou(motivoErro); fazer() }

  // Deu erro de verdade e o Atlas não conhece o conserto: a Ajuda do Atlas abre sozinha, já sabendo onde parou (uma vez por erro).
  const avisado = useRef('')
  const chaveErro = estado?.fase === 'erro' && estado.erro ? `${estado.erro.passo}:${estado.erro.motivo}` : ''
  useEffect(() => {
    if (!chaveErro || !onAjuda || conserto || avisado.current === chaveErro) return
    avisado.current = chaveErro
    onAjuda({ onde: 'colocar no ar', erro: chaveErro.split(':')[1] })
  }, [chaveErro, onAjuda, conserto])

  const andando = estado?.fase === 'rodando' || estado?.fase === 'corrigindo'
  useEffect(() => {
    if (!andando) return
    const t = setInterval(() => { void ler() }, intervaloMs)
    return () => clearInterval(t)
  }, [andando, intervaloMs, ler])

  // Conferir o nome digitado (com uma pausinha para não perguntar a cada letra).
  useEffect(() => {
    if (tela !== 'endereco' || !digitado) return
    const n = digitado
    const t = setTimeout(() => { void noAr.nomeLivre(n, obra.pasta).then((s) => { if (vivo.current) setConferido({ nome: n, situacao: s }) }, () => setConferido({ nome: n, situacao: 'incerto' })) }, 400)
    return () => clearTimeout(t)
  }, [tela, digitado, noAr, obra.pasta])

  const [travouInicio, setTravouInicio] = useState<string | null>(null)
  const colocar = async (n: string) => {
    setAviso('')
    setTravouInicio(null)
    try { setEstado(await noAr.iniciar(obra.pasta, n)); setTela('pronta') } catch (e) {
      const m = e instanceof Error ? e.message : ''
      setAviso(m === 'nome-ocupado' ? 'Esse nome acabou de ser usado por outra pessoa. Escolha outro.' : m === 'ja-rodando' ? 'O Atlas já está colocando no ar.' : motivoDoTravamento(m, 'Não consegui começar a publicação.'))
      if (m !== 'nome-ocupado' && m !== 'ja-rodando') setTravouInicio(m || 'sem-codigo')
      if (m === 'nome-ocupado') setTela('endereco')
    }
  }

  // Destravar pelo app (26/11/2026): a correção que não sai nunca deixa o cliente preso esperando uma versão nova.
  // Outra obra ocupando a linha: o Atlas espera a vez e tenta sozinho. Outro motivo: "Tentar de novo" e "Pedir ao Atlas para destravar".
  const [travou, setTravou] = useState<string | null>(null)
  // '' = não espera; 'computador' = outra obra usando a linha aqui; 'nuvem' = a obra está num passo na nuvem do GitHub (Guilherme, 14/12/2026).
  const [esperandoVez, setEsperandoVez] = useState<'' | 'computador' | 'nuvem'>('')
  const [vez, setVez] = useState(0) // cada tentativa na fila reagenda a próxima
  const corrigir = async () => {
    setAviso('')
    try {
      const novo = await noAr.corrigir(obra.pasta)
      if (!vivo.current) return
      setTravou(null); setEsperandoVez(''); setEstado(novo)
    } catch (e) {
      if (!vivo.current) return
      const codigo = e instanceof Error ? e.message : ''
      if (codigo === 'ja-rodando' || codigo === 'obra-na-nuvem') { setTravou(null); setEsperandoVez(codigo === 'obra-na-nuvem' ? 'nuvem' : 'computador'); setVez((v) => v + 1); return }
      setEsperandoVez(''); setTravou(codigo); setAviso(motivoDaCorrecao(codigo))
    }
  }
  const corrigirDeNovo = useRef(corrigir)
  useEffect(() => { corrigirDeNovo.current = corrigir })
  useEffect(() => {
    if (!esperandoVez) return
    // A nuvem leva minutos para devolver o passo: pergunta com menos pressa (não enche o servidor de pedidos de vez).
    const t = setTimeout(() => { void corrigirDeNovo.current() }, intervaloMs * (esperandoVez === 'nuvem' ? 30 : 5))
    return () => clearTimeout(t)
  }, [esperandoVez, vez, intervaloMs])

  const fase = estado?.fase ?? 'parado'
  const relogio = useRelogio()
  const [painel, setPainel] = useState(false)
  const temAcompanhamento = Boolean(estado && (fase === 'rodando' || fase === 'corrigindo' || fase === 'erro' || (estado.diario?.length ?? 0) > 0) && fase !== 'parado')
  const noArAgora = fase === 'noar'
  // Guilherme (28/11/2026): obra já publicada que mudou depois. Antes de ir para "Usar o sistema", confere se tem versão nova
  // para subir; se tiver, oferece publicar (sem isso, a versão nova nunca ia para o ar por aqui).
  const [novidade, setNovidade] = useState<boolean | null>(noAr.novidade ? null : false)
  useEffect(() => {
    if (!noArAgora || !noAr.novidade) return
    let ok = true
    noAr.novidade(obra.pasta).then((r) => { if (ok) setNovidade(r.temNovidade) }, () => { if (ok) setNovidade(false) })
    return () => { ok = false }
  }, [noArAgora, noAr, obra.pasta])
  useEffect(() => { if (noArAgora && novidade === false && !vendoDominio && !vendoLojas && onPronto) onPronto() }, [noArAgora, novidade, vendoDominio, vendoLojas, onPronto])
  const link = useMemo(() => (noArAgora ? enderecoDoSistema(enderecoDominio ?? estado?.endereco ?? null) : null), [noArAgora, enderecoDominio, estado?.endereco])
  const matriz = useMemo(() => (link ? matrizQr(link) : null), [link])
  const predio = useMemo(() => `data:image/svg+xml;utf8,${encodeURIComponent(predioSvg({ andares, prontos: andares, altura: 560 }))}`, [andares])
  const selo = noArAgora ? 'NO AR' : fase === 'parado' ? 'PRONTA PARA PUBLICAR' : fase === 'erro' ? 'PRECISA DE VOCÊ' : 'PUBLICANDO'
  const nomeMostrado = nome || '…'
  const okDigitado = situacao === 'livre' || situacao === 'seu'

  return (
    <main className="at-noar">
      <header className="at-noar__cab">
        <div>
          {onVoltar && <button type="button" className="at-noar__voltar" onClick={onVoltar}>← CANTEIRO DE OBRAS</button>}
          <h1>{obra.nome}</h1>
        </div>
        <span className={`at-noar__selo ${noArAgora || fase === 'parado' ? 'at-noar__selo--ok' : 'at-noar__selo--anda'}`}>{selo}</span>
      </header>
      {painel && estado && temAcompanhamento ? (
        <PainelAcompanhamento estado={estado} relogio={relogio} onVoltar={() => setPainel(false)} comRobo={comRobo} />
      ) : (
      <div className="at-noar__grade">
        <section className="at-noar__cena" aria-label={`O prédio pronto: ${andares} de ${andares} andares`}>
          <img src={predio} alt="" />
          <div className="at-noar__pct"><b>100%</b><span>{andares} DE {andares} ANDARES PRONTOS · TESTES OK</span></div>
          {noArAgora && <span className="at-noar__noar"><span aria-hidden="true" />NO AR</span>}
          {andando && estado?.diario && estado.diario.length > 0 && <Diario linhas={estado.diario.slice(-3)} titulo="O QUE ACONTECEU AGORA HÁ POUCO" className="at-noar__diario--cena" />}
        </section>

        <aside className="at-noar__lado">
          {fase === 'parado' && tela === 'pronta' && (
            <>
              <section className="at-noar__card at-noar__card--lime">
                <span className="at-noar__rot at-noar__rot--lime">A OBRA FICOU PRONTA</span>
                <b className="at-noar__tit">Agora é colocar no ar para a sua equipe usar.</b>
                <span className="at-noar__txt">O Atlas publica o {obra.nome} num endereço na internet, liga o banco de dados de verdade e deixa pronto para instalar no celular, como um app. Tudo nas suas contas.</span>
                <div className="at-noar__lista">
                  <span><span>Endereço (o Atlas já escolheu)</span><b>{nomeMostrado}.vercel.app <button type="button" className="at-noar__link" onClick={() => setTela('endereco')}>trocar</button></b></span>
                  <span><span>Contas</span>{semSupabase ? <b className="at-noar__ambar">GitHub · Vercel · Supabase (falta ligar)</b> : <b className="at-noar__verde">✓ GitHub · Vercel · Supabase</b>}</span>
                  <span><span>Quanto custa</span><b>R$ 0 (planos grátis)</b></span>
                  <span><span>O que você faz</span><b>só este clique</b></span>
                </div>
                {semSupabase && (
                  <div className="at-noar__antes" role="alert">
                    <span>Este sistema precisa de um banco de dados na sua conta do Supabase, e ela não está ligada a este computador. Sem ela, a publicação para no passo do banco.</span>
                    {onLigarContas && <button type="button" className={cls('supabase')} onClick={onLigarContas}>Ligar a conta do Supabase</button>}
                  </div>
                )}
                {/* Luiz, 08/12/2026: todo sistema começa grátis (teste com a equipe); a cobrança se liga depois, quando ele quiser. */}
                {semPagamento && (
                  <section className="at-noar__antes" aria-label="Cobrança">
                    <span><b>Começa sem cobrança: o sistema vai ao ar de graça para você testar com a sua equipe.</b> Quando estiver pronto para vender, ligue a cobrança e coloque no ar de novo. O dinheiro cai numa conta sua: o Asaas (brasileiro, com Pix, recomendado) ou o Stripe.</span>
                    {onLigarConta && (
                      <span className="at-noar__duplo">
                        <button type="button" className="at-noar__sec" onClick={() => onLigarConta('asaas')}>Ligar a cobrança agora (Asaas) →</button>
                        <button type="button" className="at-noar__sec" onClick={() => onLigarConta('stripe')}>Prefiro o Stripe →</button>
                      </span>
                    )}
                  </section>
                )}
                {antes?.precisaPagamento && antes.pagamentoLigado && antes.pagamentoGateway && onLigarConta && (
                  <div className="at-noar__antes">
                    <span>Pagamentos: a sua conta do {antes.pagamentoGateway === 'stripe' ? 'Stripe' : 'Asaas'} está ligada{antes.pagamentoTeste ? ', em modo de teste (as cobranças não são de verdade)' : ''}.</span>
                    <button type="button" className="at-noar__sec" onClick={() => onLigarConta(antes.pagamentoGateway!)}>Trocar a chave do pagamento</button>
                  </div>
                )}
                {semFly && (
                  <div className="at-noar__antes" role="alert">
                    <span>Este sistema tem um robô que trabalha sozinho, e ele mora no Fly.io (o funcionário dos fundos). A conta do Fly.io ainda não está ligada: o Colocar no ar espera por ela.</span>
                    {onLigarConta && <button type="button" className={cls('fly')} onClick={() => onLigarConta('fly')}>Criar e ligar o Fly.io →</button>}
                  </div>
                )}
                {bancoCheio && (
                  <div className="at-noar__antes" role="alert">
                    <span>A sua conta do Supabase já tem {antes?.bancosAtivos} bancos ativos. Na conta grátis o limite é 2, e o Supabase vai recusar o banco novo deste sistema.</span>
                    <span>Para este sistema ter o banco dele, mude a sua conta do Supabase para o plano pago. O Atlas mostra o passo a passo, com o site aqui dentro.</span>
                    {onGuiaSupabasePlano && <button type="button" className={cls('plano')} onClick={onGuiaSupabasePlano}>Mudar o plano do Supabase (passo a passo) →</button>}
                  </div>
                )}
                {antes?.precisaBanco && antes.bancoNovo && antes.contaLigada && antes.supabasePago && (
                  <span className="at-noar__nota">A sua organização do Supabase é paga: este sistema cria mais 1 banco nela (o Supabase pode cobrar por banco ativo, conforme o seu plano).</span>
                )}
                {antes?.precisaBanco && antes.bancoNovo && antes.contaLigada && !antes.supabasePago && antes.bancosAtivos !== null && antes.bancosAtivos < 2 && (
                  <span className="at-noar__nota">Você usa {antes.bancosAtivos} de 2 bancos da conta grátis do Supabase; este sistema vai usar mais 1.</span>
                )}
                <button type="button" className={falta ? 'at-noar__sec' : 'at-noar__prim'} disabled={!nome || noAr.indisponivel} onClick={() => void colocar(nome)}>{falta ? 'Colocar no ar mesmo assim' : 'Colocar no ar →'}</button>
                {noAr.indisponivel && <span className="at-noar__nota" role="status">Esta parte ainda não está ligada neste computador. O Atlas não finge que publicou.</span>}
                <span className="at-noar__nota">Daqui pra frente o Atlas faz tudo sozinho: vistoria, banco de dados, publicação e teste. Se algo der errado, ele corrige antes de abrir as portas.</span>
              </section>
              <section className="at-noar__card at-noar__card--calmo">
                <span className="at-noar__rot">DEPOIS DE NO AR, SE QUISER · O ATLAS JÁ DEIXA PRONTO</span>
                <span className="at-noar__linha"><span>Domínio próprio ({nomeMostrado}.com.br)</span><span className="at-noar__mudo">~R$ 40/ano</span></span>
                <span className="at-noar__linha"><span>App Store e Google Play</span><span className="at-noar__mudo">US$ 99/ano · US$ 25 uma vez</span></span>
              </section>
            </>
          )}

          {fase === 'parado' && tela === 'endereco' && (
            <section className="at-noar__card">
              <span className="at-noar__rot">OPCIONAL · ESCOLHER OUTRO NOME</span>
              <b className="at-noar__tit">Digite um nome. O Atlas confere na hora se está livre.</b>
              <div className={`at-noar__campo ${situacao === 'ocupado' || situacao === 'invalido' ? 'at-noar__campo--ruim' : ''}`}>
                <input aria-label="Nome do endereço" value={digitado} onChange={(ev) => setDigitado(ev.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 48))} aria-describedby="noar-situacao" />
                <span className="at-noar__mudo">.vercel.app</span>
                <span id="noar-situacao" className="at-noar__sit" role="status">{situacao === 'livre' || situacao === 'seu' ? '✓ livre' : situacao === 'ocupado' ? '✗ já é de outra pessoa' : situacao === 'invalido' ? 'use letras, números e hífen' : situacao === 'incerto' ? 'não deu para conferir' : 'conferindo…'}</span>
              </div>
              {livres.length > 0 && (
                <>
                  <span className="at-noar__rot">LIVRES AGORA · TOQUE PARA ESCOLHER</span>
                  <div className="at-noar__opcoes">
                    {livres.map((n) => (
                      <button key={n} type="button" className={`at-noar__opcao ${n === digitado ? 'at-noar__opcao--on' : ''}`} onClick={() => setDigitado(n)}><b>{n}</b><span className="at-noar__mudo">.vercel.app</span><span className="at-noar__verde">{n === digitado ? '✓ escolhido' : '✓ livre'}</span></button>
                    ))}
                  </div>
                </>
              )}
              <span className="at-noar__nota">É o endereço grátis. Quer algo como {digitado || nome}.com.br? Depois de no ar, use "Usar meu domínio".</span>
              <button type="button" className="at-noar__prim" disabled={!okDigitado} onClick={() => { setNome(digitado); void colocar(digitado) }}>Usar {digitado || 'este nome'} e colocar no ar →</button>
              <button type="button" className="at-noar__sec" onClick={() => setTela('pronta')}>Voltar</button>
            </section>
          )}

          {(fase === 'rodando' || fase === 'corrigindo') && (
            <section className="at-noar__card at-noar__card--cheio">
              <span className="at-noar__rot at-noar__rot--lime"><span className="at-noar__pisca" aria-hidden="true" />{fase === 'corrigindo' ? (estado?.sozinho ? 'DEU PROBLEMA · O ATLAS JÁ ESTÁ CONSERTANDO' : 'CORRIGINDO ANTES DE ABRIR AS PORTAS') : (estado?.nuvem ? 'COLOCANDO NO AR · NA NUVEM DO SEU GITHUB' : 'COLOCANDO NO AR · O ATLAS FAZ SOZINHO')}</span>
              <b className="at-noar__tit at-noar__tit--m">{fase === 'corrigindo' ? (estado?.sozinho ? 'A publicação deu problema. O Atlas já está consertando e publica de novo quando terminar: você não precisa fazer nada.' : 'O Atlas está corrigindo pela linha da obra. Quando terminar, ele confere de novo e continua sozinho.') : (estado?.nuvem && !estado.nuvemComecou ? 'Ainda não feche o Atlas. A nuvem do seu GitHub está ligando (até 5 minutos). Se ela não começar, este computador publica sozinho.' : estado?.nuvem ? 'Pode fechar o Atlas e até desligar o computador. A nuvem do seu GitHub termina sozinha e o aviso chega no celular.' : 'Pode deixar o Atlas trabalhando. Ele avisa no celular quando estiver pronto.')}</b>
              {fase === 'rodando' && !estado?.nuvem && estado?.porQueNoComputador && POR_QUE_COMPUTADOR[estado.porQueNoComputador] && (
                <span className="at-noar__txt">{`Esta vai pelo computador porque ${POR_QUE_COMPUTADOR[estado.porQueNoComputador]}. Deixe o Atlas aberto até terminar.`}</span>
              )}
              {estado?.esperandoCota && (
                <span className="at-noar__txt" role="status">{`${explicarTrava('claude-cota').houve} ${explicarTrava('claude-cota').fazer}`}</span>
              )}
              <Total estado={estado} relogio={relogio} comRobo={comRobo} />
              {/* O agente de sucesso fala aqui, sem cobrir as etapas (Luiz, 28/12/2026). */}
              <div data-agente="" />
              <Passos estado={estado} relogio={relogio} comRobo={comRobo} />
            </section>
          )}

          {fase === 'vistoria' && estado && (
            <section className="at-noar__card at-noar__card--ambar">
              <span className="at-noar__rot at-noar__rot--ambar">A VISTORIA ACHOU {estado.achados.length} {estado.achados.length === 1 ? 'PONTO' : 'PONTOS'} · NÃO É ERRO SEU</span>
              <b className="at-noar__tit at-noar__tit--m">Antes de abrir as portas, o Atlas vai acertar isto:</b>
              <ul className="at-noar__achados">{estado.achados.map((a) => <li key={a}>{a}</li>)}</ul>
              <span className="at-noar__txt">O Atlas corrige pela mesma linha da obra, testa de novo e continua a publicação sozinho.</span>
              {/* Travou: um destaque só (pedir ao Atlas) e um "tentar de novo" discreto; nunca dois botões que fazem a mesma coisa. */}
              {esperandoVez
                ? <span className="at-noar__txt" role="status">{esperandoVez === 'nuvem' ? 'A obra está terminando um passo na nuvem do seu GitHub. Assim que ela devolver, o Atlas corrige sozinho; pode deixar esta tela aberta.' : 'Outra obra está trabalhando agora neste computador. Assim que ela terminar, o Atlas corrige sozinho; pode deixar esta tela aberta.'}</span>
                : travou === null || !onAjuda ? <button type="button" className="at-noar__prim" onClick={() => void corrigir()}>{travou === null ? 'Corrigir e continuar →' : 'Tentar de novo →'}</button> : null}
              {travou !== null && onAjuda && !esperandoVez && (
                <div className="at-noar__destravar">
                  <button type="button" className="at-noar__prim" onClick={() => onAjuda({ onde: 'a correção que a vistoria pediu antes de publicar', erro: travou || 'sem-codigo' })}>Pedir ao Atlas para destravar</button>
                  <button type="button" className="at-noar__link" onClick={() => void corrigir()}>ou tentar de novo</button>
                </div>
              )}
            </section>
          )}

          {fase === 'erro' && estado?.erro && (
            <section className="at-noar__card at-noar__card--ambar">
              <span className="at-noar__rot at-noar__rot--ambar">PAROU NO PASSO: {(PASSOS_NO_AR.find((p) => p.id === estado.erro?.passo)?.titulo ?? '').toUpperCase()}</span>
              {jaLigou ? <>
                <b className="at-noar__tit at-noar__tit--m">{motivoErro === 'fly-desligado' ? 'O Fly.io já está ligado. Falta só continuar.' : 'A conta do pagamento já está ligada. Falta só continuar.'}</b>
                <span className="at-noar__txt">O Atlas parou antes de você ligar a conta. Toque no botão e ele publica o sistema.</span>
              </> : <>
                <b className="at-noar__tit at-noar__tit--m">{explicarErro(estado.erro.motivo).frase}</b>
                <span className="at-noar__txt">{explicarErro(estado.erro.motivo).fazer}</span>
                <span className="at-noar__codigo">código: {estado.erro.motivo}</span>
              </>}
              {estado.erro.detalhe && (
                <details className="at-noar__detalhe">
                  <summary>Ver o erro técnico</summary>
                  <code>{estado.erro.detalhe}</code>
                </details>
              )}
              <Passos estado={estado} relogio={relogio} comRobo={comRobo} />
              {usouConserto || !conserto
                ? <button type="button" className="at-noar__prim" onClick={() => void colocar(estado.nome ?? nome)}>{!usouConserto ? 'Tentar de novo →' : conserto === 'conta' ? 'Já religuei: continuar →' : conserto === 'plano' ? 'Já mudei: continuar →' : 'Já liguei: continuar →'}</button>
                : conserto === 'plano' ? <button type="button" className="at-noar__prim" onClick={usar(() => onGuiaSupabasePlano?.())}>Mudar o plano do Supabase (passo a passo) →</button>
                : conserto === 'conta' ? <button type="button" className="at-noar__prim" onClick={usar(() => onLigarContas?.())}>Religar a conta do {NOMES_CONTA[contaDoErro!]} →</button>
                : conserto === 'pagamento' ? <span className="at-noar__duplo">
                    <button type="button" className="at-noar__prim" onClick={usar(() => onLigarConta?.('asaas'))}>Criar e ligar o Asaas →</button>
                    <button type="button" className="at-noar__link" onClick={usar(() => onLigarConta?.('stripe'))}>Prefiro o Stripe →</button>
                  </span>
                : conserto === 'fly' ? <button type="button" className="at-noar__prim" onClick={usar(() => onLigarConta?.('fly'))}>Criar e ligar o Fly.io →</button>
                : <button type="button" className="at-noar__prim" onClick={() => void corrigir()}>Corrigir e continuar →</button>}
              {onAjuda && <button type="button" className="at-noar__link" onClick={() => onAjuda({ onde: 'colocar no ar', erro: estado.erro?.motivo })}>{conserto ? 'Não entendeu? Fale com o Claude' : 'Não deu? Fale com o Claude'}</button>}
            </section>
          )}

          {noArAgora && vendoDominio && dominio && (
            <DominioProprio pasta={obra.pasta} dominio={dominio} sugestao={estado?.nome ?? nome} abrirRegistro={abrirRegistro ?? (async () => {})} onNoAr={setEnderecoDominio} onVoltar={() => setVendoDominio(false)} onAjuda={onAjuda} onAbrirGuia={onGuiaRegistro} intervaloMs={Math.max(intervaloMs, 30)} />
          )}
          {noArAgora && vendoLojas && lojas && onGuiaLojas && (
            <Lojas pasta={obra.pasta} appNome={obra.nome} lojas={lojas} onGuia={onGuiaLojas} dominio={enderecoDominio ? enderecoDominio.replace(/^https:\/\//, '') : null} onVoltar={() => setVendoLojas(false)} abrirSite={abrirSiteLojas} />
          )}
          {noArAgora && novidade === true && !vendoDominio && !vendoLojas && (
            <section className="at-noar__card at-noar__card--lime" aria-label="Versão nova para publicar">
              <span className="at-noar__rot at-noar__rot--lime">VERSÃO NOVA · PRONTA PARA SUBIR</span>
              <b className="at-noar__tit at-noar__tit--m">A obra mudou depois da última publicação.</b>
              <span className="at-noar__txt">O que está no ar em {link ? link.replace(/^https:\/\//, '') : 'seu endereço'} é a versão anterior. Publique a versão nova: o Atlas confere tudo de novo, publica no mesmo endereço e testa. Quem já usa o sistema continua usando, com os mesmos dados.</span>
              <button type="button" className="at-noar__prim" onClick={() => { setNovidade(null); void colocar(estado?.nome ?? nome) }}>Publicar a versão nova →</button>
              {onPronto && <button type="button" className="at-noar__sec" onClick={onPronto}>Agora não: ir para “Usar o sistema”</button>}
            </section>
          )}
          {noArAgora && novidade === null && !vendoDominio && !vendoLojas && <span className="at-noar__nota">Conferindo se a obra tem versão nova para publicar…</span>}
          {noArAgora && novidade === false && !vendoDominio && !vendoLojas && onPronto && <span className="at-noar__nota">No ar. Abrindo “Usar o sistema”…</span>}
          {noArAgora && novidade === false && !vendoDominio && !vendoLojas && !onPronto && (
            <>
              <section className="at-noar__card at-noar__card--lime">
                <span className="at-noar__rot at-noar__rot--lime">ESTÁ NO AR · ENTREGA DAS CHAVES</span>
                <b className="at-noar__tit at-noar__tit--m">{link ? link.replace(/^https:\/\//, '') : ''}</b>
                <div className="at-noar__qr">
                  {link && matriz && (
                    <svg width="132" height="132" viewBox={`0 0 ${matriz.length} ${matriz.length}`} shapeRendering="crispEdges" role="img" aria-label="QR code para abrir o sistema no celular" data-endereco={link}>
                      <path d={caminhoQr(matriz)} fill="#141619" />
                    </svg>
                  )}
                  <span className="at-noar__txt">Aponte a câmera do celular. No iPhone: Compartilhar → Adicionar à Tela de Início. No Android: Instalar app.</span>
                </div>
                {link && <a className="at-noar__prim" href={linkWhatsapp(recadoEquipe(obra.nome, link))} target="_blank" rel="noopener noreferrer">Mandar pelo WhatsApp</a>}
                {estado?.avisos.map((a) => <span key={a} className="at-noar__nota">{a}</span>)}
                <span className="at-noar__nota">Daqui pra frente, cada mudança que você pedir em "Pedir mudança" fica pronta numa versão de teste. Você confere e ela só entra no ar quando você clicar em "Colocar no ar".</span>
              </section>
              {estado?.acesso && <AcessoDoDono key={estado.acesso.email} acesso={estado.acesso} endereco={estado.endereco} definirSenha={noAr.definirSenha ? (senha) => noAr.definirSenha!(obra.pasta, senha) : undefined} />}
              {estado?.acesso && (
                <section className="at-noar__card at-acd" aria-label="E-mails do sistema">
                  <div className="at-acd__linha"><span className="at-noar__rot">E-MAILS DO SISTEMA</span><span className={`at-acd__tag at-acd__tag--${estado.email ? 'ok' : 'limitado'}`}>{estado.email ? 'LIGADO' : 'LIMITADO'}</span></div>
                  {estado.email
                    ? <span className="at-acd__txt">Os e-mails do sistema (como “Esqueci minha senha” e convites) saem de <b>nao-responda@{estado.email.dominio}</b>, pelo seu Resend, para qualquer pessoa.</span>
                    : <span className="at-acd__txt">Hoje o sistema só consegue mandar e-mail (como “Esqueci minha senha”) para quem é da sua equipe no Supabase, até 2 por hora. Ligue o Resend para mandar para qualquer pessoa, do seu domínio.</span>}
                  {!estado.email && onLigarContas && <div className="at-acd__pe"><button type="button" className="at-acd__sec" onClick={onLigarContas}>Ligar o Resend →</button></div>}
                </section>
              )}
              {(onDominio || dominio || onLojas || lojas || onVender) && (
                <section className="at-noar__card at-noar__card--calmo">
                  <span className="at-noar__rot">PRÓXIMOS PASSOS · SÓ SE VOCÊ QUISER</span>
                  {(dominio || onDominio) && <button type="button" className="at-noar__prox" onClick={() => (dominio ? setVendoDominio(true) : onDominio?.(link))}><span><b>{enderecoDominio ? 'Meu domínio' : 'Usar meu domínio'}</b><span className="at-noar__mudo">{enderecoDominio ? enderecoDominio.replace(/^https:\/\//, '') : `${nomeMostrado}.com.br no lugar do .vercel.app`}</span></span><span className="at-noar__verde">→</span></button>}
                  {(onLojas || (lojas && onGuiaLojas)) && <button type="button" className="at-noar__prox" onClick={() => (lojas && onGuiaLojas ? setVendoLojas(true) : onLojas?.(link))}><span><b>Colocar na App Store e no Google Play</b><span className="at-noar__mudo">o {obra.nome} aparece nas lojas, com ícone e página</span></span><span className="at-noar__verde">→</span></button>}
                  {onVender && <button type="button" className="at-noar__prox" onClick={onVender}><span><b>Quer vender o {obra.nome} para outras empresas?</b><span className="at-noar__mudo">opcional: página de vendas, cobrança na sua conta e o seu painel de dono</span></span><span className="at-noar__verde">→</span></button>}
                </section>
              )}
            </>
          )}
          {aviso && <p className="at-noar__nota" role="alert">{aviso}</p>}
          {travouInicio !== null && onAjuda && <button type="button" className="at-noar__sec" onClick={() => onAjuda({ onde: 'o começo da publicação', erro: travouInicio })}>Pedir ao Atlas para destravar</button>}
        </aside>
      </div>
      )}
      {temAcompanhamento && !painel && (
        <button type="button" className="at-noar__painel-bt" onClick={() => setPainel(true)}><span className="at-prog__vivo" aria-hidden="true" />Painel de acompanhamento</button>
      )}
    </main>
  )
}

const ROTULO_ESTADO = { feito: 'feito', agora: 'fazendo agora', pulado: 'não precisa', atencao: 'com aviso', erro: 'parou aqui', falta: 'falta' } as const

/** Quanto do total já foi: etapas feitas + o pedaço da etapa de agora. E quanto falta, pelo tempo de costume. */
function totalDe(estado: EstadoNoAr, relogio: number, comRobo = false) {
  const lista = passosDaObra(estado, comRobo)
  const n = lista.length
  let feitas = 0
  let fracao = 0
  let faltaS = 0
  let atual = -1
  lista.forEach((p, i) => {
    const s = estado.passos.find((x) => x.id === p.id)?.estado ?? 'falta'
    if (s === 'feito' || s === 'pulado' || s === 'atencao') feitas++
    else if (s === 'agora') {
      atual = i
      const pct = estado.sub ? pctDoProgresso(estado.sub, relogio) : 0
      fracao = pct / 100
      faltaS += COSTUME_NO_AR[p.id] * (1 - fracao)
    } else if (s === 'falta') faltaS += COSTUME_NO_AR[p.id]
  })
  return { pct: Math.round(((feitas + fracao) / n) * 100), etapa: atual >= 0 ? atual + 1 : Math.min(n, feitas + 1), n, faltaMin: Math.max(1, Math.round(faltaS / 60)) }
}

function Total({ estado, relogio, comRobo = false }: { estado: EstadoNoAr | null; relogio: number; comRobo?: boolean }) {
  if (!estado) return null
  const t = totalDe(estado, relogio, comRobo)
  return (
    <div className="at-noar__total" role="progressbar" aria-label="Avanço total" aria-valuemin={0} aria-valuemax={100} aria-valuenow={t.pct}>
      <span className="at-noar__total-txt"><span>ETAPA {t.etapa} DE {t.n} · <b>{t.pct}%</b> DO TOTAL</span><span>FALTAM ~{t.faltaMin} MIN</span></span>
      <span className="at-noar__total-barra"><i style={{ width: `${Math.max(2, t.pct)}%` }} /></span>
    </div>
  )
}

const FONTE: Partial<Record<string, string>> = { banco: 'do Supabase', publicar: 'da Vercel', robo: 'do Fly.io', github: 'da Vercel', teste: 'do endereço', vistoria: 'do Claude' }

function Passos({ estado, relogio, grande = false, comRobo = false }: { estado: EstadoNoAr | null; relogio: number; grande?: boolean; comRobo?: boolean }) {
  return (
    <ol className={`at-noar__passos${grande ? ' at-noar__passos--grande' : ''}`}>
      {passosDaObra(estado, comRobo).map((p, i) => {
        const s = estado?.passos.find((x) => x.id === p.id)?.estado ?? 'falta'
        const sub = s === 'agora' ? estado?.sub ?? null : null
        const dur = estado?.duracoes?.[p.id]
        return (
          <li key={p.id} className={`at-noar__passo at-noar__passo--${s}`} aria-label={`${p.titulo}: ${ROTULO_ESTADO[s]}`}>
            {s === 'agora'
              ? <AnelEtapa numero={i + 1} pct={sub ? pctDoProgresso(sub, relogio) : 0} />
              : <span className="at-noar__bola" aria-hidden="true">{s === 'feito' || s === 'pulado' ? ICONE_OK : s === 'erro' || s === 'atencao' ? '!' : i + 1}</span>}
            <span className="at-noar__ptxt">
              <span className="at-noar__ptit"><b>{p.titulo}</b>{s === 'feito' && typeof dur === 'number' && <span className="at-noar__dur">{duracaoCurta(dur / 1000).toUpperCase()}</span>}</span>
              <span>{s === 'pulado' ? (p.id === 'robo' ? 'Este sistema não tem robô.' : 'Este sistema não usa banco de dados.') : p.sub}</span>
              {s === 'agora' && (
                sub
                  ? <Progresso rotulo={p.titulo} agora={sub.texto} pct={sub.pct} inicio={sub.inicio} costume={sub.costume} noticia={sub.noticia} fonte={FONTE[p.id]} relogio={relogio} />
                  : <Progresso rotulo={p.titulo} agora="Começando" pct={0} pulso="O Atlas começou esta etapa agora" relogio={relogio} />
              )}
            </span>
          </li>
        )
      })}
    </ol>
  )
}

const hora = (iso: string) => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? '' : d.toLocaleTimeString(localDaTela(), { hour: '2-digit', minute: '2-digit', second: '2-digit', timeZone: fusoDaTela() }) }

function Diario({ linhas, titulo, className = '' }: { linhas: { hora: string; texto: string }[]; titulo: string; className?: string }) {
  const lista = [...linhas].reverse()
  return (
    <div className={`at-noar__diario ${className}`}>
      <span className="at-noar__rot">{titulo}</span>
      <ol>
        {lista.map((l, i) => <li key={`${l.hora}-${i}`} className={i === 0 ? 'at-noar__diario-novo' : ''}><span className="at-noar__diario-hora">{hora(l.hora)}</span>{l.texto}</li>)}
      </ol>
    </div>
  )
}

/** A visão grande (só se a pessoa quiser): todas as etapas com o detalhe e o diário inteiro. A principal continua a do prédio. */
function PainelAcompanhamento({ estado, relogio, onVoltar, comRobo = false }: { estado: EstadoNoAr; relogio: number; onVoltar: () => void; comRobo?: boolean }) {
  return (
    <section className="at-noar__painel" aria-label="Painel de acompanhamento">
      <div className="at-noar__painel-col">
        <div className="at-noar__card at-noar__card--cheio">
          <span className="at-noar__rot at-noar__rot--lime"><span className="at-noar__pisca" aria-hidden="true" />PAINEL DE ACOMPANHAMENTO · COLOCAR NO AR</span>
          <Total estado={estado} relogio={relogio} comRobo={comRobo} />
          <Passos estado={estado} relogio={relogio} comRobo={comRobo} grande />
        </div>
      </div>
      <div className="at-noar__painel-col">
        <div className="at-noar__card at-noar__card--cheio">
          {estado.diario && estado.diario.length > 0
            ? <Diario linhas={estado.diario} titulo="DIÁRIO DESTA PUBLICAÇÃO · DO MAIS NOVO AO MAIS VELHO" className="at-noar__diario--painel" />
            : <span className="at-noar__txt">As notícias aparecem aqui, com a hora, assim que cada parte terminar.</span>}
          <button type="button" className="at-noar__sec" onClick={onVoltar}>← Voltar para a obra</button>
        </div>
      </div>
    </section>
  )
}

