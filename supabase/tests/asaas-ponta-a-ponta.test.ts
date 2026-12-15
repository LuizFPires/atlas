// @vitest-environment node
// Auditoria de lançamento (Luiz, 15/12/2026): a compra pelo Asaas de ponta a ponta, do site ao e-mail de acesso. Os testes de
// antes paravam na licença criada: quem pagava voltava para /compra/sucesso?session_id=atlas1:… e o cadastro RECUSAVA a prova
// (só aceitava "cs_…", da Stripe) — pagou e ficou sem acesso. Este teste usa a prova de verdade que o checkout gera.
import { describe, expect, it } from 'vitest'
import { montarPagamentoConfirmado } from '../functions/_shared/emails-avisos.ts'
import { cadastrar, type BoasVindas, type DepsCadastro } from '../functions/_shared/cadastro.ts'
import { criarCheckoutAsaas, situacaoDaCompra } from '../functions/_shared/pagamento/asaas-checkout.ts'
import { valorDoPlano } from '../functions/_shared/pagamento/config.ts'
import { enviarAvisosDeCompra, processarWebhookAsaas } from '../functions/_shared/pagamento/asaas-webhook.ts'
import { sessionIdDaUrl } from '../../src/web/cadastro-api.ts'
import { CONTA_ASAAS, montarAsaas, TOKEN_ASAAS } from './helpers-pagamento.ts'
import { chamar } from './helpers-portal.ts'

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

  // Boleto pago dias depois, ou Pix pago com a página fechada: ninguém volta para o site. O e-mail é o único caminho.
  describe('e-mail "pagamento confirmado" (quem pagou com a página fechada)', () => {
    async function comAviso(falha = false) {
      const c = await comprar({ plano: 'start', ciclo: 'mensal', forma: 'boleto' }, { subscription: 'sub_a2', billingType: 'BOLETO', value: 197 })
      const avisos: Array<{ email: string; link: string }> = []
      c.m.deps.avisarPagamentoConfirmado = async (email, a) => { if (falha) throw new Error('e-mail fora do ar'); avisos.push({ email, link: a.link }) }
      return { ...c, avisos }
    }
    const inicio = new WeakMap<object, number>()
    const depois = (c: { m: { deps: { agora: () => Date } } }, min: number) => { if (!inicio.has(c.m)) inicio.set(c.m, c.m.deps.agora().getTime()); const t = inicio.get(c.m)! + min * 60_000; c.m.deps.agora = () => new Date(t) }
    // Luiz (15/12/2026 15h28): pagou o Pix no site, preencheu o cadastro em 44 s e mesmo assim recebeu "falta um passo".
    // O aviso agora espera 15 minutos e só sai para quem ainda não fez o cadastro.
    it('o primeiro pagamento agenda UM e-mail, que só sai 15 minutos depois, com o mesmo endereço da volta do site', async () => {
      const c = await comAviso()
      await c.pagar('evt_1')
      await c.pagar('evt_1') // reentrega do mesmo aviso
      await c.pagar('evt_2') // CONFIRMED e depois RECEIVED do mesmo pagamento
      expect(c.avisos).toEqual([])
      depois(c, 14); await enviarAvisosDeCompra(c.m.deps)
      expect(c.avisos).toEqual([])
      depois(c, 16); await enviarAvisosDeCompra(c.m.deps); await enviarAvisosDeCompra(c.m.deps)
      expect(c.avisos).toEqual([{ email: 'bia@padaria.com', link: c.volta.toString() }])
      expect(sessionIdDaUrl(new URL(c.avisos[0].link).search)).toBe(c.prova)
    })
    it('quem terminou o cadastro na tela não recebe o "falta um passo"', async () => {
      const c = await comAviso()
      await c.pagar()
      expect(await cadastrar(c.deps, { session_id: c.prova, ...dados })).toMatchObject({ ok: true })
      depois(c, 16); await enviarAvisosDeCompra(c.m.deps)
      expect(c.avisos).toEqual([])
    })
    it('e-mail fora do ar não desfaz a compra: a licença fica ativa, o cadastro continua aberto e o aviso tenta de novo depois', async () => {
      const c = await comAviso(true)
      await c.pagar()
      depois(c, 16)
      await expect(enviarAvisosDeCompra(c.m.deps)).resolves.toMatchObject({ enviados: 0 })
      expect(await cadastrar(c.deps, { session_id: c.prova, ...dados })).toMatchObject({ ok: true })
    })
    it('a cobrança do mês seguinte não manda esse e-mail de novo', async () => {
      const c = await comAviso()
      await c.pagar()
      await processarWebhookAsaas(c.m.deps, CONTA_ASAAS, JSON.stringify({ id: 'evt_9', event: 'PAYMENT_RECEIVED', payment: { id: 'pay_2', customer: 'cus_a1', subscription: 'sub_a2', externalReference: c.pedido.externalReference, billingType: 'BOLETO', value: 197, netValue: 190, status: 'RECEIVED' } }), TOKEN_ASAAS)
      depois(c, 16); await enviarAvisosDeCompra(c.m.deps)
      expect(c.avisos).toHaveLength(1)
    })
    it('o relógio do banco chama /compra/lembrar (rota aberta, sem segredo), que manda os vencidos, no máximo uma volta por minuto', async () => {
      const c = await comAviso()
      await c.pagar()
      depois(c, 16)
      const ctx = { deps: c.m.deps, pagamento: c.m.deps, asaas: { deps: c.m.deps, contaId: CONTA_ASAAS }, carregarKit: async () => [], autorizarServico: () => false }
      const r1 = await (await chamar(ctx as never, '/compra/lembrar', null)).json()
      const r2 = await (await chamar(ctx as never, '/compra/lembrar', null)).json()
      expect(r1).toMatchObject({ ok: true, enviados: 1 })
      expect(r2).toMatchObject({ ok: true, pulou: true })
      expect(c.avisos).toHaveLength(1)
    })
    it('o e-mail diz o que fazer, tem o botão e não promete atendimento humano', () => {
      const m = montarPagamentoConfirmado({ link: 'https://atlas-ia.app.br/compra/sucesso?session_id=atlas1%3Astart%3Amensal%3A1%3A-%3Aabcdefghijklmnopqrstuvwx' })
      expect(m.assunto).toBe('Pagamento confirmado: falta um passo para usar o Atlas')
      expect(m.html).toContain('href="https://atlas-ia.app.br/compra/sucesso?session_id=atlas1%3Astart')
      expect(m.texto).toContain('https://atlas-ia.app.br/compra/sucesso?session_id=')
      expect(m.texto + m.html).not.toMatch(/atendente|suporte humano|fale com a gente|WhatsApp/i)
      // Endereço que não é https seguro: sem botão (nunca um link estranho num e-mail nosso).
      expect(montarPagamentoConfirmado({ link: 'javascript:alert(1)' }).html).not.toContain('javascript:')
    })
  })

  // Luiz (15/12/2026 17h43): a compra de dentro do Atlas instalado, no Brasil, também vai pelo Asaas (antes ia pela Stripe).
  // Quem compra pelo app já tem a licença do teste grátis (cortesia): a compra a converte, sem barrar e sem criar outra.
  describe('compra de dentro do app (teste grátis virando pago)', () => {
    async function comCortesia() {
      const m = montarAsaas()
      const { licenca } = await m.store.criarCompra({ email: 'bia@padaria.com', nome: 'Bia', valor: 0, conta_gateway_id: null as never, gateway_cliente_ref: null as never, agora: m.deps.agora() })
      Object.assign(licenca, { tipo: 'cortesia', origem: 'degustacao', conta_gateway_id: null, validade_em: new Date(m.deps.agora().getTime() + 7 * 86_400_000) })
      return { m, licenca }
    }
    it('o checkout aceita o e-mail com teste grátis e devolve o Pix, com a volta na página "pelo app"', async () => {
      const { m } = await comCortesia()
      m.respAsaas.fn = (url) => (/pixQrCode$/.test(url) ? { status: 200, corpo: { encodedImage: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk', payload: '00020126580014br.gov.bcb.pix0136abc5204000053039865406197.005802BR', expirationDate: '2026-12-16 23:59:59' } } : null)
      const r = await criarCheckoutAsaas(m.deps, { ...compra, plano: 'team', ciclo: 'mensal', forma: 'pix', origem: 'app' } as never)
      expect(r.pix?.copia).toBeTruthy()
      const pedido = m.chamadasAsaas.map((c) => JSON.parse(String(c.body ?? '{}'))).find((b) => b.callback)
      expect(new URL(pedido.callback.successUrl).pathname).toBe('/compra/pelo-app')
    })
    it('pago, a licença do teste grátis vira paga, na mesma licença (o computador segue ativado)', async () => {
      const { m, licenca } = await comCortesia()
      await criarCheckoutAsaas(m.deps, { ...compra, plano: 'team', ciclo: 'mensal', forma: 'pix', origem: 'app' } as never)
      const pedido = m.chamadasAsaas.map((c) => JSON.parse(String(c.body ?? '{}'))).find((b) => b.callback)
      await processarWebhookAsaas(m.deps, CONTA_ASAAS, JSON.stringify({ id: 'evt_app', event: 'PAYMENT_RECEIVED', payment: { id: 'pay_app', customer: 'cus_a1', subscription: 'sub_app', externalReference: pedido.externalReference, billingType: 'PIX', value: valorDoPlano('team', 'mensal'), netValue: 1, status: 'RECEIVED' } }), TOKEN_ASAAS)
      expect(m.store.licencas.filter((l) => l.cliente_id === licenca.cliente_id)).toHaveLength(1)
      expect(m.store.licencas.find((l) => l.id === licenca.id)).toMatchObject({ tipo: 'paga', status: 'ativa', conta_gateway_id: CONTA_ASAAS })
    })
    it('licença já paga continua barrada, mesmo pelo app', async () => {
      const { m, licenca } = await comCortesia()
      Object.assign(licenca, { tipo: 'paga', conta_gateway_id: 'outra' })
      await expect(criarCheckoutAsaas(m.deps, { ...compra, plano: 'team', ciclo: 'mensal', forma: 'pix', origem: 'app' } as never)).rejects.toMatchObject({ codigo: 'ja_tem_licenca' })
    })
  })

  // Luiz (15/12/2026 13h33): a página de fatura do Asaas "parece golpe". Protótipo aprovado às 13h42: no Pix, o QR Code aparece no
  // próprio site do Atlas, e a tela segue sozinha quando o Pix cai.
  describe('Pix no próprio site', () => {
    const QR = { encodedImage: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk', payload: '00020126580014br.gov.bcb.pix0136abc5204000053039865406197.005802BR', expirationDate: '2026-12-16 23:59:59' }
    it('no Pix mensal, devolve o QR Code, o copia e cola e a prova da compra (e o endereço do Asaas de reserva)', async () => {
      const m = montarAsaas()
      m.respAsaas.fn = (url) => (/\/payments\/pay_a1\/pixQrCode$/.test(url) ? { status: 200, corpo: QR } : null)
      const r = await criarCheckoutAsaas(m.deps, { ...compra, plano: 'start', ciclo: 'mensal', forma: 'pix' } as never)
      expect(r.url).toMatch(/^https:\/\//)
      expect(r.pix).toEqual({ imagem: QR.encodedImage, copia: QR.payload, ref: expect.stringMatching(/^atlas1:start:mensal:1:-:/), valor: 197 })
      expect(sessionIdDaUrl(`?session_id=${encodeURIComponent(r.pix!.ref)}`)).toBe(r.pix!.ref)
    })
    it('sem QR Code (ex.: conta sem chave Pix) segue pela página do Asaas, sem quebrar a compra', async () => {
      const m = montarAsaas()
      m.respAsaas.fn = (url) => (/pixQrCode$/.test(url) ? { status: 400, corpo: { errors: [{ description: 'Chave Pix não encontrada' }] } } : null)
      const r = await criarCheckoutAsaas(m.deps, { ...compra, plano: 'start', ciclo: 'mensal', forma: 'pix' } as never)
      expect(r.url).toMatch(/^https:\/\//)
      expect(r.pix).toBeUndefined()
    })
    it('boleto e cartão não pedem QR Code', async () => {
      const m = montarAsaas()
      const r = await criarCheckoutAsaas(m.deps, { ...compra, plano: 'start', ciclo: 'mensal', forma: 'boleto' } as never)
      expect(r.pix).toBeUndefined()
      expect(m.chamadasAsaas.some((c) => /pixQrCode/.test(c.url))).toBe(false)
    })
    it('situação da compra: a tela pergunta se o Pix caiu; prova inventada responde só "não pago"', async () => {
      const c = await comprar({ plano: 'start', ciclo: 'mensal', forma: 'pix' }, { subscription: 'sub_a2', billingType: 'PIX', value: 197 })
      expect(await situacaoDaCompra(c.m.deps, CONTA_ASAAS, c.prova)).toEqual({ paga: false })
      await c.pagar()
      expect(await situacaoDaCompra(c.m.deps, CONTA_ASAAS, c.prova)).toEqual({ paga: true })
      for (const ruim of ['', 'atlas1:start:mensal:1:-:chute', 'cs_test_123456789', null, 42]) expect(await situacaoDaCompra(c.m.deps, CONTA_ASAAS, ruim)).toEqual({ paga: false })
    })
  })

  // Teste real do Luiz (15/12/2026 14h51): pagou com um e-mail que já tinha licença (de 20/11). O site deixou pagar e o servidor
  // recusou o aviso do Asaas (409): dinheiro recebido, nenhum acesso, e o Asaas tentando de novo (fila de avisos em risco).
  describe('e-mail que já tem o Atlas', () => {
    it('o checkout recusa ANTES de criar cliente ou cobrança no Asaas, e diz o que fazer', async () => {
      const c = await comprar({ plano: 'start', ciclo: 'mensal', forma: 'pix' }, { subscription: 'sub_a2', billingType: 'PIX', value: 197 })
      await c.pagar()
      const antes = c.m.chamadasAsaas.length
      await expect(criarCheckoutAsaas(c.m.deps, { ...compra, plano: 'team', ciclo: 'mensal', forma: 'pix' } as never)).rejects.toMatchObject({ codigo: 'ja_tem_licenca', status: 409, message: expect.stringMatching(/Minha conta/) })
      expect(c.m.chamadasAsaas.length).toBe(antes)
    })
    it('se mesmo assim um pagamento chegar para e-mail com licença de outra conta, o aviso é aceito (não trava a fila do Asaas) e nada é criado', async () => {
      const m = montarAsaas()
      await criarCheckoutAsaas(m.deps, { ...compra, plano: 'start', ciclo: 'mensal', forma: 'pix' } as never)
      const pedido = m.chamadasAsaas.map((x) => JSON.parse(String(x.body ?? '{}'))).find((b) => b.callback)
      // A licença antiga do mesmo e-mail é de outra conta (Stripe), criada depois do checkout (corrida rara, mas possível).
      const { licenca } = await m.store.criarCompra({ email: 'bia@padaria.com', nome: 'bia', valor: 4800, conta_gateway_id: 'conta-stripe', gateway_cliente_ref: null, agora: m.deps.agora() })
      const r = await processarWebhookAsaas(m.deps, CONTA_ASAAS, JSON.stringify({ id: 'evt_x', event: 'PAYMENT_RECEIVED', payment: { id: 'pay_1', customer: 'cus_a1', subscription: 'sub_a2', externalReference: pedido.externalReference, billingType: 'PIX', value: 197, netValue: 190, status: 'RECEIVED' } }), TOKEN_ASAAS)
      expect(r).toMatchObject({ ok: true, ignorado: true })
      expect((await m.store.licencaPorId(licenca.id))?.conta_gateway_id).toBe('conta-stripe')
    })
  })
})

