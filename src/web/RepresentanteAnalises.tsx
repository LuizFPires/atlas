// Análises do representante (Luiz, 13/12/2026, 14h24 e 14h54; funil aprovado às 15h42): como a carteira anda, mês a mês.
// Duas abas: Vendas (quanto recebeu, indicadores, o funil de órbitas, os clientes do mês) e Atividade (tarefas e o que ele
// registrou). Um período só vale para a tela toda: 3, 6, 12 meses, 2 anos ou "Escolher…" (de / até).
import { localDaTela } from '../i18n/formato'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Icone } from '../ui'
import type { ConversaRep } from './representante-agenda'
import type { Anotacao, MeuCliente, PainelDoRepresentante, RepresentanteApi } from './representante-api'
import { contarAtividades, feitasNosUltimosDias, periodoAnterior, filtrarClientesDoMes, funilDoPeriodo, INDICADORES, indicadores, mesDe, mesesDoPeriodo, mesesEntre, PERIODOS, serieRecebido, type FiltroCliente, type FunilDoPeriodo, type Indicador, type OrdemCliente, type PeriodoFixo, type Serie } from './representante-analises'
import { enriquecerLeads, tarefasDoDia } from './representante-carteira'
import { etapaDe, NOME_DO_PLANO, TIPOS_ATIVIDADE } from './representante-crm'
import { useCrm } from './RepresentanteCrm'
import { FunilOrbitas } from './FunilOrbitas'
import './representante-analises.css'

// Luiz, 13/12/2026 (17h17): a tela estava longa demais; cada assunto numa aba.
type Aba = 'recebido' | 'indicadores' | 'funil' | 'clientes' | 'atividade'
const ABAS: ReadonlyArray<[Aba, string]> = [['recebido', 'Você recebeu'], ['indicadores', 'Indicadores'], ['funil', 'Funil'], ['clientes', 'Clientes do mês'], ['atividade', 'Atividade']]
type Ir = (aba: 'propostas' | 'carteira' | 'inicio') => void

const reais = (v: number, casas = 2) => v.toLocaleString(localDaTela(), { style: 'currency', currency: 'BRL', minimumFractionDigits: casas, maximumFractionDigits: casas })
const MES_CURTO = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
const MES_LONGO = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
const curto = (mes: string) => MES_CURTO[Number(mes.slice(5, 7)) - 1] ?? mes
const nomeDoMes = (mes: string) => `${MES_LONGO[Number(mes.slice(5, 7)) - 1]} de ${mes.slice(0, 4)}`
const milhar = (v: number) => (v >= 1000 ? `${(v / 1000).toLocaleString(localDaTela(), { maximumFractionDigits: 1 })}k` : String(Math.round(v)))
const hojeBrasilia = () => new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 10)
const lerFeitas = (dia: string) => { try { const v = JSON.parse(localStorage.getItem(`atlas.representante.feitas.${dia}`) ?? '[]'); return Array.isArray(v) ? v.map(String) : [] } catch { return [] } }
const deBR = (dia: string) => dia.split('-').reverse().join('/')

/** O período de comparação, por extenso curto: "dez/24 a nov/25" (Luiz, 17h16: "em relação a quê?"). */
const rotuloAnterior = (meses: string[]) => { const a = periodoAnterior(meses); const m = (x: string) => `${curto(x)}/${x.slice(2, 4)}`; return a.length ? (a.length === 1 ? m(a[0]) : `${m(a[0])} a ${m(a[a.length - 1])}`) : '' }

/** Quanto mudou contra o período anterior, do mesmo tamanho. Número pequeno antes (menos de 5) mostra a diferença,
 *  não a porcentagem (de 1 para 60 não é "+5900%", é "+59"). A taxa compara em pontos. */
function Comparacao({ agora, antes, meses, pontos = false, dinheiro = false }: { agora: number; antes: number | null; meses: string[]; pontos?: boolean; dinheiro?: boolean }) {
  if (antes === null) return <small className="an-antes">sem dado no período anterior</small>
  const dif = agora - antes
  const chip = pontos ? `${dif > 0 ? '+' : ''}${Math.round(dif)} pontos` : antes >= 5 ? `${dif > 0 ? '+' : ''}${Math.round((dif / antes) * 100)}%` : `${dif > 0 ? '+' : ''}${Math.round(dif)}`
  const valorAntes = pontos ? `${Math.round(antes)}%` : dinheiro ? reais(antes, 0) : String(antes)
  return <small className="an-antes"><span className={`an-var ${dif < 0 ? 'an-var--cai' : ''}`}>{chip}</span>{` contra ${valorAntes} em ${rotuloAnterior(meses)}`}</small>
}

/** Linha (dinheiro) ou barras (contagens) mês a mês. Passar o mouse, tocar ou usar o Tab num mês mostra o valor dele. */
function Grafico({ serie, tipo, rotulo, dica }: { serie: Serie; tipo: 'linha' | 'barras'; rotulo: string; dica: (i: number) => string }) {
  const [ativo, setAtivo] = useState<number | null>(null)
  // A largura do desenho segue a da tela: o texto fica do mesmo tamanho no celular e no computador.
  const caixa = useRef<HTMLDivElement>(null)
  const [largura, setLargura] = useState(640)
  useEffect(() => {
    const el = caixa.current
    if (!el || typeof ResizeObserver !== 'function') return
    const obs = new ResizeObserver(() => { if (el.clientWidth) setLargura(el.clientWidth) })
    obs.observe(el)
    return () => obs.disconnect()
  }, [])
  const L = Math.max(300, largura), A = L < 500 ? 190 : 230, x0 = 40, x1 = L - 10, y0 = 16, y1 = A - 30
  const max = Math.max(1, ...serie.map((p) => p.v))
  const passo = serie.length > 1 ? (x1 - x0) / (serie.length - 1) : 0
  const larg = (x1 - x0) / Math.max(1, serie.length)
  const x = (i: number) => (tipo === 'linha' ? (serie.length > 1 ? x0 + i * passo : (x0 + x1) / 2) : x0 + larg * i + larg / 2)
  const y = (v: number) => y1 - (v / max) * (y1 - y0)
  const cada = Math.max(1, Math.ceil(serie.length / Math.max(4, Math.floor((x1 - x0) / 46))))
  const linha = serie.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(p.v).toFixed(1)}`).join(' ')
  const i = ativo
  return (
    <div className="an-grafico" ref={caixa}>
      <svg viewBox={`0 0 ${L} ${A}`} width="100%" role="img" aria-label={rotulo} onMouseLeave={() => setAtivo(null)}>
        {(max >= 4 ? [0, 0.5, 1] : [0, 1]).map((f) => <g key={f}><line x1={x0} x2={x1} y1={y1 - f * (y1 - y0)} y2={y1 - f * (y1 - y0)} className="an-grade" /><text x={x0 - 6} y={y1 - f * (y1 - y0) + 4} textAnchor="end" className="an-eixo">{milhar(max * f)}</text></g>)}
        {tipo === 'linha' && <><path d={`${linha} L${x(serie.length - 1)} ${y1} L${x(0)} ${y1}Z`} className="an-area" /><path d={linha} className="an-linha" /></>}
        {tipo === 'barras' && serie.map((p, k) => <rect key={p.mes} x={x(k) - Math.min(15, larg * 0.32)} width={Math.min(30, larg * 0.64)} y={y(p.v)} height={Math.max(0, y1 - y(p.v))} rx={4} className={`an-barra ${k === serie.length - 1 || k === i ? 'an-barra--on' : ''}`} />)}
        {serie.map((p, k) => (k % cada === 0 || k === serie.length - 1) && <text key={p.mes} x={x(k)} y={A - 8} textAnchor="middle" className="an-eixo">{curto(p.mes)}{serie.length > 12 && p.mes.endsWith('-01') ? ` ${p.mes.slice(2, 4)}` : ''}</text>)}
        {i !== null && serie[i] && <>
          <line x1={x(i)} x2={x(i)} y1={y0} y2={y1} className="an-guia" />
          {tipo === 'linha' && <circle cx={x(i)} cy={y(serie[i].v)} r={5} className="an-ponto" />}
        </>}
        {serie.map((p, k) => <rect key={p.mes} x={x(k) - (tipo === 'linha' ? passo || larg : larg) / 2} y={0} width={(tipo === 'linha' ? passo || larg : larg)} height={y1} fill="transparent" tabIndex={0} aria-label={dica(k)} onMouseEnter={() => setAtivo(k)} onFocus={() => setAtivo(k)} onClick={() => setAtivo(k)} onBlur={() => setAtivo(null)} />)}
      </svg>
      <p className="an-dica" aria-live="polite">{i !== null && serie[i] ? dica(i) : 'Passe o mouse ou toque num mês para ver o valor dele.'}</p>
    </div>
  )
}

function Periodo({ fixo, livre, onFixo, onLivre }: { fixo: PeriodoFixo | null; livre: { de: string; ate: string } | null; onFixo: (p: PeriodoFixo) => void; onLivre: (de: string, ate: string) => void }) {
  const [aberto, setAberto] = useState(false)
  const [de, setDe] = useState(livre?.de ?? '')
  const [ate, setAte] = useState(livre?.ate ?? hojeBrasilia())
  const [erro, setErro] = useState('')
  const aplicar = () => {
    if (!de || !ate) { setErro('Escolha as duas datas: de quando até quando.'); return }
    setErro(''); onLivre(de, ate); setAberto(false)
  }
  return (
    <div className="an-periodo">
      <div className="cr-jeito" role="group" aria-label="Período">
        {PERIODOS.map((p) => <button key={p.id} type="button" aria-pressed={fixo === p.id} onClick={() => { setAberto(false); onFixo(p.id) }}>{p.nome}</button>)}
        <button type="button" aria-pressed={!!livre || aberto} aria-expanded={aberto} onClick={() => setAberto((v) => !v)}>Escolher…</button>
      </div>
      {aberto && (
        <div className="an-livre">
          <label>De<input type="date" value={de} max={ate || undefined} onChange={(e) => setDe(e.target.value)} /></label>
          <label>Até<input type="date" value={ate} min={de || undefined} onChange={(e) => setAte(e.target.value)} /></label>
          <button type="button" className="ad-botao ad-botao--lime" onClick={aplicar}>Aplicar</button>
          {erro && <p role="alert" className="ad-erro">{erro}</p>}
        </div>
      )}
    </div>
  )
}

export function Analises({ api, p, onIr }: { api: RepresentanteApi; p: PainelDoRepresentante | null; onIr: Ir }) {
  const [aba, setAba] = useState<Aba>('recebido')
  const [fixo, setFixo] = useState<PeriodoFixo | null>(12)
  const [livre, setLivre] = useState<{ de: string; ate: string } | null>(null)
  const meses = useMemo(() => (livre ? mesesEntre(livre.de, livre.ate) : mesesDoPeriodo(fixo ?? 12)), [fixo, livre])
  const { crm } = useCrm(api)
  const [reunioes, setReunioes] = useState<Array<{ mes: string; quantas: number }> | null>(null)
  useEffect(() => {
    let vivo = true
    api.analises().then((r) => { if (vivo) setReunioes(r.ok ? r.reunioes : []) })
    return () => { vivo = false }
  }, [api])
  const descricao = livre ? `de ${deBR(livre.de)} até ${deBR(livre.ate)} · ${meses.length} ${meses.length === 1 ? 'mês' : 'meses'}` : fixo === 24 ? 'nos últimos 2 anos' : `nos últimos ${fixo} meses`
  return (
    <div className="an">
      <div className="ad-titulo an-cab">
        <div><h1>Análises</h1><span className="ad-mute">como a sua carteira anda, mês a mês</span></div>
        <Periodo fixo={livre ? null : fixo} livre={livre} onFixo={(x) => { setLivre(null); setFixo(x) }} onLivre={(de, ate) => setLivre({ de, ate })} />
      </div>
      <div className="an-abas" role="tablist" aria-label="Análises">
        {ABAS.map(([id, nome]) => <button key={id} type="button" role="tab" id={`an-aba-${id}`} aria-selected={aba === id} aria-controls={`an-painel-${id}`} onClick={() => setAba(id)}>{nome}</button>)}
      </div>
      {!p && <p role="status" className="ad-mute">Carregando a sua carteira…</p>}
      {p && (
        <div role="tabpanel" id={`an-painel-${aba}`} aria-labelledby={`an-aba-${aba}`} className="an-painel">
          {aba === 'recebido' && <Recebido p={p} meses={meses} descricao={descricao} />}
          {aba === 'indicadores' && <Indicadores p={p} crm={crm} reunioes={reunioes} meses={meses} descricao={descricao} />}
          {aba === 'funil' && <SeuFunil crm={crm} meses={meses} descricao={descricao} onIr={onIr} />}
          {aba === 'clientes' && <ClientesDoMes clientes={p.clientes} />}
          {aba === 'atividade' && <><Tarefas api={api} p={p} crm={crm} onIr={onIr} /><Registros api={api} meses={meses} descricao={descricao} /></>}
        </div>
      )}
    </div>
  )
}

function Recebido({ p, meses, descricao }: { p: PainelDoRepresentante; meses: string[]; descricao: string }) {
  const s = serieRecebido(p.recebimentos, meses)
  const serie = s.pontos.map((x) => ({ mes: x.mes, v: x.valor }))
  return (
    <section className="ad-card an-card" aria-label="Você recebeu">
      <div className="rc-cab">
        <div><b>Você recebeu</b><div className="an-grande">{reais(s.total)}</div><span className="ad-mute2">{descricao}</span><Comparacao agora={s.total} antes={s.antes} meses={meses} dinheiro /></div>
      </div>
      <Grafico serie={serie} tipo="linha" rotulo={`Quanto você recebeu em cada mês, ${descricao}`} dica={(i) => { const x = s.pontos[i]; return `${nomeDoMes(x.mes)}: ${reais(x.valor)}${x.clientes !== null ? ` · ${x.clientes} ${x.clientes === 1 ? 'cliente pagou' : 'clientes pagaram'}` : ''}` }} />
      <p className="ad-mute2">É a sua parte de cada mês: a faixa daquele mês sobre o valor líquido que os seus clientes pagaram (sem a taxa do meio de pagamento e as devoluções). Mês antes de você entrar no programa conta como zero.</p>
    </section>
  )
}

function Indicadores({ p, crm, reunioes, meses, descricao }: { p: PainelDoRepresentante; crm: ReturnType<typeof useCrm>['crm']; reunioes: Array<{ mes: string; quantas: number }> | null; meses: string[]; descricao: string }) {
  const [qual, setQual] = useState<Indicador>('clientes_novos')
  if (!crm || !reunioes) return <section className="ad-card an-card" aria-label="Indicadores"><p role="status" className="ad-mute">Juntando os seus números…</p></section>
  const ind = indicadores({ clientes: p.clientes, contatos: crm.contatos, negocios: crm.negocios, reunioes }, meses)
  const info = INDICADORES.find((x) => x.id === qual)!
  const valor = (id: Indicador) => (id === 'taxa' ? `${Math.round(ind.taxa.total)}%` : String(ind[id].total))
  return (
    <section className="ad-card an-card" aria-label="Indicadores">
      <div className="an-kpis" role="tablist" aria-label="Indicadores">
        {INDICADORES.map((x) => (
          <button key={x.id} type="button" role="tab" aria-selected={qual === x.id} onClick={() => setQual(x.id)}>
            <small>{x.nome}</small><b>{valor(x.id)}</b><Comparacao agora={ind[x.id].total} antes={ind[x.id].antes} meses={meses} pontos={x.id === 'taxa'} />
          </button>
        ))}
      </div>
      <Grafico serie={ind[qual].porMes} tipo="barras" rotulo={`${info.nome} em cada mês, ${descricao}`} dica={(i) => { const x = ind[qual].porMes[i]; return `${nomeDoMes(x.mes)}: ${qual === 'taxa' ? `${x.v}%` : x.v}` }} />
      <p className="ad-mute2">{info.explica} O número grande é o total {descricao}. Embaixo dele, a comparação com o mesmo tanto de meses logo antes ({rotuloAnterior(meses)}): verde se subiu, vermelho se caiu.</p>
    </section>
  )
}

function SeuFunil({ crm, meses, descricao, onIr }: { crm: ReturnType<typeof useCrm>['crm']; meses: string[]; descricao: string; onIr: Ir }) {
  const [nivel, setNivel] = useState<number | null>(null)
  const [versao, setVersao] = useState(0)
  const f: FunilDoPeriodo | null = useMemo(() => (crm ? funilDoPeriodo(crm.negocios, meses) : null), [crm, meses])
  const niveis = useMemo(() => f?.niveis.map((n) => ({ nome: n.nome, quantos: n.quantos })) ?? [], [f])
  if (!f) return <section className="ad-card an-card" aria-label="Seu funil"><p role="status" className="ad-mute">Montando o seu funil…</p></section>
  const perda = f.maiorPerda !== null ? f.niveis[f.maiorPerda] : null
  const aberto = nivel !== null ? f.niveis[nivel] : null
  return (
    <section className="ad-card an-card" aria-label="Seu funil">
      <div className="rc-cab an-funil-cab">
        <div><b>Seu funil</b><span className="ad-mute2">{` · cartões criados ${descricao}`}</span></div>
        <div className="an-funil-num"><span><small>CONVERSÃO</small><b className="an-lime">{f.conversao}%</b></span><span><small>ATÉ FECHAR</small><b>{f.diasAteFechar === null ? '—' : `${f.diasAteFechar} ${f.diasAteFechar === 1 ? 'dia' : 'dias'}`}</b></span></div>
      </div>
      {f.entraram === 0 ? <p className="ad-mute">Nenhum cartão novo no funil {descricao}. Quando você criar cartões no “Funil de vendas”, eles aparecem aqui.</p> : (
        <>
          <FunilOrbitas niveis={niveis} valorMes={f.valorMes} versao={versao} />
          <span className="ad-rotulo">VER QUEM CHEGOU EM CADA ETAPA</span>
          <ul className="an-niveis" aria-label="Quantos chegaram em cada etapa">
            {f.niveis.map((n, k) => (
              <li key={n.etapa}><button type="button" onClick={() => setNivel(k)} aria-label={`${n.nome}: ${n.quantos} ${n.quantos === 1 ? 'chegou' : 'chegaram'}${n.passam !== null ? `, ${n.passam}% da etapa anterior` : ''}. Ver quem`}>
                <b className={k === f.niveis.length - 1 ? 'an-lime' : ''}>{n.quantos}</b><span>{n.nome}</span>{n.passam !== null && <small>{`${n.passam}% · −${n.perderam}`}</small>}
              </button></li>
            ))}
          </ul>
          <div className="an-funil-pe">
            <button type="button" className="ad-link" onClick={() => setVersao((v) => v + 1)}><Icone nome="recarregar" tamanho={14} /> Ver de novo</button>
            <span className="ad-mute2">{`${f.fecharam} ${f.fecharam === 1 ? 'fechou' : 'fecharam'} · ${reais(f.valorMes)} por mês`}</span>
          </div>
          {perda && f.maiorPerda !== null && (
            <div className="an-dica-card">
              <b>Onde agir agora</b>
              <p>{`O funil perde mais entre “${f.niveis[f.maiorPerda - 1].nome}” e “${perda.nome}”: ${perda.perderam} de ${f.niveis[f.maiorPerda - 1].quantos} não passaram dali.`}</p>
              <button type="button" className="ad-botao ad-botao--lime" onClick={() => onIr('propostas')}>Abrir o funil de vendas</button>
            </div>
          )}
          <p className="ad-mute2">Cada quadradinho é um cartão do “Funil de vendas” criado no período. Cada órbita é uma etapa: conta quem chegou nela (quem pulou uma coluna conta como tendo passado por ela). Os que saem pela lateral se perderam ali; os que descem até o centro fecharam. Conversão = fecharam ÷ entraram. “Até fechar” é o tempo do meio (mediana) entre criar o cartão e ele ir para “Fechou”. O valor por mês soma os planos fechados (o anual conta 1/12).</p>
        </>
      )}
      {aberto && (
        <div className="ad-gaveta-fundo" onClick={() => setNivel(null)}>
          <aside className="ad-gaveta" role="dialog" aria-modal="true" aria-label={`Quem chegou em ${aberto.nome}`} onClick={(e) => e.stopPropagation()} onKeyDown={(e) => { if (e.key === 'Escape') setNivel(null) }}>
            <div className="ad-gaveta-topo"><b>{`${aberto.nome} · ${aberto.quantos}`}</b><button type="button" className="ad-gaveta-x" aria-label="Fechar" autoFocus onClick={() => setNivel(null)}><Icone nome="x" tamanho={18} /></button></div>
            <ul className="ad-gaveta-lista an-pessoas">
              {aberto.pessoas.map((n) => <li key={n.id}><b>{n.contato_nome ?? n.titulo}</b><span className="ad-mute2">{`${n.contato_empresa ? `${n.contato_empresa} · ` : ''}agora em “${etapaDe(n.etapa).nome}”${n.valor ? ` · ${reais(n.valor)}` : ''}`}</span></li>)}
            </ul>
          </aside>
        </div>
      )}
    </section>
  )
}

const SITUACAO: Record<MeuCliente['situacao'], [string, string]> = { em_dia: ['pago', 'an-st--ok'], atrasada: ['atrasado', 'an-st--av'], pausada: ['pausado', 'an-st--av'], cancelada: ['cancelou', 'an-st--cz'] }

function ClientesDoMes({ clientes }: { clientes: MeuCliente[] }) {
  const [busca, setBusca] = useState('')
  const [filtro, setFiltro] = useState<FiltroCliente>('todos')
  const [ordem, setOrdem] = useState<OrdemCliente>('valor')
  const lista = filtrarClientesDoMes(clientes, busca, filtro, ordem)
  const mes = nomeDoMes(mesDe(new Date()))
  return (
    <section className="ad-card an-card" aria-label="Clientes deste mês">
      <div className="rc-cab an-tab-cab">
        <b>{`Clientes de ${mes.split(' de ')[0]}`}</b>
        <label className="cr-busca"><Icone nome="lupa" tamanho={16} /><span className="crm-so-leitor">Buscar cliente</span><input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar nome ou cidade…" /></label>
        <label className="an-sel">Ordenar<select value={ordem} onChange={(e) => setOrdem(e.target.value as OrdemCliente)}><option value="valor">Maior valor</option><option value="nome">Nome</option><option value="situacao">Situação</option></select></label>
        <label className="an-sel">Mostrar<select value={filtro} onChange={(e) => setFiltro(e.target.value as FiltroCliente)}><option value="todos">Todos</option><option value="pagos">Pagos</option><option value="atrasados">Atrasados</option><option value="cancelados">Cancelados</option></select></label>
      </div>
      {lista.length === 0 ? <p className="ad-mute">{clientes.length ? 'Nenhum cliente com essa busca ou filtro.' : 'Você ainda não tem clientes. Quem assinar pelo seu link aparece aqui.'}</p> : (
        <div className="an-tabela-rola">
          <table className="an-tabela">
            <thead><tr><th>Cliente</th><th className="an-oc">Plano</th><th>Pagou no mês</th><th>Situação</th><th>Sua parte</th></tr></thead>
            <tbody>
              {lista.slice(0, 200).map((c) => (
                <tr key={c.email}>
                  <td><b>{c.nome}</b>{c.cidade && <span className="ad-mute2">{`${c.cidade}${c.uf ? `/${c.uf}` : ''}`}</span>}</td>
                  <td className="an-oc">{c.plano ? `${NOME_DO_PLANO[c.plano]} ${c.ciclo ?? ''}` : '—'}</td>
                  <td className="ad-num">{c.pagou_mes ? reais(c.pagou_mes) : '—'}</td>
                  <td><span className={`an-st ${SITUACAO[c.situacao][1]}`}>{SITUACAO[c.situacao][0]}</span></td>
                  <td className="ad-num">{c.rende_mes ? reais(c.rende_mes) : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="ad-mute2">{`Os clientes da sua carteira em ${mes}: quanto cada um pagou neste mês e a sua parte. Plano anual paga uma vez por ano, por isso pode aparecer “—” nos outros meses. Busque pelo nome ou pela cidade; ordene pelo maior valor, pelo nome ou pela situação (atrasados primeiro).`}</p>
    </section>
  )
}

function Tarefas({ api, p, crm, onIr }: { api: RepresentanteApi; p: PainelDoRepresentante; crm: ReturnType<typeof useCrm>['crm']; onIr: Ir }) {
  const [reunioes, setReunioes] = useState<ConversaRep[] | null>(null)
  useEffect(() => {
    let vivo = true
    api.agenda().then((r) => { if (vivo) setReunioes(r.ok ? r.proximas : []) })
    return () => { vivo = false }
  }, [api])
  if (!crm || !reunioes) return <section className="ad-card an-card" aria-label="Suas tarefas"><p role="status" className="ad-mute">Contando as suas tarefas…</p></section>
  const hoje = hojeBrasilia()
  const leads = enriquecerLeads(crm.contatos, crm.negocios, reunioes)
  const doDia = tarefasDoDia({ leads, clientes: p.clientes, reunioes })
  const feitasHoje = new Set(lerFeitas(hoje))
  const abertas = doDia.filter((t) => !feitasHoje.has(t.id)).length
  const atrasadas = leads.filter((l) => l.retornoVencido).length
  const feitas = feitasNosUltimosDias((dia) => lerFeitas(dia).length)
  const total = feitas + abertas
  return (
    <section className="ad-card an-card" aria-label="Suas tarefas">
      <b>Suas tarefas · últimos 30 dias</b>
      <div className="an-mini">
        <div><small>Feitas</small><b className="an-lime">{feitas}</b><span className="ad-mute2">marcadas no “Para fazer hoje”</span></div>
        <div><small>Em aberto</small><b>{abertas}</b><span className="ad-mute2">ainda para hoje</span></div>
        <div><small>Atrasadas</small><b className="an-aviso">{atrasadas}</b><span className="ad-mute2">retornos com o dia vencido</span></div>
        <div><small>Total</small><b>{total}</b><span className="ad-mute2">{total ? `${Math.round((feitas / total) * 100)}% feitas` : 'nada ainda'}</span></div>
      </div>
      <button type="button" className="ad-link" onClick={() => onIr('inicio')}>Ir para o “Para fazer hoje”</button>
      <p className="ad-mute2">“Feitas” conta o que você marcou como feito no “Para fazer hoje” deste aparelho, nos últimos 30 dias. “Em aberto” são as tarefas de hoje que faltam (as atrasadas estão dentro delas). Total = feitas + em aberto.</p>
    </section>
  )
}

function Registros({ api, meses, descricao }: { api: RepresentanteApi; meses: string[]; descricao: string }) {
  const [atividades, setAtividades] = useState<Anotacao[] | null>(null)
  useEffect(() => {
    let vivo = true
    api.anotacoes().then((r) => { if (vivo) setAtividades(r.ok ? r.atividades : []) })
    return () => { vivo = false }
  }, [api])
  if (!atividades) return <section className="ad-card an-card" aria-label="O que você registrou"><p role="status" className="ad-mute">Lendo o que você registrou…</p></section>
  const c = contarAtividades(atividades, meses)
  return (
    <section className="ad-card an-card" aria-label="O que você registrou">
      <div className="rc-cab"><b>O que você registrou</b><span className="ad-mute2">{` · ${c.total} ${c.total === 1 ? 'registro' : 'registros'} ${descricao}`}</span></div>
      <div className="an-mini an-mini--5">
        {TIPOS_ATIVIDADE.map((t) => <div key={t.id}><small>{t.nome}</small><b>{c.porTipo[t.id]}</b></div>)}
      </div>
      <Grafico serie={c.porMes} tipo="barras" rotulo={`Registros em cada mês, ${descricao}`} dica={(i) => `${nomeDoMes(c.porMes[i].mes)}: ${c.porMes[i].v} ${c.porMes[i].v === 1 ? 'registro' : 'registros'}`} />
      <p className="ad-mute2">Cada ligação, WhatsApp, e-mail, reunião ou anotação que você guardou no histórico dos seus contatos (os 300 mais novos). Registrar o que fez ajuda a lembrar onde cada conversa parou.</p>
    </section>
  )
}
