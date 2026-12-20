// Recebimentos do representante (Luiz, 13/12/2026): o que ganhou, a curva de crescimento com a projeção, o "e se eu
// fechar…" do funil, as metas do mês (que ele mesmo se dá) e as vendas por mês. Mesma regra do servidor: a faixa vem do
// faturamento bruto e o percentual vale sobre o líquido. Tudo que é projeção diz que é estimativa.
import { localDaTela } from '../i18n/formato'
import { useState, type FormEvent } from 'react'
import { Icone } from '../ui/Icone'
import type { MetasRep, PainelDoRepresentante, RepresentanteApi } from './representante-api'
import { aCaminho, separarRotulos, faixaPara, metaFalta, projetarCurva, simularFechamento } from './representante-carteira'
import { linkWhatsapp } from './representante-agenda'
import { useCrm } from './RepresentanteCrm'
import { ETAPAS, NOME_DO_PLANO, planoDoValor, type EtapaNegocio } from './representante-crm'
import { noIdioma } from './representante-modelos'

const reais = (v: number, casas = 2) => v.toLocaleString(localDaTela(), { style: 'currency', currency: 'BRL', minimumFractionDigits: casas, maximumFractionDigits: casas })
const pct = (v: number) => `${v.toLocaleString(localDaTela(), { maximumFractionDigits: 2 })}%`
const MES_CURTO = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
const MES_LONGO = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
const curto = (mes: string) => MES_CURTO[Number(mes.slice(5, 7)) - 1] ?? mes
const nomeDoMes = (mes: string) => `${MES_LONGO[Number(mes.slice(5, 7)) - 1]} de ${mes.slice(0, 4)}`
const milhar = (v: number) => (v >= 1000 ? `${(v / 1000).toLocaleString(localDaTela(), { maximumFractionDigits: 1 })}k` : String(Math.round(v)))

function Curva({ curva, meta, fechados = 0 }: { curva: ReturnType<typeof projetarCurva>; meta: number | null; fechados?: number }) {
  const { real, projecao, margem } = curva
  // Luiz, 13/12/2026 (13h18): com os fechados que ainda não pagaram, a partir do mês que vem.
  const comFechados = fechados > 0 ? projecao.map((m) => ({ ...m, valor: m.valor + fechados })) : []
  const todos = [...real, ...projecao]
  if (real.length === 0) return <p className="ad-mute">A curva aparece quando a sua carteira tiver o primeiro mês.</p>
  // Luiz, 13/12/2026 (17h15, "está tudo embolado"): os valores do fim ficam fora do desenho, à direita, sem se sobrepor;
  // "hoje" vai lá embaixo e o nome da meta no começo da linha dela.
  const W = 720, H = 240, esq = 46, dir = 82, topo = 18, baixo = 28
  const maior = Math.max(meta ?? 0, ...todos.map((x) => x.valor * 1.15), ...comFechados.map((x) => x.valor * 1.05), ...margem.map((x) => x.cima * 1.03), 100)
  const x = (i: number) => esq + (todos.length === 1 ? 0 : (i * (W - esq - dir)) / (todos.length - 1))
  const y = (v: number) => topo + (1 - v / maior) * (H - topo - baixo)
  const iHoje = real.length - 1
  const pts = (xs: Array<{ valor: number }>, de = 0) => xs.map((m, i) => `${x(i + de)},${y(m.valor)}`).join(' ')
  const faixaCima = margem.map((m, i) => `${x(i + real.length)},${y(m.cima)}`)
  const faixaBaixo = margem.map((m, i) => `${x(i + real.length)},${y(m.baixo)}`).reverse()
  const grade = [0, 0.25, 0.5, 0.75, 1].map((f) => f * maior)
  const ultP = projecao[projecao.length - 1], ultF = comFechados[comFechados.length - 1]
  const yFins = separarRotulos([ultF ? y(ultF.valor) : 0, ultP ? y(ultP.valor) : 0], 16)
  const fins = [ultF && { y: yFins[0], texto: reais(ultF.valor, 0), classe: 'rc-fim--fech' }, ultP && { y: ultF ? yFins[1] : y(ultP.valor), texto: reais(ultP.valor, 0), classe: 'rc-fim--proj' }].filter((f): f is { y: number; texto: string; classe: string } => !!f)
  return (
    <svg className="rc-curva" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Curva de crescimento: ${real.map((m) => `${curto(m.mes)} ${reais(m.valor, 0)}`).join(', ')}; projeção para ${curto(projecao[projecao.length - 1]?.mes ?? '')}: ${reais(projecao[projecao.length - 1]?.valor ?? 0, 0)}${comFechados.length ? `; com os fechados que ainda não pagaram: ${reais(comFechados[comFechados.length - 1].valor, 0)}` : ''}`}>
      {grade.map((v) => <g key={v}><line x1={esq} x2={W - dir} y1={y(v)} y2={y(v)} className="rc-grade" /><text x={esq - 8} y={y(v) + 4} textAnchor="end" className="rc-eixo">{milhar(v)}</text></g>)}
      {todos.map((m, i) => <text key={m.mes} x={x(i)} y={H - 8} textAnchor="middle" className="rc-eixo">{curto(m.mes)}</text>)}
      {margem.length > 0 && <polygon points={[`${x(iHoje)},${y(real[iHoje].valor)}`, ...faixaCima, ...faixaBaixo].join(' ')} className="rc-faixa" />}
      <line x1={x(iHoje)} x2={x(iHoje)} y1={topo} y2={H - baixo} className="rc-hoje" />
      <text x={x(iHoje) + 5} y={H - baixo - 6} className="rc-eixo">hoje</text>
      {meta !== null && <g><line x1={esq} x2={W - dir} y1={y(meta)} y2={y(meta)} className="rc-meta" /><text x={esq + 6} y={y(meta) - 6} className="rc-meta-txt">{`sua meta ${reais(meta, 0)}/mês`}</text></g>}
      <polyline points={pts(real)} className="rc-real" />
      {projecao.length > 0 && <polyline points={`${x(iHoje)},${y(real[iHoje].valor)} ${pts(projecao, real.length)}`} className="rc-proj" />}
      {comFechados.length > 0 && <polyline points={`${x(iHoje)},${y(real[iHoje].valor)} ${pts(comFechados, real.length)}`} className="rc-fech" />}
      {fins.map((f) => <text key={f.classe} x={x(todos.length - 1) + 8} y={f.y + 4} className={`rc-fim ${f.classe}`}>{f.texto}</text>)}
      {real.map((m, i) => <circle key={m.mes} cx={x(i)} cy={y(m.valor)} r={4} className="rc-ponto" />)}
    </svg>
  )
}

function Vendas({ p }: { p: PainelDoRepresentante }) {
  const hoje = new Date()
  const meses = Array.from({ length: 6 }, (_, i) => { const d = new Date(Date.UTC(hoje.getUTCFullYear(), hoje.getUTCMonth() - 5 + i, 1)); return d.toISOString().slice(0, 7) })
  const n = meses.map((m) => p.clientes.filter((c) => c.desde?.slice(0, 7) === m).length)
  const maior = Math.max(1, ...n)
  const W = 360, H = 150
  return (
    <svg className="rc-barras" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Clientes novos por mês: ${meses.map((m, i) => `${curto(m)} ${n[i]}`).join(', ')}`}>
      {meses.map((m, i) => {
        const h = (n[i] / maior) * 95
        const bx = 18 + i * 56
        return <g key={m}><rect x={bx} y={118 - h} width={34} height={Math.max(h, 2)} rx={6} className={i === 5 ? 'rc-barra--agora' : 'rc-barra'} /><text x={bx + 17} y={112 - h} textAnchor="middle" className="rc-num">{n[i]}</text><text x={bx + 17} y={138} textAnchor="middle" className="rc-eixo">{curto(m)}</text></g>
      })}
    </svg>
  )
}

function FormMetas({ api, metas, onSalvo, onFechar }: { api: RepresentanteApi; metas: MetasRep; onSalvo: (m: MetasRep) => void; onFechar: () => void }) {
  const txt = (v: number | null) => (v === null ? '' : String(v).replace('.', ','))
  const [d, setD] = useState({ receita: txt(metas.receita), clientes: txt(metas.clientes), reunioes: txt(metas.reunioes) })
  const [erro, setErro] = useState('')
  const num = (s: string) => (s.trim() === '' ? null : Number(s.replace(/\./g, '').replace(',', '.')))
  const salvar = async (e: FormEvent) => {
    e.preventDefault()
    const r = await api.salvarMetas({ receita: num(d.receita), clientes: num(d.clientes), reunioes: num(d.reunioes) })
    if (r.ok) onSalvo(r.metas); else setErro(r.mensagem)
  }
  return (
    <form className="rc-form" aria-label="Suas metas do mês" onSubmit={salvar}>
      <label className="nc-campo"><span className="nc-rot">Quanto quero receber no mês (R$)</span><input inputMode="decimal" value={d.receita} onChange={(e) => setD({ ...d, receita: e.target.value })} placeholder="1500" /></label>
      <label className="nc-campo"><span className="nc-rot">Clientes novos no mês</span><input inputMode="numeric" value={d.clientes} onChange={(e) => setD({ ...d, clientes: e.target.value })} placeholder="4" /></label>
      <label className="nc-campo"><span className="nc-rot">Reuniões no mês</span><input inputMode="numeric" value={d.reunioes} onChange={(e) => setD({ ...d, reunioes: e.target.value })} placeholder="12" /></label>
      {erro && <p role="alert" className="ad-erro">{erro}</p>}
      <div className="ad-linha"><button type="submit" className="ad-botao ad-botao--lime">Salvar as metas</button><button type="button" className="ad-botao" onClick={onFechar}>Não salvar</button></div>
      <p className="ad-mute2">Deixe em branco a meta que você não quer usar.</p>
    </form>
  )
}

const ABERTAS = ETAPAS.filter((e) => e.aberta)
const CHAVE_COLUNAS = 'atlas.representante.simulador-colunas'
// A escolha das colunas fica guardada neste aparelho (padrão: todas as abertas).
const lerColunas = (): EtapaNegocio[] => {
  try { const v = JSON.parse(localStorage.getItem(CHAVE_COLUNAS) ?? 'null'); if (Array.isArray(v)) return v.filter((x) => ABERTAS.some((e) => e.id === x)) } catch { /* sem escolha guardada */ }
  return ABERTAS.map((e) => e.id)
}
const guardarColunas = (v: EtapaNegocio[]) => { try { localStorage.setItem(CHAVE_COLUNAS, JSON.stringify(v)) } catch { /* vale só nesta carga */ } }

export function RecebimentosPainel({ api, p, podeMexer }: { api: RepresentanteApi; p: PainelDoRepresentante; podeMexer: boolean }) {
  const { crm } = useCrm(api)
  const [fechar, setFechar] = useState(50)
  const [colunas, setColunas] = useState<EtapaNegocio[]>(lerColunas)
  const alternarColuna = (e: EtapaNegocio) => setColunas((cs) => { const n = cs.includes(e) ? cs.filter((x) => x !== e) : [...cs, e]; guardarColunas(n); return n })
  const [metas, setMetas] = useState<MetasRep>(p.metas ?? { receita: null, clientes: null, reunioes: null })
  const [editando, setEditando] = useState(false)
  const [aviso, setAviso] = useState('')
  const [aba, setAba] = useState<'principal' | 'caminho' | 'meses'>('principal')
  const r = p.representante
  const faixas = p.faixas ?? [{ piso: 0, faixa: r.faixa }]
  const anterior = p.recebimentos.find((m) => m.fechado)
  const variacao = anterior && anterior.valor > 0 ? ((r.recebe_mes - anterior.valor) / anterior.valor) * 100 : null
  const recebido = p.recebimentos.filter((m) => m.fechado).reduce((s, m) => s + m.valor, 0)
  const pagando = p.clientes.filter((c) => c.situacao === 'em_dia').length
  const mesAgora = new Date().toISOString().slice(0, 7)
  const novosNoMes = p.clientes.filter((c) => c.desde?.slice(0, 7) === mesAgora).length
  const sim = simularFechamento(r, crm?.negocios ?? [], fechar, faixas, colunas)
  const proporcao = r.faturou_mes > 0 ? r.liquido_mes / r.faturou_mes : 1
  const curva = projetarCurva(p.recebimentos.map((m) => ({ mes: m.mes, valor: m.valor })), 6)
  const ultProj = curva.projecao[curva.projecao.length - 1]
  const m0 = curva.margem[0]
  const mN = curva.margem[curva.margem.length - 1]
  const vem = aCaminho(crm?.negocios ?? [], crm?.contatos ?? [], p.clientes, r.faixa, proporcao)
  const falta = metas.receita !== null ? metaFalta(metas.receita, r.recebe_mes, proporcao, faixaPara(r.faturou_mes, faixas)) : null
  const progresso = metas.receita ? Math.min(100, (r.recebe_mes / metas.receita) * 100) : 0
  return (
    <div className="rc">
      <div className="ad-titulo"><h1>Recebimentos</h1><span className="ad-mute">o que você ganhou, o que vem por aí e a sua meta</span></div>
      {aviso && <p role="status" className="ad-mute">{aviso}</p>}
      <div className="ad-kpis" role="group" aria-label="Seus números">
        <div className="ad-kpi"><span className="ad-kpi-nome">Você recebe neste mês</span><span className="ad-kpi-v">{reais(r.recebe_mes)}</span><span className={variacao !== null && variacao < 0 ? 'rc-desce' : 'rc-sobe'}>{variacao === null ? 'primeiro mês da carteira' : `${variacao >= 0 ? '↑' : '↓'} ${pct(Math.abs(Math.round(variacao)))} sobre o mês passado`}</span></div>
        <div className="ad-kpi"><span className="ad-kpi-nome">Já recebido</span><span className="ad-kpi-v">{reais(recebido)}</span><span className="ad-mute2">{`nos meses fechados (${p.recebimentos.filter((m) => m.fechado).length})`}</span></div>
        <div className="ad-kpi"><span className="ad-kpi-nome">Clientes pagando</span><span className="ad-kpi-v">{pagando.toLocaleString(localDaTela())}</span><span className="rc-sobe">{novosNoMes ? `+${novosNoMes} neste mês` : 'nenhum novo neste mês'}</span></div>
        <div className="ad-kpi"><span className="ad-kpi-nome">Sua faixa</span><span className="ad-kpi-v">{pct(r.faixa)}</span><span className="ad-mute2">{r.proxima ? `faltam ${reais(r.proxima.falta, 0)} de faturamento para ${pct(r.proxima.faixa)}` : 'a faixa mais alta'}</span></div>
      </div>

      {/* Luiz, 13/12/2026 (17h15): a tela em 3 abas. */}
      <div className="rc-abas" role="tablist" aria-label="Recebimentos">
        {([['principal', 'Principal'], ['caminho', `Fechados, a caminho${crm ? ` (${vem.itens.length})` : ''}`], ['meses', 'Mês a mês']] as const).map(([id, nome]) => <button key={id} type="button" role="tab" id={`rc-aba-${id}`} aria-selected={aba === id} aria-controls={`rc-painel-${id}`} onClick={() => setAba(id)}>{nome}</button>)}
      </div>
      <div role="tabpanel" id={`rc-painel-${aba}`} aria-labelledby={`rc-aba-${aba}`} className="rc-painel">
        {aba === 'principal' && <>
          <div className="rc-duas">
            <section className="ad-card" aria-label="Curva de crescimento">
              <div className="rc-cab"><b>Curva de crescimento</b><span className="ad-mute2">quanto você recebe por mês</span></div>
              <Curva curva={curva} meta={metas.receita} fechados={vem.porMes} />
              <ul className="rc-legenda" aria-label="O que cada linha do gráfico mostra">
                <li><i className="rc-sw rc-sw--real" aria-hidden="true" /><span><b>Linha cheia:</b> o que você recebeu de verdade, mês a mês.</span></li>
                <li><i className="rc-sw rc-sw--proj" aria-hidden="true" /><span><b>Tracejada:</b> {!ultProj ? 'a previsão aparece quando você tiver o primeiro mês de recebimento.' : curva.ritmo > 0 ? `nos últimos meses você cresceu em média ${reais(curva.ritmo, 0)} por mês. A tracejada continua esse ritmo: em ${nomeDoMes(ultProj.mes)} você chegaria a ${reais(ultProj.valor, 0)} por mês.` : `nos últimos meses o seu ganho não cresceu. A tracejada fica no valor de hoje (${reais(ultProj.valor, 0)} por mês) até você voltar a crescer.`}</span></li>
                <li><i className="rc-sw rc-sw--faixa" aria-hidden="true" /><span><b>Sombra verde:</b> {curva.variacao !== null && m0 && mN ? `a margem da previsão, tirada do seu histórico. De um mês para o outro, o seu ganho variou cerca de ${reais(curva.variacao, 0)} para mais ou para menos, fora do ritmo. Por isso o mês que vem deve ficar entre ${reais(m0.baixo, 0)} e ${reais(m0.cima, 0)}. A sombra abre com o tempo porque prever longe é mais incerto: em ${nomeDoMes(mN.mes)}, entre ${reais(mN.baixo, 0)} e ${reais(mN.cima, 0)}. É uma estimativa, não uma garantia.` : 'a margem da previsão aparece quando você tiver 3 meses de recebimento. Antes disso não dá para medir quanto o seu ganho varia de um mês para o outro.'}</span></li>
                {vem.porMes > 0 && <li><i className="rc-sw rc-sw--fech" aria-hidden="true" /><span><b>Pontilhada branca:</b> {`com os fechados que ainda não pagaram, quando pagarem: mais ${reais(vem.porMes, 0)} por mês (veja “Fechados, a caminho”).`}</span></li>}
                {metas.receita !== null && <li><i className="rc-sw rc-sw--meta" aria-hidden="true" /><span><b>Roxa:</b> {`a sua meta de ${reais(metas.receita, 0)} por mês.`}</span></li>}
              </ul>
            </section>
            <section className="ad-card" aria-label="E se eu fechar">
              <b>E se eu fechar…</b>
              <div className="rc-colunas" role="group" aria-label="Colunas do funil que entram na conta">
                {ABERTAS.map((e) => {
                  const n = (crm?.negocios ?? []).filter((x) => x.etapa === e.id).length
                  return <button key={e.id} type="button" className={`ag-chip rc-col ${e.classe}`} aria-pressed={colunas.includes(e.id)} onClick={() => alternarColuna(e.id)}><i className="crm-ponto" aria-hidden="true" />{e.nome}<b>{n}</b></button>
                })}
              </div>
              <p className="ad-mute2">{crm ? (colunas.length ? `Você tem ${reais(sim.emAberto, 0)} por mês em negócios abertos no funil (${sim.abertos === 1 ? '1 negócio' : `${sim.abertos} negócios`}), nas colunas marcadas.` : 'Marque ao menos uma coluna do funil para fazer a conta.') : 'Carregando o seu funil…'}</p>
              <label className="rc-regua"><span className="crm-so-leitor">Quanto do funil você fecha</span>
                <input type="range" min={0} max={100} step={10} value={fechar} onChange={(e) => setFechar(Number(e.target.value))} aria-label="Quanto do funil você fecha" aria-valuetext={`${fechar}%`} />
              </label>
              <p className="rc-centro">fechando <b>{`${fechar}%`}</b> do funil</p>
              <div className="rc-par">
                <div className="ad-kpi"><span className="ad-kpi-nome">Você passa a receber</span><span className="ad-kpi-v rc-lime">{`${reais(sim.recebe, 0)}/mês`}</span><span className="rc-sobe">{`+${reais(Math.max(0, sim.aMais), 0)}`}</span></div>
                <div className="ad-kpi"><span className="ad-kpi-nome">Sua faixa vira</span><span className="ad-kpi-v">{pct(sim.faixa)}</span><span className="ad-mute2">{sim.faixa > r.faixa ? 'sobe de faixa' : 'a mesma faixa'}</span></div>
              </div>
              <details className="rc-conta" open>
                <summary>Como a conta é feita</summary>
                <ol aria-label="Como a conta é feita">
                  <li>{`Entram os cartões das colunas marcadas que têm plano na ficha: ${sim.abertos === 1 ? '1 negócio' : `${sim.abertos} negócios`}${sim.semPlano ? `. ${sim.semPlano === 1 ? '1 sem plano ficou de fora' : `${sim.semPlano} sem plano ficaram de fora`}: escolha o plano na ficha para entrar` : ''}.`}</li>
                  <li>{`O plano anual conta 1/12 por mês (o Master anual de R$ 3.811,20 conta R$ 317,60). Somados: ${reais(sim.emAberto, 0)} por mês.`}</li>
                  <li>{`Fechando ${fechar}% disso, a sua carteira passa de ${reais(sim.faturaHoje, 0)} para ${reais(sim.faturaCom, 0)} por mês.`}</li>
                  <li>{`Você recebe ${pct(sim.faixa)} sobre o valor líquido (o que sobra depois das taxas do pagamento, hoje ${Math.round(sim.proporcao * 100)}% do valor): ${reais(sim.recebe, 0)} por mês.`}</li>
                  <li>“Fechou” não entra aqui: só conta quando o cliente paga pelo seu link e aparece em “Clientes pagando”.</li>
                </ol>
              </details>
            </section>
          </div>

          <div className="rc-duas">
            <section className="ad-card" aria-label="Suas metas">
              <div className="rc-cab"><b>Suas metas do mês</b>{podeMexer && !editando && <button type="button" className="ad-botao rc-pq" onClick={() => setEditando(true)}><Icone nome="alvo" tamanho={14} />{metas.receita === null && metas.clientes === null && metas.reunioes === null ? 'Criar metas' : 'Mudar as metas'}</button>}</div>
              {editando && <FormMetas api={api} metas={metas} onFechar={() => setEditando(false)} onSalvo={(m) => { setMetas(m); setEditando(false); setAviso('Metas salvas.') }} />}
              {!editando && metas.receita === null && metas.clientes === null && metas.reunioes === null && <p className="ad-mute">Ainda sem meta. Dê uma meta a você mesmo: quanto quer receber, quantos clientes novos e quantas reuniões no mês.</p>}
              {!editando && metas.receita !== null && (
                <div className="rc-meta" role="group" aria-label="Meta de receita">
                  <div className="rc-cab"><b className="ad-num">{reais(r.recebe_mes, 0)}</b><span className="ad-mute2">{`de ${reais(metas.receita, 0)}`}</span><b className="rc-lime">{`${Math.round(progresso)}%`}</b></div>
                  <div className="rc-trilho" aria-hidden="true"><i style={{ width: `${progresso}%` }} /></div>
                  <p className="ad-mute2">{falta && falta.falta > 0 ? `Faltam ${reais(falta.falta, 0)}: cerca de ${falta.team} ${falta.team === 1 ? 'cliente' : 'clientes'} no Team mensal ou ${falta.start} no Start.` : 'Meta batida. Que tal subir a meta do mês que vem?'}</p>
                </div>
              )}
              {!editando && metas.clientes !== null && <p className="ad-p">{`Clientes novos: ${novosNoMes} de ${metas.clientes}`}</p>}
              {!editando && metas.reunioes !== null && <p className="ad-p">{`Reuniões no mês: meta de ${metas.reunioes}. Veja as marcadas na Agenda.`}</p>}
            </section>
            <section className="ad-card" aria-label="Clientes novos por mês">
              <b>Clientes novos por mês</b>
              <Vendas p={p} />
            </section>
          </div>
        </>}
        {aba === 'caminho' && <>
          <section className="ad-card rc-caminho" aria-label="Fechados, a caminho">
            <div className="rc-cab"><b>Fechados, a caminho</b><b className="rc-lime ad-num">{crm ? `+${reais(vem.porMes, 0)}/mês quando pagarem` : ''}</b></div>
            <p className="ad-mute2">Clientes que você marcou como “Fechou” no funil e ainda não pagaram. Quando o pagamento entra pelo seu link, eles saem daqui e passam a contar em “Clientes pagando”.</p>
            {!crm && <p className="ad-mute">Carregando o seu funil…</p>}
            {crm && vem.itens.length === 0 && <p className="ad-mute">Nenhum cliente fechado esperando pagamento.</p>}
            {vem.itens.length > 0 && (
              <ul className="rc-fila">
                {vem.itens.map((it) => {
                  const pl = planoDoValor(it.negocio.valor)
                  const nome1 = it.nome.split(' ')[0]
                  return (
                    <li key={it.negocio.id}>
                      <span><b>{it.nome}</b><span className="ad-mute2">{pl ? `${NOME_DO_PLANO[pl.plano]} ${pl.ciclo}` : reais(it.negocio.valor)}</span></span>
                      <span className="ad-num">{`sua parte ${reais(it.suaParte, 0)}/mês`}</span>
                      {it.telefone
                        ? <a className="cr-acao cr-acao--texto" href={linkWhatsapp(it.telefone, noIdioma(`Oi, ${nome1}! Este é o meu link do Atlas para assinar: ${r.link}`, `Hi, ${nome1}! Here is my Atlas link to subscribe: ${r.link}`))} target="_blank" rel="noreferrer" aria-label={`Mandar o meu link para ${nome1}`}><Icone nome="whatsapp" tamanho={14} />Mandar o meu link</a>
                        : <span className="ad-mute2">sem WhatsApp na ficha</span>}
                    </li>
                  )
                })}
              </ul>
            )}
            {(vem.jaPagando > 0 || vem.semPlano > 0) && <p className="ad-mute2">{[vem.jaPagando ? `${vem.jaPagando === 1 ? '1 fechado já está pagando' : `${vem.jaPagando} fechados já estão pagando`} (já contam no mês)` : '', vem.semPlano ? `${vem.semPlano === 1 ? '1 sem plano' : `${vem.semPlano} sem plano`} na ficha (escolha o plano para entrar na conta)` : ''].filter(Boolean).join('. ')}.</p>}
          </section>
        </>}
        {aba === 'meses' && <>
          <section className="ad-card" aria-label="Recebimentos mês a mês">
            <b>Mês a mês</b>
            <div className="ad-tabela ad-tabela--cart ad-tabela--cab" aria-hidden="true"><span>Mês</span><span>Faixa</span><span className="ad-dir">Valor líquido da carteira</span><span className="ad-dir">Sua parte</span></div>
            {p.recebimentos.map((m) => (
              <div key={m.mes} className="ad-tabela ad-tabela--cart" role="group" aria-label={`${nomeDoMes(m.mes)}${m.fechado ? '' : ' (mês em andamento)'}`}>
                <span><b>{nomeDoMes(m.mes)}</b><br /><span className="ad-mute2">{m.fechado ? 'mês fechado' : 'mês em andamento, até hoje'}</span></span>
                <span><span className="rp-rot">Faixa</span><span className="ad-num">{pct(m.faixa)}</span></span>
                <span className="ad-dir"><span className="rp-rot">Valor líquido da carteira</span><span className="ad-num">{reais(m.liquido)}</span></span>
                <span className="ad-dir"><span className="rp-rot">Sua parte</span><span className="ad-num">{reais(m.valor)}</span></span>
              </div>
            ))}
            <p className="ad-mute2">O pagamento é liberado uma vez por mês, depois que a nota fiscal do mês é conferida. Sem a nota, o valor fica guardado até ela chegar. O envio da nota por este painel ainda não está disponível.</p>
          </section>
        </>}
      </div>
    </div>
  )
}
