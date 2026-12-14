// Milestone 158 (Luiz, 14/12/2026): cliente mínimo da API do Asaas, a conta que recebe em real pela SBL.
// fetch injetado (os testes usam fixture, nunca a rede). A chave vem do cofre (ASAAS_<ref>_SK) na hora da chamada.
// Ambiente pela própria chave: $aact_hmlg_ = sandbox (teste), $aact_prod_ = produção. Autenticação no cabeçalho access_token.
import { ErroRegra } from '../tipos.ts'
import type { FetchFn } from './stripe-api.ts'

export const BASE_SANDBOX = 'https://api-sandbox.asaas.com/v3'
export const BASE_PRODUCAO = 'https://api.asaas.com/v3'
export const ehSandbox = (chave: string) => chave.startsWith('$aact_hmlg_')

export type FormaAsaas = 'PIX' | 'BOLETO' | 'CREDIT_CARD' | 'UNDEFINED'
export interface CobrancaAsaas { id: string; invoiceUrl: string | null; value: number; status: string; installment?: string | null }

export interface AsaasApi {
  readonly sandbox: boolean
  criarCliente(c: { name: string; email: string; cpfCnpj: string; externalReference: string }): Promise<{ id: string }>
  /** Assinatura recorrente: o Asaas gera a 1ª cobrança na data `nextDueDate` e as seguintes sozinho. */
  criarAssinatura(a: { customer: string; billingType: FormaAsaas; value: number; cycle: 'MONTHLY' | 'YEARLY'; nextDueDate: string; description: string; externalReference: string; callback?: { successUrl: string; autoRedirect: boolean } }): Promise<{ id: string }>
  /** As cobranças já geradas da assinatura (a 1ª nasce junto com ela). */
  cobrancasDaAssinatura(id: string): Promise<CobrancaAsaas[]>
  /** Anual parcelado no cartão: uma cobrança com installmentCount e o total (com juros, quando houver). Devolve a 1ª parcela. */
  criarParcelamento(p: { customer: string; installmentCount: number; totalValue: number; dueDate: string; description: string; externalReference: string; callback?: { successUrl: string; autoRedirect: boolean } }): Promise<CobrancaAsaas>
  cancelarAssinatura(id: string): Promise<void>
  /** Liga o aviso de pagamento (webhook) com o token que o Asaas manda no cabeçalho asaas-access-token. */
  criarWebhook(w: { name: string; url: string; email: string; authToken: string; events: string[] }): Promise<{ id: string }>
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Obj = Record<string, any>
const cobranca = (o: Obj): CobrancaAsaas => ({ id: String(o.id), invoiceUrl: typeof o.invoiceUrl === 'string' ? o.invoiceUrl : null, value: Number(o.value ?? 0), status: String(o.status ?? ''), installment: typeof o.installment === 'string' ? o.installment : null })

export function criarAsaasApi(chave: string, fetchFn: FetchFn): AsaasApi {
  const sandbox = ehSandbox(chave)
  const base = sandbox ? BASE_SANDBOX : BASE_PRODUCAO
  async function chamar(metodo: 'GET' | 'POST' | 'DELETE', caminho: string, corpo?: unknown): Promise<Obj> {
    let r: { status: number; json(): Promise<unknown> }
    try {
      r = await fetchFn(`${base}${caminho}`, { method: metodo, headers: { access_token: chave, 'Content-Type': 'application/json', 'User-Agent': 'Atlas/1.0 (SBL Engenharia)' }, ...(corpo === undefined ? {} : { body: JSON.stringify(corpo) }) })
    } catch {
      throw new ErroRegra('asaas_indisponivel', 'O pagamento não respondeu agora. Nada foi cobrado. Tente de novo em alguns minutos.', 502)
    }
    const j = ((await r.json().catch(() => ({}))) ?? {}) as Obj
    if (r.status >= 400) {
      // A mensagem do Asaas (ex.: CPF inválido) é útil para quem compra; nunca repassamos a chave nem o corpo inteiro.
      const desc = Array.isArray(j.errors) && typeof j.errors[0]?.description === 'string' ? String(j.errors[0].description).slice(0, 200) : ''
      throw new ErroRegra('asaas_recusou', desc ? `O pagamento recusou: ${desc}` : 'O pagamento não aceitou agora. Nada foi cobrado. Tente de novo em alguns minutos.', r.status >= 500 ? 502 : 400)
    }
    return j
  }
  return {
    sandbox,
    async criarCliente(c) { const j = await chamar('POST', '/customers', { ...c, notificationDisabled: false }); return { id: String(j.id) } },
    async criarAssinatura(a) { const j = await chamar('POST', '/subscriptions', a); return { id: String(j.id) } },
    async cobrancasDaAssinatura(id) { const j = await chamar('GET', `/subscriptions/${encodeURIComponent(id)}/payments`); return (Array.isArray(j.data) ? j.data : []).map(cobranca) },
    async criarParcelamento(p) { return cobranca(await chamar('POST', '/payments', { ...p, billingType: 'CREDIT_CARD', value: p.totalValue })) },
    async cancelarAssinatura(id) { await chamar('DELETE', `/subscriptions/${encodeURIComponent(id)}`) },
    async criarWebhook(w) { const j = await chamar('POST', '/webhooks', { ...w, enabled: true, interrupted: false, apiVersion: 3, sendType: 'SEQUENTIALLY' }); return { id: String(j.id) } },
  }
}
