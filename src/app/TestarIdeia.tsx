// Aba "Testar a ideia", com a mesma cara do protótipo aprovado (TI1TestarIdeia, Luiz em 28/11/2026): os testes salvos e a
// comparação, "Quem vai testar" (o público tirado do briefing, quantas pessoas e as 8 diferenças), a simulação ao vivo
// (Praça/Rede) e o relatório. São agentes de IA, não pessoas reais: um termômetro.
import { useCallback, useContext, useEffect, useState } from 'react'
import { ContextoPlanoAtlas, LIMITES, NOME_PLANO, planoParaTestar } from './plano-atlas'
import { CampoFalado } from '../ui'
import { textoDaTrava } from './explicar-trava'
import { MINUTOS, type AgenteNaCena, type CenaTeste, type PonteTestar, type Quantidade, type RelatorioTeste, type ResumoTeste } from './ponte-testar'
import { PracaTeste, type FasePraca } from './PracaTeste'
import { RelatorioTesteView } from './RelatorioTesteView'
import { AVISO_IA, compararTemas } from './testar-ideia-util'
import './testar-ideia.css'
import { localDaTela, fusoDaTela } from '../i18n/formato'

type Tela = { t: 'lista' } | { t: 'novo'; mesmosDe: number | null } | { t: 'teste'; n: number; direto: boolean; entrevistar?: boolean }
interface Props {
  pasta: string; nome: string; ponte: PonteTestar
  /** Versão atual do protótipo ("v3"), guardada no teste para a comparação. */
  lerVersao?: () => Promise<string | null>
  revisarPrototipo?: (pedido: string) => Promise<number>
  onVerPrototipo?: () => void
  /** "Construir assim mesmo": vai para a obra sem mexer no protótipo. */
  onConstruir?: () => void
  /** Onde o dono aprova a versão nova do protótipo (no celular: "no Atlas do computador, na aba Protótipo"). */
  ondeAprovar?: string
  /** No celular: o computador está desligado ou com o Atlas fechado. O teste só anda no computador, então a tela diz que parou. */
  parado?: boolean
  /** Luiz, 18/12/2026 19h33: "novo" = veio do ícone Testar a ideia do protótipo; abre direto em Quem vai testar. */
  inicio?: 'novo'
}

const pct = (x: number) => `${x}%`
const quando = (iso: string) => {
  const d = new Date(iso)
  if (isNaN(d.getTime())) return ''
  const dia = (x: Date) => x.toLocaleDateString(localDaTela(), { timeZone: fusoDaTela() })
  const hora = d.toLocaleTimeString(localDaTela(), { timeZone: fusoDaTela(), hour: '2-digit', minute: '2-digit' })
  return dia(d) === dia(new Date()) ? `hoje, ${hora}` : `${d.toLocaleDateString(localDaTela(), { timeZone: fusoDaTela(), day: '2-digit', month: '2-digit' })}, ${hora}`
}
const mil = (n: number) => n.toLocaleString(localDaTela())

export function TestarIdeia({ pasta, nome, ponte, lerVersao, revisarPrototipo, onVerPrototipo, onConstruir, ondeAprovar, parado, inicio }: Props) {
  const [testes, setTestes] = useState<ResumoTeste[] | null>(null)
  const [tela, setTela] = useState<Tela>(inicio === 'novo' ? { t: 'novo', mesmosDe: null } : { t: 'lista' })
  const [erro, setErro] = useState<string | null>(null)

  const ler = useCallback(() => ponte.listar(pasta).then(setTestes, () => setTestes([])), [ponte, pasta])
  useEffect(() => { void ler() }, [ler])

  const voltar = () => { void ler(); setErro(null); setTela({ t: 'lista' }) }
  let corpo: React.ReactNode
  if (!testes) corpo = <p className="ti-nota">Lendo os seus testes…</p>
  else if (tela.t === 'novo') {
    corpo = <NovoTeste pasta={pasta} nome={nome} ponte={ponte} anterior={testes.find((t) => t.estado === 'pronto') ?? null} mesmosDe={tela.mesmosDe} erro={erro} onVoltar={voltar}
      onComecar={(quantidade, mesmosDe, publico) => {
        setErro(null)
        ;(lerVersao ? lerVersao().catch(() => null) : Promise.resolve(null))
          .then((versao) => ponte.iniciar(pasta, { quantidade, mesmosDe, versao, ...(publico ? { publico } : {}) }))
          .then(({ n }) => { void ler(); setTela({ t: 'teste', n, direto: false }) }, (e) => setErro(textoDaTrava(e, 'Começar o teste')))
      }} />
  } else if (tela.t === 'teste') {
    corpo = <TesteAberto key={tela.n} pasta={pasta} nome={nome} ponte={ponte} n={tela.n} direto={tela.direto} entrevistar={tela.entrevistar} revisarPrototipo={revisarPrototipo} onVerPrototipo={onVerPrototipo} onConstruir={onConstruir} ondeAprovar={ondeAprovar} parado={parado} onVoltar={voltar} onDeNovo={(n) => setTela({ t: 'novo', mesmosDe: n })} />
  } else if (!testes.length) corpo = <Convite nome={nome} onTestar={() => setTela({ t: 'novo', mesmosDe: null })} onConstruir={onConstruir} />
  else corpo = <ListaDeTestes pasta={pasta} ponte={ponte} testes={testes} onNovo={() => setTela({ t: 'novo', mesmosDe: null })} onAbrir={(n, entrevistar) => setTela({ t: 'teste', n, direto: true, entrevistar })} onDeNovo={(n) => setTela({ t: 'novo', mesmosDe: n })} />
  return <div className="ti">{corpo}</div>
}

function Topo({ nome, extra, titulo, onVoltar }: { nome: string; extra?: string; titulo: string; onVoltar: () => void }) {
  return <div className="ti-topo"><small><button type="button" onClick={onVoltar}>← {nome.toUpperCase()} · TESTAR A IDEIA</button>{extra ? ` · ${extra}` : ''}</small><h1>{titulo}</h1></div>
}

function Convite({ nome, onTestar, onConstruir }: { nome: string; onTestar: () => void; onConstruir?: () => void }) {
  return (
    <div className="ti-card ti-indica">
      <span className="ti-r ti-rl">O ATLAS SUGERE · ANTES DE CONSTRUIR</span>
      <b>Quer ver como 500 clientes reagem ao {nome}?</b>
      <span style={{ fontSize: 14, color: 'var(--mute)', lineHeight: 1.5 }}>O Atlas cria 500 pessoas diferentes, do jeito do seu público, mostra as telas para cada uma e conta o que elas acharam: o que agradou, o que incomodou e quanto pagariam. Você ajusta o protótipo antes de gastar tempo construindo.</span>
      <div className="ti-tags"><span className="ti-tag">≈ 25 MIN</span><span className="ti-tag">USA A SUA COTA DO CLAUDE</span><span className="ti-tag">PODE FECHAR O ATLAS</span></div>
      <div className="ti-acoes">{onConstruir && <button type="button" className="ti-bt" onClick={onConstruir}>Construir direto</button>}<button type="button" className="ti-bt lime" onClick={onTestar}>Testar a ideia →</button></div>
      <span className="ti-nota">{AVISO_IA} Dá para testar a qualquer momento nesta aba.</span>
    </div>
  )
}

const EIXOS: [string, string][] = [
  ['Idade e família', 'de 18 a 74 anos'], ['Cidade', 'capital, interior, periferia'], ['Trabalho', 'as profissões do seu público'], ['Tamanho do negócio', 'do pequeno ao grande'],
  ['Dinheiro', 'quanto pode gastar por mês'], ['Celular', 'do que usa tudo ao que quase não usa'], ['Hoje', 'o que usa no lugar do seu sistema'], ['Jeito', 'animado, desconfiado, apressado, detalhista'],
]
interface Chip { tipo: string; texto: string }

function NovoTeste({ pasta, nome, ponte, anterior, mesmosDe, erro, onVoltar, onComecar }: { pasta: string; nome: string; ponte: PonteTestar; anterior: ResumoTeste | null; mesmosDe: number | null; erro: string | null; onVoltar: () => void; onComecar: (q: Quantidade, mesmosDe: number | null, publico: string[] | null) => void }) {
  // Planos (28/11/2026): Start até 100 pessoas, Team até 500, Master até 1.000.
  const plano = useContext(ContextoPlanoAtlas)
  const limite = LIMITES[plano].testar
  const [q, setQ] = useState<Quantidade>(Math.min(500, limite) as Quantidade)
  const [mesmos, setMesmos] = useState(mesmosDe !== null || !!anterior)
  const base = mesmosDe ?? anterior?.n ?? null
  const [indo, setIndo] = useState(false)
  const [chips, setChips] = useState<Chip[] | null>(ponte.previa ? null : [])
  const [mexeu, setMexeu] = useState(false)
  const [editando, setEditando] = useState<number | null>(null)
  const [novo, setNovo] = useState('')
  const [telas, setTelas] = useState<number | null>(null)
  const [exemplos, setExemplos] = useState<AgenteNaCena[]>([])
  useEffect(() => {
    let vivo = true
    ponte.previa?.(pasta).then((p) => { if (vivo) { setChips(p.publico); setTelas(p.telas || null) } }, () => { if (vivo) setChips([]) })
    if (base !== null) ponte.cena(pasta, base).then((c) => { if (vivo) setExemplos(c.agentes.filter((a) => a.r).slice(0, 3)) }, () => {})
    return () => { vivo = false }
  }, [ponte, pasta, base])
  const mudar = (f: (c: Chip[]) => Chip[]) => { setChips((c) => f(c ?? [])); setMexeu(true) }
  const acrescentar = () => { const t = novo.trim(); if (!t) return; mudar((c) => [...c, { tipo: 'e', texto: t.slice(0, 150) }].slice(0, 8)); setNovo('') }
  const rot: Record<Quantidade, string> = { 100: 'rápido', 250: '', 500: 'recomendado', 1000: 'máximo' }
  const comoTelas = telas ? `as ${telas} telas` : 'as telas'
  return (
    <>
      <Topo nome={nome} titulo={`Quem vai testar o ${nome}`} onVoltar={onVoltar} />
      <div className="ti-conf">
        <div>
          <div className="ti-card">
            <span className="ti-r">O PÚBLICO · TIRADO DO SEU BRIEFING</span>
            {chips === null ? <span className="ti-nota">Lendo o seu briefing…</span> : (
              <div className="ti-chips">
                {chips.map((c, i) => editando === i
                  ? <span key={i} className="ti-chip"><em>{c.tipo}</em><input autoFocus aria-label={`Mudar: ${c.tipo}`} defaultValue={c.texto} onBlur={(e) => { const t = e.target.value.trim(); mudar((cs) => (t ? cs.map((x, k) => (k === i ? { ...x, texto: t.slice(0, 150) } : x)) : cs.filter((_, k) => k !== i))); setEditando(null) }} onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }} /></span>
                  : <span key={i} className="ti-chip"><span role="button" tabIndex={0} onClick={() => setEditando(i)} onKeyDown={(e) => { if (e.key === 'Enter') setEditando(i) }}><em>{c.tipo}</em> {c.texto}</span><button type="button" aria-label={`Tirar ${c.texto}`} onClick={() => mudar((cs) => cs.filter((_, k) => k !== i))}>×</button></span>)}
                {chips.length === 0 && <span className="ti-nota">O briefing não diz quem é o público. Acrescente abaixo, ou o Atlas tira das telas.</span>}
              </div>
            )}
            <div className="ti-mais-publico" style={{ display: 'flex', gap: 8, alignItems: 'flex-end' }}>
              <div style={{ flex: 1 }}><CampoFalado rotulo="Acrescentar ao público" valor={novo} onChange={setNovo} placeholder="Ex.: donos de equipe com 2 a 5 pessoas" /></div>
              <button type="button" className="ti-bt mini" disabled={!novo.trim() || (chips?.length ?? 0) >= 8} onClick={acrescentar}>Acrescentar</button>
            </div>
            <span className="ti-nota">Toque em um item para mudar, ou fale pelo microfone. Pode acrescentar quem você acha que vai torcer o nariz.</span>
          </div>
          <div className="ti-card">
            <span className="ti-r">QUANTAS PESSOAS</span>
            <div className="ti-qtd" role="radiogroup" aria-label="Quantas pessoas">
              {([100, 250, 500, 1000] as Quantidade[]).map((k) => (
                <button key={k} type="button" role="radio" aria-checked={q === k} className="ti-q" disabled={k > limite} onClick={() => setQ(k)}>
                  <b>{mil(k)}</b>{k > limite ? `no plano ${NOME_PLANO[planoParaTestar(k)]}` : <>{rot[k] ? `${rot[k]} · ` : ''}≈ {MINUTOS[k]} min</>}
                </button>
              ))}
            </div>
            {base !== null && <label className="ti-mesmos"><input type="checkbox" checked={mesmos} onChange={(e) => setMesmos(e.target.checked)} /> Usar os mesmos agentes do teste {base} (para comparar de forma justa)</label>}
            {q === 1000 && <span className="ti-nota">1.000 traz mais variedade de opiniões e falas, mas gasta o dobro da cota de 500. Os números mudam pouco: é a mesma IA fazendo mais papéis.</span>}
            <div className="ti-aviso"><span aria-hidden="true">⚠</span><span><b>Usa a sua cota do Claude.</b> 500 pessoas gastam uma boa parte dela; 1.000, o dobro. Se a cota acabar no meio, o teste pausa e continua sozinho quando ela voltar. Você pode fechar o Atlas: ele continua de onde parou.</span></div>
          </div>
          <div className="ti-card">
            <span className="ti-r">COMO É FEITO</span>
            <span style={{ fontSize: 14, color: 'var(--mute)', lineHeight: 1.55 }}>1. O Atlas cria as {mil(q)} pessoas, todas diferentes. 2. Cada uma vê {comoTelas} e diz o que achou. 3. Elas conversam entre si (quem gostou tenta convencer quem não gostou, e vice-versa). 4. O Atlas junta tudo num relatório com o que mudar no protótipo.</span>
          </div>
        </div>
        <div>
          <div className="ti-card">
            <span className="ti-r">CADA PESSOA É DIFERENTE · 8 DIFERENÇAS</span>
            <div className="ti-eixos">{EIXOS.map(([b, t]) => <div key={b} className="ti-eixo"><b>{b}</b>{t}</div>)}</div>
            <span className="ti-nota">O Atlas confere que não há duas pessoas iguais e que nenhum tipo domina.</span>
          </div>
          {exemplos.length > 0 && base !== null && (
            <div className="ti-card">
              <span className="ti-r">EXEMPLOS · {exemplos.length} DO TESTE {base}</span>
              <div className="ti-pess">{exemplos.map((a) => <div key={a.id} className="ti-pc"><b>{a.nome}, {a.idade}</b>{Object.values(a.tracos).map((v) => v.toLocaleLowerCase('pt-BR')).join(', ')}</div>)}</div>
            </div>
          )}
          {erro && <p className="ti-erro" role="alert">{erro}</p>}
          <div className="ti-acoes" style={{ marginTop: 'auto' }}>
            <button type="button" className="ti-bt" onClick={onVoltar}>Voltar</button>
            <button type="button" className="ti-bt lime" disabled={indo} onClick={() => { setIndo(true); onComecar(q, mesmos ? base : null, mexeu && chips ? chips.map((c) => `${c.tipo}: ${c.texto}`) : null); setTimeout(() => setIndo(false), 1500) }}>Começar com {mil(q)} pessoas →</button>
          </div>
          <span className="ti-nota" style={{ textAlign: 'right' }}>{AVISO_IA}</span>
        </div>
      </div>
    </>
  )
}

const FASES: { etapa: ResumoTeste['etapa'][]; texto: (r: ResumoTeste, telas: string) => string; hud: string }[] = [
  { etapa: ['entender', 'agentes'], texto: (r) => `Criando ${mil(r.quantidade)} pessoas diferentes`, hud: 'CRIANDO AS PESSOAS' },
  { etapa: ['olhar'], texto: (_r, telas) => `Mostrando ${telas} para cada uma`, hud: 'OLHANDO AS TELAS' },
  { etapa: ['conversa'], texto: () => 'A conversa: postam, comentam, discutem', hud: 'CONVERSANDO' },
  { etapa: ['relatorio'], texto: () => 'Montando o relatório', hud: 'MONTANDO O RELATÓRIO' },
]
/** Barra de progresso da etapa (Luiz, 28/11/2026): o dono vê quanto já foi e não acha que travou. Na 1ª etapa o Claude lê o
 *  sistema numa pergunta só: a barra anda pelo tempo (costuma 1 a 2 min) e para em 90% até a resposta chegar. */
function andamentoDoTeste(r: ResumoTeste, parado = false, agora = Date.now()): { pct: number; texto: string } {
  const q = Math.max(1, r.quantidade)
  // Luiz, 07/12/2026: com o Atlas fechado no computador a barra andava sozinha até 90% e parecia travada. Parado é parado.
  if (parado) {
    const pct = r.etapa === 'entender' ? 3 : r.etapa === 'agentes' ? 95 : r.etapa === 'olhar' ? Math.round((Math.min(r.olhados, q) / q) * 100) : r.etapa === 'conversa' ? Math.round(((r.rodada || 0) / (r.rodadas || 6)) * 100) : 95
    return { pct, texto: 'Parado: o notebook está desligado ou com o Atlas fechado. O teste continua sozinho, do ponto em que estava, quando o Atlas abrir de novo no computador.' }
  }
  if (r.etapa === 'entender' || r.etapa === 'agentes') {
    const passou = Math.max(0, (agora - Date.parse(r.criadoEm)) / 1000)
    const pct = r.etapa === 'agentes' ? 95 : Math.min(90, Math.max(3, Math.round((passou / 90) * 90)))
    return { pct, texto: `O Claude está lendo o seu sistema para criar ${mil(q)} pessoas diferentes. Costuma levar 1 a 2 minutos.` }
  }
  if (r.etapa === 'olhar') return { pct: Math.round((Math.min(r.olhados, q) / q) * 100), texto: `${mil(Math.min(r.olhados, q))} de ${mil(q)} pessoas já olharam as telas` }
  if (r.etapa === 'conversa') return { pct: Math.round(((r.rodada || 0) / (r.rodadas || 6)) * 100), texto: `Conversa entre as pessoas: rodada ${r.rodada || 0} de ${r.rodadas || 6}` }
  return { pct: 95, texto: 'Montando o relatório: falta pouco' }
}

const faseDaPraca = (e: ResumoTeste['etapa']): FasePraca => (e === 'entender' || e === 'agentes' ? 'criando' : e === 'olhar' ? 'olhando' : e)

function TesteAberto({ pasta, nome, ponte, n, direto, entrevistar, onVoltar, onDeNovo, revisarPrototipo, onVerPrototipo, onConstruir, ondeAprovar, parado }: { parado?: boolean; pasta: string; nome: string; ponte: PonteTestar; n: number; direto: boolean; entrevistar?: boolean; onVoltar: () => void; onDeNovo: (n: number) => void; revisarPrototipo?: (pedido: string) => Promise<number>; onVerPrototipo?: () => void; onConstruir?: () => void; ondeAprovar?: string }) {
  const [r, setR] = useState<ResumoTeste | null>(null)
  const [cena, setCena] = useState<CenaTeste>({ agentes: [], eventos: [] })
  const [rel, setRel] = useState<RelatorioTeste | null>(null)
  const [some, setSome] = useState(false)
  const [verRel, setVerRel] = useState(direto)
  const [telas, setTelas] = useState<number | null>(null)

  useEffect(() => {
    let vivo = true
    let pronto = false
    ponte.previa?.(pasta).then((p) => { if (vivo) setTelas(p.telas || null) }, () => {})
    const atualizar = () => {
      if (pronto) return
      ponte.estado(pasta, n).then((e) => {
        if (!vivo) return
        if (!e) { setSome(true); return }
        setR(e)
        if (e.estado === 'pronto') { pronto = true; ponte.relatorio(pasta, n).then((x) => { if (vivo) setRel(x) }, () => {}) }
        if (e.etapa !== 'entender') ponte.cena(pasta, n).then((c) => { if (vivo) setCena(c) }, () => {})
      }, () => {})
    }
    atualizar()
    const t = setInterval(atualizar, 3000)
    const parar = ponte.aoMudar?.((m) => { if (m === n) atualizar() })
    return () => { vivo = false; clearInterval(t); parar?.() }
  }, [ponte, pasta, n])

  if (some) return <><Topo nome={nome} titulo={`Teste ${n}`} onVoltar={onVoltar} /><p className="ti-erro">{textoDaTrava('teste-invalido')}</p><div className="ti-acoes"><button type="button" className="ti-bt" onClick={onVoltar}>Voltar aos testes</button></div></>
  if (!r) return <p className="ti-nota">Abrindo o teste {n}…</p>
  if (r.estado === 'pronto' && rel && verRel) return <RelatorioTesteView rel={rel} resumo={r} nome={nome} cena={cena} pasta={pasta} ponte={ponte} entrevistar={entrevistar} onVoltar={onVoltar} onDeNovo={() => onDeNovo(n)} revisarPrototipo={revisarPrototipo} onVerPrototipo={onVerPrototipo} onConstruir={onConstruir} ondeAprovar={ondeAprovar} />
  const t = r.termometro
  const pronto = r.estado === 'pronto'
  const idx = pronto ? FASES.length : FASES.findIndex((f) => f.etapa.includes(r.etapa))
  const feed = cena.eventos.slice(-9).reverse()
  const quem = new Map(cena.agentes.map((a) => [a.id, a]))
  const comoTelas = telas ? `as ${telas} telas` : 'as telas'
  const fase = FASES[Math.max(0, Math.min(idx, FASES.length - 1))]
  const hud = { rotulo: pronto ? 'PRONTO' : `${fase.hud}${r.etapa === 'conversa' && r.rodada ? ` · RODADA ${r.rodada} DE ${r.rodadas || 6}` : ''}`, n: r.etapa === 'olhar' ? r.olhados : r.feitos, de: r.quantidade }
  const pausadoVoce = r.estado === 'pausado-voce'
  return (
    <>
      <Topo nome={nome} titulo={`${mil(r.quantidade)} pessoas olhando o ${nome}`} onVoltar={onVoltar} />
      <div className="ti-sim">
        <PracaTeste agentes={cena.agentes} eventos={cena.eventos} fase={pronto ? 'pronto' : faseDaPraca(r.etapa)} nome={nome} hud={hud}
          pausado={pausadoVoce} onPausar={ponte.pausar && (r.estado === 'rodando' || pausadoVoce) ? () => { void ponte.pausar!(pasta, n).then(() => setR((x) => (x ? { ...x, estado: 'pausado-voce' } : x)), () => {}) } : undefined}
          onContinuar={() => { void ponte.retomar(pasta, n).then(() => setR((x) => (x ? { ...x, estado: 'rodando' } : x)), () => {}) }} />
        <div className="ti-lado">
          {r.estado === 'pausado-cota' && <div className="ti-aviso" role="status"><span aria-hidden="true">⏸</span><span><b>Pausado: a cota do Claude acabou.</b> O teste continua sozinho quando ela voltar (o Atlas tenta de novo a cada 15 minutos). <button type="button" className="ti-bt mini" onClick={() => void ponte.retomar(pasta, n)}>Tentar agora</button></span></div>}
          {pausadoVoce && <div className="ti-aviso" role="status"><span aria-hidden="true">⏸</span><span><b>Pausado por você.</b> Nada se perde: toque em “Continuar” na cena quando quiser seguir.</span></div>}
          {r.estado === 'erro' && <div className="ti-erro" role="alert">{textoDaTrava(r.motivo ?? 'erro', 'O teste')} <button type="button" className="ti-bt mini" onClick={() => void ponte.retomar(pasta, n)}>Continuar de onde parou</button></div>}
          {!pronto && (() => { const quieto = !!parado && r.estado === 'rodando'; const a = andamentoDoTeste(r, quieto); return (
            <div className="ti-card ti-andamento" style={{ gap: 6 }}>
              <span className="ti-andamento__txt">{a.texto}</span>
              <div className="ti-barra" role="progressbar" aria-label="Andamento do teste" aria-valuemin={0} aria-valuemax={100} aria-valuenow={a.pct}><i className="p" style={{ width: `${a.pct}%` }} /></div>
              {!quieto && <span className="ti-nota">Pode sair desta tela ou fechar o app: o teste continua sozinho no computador e o Atlas avisa quando ficar pronto.</span>}
            </div>
          ) })()}
          <div className="ti-card" style={{ gap: 8 }}>
            <div className="ti-fases">
              {FASES.map((f, i) => <div key={i} className={`ti-fs${i < idx ? ' feito' : i === idx ? ' agora' : ''}`}><i>{i < idx ? '✓' : i + 1}</i>{f.texto(r, comoTelas)}</div>)}
            </div>
          </div>
          <div className="ti-placar">
            <div><b style={{ color: 'var(--azul)' }}>{t ? mil(t.usaria) : 0}</b><span>usariam</span></div>
            <div><b style={{ color: 'var(--verm)' }}>{t ? mil(t.nao) : 0}</b><span>não usariam</span></div>
            <div><b>{t ? mil(t.duvida) : 0}</b><span>pensando</span></div>
          </div>
          <div className="ti-barra"><i className="a" style={{ width: pct(t?.pctUsaria ?? 0) }} /><i className="c" style={{ width: pct(t?.pctNao ?? 0) }} /></div>
          <span className="ti-r">O QUE ELAS ESTÃO DIZENDO</span>
          <div className="ti-feed" aria-live="polite">
            {feed.length === 0 && <span className="ti-nota">As falas aparecem aqui quando as pessoas começarem a olhar as telas.</span>}
            {feed.map((e, i) => { const a = quem.get(e.de); return <div key={`${e.rodada}-${e.de}-${i}`} className="ti-fala" style={{ ['--c' as string]: e.r === 'usaria' ? 'var(--azul)' : e.r === 'nao' ? 'var(--verm)' : '#8E968C' }}><b>{a ? `${a.nome}, ${a.idade}` : 'Agente'}</b><q>{e.texto}</q></div> })}
          </div>
          {pronto && rel && <button type="button" className="ti-bt lime" onClick={() => setVerRel(true)}>Ver o relatório →</button>}
          <span className="ti-nota">{AVISO_IA}</span>
        </div>
      </div>
    </>
  )
}

function ListaDeTestes({ pasta, ponte, testes, onNovo, onAbrir, onDeNovo }: { pasta: string; ponte: PonteTestar; testes: ResumoTeste[]; onNovo: () => void; onAbrir: (n: number, entrevistar?: boolean) => void; onDeNovo: (n: number) => void }) {
  const prontos = testes.filter((t) => t.estado === 'pronto')
  const [sel, setSel] = useState<number | null>(prontos[0]?.n ?? null)
  const atual = prontos.find((t) => t.n === sel) ?? null
  const [baseEscolhida, setBaseEscolhida] = useState<number | null>(null)
  const outros = atual ? prontos.filter((t) => t.n !== atual.n) : []
  const base = atual ? (outros.find((t) => t.n === baseEscolhida) ?? outros.find((t) => t.n === atual.mesmosDe) ?? outros.find((t) => t.n < atual.n) ?? null) : null
  const [rels, setRels] = useState<Record<number, RelatorioTeste | null>>({})
  useEffect(() => {
    for (const t of [atual, base]) if (t && !(t.n in rels)) ponte.relatorio(pasta, t.n).then((x) => setRels((m) => ({ ...m, [t.n]: x })), () => setRels((m) => ({ ...m, [t.n]: null })))
  }, [atual, base, rels, ponte, pasta])
  const rodando = testes.some((t) => t.estado === 'rodando' || t.estado === 'pausado-cota' || t.estado === 'pausado-voce')
  const trocarBase = () => { if (!outros.length || !base) return; const i = outros.findIndex((t) => t.n === base.n); setBaseEscolhida(outros[(i + 1) % outros.length].n) }
  return (
    <div className="ti-salvos">
      <div className="ti-col">
        <div className="ti-cab"><span className="ti-r">SEUS TESTES · FICAM SALVOS PARA SEMPRE</span><button type="button" className="ti-bt lime" disabled={rodando} title={rodando ? 'Espere o teste que está rodando terminar' : undefined} onClick={onNovo}>+ Novo teste</button></div>
        {testes.map((t) => {
          const e = t.termometro
          const estado = t.estado === 'pausado-cota' ? 'PAUSADO · COTA' : t.estado === 'pausado-voce' ? 'PAUSADO' : t.estado === 'erro' ? 'PAROU' : t.estado !== 'pronto' ? 'RODANDO' : null
          return (
            <div key={t.n} className={`ti-ht${t.n === sel ? ' on' : ''}`} onClick={() => t.estado === 'pronto' && setSel(t.n)}>
              <div className="ti-ht-n"><b>Teste {t.n}</b><span>{quando(t.criadoEm)}</span></div>
              <div className="ti-ht-v">{t.versao && <span className={`ti-tag${t === testes[0] ? ' ok' : ''}`}>PROTÓTIPO {t.versao.toUpperCase()}</span>}<span className="ti-tag">{mil(t.quantidade)} AGENTES</span>{t.mesmosDe && <span className="ti-tag">MESMOS DO TESTE {t.mesmosDe}</span>}{estado && <span className="ti-tag ok">{estado}</span>}</div>
              {e && <div className="ti-ht-b"><div className="ti-barra"><i className="a" style={{ width: pct(e.pctUsaria) }} /><i className="c" style={{ width: pct(e.pctNao) }} /></div><b>{e.pctUsaria}%</b></div>}
              {t.maisContra && <span className="ti-ht-q">Mais citado contra: <b>{t.maisContra}</b></span>}
              <div className="ti-ht-a">
                <button type="button" className="ti-bt mini" onClick={(ev) => { ev.stopPropagation(); onAbrir(t.n) }}>{t.estado === 'pronto' ? 'Abrir relatório' : 'Acompanhar'}</button>
                {t.estado === 'pronto' && <button type="button" className="ti-bt mini" onClick={(ev) => { ev.stopPropagation(); onAbrir(t.n, true) }}>Entrevistar agentes</button>}
              </div>
            </div>
          )
        })}
      </div>
      {atual && <Comparar atual={atual} base={base} relA={rels[atual.n]} relB={base ? rels[base.n] : undefined} onDeNovo={() => onDeNovo(atual.mesmosDe ?? atual.n)} onOutros={outros.length > 1 ? trocarBase : undefined} rodando={rodando} />}
    </div>
  )
}

function Comparar({ atual, base, relA, relB, onDeNovo, onOutros, rodando }: { atual: ResumoTeste; base: ResumoTeste | null; relA?: RelatorioTeste | null; relB?: RelatorioTeste | null; onDeNovo: () => void; onOutros?: () => void; rodando: boolean }) {
  const mesmos = base && atual.mesmosDe === base.n
  const v = (t: ResumoTeste) => (t.versao ? ` · ${t.versao.toUpperCase()}` : '')
  return (
    <div className="ti-card" style={{ alignSelf: 'start' }}>
      <span className="ti-r">{base ? `COMPARAR · TESTE ${base.n} × TESTE ${atual.n}` : `TESTE ${atual.n}${v(atual)} · USARIAM`}</span>
      <div className="ti-cmp">
        {base && <><div><small>TESTE {base.n}{v(base)}</small><b>{base.termometro?.pctUsaria ?? 0}%</b></div><span className="seta" aria-hidden="true">→</span></>}
        <div><small>TESTE {atual.n}{v(atual)}</small><b style={{ color: 'var(--azul)' }}>{atual.termometro?.pctUsaria ?? 0}%</b></div>
      </div>
      {!base && <span style={{ fontSize: 14, color: 'var(--mute)', lineHeight: 1.5 }}>Quando você rodar outro teste, a comparação aparece aqui. Mude o protótipo e rode de novo com os mesmos agentes para ver o que mudou.</span>}
      {base && relA && relB && (
        <div className="ti-lista-it">
          {compararTemas(relA, relB).map((x) => <div key={x.tema} className="ti-it" style={{ ['--c' as string]: x.depois <= x.antes ? 'var(--azul)' : 'var(--verm)' }}><b>“{x.tema}”{x.antes === 0 ? ' (novo)' : ''}</b><span className="n">{x.antes} → {x.depois}</span></div>)}
        </div>
      )}
      {base && <span className="ti-nota">{mesmos ? `O teste ${atual.n} usou os mesmos agentes do teste ${base.n}, para a comparação ser justa.` : `Os testes ${base.n} e ${atual.n} usaram agentes diferentes: a comparação é menos justa.`} Mesmo assim, é termômetro: diferenças pequenas podem ser só variação da IA.</span>}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {onOutros && <button type="button" className="ti-bt mini" onClick={onOutros}>Comparar outros</button>}
        <button type="button" className="ti-bt mini" disabled={rodando} onClick={onDeNovo}>Rodar de novo com os mesmos agentes</button>
      </div>
    </div>
  )
}
