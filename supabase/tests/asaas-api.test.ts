import { describe, expect, it } from 'vitest'
import { BASE_PRODUCAO, BASE_SANDBOX, criarAsaasApi } from '../functions/_shared/pagamento/asaas-api.ts'
import type { FetchFn } from '../functions/_shared/pagamento/stripe-api.ts'

function gravador(resp: (url: string) => { status: number; corpo: unknown } = () => ({ status: 200, corpo: { id: 'x' } })) {
  const chamadas: Array<{ url: string; method: string; headers: Record<string, string>; body?: string }> = []
  const f: FetchFn = async (url, init) => { chamadas.push({ url, ...init }); const r = resp(url); return { status: r.status, json: async () => r.corpo } }
  return { f, chamadas }
}

describe('Asaas (M158): cliente da API', () => {
  it('chave de teste ($aact_hmlg_) vai para o sandbox; de produção, para a API real; a chave vai no cabeçalho access_token', async () => {
    const g = gravador()
    const t = criarAsaasApi('$aact_hmlg_abc', g.f)
    expect(t.sandbox).toBe(true)
    await t.criarCliente({ name: 'Ana', email: 'ana@x.com', cpfCnpj: '12345678909', externalReference: 'r1' })
    expect(g.chamadas[0].url).toBe(`${BASE_SANDBOX}/customers`)
    expect(g.chamadas[0].headers.access_token).toBe('$aact_hmlg_abc')
    expect(g.chamadas[0].headers.Authorization).toBeUndefined()
    const p = criarAsaasApi('$aact_prod_abc', g.f)
    expect(p.sandbox).toBe(false)
    await p.cancelarAssinatura('sub_1')
    expect(g.chamadas[1]).toMatchObject({ url: `${BASE_PRODUCAO}/subscriptions/sub_1`, method: 'DELETE' })
  })

  it('lê a 1ª cobrança da assinatura com o link de pagamento', async () => {
    const g = gravador(() => ({ status: 200, corpo: { data: [{ id: 'pay_1', invoiceUrl: 'https://sandbox.asaas.com/i/pay_1', value: 197, status: 'PENDING' }] } }))
    const c = await criarAsaasApi('$aact_hmlg_k', g.f).cobrancasDaAssinatura('sub_9')
    expect(g.chamadas[0]).toMatchObject({ url: `${BASE_SANDBOX}/subscriptions/sub_9/payments`, method: 'GET' })
    expect(c).toEqual([{ id: 'pay_1', invoiceUrl: 'https://sandbox.asaas.com/i/pay_1', value: 197, status: 'PENDING', installment: null }])
  })

  it('parcelado no cartão manda installmentCount e o total', async () => {
    const g = gravador(() => ({ status: 200, corpo: { id: 'pay_2', invoiceUrl: 'https://x/i', value: 285.12, status: 'PENDING', installment: 'ins_1' } }))
    const c = await criarAsaasApi('$aact_hmlg_k', g.f).criarParcelamento({ customer: 'cus_1', installmentCount: 10, totalValue: 2851.2, dueDate: '2026-12-14', description: 'Atlas', externalReference: 'r' })
    expect(JSON.parse(g.chamadas[0].body!)).toMatchObject({ customer: 'cus_1', billingType: 'CREDIT_CARD', installmentCount: 10, totalValue: 2851.2 })
    expect(c.installment).toBe('ins_1')
  })

  it('erro do Asaas vira mensagem amigável, sem vazar a chave', async () => {
    const g = gravador(() => ({ status: 400, corpo: { errors: [{ code: 'invalid_cpfCnpj', description: 'O CPF/CNPJ informado é inválido.' }] } }))
    const api = criarAsaasApi('$aact_hmlg_segredo', g.f)
    await expect(api.criarCliente({ name: 'a', email: 'a@b.co', cpfCnpj: '1', externalReference: 'r' })).rejects.toMatchObject({ status: 400, message: expect.stringContaining('CPF/CNPJ informado é inválido') })
    await expect(api.criarCliente({ name: 'a', email: 'a@b.co', cpfCnpj: '1', externalReference: 'r' })).rejects.not.toMatchObject({ message: expect.stringContaining('segredo') })
  })

  it('Asaas fora do ar vira 502 com "nada foi cobrado"', async () => {
    const f: FetchFn = async () => { throw new Error('rede') }
    await expect(criarAsaasApi('$aact_hmlg_k', f).criarAssinatura({ customer: 'c', billingType: 'PIX', value: 197, cycle: 'MONTHLY', nextDueDate: '2026-12-14', description: 'd', externalReference: 'r' })).rejects.toMatchObject({ status: 502, message: expect.stringContaining('Nada foi cobrado') })
  })
})
