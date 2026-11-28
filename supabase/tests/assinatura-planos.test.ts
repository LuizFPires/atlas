// @vitest-environment node
// Planos (Luiz, 28/11/2026): sem implantação. Start R$ 197, Team R$ 297, Master R$ 397 por mês (US$ igual);
// anual = 12 meses com 20% de desconto. O cliente paga o 1º mês (ou o ano) já na contratação; parou de pagar, o Atlas para.
import { describe, expect, it } from 'vitest'
import { criarCheckout } from '../functions/_shared/pagamento/checkout.ts'
import { processarWebhook } from '../functions/_shared/pagamento/webhook.ts'
import { PLANOS_ATLAS, valorDoPlano, appsIncluidos } from '../functions/_shared/pagamento/config.ts'
import { assinarStripe, CONTA, evento, montarPag } from './helpers-pagamento.ts'

const corpoDe = (c: { body?: string }) => new URLSearchParams(c.body)
type M = ReturnType<typeof montarPag>
async function enviar(m: M, ev: object) {
  const corpo = JSON.stringify(ev)
  return processarWebhook(m.deps, CONTA, corpo, await assinarStripe(corpo))
}
const pedido = (extra: Record<string, unknown> = {}) => ({ conta_id: CONTA, tipo: 'assinatura' as const, plano: 'team', ciclo: 'anual', email: 'ze@barbearia.com.br', aceite_termos_versao: '1.2', documento: '52998224725', ...extra })
const sessao = (extra: Record<string, unknown> = {}) => ({
  id: 'cs_a1', mode: 'subscription', payment_status: 'paid', amount_total: 285120, currency: 'brl', customer: 'cus_a', subscription: 'sub_a',
  metadata: { atlas_tipo: 'assinatura', atlas_conta: CONTA, atlas_plano: 'team', atlas_ciclo: 'anual' },
  customer_details: { email: 'Ze@Barbearia.com.br', name: 'Zé Silva' }, ...extra,
})

describe('preços dos planos', () => {
  it('mensal 197/297/397; anual = 12 × mensal − 20%', () => {
    expect(PLANOS_ATLAS.start.mensal).toBe(197)
    expect(valorDoPlano('start', 'anual')).toBe(1891.2)
    expect(valorDoPlano('team', 'anual')).toBe(2851.2)
    expect(valorDoPlano('master', 'anual')).toBe(3811.2)
    expect(valorDoPlano('master', 'mensal')).toBe(397)
  })
  it('apps prontos incluídos só no anual: Start 0, Team 1, Master 2; no mensal, nenhum', () => {
    expect([appsIncluidos('start', 'anual'), appsIncluidos('team', 'anual'), appsIncluidos('master', 'anual')]).toEqual([0, 1, 2])
    expect([appsIncluidos('start', 'mensal'), appsIncluidos('team', 'mensal'), appsIncluidos('master', 'mensal')]).toEqual([0, 0, 0])
  })
})

describe('checkout da assinatura', () => {
  it('Team anual em real: assinatura de ano, R$ 2.851,20, só cartão, sem implantação', async () => {
    const m = montarPag()
    await criarCheckout(m.deps, pedido())
    const f = corpoDe(m.chamadas[0])
    expect(f.get('mode')).toBe('subscription')
    expect(f.get('line_items[0][price_data][currency]')).toBe('brl')
    expect(f.get('line_items[0][price_data][unit_amount]')).toBe('285120')
    expect(f.get('line_items[0][price_data][recurring][interval]')).toBe('year')
    expect(f.get('line_items[1][price_data][unit_amount]')).toBeNull()
    expect(f.get('metadata[atlas_plano]')).toBe('team')
    expect(f.get('subscription_data[metadata][atlas_plano]')).toBe('team')
  })
  it('Start mensal em dólar: US$ 197 por mês', async () => {
    const m = montarPag()
    await criarCheckout(m.deps, pedido({ plano: 'start', ciclo: 'mensal', mercado: 'us' }))
    const f = corpoDe(m.chamadas[0])
    expect(f.get('line_items[0][price_data][currency]')).toBe('usd')
    expect(f.get('line_items[0][price_data][unit_amount]')).toBe('19700')
    expect(f.get('line_items[0][price_data][recurring][interval]')).toBe('month')
  })
  it('plano ou ciclo desconhecido é recusado; sem aceite, sem pagamento', async () => {
    const m = montarPag()
    await expect(criarCheckout(m.deps, pedido({ plano: 'gold' }))).rejects.toMatchObject({ codigo: 'plano_invalido' })
    await expect(criarCheckout(m.deps, pedido({ ciclo: 'semanal' }))).rejects.toMatchObject({ codigo: 'plano_invalido' })
    await expect(criarCheckout(m.deps, pedido({ aceite_termos_versao: '' }))).rejects.toMatchObject({ codigo: 'aceite_obrigatorio' })
  })
})

describe('webhook da assinatura', () => {
  it('pagou: cria a licença ativa com o plano, o ciclo e a assinatura', async () => {
    const m = montarPag()
    await enviar(m, evento('checkout.session.completed', sessao()))
    expect(m.store.licencas).toHaveLength(2)
    const lic = m.store.licencas[1]
    expect(lic.status).toBe('ativa')
    expect(lic.plano).toBe('team')
    expect(lic.ciclo).toBe('anual')
    expect(lic.gateway_assinatura_ref).toBe('sub_a')
  })
  it('valor menor que o do plano, moeda trocada ou sessão que não é nossa: não concede', async () => {
    for (const s of [sessao({ amount_total: 285119 }), sessao({ currency: 'usd' }), sessao({ metadata: { atlas_tipo: 'assinatura', atlas_conta: 'outra', atlas_plano: 'team', atlas_ciclo: 'anual' } }), sessao({ payment_status: 'unpaid' })]) {
      const m = montarPag()
      await enviar(m, evento('checkout.session.completed', s))
      expect(m.store.licencas).toHaveLength(1)
    }
  })
})
