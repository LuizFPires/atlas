// Carteira, Recebimentos e Mapa do representante (Luiz, 13/12/2026): as contas das telas, em funções puras.
import type { ConversaRep } from './representante-agenda'
import type { MeuCliente } from './representante-api'
import { etapaDe, planoDoValor, type Contato, type EtapaNegocio, type Negocio } from './representante-crm'

const DIA = 86_400_000

export interface Lead { contato: Contato; negocio: Negocio | null; etapa: EtapaNegocio | null; reuniao: ConversaRep | null; diasSemContato: number; retornoVencido: boolean }

/** Os leads (quem ainda não fechou), com etapa do funil, reunião marcada, dias sem contato e retorno vencido. */
export function enriquecerLeads(contatos: Contato[], negocios: Negocio[], reunioes: ConversaRep[], agora: Date = new Date()): Lead[] {
  const hoje = new Date(agora.getTime() - 3 * 3600_000).toISOString().slice(0, 10)
  return contatos.flatMap((c) => {
    const ns = negocios.filter((n) => n.contato_id === c.id)
    const aberto = ns.find((n) => etapaDe(n.etapa).aberta) ?? null
    if (!aberto && (c.situacao === 'convertido' || ns.some((n) => n.etapa === 'ganho'))) return []
    const negocio = aberto ?? ns[0] ?? null
    const reuniao = reunioes.find((r) => (negocio && r.negocio_id === negocio.id) || (!!c.email && r.email === c.email)) ?? null
    const desde = new Date(c.ultimo_contato ?? c.criado_em).getTime()
    return [{ contato: c, negocio, etapa: negocio?.etapa ?? null, reuniao, diasSemContato: Math.max(0, Math.floor((agora.getTime() - desde) / DIA)), retornoVencido: !!aberto?.prazo && aberto.prazo < hoje }]
  })
}

/** O que o negócio rende por mês: plano anual vira 1/12 do valor; o resto fica como está. */
export function mensalDoNegocio(valor: number): number {
  const p = planoDoValor(valor)
  return p?.ciclo === 'anual' ? Math.round((valor / 12) * 100) / 100 : valor
}

export const faixaPara = (faturamento: number, faixas: Array<{ piso: number; faixa: number }>) => [...faixas].sort((a, b) => b.piso - a.piso).find((f) => faturamento >= f.piso)?.faixa ?? faixas[0]?.faixa ?? 20

/** "E se eu fechar X% do funil": quanto entra a mais por mês, a faixa e quanto o representante passa a receber. É estimativa. */
export function simularFechamento(r: { faturou_mes: number; liquido_mes: number; recebe_mes: number }, negocios: Negocio[], pct: number, faixas: Array<{ piso: number; faixa: number }>, etapas?: readonly EtapaNegocio[]) {
  // Luiz, 13/12/2026 (12h51): o representante escolhe as colunas que entram (padrão: todas as abertas).
  const naConta = negocios.filter((n) => etapaDe(n.etapa).aberta && (!etapas || etapas.includes(n.etapa)))
  const abertos = naConta.filter((n) => n.valor > 0)
  const emAberto = abertos.reduce((s, n) => s + mensalDoNegocio(n.valor), 0)
  const extraMes = Math.round(emAberto * (pct / 100) * 100) / 100
  const fat = r.faturou_mes + extraMes
  const faixa = faixaPara(fat, faixas)
  const proporcao = r.faturou_mes > 0 ? r.liquido_mes / r.faturou_mes : 1
  const recebe = Math.round(fat * proporcao * (faixa / 100) * 100) / 100
  return { abertos: abertos.length, semPlano: naConta.length - abertos.length, emAberto: Math.round(emAberto * 100) / 100, extraMes, faixa, recebe, aMais: Math.round((recebe - r.recebe_mes) * 100) / 100, faturaHoje: r.faturou_mes, faturaCom: Math.round(fat * 100) / 100, proporcao }
}

const mesMais = (mes: string, n: number) => { const [a, m] = mes.split('-').map(Number); const d = new Date(Date.UTC(a, m - 1 + n, 1)); return d.toISOString().slice(0, 7) }

/**
 * Curva de crescimento: os meses que já foram (do mais velho ao mais novo) e `adiante` meses pelo ritmo médio dos últimos 3.
 * Luiz, 13/12/2026 (13h27): a margem (a sombra) sai do histórico de cada um, e não de um número fixo: o quanto o ganho dele
 * variou de um mês para o outro (desvio padrão das variações, últimos até 6 meses), abrindo com a raiz dos meses à frente
 * (prever longe é mais incerto). Com menos de 3 meses não há como medir: sem sombra.
 */
export function projetarCurva(meses: Array<{ mes: string; valor: number }>, adiante = 6) {
  const real = [...meses].sort((a, b) => a.mes.localeCompare(b.mes))
  const vazio = { real, projecao: [] as Array<{ mes: string; valor: number }>, margem: [] as Array<{ mes: string; baixo: number; cima: number }>, ritmo: 0, variacao: null as number | null }
  if (!real.length) return vazio
  const ult = real[real.length - 1]
  const base = real[Math.max(0, real.length - 4)]
  const passos = real.length - 1 - Math.max(0, real.length - 4)
  const ritmo = passos > 0 ? Math.max(0, (ult.valor - base.valor) / passos) : 0
  const projecao = Array.from({ length: adiante }, (_, i) => ({ mes: mesMais(ult.mes, i + 1), valor: Math.round((ult.valor + ritmo * (i + 1)) * 100) / 100 }))
  const deltas = real.slice(-7).slice(1).map((m, i) => m.valor - real.slice(-7)[i].valor)
  if (deltas.length < 2) return { ...vazio, projecao, ritmo }
  const media = deltas.reduce((a, b) => a + b, 0) / deltas.length
  const variacao = Math.sqrt(deltas.reduce((a, d) => a + (d - media) ** 2, 0) / (deltas.length - 1))
  const margem = projecao.map((m, i) => { const folga = variacao * Math.sqrt(i + 1); return { mes: m.mes, baixo: Math.max(0, m.valor - folga), cima: m.valor + folga } })
  return { real, projecao, margem, ritmo, variacao }
}

/** Meta de receita: quanto falta e quantos clientes no Team (ou no Start) mensal fecham a diferença, na faixa de hoje. */
export function metaFalta(meta: number, recebe: number, proporcaoLiquido: number, faixa: number) {
  const falta = Math.max(0, Math.round((meta - recebe) * 100) / 100)
  const por = (preco: number) => (falta > 0 ? Math.ceil(falta / (preco * proporcaoLiquido * (faixa / 100))) : 0)
  return { falta, team: por(297), start: por(197) }
}

// ── Tarefas do dia (Luiz, 13/12/2026) ──
export type TipoTarefa = 'reuniao' | 'retorno' | 'atrasado' | 'parado' | 'esquecido'
export interface Tarefa { id: string; tipo: TipoTarefa; titulo: string; contatoId?: string; conversaId?: string; telefone?: string | null; email?: string | null; nome: string }

const diaMes = (dia: string) => dia.split('-').reverse().slice(0, 2).join('/')
/** O que fazer hoje, na ordem: reuniões de hoje, retornos vencidos ou de hoje, clientes atrasados, clientes parados e leads
 *  esquecidos (sem contato há 7+ dias). Parados e esquecidos: no máximo 3 de cada, os piores primeiro. */
export function tarefasDoDia({ leads, clientes, reunioes, agora = new Date() }: { leads: Lead[]; clientes: MeuCliente[]; reunioes: ConversaRep[]; agora?: Date }): Tarefa[] {
  const hoje = new Date(agora.getTime() - 3 * 3600_000).toISOString().slice(0, 10)
  const t: Tarefa[] = []
  for (const r of [...reunioes].filter((r) => r.dia === hoje).sort((a, b) => a.inicio.localeCompare(b.inicio))) t.push({ id: `reuniao:${r.id}`, tipo: 'reuniao', titulo: `Reunião com ${r.nome} às ${r.hora}`, conversaId: r.id, nome: r.nome, telefone: r.whatsapp, email: r.email })
  const comRetorno = leads.filter((l) => l.negocio?.prazo && etapaDe(l.negocio.etapa).aberta && l.negocio.prazo <= hoje).sort((a, b) => a.negocio!.prazo!.localeCompare(b.negocio!.prazo!))
  for (const l of comRetorno) t.push({ id: `retorno:${l.negocio!.id}`, tipo: 'retorno', titulo: `Retorno de ${l.contato.nome} (${l.negocio!.prazo === hoje ? 'hoje' : `venceu ${diaMes(l.negocio!.prazo!)}`})`, contatoId: l.contato.id, nome: l.contato.nome, telefone: l.contato.telefone, email: l.contato.email })
  for (const c of clientes.filter((c) => c.situacao === 'atrasada' || c.situacao === 'pausada')) t.push({ id: `atrasado:${c.email}`, tipo: 'atrasado', titulo: `${c.nome} está com o pagamento atrasado`, nome: c.nome, email: c.email })
  const parados = clientes.filter((c) => c.situacao !== 'cancelada' && c.situacao !== 'atrasada' && c.situacao !== 'pausada' && c.uso === 'parado').sort((a, b) => (a.ultimo_uso ?? '').localeCompare(b.ultimo_uso ?? '')).slice(0, 3)
  for (const c of parados) t.push({ id: `parado:${c.email}`, tipo: 'parado', titulo: `${c.nome} parou de usar o Atlas`, nome: c.nome, email: c.email })
  const comTarefa = new Set(t.map((x) => x.contatoId).filter(Boolean))
  const esquecidos = leads.filter((l) => l.diasSemContato >= 7 && !comTarefa.has(l.contato.id) && (!l.etapa || etapaDe(l.etapa).aberta)).sort((a, b) => b.diasSemContato - a.diasSemContato).slice(0, 3)
  for (const l of esquecidos) t.push({ id: `esquecido:${l.contato.id}`, tipo: 'esquecido', titulo: `${l.contato.nome} está sem contato há ${l.diasSemContato} dias`, contatoId: l.contato.id, nome: l.contato.nome, telefone: l.contato.telefone, email: l.contato.email })
  return t
}

/**
 * Luiz, 13/12/2026 (13h18): previsibilidade. Cartões em "Fechou" (com plano) cujo contato ainda não aparece pagando
 * (mesmo e-mail entre os clientes em dia): quanto da parte dele vem por mês quando pagarem, na faixa e no líquido de hoje.
 */
export function aCaminho(negocios: Negocio[], contatos: Contato[], clientes: MeuCliente[], faixa: number, proporcaoLiquido: number) {
  const pagando = new Set(clientes.filter((c) => c.situacao === 'em_dia').map((c) => c.email.trim().toLowerCase()))
  const porId = new Map(contatos.map((c) => [c.id, c]))
  const fechados = negocios.filter((n) => n.etapa === 'ganho')
  let jaPagando = 0
  let semPlano = 0
  const itens: Array<{ negocio: Negocio; nome: string; telefone: string | null; mensal: number; suaParte: number }> = []
  for (const n of fechados) {
    const c = n.contato_id ? porId.get(n.contato_id) : undefined
    if (c?.email && pagando.has(c.email.trim().toLowerCase())) { jaPagando++; continue }
    if (!(n.valor > 0)) { semPlano++; continue }
    const mensal = mensalDoNegocio(n.valor)
    itens.push({ negocio: n, nome: c?.nome ?? n.contato_nome ?? n.titulo, telefone: c?.telefone ?? null, mensal, suaParte: Math.round(mensal * proporcaoLiquido * (faixa / 100) * 100) / 100 })
  }
  return { itens, jaPagando, semPlano, porMes: Math.round(itens.reduce((s, i) => s + i.suaParte, 0) * 100) / 100 }
}

/** Afasta rótulos verticais que ficariam um em cima do outro (a pelo menos `min` px), mantendo o meio dos dois. */
export function separarRotulos(ys: number[], min: number): number[] {
  if (ys.length !== 2) return ys
  const [a, b] = ys
  if (Math.abs(a - b) >= min) return ys
  const meio = (a + b) / 2, sobe = a <= b ? -1 : 1
  return [meio + (sobe * min) / 2, meio - (sobe * min) / 2]
}
