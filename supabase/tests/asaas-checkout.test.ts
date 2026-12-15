// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { criarCheckoutAsaas } from '../functions/_shared/pagamento/asaas-checkout.ts'
import { lerReferencia } from '../functions/_shared/pagamento/asaas-webhook.ts'
import { tratar } from '../functions/_shared/http.ts'
import { CONTA_ASAAS, montarAsaas, TOKEN_ASAAS } from './helpers-pagamento.ts'

const CPF = '529.982.247-25'
const pedido = (extra: Record<string, unknown> = {}) => ({ conta_id: CONTA_ASAAS, plano: 'start', ciclo: 'mensal', forma: 'pix', email: 'Bia@Padaria.com', documento: CPF, aceite_termos_versao: '2026-12-13-sbl', ...extra })
const corpo = (m: ReturnType<typeof montarAsaas>, fim: string) => JSON.parse(m.chamadasAsaas.find((c) => c.url.endsWith(fim) && c.method === 'POST')!.body!)

describe('Asaas (M158): compra em real', () => {
  it('Pix mensal: cria o cliente com CPF, a assinatura mensal de R$ 197 vencendo hoje (Brasília) e devolve o link da 1ª cobrança', async () => {
    const m = montarAsaas()
    m.avancar(13.5 * 3600_000) // 19/11 01h30 UTC = 22h30 de 18/11 em Brasília
    const r = await criarCheckoutAsaas(m.deps, pedido())
    expect(r.url).toBe('https://sandbox.asaas.com/i/pay_a1')
    expect(corpo(m, '/customers')).toMatchObject({ email: 'bia@padaria.com', cpfCnpj: '52998224725' })
    const sub = corpo(m, '/subscriptions')
    expect(sub).toMatchObject({ customer: 'cus_a1', billingType: 'PIX', value: 197, cycle: 'MONTHLY', nextDueDate: '2026-11-18' })
    expect(lerReferencia(sub.externalReference)).toMatchObject({ plano: 'start', ciclo: 'mensal', parcelas: 1 })
    expect(sub.callback.successUrl).toBe(`https://loja.atlas.test/compra/sucesso?session_id=${encodeURIComponent(sub.externalReference)}`)
    // A sessão prova a compra no cadastro e guarda o e-mail; o consentimento LGPD fica registrado.
    expect(await m.store.sessaoPorId(sub.externalReference)).toMatchObject({ conta_gateway_id: CONTA_ASAAS, email: 'bia@padaria.com', paga: false })
  })

  it('boleto e cartão; anual à vista vira assinatura anual de R$ 1.891,20 (Start)', async () => {
    const m = montarAsaas()
    await criarCheckoutAsaas(m.deps, pedido({ forma: 'boleto', ciclo: 'anual' }))
    expect(corpo(m, '/subscriptions')).toMatchObject({ billingType: 'BOLETO', cycle: 'YEARLY', value: 1891.2 })
    const m2 = montarAsaas()
    await criarCheckoutAsaas(m2.deps, pedido({ forma: 'cartao' }))
    expect(corpo(m2, '/subscriptions')).toMatchObject({ billingType: 'CREDIT_CARD' })
  })

  it('anual no cartão em 10x: parcelamento com o total com juros (Team), sem assinatura', async () => {
    const m = montarAsaas()
    const r = await criarCheckoutAsaas(m.deps, pedido({ plano: 'team', ciclo: 'anual', forma: 'cartao', parcelas: 10 }))
    expect(r.url).toBe('https://sandbox.asaas.com/i/pay_p1')
    const p = corpo(m, '/payments')
    expect(p).toMatchObject({ billingType: 'CREDIT_CARD', installmentCount: 10, totalValue: 3174.1 })
    expect(lerReferencia(p.externalReference)).toMatchObject({ plano: 'team', ciclo: 'anual', parcelas: 10 })
    expect(m.chamadasAsaas.some((c) => c.url.endsWith('/subscriptions'))).toBe(false)
  })

  it('parcelar só vale no anual e no cartão; até 10x', async () => {
    for (const ruim of [{ ciclo: 'mensal', forma: 'cartao', parcelas: 3 }, { ciclo: 'anual', forma: 'pix', parcelas: 3 }, { ciclo: 'anual', forma: 'cartao', parcelas: 11 }]) {
      await expect(criarCheckoutAsaas(montarAsaas().deps, pedido(ruim))).rejects.toMatchObject({ status: 400 })
    }
  })

  it('representante do link vai na referência; código fora do formato é ignorado', async () => {
    const m = montarAsaas()
    await criarCheckoutAsaas(m.deps, pedido({ representante: 'Marina' }))
    expect(lerReferencia(corpo(m, '/subscriptions').externalReference)?.rep).toBe('marina')
    const m2 = montarAsaas()
    await criarCheckoutAsaas(m2.deps, pedido({ representante: '<script>' }))
    expect(lerReferencia(corpo(m2, '/subscriptions').externalReference)?.rep).toBeNull()
  })

  it('recusa: plano, forma, e-mail, CPF, aceite; conta que não é do Asaas; chave ausente — e nada é criado no Asaas', async () => {
    const casos: Array<[Record<string, unknown>, number]> = [
      [{ plano: 'ouro' }, 400], [{ forma: 'cheque' }, 400], [{ email: 'sem-arroba' }, 400], [{ documento: '111.111.111-11' }, 400], [{ aceite_termos_versao: '' }, 400], [{ conta_id: 'conta-1' }, 404],
    ]
    for (const [extra, status] of casos) {
      const m = montarAsaas()
      await expect(criarCheckoutAsaas(m.deps, pedido(extra))).rejects.toMatchObject({ status })
      expect(m.chamadasAsaas).toHaveLength(0)
    }
    const m = montarAsaas()
    m.deps.segredosAsaas.chave = async () => null
    await expect(criarCheckoutAsaas(m.deps, pedido())).rejects.toMatchObject({ status: 503 })
  })

  it('link de pagamento que não é https do Asaas não é devolvido a quem compra', async () => {
    const m = montarAsaas()
    m.respAsaas.fn = (url) => (/\/payments$/.test(url) && url.includes('/subscriptions/') ? { status: 200, corpo: { data: [{ id: 'pay_x', invoiceUrl: 'https://golpe.example/i/1', value: 197 }] } } : null)
    await expect(criarCheckoutAsaas(m.deps, pedido())).rejects.toMatchObject({ status: 502 })
  })
})

describe('Asaas (M158): rotas', () => {
  const ctx = (m: ReturnType<typeof montarAsaas>, comAsaas = true) => ({ deps: m.deps, pagamento: m.deps, ...(comAsaas ? { asaas: { deps: m.deps, contaId: CONTA_ASAAS } } : {}), carregarKit: async () => [], autorizarServico: () => false })
  const checkout = (extra: object) => new Request('https://x.test/pagamento/checkout', { method: 'POST', body: JSON.stringify({ conta_id: 'conta-1', tipo: 'assinatura', plano: 'start', ciclo: 'mensal', email: 'bia@padaria.com', documento: '52998224725', aceite_termos: true, versao_termos: '1.0', ...extra }) })

  it('assinatura em real com forma de pagamento vai para o Asaas (a conta é a do servidor, nunca a do pedido)', async () => {
    const m = montarAsaas()
    const r = await tratar(ctx(m), checkout({ forma: 'pix' }))
    expect(r.status).toBe(200)
    expect((await r.json()).url).toBe('https://sandbox.asaas.com/i/pay_a1')
    expect(m.chamadas).toHaveLength(0) // Stripe não foi chamada
  })

  it('sem forma, em dólar ou sem Asaas ligado: segue pela Stripe como antes', async () => {
    for (const [extra, comAsaas] of [[{}, true], [{ forma: 'pix', mercado: 'us' }, true], [{ forma: 'pix' }, false]] as const) {
      const m = montarAsaas()
      await tratar(ctx(m, comAsaas), checkout(extra))
      expect(m.chamadasAsaas).toHaveLength(0)
      expect(m.chamadas.length).toBeGreaterThan(0)
    }
  })

  it('de dentro do app, em real e com forma, também vai pelo Asaas (Luiz, 15/12/2026)', async () => {
    const m = montarAsaas()
    await tratar(ctx(m), checkout({ forma: 'boleto', origem: 'app' }))
    expect(m.chamadasAsaas.length).toBeGreaterThan(0)
    expect(m.chamadas).toHaveLength(0)
  })

  it('aviso do Asaas: token no cabeçalho asaas-access-token; sem Asaas ligado, 503', async () => {
    const m = montarAsaas()
    const aviso = (token?: string) => new Request(`https://x.test/functions/v1/api/webhook/asaas/${CONTA_ASAAS}`, { method: 'POST', headers: token ? { 'asaas-access-token': token } : {}, body: JSON.stringify({ id: 'evt_h1', event: 'PAYMENT_BANK_SLIP_VIEWED', payment: { id: 'pay_1' } }) })
    expect((await tratar(ctx(m), aviso(TOKEN_ASAAS))).status).toBe(200)
    expect((await tratar(ctx(m), aviso('errado'))).status).toBe(401)
    expect((await tratar(ctx(m, false), aviso(TOKEN_ASAAS))).status).toBe(503)
  })
})
