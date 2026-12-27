import { useEffect, useMemo, useRef, useState } from 'react'
import { Botao, Icone } from '../ui'
import type { PedidoAjudaPasso } from './ajuda-passo'
import { CartaoPasso, PreviaSite } from './GuiaConta'
import { NavegadorEmbutido } from './NavegadorEmbutido'
import type { PonteNavegador } from './ponte-navegador'
import type { ContaLigavel, PonteLigarContas, SituacaoContas } from './ponte-ligar-contas'
import { LigarAqui } from './LigarAqui'
import { ResendConta } from './ResendConta'
import type { PonteResend } from './ponte-resend'
import { CONTAS, TEXTO_OPCIONAL, TODAS_AS_CONTAS, type IdConta } from './contas-passos'
import type { ContaDoSite, PonteContas } from './ponte-contas'
import './app.css'
import './claude.css'
import './contas.css'
import videoGithub from '../assets/video-conta-github.mp4'
import videoSupabase from '../assets/video-conta-supabase.mp4'
import videoHosp from '../assets/video-conta-hosp.mp4'
import { comMotivo } from './explicar-trava'

/** Vídeo de cada conta (40 s, feito a partir destes mesmos passos; pedido do Luiz, 23/11/2026). Pagamentos fica para depois: sem vídeo. */
const VIDEOS: Partial<Record<IdConta, string>> = { github: videoGithub, supabase: videoSupabase, hosp: videoHosp }

interface Props {
  contas: PonteContas
  /** Luiz, 08/12/2026: uma conta caiu — qual, por quê e que as outras continuam ligadas (ContasProntas.motivoDasContas). */
  porQue?: string | null
  /** Pasta da obra que está religando: a tela diz qual é a conta do GitHub dela. */
  daObra?: string
  /** Luiz (26/12/2026): veio de "Ligar o GitHub": o site já abre com o código, e ao ligar volta sozinho. */
  direto?: boolean
  /** Segue para F04b (acompanhar pelo celular). */
  onContinuar: () => void
  /** De quanto em quanto tempo o Atlas olha sozinho se a conta ficou pronta (leve). Padrão: 5 s. */
  sondagemMs?: number
  /** Abre a Ajuda do Atlas (F17) já com o print do passo. */
  onPedirAjuda?: (pedido: PedidoAjudaPasso) => void
  /** Navegador de verdade dentro do Atlas (só no Atlas instalado): o site real fica ao lado, no lugar da imagem de exemplo. */
  navegador?: PonteNavegador
  /** Criar e ligar juntos (Luiz, 29/11/2026): no fim de cada conta o Atlas já liga a conta a este computador, ali mesmo. */
  ligar?: PonteLigarContas
  /** Resend, o carteiro (opcional): também criado e ligado aqui, uma vez só (Luiz, 29/11/2026). */
  resend?: PonteResend
  /** Só estas contas aparecem (ids de CONTAS, 'fly' e 'resend'): o sistema trazido usa só algumas; a mudança que pede o
   *  Fly.io abre a trilha só com ele (29/11/2026). */
  apenas?: string[]
  /** As contas já existem (sistema trazido): começa direto no "ligar" de cada uma. */
  jaExistem?: boolean
  /** Texto do botão do fim (religar: "Tudo ligado · Voltar à obra →"). */
  rotuloFim?: string
  /** Sair sem terminar (religar, a partir da obra). */
  onVoltar?: () => void
  /** Trocar a chave (pagamento de teste para o de verdade, 30/11/2026): mesmo ligada, a conta abre no "ligar". */
  trocar?: boolean
}

const CHAVE_JA_LIGARAM = 'atlas:contas-ja-ligaram'
/** Guarda (neste computador) as contas que já foram ligadas alguma vez e devolve todas as lembradas. Sem storage: só as de agora. */
function lembrarContas(agora: IdConta[]): IdConta[] {
  try {
    const antes = JSON.parse(localStorage.getItem(CHAVE_JA_LIGARAM) ?? '[]') as unknown
    const todas = [...new Set([...(Array.isArray(antes) ? antes.filter((x): x is IdConta => typeof x === 'string') : []), ...agora])]
    if (agora.some((x) => !(Array.isArray(antes) && antes.includes(x)))) localStorage.setItem(CHAVE_JA_LIGARAM, JSON.stringify(todas))
    return todas
  } catch { return agora }
}

/** A conta está ligada neste computador? (O Fly.io vem à parte: Atlas antigo não manda.) */
const ligadaEm = (s: SituacaoContas, id: IdConta) => (id === 'fly' ? !!s.fly?.ligado : id === 'asaas' || id === 'stripe' ? s.pagamento?.gateway === id && s.pagamento.ligado : !!s[id as ContaLigavel]?.ligado)
/** "o GitHub", "a Vercel", "o Fly.io". */
const nomeDe = (x: { id: IdConta; nome: string }) => (x.id === 'hosp' ? 'a Vercel' : `o ${x.nome}`)

/** Com o site de verdade ao lado, o 1º passo "o Atlas abre o site" sai (o site já abre na página de criar conta). */
const passosDe = (x: (typeof CONTAS)[number], comNav: boolean) => (comNav && x.passos[0]?.quem === 'atlas' ? x.passos.slice(1) : x.passos)

/** F04: abrir as contas (prototipo/F04Contas). GitHub, Supabase e Vercel, uma por vez, um passo por vez. As contas são do próprio cliente. */
export function Contas({ contas, onContinuar, sondagemMs = 5000, onPedirAjuda, navegador, ligar, resend, apenas, jaExistem, rotuloFim = 'Último passo →', onVoltar, trocar = false, porQue, daObra, direto = false }: Props) {
  const [contaCerta, setContaCerta] = useState<string | null>(null)
  useEffect(() => {
    if (!daObra || !ligar?.contaDaObra) return
    let vivo = true
    ligar.contaDaObra(daObra).then((c) => { if (vivo) setContaCerta(c) }, () => {})
    return () => { vivo = false }
  }, [daObra, ligar])
  // Só as contas que o sistema usa ("Já tenho um sistema", 29/11/2026); sem `apenas`, todas.
  const chaveApenas = apenas ? apenas.join(',') : ''
  const LISTA = useMemo(() => (chaveApenas ? TODAS_AS_CONTAS.filter((x) => chaveApenas.split(',').includes(x.id)) : CONTAS), [chaveApenas])
  const OBRIG = useMemo(() => LISTA.filter((x) => !x.opcional).map((x) => x.id as ContaDoSite), [LISTA])
  const comResend = !!resend && (!chaveApenas || chaveApenas.split(',').includes('resend'))
  const [conta, setConta] = useState(0)
  const [passo, setPasso] = useState(0)
  const [feitas, setFeitas] = useState<Partial<Record<IdConta, boolean>>>(() => (jaExistem ? Object.fromEntries(LISTA.filter((x) => !x.opcional).map((x) => [x.id, true])) : {}))
  const [aviso, setAviso] = useState('')
  const [ajuda, setAjuda] = useState(false)
  const [video, setVideo] = useState(false)
  const [detectada, setDetectada] = useState<IdConta | null>(null)
  // Gaveta "Saber mais" (Luiz, 29/11/2026): a explicação de cada conta sai da frente, mas continua a um clique.
  const [sobre, setSobre] = useState<IdConta | null>(null)

  const contaRef = useRef(0) // conta atual, sempre em dia: resultados de outra conta são ignorados
  const trocarConta = (n: number) => { contaRef.current = n; setConta(n) }

  // Com o site de verdade ao lado (Luiz, 29/11/2026): o 1º passo "clique no botão verde, o Atlas abre o site" sai, porque o site
  // já abre na página de criar conta. O guia começa no que a pessoa faz lá.
  const comNav = !!navegador
  const [ligadas, setLigadas] = useState<Partial<Record<IdConta, boolean>>>({})
  const [urlSite, setUrlSite] = useState('')
  const [siteVazio, setSiteVazio] = useState(false)
  const raiz = useRef<HTMLDivElement>(null)
  const [noResend, setNoResend] = useState(false)
  const [resendNoSite, setResendNoSite] = useState(false)
  const [ligEstado, setLigEstado] = useState<'pendente' | 'esperando' | 'erro'>('pendente')
  const areaResend = useRef<HTMLDivElement>(null)
  useEffect(() => (ligar ? navegador?.aoMudarPagina((p) => { if (!p.conta && !p.guia) { setUrlSite(p.url); setSiteVazio(p.vazia === true) } }) : undefined), [navegador, ligar])
  // Ao abrir: as contas já ligadas contam como prontas, e a tela começa na primeira que falta.
  useEffect(() => {
    if (!ligar) return
    let vivo = true
    // Pagamento (30/11/2026): a situação vem à parte (o Atlas antigo não manda).
    void Promise.all([ligar.situacao(), ligar.situacaoPagamento?.().catch(() => null) ?? Promise.resolve(null)]).then(([s0, pag]) => {
      const s = pag ? { ...s0, pagamento: { ligado: pag.ligado, usuario: null, gateway: pag.gateway, teste: pag.teste } } : s0
      if (!vivo) return
      const ja: Partial<Record<IdConta, boolean>> = {}
      for (const id of OBRIG) if (!trocar && ligadaEm(s, id)) ja[id] = true
      setLigadas(ja)
      // Luiz, 08/12/2026: a conta que já foi ligada neste computador e caiu já existe — volta direto no "entrar/ligar",
      // nunca na página de criar conta de novo.
      const lembradas = lembrarContas(Object.keys(ja) as IdConta[])
      const criadas: Partial<Record<IdConta, boolean>> = { ...ja }
      if (!trocar) for (const id of lembradas) if ((OBRIG as readonly IdConta[]).includes(id)) criadas[id] = true
      if (!Object.keys(criadas).length) return
      setFeitas((f) => ({ ...f, ...criadas }))
      // A primeira conta ainda não ligada; se já foi criada, a tela mostra direto o "ligar" dela.
      const primeira = LISTA.findIndex((x) => !x.opcional && !ja[x.id])
      const alvo = primeira >= 0 ? primeira : OBRIG.length - 1
      trocarConta(alvo)
      setPasso(primeira < 0 || criadas[LISTA[alvo].id] ? passosDe(LISTA[alvo], comNav).length - 1 : 0)
    }, () => {})
    return () => { vivo = false }
  }, [ligar, comNav, LISTA, OBRIG, trocar])
  const c = LISTA[conta]
  const passos = passosDe(c, comNav)
  const p = passos[Math.min(passo, passos.length - 1)]
  const ultimo = passo === passos.length - 1
  const fim = ultimo && conta === LISTA.map((x) => !x.opcional).lastIndexOf(true) // última conta obrigatória

  // Detecção sozinha: ao abrir, vê o que já está pronto; depois, enquanto o cliente faz a conta no site, olha de tempos em tempos.
  useEffect(() => {
    let vivo = true
    void (async () => {
      const prontas: Partial<Record<IdConta, boolean>> = {}
      for (const id of OBRIG) prontas[id] = await contas.pronta(id).catch(() => false)
      if (!vivo || !OBRIG.some((id) => prontas[id])) return
      setFeitas((f) => ({ ...f, ...prontas }))
      if (ligar) return // com o ligar junto, quem decide onde começar é a conta ainda não ligada (abaixo)
      const primeira = LISTA.findIndex((x) => !x.opcional && !prontas[x.id])
      if (primeira >= 0) { trocarConta(primeira); setPasso(0) }
      else { // tudo pronto: mostra o "Pronto!" da última conta obrigatória
        const ult = OBRIG.length - 1
        trocarConta(ult); setPasso(passosDe(LISTA[ult], comNav).length - 1); setDetectada(LISTA[ult].id)
      }
    })()
    return () => { vivo = false }
  }, [contas, comNav, ligar, LISTA, OBRIG])

  const idAtual = LISTA[conta].id
  const jaFeita = !!feitas[idAtual]
  useEffect(() => {
    if (LISTA[conta].opcional || jaFeita) return
    let vivo = true
    const id = setInterval(() => {
      void contas.pronta(idAtual as ContaDoSite).then((ok) => {
        if (!vivo || !ok || contaRef.current !== conta) return
        setFeitas((f) => ({ ...f, [idAtual]: true }))
        setDetectada(idAtual)
        setPasso(passosDe(LISTA[conta], comNav).length - 1)
      }).catch(() => {})
    }, sondagemMs)
    return () => { vivo = false; clearInterval(id) }
  }, [conta, idAtual, jaFeita, contas, sondagemMs, comNav, LISTA])

  // O site avisou que a conta ficou pronta (navegador dentro do Atlas): verde na hora, sem esperar a próxima olhada.
  const prontaNoSite = (id: IdConta) => {
    const atual = LISTA[contaRef.current]
    if (atual.opcional || atual.id !== id) return
    setFeitas((f) => ({ ...f, [id]: true }))
    setDetectada(id)
    setPasso(passosDe(atual, comNav).length - 1)
  }

  const ir = (nova: number) => { setNoResend(false); setLigEstado('pendente'); trocarConta(nova); setPasso(0); setAviso(''); setDetectada(null); setAjuda(false) }

  const avancar = async () => {
    setAviso('')
    if (passo === 0 && !navegador) {
      try { await contas.abrirSite(c.id as ContaDoSite) } catch (e) { setAviso(comMotivo(e, `Não consegui abrir o site do ${c.nome} agora. Abra ele no seu navegador e siga os passos daqui mesmo.`)) }
    }
    if (!ultimo) { setPasso(passo + 1); setAjuda(false); return }
    // só marca como feita se o Atlas viu sinal de que a conta está pronta
    const ok = c.opcional ? false : await contas.pronta(c.id as ContaDoSite).catch(() => false)
    if (ok) setFeitas((f) => ({ ...f, [c.id]: true }))
    ir(conta + 1)
  }
  // "Já tenho conta" (Luiz, 27/11/2026): quem já tem a conta não passa pelo passo a passo de criar; o Atlas só liga no fim.
  const jaTenho = () => {
    setFeitas((f) => ({ ...f, [c.id]: true }))
    // Com o ligar junto: quem já tem a conta vai direto ao "ligar" dela.
    if (ligar && !ligadas[c.id]) { setPasso(passos.length - 1); setAjuda(false); return }
    const proxima = LISTA.findIndex((x, i) => i > conta && !x.opcional && !feitas[x.id])
    if (proxima >= 0) ir(proxima)
    else onContinuar()
  }
  const precisaLigar = !!ligar && !c.opcional && !ligadas[c.id]
  const mostrarLigar = precisaLigar && (ultimo || !!feitas[c.id])
  const jaVoltou = useRef(false)
  const aoLigar = (id: IdConta) => {
    setLigadas((l) => ({ ...l, [id]: true }))
    if (direto) { if (!jaVoltou.current) { jaVoltou.current = true; onContinuar() } return }
    setFeitas((f) => ({ ...f, [id]: true }))
    const proxima = LISTA.findIndex((x, i) => i > contaRef.current && !x.opcional && !ligadas[x.id] && x.id !== id)
    const antes = LISTA.findIndex((x) => !x.opcional && !ligadas[x.id] && x.id !== id)
    if (proxima >= 0) ir(proxima)
    else if (antes >= 0) ir(antes)
    else { const ult = LISTA.map((x) => !x.opcional).lastIndexOf(true); setNoResend(false); trocarConta(ult); setPasso(passosDe(LISTA[ult], comNav).length - 1) }
  }
  // Onde está a ação agora (Luiz, 29/11/2026: a borda brilhando conduz o olhar): no site ao lado ou no botão daqui.
  const alvoSite = comNav && !c.opcional && !noResend && (mostrarLigar ? ligEstado === 'esperando' : p?.quem === 'voce')
  const totalContas = LISTA.length + (comResend ? 1 : 0)
  // Tudo ligado: sobra só o botão grande. E o "Voltar" é um só: no começo (ou só ligando), ele sai para a obra.
  const tudoLigado = !!ligar && OBRIG.length > 0 && OBRIG.every((id) => ligadas[id])
  const sairDaqui = !!onVoltar && (passo === 0 || mostrarLigar || !!feitas[c.id])
  const voltar = () => {
    setAviso('')
    if (passo > 0) { setPasso(passo - 1); setAjuda(false) }
    else if (conta > 0) ir(conta - 1)
  }

  return (
    <div className="at-contas-tela" ref={raiz}>
      <div className="at-contas">
        <section className="at-contas__corpo">
          <div className={`at-contas__grade ${navegador && (!c.opcional || noResend) ? 'at-contas__grade--nav' : ''}`}>
            {/* Painel sem aperto (Luiz, 04/12/2026, protótipo aprovado): as contas numa faixa fina no topo, o cartão do passo com
                o resto da altura e o botão sempre embaixo, sem rolar. */}
            <div className="at-claude__col at-contas__col">
              <span className="at-claude__rotulo">{onVoltar ? 'LIGAR AS CONTAS DA OBRA' : 'LIGAR AS CONTAS'}</span>
              <div data-agente="" />
              {porQue && <p className="at-contas__porque" role="note">{porQue}</p>}
              <ol className={`at-contas__trilha at-contas__trilha--faixa${totalContas === 1 ? ' at-contas__trilha--unica' : ''}`} aria-label="As contas">
                {LISTA.map((x, i) => (
                  <li key={x.id} className={`${i === conta && !noResend ? 'at-contas__item--atual' : ''} ${(ligar ? ligadas[x.id] : feitas[x.id]) ? 'at-contas__item--feito' : ''}`}>
                    {i > 0 && <span className={`at-contas__conector${feitas[LISTA[i - 1].id] ? ' at-contas__conector--feito' : ''}`} aria-hidden="true" />}
                    <button type="button" className={`at-contas__aba ${i === conta && !noResend ? 'at-contas__aba--atual' : ''} ${(ligar ? ligadas[x.id] : feitas[x.id]) ? 'at-contas__aba--feita' : ''}`} aria-current={i === conta && !noResend ? 'step' : undefined} onClick={() => ir(i)}>
                      <span className="at-contas__aba-bola">{(ligar ? ligadas[x.id] : feitas[x.id]) ? <Icone nome="check" tamanho={12} /> : i + 1}</span>
                      <span className="at-contas__aba-txt"><b>{x.nome}</b><small>{x.papel}{ligar ? (ligadas[x.id] ? ' · ligado' : feitas[x.id] ? ' · criada' : x.soQuandoPrecisa ? ' · esta obra precisa' : '') : feitas[x.id] ? ' · ligado' : x.soQuandoPrecisa ? ' · esta obra precisa' : ''}</small></span>
                    </button>
                  </li>
                ))}
                {comResend && (
                  <li className={noResend ? 'at-contas__item--atual' : ''}>
                    <span className="at-contas__conector" aria-hidden="true" />
                    <button type="button" className={`at-contas__aba ${noResend ? 'at-contas__aba--atual' : ''}`} aria-current={noResend ? 'step' : undefined} onClick={() => { setNoResend(true); setAjuda(false); setAviso('') }}>
                      <span className="at-contas__aba-bola">{LISTA.length + 1}</span>
                      <span className="at-contas__aba-txt"><b>Resend</b><small>O carteiro · opcional</small></span>
                    </button>
                  </li>
                )}
              </ol>

              <div className="at-contas__agora">
                <div className="at-contas__cab">
                  <span className="at-claude__rotulo">{noResend ? `CONTA ${totalContas} DE ${totalContas} · RESEND` : `CONTA ${conta + 1} DE ${totalContas} · ${c.nome.toUpperCase()}`}</span>
                  {!noResend && <button type="button" className="at-contas__info" aria-label={`Saber mais sobre o ${c.id === 'hosp' ? 'Vercel' : c.nome}`} title="O que é e para que serve" onClick={() => setSobre(c.id)}><Icone nome="info" tamanho={18} /></button>}
                </div>
                {noResend && resend && <ResendConta modo="passo" onNoSite={setResendNoSite} ponte={resend} onde={() => { const r = areaResend.current?.getBoundingClientRect(); return { x: r?.left ?? 0, y: r?.top ?? 0, width: r?.width ?? 1, height: r?.height ?? 1 } }} />}
                {!noResend && !c.opcional && p && (
                  <>
                    {!mostrarLigar && (ligar && ligadas[c.id] && ultimo
                      ? <div className="at-claude__passo" aria-live="polite"><div className="at-claude__prog"><span className="at-claude__prog-n">PRONTO</span><span className="at-contas__selo at-contas__selo--atlas">O ATLAS</span></div><span className="at-claude__faca">{fim && OBRIG.length === 3 ? 'As três contas estão criadas e ligadas. Você conseguiu!' : fim && OBRIG.length > 1 ? 'As contas estão criadas e ligadas. Você conseguiu!' : `${c.id === 'hosp' ? 'A Vercel está criada e ligada' : `O ${c.nome} está criado e ligado`} a este computador.${fim && OBRIG.length === 1 ? ' Você conseguiu!' : ''}`}</span></div>
                      : <CartaoPasso passo={p} n={passo + 1} total={passos.length} />)}
                    {mostrarLigar && <LigarAqui key={c.id} ponte={ligar!} conta={c.id as ContaLigavel | 'fly' | 'asaas' | 'stripe'} nome={nomeDe(c)} usuario={c.id === 'github' ? contaCerta : null} comecar={direto}
                      onde={() => { const r = (raiz.current?.querySelector('.at-nav__area') ?? raiz.current?.querySelector('.at-guia__site, .at-contas__previa'))?.getBoundingClientRect(); return { x: r?.left ?? 0, y: r?.top ?? 0, width: r?.width ?? 1, height: r?.height ?? 1 } }}
                      urlSite={urlSite} siteVazio={siteVazio} onLigado={() => aoLigar(c.id)} onEstado={setLigEstado} sondagemMs={Math.min(sondagemMs, 3000)} />}
                    {detectada === c.id && <p className="at-contas__detectada" role="status"><Icone nome="check" tamanho={16} /> O Atlas viu sozinho: a sua conta do {c.nome} está pronta.</p>}
                    {aviso && <p className="at-ativ__erro" role="alert">{aviso}</p>}
                  </>
                )}
                {!noResend && c.opcional && (
                  <div className="at-contas__opcional">
                    <b>{TEXTO_OPCIONAL.titulo}</b>
                    <span className="at-ativ__txt">{TEXTO_OPCIONAL.texto}</span>
                  </div>
                )}
              </div>

              {ajuda && !c.opcional && (
                <div className="at-claude__ajuda">
                  <b>Tudo bem, acontece com todo mundo.</b>
                  <div className="at-claude__ajuda-acoes">
                    {VIDEOS[c.id] && <Botao onClick={() => setVideo(true)}><Icone nome="play" tamanho={16} /> Ver este passo em vídeo (40 s)</Botao>}
                    <Botao variante="secundario" onClick={() => onPedirAjuda?.({ origem: 'F04', conta: c.nome, passo: passo + 1, totalPassos: passos.length, print: { url: p.site.url, titulo: p.site.titulo, botaoCerto: p.site.itens.find((i) => i.destaque)?.txt } })}><Icone nome="ajuda" tamanho={16} /> Pedir ajuda ao Atlas (mande um print)</Botao>
                  </div>
                </div>
              )}

              {/* Rodapé fixo (Luiz, 24/11 e 29/11/2026): sempre à vista, sem rolar; os atalhos pequenos ficam logo acima. */}
              <div className="at-contas__pe">
                {!c.opcional && !noResend && (
                  <div className="at-contas__links">
                    {tudoLigado
                      ? OBRIG.length > 1 && <button type="button" className="at-ativ__link" onClick={() => ir(0)}>Rever uma conta</button>
                      : <>
                          {!feitas[c.id] && !mostrarLigar && <button type="button" className="at-ativ__link" onClick={jaTenho}>Já tenho conta {c.id === 'hosp' ? 'na Vercel' : `no ${c.nome}`}</button>}
                          {!(ligar && ligadas[c.id] && ultimo) && <button type="button" className="at-ativ__link at-claude__nao-consegui" onClick={() => setAjuda(!ajuda)} aria-expanded={ajuda}>Não consegui fazer este passo</button>}
                        </>}
                  </div>
                )}
                <div className="at-ativ__rodape at-claude__acoes at-contas__fixo">
                  {noResend
                    ? <><Botao variante="secundario" onClick={() => setNoResend(false)}>← Voltar</Botao><Botao onClick={onContinuar} disabled={!!ligar && OBRIG.some((id) => !ligadas[id])}>Último passo →</Botao></>
                    : c.opcional
                    ? <><span className="at-ativ__txt">{TEXTO_OPCIONAL.nota}</span><Botao onClick={onContinuar}>Último passo →</Botao></>
                    : tudoLigado
                    ? <Botao className="at-contas__chama" onClick={onContinuar}>{rotuloFim}</Botao>
                    : <>
                        {/* Um só jeito de voltar: quando não há passo anterior que faça sentido, o botão sai para a obra. */}
                        {sairDaqui
                          ? <Botao variante="secundario" onClick={onVoltar}>← Voltar à obra</Botao>
                          : <Botao variante="secundario" onClick={voltar} disabled={conta === 0 && passo === 0}>← Voltar</Botao>}
                        {/* Só esta conta e volta sozinho: um botão apagado de "próxima" só confundiria. */}
                        {direto && mostrarLigar ? null : fim ? <Botao className={precisaLigar ? '' : 'at-contas__chama'} onClick={onContinuar} disabled={precisaLigar}>{rotuloFim}</Botao> : <Botao className={!alvoSite && !mostrarLigar ? 'at-contas__chama' : ''} onClick={() => void avancar()} disabled={mostrarLigar}>{mostrarLigar ? 'Próxima conta →' : passo === 0 && !navegador ? 'Abrir o site →' : ultimo ? 'Próxima conta →' : 'Fiz isso →'}</Botao>}
                      </>}
                </div>
              </div>
            </div>
            {noResend
              ? <div className={`at-contas__site${resendNoSite ? ' at-contas__site--aceso' : ''}`}><div className="at-nav">
                  <div className="at-nav__barra"><span className="at-nav__url"><Icone nome="cadeado" tamanho={13} /> resend.com</span></div>
                  <div ref={areaResend} className="at-nav__area at-contas__vazio" aria-label="Site do Resend"><span>O site do Resend abre aqui quando você tocar em <b>Criar e ligar o Resend</b>.</span></div>
                </div></div>
              : navegador && !c.opcional
                ? <div className={`at-contas__site${alvoSite ? ' at-contas__site--aceso' : ''}`}><NavegadorEmbutido navegador={navegador} conta={c.id} jaTem={!!feitas[c.id]} onPronta={prontaNoSite} onFora={ligar && mostrarLigar && ligEstado === 'esperando' && (c.id === 'github' || c.id === 'hosp') ? () => void ligar.siteFora(c.id as 'github' | 'hosp') : undefined} /></div>
                : c.opcional
                  ? <div className="at-contas__depois" role="note"><span className="at-contas__depois-ic" aria-hidden="true"><Icone nome="moeda" tamanho={40} /></span><b>Cobrar dos clientes fica para quando você quiser vender.</b><span>Nesse dia, o site do Stripe ou do Asaas abre aqui ao lado e o Atlas ensina clique por clique, como fez com as outras contas. O dinheiro cai sempre na sua conta.</span></div>
                  : p && <PreviaSite site={p.site} />}
          </div>
        </section>
      </div>
      {sobre && (() => {
        const x = LISTA.find((k) => k.id === sobre)!
        const nome = x.id === 'hosp' ? 'Vercel' : x.nome
        return (
          <div className="at-contas__gaveta-fundo" onClick={() => setSobre(null)}>
            <aside role="dialog" aria-modal="true" aria-label={`Sobre o ${nome}`} className="at-contas__gaveta" onClick={(e) => e.stopPropagation()}>
              <div className="at-contas__gaveta-cab">
                <span className="at-claude__rotulo">{x.papel.toUpperCase()} · {nome.toUpperCase()}</span>
                <button type="button" className="at-contas__gaveta-x" aria-label="Fechar a explicação" onClick={() => setSobre(null)}><Icone nome="x" tamanho={18} /></button>
              </div>
              <h2>{x.oque}</h2>
              <p>{x.porque}</p>
              <section><span className="at-claude__rotulo">PARA QUE O ATLAS USA</span><p>{x.usa}</p></section>
              <section><span className="at-claude__rotulo">QUANTO CUSTA</span><p>{x.custo}</p></section>
              <section><span className="at-claude__rotulo">A SUA SENHA</span><p>A conta é sua, em seu nome. O Atlas nunca vê a sua senha: ele só confere, neste computador, se a conta está ligada.</p></section>
              {x.id === c.id && !c.opcional && p && p.calma && <section><span className="at-claude__rotulo">ESTE PASSO</span><p>{p.calma}</p></section>}
            </aside>
          </div>
        )
      })()}
      {video && VIDEOS[c.id] && (
        <div className="at-claude__video-fundo" onClick={() => setVideo(false)}>
          <div role="dialog" aria-modal="true" aria-label={`Conta do ${c.id === 'hosp' ? 'Vercel' : c.nome} em vídeo`} className="at-claude__video" onClick={(e) => e.stopPropagation()}>
            <video src={VIDEOS[c.id]} controls autoPlay playsInline />
            <button type="button" className="at-claude__video-fechar" aria-label="Fechar o vídeo" onClick={() => setVideo(false)}><Icone nome="x" /></button>
          </div>
        </div>
      )}
    </div>
  )
}
