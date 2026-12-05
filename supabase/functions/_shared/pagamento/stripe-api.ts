// Cliente mínimo da API da Stripe (fetch injetado: testes usam fixture, nunca a rede).
// A chave secreta é SEMPRE a da conta do cliente, resolvida na hora da chamada a partir do cofre/ambiente.
import { ErroRegra } from '../tipos.ts'

export type FetchFn = (url: string, init: { method: string; headers: Record<string, string>; body?: string }) => Promise<{ status: number; json(): Promise<unknown> }>

/** branding_settings (cores e nome na página de pagamento) só existe a partir desta versão. Fixada só na criação do checkout. */
export const VERSAO_CHECKOUT = '2025-09-30.clover'

export interface SessaoCheckout { id: string; url: string }

export interface StripeApi {
  criarCheckout(p: Record<string, unknown>, chaveIdempotencia: string): Promise<SessaoCheckout>
  /** imediato=false → cancela só no fim do período já pago. */
  cancelarAssinatura(subId: string, imediato: boolean): Promise<{ encerra_em: Date | null }>
  reembolsar(paymentIntent: string, chaveIdempotencia: string): Promise<void>
  /** E-mail da compra corrigido (04/12/2026): os recibos das próximas cobranças vão para o e-mail certo. */
  atualizarEmailCliente(clienteRef: string, email: string): Promise<void>
  /** Portal de cobrança da Stripe (trocar cartão/forma de pagamento) do cliente final. Devolve a URL https. */
  criarPortalCobranca(clienteRef: string, urlRetorno: string): Promise<string>
  /** Em quantas parcelas o cartão foi cobrado (do plano de installments). null quando à vista/sem installments. */
  parcelasDoPagamento(paymentIntent: string): Promise<number | null>
  /** M90: quanto a Stripe cobrou de taxa neste pagamento, em reais (do balance_transaction). null = ainda não informado. */
  taxaDoPagamento(paymentIntent: string): Promise<number | null>
  /** M81: o item da assinatura (para trocar de plano sem criar outra assinatura). */
  lerAssinatura(subId: string): Promise<AssinaturaLida>
  /** M81 (subir): troca o preço do item na hora e cobra só a diferença proporcional (proration always_invoice). */
  trocarPrecoAgora(subId: string, itemId: string, preco: PrecoNovo, metadata: Record<string, string>, chaveIdempotencia: string): Promise<void>
  /** M81 (subir): quanto a diferença cobraria agora, em centavos (prévia da fatura). null = a Stripe não soube dizer. */
  previaDaDiferenca(subId: string, clienteRef: string, itemId: string, preco: PrecoNovo): Promise<number | null>
  /** M81 (descer): agenda o preço novo para o fim do ciclo pago (subscription schedule). Devolve o id da agenda. */
  agendarTroca(subId: string, a: AssinaturaLida, preco: PrecoNovo, metadata: Record<string, string>, chaveIdempotencia: string): Promise<string>
  /** M81: desfaz uma troca agendada (solta a agenda; a assinatura segue como está). Idempotente. */
  soltarAgenda(agendaId: string): Promise<void>
}

/** Item da assinatura lido da Stripe. `produto` e `moeda` vêm do preço atual: o preço novo usa os mesmos. */
export interface AssinaturaLida {
  item_id: string
  preco_id: string
  produto: string
  moeda: string
  /** Fim do período já pago. */
  fim_periodo: Date
  inicio_periodo: Date
  /** Agenda de troca já ligada a esta assinatura (null = nenhuma). */
  agenda_id: string | null
}
export interface PrecoNovo { centavos: number; intervalo: 'month' | 'year' }

/** Codifica objeto aninhado no formato form-urlencoded da Stripe: a[b][0]=c. */
export function codificarForm(obj: Record<string, unknown>, prefixo = ''): string[] {
  const partes: string[] = []
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined || v === null) continue
    const chave = prefixo ? `${prefixo}[${k}]` : k
    if (Array.isArray(v)) v.forEach((x, i) => {
      if (typeof x === 'object' && x !== null) partes.push(...codificarForm(x as Record<string, unknown>, `${chave}[${i}]`))
      else partes.push(`${encodeURIComponent(`${chave}[${i}]`)}=${encodeURIComponent(String(x))}`)
    })
    else if (typeof v === 'object') partes.push(...codificarForm(v as Record<string, unknown>, chave))
    else partes.push(`${encodeURIComponent(chave)}=${encodeURIComponent(String(v))}`)
  }
  return partes
}

export function criarStripeApi(chaveSecreta: string, fetchFn: FetchFn, base = 'https://api.stripe.com'): StripeApi {
  async function chamar(metodo: string, caminho: string, corpo: Record<string, unknown> | null, idem?: string, versao?: string) {
    const headers: Record<string, string> = { Authorization: `Bearer ${chaveSecreta}`, 'Content-Type': 'application/x-www-form-urlencoded' }
    if (versao) headers['Stripe-Version'] = versao
    if (idem) headers['Idempotency-Key'] = idem
    const r = await fetchFn(`${base}${caminho}`, { method: metodo, headers, body: corpo ? codificarForm(corpo).join('&') : undefined })
    const dados = (await r.json().catch(() => ({}))) as Record<string, any> // eslint-disable-line @typescript-eslint/no-explicit-any
    if (r.status >= 400) {
      const codigo = dados?.error?.code as string | undefined
      throw Object.assign(new ErroRegra('gateway_erro', 'O sistema de pagamento não respondeu agora. Tente de novo em alguns minutos; se já aparecer uma cobrança no cartão, não pague de novo e use a Ajuda do Atlas.', 502), { stripe: codigo, statusGateway: r.status })
    }
    return dados
  }
  const api: StripeApi = {
    async criarCheckout(p, idem) {
      const s = await chamar('POST', '/v1/checkout/sessions', p, idem, VERSAO_CHECKOUT)
      if (typeof s.id !== 'string' || typeof s.url !== 'string') throw new ErroRegra('gateway_erro', 'O sistema de pagamento respondeu de um jeito inesperado. Tente de novo em alguns minutos; se já aparecer uma cobrança no cartão, não pague de novo e use a Ajuda do Atlas.', 502)
      return { id: s.id, url: s.url }
    },
    async cancelarAssinatura(subId, imediato) {
      try {
        const caminho = `/v1/subscriptions/${encodeURIComponent(subId)}`
        const s = imediato ? await chamar('DELETE', caminho, null) : await chamar('POST', caminho, { cancel_at_period_end: true })
        // fim do período já pago: campo antigo (current_period_end) ou novo (items.data[0].current_period_end)
        const fim = Number(s.current_period_end ?? s.items?.data?.[0]?.current_period_end)
        return { encerra_em: !imediato && Number.isFinite(fim) && fim > 0 ? new Date(fim * 1000) : null }
      } catch (e) {
        // já cancelada/inexistente: o resultado desejado já vale (idempotente)
        if ((e as { stripe?: string }).stripe === 'resource_missing') return { encerra_em: null }
        throw e
      }
    },
    async atualizarEmailCliente(clienteRef, email) {
      await chamar('POST', `/v1/customers/${encodeURIComponent(clienteRef)}`, { email })
    },
    async criarPortalCobranca(clienteRef, urlRetorno) {
      const s = await chamar('POST', '/v1/billing_portal/sessions', { customer: clienteRef, return_url: urlRetorno })
      if (typeof s.url !== 'string' || !s.url.startsWith('https://')) throw new ErroRegra('gateway_erro', 'O sistema de pagamento respondeu de um jeito inesperado. Tente de novo em alguns minutos; se já aparecer uma cobrança no cartão, não pague de novo e use a Ajuda do Atlas.', 502)
      return s.url
    },
    async reembolsar(pi, idem) {
      try {
        await chamar('POST', '/v1/refunds', { payment_intent: pi }, idem)
      } catch (e) {
        if ((e as { stripe?: string }).stripe === 'charge_already_refunded') return
        throw e
      }
    },
    async lerAssinatura(subId) {
      const s = await chamar('GET', `/v1/subscriptions/${encodeURIComponent(subId)}`, null)
      const it = s?.items?.data?.[0]
      const fim = Number(s?.current_period_end ?? it?.current_period_end)
      const ini = Number(s?.current_period_start ?? it?.current_period_start)
      const produto = typeof it?.price?.product === 'string' ? it.price.product : it?.price?.product?.id
      if (typeof it?.id !== 'string' || typeof it?.price?.id !== 'string' || typeof produto !== 'string' || !Number.isFinite(fim) || fim <= 0) {
        throw new ErroRegra('gateway_erro', 'O sistema de pagamento respondeu de um jeito inesperado. Nada mudou no seu plano. Tente de novo em alguns minutos.', 502)
      }
      const agenda = typeof s.schedule === 'string' ? s.schedule : (s.schedule?.id ?? null)
      return { item_id: it.id, preco_id: it.price.id, produto, moeda: String(it.price.currency ?? 'brl'), fim_periodo: new Date(fim * 1000), inicio_periodo: new Date((Number.isFinite(ini) ? ini : fim) * 1000), agenda_id: agenda }
    },
    async trocarPrecoAgora(subId, itemId, preco, metadata, idem) {
      const a = await api.lerAssinatura(subId)
      await chamar('POST', `/v1/subscriptions/${encodeURIComponent(subId)}`, {
        items: [{ id: itemId, price_data: { currency: a.moeda, product: a.produto, unit_amount: preco.centavos, recurring: { interval: preco.intervalo } } }],
        proration_behavior: 'always_invoice',
        payment_behavior: 'error_if_incomplete',
        cancel_at_period_end: false,
        metadata,
      }, idem)
    },
    async previaDaDiferenca(subId, clienteRef, itemId, preco) {
      try {
        const a = await api.lerAssinatura(subId)
        const f = await chamar('POST', '/v1/invoices/create_preview', {
          customer: clienteRef,
          subscription: subId,
          subscription_details: { proration_behavior: 'always_invoice', items: [{ id: itemId, price_data: { currency: a.moeda, product: a.produto, unit_amount: preco.centavos, recurring: { interval: preco.intervalo } } }] },
        })
        const n = Number(f?.amount_due)
        return Number.isFinite(n) && n >= 0 ? n : null
      } catch { return null }
    },
    async agendarTroca(subId, a, preco, metadata, idem) {
      const ag = await chamar('POST', '/v1/subscription_schedules', { from_subscription: subId }, `${idem}:criar`)
      const id = typeof ag?.id === 'string' ? ag.id : null
      const fase = ag?.phases?.[0]
      if (!id) throw new ErroRegra('gateway_erro', 'O sistema de pagamento respondeu de um jeito inesperado. Nada mudou no seu plano. Tente de novo em alguns minutos.', 502)
      await chamar('POST', `/v1/subscription_schedules/${encodeURIComponent(id)}`, {
        end_behavior: 'release',
        proration_behavior: 'none',
        phases: [
          { items: [{ price: a.preco_id, quantity: 1 }], start_date: Number(fase?.start_date) || Math.floor(a.inicio_periodo.getTime() / 1000), end_date: Math.floor(a.fim_periodo.getTime() / 1000) },
          { items: [{ price_data: { currency: a.moeda, product: a.produto, unit_amount: preco.centavos, recurring: { interval: preco.intervalo } }, quantity: 1 }], iterations: 1, metadata },
        ],
      }, `${idem}:fases`)
      return id
    },
    async soltarAgenda(agendaId) {
      try {
        await chamar('POST', `/v1/subscription_schedules/${encodeURIComponent(agendaId)}/release`, {})
      } catch (e) {
        // já solta/terminada/inexistente: o resultado desejado já vale
        const c = (e as { stripe?: string }).stripe
        if (c === 'resource_missing' || (e as { statusGateway?: number }).statusGateway === 400) return
        throw e
      }
    },
    async parcelasDoPagamento(pi) {
      if (!pi) return null
      const p = await chamar('GET', `/v1/payment_intents/${encodeURIComponent(pi)}?expand[]=latest_charge`, null)
      const n = Number(p?.latest_charge?.payment_method_details?.card?.installments?.plan?.count)
      return Number.isFinite(n) && n > 0 ? n : null
    },
    async taxaDoPagamento(pi) {
      if (!pi) return null
      const p = await chamar('GET', `/v1/payment_intents/${encodeURIComponent(pi)}?expand[]=latest_charge.balance_transaction`, null)
      const fee = p?.latest_charge?.balance_transaction?.fee
      return typeof fee === 'number' && Number.isFinite(fee) && fee >= 0 ? Math.round(fee) / 100 : null
    },
  }
  return api
}
