/* eslint-disable */
// GRAVADO PELO ATLAS. NÃO EDITE: o Atlas regrava este arquivo. A ligação do sistema com o Stripe ou o Asaas para VENDER o sistema
// a outras empresas (assinaturas). O dinheiro cai sempre na conta do dono do sistema: a chave é a dele e só existe nas variáveis
// do servidor (Vercel), nunca em arquivo.
//
// O que tem aqui (igual em todo sistema, por isso não é escrito de novo a cada obra):
//   ambiente()         lê as variáveis do servidor que o Atlas configurou.
//   criarAssinatura()  cria a assinatura e devolve o endereço onde o comprador paga.
//   conferirAviso()    confere se o aviso de pagamento veio MESMO do gateway e diz, em palavras nossas, o que aconteceu.
//   pagarDeTeste()     só no modo de teste: faz uma compra inteira sem dinheiro de verdade (para a compra de teste do Atlas).
//
// O que NÃO tem aqui (é do seu sistema): as tabelas de planos e assinaturas, criar a empresa e o dono depois do pagamento,
// bloquear e liberar o acesso. Guarde o `idDaAssinatura` quando criar: todo aviso traz esse id.
import { createHash, createHmac, timingSafeEqual } from 'node:crypto'

export type Gateway = 'stripe' | 'asaas'
export interface Ambiente { gateway: Gateway; chave: string; teste: boolean; segredoDoAviso: string }
export interface Plano { nome: string; centavos: number; ciclo: 'mensal' | 'anual' }
export interface Comprador { nome: string; email: string; cpfCnpj?: string }
/** O que aconteceu, já traduzido. `daVenda: true` = o aviso traz a empresa. Com `daVenda: false`, procure `idDaAssinatura` entre as
 *  assinaturas que você guardou: achou, é da venda; não achou, é outra cobrança da mesma conta (responda 200 e ignore). */
export interface Aviso { tipo: 'pago' | 'atrasado' | 'cancelado' | 'devolvido' | 'outro'; daVenda: boolean; empresa: string | null; idDaAssinatura: string | null; idDoAviso: string; evento: string }

type Buscar = (url: string, init: { method: string; headers: Record<string, string>; body?: string }) => Promise<{ ok: boolean; status: number; text(): Promise<string> }>
const MARCA = 'venda:'
// CPF de exemplo dos livros (111.444.777-35): só para o comprador de mentira da compra de teste, no ambiente de testes.
const CPF_DE_EXEMPLO = '11144477735'
const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** Lê as variáveis do servidor. Falta alguma: erro claro (sem mostrar valor nenhum). */
export function ambiente(env: Record<string, string | undefined> = process.env): Ambiente {
  const gateway = env.VENDAS_GATEWAY === 'stripe' || env.VENDAS_GATEWAY === 'asaas' ? env.VENDAS_GATEWAY : env.STRIPE_SECRET_KEY ? 'stripe' : 'asaas'
  const chave = (gateway === 'stripe' ? env.STRIPE_SECRET_KEY : env.ASAAS_API_KEY) ?? ''
  if (!chave) throw new Error('A chave do gateway não está nas variáveis do servidor.')
  const teste = gateway === 'stripe' ? /^(sk|rk)_test_/.test(chave) : env.ASAAS_AMBIENTE !== 'producao'
  return { gateway, chave, teste, segredoDoAviso: env.VENDAS_AVISO_SEGREDO ?? '' }
}

// ───────────── conversa com o gateway ─────────────
function formulario(dados: Record<string, unknown>, prefixo = ''): string[] {
  const partes: string[] = []
  for (const [k, v] of Object.entries(dados)) {
    if (v === undefined || v === null) continue
    const nome = prefixo ? `${prefixo}[${k}]` : k
    if (typeof v === 'object') partes.push(...formulario(v as Record<string, unknown>, nome))
    else partes.push(`${encodeURIComponent(nome)}=${encodeURIComponent(String(v))}`)
  }
  return partes
}

async function pedir(a: Ambiente, metodo: 'GET' | 'POST', caminho: string, corpo: Record<string, unknown> | null, buscar: Buscar): Promise<any> {
  const stripe = a.gateway === 'stripe'
  const base = stripe ? 'https://api.stripe.com' : a.teste ? 'https://api-sandbox.asaas.com' : 'https://api.asaas.com'
  const headers: Record<string, string> = stripe
    ? { Authorization: `Bearer ${a.chave}`, Accept: 'application/json', ...(corpo ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}) }
    : { access_token: a.chave, Accept: 'application/json', 'User-Agent': 'sistema-vendas', ...(corpo ? { 'Content-Type': 'application/json' } : {}) }
  const r = await buscar(base + caminho, { method: metodo, headers, ...(corpo ? { body: stripe ? formulario(corpo).join('&') : JSON.stringify(corpo) } : {}) })
  const texto = await r.text()
  // O erro leva só o número da resposta e o caminho: nunca a chave nem o corpo.
  if (!r.ok) throw new Error(`O ${stripe ? 'Stripe' : 'Asaas'} respondeu ${r.status} em ${caminho.split('?')[0]}.`)
  try { return JSON.parse(texto || 'null') } catch { throw new Error(`O ${stripe ? 'Stripe' : 'Asaas'} respondeu algo que não entendi em ${caminho.split('?')[0]}.`) }
}

const hoje = () => new Date().toISOString().slice(0, 10)
const refDe = (empresa: string) => `${MARCA}${String(empresa).slice(0, 80)}`

/** A primeira cobrança de uma assinatura do Asaas (ela nasce um instante depois da assinatura). */
async function primeiraCobrancaAsaas(a: Ambiente, idDaAssinatura: string, buscar: Buscar, tentativas: number, pausaMs: number): Promise<{ id: string; invoiceUrl?: string }> {
  for (let i = 0; i < tentativas; i++) {
    const lista = await pedir(a, 'GET', `/v3/subscriptions/${encodeURIComponent(idDaAssinatura)}/payments`, null, buscar)
    const c = lista && Array.isArray(lista.data) ? lista.data[0] : null
    if (c && typeof c.id === 'string') return c
    await esperar(pausaMs)
  }
  throw new Error('O Asaas ainda não criou a primeira cobrança da assinatura.')
}

/**
 * Cria a assinatura no gateway do dono. `empresa` é o identificador da empresa (ou do cadastro pendente) no SEU sistema: ele volta
 * nos avisos de pagamento. Devolve o id da assinatura (guarde) e o endereço onde o comprador paga.
 * Stripe: o id só existe depois que o comprador paga; até lá `idDaAssinatura` é null e o aviso de "pago" traz o id e a empresa.
 */
export async function criarAssinatura(a: Ambiente, p: { empresa: string; plano: Plano; comprador: Comprador; voltarPara: string }, o: { buscar?: Buscar; tentativas?: number; pausaMs?: number } = {}): Promise<{ idDaAssinatura: string | null; pagarEm: string }> {
  const buscar = o.buscar ?? (fetch as unknown as Buscar)
  if (!Number.isInteger(p.plano.centavos) || p.plano.centavos <= 0) throw new Error('O preço do plano precisa ser em centavos, maior que zero.')
  if (a.gateway === 'stripe') {
    const s = await pedir(a, 'POST', '/v1/checkout/sessions', {
      mode: 'subscription', success_url: p.voltarPara, cancel_url: p.voltarPara, client_reference_id: p.empresa, customer_email: p.comprador.email,
      line_items: { 0: { quantity: 1, price_data: { currency: 'brl', unit_amount: p.plano.centavos, recurring: { interval: p.plano.ciclo === 'anual' ? 'year' : 'month' }, product_data: { name: p.plano.nome } } } },
      metadata: { venda: p.empresa }, subscription_data: { metadata: { venda: p.empresa } },
    }, buscar)
    if (!s || typeof s.url !== 'string') throw new Error('O Stripe não devolveu o endereço de pagamento.')
    return { idDaAssinatura: null, pagarEm: s.url }
  }
  const cliente = await pedir(a, 'POST', '/v3/customers', { name: p.comprador.nome, email: p.comprador.email, ...(p.comprador.cpfCnpj ? { cpfCnpj: p.comprador.cpfCnpj } : {}), externalReference: refDe(p.empresa) }, buscar)
  const ass = await pedir(a, 'POST', '/v3/subscriptions', { customer: cliente.id, billingType: 'UNDEFINED', value: p.plano.centavos / 100, nextDueDate: hoje(), cycle: p.plano.ciclo === 'anual' ? 'YEARLY' : 'MONTHLY', description: p.plano.nome, externalReference: refDe(p.empresa) }, buscar)
  const c = await primeiraCobrancaAsaas(a, ass.id, buscar, o.tentativas ?? 10, o.pausaMs ?? 1500)
  if (typeof c.invoiceUrl !== 'string') throw new Error('O Asaas não devolveu o endereço de pagamento.')
  return { idDaAssinatura: ass.id, pagarEm: c.invoiceUrl }
}

// ───────────── aviso de pagamento (webhook) ─────────────
const iguais = (x: string, y: string) => timingSafeEqual(createHash('sha256').update(x).digest(), createHash('sha256').update(y).digest())
function cabecalho(c: Record<string, string | string[] | undefined> | { get(n: string): string | null }, nome: string): string {
  if (typeof (c as { get?: unknown }).get === 'function') return (c as { get(n: string): string | null }).get(nome) ?? ''
  for (const [k, v] of Object.entries(c as Record<string, string | string[] | undefined>)) if (k.toLowerCase() === nome) return Array.isArray(v) ? (v[0] ?? '') : (v ?? '')
  return ''
}
const empresaDe = (ref: unknown): string | null => (typeof ref === 'string' && ref.startsWith(MARCA) ? ref.slice(MARCA.length) : null)
const texto = (v: unknown): string | null => (typeof v === 'string' && v ? v : null)

/**
 * Confere o aviso e traduz. Passe o corpo CRU (o texto exatamente como chegou, antes de qualquer JSON.parse) e os cabeçalhos.
 * Devolve null quando o aviso NÃO veio do gateway (assinatura errada, velho demais, sem segredo): responda 400 e não faça nada.
 */
export function conferirAviso(a: Ambiente, p: { cabecalhos: Record<string, string | string[] | undefined> | { get(n: string): string | null }; corpoCru: string; agora?: number }): Aviso | null {
  if (!a.segredoDoAviso || typeof p.corpoCru !== 'string') return null
  if (a.gateway === 'stripe') {
    const partes = cabecalho(p.cabecalhos, 'stripe-signature').split(',').map((x) => x.trim().split('='))
    const t = Number((partes.find((x) => x[0] === 't') ?? [])[1])
    const assinaturas = partes.filter((x) => x[0] === 'v1' && x[1]).map((x) => x[1])
    const agora = Math.floor((p.agora ?? Date.now()) / 1000)
    if (!Number.isFinite(t) || Math.abs(agora - t) > 300 || !assinaturas.length) return null
    const certa = createHmac('sha256', a.segredoDoAviso).update(`${t}.${p.corpoCru}`).digest('hex')
    if (!assinaturas.some((s) => iguais(s, certa))) return null
    let e: any
    try { e = JSON.parse(p.corpoCru) } catch { return null }
    const obj = e && e.data && e.data.object ? e.data.object : {}
    const meta = obj.metadata && obj.metadata.venda ? obj.metadata : obj.subscription_details && obj.subscription_details.metadata ? obj.subscription_details.metadata : obj.parent && obj.parent.subscription_details && obj.parent.subscription_details.metadata ? obj.parent.subscription_details.metadata : {}
    const empresa = texto(meta.venda) ?? (e.type === 'checkout.session.completed' ? texto(obj.client_reference_id) : null)
    const idDaAssinatura = e.type === 'customer.subscription.deleted' ? texto(obj.id) : texto(obj.subscription) ?? texto(obj.parent && obj.parent.subscription_details && obj.parent.subscription_details.subscription)
    const tipo: Aviso['tipo'] = e.type === 'invoice.paid' || (e.type === 'checkout.session.completed' && obj.payment_status === 'paid') ? 'pago'
      : e.type === 'invoice.payment_failed' ? 'atrasado' : e.type === 'customer.subscription.deleted' ? 'cancelado' : e.type === 'charge.refunded' ? 'devolvido' : 'outro'
    return { tipo, daVenda: !!empresa, empresa, idDaAssinatura, idDoAviso: String(e.id ?? ''), evento: String(e.type ?? '') }
  }
  if (!iguais(cabecalho(p.cabecalhos, 'asaas-access-token'), a.segredoDoAviso)) return null
  let e: any
  try { e = JSON.parse(p.corpoCru) } catch { return null }
  const evento = String((e && e.event) ?? '')
  const alvo = (e && (e.payment ?? e.subscription)) ?? {}
  const empresa = empresaDe(alvo.externalReference)
  const idDaAssinatura = e && e.subscription ? texto(e.subscription.id) : texto(alvo.subscription)
  const tipo: Aviso['tipo'] = evento === 'PAYMENT_CONFIRMED' || evento === 'PAYMENT_RECEIVED' ? 'pago' : evento === 'PAYMENT_OVERDUE' ? 'atrasado'
    : evento === 'PAYMENT_REFUNDED' ? 'devolvido' : evento === 'SUBSCRIPTION_DELETED' || evento === 'SUBSCRIPTION_INACTIVATED' ? 'cancelado' : 'outro'
  return { tipo, daVenda: !!empresa, empresa, idDaAssinatura, idDoAviso: String((e && e.id) ?? ''), evento }
}

// ───────────── compra de teste (só no modo de teste do gateway) ─────────────
/**
 * Faz uma compra inteira SEM dinheiro de verdade: cria o comprador e a assinatura e paga com o meio de teste do gateway. Depois disso
 * o gateway manda o aviso de "pago" para /api/vendas/webhook, como numa venda de verdade. Com chave de verdade, recusa.
 */
export async function pagarDeTeste(a: Ambiente, p: { empresa: string; plano: Plano; comprador: Comprador }, o: { buscar?: Buscar; tentativas?: number; pausaMs?: number } = {}): Promise<{ idDaAssinatura: string }> {
  if (!a.teste) throw new Error('A compra de teste só existe no modo de teste do gateway.')
  const buscar = o.buscar ?? (fetch as unknown as Buscar)
  if (a.gateway === 'stripe') {
    const meio = await pedir(a, 'POST', '/v1/payment_methods', { type: 'card', card: { token: 'tok_visa' } }, buscar)
    const cliente = await pedir(a, 'POST', '/v1/customers', { name: p.comprador.nome, email: p.comprador.email, metadata: { venda: p.empresa } }, buscar)
    await pedir(a, 'POST', `/v1/payment_methods/${encodeURIComponent(meio.id)}/attach`, { customer: cliente.id }, buscar)
    const produto = await pedir(a, 'POST', '/v1/products', { name: `${p.plano.nome} (compra de teste)` }, buscar)
    const ass = await pedir(a, 'POST', '/v1/subscriptions', {
      customer: cliente.id, default_payment_method: meio.id, metadata: { venda: p.empresa },
      items: { 0: { price_data: { currency: 'brl', product: produto.id, unit_amount: p.plano.centavos, recurring: { interval: p.plano.ciclo === 'anual' ? 'year' : 'month' } } } },
    }, buscar)
    if (!ass || (ass.status !== 'active' && ass.status !== 'trialing')) throw new Error('O Stripe criou a assinatura de teste, mas ela não ficou paga.')
    return { idDaAssinatura: String(ass.id) }
  }
  const cliente = await pedir(a, 'POST', '/v3/customers', { name: p.comprador.nome, email: p.comprador.email, cpfCnpj: p.comprador.cpfCnpj ?? CPF_DE_EXEMPLO, externalReference: refDe(p.empresa) }, buscar)
  const ass = await pedir(a, 'POST', '/v3/subscriptions', { customer: cliente.id, billingType: 'BOLETO', value: p.plano.centavos / 100, nextDueDate: hoje(), cycle: p.plano.ciclo === 'anual' ? 'YEARLY' : 'MONTHLY', description: `${p.plano.nome} (compra de teste)`, externalReference: refDe(p.empresa) }, buscar)
  const c = await primeiraCobrancaAsaas(a, ass.id, buscar, o.tentativas ?? 10, o.pausaMs ?? 1500)
  await pedir(a, 'POST', `/v3/sandbox/payment/${encodeURIComponent(c.id)}/confirm`, {}, buscar)
  return { idDaAssinatura: String(ass.id) }
}
