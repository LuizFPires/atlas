// M81 (Luiz, 30/11/2026) — trocar de plano por dentro do Atlas (no portal "Minha conta", que abre no computador e no celular).
// Regras do Luiz:
//  - Subir (Start→Team, Team→Master, ou mensal→anual no mesmo plano): vale NA HORA e cobra só a diferença proporcional.
//  - Descer (Master→Team, ou anual→mensal): vale no FIM do ciclo já pago, sem devolução. Se houver mais computadores ligados
//    do que o plano novo deixa, o dono escolhe quais desligam no dia.
// Plano decide primeiro (mais computadores = subir); no mesmo plano, o ciclo decide (anual = subir).
// A cobrança é sempre a mesma assinatura na conta de pagamento da licença: nunca abre uma segunda assinatura.
import { clienteLogado, type DepsPortal } from './portal.ts'
import { COMPUTADORES, type Plano } from './planos.ts'
import { cicloDe, type CicloPlano, type DepsPagamento, planoDe, valorDoPlano } from './pagamento/config.ts'
import type { PrecoNovo } from './pagamento/stripe-api.ts'
import { type Ativacao, ErroRegra, type Licenca } from './tipos.ts'
import { contaEhAsaas, descerAsaas, desfazerAsaas, previaAsaas, subirAsaas } from './pagamento/troca-plano-asaas.ts'

const ORDEM: Record<Plano, number> = { start: 0, team: 1, master: 2 }
export type Direcao = 'subir' | 'descer' | 'igual'

export function direcaoDaTroca(de: { plano: Plano; ciclo: CicloPlano }, para: { plano: Plano; ciclo: CicloPlano }): Direcao {
  if (ORDEM[para.plano] !== ORDEM[de.plano]) return ORDEM[para.plano] > ORDEM[de.plano] ? 'subir' : 'descer'
  if (para.ciclo === de.ciclo) return 'igual'
  return para.ciclo === 'anual' ? 'subir' : 'descer'
}

const precoNovo = (plano: Plano, ciclo: CicloPlano): PrecoNovo => ({ centavos: Math.round(valorDoPlano(plano, ciclo) * 100), intervalo: ciclo === 'anual' ? 'year' : 'month' })
const meta = (plano: Plano, ciclo: CicloPlano) => ({ atlas_tipo: 'assinatura', atlas_plano: plano, atlas_ciclo: ciclo })

/** O que o portal mostra do plano: nunca refs do gateway. */
export interface PlanoPortal {
  plano: Plano
  ciclo: CicloPlano
  valor: number
  computadores: number
  /** Troca agendada para o fim do ciclo (descer). */
  pendente: { plano: Plano; ciclo: CicloPlano; em: Date; desligar: number } | null
  /** Só licença paga, ativa e com a assinatura de plano em dia troca por aqui. */
  pode_trocar: boolean
}

export async function planoNoPortal(d: DepsPortal, l: Licenca): Promise<PlanoPortal> {
  const { plano, ciclo } = await d.store.planoDaLicenca(l.id)
  const p = await d.store.trocaPlanoPendente(l.id)
  return {
    plano, ciclo, valor: valorDoPlano(plano, ciclo), computadores: COMPUTADORES[plano],
    pendente: p ? { plano: p.plano, ciclo: p.ciclo, em: p.em, desligar: p.desligar.length } : null,
    pode_trocar: podeTrocar(l),
  }
}

const podeTrocar = (l: Licenca) => l.tipo !== 'cortesia' && l.status === 'ativa' && !!l.gateway_assinatura_ref && !!l.conta_gateway_id && !l.mensalidade_encerra_em

async function stripeDa(d: DepsPagamento, l: Licenca) {
  const conta = l.conta_gateway_id ? await d.store.contaGateway(l.conta_gateway_id) : null
  const sk = conta ? await d.segredos.chaveSecreta(conta.segredo_ref) : null
  if (!sk) throw new ErroRegra('gateway_nao_configurado', 'A troca de plano está indisponível por um ajuste do nosso lado. Nada mudou no seu plano. Tente de novo mais tarde.', 503)
  return d.stripe(sk)
}

function pedidoValido(l: Licenca, plano: unknown, ciclo: unknown) {
  if (!podeTrocar(l)) {
    throw new ErroRegra('sem_troca', l.status === 'ativa'
      ? 'Este plano não pode ser trocado por aqui (teste grátis, cortesia ou assinatura cancelada). Para contratar, use a página de planos.'
      : 'Coloque o pagamento em dia primeiro. Depois a troca de plano aparece aqui.', 409)
  }
  const p = planoDe(plano)
  const c = cicloDe(ciclo)
  if (!p || !c) throw new ErroRegra('plano_invalido', 'Escolha um dos planos: Start, Team ou Master, mensal ou anual.', 400)
  return { plano: p, ciclo: c }
}

/** Ativações ligadas, as mais antigas primeiro (a ordem em que aparecem no portal). */
const ligadas = async (d: DepsPortal | DepsPagamento, lid: string) => [...(await d.store.ativacoesAtivas(lid))].sort((a, b) => a.ativado_em.getTime() - b.ativado_em.getTime())

/** Prévia: o que acontece se trocar (sem mexer em nada). */
export async function previaTroca(d: DepsPortal, jwt: string, plano: unknown, ciclo: unknown) {
  const { licenca: l } = await clienteLogado(d, jwt)
  const para = pedidoValido(l, plano, ciclo)
  const de = await d.store.planoDaLicenca(l.id)
  const direcao = direcaoDaTroca(de, para)
  if (direcao === 'igual') return { direcao, valor: valorDoPlano(para.plano, para.ciclo) }
  if (await contaEhAsaas(d, l)) {
    const r = await previaAsaas(d, l, de, para, direcao)
    if (direcao === 'subir') return { direcao, valor: valorDoPlano(para.plano, para.ciclo), ...r }
    const ativos = await ligadas(d, l.id)
    return { direcao, valor: valorDoPlano(para.plano, para.ciclo), muda_em: (r as { muda_em: Date }).muda_em, desligar_quantos: Math.max(0, ativos.length - COMPUTADORES[para.plano]) }
  }
  const st = await stripeDa(d, l)
  const a = await st.lerAssinatura(l.gateway_assinatura_ref as string)
  if (direcao === 'subir') {
    const centavos = l.gateway_cliente_ref ? await st.previaDaDiferenca(l.gateway_assinatura_ref as string, l.gateway_cliente_ref, a.item_id, precoNovo(para.plano, para.ciclo)) : null
    return { direcao, valor: valorDoPlano(para.plano, para.ciclo), cobra_agora: centavos === null ? null : centavos / 100 }
  }
  const ativos = await ligadas(d, l.id)
  return { direcao, valor: valorDoPlano(para.plano, para.ciclo), muda_em: a.fim_periodo, desligar_quantos: Math.max(0, ativos.length - COMPUTADORES[para.plano]) }
}

/**
 * Troca de verdade. Exige `confirmar: true` (um clique perdido não cobra nada).
 * Descer com mais computadores ligados do que o plano novo deixa: `desligar` = ids (do portal) dos que desligam no dia.
 */
export async function trocarPlano(d: DepsPortal, jwt: string, b: { plano?: unknown; ciclo?: unknown; confirmar?: unknown; desligar?: unknown }) {
  const { cliente, licenca: l } = await clienteLogado(d, jwt)
  const para = pedidoValido(l, b.plano, b.ciclo)
  if (b.confirmar !== true) throw new ErroRegra('confirmacao_necessaria', 'Confirme a troca de plano.', 400)
  if (!(await d.store.tentarEvento(`portal:plano:${cliente.id}`, 6, 60 * 60_000, d.agora()))) {
    throw new ErroRegra('muitas_solicitacoes', 'Muitas trocas seguidas. Espere um pouco e olhe a sua conta.', 429)
  }
  const de = await d.store.planoDaLicenca(l.id)
  const direcao = direcaoDaTroca(de, para)
  if (await contaEhAsaas(d, l)) return trocarPeloAsaas(d, l, de, para, direcao, b.desligar)
  const st = await stripeDa(d, l)
  const sub = l.gateway_assinatura_ref as string
  const pendente = await d.store.trocaPlanoPendente(l.id)

  if (direcao === 'igual') {
    // Voltar ao plano de hoje com uma descida agendada = desfazer a descida.
    if (pendente) await desfazer(d, st, l.id, pendente.agenda_ref)
    return { ok: true as const, direcao, plano: de.plano, ciclo: de.ciclo }
  }
  const a = await st.lerAssinatura(sub)
  // Uma agenda antiga (descida marcada) sai antes de qualquer troca nova.
  if (a.agenda_id || pendente) await desfazer(d, st, l.id, a.agenda_id ?? pendente?.agenda_ref ?? '')

  if (direcao === 'subir') {
    try {
      await st.trocarPrecoAgora(sub, a.item_id, precoNovo(para.plano, para.ciclo), meta(para.plano, para.ciclo), `plano:${l.id}:${para.plano}:${para.ciclo}:${d.agora().toISOString().slice(0, 13)}`)
    } catch (e) {
      if ((e as { statusGateway?: number }).statusGateway === 402) {
        throw new ErroRegra('pagamento_recusado', 'O cartão não aceitou a cobrança da diferença, então nada mudou no seu plano. Troque a forma de pagamento aqui na sua conta e tente de novo.', 402)
      }
      throw e
    }
    await d.store.definirPlanoLicenca(l.id, para.plano, para.ciclo)
    return { ok: true as const, direcao, plano: para.plano, ciclo: para.ciclo }
  }

  // Descer: no fim do ciclo pago. Os computadores a mais são escolhidos agora e desligam no dia.
  const ativos = await ligadas(d, l.id)
  const precisa = Math.max(0, ativos.length - COMPUTADORES[para.plano])
  const escolhidos = Array.isArray(b.desligar) ? [...new Set(b.desligar.filter((x): x is string => typeof x === 'string'))] : []
  if (escolhidos.some((id) => !ativos.some((x) => x.id === id))) throw new ErroRegra('computador_invalido', 'Esse computador não está mais ligado. Atualize a página e escolha de novo.', 400)
  if (escolhidos.length < precisa) {
    throw Object.assign(new ErroRegra('escolher_computadores', `O plano ${nome(para.plano)} usa até ${COMPUTADORES[para.plano]} ${COMPUTADORES[para.plano] === 1 ? 'computador' : 'computadores'}. Escolha ${precisa === 1 ? 'qual computador desliga' : `quais ${precisa} computadores desligam`} no dia da mudança.`, 400), { desligar_quantos: precisa })
  }
  const agenda = await st.agendarTroca(sub, a, precoNovo(para.plano, para.ciclo), meta(para.plano, para.ciclo), `plano:${l.id}:${para.plano}:${para.ciclo}:${a.fim_periodo.getTime()}`)
  await d.store.definirTrocaPlanoPendente(l.id, { plano: para.plano, ciclo: para.ciclo, em: a.fim_periodo, desligar: escolhidos, agenda_ref: agenda })
  return { ok: true as const, direcao, plano: para.plano, ciclo: para.ciclo, muda_em: a.fim_periodo }
}

const nome = (p: Plano) => ({ start: 'Start', team: 'Team', master: 'Master' })[p]

/** Asaas (16/12/2026): mesmas regras, outro caminho (troca-plano-asaas.ts). */
async function trocarPeloAsaas(d: DepsPortal, l: Licenca, de: { plano: Plano; ciclo: CicloPlano }, para: { plano: Plano; ciclo: CicloPlano }, direcao: Direcao, desligarPedido: unknown) {
  const pendente = await d.store.trocaPlanoPendente(l.id)
  if (direcao === 'igual') {
    if (pendente) await desfazerAsaas(d, l)
    return { ok: true as const, direcao, plano: de.plano, ciclo: de.ciclo }
  }
  if (pendente) await desfazerAsaas(d, l)
  if (direcao === 'subir') {
    const r = await subirAsaas(d, l, de, para)
    return { ok: true as const, direcao, plano: para.plano, ciclo: para.ciclo, ...r }
  }
  const ativos = await ligadas(d, l.id)
  const precisa = Math.max(0, ativos.length - COMPUTADORES[para.plano])
  const escolhidos = Array.isArray(desligarPedido) ? [...new Set(desligarPedido.filter((x): x is string => typeof x === 'string'))] : []
  if (escolhidos.some((id) => !ativos.some((x) => x.id === id))) throw new ErroRegra('computador_invalido', 'Esse computador não está mais ligado. Atualize a página e escolha de novo.', 400)
  if (escolhidos.length < precisa) {
    throw Object.assign(new ErroRegra('escolher_computadores', `O plano ${nome(para.plano)} usa até ${COMPUTADORES[para.plano]} ${COMPUTADORES[para.plano] === 1 ? 'computador' : 'computadores'}. Escolha ${precisa === 1 ? 'qual computador desliga' : `quais ${precisa} computadores desligam`} no dia da mudança.`, 400), { desligar_quantos: precisa })
  }
  const { muda_em } = await descerAsaas(d, l, para, escolhidos)
  return { ok: true as const, direcao, plano: para.plano, ciclo: para.ciclo, muda_em }
}

async function desfazer(d: DepsPortal | DepsPagamento, st: Awaited<ReturnType<typeof stripeDa>>, lid: string, agenda: string) {
  if (agenda) await st.soltarAgenda(agenda)
  await d.store.definirTrocaPlanoPendente(lid, null)
}

/** "Manter o plano de hoje": desfaz a descida agendada. */
export async function desfazerTrocaPlano(d: DepsPortal, jwt: string) {
  const { licenca: l } = await clienteLogado(d, jwt)
  const p = await d.store.trocaPlanoPendente(l.id)
  if (!p) return { ok: true as const }
  if (await contaEhAsaas(d, l)) { await desfazerAsaas(d, l); return { ok: true as const } }
  await desfazer(d, await stripeDa(d, l), l.id, p.agenda_ref)
  return { ok: true as const }
}

/** Antes de cancelar a mensalidade: uma descida agendada sai primeiro (a agenda prenderia a assinatura). */
export async function soltarTrocaAntesDeCancelar(d: DepsPortal, l: Licenca) {
  const p = await d.store.trocaPlanoPendente(l.id)
  if (!p) return
  // Asaas: a assinatura vai ser apagada; basta tirar a troca marcada.
  if (await contaEhAsaas(d, l)) return d.store.definirTrocaPlanoPendente(l.id, null)
  await desfazer(d, await stripeDa(d, l), l.id, p.agenda_ref)
}

/**
 * Webhook customer.subscription.updated: a fase nova da agenda começou (ou a subida foi confirmada).
 * Só confia no que a NOSSA troca gravou (metadata atlas_*) e confere o preço cobrado. Aplica o plano e desliga os computadores
 * escolhidos; se ainda sobrar computador ligado além do limite, desliga os ativados por último.
 */
export async function assinaturaAtualizada(d: DepsPagamento, contaId: string, sub: Record<string, unknown>, licenca: Licenca | null) {
  const m = (sub.metadata ?? {}) as Record<string, unknown>
  const plano = planoDe(m.atlas_plano)
  const ciclo = cicloDe(m.atlas_ciclo)
  if (!licenca || licenca.conta_gateway_id !== contaId || licenca.status === 'cancelada' || !plano || !ciclo) return
  const it = ((sub.items as { data?: unknown[] } | undefined)?.data?.[0] ?? {}) as { price?: { unit_amount?: unknown; recurring?: { interval?: unknown } } }
  const preco = precoNovo(plano, ciclo)
  if (!(Number(it.price?.unit_amount) >= preco.centavos) || it.price?.recurring?.interval !== preco.intervalo) return
  const atual = await d.store.planoDaLicenca(licenca.id)
  const pendente = await d.store.trocaPlanoPendente(licenca.id)
  if (atual.plano === plano && atual.ciclo === ciclo) {
    if (pendente && pendente.plano === plano && pendente.ciclo === ciclo) await d.store.definirTrocaPlanoPendente(licenca.id, null)
    return
  }
  await d.store.definirPlanoLicenca(licenca.id, plano, ciclo)
  const escolhidos = pendente && pendente.plano === plano && pendente.ciclo === ciclo ? pendente.desligar : []
  await desligarExcesso(d, licenca, COMPUTADORES[plano], escolhidos)
  if (pendente) await d.store.definirTrocaPlanoPendente(licenca.id, null)
}

export async function desligarExcesso(d: DepsPagamento, l: Licenca, limite: number, escolhidos: string[]) {
  const ativos = await ligadas(d, l.id)
  const sobra = ativos.length - limite
  if (sobra <= 0) return
  const primeiro = ativos.filter((a) => escolhidos.includes(a.id))
  const resto = ativos.filter((a) => !escolhidos.includes(a.id)).reverse() // os ativados por último saem antes
  for (const a of [...primeiro, ...resto].slice(0, sobra)) await desligar(d, l, a)
}

export async function desligar(d: DepsPortal | DepsPagamento, l: Licenca, a: Ativacao) {
  return d.store.liberarAtivacao({ licenca_id: l.id, ativacao_atual_id: a.id, de_hash: a.computador_hash, quando: d.agora(), por_admin: false, intervalo_ms: 0 })
}
