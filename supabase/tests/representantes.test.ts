// @vitest-environment node
// M89 — Representantes (Luiz, 04/12/2026). Quem vende o Atlas tem link e código; a venda só entra na carteira pelo link dele
// (ou quando o Luiz liga à mão). Faixa do mês = a que a carteira fechou no mês anterior; primeiro mês paga 20%.
import { describe, expect, it } from 'vitest'
import { lerEmailsAdmin } from '../functions/_shared/admin.ts'
import { criarCheckout } from '../functions/_shared/pagamento/checkout.ts'
import { processarWebhook } from '../functions/_shared/pagamento/webhook.ts'
import { faixaDe, limparCodigo } from '../functions/_shared/representantes.ts'
import { assinarStripe, CONTA, evento, montarPag, SK_TESTE } from './helpers-pagamento.ts'
import { chamar, comDoisClientes, JWT_ANA } from './helpers-portal.ts'

const JWT_LUIZ = 'jwt-luiz'
const MARINA = { nome: 'Marina Duarte', cidade: 'Belo Horizonte', uf: 'MG', email: 'Marina@Exemplo.com.br', telefone: '(31) 90000-0000', codigo: 'MARINA' }

async function montar() {
  const m = await comDoisClientes()
  m.sessoes.set(JWT_LUIZ, { auth_user_id: 'auth-luiz', email: 'luiz@atlas.com' })
  const admin = { ...m.deps, emailsAdmin: lerEmailsAdmin('luiz@atlas.com') }
  const ctx = () => m.ctx({ admin })
  const bruto = (rota: string, corpo: object = {}, jwt: string | null = JWT_LUIZ) => chamar(ctx(), rota, jwt, corpo)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const post = async (rota: string, corpo: object = {}): Promise<any> => (await bruto(rota, corpo)).json()
  return { ...m, bruto, post }
}
type MP = ReturnType<typeof montarPag>
async function webhook(m: MP, ev: object) {
  const corpo = JSON.stringify(ev)
  return processarWebhook(m.deps, CONTA, corpo, await assinarStripe(corpo))
}
const sessao = (email: string, rep?: string, id = 'cs_r1') => ({
  id, mode: 'subscription', payment_status: 'paid', amount_total: 29700, currency: 'brl', customer: `cus_${id}`, subscription: `sub_${id}`,
  metadata: { atlas_tipo: 'assinatura', atlas_conta: CONTA, atlas_plano: 'team', atlas_ciclo: 'mensal', ...(rep ? { atlas_rep: rep } : {}) },
  customer_details: { email, name: 'Juliana Reis' },
})
const rep = (m: MP, codigo: string, extra: object = {}) => {
  const r = { id: `r-${codigo}`, nome: codigo, cidade: null, uf: null, email: `${codigo}@x.com`, telefone: null, codigo, situacao: 'ativo' as const, criado_em: new Date('2026-03-01T12:00:00Z'), suspenso_em: null, desligado_em: null, percentual_saida: null, ...extra }
  m.store.representantes.push(r)
  return r
}

describe('faixas do programa', () => {
  it('20% abaixo de R$ 75 mil, sobe por degrau e para em 45% a partir de R$ 350 mil', () => {
    expect([0, 30000, 74999.99].map(faixaDe)).toEqual([20, 20, 20])
    expect([75000, 120000, 150000, 170000, 210000, 230000, 250000, 270000, 300000, 350000, 900000].map(faixaDe)).toEqual([22.5, 25, 27.5, 30, 32.5, 35, 37.5, 40, 42.5, 45, 45])
  })
  it('o código vira minúsculo, sem espaço; o que não é código vira nulo', () => {
    expect(limparCodigo('  MARINA ')).toBe('marina')
    expect(limparCodigo('ab')).toBeNull()
    expect(limparCodigo('mari na')).toBeNull()
    expect(limparCodigo("x'; drop")).toBeNull()
    expect(limparCodigo(undefined)).toBeNull()
  })
})

describe('admin: criar e listar representantes', () => {
  it('só o administrador: sem login 401, cliente do portal 403', async () => {
    const m = await montar()
    expect((await m.bruto('/admin/representantes', {}, null)).status).toBe(401)
    expect((await m.bruto('/admin/representantes', {}, JWT_ANA)).status).toBe(403)
    expect((await m.bruto('/admin/representantes/criar', MARINA, JWT_ANA)).status).toBe(403)
    expect(m.store.representantes).toHaveLength(0)
  })
  it('cria com o código em minúsculas e o e-mail normalizado; devolve o link de venda', async () => {
    const m = await montar()
    const r = await m.post('/admin/representantes/criar', MARINA)
    expect(r.representante).toMatchObject({ nome: 'Marina Duarte', codigo: 'marina', email: 'marina@exemplo.com.br', situacao: 'ativo', link: 'https://atlas-ia.app.br/r/marina' })
    expect(m.store.representantes).toHaveLength(1)
  })
  it('recusa código ou e-mail repetido e dado inválido, com frase clara', async () => {
    const m = await montar()
    await m.post('/admin/representantes/criar', MARINA)
    const rep1 = await m.bruto('/admin/representantes/criar', { ...MARINA, email: 'outra@x.com' })
    expect(rep1.status).toBe(409)
    expect((await rep1.json()).erro).toBe('codigo_em_uso')
    expect((await (await m.bruto('/admin/representantes/criar', { ...MARINA, codigo: 'marina2' })).json()).erro).toBe('email_em_uso')
    expect((await (await m.bruto('/admin/representantes/criar', { ...MARINA, codigo: 'a b', email: 'n@x.com' })).json()).erro).toBe('codigo_invalido')
    expect((await (await m.bruto('/admin/representantes/criar', { ...MARINA, codigo: 'nova', email: 'sem-arroba' })).json()).erro).toBe('email_invalido')
    expect((await (await m.bruto('/admin/representantes/criar', { ...MARINA, codigo: 'nova', email: 'n@x.com', nome: ' ' })).json()).erro).toBe('nome_invalido')
    expect(m.store.representantes).toHaveLength(1)
  })
  it('lista com clientes, faturamento do mês, faixa (do mês anterior), quanto recebe e o resumo', async () => {
    const m = await montar() // agora = 18/11/2026; Ana e Beto pagaram R$ 4.800 cada em novembro
    const { representante } = await m.post('/admin/representantes/criar', MARINA)
    Object.assign(m.store.representantes[0], { criado_em: new Date('2026-09-10T12:00:00Z') })
    Object.assign(m.store.clientes[0], { representante_id: representante.id, representante_origem: 'link' })
    // outubro: a carteira fechou com R$ 80.000 → faixa de novembro = 22,5%
    await m.store.gravarPagamento({ licenca_id: 'l1', conta_gateway_id: CONTA, tipo: 'mensalidade', valor: 80000, status: 'pago', gateway_ref: 'in_out', gateway_pi: 'pi_out', pago_em: new Date('2026-10-15T12:00:00Z') })
    // pagamento estornado em novembro não conta
    await m.store.gravarPagamento({ licenca_id: 'l1', conta_gateway_id: CONTA, tipo: 'mensalidade', valor: 999, status: 'estornado', gateway_ref: 'in_est', gateway_pi: 'pi_est', pago_em: new Date('2026-11-05T12:00:00Z') })
    const r = await m.post('/admin/representantes')
    expect(r.representantes).toHaveLength(1)
    expect(r.representantes[0]).toMatchObject({ nome: 'Marina Duarte', clientes: 1, faturou_mes: 4800, fechou_mes_anterior: 80000, faixa: 22.5, recebe_mes: 1080, situacao: 'ativo' })
    expect(r.resumo).toMatchObject({ ativos: 1, suspensos: 0, desligados: 0, clientes_carteiras: 1, clientes_atlas: 2, faturamento_carteiras: 4800, vai_para_representantes: 1080 })
  })
  it('no primeiro mês do representante a faixa é 20%, mesmo com carteira grande', async () => {
    const m = await montar()
    const { representante } = await m.post('/admin/representantes/criar', MARINA) // criada em novembro
    Object.assign(m.store.clientes[0], { representante_id: representante.id })
    await m.store.gravarPagamento({ licenca_id: 'l1', conta_gateway_id: CONTA, tipo: 'mensalidade', valor: 200000, status: 'pago', gateway_ref: 'in_out', gateway_pi: 'pi_out', pago_em: new Date('2026-10-15T12:00:00Z') })
    const r = await m.post('/admin/representantes')
    expect(r.representantes[0]).toMatchObject({ faixa: 20, recebe_mes: 960 })
  })
  it('o mês vira no horário de Brasília: pagamento de 01/11 às 01h UTC ainda é de outubro', async () => {
    const m = await montar()
    const { representante } = await m.post('/admin/representantes/criar', MARINA)
    Object.assign(m.store.representantes[0], { criado_em: new Date('2026-09-10T12:00:00Z') })
    Object.assign(m.store.clientes[0], { representante_id: representante.id })
    await m.store.gravarPagamento({ licenca_id: 'l1', conta_gateway_id: CONTA, tipo: 'mensalidade', valor: 75000, status: 'pago', gateway_ref: 'in_v', gateway_pi: 'pi_v', pago_em: new Date('2026-11-01T01:00:00Z') })
    const r = await m.post('/admin/representantes')
    expect(r.representantes[0]).toMatchObject({ faturou_mes: 4800, fechou_mes_anterior: 75000, faixa: 22.5 })
  })
})

describe('a venda entra na carteira só pelo link', () => {
  it('o checkout leva o código limpo no metadata; código torto não trava a compra', async () => {
    const m = montarPag()
    const ped = { conta_id: CONTA, tipo: 'assinatura' as const, plano: 'team', ciclo: 'mensal', email: 'ju@loja.com', aceite_termos_versao: '1.5', documento: '52998224725' }
    await criarCheckout(m.deps, { ...ped, representante: ' MARINA ' })
    expect(new URLSearchParams(m.chamadas.at(-1)?.body).get('metadata[atlas_rep]')).toBe('marina')
    await criarCheckout(m.deps, { ...ped, email: 'ju2@loja.com', representante: 'x y z!' })
    expect(new URLSearchParams(m.chamadas.at(-1)?.body).get('metadata[atlas_rep]')).toBeNull()
  })
  it('cliente novo que pagou com o código de um representante ativo entra na carteira dele', async () => {
    const m = montarPag()
    const r = rep(m, 'marina')
    await webhook(m, evento('checkout.session.completed', sessao('ju@loja.com', 'marina')))
    const c = m.store.clientes.find((x) => x.email_compra === 'ju@loja.com')
    expect(c).toMatchObject({ representante_id: r.id, representante_codigo: 'marina', representante_origem: 'link' })
    expect(c?.representante_ligado_em).toBeInstanceOf(Date)
  })
  it('sem código, nada é ligado', async () => {
    const m = montarPag()
    rep(m, 'marina')
    await webhook(m, evento('checkout.session.completed', sessao('ju@loja.com')))
    const c = m.store.clientes.find((x) => x.email_compra === 'ju@loja.com')
    expect(c?.representante_id ?? null).toBeNull()
    expect(c?.representante_codigo ?? null).toBeNull()
  })
  it('código de ninguém, de suspenso ou de desligado: guarda o código, sem carteira (venda sem representante definido)', async () => {
    const m = montarPag()
    rep(m, 'caio', { situacao: 'suspenso' })
    rep(m, 'bruna', { situacao: 'desligado' })
    await webhook(m, evento('checkout.session.completed', sessao('a@x.com', 'ninguem', 'cs_1')))
    await webhook(m, evento('checkout.session.completed', sessao('b@x.com', 'caio', 'cs_2')))
    await webhook(m, evento('checkout.session.completed', sessao('c@x.com', 'bruna', 'cs_3')))
    for (const [e, cod] of [['a@x.com', 'ninguem'], ['b@x.com', 'caio'], ['c@x.com', 'bruna']]) {
      const c = m.store.clientes.find((x) => x.email_compra === e)
      expect(c?.representante_id ?? null).toBeNull()
      expect(c?.representante_codigo).toBe(cod)
    }
  })
  it('quem já é cliente não muda de carteira por comprar de novo com outro link', async () => {
    const m = montarPag()
    const marina = rep(m, 'marina')
    rep(m, 'caio')
    Object.assign(m.store.licencas[0], { conta_gateway_id: CONTA }) // Ana já tinha a licença paga nesta conta
    await webhook(m, evento('checkout.session.completed', sessao('ju@loja.com', 'marina', 'cs_1')))
    await webhook(m, evento('checkout.session.completed', sessao('ju@loja.com', 'caio', 'cs_2')))
    await webhook(m, evento('checkout.session.completed', sessao('ana@loja.com', 'caio', 'cs_3'))) // Ana já era cliente, sem representante
    expect(m.store.clientes.find((x) => x.email_compra === 'ju@loja.com')?.representante_id).toBe(marina.id)
    expect(m.store.clientes.find((x) => x.email_compra === 'ana@loja.com')?.representante_id ?? null).toBeNull()
  })
})

describe('admin: um representante, ligar à mão, suspender e desligar', () => {
  it('detalhe: dados, carteira e os clientes com plano, situação e o que pagaram no mês', async () => {
    const m = await montar()
    const { representante } = await m.post('/admin/representantes/criar', MARINA)
    Object.assign(m.store.clientes[0], { representante_id: representante.id, empresa: 'Loja da Ana' })
    Object.assign(m.store.licencas[0], { plano: 'team', ciclo: 'mensal' })
    const r = await m.post('/admin/representantes/ver', { id: representante.id })
    expect(r.representante).toMatchObject({ nome: 'Marina Duarte', telefone: '(31) 90000-0000', clientes: 1, faturou_mes: 4800, faixa: 20, link: 'https://atlas-ia.app.br/r/marina' })
    expect(r.clientes).toEqual([{ cliente_id: 'c1', nome: 'Loja da Ana', email: 'ana@loja.com', plano: 'team', ciclo: 'mensal', pagou_mes: 4800, situacao: 'em_dia', origem: null }])
    expect((await m.bruto('/admin/representantes/ver', { id: 'nao-existe' })).status).toBe(404)
  })
  it('ligar um cliente à mão pelo e-mail da compra; e-mail desconhecido avisa', async () => {
    const m = await montar()
    const { representante } = await m.post('/admin/representantes/criar', MARINA)
    const r = await m.post('/admin/representantes/ligar', { id: representante.id, email: ' BETO@outra.com ' })
    expect(r).toMatchObject({ ok: true })
    expect(m.store.clientes[1]).toMatchObject({ representante_id: representante.id, representante_origem: 'manual' })
    const erro = await m.bruto('/admin/representantes/ligar', { id: representante.id, email: 'ninguem@x.com' })
    expect(erro.status).toBe(404)
    expect((await erro.json()).erro).toBe('cliente_nao_encontrado')
  })
  it('vendas sem representante definido aparecem na lista e somem quando o Luiz liga ou deixa sem', async () => {
    const m = await montar()
    const { representante } = await m.post('/admin/representantes/criar', MARINA)
    Object.assign(m.store.clientes[0], { representante_codigo: 'ninguem' })
    Object.assign(m.store.clientes[1], { representante_codigo: 'outro' })
    let r = await m.post('/admin/representantes')
    expect(r.sem_representante.map((x: { email: string; codigo: string }) => [x.email, x.codigo])).toEqual([['ana@loja.com', 'ninguem'], ['beto@outra.com', 'outro']])
    await m.post('/admin/representantes/ligar', { id: representante.id, email: 'ana@loja.com' })
    await m.post('/admin/representantes/ligar', { id: null, email: 'beto@outra.com' }) // deixar sem
    r = await m.post('/admin/representantes')
    expect(r.sem_representante).toEqual([])
    expect(m.store.clientes[1]).toMatchObject({ representante_id: null, representante_codigo: null })
  })
  it('suspender e reativar; desligar grava o percentual do dia e a data, e não volta atrás', async () => {
    const m = await montar()
    const { representante } = await m.post('/admin/representantes/criar', MARINA)
    Object.assign(m.store.representantes[0], { criado_em: new Date('2026-09-10T12:00:00Z') })
    Object.assign(m.store.clientes[0], { representante_id: representante.id })
    await m.store.gravarPagamento({ licenca_id: 'l1', conta_gateway_id: CONTA, tipo: 'mensalidade', valor: 120000, status: 'pago', gateway_ref: 'in_out', gateway_pi: 'pi_out', pago_em: new Date('2026-10-15T12:00:00Z') })
    expect((await m.post('/admin/representantes/situacao', { id: representante.id, situacao: 'suspenso' })).representante.situacao).toBe('suspenso')
    expect(m.store.representantes[0].suspenso_em).toBeInstanceOf(Date)
    expect((await m.post('/admin/representantes/situacao', { id: representante.id, situacao: 'ativo' })).representante.situacao).toBe('ativo')
    const d = await m.post('/admin/representantes/situacao', { id: representante.id, situacao: 'desligado' })
    expect(d.representante).toMatchObject({ situacao: 'desligado', percentual_saida: 25, faixa: 25 })
    expect(d.representante.recebe_ate).toBe(m.store.representantes[0].desligado_em!.toISOString()) // 07/12/2026: só até o dia da saída
    const volta = await m.bruto('/admin/representantes/situacao', { id: representante.id, situacao: 'ativo' })
    expect(volta.status).toBe(409)
    expect(m.store.representantes[0].situacao).toBe('desligado')
  })
  // Luiz (07/12/2026): o contrato fica só com a indenização da Lei 4.886/65; sem participação depois da saída.
  it('desligado recebe só o que os clientes pagaram até o dia da saída, com o percentual da saída; depois, zero', async () => {
    const m = await montar()
    const { representante } = await m.post('/admin/representantes/criar', MARINA)
    Object.assign(m.store.clientes[0], { representante_id: representante.id })
    const hora = 3600_000
    Object.assign(m.store.representantes[0], { situacao: 'desligado', desligado_em: new Date(m.deps.agora().getTime() + hora), percentual_saida: 30 })
    expect((await m.post('/admin/representantes')).representantes[0]).toMatchObject({ faixa: 30, recebe_mes: 1440 })
    Object.assign(m.store.representantes[0], { desligado_em: new Date(m.deps.agora().getTime() - hora) })
    expect((await m.post('/admin/representantes')).representantes[0]).toMatchObject({ recebe_mes: 0 })
    Object.assign(m.store.representantes[0], { desligado_em: new Date('2025-11-01T12:00:00Z') })
    expect((await m.post('/admin/representantes')).representantes[0]).toMatchObject({ faixa: 0, recebe_mes: 0 })
  })
})

// M90 (Luiz, 04/12/2026): o faturamento BRUTO da carteira define a faixa; o percentual é aplicado sobre o LÍQUIDO
// (o que os clientes pagaram, menos a taxa do meio de pagamento; estorno fica de fora).
describe('participação sobre o valor líquido', () => {
  const faturaPaga = (id: string, pi: string | null) => ({ id, customer: 'cus_ana', subscription: 'sub_ana', amount_paid: 29700, amount_due: 29700, currency: 'brl', payment_intent: pi, billing_reason: 'subscription_cycle', lines: { data: [{ period: { end: 1800000000 } }] } })
  const comAna = () => {
    const m = montarPag()
    Object.assign(m.store.licencas[0], { conta_gateway_id: CONTA, gateway_cliente_ref: 'cus_ana', gateway_assinatura_ref: 'sub_ana' })
    return m
  }
  it('a Stripe informa a taxa pelo pagamento (em centavos) e ela é lida em reais', async () => {
    const m = comAna()
    m.responder.fn = (url) => (url.includes('/v1/payment_intents/pi_1') ? { status: 200, corpo: { id: 'pi_1', latest_charge: { balance_transaction: { fee: 1215 } } } } : null)
    expect(await m.deps.stripe(SK_TESTE).taxaDoPagamento('pi_1')).toBe(12.15)
    expect(m.chamadas.at(-1)?.url).toContain('expand[]=latest_charge.balance_transaction')
    m.responder.fn = () => ({ status: 200, corpo: { id: 'pi_2', latest_charge: { balance_transaction: null } } })
    expect(await m.deps.stripe(SK_TESTE).taxaDoPagamento('pi_2')).toBeNull()
    expect(await m.deps.stripe(SK_TESTE).taxaDoPagamento('')).toBeNull()
  })
  it('fatura paga guarda a taxa junto do pagamento', async () => {
    const m = comAna()
    m.responder.fn = (url) => (url.includes('/v1/payment_intents/pi_9') ? { status: 200, corpo: { id: 'pi_9', latest_charge: { balance_transaction: { fee: 1215 } } } } : null)
    await webhook(m, evento('invoice.paid', faturaPaga('in_9', 'pi_9')))
    expect(m.store.pagamentos.find((p) => p.gateway_ref === 'in_9')).toMatchObject({ status: 'pago', valor: 297, taxa_gateway: 12.15 })
  })
  it('se a Stripe não responder a taxa, o pagamento é gravado do mesmo jeito (taxa fica em branco)', async () => {
    const m = comAna()
    m.responder.fn = (url) => (url.includes('/v1/payment_intents/') ? { status: 500, corpo: { error: { code: 'api_error' } } } : null)
    const r = await webhook(m, evento('invoice.paid', faturaPaga('in_8', 'pi_8')))
    expect(r.ok).toBe(true)
    const p = m.store.pagamentos.find((x) => x.gateway_ref === 'in_8')
    expect(p?.status).toBe('pago')
    expect(p?.taxa_gateway ?? null).toBeNull()
  })
  it('no admin: a faixa vem do bruto do mês anterior e o "recebe" é o percentual do líquido', async () => {
    const m = await montar()
    const { representante } = await m.post('/admin/representantes/criar', MARINA)
    Object.assign(m.store.representantes[0], { criado_em: new Date('2026-09-10T12:00:00Z') })
    Object.assign(m.store.clientes[0], { representante_id: representante.id })
    await m.store.gravarPagamento({ licenca_id: 'l1', conta_gateway_id: CONTA, tipo: 'mensalidade', valor: 76000, status: 'pago', gateway_ref: 'in_out', gateway_pi: 'pi_out', pago_em: new Date('2026-10-15T12:00:00Z') })
    await m.store.gravarTaxaPagamento(CONTA, 'in_out', 3000) // líquido de outubro seria 73.000, mas a faixa olha o bruto (76.000 → 22,5%)
    const novembro = m.store.pagamentos.find((p) => p.licenca_id === 'l1' && p.status === 'pago' && p.gateway_ref !== 'in_out')
    if (!novembro) throw new Error('cenário sem o pagamento de novembro')
    await m.store.gravarTaxaPagamento(novembro.conta_gateway_id, novembro.gateway_ref, 200)
    const r = await m.post('/admin/representantes')
    expect(r.representantes[0]).toMatchObject({ faturou_mes: 4800, taxa_mes: 200, liquido_mes: 4600, fechou_mes_anterior: 76000, faixa: 22.5, recebe_mes: 1035, pagamentos_sem_taxa: 0 })
    expect(r.resumo).toMatchObject({ faturamento_carteiras: 4800, liquido_carteiras: 4600, vai_para_representantes: 1035 })
  })
  it('pagamento ainda sem taxa lida entra pelo valor cheio e é contado como pendente', async () => {
    const m = await montar()
    const { representante } = await m.post('/admin/representantes/criar', MARINA)
    Object.assign(m.store.clientes[0], { representante_id: representante.id })
    const r = await m.post('/admin/representantes')
    expect(r.representantes[0]).toMatchObject({ faturou_mes: 4800, taxa_mes: 0, liquido_mes: 4800, recebe_mes: 960, pagamentos_sem_taxa: 1 })
  })
})
