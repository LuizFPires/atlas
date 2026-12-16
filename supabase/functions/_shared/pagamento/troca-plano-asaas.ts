// Trocar de plano para quem paga pelo Asaas (Luiz, 16/12/2026: "vamos avançar somente com pagamento via ASAAS"; "cobrar a diferença
// na hora"). As regras do M81 continuam (troca-plano.ts): subir vale na hora e cobra a diferença dos dias que faltam; descer vale no fim
// do período já pago, sem devolução. O que muda é o como:
//  - Subir: o Asaas não cobra o cartão guardado por fora da assinatura, então a diferença vira uma cobrança avulsa (Pix no próprio
//    site, ou a página do Asaas para boleto e cartão). O plano muda quando ela é paga (aviso do Asaas, referência "atlas1t:").
//    Diferença menor que R$ 5 (o mínimo do Asaas): sobe na hora, sem cobrar. DECISÃO MINHA (para o Luiz conferir).
//  - Descer: a assinatura passa a cobrar o valor novo já na próxima cobrança; o plano muda quando essa cobrança é paga.
//  - Anual parcelado no cartão (parcelamento, não assinatura): não troca por aqui. DECISÃO MINHA (para o Luiz conferir).
import { ErroRegra, type Licenca } from '../tipos.ts'
import type { Plano } from '../planos.ts'
import type { AsaasApi, AssinaturaAsaas } from './asaas-api.ts'
import { type CicloPlano, type DepsPagamento, cicloDe, planoDe, valorDoPlano } from './config.ts'
import { asaasDaLicenca, ehAssinaturaAsaas, fimDoPeriodo } from './gateway-da-licenca.ts'

export const MINIMO_COBRANCA_ASAAS = 5
const FECHADO = 'A troca de plano está indisponível por um ajuste do nosso lado. Nada mudou no seu plano. Tente de novo mais tarde.'
const PARCELADO = 'O seu plano anual foi parcelado no cartão, então a troca de plano não é feita por aqui. Ela fica disponível quando o ano terminar. Se precisar antes, use a Ajuda do Atlas.'

export async function contaEhAsaas(d: DepsPagamento, l: Licenca): Promise<boolean> {
  const conta = l.conta_gateway_id ? await d.store.contaGateway(l.conta_gateway_id) : null
  return conta?.gateway === 'asaas'
}

async function assinaturaDa(d: DepsPagamento, l: Licenca): Promise<{ api: AsaasApi; sub: string; a: AssinaturaAsaas }> {
  const sub = l.gateway_assinatura_ref ?? ''
  if (!ehAssinaturaAsaas(sub)) throw new ErroRegra('sem_troca', PARCELADO, 409)
  const api = await asaasDaLicenca(d, l, FECHADO)
  return { api, sub, a: await api.lerAssinatura(sub) }
}

const cicloAsaas = (c: CicloPlano): 'YEARLY' | 'MONTHLY' => (c === 'anual' ? 'YEARLY' : 'MONTHLY')
const centavos = (v: number) => Math.round(v * 100) / 100
/** Data no fuso de Brasília (o Asaas trabalha com datas sem hora). */
const diaBR = (t: Date) => new Date(t.getTime() - 3 * 3600_000).toISOString().slice(0, 10)

/** Diferença dos dias que faltam (como a Stripe faz na troca): mesmo ciclo = diferença proporcional; ciclo novo = valor novo inteiro
 *  menos o que sobra do período pago (que recomeça hoje). */
export function diferencaDaSubida(agora: Date, fim: Date, de: { plano: Plano; ciclo: CicloPlano }, para: { plano: Plano; ciclo: CicloPlano }): number {
  const inicio = new Date(fim)
  if (de.ciclo === 'anual') inicio.setUTCFullYear(inicio.getUTCFullYear() - 1)
  else inicio.setUTCMonth(inicio.getUTCMonth() - 1)
  const total = Math.max(1, fim.getTime() - inicio.getTime())
  const fracao = Math.min(1, Math.max(0, (fim.getTime() - agora.getTime()) / total))
  const vDe = valorDoPlano(de.plano, de.ciclo)
  const vPara = valorDoPlano(para.plano, para.ciclo)
  return centavos(Math.max(0, para.ciclo === de.ciclo ? (vPara - vDe) * fracao : vPara - vDe * fracao))
}

export async function previaAsaas(d: DepsPagamento, l: Licenca, de: { plano: Plano; ciclo: CicloPlano }, para: { plano: Plano; ciclo: CicloPlano }, direcao: 'subir' | 'descer') {
  const { a } = await assinaturaDa(d, l)
  const fim = fimDoPeriodo(a.nextDueDate)
  if (direcao === 'subir') {
    const dif = diferencaDaSubida(d.agora(), fim, de, para)
    return { cobra_agora: dif < MINIMO_COBRANCA_ASAAS ? 0 : dif, pagar_por: 'pagina' as const }
  }
  return { muda_em: fim }
}

/** Subir: cria a cobrança da diferença (ou sobe na hora, se for menos que o mínimo do Asaas). */
export async function subirAsaas(d: DepsPagamento, l: Licenca, de: { plano: Plano; ciclo: CicloPlano }, para: { plano: Plano; ciclo: CicloPlano }) {
  const { api, sub, a } = await assinaturaDa(d, l)
  const dif = diferencaDaSubida(d.agora(), fimDoPeriodo(a.nextDueDate), de, para)
  if (dif < MINIMO_COBRANCA_ASAAS) {
    await aplicarSubida(d, api, l, sub, para)
    return { aguardando_pagamento: false as const }
  }
  const conta = await d.store.contaGateway(l.conta_gateway_id as string)
  const base = conta?.base_retorno ? new URL(conta.base_retorno).origin : 'https://atlas-ia.app.br'
  const nonce = crypto.randomUUID().replaceAll('-', '').slice(0, 20)
  const c = await api.criarCobranca({
    customer: l.gateway_cliente_ref as string,
    billingType: a.billingType === 'UNDEFINED' ? 'UNDEFINED' : a.billingType,
    value: dif,
    dueDate: diaBR(d.agora()),
    description: `Atlas: troca para o plano ${nomePlano(para.plano)} ${para.ciclo} (diferença dos dias que faltam)`,
    externalReference: `atlas1t:${l.id}:${para.plano}:${para.ciclo}:${nonce}`,
    callback: { successUrl: `${base}/conta`, autoRedirect: true },
  })
  let pix: { imagem: string; copia: string } | null = null
  if (a.billingType === 'PIX') { try { pix = await api.pixDaCobranca(c.id) } catch { pix = null } }
  return { aguardando_pagamento: true as const, pagar: { valor: dif, url: c.invoiceUrl, ...(pix ? { pix } : {}) } }
}

/** A diferença foi paga (ou era pequena): a assinatura passa a cobrar o plano novo e o plano muda já. */
async function aplicarSubida(d: DepsPagamento, api: AsaasApi, l: Licenca, sub: string, para: { plano: Plano; ciclo: CicloPlano }) {
  const atual = await d.store.planoDaLicenca(l.id)
  if (atual.ciclo !== para.ciclo) {
    // Ciclo novo começa hoje: a cobrança do ciclo antigo que já foi gerada sai, e o próximo vencimento é daqui a um ciclo.
    for (const c of await api.cobrancasDaAssinatura(sub)) if (c.status === 'PENDING') await api.excluirCobranca(c.id)
    const prox = new Date(d.agora())
    if (para.ciclo === 'anual') prox.setUTCFullYear(prox.getUTCFullYear() + 1)
    else prox.setUTCMonth(prox.getUTCMonth() + 1)
    await api.atualizarAssinatura(sub, { value: valorDoPlano(para.plano, para.ciclo), cycle: cicloAsaas(para.ciclo), nextDueDate: diaBR(prox), updatePendingPayments: true })
  } else {
    await api.atualizarAssinatura(sub, { value: valorDoPlano(para.plano, para.ciclo), updatePendingPayments: true })
  }
  await d.store.definirPlanoLicenca(l.id, para.plano, para.ciclo)
  const pend = await d.store.trocaPlanoPendente(l.id)
  if (pend) await d.store.definirTrocaPlanoPendente(l.id, null)
}

/** Descer: a próxima cobrança já sai com o valor novo; o plano muda quando ela for paga (renovacaoPaga). */
export async function descerAsaas(d: DepsPagamento, l: Licenca, para: { plano: Plano; ciclo: CicloPlano }, desligar: string[]) {
  const { api, sub, a } = await assinaturaDa(d, l)
  await api.atualizarAssinatura(sub, { value: valorDoPlano(para.plano, para.ciclo), cycle: cicloAsaas(para.ciclo), updatePendingPayments: true })
  const em = fimDoPeriodo(a.nextDueDate)
  await d.store.definirTrocaPlanoPendente(l.id, { plano: para.plano, ciclo: para.ciclo, em, desligar, agenda_ref: 'asaas' })
  return { muda_em: em }
}

/** "Manter o plano de hoje": a assinatura volta a cobrar o valor de hoje. */
export async function desfazerAsaas(d: DepsPagamento, l: Licenca) {
  const { api, sub } = await assinaturaDa(d, l)
  const hoje = await d.store.planoDaLicenca(l.id)
  await api.atualizarAssinatura(sub, { value: valorDoPlano(hoje.plano, hoje.ciclo), cycle: cicloAsaas(hoje.ciclo), updatePendingPayments: true })
  await d.store.definirTrocaPlanoPendente(l.id, null)
}

const nomePlano = (p: Plano) => ({ start: 'Start', team: 'Team', master: 'Master' })[p]

/** Referência da cobrança da diferença: atlas1t:<licença>:<plano>:<ciclo>:<nonce>. */
export function lerReferenciaTroca(v: unknown): { licenca: string; plano: Plano; ciclo: CicloPlano } | null {
  const p = typeof v === 'string' ? v.split(':') : []
  if (p.length !== 5 || p[0] !== 'atlas1t' || !/^[A-Za-z0-9-]{1,64}$/.test(p[1]) || !/^[A-Za-z0-9_-]{1,40}$/.test(p[4])) return null
  const plano = planoDe(p[2])
  const ciclo = cicloDe(p[3])
  return plano && ciclo ? { licenca: p[1], plano, ciclo } : null
}

/** Aviso do Asaas: a diferença foi paga. Só vale para a licença da própria cobrança, ativa e desta conta. */
export async function diferencaPaga(d: DepsPagamento, contaId: string, ref: { licenca: string; plano: Plano; ciclo: CicloPlano }, p: { id: string; customer: string | null; valor: number }): Promise<boolean> {
  const l = await d.store.licencaPorId(ref.licenca)
  if (!l || l.conta_gateway_id !== contaId || l.status === 'cancelada' || (p.customer && l.gateway_cliente_ref && p.customer !== l.gateway_cliente_ref)) return false
  await d.store.gravarPagamento({ licenca_id: l.id, conta_gateway_id: contaId, tipo: 'mensalidade', valor: p.valor, status: 'pago', gateway_ref: p.id, gateway_pi: p.id, pago_em: d.agora() })
  const atual = await d.store.planoDaLicenca(l.id)
  if (atual.plano === ref.plano && atual.ciclo === ref.ciclo) return true // reentrega
  await aplicarSubida(d, await asaasDaLicenca(d, l, FECHADO), l, l.gateway_assinatura_ref as string, ref)
  return true
}

/** Renovação paga: se havia descida marcada e esta cobrança é a do período novo (vence no dia da mudança ou depois), o plano muda. */
export async function renovacaoPaga(d: DepsPagamento, l: Licenca, vencimento: string | null, desligarExcesso: (l: Licenca, limite: number, escolhidos: string[]) => Promise<void>, limite: (p: Plano) => number) {
  const pend = await d.store.trocaPlanoPendente(l.id)
  if (!pend || pend.agenda_ref !== 'asaas' || !vencimento || vencimento < pend.em.toISOString().slice(0, 10)) return
  await d.store.definirPlanoLicenca(l.id, pend.plano, pend.ciclo)
  await desligarExcesso(l, limite(pend.plano), pend.desligar)
  await d.store.definirTrocaPlanoPendente(l.id, null)
}
