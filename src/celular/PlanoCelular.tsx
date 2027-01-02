// Luiz, 08/12/2026: "Plano e computadores" é uma tela do próprio app do celular (antes abria o site "Minha conta", sem
// voltar para o app). Subir vale na hora e cobra só a diferença no cartão de sempre; descer vale no fim do período pago, mostra
// o que deixa de ter e quais computadores param; os últimos pagamentos têm etiqueta colorida. No teste grátis: "Assine o
// Atlas", com o pagamento na página segura da Stripe (Apple Pay, cartão ou Pix). Protótipo: docs/prototipos/plano-no-celular.
import { RaioForca } from './ForcaCelular'
import { useCallback, useEffect, useState } from 'react'
import { Icone } from '../ui'
import { documentoBR, mascaraDocumento } from '../web/documento'
import { dinheiro, MENSAL, mensalNoAnual, oQueDeixaDeTer, PLANOS, TEXTOS_PLANOS, valorAnual, type Ciclo, type IdPlano } from '../web/planos'
import type { ContaPortal, PreviaTroca, ResultadoTroca } from '../web/portal-api'
import type { PixNoSite } from '../web/compra'
import { AJUDA_FORMA, FORMAS, NOME_FORMA, type FormaPagamento } from '../web/formas-pagamento'
import { VERSAO_TERMOS } from '../web/textos-legais'

export interface PontePlanoCelular {
  conta(): Promise<ContaPortal>
  previa(plano: IdPlano, ciclo: Ciclo): Promise<PreviaTroca>
  trocar(plano: IdPlano, ciclo: Ciclo, desligar: string[]): Promise<ResultadoTroca>
  desfazer(): Promise<void>
  /** Página de pagamento (trocar a forma ou pagar o que não passou). */
  formaPagamento(): Promise<string>
  /** Teste grátis: cria a assinatura pelo Asaas (16/12/2026). Pix: vem o copia e cola; boleto e cartão: a página de pagamento. */
  assinar(p: { plano: IdPlano; ciclo: Ciclo; forma: FormaPagamento; documento: string; versaoTermos: string }): Promise<{ url: string; pix?: PixNoSite }>
}

type Props = { ponte: PontePlanoCelular; onVoltar: () => void; abrirPagamento: (url: string) => void; /** Testes: de quanto em quanto confere se o pagamento caiu (ms). */ intervalo?: number }
/** O que está sendo pago à parte (Asaas): a diferença da subida ou a assinatura do teste grátis. */
type Pagando = { valor: number; url: string | null; copia: string | null; feito: (c: ContaPortal) => boolean; titulo: string; depois: Passo }
type Passo = { t: 'inicio' } | { t: 'assinar' } | { t: 'assinou' } | { t: 'escolher' } | { t: 'descer'; plano: IdPlano; ciclo: Ciclo; previa: Extract<PreviaTroca, { direcao: 'descer' }> } | { t: 'subiu'; plano: IdPlano }

const COMPUTADORES: Record<IdPlano, number> = { start: 1, team: 2, master: 4 }
const NOME = (p: IdPlano) => TEXTOS_PLANOS.pt.planos[p].nome
const dia = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit' }) : '')
const porCiclo = (c: Ciclo) => (c === 'anual' ? 'por ano' : 'por mês')
const ETIQUETA = { pago: ['Pago', 'cel-et--pago'], falhou: ['Não passou', 'cel-et--erro'], pendente: ['Aguardando', 'cel-et--espera'], estornado: ['Devolvido', 'cel-et--devolvido'] } as const
const erroDe = (e: unknown, padrao: string) => (e instanceof Error && e.message ? e.message : padrao)

function Topo({ titulo, onVoltar }: { titulo: string; onVoltar: () => void }) {
  return (
    <header className="cel-topo" style={{ justifyContent: 'flex-start' }}>
      <button type="button" className="cel-voltar" aria-label="Voltar" onClick={onVoltar}><Icone nome="chevron" /></button>
      <span className="cel-rotulo" style={{ flex: 1 }}>{titulo}</span>
      <RaioForca />
    </header>
  )
}

function Ciclos({ ciclo, onCiclo }: { ciclo: Ciclo; onCiclo: (c: Ciclo) => void }) {
  return (
    <div className="cel-pl-ciclo" role="group" aria-label="Mensal ou anual">
      <button type="button" aria-pressed={ciclo === 'mensal'} onClick={() => onCiclo('mensal')}>Mensal</button>
      <button type="button" aria-pressed={ciclo === 'anual'} onClick={() => onCiclo('anual')}>Anual −20%</button>
    </div>
  )
}

export type Cortesia = NonNullable<ContaPortal['licenca']['cortesia']>
/** Faltam 7 dias ou menos, ou já acabou: vira aviso (aqui e em Minhas obras). */
export const cortesiaAcabando = (c: Cortesia | null | undefined) => !!c && (c.vencida || c.dias <= 7)
export const fraseCortesia = (c: Cortesia) => (c.vencida ? 'Sua cortesia acabou.' : c.dias === 0 ? 'Sua cortesia acaba hoje.' : c.dias === 1 ? 'Sua cortesia acaba amanhã.' : `Sua cortesia acaba em ${c.dias} dias.`)
const diaInteiro = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' }) : '')

/** Luiz (28/12/2026 21h27): "Por essa tela o usuário consegue contratar o plano?" A cortesia via um preço que não paga e nenhum botão. */
function CartaoCortesia({ c, onAssinar }: { c: Cortesia; onAssinar: () => void }) {
  const perto = cortesiaAcabando(c)
  return (
    <>
      {perto && (
        <div className={c.vencida ? 'cel-pl-erro' : 'cel-pl-pendente'} role={c.vencida ? 'alert' : 'status'}>
          <b style={{ display: 'block' }}>{fraseCortesia(c)}</b>
          <span>{c.vencida ? 'Suas obras e seus sistemas continuam seus. Assine para voltar a construir.' : 'Assine até lá para o Atlas não parar. Suas obras ficam guardadas.'}</span>
        </div>
      )}
      <div className="cel-cartao" role="region" aria-label="Cortesia">
        <div className="cel-pl-linha">
          <span className="cel-bolinha"><Icone nome="presente" /></span>
          <span style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
            <span className="cel-forte">Cortesia</span>
            {!c.vencida && <span className="cel-sub">Você não paga nada</span>}
            {c.ate && <span className="cel-sub">{c.vencida ? `Acabou em ${diaInteiro(c.ate)}` : `Vale até ${diaInteiro(c.ate)}`}</span>}
          </span>
        </div>
        <button type="button" className={`cel-botao${perto ? '' : ' cel-botao--sec'}`} onClick={onAssinar}>{c.vencida ? 'Assinar e continuar' : 'Assinar um plano'}</button>
        <span className="cel-sub">{c.vencida ? 'O Atlas volta assim que o pagamento é confirmado.' : 'Não precisa assinar antes de acabar. Se assinar antes, o plano começa na hora do pagamento.'}</span>
      </div>
    </>
  )
}

/** Luiz (28/12/2026 21h37): "Coloca o destaque do valor mensal ao invés do destaque para o anual." O total do ano fica escrito embaixo. */
function Preco({ p, ciclo }: { p: IdPlano; ciclo: Ciclo }) {
  return (
    <span className="cel-pl-precos">
      <span className="cel-pl-preco">{dinheiro(ciclo === 'anual' ? mensalNoAnual(p) : MENSAL[p])}</span>
      <span className="cel-sub">por mês</span>
      {ciclo === 'anual' && <span className="cel-sub">{dinheiro(valorAnual(p))} por ano</span>}
    </span>
  )
}

export function PlanoCelular({ ponte, onVoltar, abrirPagamento, intervalo = 4000 }: Props) {
  const [c, setC] = useState<ContaPortal | null>(null)
  const [erro, setErro] = useState('')
  const [passo, setPasso] = useState<Passo>({ t: 'inicio' })
  const [aviso, setAviso] = useState('')
  const ler = useCallback(() => ponte.conta().then((x) => { setC(x); setErro(''); return x }, (e) => { setErro(erroDe(e, 'Não consegui abrir a sua conta agora. Confira a internet e tente de novo.')); return null }), [ponte])
  useEffect(() => { void ler() }, [ler])
  // Pagamento à parte (Asaas): confere a conta de tempos em tempos e segue quando ele cai.
  const [pagando, setPagando] = useState<Pagando | null>(null)
  useEffect(() => {
    if (!pagando) return
    const t = setInterval(() => {
      void ler().then((x) => { if (x && pagando.feito(x)) { setPasso(pagando.depois); setPagando(null) } })
    }, intervalo)
    return () => clearInterval(t)
  }, [pagando, ler, intervalo])

  const pagar = async () => {
    try { abrirPagamento(await ponte.formaPagamento()) } catch (e) { setErro(erroDe(e, 'Não consegui abrir a página de pagamento. Tente de novo em instantes.')) }
  }

  if (!c) {
    return (
      <main className="cel cel-plano">
        <Topo titulo="Conta" onVoltar={onVoltar} />
        <div className="cel-corpo">{erro ? <p className="cel-sub" role="alert">{erro}</p> : <p className="cel-sub">Lendo a sua conta…</p>}</div>
      </main>
    )
  }
  if (pagando) return <PagarCelular p={pagando} abrirPagamento={abrirPagamento} onVoltar={() => setPagando(null)} />
  if (passo.t === 'assinou') {
    return (
      <main className="cel cel-plano">
        <Topo titulo="Conta" onVoltar={() => setPasso({ t: 'inicio' })} />
        <div className="cel-corpo">
          <div className="cel-pl-feito">
            <span className="cel-bolinha cel-bolinha--lima" style={{ width: 72, height: 72, borderRadius: 36 }}><Icone nome="check" /></span>
            <h1 className="cel-titulo">Pronto: você assinou o Atlas</h1>
            <p className="cel-texto">Já vale no computador. O recibo foi para o seu e-mail.</p>
          </div>
          <button type="button" className="cel-botao" style={{ marginTop: 'auto' }} onClick={onVoltar}>Voltar para as obras</button>
        </div>
      </main>
    )
  }
  const cort = c.licenca.cortesia
  if (c.licenca.teste_gratis || (cort && passo.t === 'assinar')) {
    return <Assinar ponte={ponte} teste={!!c.licenca.teste_gratis} onVoltar={cort ? () => setPasso({ t: 'inicio' }) : onVoltar} abrirPagamento={abrirPagamento}
      onPix={(pix, url) => setPagando({ valor: pix.valor, url, copia: pix.copia, titulo: 'Pague com Pix', feito: (x) => !x.licenca.teste_gratis && !x.licenca.cortesia, depois: { t: 'assinou' } })} />
  }
  if (passo.t === 'escolher' && c.plano) {
    return <Escolher conta={c} ponte={ponte} onVoltar={() => setPasso({ t: 'inicio' })}
      onSubiu={(plano) => { setPasso({ t: 'subiu', plano }); void ler() }}
      onPagar={(plano, ciclo, info) => setPagando({ valor: info.valor, url: info.url, copia: info.pix?.copia ?? null, titulo: 'Pague a diferença', feito: (x) => x.plano?.plano === plano && x.plano?.ciclo === ciclo, depois: { t: 'subiu', plano } })}
      onDescer={(plano, ciclo, previa) => setPasso({ t: 'descer', plano, ciclo, previa })} />
  }
  if (passo.t === 'descer' && c.plano) {
    return <Descer conta={c} ponte={ponte} plano={passo.plano} ciclo={passo.ciclo} previa={passo.previa} onVoltar={() => setPasso({ t: 'escolher' })}
      onMarcado={() => { setAviso(`Pronto: em ${dia(passo.previa.muda_em)} o plano muda para o ${NOME(passo.plano)}. Mandamos um e-mail com a mudança.`); setPasso({ t: 'inicio' }); void ler() }} />
  }
  if (passo.t === 'subiu') {
    return (
      <main className="cel cel-plano">
        <Topo titulo="Conta" onVoltar={() => setPasso({ t: 'inicio' })} />
        <div className="cel-corpo">
          <div className="cel-pl-feito">
            <span className="cel-bolinha cel-bolinha--lima" style={{ width: 72, height: 72, borderRadius: 36 }}><Icone nome="check" /></span>
            <h1 className="cel-titulo">Agora você está no {NOME(passo.plano)}</h1>
            <p className="cel-texto">Já vale no computador. O recibo foi para o seu e-mail.</p>
          </div>
          <button type="button" className="cel-botao" style={{ marginTop: 'auto' }} onClick={onVoltar}>Voltar para as obras</button>
        </div>
      </main>
    )
  }

  const p = c.plano
  const recentes = c.pagamentos.slice(0, 6)
  const naoPassou = c.licenca.status === 'atrasada' || recentes[0]?.status === 'falhou'
  const falhou = recentes.find((x) => x.status === 'falhou')
  const lista = c.computadores ?? (c.computador ? [{ id: 'a', ativado_em: c.computador.ativado_em }] : [])
  const desfazer = async () => {
    setErro('')
    try { await ponte.desfazer(); setAviso(''); await ler() } catch (e) { setErro(erroDe(e, 'Não consegui manter o plano agora. Tente de novo.')) }
  }
  return (
    <main className="cel cel-plano">
      <Topo titulo="Conta" onVoltar={onVoltar} />
      <div className="cel-corpo">
        <h1 className="cel-titulo">Plano e computadores</h1>
        {naoPassou && (
          <div className="cel-pl-erro" role="alert">
            <b>{falhou?.data ? `O pagamento de ${dia(falhou.data)} não passou.` : 'O último pagamento não passou.'}</b>
            <span>O banco recusou o cartão. Pague agora para o Atlas não parar.</span>
            <button type="button" className="cel-botao cel-pl-erro__botao" onClick={() => void pagar()}>Pagar agora{falhou ? ` · ${dinheiro(falhou.valor)}` : ''}</button>
          </div>
        )}
        {aviso && <p className="cel-sub" role="status">{aviso}</p>}
        {cort && <CartaoCortesia c={cort} onAssinar={() => setPasso({ t: 'assinar' })} />}
        {p && !cort && (
          <div className="cel-cartao">
            <div className="cel-pl-linha">
              <span className="cel-bolinha"><Icone nome="brilho" /></span>
              <span style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
                <span className="cel-forte">Plano {NOME(p.plano)} · {p.ciclo}</span>
                <span className="cel-sub">{dinheiro(p.valor)} {porCiclo(p.ciclo)}</span>
              </span>
            </div>
            {p.pendente && (
              <div className="cel-pl-pendente">
                Em <b>{dia(p.pendente.em)}</b> muda para o <b>{NOME(p.pendente.plano)}</b> ({dinheiro(p.pendente.ciclo === 'anual' ? valorAnual(p.pendente.plano) : MENSAL[p.pendente.plano])} {porCiclo(p.pendente.ciclo)}).
                {p.pendente.desligar > 0 && ` Nesse dia, ${p.pendente.desligar === 1 ? '1 computador para' : `${p.pendente.desligar} computadores param`}.`}
              </div>
            )}
            <div className="cel-pl-botoes">
              {p.pendente && <button type="button" className="cel-botao cel-botao--sec" onClick={() => void desfazer()}>Manter o {NOME(p.plano)}</button>}
              {p.pode_trocar && <button type="button" className="cel-botao" onClick={() => { setAviso(''); setPasso({ t: 'escolher' }) }}>Trocar de plano</button>}
            </div>
          </div>
        )}
        <div className="cel-cartao cel-pl-pcs">
          <div className="cel-pl-linha" style={{ justifyContent: 'space-between' }}>
            <span className="cel-forte" style={{ fontSize: 15 }}><span className="cel-ponto" style={{ marginRight: 8 }} />{lista.length === 1 ? '1 computador ligado' : `${lista.length} computadores ligados`}</span>
            <span className="cel-sub">{lista.length} de {p?.computadores ?? 1}</span>
          </div>
          {lista.length > 1 && lista.map((x, i) => <span key={x.id} className="cel-sub">Computador {i + 1} · ligado em {dia(x.ativado_em)}</span>)}
        </div>
        <div className="cel-pl-linha" style={{ justifyContent: 'space-between' }}><span className="cel-rotulo">Pagamentos</span>{(recentes.length > 0 || !!c.licenca.proxima_cobranca_em) && <span className="cel-sub" style={{ fontSize: 12 }}>a próxima e os últimos 6</span>}</div>
        <ul className="cel-cartao cel-pl-pagamentos" aria-label="Pagamentos">
          {c.licenca.proxima_cobranca_em && !c.licenca.mensalidade_encerra_em && (
            <li><span className="cel-pl-data">{dia(c.licenca.proxima_cobranca_em)}</span><span className="cel-pl-desc">{p ? NOME(p.pendente?.plano ?? p.plano) : 'Mensalidade'}</span><span className="cel-pl-valor">{dinheiro(p?.pendente ? (p.pendente.ciclo === 'anual' ? valorAnual(p.pendente.plano) : MENSAL[p.pendente.plano]) : p?.valor ?? c.licenca.mensalidade_valor)}</span><span className="cel-et cel-et--proxima">Próxima</span></li>
          )}
          {recentes.map((x, i) => (
            <li key={i}><span className="cel-pl-data">{dia(x.data) || '—'}</span><span className="cel-pl-desc">{x.descricao}</span><span className="cel-pl-valor">{dinheiro(x.valor)}</span><span className={`cel-et ${ETIQUETA[x.status][1]}`}>{ETIQUETA[x.status][0]}</span></li>
          ))}
          {recentes.length === 0 && !c.licenca.proxima_cobranca_em && <li className="cel-sub cel-pl-vazio">Ainda não há pagamentos por aqui.</li>}
        </ul>
        {erro && <p className="cel-sub" role="alert">{erro}</p>}
        <div className="cel-pl-linha" style={{ justifyContent: 'space-between', marginTop: 'auto' }}>
          {c.licenca.pode_mudar_pagamento ? <button type="button" className="cel-pl-link" onClick={() => void pagar()}>Trocar o cartão</button> : <span />}
          {(c.licenca.pode_cancelar_mensalidade || c.licenca.pode_cancelar_compra) && <a className="cel-pl-link cel-pl-link--mudo" href="/conta" target="_blank" rel="noopener">Cancelar a assinatura</a>}
        </div>
      </div>
    </main>
  )
}

function Escolher({ conta, ponte, onVoltar, onSubiu, onPagar, onDescer }: { conta: ContaPortal; ponte: PontePlanoCelular; onVoltar: () => void; onSubiu: (p: IdPlano) => void; onPagar: (p: IdPlano, c: Ciclo, info: NonNullable<ResultadoTroca['pagar']>) => void; onDescer: (p: IdPlano, c: Ciclo, previa: Extract<PreviaTroca, { direcao: 'descer' }>) => void }) {
  const hoje = conta.plano!
  const [ciclo, setCiclo] = useState<Ciclo>(hoje.ciclo)
  const [plano, setPlano] = useState<IdPlano | null>(null)
  const [previa, setPrevia] = useState<PreviaTroca | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState('')
  const escolher = async (p: IdPlano, c: Ciclo) => {
    setPlano(p); setPrevia(null); setErro('')
    if (p === hoje.plano && c === hoje.ciclo) return
    try { setPrevia(await ponte.previa(p, c)) } catch (e) { setErro(erroDe(e, 'Não consegui calcular a troca agora. Tente de novo.')) }
  }
  const subir = async () => {
    if (!plano) return
    setOcupado(true); setErro('')
    try {
      const r = await ponte.trocar(plano, ciclo, [])
      if (r.aguardando_pagamento && r.pagar) onPagar(plano, ciclo, r.pagar)
      else onSubiu(plano)
    } catch (e) { setErro(erroDe(e, 'O pagamento da diferença não passou. Nada mudou no seu plano. Confira o cartão e tente de novo.')) } finally { setOcupado(false) }
  }
  return (
    <main className="cel cel-plano">
      <Topo titulo="Plano e computadores" onVoltar={onVoltar} />
      <div className="cel-corpo">
        <h1 className="cel-titulo">Escolha o plano</h1>
        <Ciclos ciclo={ciclo} onCiclo={(c) => { setCiclo(c); if (plano) void escolher(plano, c) }} />
        <div role="radiogroup" aria-label="Plano" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {PLANOS.map((p) => {
            const atual = p === hoje.plano && ciclo === hoje.ciclo
            return (
              <button key={p} type="button" role="radio" aria-checked={plano === p} disabled={atual} className={`cel-cartao cel-pl-plano${plano === p ? ' cel-pl-plano--sel' : ''}`} onClick={() => void escolher(p, ciclo)}>
                <span style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0, textAlign: 'left' }}>
                  <span className="cel-forte">{NOME(p)}{atual && <span className="cel-selo cel-pl-selo">seu plano</span>}</span>
                  <span className="cel-sub">{TEXTOS_PLANOS.pt.planos[p].resumo}</span>
                </span>
                <Preco p={p} ciclo={ciclo} />
              </button>
            )
          })}
        </div>
        {previa?.direcao === 'subir' && previa.pagar_por === 'pagina' && (
          <p className="cel-pl-nota">{previa.cobra_agora ? <>Você paga agora só a diferença dos dias que faltam: <b>{dinheiro(previa.cobra_agora)}</b>, por Pix, boleto ou cartão. O plano muda assim que o pagamento cair.</> : 'A diferença dos dias que faltam é pequena: não cobramos nada hoje.'} Depois, {dinheiro(previa.valor)} {porCiclo(ciclo)}.</p>
        )}
        {previa?.direcao === 'subir' && previa.pagar_por !== 'pagina' && (
          <p className="cel-pl-nota">Subir vale na hora. {previa.cobra_agora !== null ? <>Hoje você paga só a diferença dos dias que faltam: <b>{dinheiro(previa.cobra_agora)}</b>, no cartão de sempre.</> : 'A diferença dos dias que faltam vai no cartão de sempre.'} Depois, {dinheiro(previa.valor)} {porCiclo(ciclo)}.</p>
        )}
        {previa?.direcao === 'descer' && (
          <p className="cel-pl-nota">Descer não cobra nada hoje. Você segue no {NOME(hoje.plano)} até <b>{dia(previa.muda_em)}</b>, o fim do período já pago. Depois, {dinheiro(previa.valor)} {porCiclo(ciclo)}.</p>
        )}
        {erro && <p className="cel-sub" role="alert">{erro}</p>}
        <div style={{ marginTop: 'auto', display: 'flex', flexDirection: 'column', gap: 8 }}>
          {previa?.direcao === 'subir' && plano && <button type="button" className="cel-botao" disabled={ocupado} onClick={() => void subir()}>{ocupado ? 'Um instante…' : `Subir para o ${NOME(plano)}${previa.cobra_agora ? ` · ${dinheiro(previa.cobra_agora)}` : ''}`}</button>}
          {previa?.direcao === 'descer' && plano && <button type="button" className="cel-botao" onClick={() => onDescer(plano, ciclo, previa)}>Ver o que muda</button>}
          <span className="cel-sub" style={{ textAlign: 'center', fontSize: 12.5, justifyContent: 'center' }}>Sem fidelidade. Subir vale na hora; descer vale no fim do período já pago.</span>
        </div>
      </div>
    </main>
  )
}

function Descer({ conta, ponte, plano, ciclo, previa, onVoltar, onMarcado }: { conta: ContaPortal; ponte: PontePlanoCelular; plano: IdPlano; ciclo: Ciclo; previa: Extract<PreviaTroca, { direcao: 'descer' }>; onVoltar: () => void; onMarcado: () => void }) {
  const hoje = conta.plano!
  const [desligar, setDesligar] = useState<string[]>([])
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState('')
  const perde = oQueDeixaDeTer(hoje.plano, plano)
  const lista = conta.computadores ?? []
  const precisa = previa.desligar_quantos
  const falta = Math.max(0, precisa - desligar.length)
  const marcar = (id: string) => setDesligar((d) => (d.includes(id) ? d.filter((x) => x !== id) : d.length >= precisa ? d : [...d, id]))
  const confirmar = async () => {
    setOcupado(true); setErro('')
    try { await ponte.trocar(plano, ciclo, desligar); onMarcado() } catch (e) { setErro(erroDe(e, 'Não consegui marcar a mudança agora. Nada mudou. Tente de novo.')) } finally { setOcupado(false) }
  }
  return (
    <main className="cel cel-plano">
      <Topo titulo="Escolha o plano" onVoltar={onVoltar} />
      <div className="cel-corpo">
        <h1 className="cel-titulo" style={{ fontSize: 23 }}>Mudar para o {NOME(plano)} em {dia(previa.muda_em)}</h1>
        {perde.length > 0 && <>
          <span className="cel-rotulo">O que deixa de ter</span>
          <ul className="cel-cartao cel-pl-perde" aria-label="O que deixa de ter">{perde.map((x) => <li key={x}>{x}</li>)}</ul>
        </>}
        <p className="cel-pl-nota">Nada é apagado. As obras continuam suas, no seu GitHub, e o que já está no ar segue no ar. Os apps prontos que você pegou continuam seus.</p>
        {precisa > 0 && (
          <fieldset className="cel-cartao cel-pl-desligar">
            <legend className="cel-rotulo">O {NOME(plano)} usa até {COMPUTADORES[plano] === 1 ? '1 computador' : `${COMPUTADORES[plano]} computadores`}. Escolha {precisa === 1 ? 'qual para' : `quais ${precisa} param`} em {dia(previa.muda_em)}</legend>
            {lista.map((x, i) => (
              <label key={x.id} className="cel-pl-marca">
                <input type="checkbox" checked={desligar.includes(x.id)} onChange={() => marcar(x.id)} disabled={!desligar.includes(x.id) && desligar.length >= precisa} />
                <span>Computador {i + 1} · ligado em {dia(x.ativado_em)}</span>
              </label>
            ))}
          </fieldset>
        )}
        {erro && <p className="cel-sub" role="alert">{erro}</p>}
        <div style={{ marginTop: 'auto', display: 'flex', flexDirection: 'column', gap: 8 }}>
          <button type="button" className="cel-botao" disabled={ocupado || falta > 0} onClick={() => void confirmar()}>{ocupado ? 'Um instante…' : `Confirmar a mudança em ${dia(previa.muda_em)}`}</button>
          {falta > 0 && <span className="cel-sub" style={{ justifyContent: 'center' }}>Falta escolher {falta === 1 ? '1 computador' : `${falta} computadores`}.</span>}
          <button type="button" className="cel-pl-link cel-pl-link--mudo" style={{ alignSelf: 'center' }} onClick={onVoltar}>Agora não</button>
        </div>
      </div>
    </main>
  )
}

function Assinar({ ponte, teste, onVoltar, abrirPagamento, onPix }: { ponte: PontePlanoCelular; teste: boolean; onVoltar: () => void; abrirPagamento: (url: string) => void; onPix: (pix: PixNoSite, url: string) => void }) {
  const [ciclo, setCiclo] = useState<Ciclo>('anual')
  const [forma, setForma] = useState<FormaPagamento>('pix')
  const [plano, setPlano] = useState<IdPlano>('team')
  const [documento, setDocumento] = useState('')
  const [aceito, setAceito] = useState(false)
  const [indo, setIndo] = useState(false)
  const [erro, setErro] = useState('')
  const valor = (p: IdPlano) => (ciclo === 'anual' ? valorAnual(p) : MENSAL[p])
  const pronto = aceito && !!documentoBR(documento)
  const ir = async () => {
    if (!pronto) return
    setIndo(true); setErro('')
    try {
      const r = await ponte.assinar({ plano, ciclo, forma, documento, versaoTermos: VERSAO_TERMOS })
      if (forma === 'pix' && r.pix) onPix(r.pix, r.url)
      else abrirPagamento(r.url)
    } catch (e) { setErro(erroDe(e, 'Não consegui abrir o pagamento agora. Nada foi cobrado. Tente de novo.')) } finally { setIndo(false) }
  }
  return (
    <main className="cel cel-plano">
      <Topo titulo="Conta" onVoltar={onVoltar} />
      <div className="cel-corpo">
        <h1 className="cel-titulo">Assine o Atlas</h1>
        <p className="cel-texto" style={{ fontSize: 14 }}>{teste ? 'Você está no teste grátis. Assine aqui mesmo, sem abrir o computador. O que você já fez continua seu.' : 'Assine aqui mesmo, sem abrir o computador. O que você já fez continua seu.'}</p>
        <Ciclos ciclo={ciclo} onCiclo={setCiclo} />
        <div role="radiogroup" aria-label="Plano" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {PLANOS.map((p) => (
            <button key={p} type="button" role="radio" aria-checked={plano === p} className={`cel-cartao cel-pl-plano${plano === p ? ' cel-pl-plano--sel' : ''}`} onClick={() => setPlano(p)}>
              <span style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0, textAlign: 'left' }}>
                <span className="cel-forte">{NOME(p)}{TEXTOS_PLANOS.pt.planos[p].destaque && <span className="cel-selo cel-pl-selo">{TEXTOS_PLANOS.pt.planos[p].destaque}</span>}</span>
                <span className="cel-sub">{TEXTOS_PLANOS.pt.planos[p].resumo}</span>
              </span>
              <Preco p={p} ciclo={ciclo} />
            </button>
          ))}
        </div>
        <div className="cel-pl-formas" role="group" aria-label="Como você quer pagar?">
          {FORMAS.map((f) => (
            <button key={f} type="button" className="cel-cartao cel-pl-forma" aria-pressed={forma === f} onClick={() => setForma(f)}>
              <span className="cel-forte">{NOME_FORMA[f]}</span>
              <span className="cel-sub">{f === 'cartao' && ciclo === 'anual' ? 'À vista, no cartão' : AJUDA_FORMA[f](ciclo)}</span>
            </button>
          ))}
        </div>
        <label className="cel-pl-campo">
          <span className="cel-rotulo">CPF ou CNPJ de quem compra</span>
          <input inputMode="numeric" autoComplete="off" value={documento} placeholder="000.000.000-00" onChange={(e) => setDocumento(mascaraDocumento(e.target.value))} />
          <span className="cel-sub" style={{ fontSize: 12 }}>Vai na nota da compra.</span>
        </label>
        <label className="cel-pl-marca">
          <input type="checkbox" checked={aceito} onChange={(e) => setAceito(e.target.checked)} />
          <span>Li e aceito a <a href="/privacidade" target="_blank" rel="noopener">Política de Privacidade</a> e os <a href="/termos" target="_blank" rel="noopener">Termos de Uso</a>.</span>
        </label>
        {erro && <p className="cel-sub" role="alert">{erro}</p>}
        <div style={{ marginTop: 'auto', display: 'flex', flexDirection: 'column', gap: 8 }}>
          <button type="button" className="cel-botao" disabled={!pronto || indo} onClick={() => void ir()}>{indo ? 'Abrindo o pagamento…' : `Assinar o ${NOME(plano)} ${ciclo}`}</button>
          <span className="cel-sub" style={{ textAlign: 'center', justifyContent: 'center' }}><b>{ciclo === 'anual' ? `Você paga ${dinheiro(valor(plano))} agora e usa por 1 ano.` : `Você paga ${dinheiro(valor(plano))} agora e a cada mês.`}</b></span>
          <span className="cel-sub" style={{ textAlign: 'center', fontSize: 12.5, justifyContent: 'center' }}>{forma === 'pix' ? 'O código do Pix aparece aqui mesmo.' : forma === 'boleto' ? 'O boleto abre numa página segura; libera em até 3 dias úteis.' : 'O cartão é digitado numa página segura.'} 7 dias para desistir e receber tudo de volta.</span>
        </div>
      </div>
    </main>
  )
}

/** Pagamento à parte pelo Asaas (16/12/2026): Pix copia e cola aqui mesmo; boleto e cartão na página de pagamento. */
function PagarCelular({ p, abrirPagamento, onVoltar }: { p: Pagando; abrirPagamento: (url: string) => void; onVoltar: () => void }) {
  const [copiado, setCopiado] = useState(false)
  const copiar = async () => { if (!p.copia) return; try { await navigator.clipboard.writeText(p.copia); setCopiado(true) } catch { setCopiado(false) } }
  return (
    <main className="cel cel-plano">
      <Topo titulo="Conta" onVoltar={onVoltar} />
      <div className="cel-corpo">
        <h1 className="cel-titulo">{p.titulo}</h1>
        <p className="cel-pl-preco" style={{ fontSize: 28 }}>{dinheiro(p.valor)}</p>
        <p className="cel-sub">Para SBL Engenharia (Atlas) · CNPJ 70.456.520/0001-99</p>
        {p.copia && (
          <div className="cel-cartao cel-pl-pix">
            <span className="cel-rotulo">Pix copia e cola</span>
            <code className="cel-pl-pix-codigo">{p.copia}</code>
            <button type="button" className="cel-botao" aria-label="Copiar o código do Pix" onClick={() => void copiar()}>{copiado ? 'Copiado' : 'Copiar o código'}</button>
            <span className="cel-sub" style={{ fontSize: 12.5 }}>Abra o app do seu banco, escolha Pix copia e cola e cole o código.</span>
          </div>
        )}
        <p className="cel-sub" role="status">Esperando o pagamento cair… Esta tela atualiza sozinha.</p>
        <div style={{ marginTop: 'auto', display: 'flex', flexDirection: 'column', gap: 8 }}>
          {p.url && <button type="button" className={p.copia ? 'cel-pl-link' : 'cel-botao'} onClick={() => abrirPagamento(p.url as string)}>{p.copia ? 'Prefiro boleto ou cartão' : 'Abrir a página de pagamento'}</button>}
          <button type="button" className="cel-pl-link cel-pl-link--mudo" style={{ alignSelf: 'center' }} onClick={onVoltar}>Fechar</button>
        </div>
      </div>
    </main>
  )
}
