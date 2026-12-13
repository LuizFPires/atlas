// Análises do representante (Luiz, 13/12/2026, 14h24 e 14h54): as 7 ideias do "modo Analytics" das referências de CRM,
// em funções puras. Regras fixas, sem IA. Os meses são sempre os de Brasília (UTC−3).
import type { Anotacao, MeuCliente, MeuMes } from './representante-api'
import { ETAPAS, TIPOS_ATIVIDADE, valorDoPlano, type Atividade, type Contato, type EtapaNegocio, type Negocio, type TipoAtividade } from './representante-crm'
import { mensalDoNegocio } from './representante-carteira'

const FUSO = 3 * 3600_000
const DIA = 86_400_000
const r2 = (v: number) => Math.round(v * 100) / 100

/** O mês (AAAA-MM) de uma data, no horário de Brasília. */
export const mesDe = (iso: string | Date) => new Date(new Date(iso).getTime() - FUSO).toISOString().slice(0, 7)
const mesMais = (mes: string, n: number) => { const [a, m] = mes.split('-').map(Number); return new Date(Date.UTC(a, m - 1 + n, 1)).toISOString().slice(0, 7) }

export type PeriodoFixo = 3 | 6 | 12 | 24
export const PERIODOS: ReadonlyArray<{ id: PeriodoFixo; nome: string }> = [{ id: 3, nome: '3 meses' }, { id: 6, nome: '6 meses' }, { id: 12, nome: '12 meses' }, { id: 24, nome: '2 anos' }]

/** Os últimos `n` meses, terminando no mês de agora, do mais velho ao mais novo. */
export function mesesDoPeriodo(n: PeriodoFixo, agora: Date = new Date()): string[] {
  const fim = mesDe(agora)
  return Array.from({ length: n }, (_, i) => mesMais(fim, i - n + 1))
}

/** Período livre ("Escolher…", Luiz 14h54): de / até em dias (AAAA-MM-DD). Ordem trocada se vier invertida; no máximo 60 meses. */
export function mesesEntre(de: string, ate: string): string[] {
  if (!/^\d{4}-\d{2}/.test(de) || !/^\d{4}-\d{2}/.test(ate)) return []
  let [a, b] = [de.slice(0, 7), ate.slice(0, 7)]
  if (a > b) [a, b] = [b, a]
  const meses: string[] = []
  for (let m = a; m <= b && meses.length < 60; m = mesMais(m, 1)) meses.push(m)
  return meses.length === 60 ? meses.slice(-60) : meses
}

export const periodoAnterior = (meses: string[]) => (meses.length ? Array.from({ length: meses.length }, (_, i) => mesMais(meses[0], i - meses.length)) : [])
const variacao = (agora: number, antes: number) => (antes > 0 ? Math.round(((agora - antes) / antes) * 100) : null)

/** Ideia 2 — "Você recebeu": quanto entrou para ele em cada mês do período, quantos clientes pagaram e a variação. */
export function serieRecebido(recebimentos: MeuMes[], meses: string[]) {
  const por = new Map(recebimentos.map((m) => [m.mes, m]))
  const pontos = meses.map((mes) => ({ mes, valor: por.get(mes)?.valor ?? 0, clientes: por.get(mes)?.pagantes ?? null }))
  const total = r2(pontos.reduce((s, p) => s + p.valor, 0))
  const antes = periodoAnterior(meses).map((m) => por.get(m)).filter((m): m is MeuMes => !!m)
  const totalAntes = antes.reduce((s, m) => s + m.valor, 0)
  return { pontos, total, variacao: antes.length ? variacao(total, totalAntes) : null, antes: antes.length ? r2(totalAntes) : null }
}

export type Indicador = 'clientes_novos' | 'taxa' | 'reunioes' | 'leads_novos'
export const INDICADORES: ReadonlyArray<{ id: Indicador; nome: string; explica: string }> = [
  { id: 'clientes_novos', nome: 'Clientes novos', explica: 'Quem virou cliente em cada mês, pela data da compra.' },
  { id: 'taxa', nome: 'Taxa de fechamento', explica: 'Dos cartões que saíram do funil no mês, quantos foram para “Fechou”: Fechou ÷ (Fechou + Perdeu).' },
  { id: 'reunioes', nome: 'Reuniões', explica: 'Conversas marcadas na sua agenda em cada mês (as canceladas não contam).' },
  { id: 'leads_novos', nome: 'Leads novos', explica: 'Contatos novos na sua carteira em cada mês.' },
]
export type Serie = Array<{ mes: string; v: number }>

/** Quando o cartão foi para uma coluna; sem o registro (cartão antigo), vale a data de criação. */
const quandoFoi = (n: Negocio, e: EtapaNegocio) => n.etapas_em?.[e] ?? n.criado_em

function contarPorMes(datas: Array<string | null | undefined>, meses: string[]): Serie {
  const c = new Map(meses.map((m) => [m, 0]))
  for (const d of datas) if (d) { const m = mesDe(d); if (c.has(m)) c.set(m, c.get(m)! + 1) }
  return meses.map((mes) => ({ mes, v: c.get(mes)! }))
}

/** Ideia 3 — quatro indicadores, cada um mês a mês, com o total do período e a variação contra o período anterior. */
export function indicadores(d: { clientes: MeuCliente[]; contatos: Pick<Contato, 'criado_em'>[]; negocios: Negocio[]; reunioes: Array<{ mes: string; quantas: number }> }, meses: string[]) {
  const antes = periodoAnterior(meses)
  const soma = (s: Serie) => s.reduce((t, x) => t + x.v, 0)
  const contagem = (datas: Array<string | null | undefined>) => { const s = contarPorMes(datas, meses); const t = soma(s), a = soma(contarPorMes(datas, antes)); return { total: t, porMes: s, variacao: variacao(t, a), antes: a as number | null } }
  const reu = new Map(d.reunioes.map((r) => [r.mes, r.quantas]))
  const reuS = (ms: string[]) => ms.map((mes) => ({ mes, v: reu.get(mes) ?? 0 }))
  const ganhos = d.negocios.filter((n) => n.etapa === 'ganho').map((n) => quandoFoi(n, 'ganho'))
  const perdidos = d.negocios.filter((n) => n.etapa === 'perdido').map((n) => quandoFoi(n, 'perdido'))
  const taxaDe = (ms: string[]) => {
    const g = contarPorMes(ganhos, ms), p = contarPorMes(perdidos, ms)
    const porMes = ms.map((mes, i) => ({ mes, v: g[i].v + p[i].v ? Math.round((g[i].v / (g[i].v + p[i].v)) * 100) : 0 }))
    const tg = soma(g), tp = soma(p)
    return { porMes, total: tg + tp ? r2((tg / (tg + tp)) * 100) : 0, base: tg + tp }
  }
  const tx = taxaDe(meses), txAntes = taxaDe(antes)
  return {
    clientes_novos: contagem(d.clientes.map((c) => c.desde)),
    taxa: { total: tx.total, porMes: tx.porMes, variacao: txAntes.base ? Math.round(tx.total - txAntes.total) : null, antes: txAntes.base ? txAntes.total : null },
    reunioes: { total: soma(reuS(meses)), porMes: reuS(meses), variacao: variacao(soma(reuS(meses)), soma(reuS(antes))), antes: soma(reuS(antes)) as number | null },
    leads_novos: contagem(d.contatos.map((c) => c.criado_em)),
  }
}

/** Os níveis do funil, na ordem: as colunas abertas e "Fechou" no fim. */
export const NIVEIS: ReadonlyArray<{ etapa: EtapaNegocio; nome: string }> = ETAPAS.filter((e) => e.id !== 'perdido').map((e) => ({ etapa: e.id, nome: e.id === 'ganho' ? 'Fechou' : e.nome }))
const ORDEM = new Map(NIVEIS.map((n, i) => [n.etapa, i]))

/** Até que nível o cartão chegou: a coluna mais funda por onde passou (pular coluna conta como ter passado por ela). */
export function alcance(n: Negocio): number {
  let k = n.etapa === 'perdido' ? 0 : ORDEM.get(n.etapa) ?? 0
  for (const e of Object.keys(n.etapas_em ?? {}) as EtapaNegocio[]) if (ORDEM.has(e)) k = Math.max(k, ORDEM.get(e)!)
  return k
}

/** Ideia 4 — o funil dos cartões criados no período: quantos chegaram em cada nível, quem se perdeu e quanto rende. */
export function funilDoPeriodo(negocios: Negocio[], meses: string[]) {
  const set = new Set(meses)
  const doPeriodo = negocios.filter((n) => set.has(mesDe(n.criado_em)))
  const alc = new Map(doPeriodo.map((n) => [n.id, alcance(n)]))
  const niveis = NIVEIS.map((nv, k) => {
    const pessoas = doPeriodo.filter((n) => alc.get(n.id)! >= k)
    return { etapa: nv.etapa, nome: nv.nome, quantos: pessoas.length, pessoas, passam: null as number | null, perderam: 0 }
  })
  niveis.forEach((n, k) => { if (k && niveis[k - 1].quantos) { n.passam = Math.round((n.quantos / niveis[k - 1].quantos) * 100); n.perderam = niveis[k - 1].quantos - n.quantos } })
  const perdas = niveis.map((n) => n.perderam)
  const maior = Math.max(0, ...perdas)
  const ganhos = niveis[niveis.length - 1].pessoas
  const dias = ganhos.map((n) => (new Date(quandoFoi(n, 'ganho')).getTime() - new Date(n.criado_em).getTime()) / DIA).filter((d) => d >= 0).sort((a, b) => a - b)
  const meio = dias.length ? (dias.length % 2 ? dias[(dias.length - 1) / 2] : (dias[dias.length / 2 - 1] + dias[dias.length / 2]) / 2) : null
  return {
    niveis,
    entraram: niveis[0].quantos,
    fecharam: ganhos.length,
    conversao: niveis[0].quantos ? Math.round((ganhos.length / niveis[0].quantos) * 100) : 0,
    diasAteFechar: meio === null ? null : Math.round(meio),
    valorMes: r2(ganhos.reduce((s, n) => s + mensalDoNegocio(n.valor), 0)),
    maiorPerda: maior > 0 ? perdas.indexOf(maior) : null,
  }
}
export type FunilDoPeriodo = ReturnType<typeof funilDoPeriodo>

export type FiltroCliente = 'todos' | 'pagos' | 'atrasados' | 'cancelados'
export type OrdemCliente = 'valor' | 'nome' | 'situacao'
const semAcento = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
const PESO: Record<MeuCliente['situacao'], number> = { atrasada: 0, pausada: 1, em_dia: 2, cancelada: 3 }

/** Ideia 5 — os clientes deste mês: busca (sem acento), filtro pela situação e ordem. */
export function filtrarClientesDoMes(clientes: MeuCliente[], busca: string, filtro: FiltroCliente, ordem: OrdemCliente): MeuCliente[] {
  const b = semAcento(busca.trim())
  const ok = (c: MeuCliente) => filtro === 'todos' || (filtro === 'pagos' ? c.situacao === 'em_dia' : filtro === 'atrasados' ? c.situacao === 'atrasada' : c.situacao === 'cancelada')
  const lista = clientes.filter((c) => ok(c) && (!b || semAcento(`${c.nome} ${c.cidade ?? ''} ${c.email}`).includes(b)))
  return lista.sort((a, x) => (ordem === 'valor' ? x.pagou_mes - a.pagou_mes || x.rende_mes - a.rende_mes : ordem === 'situacao' ? PESO[a.situacao] - PESO[x.situacao] : 0) || a.nome.localeCompare(x.nome, 'pt-BR'))
}

/** Quanto um cliente rende por mês pelo plano (anual vira 1/12). Cancelado ou sem plano: zero. */
export function mensalDoCliente(c: MeuCliente): number {
  if (c.situacao === 'cancelada' || !c.plano) return 0
  return c.ciclo === 'anual' ? r2(valorDoPlano(c.plano, 'anual') / 12) : valorDoPlano(c.plano, 'mensal')
}

/** Ideia 7 — "Revenue by city": quanto cada cidade rende por mês, sem os cancelados. */
export function receitaPorCidade(clientes: MeuCliente[]) {
  const m = new Map<string, { cidade: string; uf: string; clientes: number; receita: number }>()
  for (const c of clientes) {
    if (c.situacao === 'cancelada' || !c.cidade || !c.uf) continue
    const k = `${c.cidade}|${c.uf}`
    const x = m.get(k) ?? { cidade: c.cidade, uf: c.uf, clientes: 0, receita: 0 }
    x.clientes += 1; x.receita = r2(x.receita + mensalDoCliente(c)); m.set(k, x)
  }
  return [...m.values()].sort((a, b) => b.receita - a.receita || a.cidade.localeCompare(b.cidade, 'pt-BR'))
}

/** Aba Atividade — o que ele registrou no período (ligações, WhatsApp, e-mails, reuniões, anotações). */
export function contarAtividades(atividades: Array<Atividade | Anotacao>, meses: string[]) {
  const set = new Set(meses)
  const doPeriodo = atividades.filter((a) => set.has(mesDe(a.ocorreu_em)))
  const porTipo = Object.fromEntries(TIPOS_ATIVIDADE.map((t) => [t.id, 0])) as Record<TipoAtividade, number>
  for (const a of doPeriodo) porTipo[a.tipo] = (porTipo[a.tipo] ?? 0) + 1
  return { total: doPeriodo.length, porTipo, porMes: contarPorMes(doPeriodo.map((a) => a.ocorreu_em), meses) }
}

/** Ideia 6 — tarefas do "Para fazer hoje" marcadas como feitas neste aparelho, nos últimos `dias` dias. */
export function feitasNosUltimosDias(ler: (dia: string) => number, agora: Date = new Date(), dias = 30): number {
  const hoje = new Date(agora.getTime() - FUSO)
  let total = 0
  for (let i = 0; i < dias; i++) total += ler(new Date(hoje.getTime() - i * DIA).toISOString().slice(0, 10))
  return total
}
