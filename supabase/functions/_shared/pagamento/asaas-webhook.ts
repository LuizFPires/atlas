// Milestone 158 (Luiz, 14/12/2026): aviso de pagamento do Asaas (vendas em real da SBL).
// O Asaas não assina o corpo: manda o token que cadastramos no cabeçalho asaas-access-token. Comparação em tempo constante.
// Ordem igual à da Stripe: conta → token → idempotência por evento → tratamento. Falha ao tratar libera o evento e
// devolve erro para o Asaas reenviar. Evento desconhecido responde 200 (não adianta reenviar).
import { diferencaPaga, lerReferenciaTroca, renovacaoPaga } from './troca-plano-asaas.ts'
import { desligarExcesso } from '../troca-plano.ts'
import { COMPUTADORES } from '../planos.ts'
import { iguais } from '../cripto.ts'
import { atribuirVenda, limparCodigo } from '../representantes.ts'
import type { Licenca } from '../tipos.ts'
import { ErroRegra } from '../tipos.ts'
import type { AsaasApi } from './asaas-api.ts'
import { marcarAtraso, sairDoAtraso } from './atraso.ts'
import { type CicloPlano, cicloDe, type DepsPagamento, MAX_PARCELAS, planoDe, type PlanoAtlas, planoParcelado, valorDoPlano } from './config.ts'
import { assinaturaEncerrada, contestacaoEncerrada, contestado, jaEraCliente } from './webhook.ts'

/** Chave da API e token do aviso, pelo nome guardado em contas_gateway (ASAAS_<ref>_SK / ASAAS_<ref>_WEBHOOK). Nunca arquivo. */
export interface SegredosAsaas {
  chave(ref: string): Promise<string | null>
  tokenWebhook(ref: string): Promise<string | null>
}
export interface DepsAsaas extends DepsPagamento {
  segredosAsaas: SegredosAsaas
  asaas: (chave: string) => AsaasApi
  /** 1º pagamento confirmado e a pessoa ainda sem cadastro: e-mail com o endereço para terminar (boleto pago dias depois, Pix pago
   *  com a página fechada). Ausente ou falhando: a compra vale do mesmo jeito. */
  avisarPagamentoConfirmado?: (email: string, aviso: { link: string }) => Promise<void>
}

/** O endereço do site para onde quem pagou volta (e o do e-mail "pagamento confirmado"). null = endereço de retorno não configurado. */
export function urlDaCompra(base: string | null | undefined, ref: string): string | null {
  let u: URL | null
  try { u = base ? new URL(/^https:\/\/[^/]+\.vercel\.app(\/|$)/i.test(base) ? 'https://atlas-ia.app.br' : base) : null } catch { u = null }
  if (!u || u.protocol !== 'https:' || u.username || u.password) return null
  return `${u.origin}/compra/sucesso?session_id=${encodeURIComponent(ref)}`
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Obj = Record<string, any>
const str = (v: unknown) => (typeof v === 'string' && v ? v : null)
const dinheiro = (v: unknown) => Math.round(Number(v ?? 0) * 100) / 100

/** O que a compra é, carimbado por NÓS na cobrança (externalReference). Também é o id da "sessão" que prova a compra no cadastro. */
export interface ReferenciaAsaas { plano: PlanoAtlas; ciclo: CicloPlano; parcelas: number; rep: string | null; nonce: string }
const NONCE_RE = /^[A-Za-z0-9_-]{1,40}$/
export const montarReferencia = (r: ReferenciaAsaas) => `atlas1:${r.plano}:${r.ciclo}:${r.parcelas}:${r.rep ?? '-'}:${r.nonce}`
export function lerReferencia(v: unknown): ReferenciaAsaas | null {
  const p = typeof v === 'string' ? v.split(':') : []
  if (p.length !== 6 || p[0] !== 'atlas1') return null
  const plano = planoDe(p[1])
  const ciclo = cicloDe(p[2])
  const parcelas = /^\d{1,2}$/.test(p[3]) ? Number(p[3]) : 0
  if (!plano || !ciclo || parcelas < 1 || parcelas > MAX_PARCELAS || !NONCE_RE.test(p[5])) return null
  if (ciclo === 'mensal' && parcelas !== 1) return null // só o anual parcela
  return { plano, ciclo, parcelas, rep: p[4] === '-' ? null : limparCodigo(p[4]), nonce: p[5] }
}

/** Quanto cada cobrança desta compra precisa valer, no mínimo (à vista = o plano; parcelado = a parcela com os juros). */
export function valorMinimoDaCobranca(r: ReferenciaAsaas): number {
  const total = valorDoPlano(r.plano, r.ciclo)
  return r.parcelas > 1 ? planoParcelado(total, r.parcelas).parcela : total
}

export async function processarWebhookAsaas(d: DepsAsaas, contaId: string, corpoBruto: string, token: string | null): Promise<{ ok: true; duplicado?: boolean; ignorado?: boolean }> {
  const conta = await d.store.contaGateway(contaId)
  if (!conta || conta.gateway !== 'asaas') throw new ErroRegra('conta_desconhecida', 'Conta de pagamento não encontrada.', 404)
  const esperado = await d.segredosAsaas.tokenWebhook(conta.segredo_ref)
  if (!esperado) throw new ErroRegra('gateway_nao_configurado', 'O aviso de pagamento ainda não foi configurado.', 503)
  if (!token || !iguais(token, esperado)) throw new ErroRegra('token_invalido', 'Token inválido.', 401)
  let ev: Obj
  try { ev = JSON.parse(corpoBruto) } catch { throw new ErroRegra('corpo_invalido', 'Corpo inválido.', 400) }
  const eventoId = str(ev?.id)
  const tipo = str(ev?.event)
  if (!eventoId || !tipo) throw new ErroRegra('corpo_invalido', 'Evento inválido.', 400)

  if (!(await d.store.registrarEventoGateway(conta.id, eventoId))) return { ok: true, duplicado: true }
  try {
    const tratado = await tratar(d, conta.id, tipo, ev)
    return tratado ? { ok: true } : { ok: true, ignorado: true }
  } catch (e) {
    await d.store.liberarEventoGateway(conta.id, eventoId)
    throw e instanceof ErroRegra ? e : new ErroRegra('webhook_falhou', 'Falha ao processar o evento.', 500)
  }
}

async function tratar(d: DepsAsaas, contaId: string, tipo: string, ev: Obj): Promise<boolean> {
  const p = (ev.payment ?? {}) as Obj
  switch (tipo) {
    // CONFIRMED = pago (cartão: saldo ainda não caiu). RECEIVED = dinheiro na conta (Pix e boleto chegam direto aqui).
    case 'PAYMENT_CONFIRMED':
    case 'PAYMENT_RECEIVED':
      return pagamentoConfirmado(d, contaId, p)
    case 'PAYMENT_OVERDUE': {
      const lic = await licencaDaCobranca(d, contaId, p)
      if (lic && lic.status !== 'cancelada') await marcarAtraso(d, lic) // 1ª cobrança vencida sem licença: nada a fazer
      return true
    }
    case 'PAYMENT_REFUNDED':
      if (str(p.id)) for (const pg of await d.store.pagamentosPorPi(contaId, p.id)) await d.store.atualizarStatusPagamento(contaId, pg.gateway_ref, 'estornado')
      return true
    case 'PAYMENT_CHARGEBACK_REQUESTED':
    case 'PAYMENT_CHARGEBACK_DISPUTE':
      if (str(p.id)) await contestado(d, contaId, { payment_intent: p.id })
      return true
    case 'PAYMENT_AWAITING_CHARGEBACK_REVERSAL': // o banco decidiu a favor: o Asaas devolve o dinheiro à conta
      if (str(p.id)) await contestacaoEncerrada(d, contaId, { payment_intent: p.id, status: 'won' })
      return true
    case 'SUBSCRIPTION_DELETED':
    case 'SUBSCRIPTION_INACTIVATED': {
      const sub = str((ev.subscription as Obj | undefined)?.id)
      if (sub) await assinaturaEncerrada(d, contaId, { id: sub })
      return true
    }
    default:
      return false
  }
}

/** DECISÃO MINHA (para o Luiz conferir): o anual parcelado no cartão não renova sozinho (o parcelamento do Asaas não é
 *  assinatura). Vale 12 meses e encerra ao fim; renovar = comprar de novo. À vista, a assinatura renova: sem fim marcado. */
function umAnoDepois(ref: ReferenciaAsaas, agora: Date): Date | null {
  if (ref.parcelas <= 1) return null
  const fim = new Date(agora)
  fim.setUTCFullYear(fim.getUTCFullYear() + 1)
  return fim
}

/** A licença ligada a esta cobrança: pela assinatura (mensal/anual à vista) ou pelo parcelamento (anual no cartão). */
const refRecorrente = (p: Obj) => str(p.subscription) ?? str(p.installment)
async function licencaDaCobranca(d: DepsAsaas, contaId: string, p: Obj): Promise<Licenca | null> {
  const ref = refRecorrente(p)
  return ref ? d.store.licencaPorGateway(contaId, { assinatura: ref }) : null
}

/** Luiz (15/12/2026 15h28): quem paga o Pix no site cai direto no cadastro e termina em segundos; o "falta um passo" chegava mesmo
 *  assim. Agora o aviso só fica agendado: sai 15 minutos depois (enviarAvisosDeCompra, chamado pelo relógio do banco) e só para
 *  quem ainda não fez o cadastro. Nunca derruba o aviso de pagamento: e-mail que não saiu não desfaz a compra. */
export const ESPERA_AVISO_COMPRA_MS = 15 * 60_000
async function avisarQuemPagou(d: DepsAsaas, contaId: string, email: string, ref: string): Promise<void> {
  if (!d.avisarPagamentoConfirmado) return
  try {
    if ((await d.store.clientePorEmail(email))?.cadastro_em) return // já tem cadastro (voltou a assinar): o acesso é pela Minha conta
    const link = urlDaCompra((await d.store.contaGateway(contaId))?.base_retorno, ref)
    if (link) await d.store.agendarAvisoCompra(ref, link, new Date(d.agora().getTime() + ESPERA_AVISO_COMPRA_MS))
  } catch { /* segue: a licença já está ativa */ }
}

/** Manda os avisos "falta um passo" que venceram, só para quem ainda não terminou o cadastro. Falhou o envio: tenta na próxima volta. */
export async function enviarAvisosDeCompra(d: DepsAsaas): Promise<{ enviados: number; pulados: number }> {
  let enviados = 0, pulados = 0
  if (!d.avisarPagamentoConfirmado) return { enviados, pulados }
  const agora = d.agora()
  for (const a of await d.store.avisosCompraVencidos(agora)) {
    try {
      if ((await d.store.clientePorEmail(a.email))?.cadastro_em) { await d.store.marcarAvisoCompra(a.sessao_id, agora); pulados++; continue }
      await d.avisarPagamentoConfirmado(a.email, { link: a.link })
      await d.store.marcarAvisoCompra(a.sessao_id, agora)
      enviados++
    } catch (e) { console.warn(`aviso de compra ${a.sessao_id.slice(0, 18)}…: ${e instanceof Error ? e.message : e}`) }
  }
  return { enviados, pulados }
}

async function pagamentoConfirmado(d: DepsAsaas, contaId: string, p: Obj): Promise<boolean> {
  const payId = str(p.id)
  // Diferença da troca de plano (16/12/2026): referência própria, "atlas1t:".
  const troca = payId ? lerReferenciaTroca(p.externalReference) : null
  if (troca) return diferencaPaga(d, contaId, troca, { id: payId as string, customer: str(p.customer), valor: dinheiro(p.value) })
  const ref = lerReferencia(p.externalReference)
  // Só cobrança que NÓS criamos, com o valor cheio desta compra. Qualquer outra: ignora (fail-closed).
  if (!payId || !ref) return false
  const agora = d.agora()
  let lic = await licencaDaCobranca(d, contaId, p)
  // A assinatura pode ter trocado de plano depois da compra (16/12/2026): a renovação vale pelo plano de agora ou pelo da descida
  // marcada, nunca pelo da referência antiga (senão a renovação mais barata depois de descer seria ignorada).
  if (dinheiro(p.value) < (lic && ref.parcelas <= 1 ? await minimoDaRenovacao(d, lic) : valorMinimoDaCobranca(ref))) return false
  if (!lic) {
    // 1ª cobrança: a compra precisa ter começado no nosso site (sessão registrada nesta conta, com o e-mail de quem compra).
    const sessao = await d.store.sessaoPorId(String(p.externalReference))
    if (!sessao || sessao.conta_gateway_id !== contaId) return false
    const email = sessao.email.trim().toLowerCase()
    const jaEra = await jaEraCliente(d, email)
    const { licenca } = await d.store.criarCompra({ email, nome: email.split('@')[0], valor: dinheiro(p.value), conta_gateway_id: contaId, gateway_cliente_ref: str(p.customer), agora })
    // E-mail com licença de outra conta: aceita o aviso (recusar faz o Asaas insistir e pode pausar TODOS os avisos da conta) e não
    // cria nada. Fica no registro da função para o Luiz devolver o dinheiro (teste real de 15/12/2026).
    if (licenca.conta_gateway_id !== contaId) { console.warn(`asaas: pagamento ${payId} de e-mail que já tem licença de outra conta; nada criado (devolver)`); return false }
    if (!jaEra) await atribuirVenda(d, licenca.cliente_id, ref.rep)
    await d.store.definirPlanoLicenca(licenca.id, ref.plano, ref.ciclo)
    const prev = await gravar(d, contaId, licenca.id, p, agora)
    if (prev === 'estornado') return true // compra devolvida: reentrega não reativa
    await d.store.atualizarLicencaSe(licenca.id, { status: 'ativa', gateway_assinatura_ref: refRecorrente(p), gateway_cliente_ref: str(p.customer) ?? licenca.gateway_cliente_ref ?? null, mensalidade_encerra_em: umAnoDepois(ref, agora), cancelada_em: null, pausa_prevista_em: null, avisos_atraso: 0 }, {})
    await d.store.marcarSessaoPaga(contaId, sessao.sessao_id, email)
    await avisarQuemPagou(d, contaId, email, sessao.sessao_id)
    return true
  }
  // Cobranças seguintes (próximo mês, próximo ano ou próxima parcela).
  const prev = await gravar(d, contaId, lic.id, p, agora)
  if (prev === 'estornado' || lic.status === 'cancelada') return true
  // Descida de plano marcada: vale quando a cobrança do período novo é paga.
  await renovacaoPaga(d, lic, str(p.dueDate), (l, limite, escolhidos) => desligarExcesso(d, l, limite, escolhidos), (pl) => COMPUTADORES[pl])
  lic = (await d.store.licencaPorId(lic.id)) ?? lic
  await sairDoAtraso(d, lic)
  return true
}

async function minimoDaRenovacao(d: DepsAsaas, l: Licenca): Promise<number> {
  const atual = await d.store.planoDaLicenca(l.id)
  const pend = await d.store.trocaPlanoPendente(l.id)
  return Math.min(valorDoPlano(atual.plano, atual.ciclo), pend ? valorDoPlano(pend.plano, pend.ciclo) : Infinity)
}

/** Grava a cobrança paga (idempotente por id da cobrança) e a taxa do Asaas (valor − líquido). Estorno nunca é desfeito. */
async function gravar(d: DepsAsaas, contaId: string, licencaId: string, p: Obj, agora: Date) {
  const valor = dinheiro(p.value)
  const prev = await d.store.gravarPagamento({ licenca_id: licencaId, conta_gateway_id: contaId, tipo: 'mensalidade', valor, status: 'pago', gateway_ref: p.id, gateway_pi: p.id, pago_em: agora })
  if (prev === 'estornado') { await d.store.atualizarStatusPagamento(contaId, p.id, 'estornado'); return prev }
  if (p.netValue !== undefined && p.netValue !== null) {
    const taxa = dinheiro(valor - Number(p.netValue))
    if (taxa >= 0) await d.store.gravarTaxaPagamento(contaId, p.id, taxa)
  }
  return prev
}
