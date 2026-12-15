// @vitest-environment node
// Auditoria de lançamento (Luiz, 15/12/2026): a compra pelo Asaas de ponta a ponta, do site ao e-mail de acesso. Os testes de
// antes paravam na licença criada: quem pagava voltava para /compra/sucesso?session_id=atlas1:… e o cadastro RECUSAVA a prova
// (só aceitava "cs_…", da Stripe) — pagou e ficou sem acesso. Este teste usa a prova de verdade que o checkout gera.
import { describe, expect, it } from 'vitest'
import { cadastrar, type BoasVindas, type DepsCadastro } from '../functions/_shared/cadastro.ts'
import { criarCheckoutAsaas } from '../functions/_shared/pagamento/asaas-checkout.ts'
import { processarWebhookAsaas } from '../functions/_shared/pagamento/asaas-webhook.ts'
import { sessionIdDaUrl } from '../../src/web/cadastro-api.ts'
import { CONTA_ASAAS, montarAsaas, TOKEN_ASAAS } from './helpers-pagamento.ts'

const compra = { conta_id: CONTA_ASAAS, email: 'bia@padaria.com', documento: '52998224725', aceite_termos_versao: '1.0' }

async function comprar(extra: Record<string, unknown>, cobranca: Record<string, unknown>) {
  const m = montarAsaas()
  await criarCheckoutAsaas(m.deps, { ...compra, ...extra } as never)
  // A prova da compra é o que o Asaas devolve na volta para o site (successUrl) e carimba na cobrança (externalReference).
  const pedido = m.chamadasAsaas.map((c) => JSON.parse(String(c.body ?? '{}'))).find((b) => b.callback)
  const volta = new URL(pedido.callback.successUrl)
  const prova = sessionIdDaUrl(volta.search)
  const enviados: Array<{ email: string; dados: BoasVindas }> = []
  const deps: DepsCadastro = { ...m.deps, enviarBoasVindas: async (email, dados) => { enviados.push({ email, dados }) } }
  const pagar = (id = 'evt_1') => processarWebhookAsaas(m.deps, CONTA_ASAAS, JSON.stringify({ id, event: 'PAYMENT_RECEIVED', payment: { id: 'pay_1', customer: 'cus_a1', externalReference: pedido.externalReference, netValue: 190, status: 'RECEIVED', ...cobranca } }), TOKEN_ASAAS)
  return { m, deps, enviados, prova, volta, pedido, pagar }
}
const dados = { nome: 'Bia', empresa: 'Padaria da Bia', ramo: 'Padaria: pão e café', email: 'bia@padaria.com' }

describe('Asaas de ponta a ponta: do site ao e-mail de acesso', () => {
  it('Pix mensal: a volta para o site traz a prova, o cadastro aceita e o acesso vai para o e-mail da compra', async () => {
    const c = await comprar({ plano: 'start', ciclo: 'mensal', forma: 'pix' }, { subscription: 'sub_a2', billingType: 'PIX', value: 197 })
    expect(c.volta.origin + c.volta.pathname).toBe('https://loja.atlas.test/compra/sucesso')
    expect(c.prova).toBe(c.pedido.externalReference)
    // Antes de pagar (boleto ou Pix ainda não compensado): quem tem a prova vê que está pendente.
    expect(await cadastrar(c.deps, { session_id: c.prova, ...dados })).toMatchObject({ ok: false, pendente: true })
    await c.pagar()
    expect(await cadastrar(c.deps, { session_id: c.prova, ...dados })).toMatchObject({ ok: true, enviado_para: 'b***@padaria.com' })
    expect(c.enviados.map((e) => e.email)).toEqual(['bia@padaria.com'])
  })

  it('anual no cartão em 10x: também chega ao e-mail de acesso', async () => {
    const c = await comprar({ plano: 'team', ciclo: 'anual', forma: 'cartao', parcelas: 10 }, { installment: 'ins_1', billingType: 'CREDIT_CARD', value: 317.41 })
    await c.pagar()
    expect(await cadastrar(c.deps, { session_id: c.prova, ...dados })).toMatchObject({ ok: true })
    expect(c.enviados).toHaveLength(1)
  })

  it('prova inventada ou de outro formato continua recusada, na tela e no servidor', async () => {
    const c = await comprar({ plano: 'start', ciclo: 'mensal', forma: 'pix' }, { subscription: 'sub_a2', billingType: 'PIX', value: 197 })
    await c.pagar()
    for (const ruim of ['atlas1:start:mensal:1:-:chute', 'atlas1:ouro:mensal:1:-:abcdefghijklmnopqrstuvwx', `${c.prova}x`, 'atlas1:start:mensal:1:-:', "atlas1:start:mensal:1:-:abc' or 1=1"]) {
      await expect(cadastrar(c.deps, { session_id: ruim, ...dados }), ruim).rejects.toMatchObject({ codigo: 'cadastro_indisponivel' })
    }
    expect(sessionIdDaUrl('?session_id=atlas1:ouro:mensal:1:-:abcdefghijklmnopqrstuvwx')).toBe('')
    expect(sessionIdDaUrl('?session_id=cs_test_a1B2c3D4e5')).toBe('cs_test_a1B2c3D4e5')
  })
})
