import { hmac } from '../functions/_shared/cripto.ts'
import type { AvisoAtraso, DepsPagamento } from '../functions/_shared/pagamento/config.ts'
import { criarStripeApi, type FetchFn } from '../functions/_shared/pagamento/stripe-api.ts'
import { montar } from './helpers.ts'
import { criarAsaasApi } from '../functions/_shared/pagamento/asaas-api.ts'
import type { DepsAsaas } from '../functions/_shared/pagamento/asaas-webhook.ts'

export const CONTA = 'conta-1'
export const SK_TESTE = 'sk_test_fixture_da_conta_1'
export const WHSEC_TESTE = 'whsec_fixture_da_conta_1'

export interface ChamadaStripe { url: string; method: string; headers: Record<string, string>; body?: string }

/** Monta deps de pagamento 100% em memória: segredos de fixture, Stripe falsa (fetch gravado), e-mails gravados. */
export function montarPag(status: 'ativa' | 'atrasada' | 'pausada' | 'cancelada' = 'ativa') {
  const m = montar(status)
  m.store.contas.push({ id: CONTA, conta_stripe_id: 'acct_cliente1', segredo_ref: 'CLIENTE1', modo: 'teste', base_retorno: 'https://loja.atlas.test' })
  const chamadas: ChamadaStripe[] = []
  const avisos: Array<{ email: string; aviso: AvisoAtraso }> = []
  const falhar = { proxima: false }
  const sessoesPorChave = new Map<string, string>()
  const parcelasPorPi = new Map<string, number>() // pi → nº de parcelas usado (installments); vazio = à vista
  /** Respostas sob medida por teste (M81): devolve null para cair nas respostas padrão abaixo. */
  const responder: { fn: ((url: string, init: { method: string; body?: string }) => { status: number; corpo: unknown } | null) | null } = { fn: null }
  const fetchFalso: FetchFn = async (url, init) => {
    chamadas.push({ url, ...init })
    if (falhar.proxima) { falhar.proxima = false; return { status: 500, json: async () => ({ error: { code: 'api_error' } }) } }
    const sob = responder.fn?.(url, init)
    if (sob) return { status: sob.status, json: async () => sob.corpo }
    const pim = url.match(/\/v1\/payment_intents\/([^?]+)/)
    if (pim) {
      const n = parcelasPorPi.get(decodeURIComponent(pim[1]))
      return { status: 200, json: async () => (n ? { id: pim[1], latest_charge: { payment_method_details: { card: { installments: { plan: { count: n } } } } } } : { id: pim[1] }) }
    }
    if (url.endsWith('/v1/checkout/sessions')) {
      const chave = String((init as { headers?: Record<string, string> } | undefined)?.headers?.['Idempotency-Key'] ?? '')
      if (!sessoesPorChave.has(chave)) sessoesPorChave.set(chave, `cs_test_${sessoesPorChave.size + 1}`)
      const id = sessoesPorChave.get(chave)!
      return { status: 200, json: async () => ({ id, url: `https://checkout.stripe.com/c/pay/${id}` }) }
    }
    if (url.endsWith('/v1/billing_portal/sessions')) return { status: 200, json: async () => ({ id: 'bps_1', url: 'https://billing.stripe.com/p/session/bps_1' }) }
    if (url.includes('/v1/subscriptions/')) return { status: 200, json: async () => ({ id: 'sub_1', current_period_end: Math.floor(Date.parse('2026-12-05T00:00:00Z') / 1000) }) }
    return { status: 200, json: async () => ({ id: 'ok' }) }
  }
  const deps: DepsPagamento = {
    ...m.deps,
    segredos: {
      chaveSecreta: async (ref) => (ref === 'CLIENTE1' ? SK_TESTE : null),
      segredoWebhook: async (ref) => (ref === 'CLIENTE1' ? WHSEC_TESTE : null),
    },
    stripe: (sk) => criarStripeApi(sk, fetchFalso),
    enviarAvisoAtraso: async (email, aviso) => { avisos.push({ email, aviso }) },
  }
  return { ...m, deps, chamadas, avisos, falhar, parcelasPorPi, responder }
}

/** Assina um corpo como a Stripe faz: t=<ts>,v1=HMAC_SHA256(segredo, `${ts}.${corpo}`). */
export async function assinarStripe(corpo: string, segredo = WHSEC_TESTE, ts = Math.floor(Date.parse('2026-11-18T12:00:00Z') / 1000)) {
  return `t=${ts},v1=${await hmac(segredo, `${ts}.${corpo}`)}`
}

let seq = 0
export const evento = (type: string, object: Record<string, unknown>, id = `evt_${++seq}`) => ({ id, type, data: { object } })

/** M158: conta do Asaas (SBL) em memória, ao lado da Stripe. Chave e token de fixture; API falsa gravada. */
export const CONTA_ASAAS = 'conta-asaas'
export const TOKEN_ASAAS = 'token_de_teste_do_webhook_asaas_0123456789'
export function montarAsaas() {
  const m = montarPag()
  m.store.contas.push({ id: CONTA_ASAAS, conta_stripe_id: 'asaas-sbl', segredo_ref: 'SBL', modo: 'teste', base_retorno: 'https://loja.atlas.test', gateway: 'asaas' })
  const chamadasAsaas: ChamadaStripe[] = []
  const respAsaas: { fn: ((url: string, init: { method: string; body?: string }) => { status: number; corpo: unknown } | null) | null } = { fn: null }
  let seqA = 0
  const fetchAsaas: FetchFn = async (url, init) => {
    chamadasAsaas.push({ url, ...init })
    const sob = respAsaas.fn?.(url, init)
    if (sob) return { status: sob.status, json: async () => sob.corpo }
    if (url.endsWith('/customers')) return { status: 200, json: async () => ({ id: `cus_a${++seqA}` }) }
    if (url.endsWith('/subscriptions')) return { status: 200, json: async () => ({ id: `sub_a${++seqA}` }) }
    if (/\/subscriptions\/[^/]+\/payments$/.test(url)) return { status: 200, json: async () => ({ data: [{ id: 'pay_a1', invoiceUrl: 'https://sandbox.asaas.com/i/pay_a1', value: 197, status: 'PENDING' }] }) }
    if (url.endsWith('/payments')) return { status: 200, json: async () => ({ id: 'pay_p1', invoiceUrl: 'https://sandbox.asaas.com/i/pay_p1', value: 1, status: 'PENDING', installment: 'ins_1' }) }
    return { status: 200, json: async () => ({ id: 'ok' }) }
  }
  const deps: DepsAsaas = {
    ...m.deps,
    segredosAsaas: {
      chave: async (ref) => (ref === 'SBL' ? '$aact_hmlg_fixture' : null),
      tokenWebhook: async (ref) => (ref === 'SBL' ? TOKEN_ASAAS : null),
    },
    asaas: (chave) => criarAsaasApi(chave, fetchAsaas),
  }
  return { ...m, deps, chamadasAsaas, respAsaas }
}
