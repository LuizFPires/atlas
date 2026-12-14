// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { lerReferencia, montarReferencia, processarWebhookAsaas } from '../functions/_shared/pagamento/asaas-webhook.ts'
import { MOTIVO_CONTESTACAO } from '../functions/_shared/pagamento/webhook.ts'
import { CONTA_ASAAS, montarAsaas, TOKEN_ASAAS } from './helpers-pagamento.ts'

type M = ReturnType<typeof montarAsaas>
let seq = 0
const ev = (event: string, payment: Record<string, unknown>, id = `evt_a${++seq}`) => ({ id, event, payment })
const REF = montarReferencia({ plano: 'start', ciclo: 'mensal', parcelas: 1, rep: null, nonce: 'n1' })
const pag = (extra: Record<string, unknown> = {}) => ({ id: 'pay_1', customer: 'cus_1', subscription: 'sub_1', installment: null, externalReference: REF, billingType: 'PIX', value: 197, netValue: 195.01, status: 'RECEIVED', ...extra })
async function enviar(m: M, e: object, token: string | null = TOKEN_ASAAS, conta = CONTA_ASAAS) {
  return processarWebhookAsaas(m.deps, conta, JSON.stringify(e), token)
}
async function comSessao(email = 'bia@padaria.com', ref = REF) {
  const m = montarAsaas()
  await m.store.registrarSessao(CONTA_ASAAS, ref, email)
  return m
}
const licDe = async (m: M, email = 'bia@padaria.com') => { const c = await m.store.clientePorEmail(email); return c ? m.store.licencaDoCliente(c.id) : null }

describe('Asaas (M158): referência da compra', () => {
  it('ida e volta; qualquer coisa fora do formato é ignorada', () => {
    const r = montarReferencia({ plano: 'team', ciclo: 'anual', parcelas: 10, rep: 'marina', nonce: 'abc123' })
    expect(lerReferencia(r)).toEqual({ plano: 'team', ciclo: 'anual', parcelas: 10, rep: 'marina', nonce: 'abc123' })
    expect(lerReferencia(montarReferencia({ plano: 'start', ciclo: 'mensal', parcelas: 1, rep: null, nonce: 'x' }))?.rep).toBeNull()
    for (const ruim of [null, '', 'outra-coisa', 'atlas1:ouro:mensal:1:-:x', 'atlas1:start:mensal:11:-:x', 'atlas1:start:semanal:1:-:x']) expect(lerReferencia(ruim)).toBeNull()
  })
})

describe('Asaas (M158): o aviso de pagamento', () => {
  it('recusa token errado ou ausente (comparação em tempo constante), conta desconhecida e token não configurado', async () => {
    const m = await comSessao()
    await expect(enviar(m, ev('PAYMENT_RECEIVED', pag()), 'errado')).rejects.toMatchObject({ status: 401 })
    await expect(enviar(m, ev('PAYMENT_RECEIVED', pag()), null)).rejects.toMatchObject({ status: 401 })
    await expect(enviar(m, ev('PAYMENT_RECEIVED', pag()), TOKEN_ASAAS, 'nao-existe')).rejects.toMatchObject({ status: 404 })
    m.deps.segredosAsaas.tokenWebhook = async () => null
    await expect(enviar(m, ev('PAYMENT_RECEIVED', pag()))).rejects.toMatchObject({ status: 503 })
    expect(await licDe(m)).toBeNull()
  })

  it('conta da Stripe não aceita aviso do Asaas', async () => {
    const m = await comSessao()
    await expect(enviar(m, ev('PAYMENT_RECEIVED', pag()), TOKEN_ASAAS, 'conta-1')).rejects.toMatchObject({ status: 404 })
  })

  it('Pix recebido: cria cliente e licença ativa com o plano, grava o pagamento com a taxa e marca a compra como paga', async () => {
    const m = await comSessao()
    expect(await enviar(m, ev('PAYMENT_RECEIVED', pag()))).toEqual({ ok: true })
    const lic = (await licDe(m))!
    expect(lic).toMatchObject({ status: 'ativa', conta_gateway_id: CONTA_ASAAS, gateway_assinatura_ref: 'sub_1', gateway_cliente_ref: 'cus_1', plano: 'start', ciclo: 'mensal' })
    expect(m.store.pagamentos.find((p) => p.gateway_ref === 'pay_1')).toMatchObject({ licenca_id: lic.id, status: 'pago', valor: 197, tipo: 'mensalidade', taxa_gateway: 1.99 })
    expect((await m.store.sessaoPorId(REF))?.paga).toBe(true)
  })

  it('o mesmo evento duas vezes conta uma vez; CONFIRMED e depois RECEIVED do mesmo pagamento não duplicam', async () => {
    const m = await comSessao()
    const e = ev('PAYMENT_CONFIRMED', pag({ billingType: 'CREDIT_CARD', status: 'CONFIRMED' }))
    await enviar(m, e)
    expect(await enviar(m, e)).toEqual({ ok: true, duplicado: true })
    await enviar(m, ev('PAYMENT_RECEIVED', pag({ billingType: 'CREDIT_CARD' })))
    expect(m.store.pagamentos.filter((p) => p.gateway_ref === 'pay_1')).toHaveLength(1)
    expect(m.store.clientes.filter((c) => c.email_compra === 'bia@padaria.com')).toHaveLength(1)
  })

  it('valor abaixo do plano, referência de fora ou compra que não começou aqui: não libera nada', async () => {
    const m = await comSessao()
    expect(await enviar(m, ev('PAYMENT_RECEIVED', pag({ value: 1 })))).toEqual({ ok: true, ignorado: true })
    expect(await enviar(m, ev('PAYMENT_RECEIVED', pag({ id: 'pay_2', externalReference: 'cobranca-manual' })))).toEqual({ ok: true, ignorado: true })
    const outra = montarReferencia({ plano: 'start', ciclo: 'mensal', parcelas: 1, rep: null, nonce: 'nunca-registrada' })
    expect(await enviar(m, ev('PAYMENT_RECEIVED', pag({ id: 'pay_3', externalReference: outra })))).toEqual({ ok: true, ignorado: true })
    expect(await licDe(m)).toBeNull()
  })

  it('anual parcelado em 10x no cartão: a 1ª parcela confirmada libera o plano anual', async () => {
    const ref = montarReferencia({ plano: 'team', ciclo: 'anual', parcelas: 10, rep: null, nonce: 'p10' })
    const m = await comSessao('rui@oficina.com', ref)
    await enviar(m, ev('PAYMENT_CONFIRMED', pag({ id: 'pay_p1', subscription: null, installment: 'ins_1', externalReference: ref, billingType: 'CREDIT_CARD', value: 317.41, netValue: 310 })))
    expect(await licDe(m, 'rui@oficina.com')).toMatchObject({ status: 'ativa', plano: 'team', ciclo: 'anual', gateway_assinatura_ref: 'ins_1' })
    // Parcelado não renova sozinho: vale 12 meses e encerra ao fim (renovar = comprar de novo).
    expect((await licDe(m, 'rui@oficina.com'))?.mensalidade_encerra_em?.toISOString()).toBe('2027-11-18T12:00:00.000Z')
    // As parcelas seguintes só gravam o pagamento; não mexem no fim.
    await enviar(m, ev('PAYMENT_RECEIVED', pag({ id: 'pay_p2', subscription: null, installment: 'ins_1', externalReference: ref, value: 317.41 })))
    expect((await licDe(m, 'rui@oficina.com'))?.mensalidade_encerra_em?.toISOString()).toBe('2027-11-18T12:00:00.000Z')
  })

  it('anual parcelado com parcela menor que a conta dos juros: não libera', async () => {
    const ref = montarReferencia({ plano: 'team', ciclo: 'anual', parcelas: 10, rep: null, nonce: 'p10b' })
    const m = await comSessao('rui@oficina.com', ref)
    await enviar(m, ev('PAYMENT_CONFIRMED', pag({ id: 'pay_p1', subscription: null, installment: 'ins_1', externalReference: ref, value: 285.12 })))
    expect(await licDe(m, 'rui@oficina.com')).toBeNull()
  })

  it('representante do link fica com a venda', async () => {
    const ref = montarReferencia({ plano: 'start', ciclo: 'mensal', parcelas: 1, rep: 'marina', nonce: 'r1' })
    const m = await comSessao('bia@padaria.com', ref)
    await enviar(m, ev('PAYMENT_RECEIVED', pag({ externalReference: ref })))
    const c = await m.store.clientePorEmail('bia@padaria.com')
    expect(c?.representante_codigo).toBe('marina')
  })

  it('mês seguinte pago: grava o pagamento e tira do atraso; cobrança vencida põe em atraso', async () => {
    const m = await comSessao()
    await enviar(m, ev('PAYMENT_RECEIVED', pag()))
    await enviar(m, ev('PAYMENT_OVERDUE', pag({ id: 'pay_2', status: 'OVERDUE' })))
    expect((await licDe(m))!.pausa_prevista_em).not.toBeNull()
    await enviar(m, ev('PAYMENT_RECEIVED', pag({ id: 'pay_2' })))
    const lic = (await licDe(m))!
    expect(lic.status).toBe('ativa')
    expect(lic.pausa_prevista_em).toBeNull()
    expect(m.store.pagamentos.filter((p) => p.licenca_id === lic.id && p.status === 'pago')).toHaveLength(2)
  })

  it('Pix ou boleto da 1ª cobrança que venceu sem pagar: nada a fazer (não existe licença ainda)', async () => {
    const m = await comSessao()
    expect(await enviar(m, ev('PAYMENT_OVERDUE', pag({ status: 'OVERDUE' })))).toEqual({ ok: true })
    expect(await licDe(m)).toBeNull()
  })

  it('reembolso total marca o pagamento como estornado e reentrega do pagamento não desfaz', async () => {
    const m = await comSessao()
    await enviar(m, ev('PAYMENT_RECEIVED', pag()))
    await enviar(m, ev('PAYMENT_REFUNDED', pag({ status: 'REFUNDED' })))
    expect(m.store.pagamentos.find((p) => p.gateway_ref === 'pay_1')?.status).toBe('estornado')
    await enviar(m, ev('PAYMENT_RECEIVED', pag()))
    expect(m.store.pagamentos.find((p) => p.gateway_ref === 'pay_1')?.status).toBe('estornado')
  })

  it('contestação bloqueia a licença; revertida a favor do Atlas, desbloqueia', async () => {
    const m = await comSessao()
    await enviar(m, ev('PAYMENT_RECEIVED', pag()))
    await enviar(m, ev('PAYMENT_CHARGEBACK_REQUESTED', pag({ status: 'CHARGEBACK_REQUESTED' })))
    expect((await licDe(m))).toMatchObject({ bloqueio_motivo: MOTIVO_CONTESTACAO })
    await enviar(m, ev('PAYMENT_AWAITING_CHARGEBACK_REVERSAL', pag({ status: 'AWAITING_CHARGEBACK_REVERSAL' })))
    expect((await licDe(m))?.bloqueada_em).toBeNull()
  })

  it('assinatura apagada no Asaas: cancela a licença; evento desconhecido responde ok sem mexer', async () => {
    const m = await comSessao()
    await enviar(m, ev('PAYMENT_RECEIVED', pag()))
    expect(await enviar(m, { id: 'evt_s1', event: 'SUBSCRIPTION_DELETED', subscription: { id: 'sub_1' } })).toEqual({ ok: true })
    expect((await licDe(m))?.status).toBe('cancelada')
    expect(await enviar(m, ev('PAYMENT_BANK_SLIP_VIEWED', pag()))).toEqual({ ok: true, ignorado: true })
  })

  it('corpo inválido: 400', async () => {
    const m = await comSessao()
    await expect(processarWebhookAsaas(m.deps, CONTA_ASAAS, 'nao-json', TOKEN_ASAAS)).rejects.toMatchObject({ status: 400 })
    await expect(processarWebhookAsaas(m.deps, CONTA_ASAAS, '{"event":"PAYMENT_RECEIVED"}', TOKEN_ASAAS)).rejects.toMatchObject({ status: 400 })
  })
})
