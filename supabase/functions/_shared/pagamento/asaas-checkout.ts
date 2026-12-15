// Milestone 158 (Luiz, 14/12/2026): compra do plano em real pelo Asaas da SBL — Pix, boleto ou cartão.
// Mensal ou anual à vista = assinatura do Asaas (ele gera as próximas cobranças sozinho).
// Anual no cartão em 2x a 10x = parcelamento (1 a 3x sem juros; 4x+ com 2% a.m.); a renovação do ano seguinte é decisão pendente.
// O comprador vai para a página de pagamento do próprio Asaas (link da 1ª cobrança): o Atlas nunca vê dado de cartão.
import { tokenAleatorio } from '../cripto.ts'
import { documentoBR } from '../documento.ts'
import { limparCodigo } from '../representantes.ts'
import { ErroRegra } from '../tipos.ts'
import type { FormaAsaas } from './asaas-api.ts'
import { type DepsAsaas, lerReferencia, montarReferencia, urlDaCompra } from './asaas-webhook.ts'
import { cicloDe, MAX_PARCELAS, planoDe, planoParcelado, valorDoPlano } from './config.ts'

export type FormaPagamentoBR = 'pix' | 'boleto' | 'cartao'
const FORMAS: Record<FormaPagamentoBR, FormaAsaas> = { pix: 'PIX', boleto: 'BOLETO', cartao: 'CREDIT_CARD' }

export interface PedidoAsaas {
  conta_id: string
  plano?: string
  ciclo?: string
  forma?: string
  parcelas?: number
  email?: string
  documento?: string
  aceite_termos_versao?: string
  representante?: string
  /** Compra de dentro do Atlas instalado (15/12/2026): volta para a página "pelo app" e converte o teste grátis. */
  origem?: 'app'
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const VERSAO_RE = /^[0-9A-Za-z._-]{1,20}$/
const FECHADO = 'As vendas estão fechadas por um ajuste do nosso lado. Nada foi cobrado. Tente de novo mais tarde.'

/** Data de hoje em Brasília (UTC−3, sem horário de verão desde 2019), no formato do Asaas. */
export const hojeEmBrasilia = (agora: Date) => new Date(agora.getTime() - 3 * 3600_000).toISOString().slice(0, 10)

/** Só devolvemos a quem compra um link https do próprio Asaas. */
function linkDoAsaas(u: string | null): string {
  try {
    const url = u ? new URL(u) : null
    if (url && url.protocol === 'https:' && /(^|\.)asaas\.com$/i.test(url.hostname)) return url.toString()
  } catch { /* cai no erro abaixo */ }
  throw new ErroRegra('asaas_sem_link', 'O pagamento não devolveu o link agora. Nada foi cobrado. Tente de novo em alguns minutos.', 502)
}

/** Compra pelo app: a pessoa volta para a página que diz "pode voltar ao Atlas" (o app confere a licença sozinho). */
function urlPeloApp(base: string | null | undefined): string {
  const u = urlDaCompra(base, 'x')
  if (!u) throw new ErroRegra('retorno_nao_configurado', FECHADO, 503)
  return `${new URL(u).origin}/compra/pelo-app`
}
function urlSucesso(base: string | null | undefined, ref: string): string {
  const u = urlDaCompra(base, ref)
  if (!u) throw new ErroRegra('retorno_nao_configurado', FECHADO, 503)
  return u
}

/** No Pix, o QR Code para o site mostrar; `ref` é a prova da compra (a mesma do endereço de volta). */
export interface PixNoSite { imagem: string; copia: string; ref: string; valor: number }

export async function criarCheckoutAsaas(d: DepsAsaas, p: PedidoAsaas): Promise<{ url: string; pix?: PixNoSite }> {
  // 1) Tudo o que depende só do pedido é conferido ANTES de falar com o Asaas: pedido ruim não cria nada lá.
  const plano = planoDe(p.plano)
  const ciclo = cicloDe(p.ciclo)
  if (!plano || !ciclo) throw new ErroRegra('plano_invalido', 'Escolha um dos planos (Start, Team ou Master), mensal ou anual.', 400)
  const forma = (Object.keys(FORMAS) as FormaPagamentoBR[]).find((f) => f === p.forma)
  if (!forma) throw new ErroRegra('forma_invalida', 'Escolha como quer pagar: Pix, boleto ou cartão.', 400)
  const parcelas = Math.round(Number(p.parcelas ?? 1) || 1)
  if (parcelas < 1 || parcelas > MAX_PARCELAS || (parcelas > 1 && (ciclo !== 'anual' || forma !== 'cartao'))) {
    throw new ErroRegra('parcelas_invalidas', 'Parcelar é só no plano anual, no cartão, em até 10 vezes.', 400)
  }
  const email = (p.email ?? '').trim().toLowerCase()
  if (!EMAIL_RE.test(email)) throw new ErroRegra('email_invalido', 'Confira o e-mail: ele precisa ter um @ e um final, como .com.br. É nele que chega o acesso ao Atlas.')
  const doc = documentoBR(p.documento)
  if (!doc) throw new ErroRegra('documento_obrigatorio', 'Informe o CPF ou o CNPJ de quem compra (ele vai na nota fiscal).', 400)
  const versao = typeof p.aceite_termos_versao === 'string' ? p.aceite_termos_versao.trim() : ''
  if (!VERSAO_RE.test(versao)) throw new ErroRegra('aceite_obrigatorio', 'Para continuar, marque que você leu e aceita a Política de Privacidade e os Termos de Uso.', 400)

  // Teste real de 15/12/2026: e-mail que já tem o Atlas pagava e ficava sem nada (o aviso do pagamento era recusado). Barra antes.
  const existente = await d.store.clientePorEmail(email)
  const licAntiga = existente ? await d.store.licencaDoCliente(existente.id) : null
  // Teste grátis ou cortesia (tipo 'cortesia') pode comprar: a compra converte a mesma licença (o computador segue ativado).
  if (licAntiga && licAntiga.status !== 'cancelada' && licAntiga.tipo !== 'cortesia') {
    throw new ErroRegra('ja_tem_licenca', 'Esse e-mail já tem o Atlas. Para mudar de plano ou a forma de pagamento, entre em Minha conta, no site, com esse e-mail. Se a compra é para outra empresa, use outro e-mail.', 409)
  }
  const conta = await d.store.contaGateway(p.conta_id)
  if (!conta || conta.gateway !== 'asaas') throw new ErroRegra('conta_desconhecida', 'Conta de pagamento não encontrada.', 404)
  const chave = await d.segredosAsaas.chave(conta.segredo_ref)
  if (!chave) throw new ErroRegra('gateway_nao_configurado', FECHADO, 503)
  const ref = montarReferencia({ plano, ciclo, parcelas, rep: limparCodigo(p.representante), nonce: tokenAleatorio().replace(/[^A-Za-z0-9]/g, '').slice(0, 24) })
  const successUrl = p.origem === 'app' ? urlPeloApp(conta.base_retorno) : urlSucesso(conta.base_retorno, ref)
  const callback = { successUrl, autoRedirect: true }
  const agora = d.agora()

  // 2) Consentimento e sessão antes da cobrança: o aviso de pagamento só libera compra que começou aqui.
  await d.store.registrarConsentimento(email, versao, 'checkout', agora)
  await d.store.registrarSessao(conta.id, ref, email)

  const api = d.asaas(chave)
  const nomePlano = plano === 'start' ? 'Start' : plano === 'team' ? 'Team' : 'Master'
  const descricao = `Atlas ${nomePlano} — ${ciclo}`
  const cliente = await api.criarCliente({ name: email.split('@')[0], email, cpfCnpj: doc.digitos, externalReference: ref })
  const total = valorDoPlano(plano, ciclo)
  const hoje = hojeEmBrasilia(agora)
  if (parcelas > 1) {
    const c = await api.criarParcelamento({ customer: cliente.id, installmentCount: parcelas, totalValue: planoParcelado(total, parcelas).total, dueDate: hoje, description: descricao, externalReference: ref, callback })
    return { url: linkDoAsaas(c.invoiceUrl) }
  }
  const sub = await api.criarAssinatura({ customer: cliente.id, billingType: FORMAS[forma], value: total, cycle: ciclo === 'anual' ? 'YEARLY' : 'MONTHLY', nextDueDate: hoje, description: descricao, externalReference: ref, callback })
  const [primeira] = await api.cobrancasDaAssinatura(sub.id)
  const url = linkDoAsaas(primeira?.invoiceUrl ?? null)
  // Luiz (15/12/2026, protótipo aprovado): no Pix, o QR Code aparece no próprio site do Atlas. Sem QR (ex.: conta sem chave Pix),
  // segue pela página do Asaas: a compra nunca quebra por isso.
  if (forma === 'pix' && primeira) {
    try { const q = await api.pixDaCobranca(primeira.id); return { url, pix: { imagem: q.imagem, copia: q.copia, ref, valor: total } } } catch { /* reserva: página do Asaas */ }
  }
  return { url }
}

/** A tela do Pix pergunta se ele já caiu. Só responde sim/não, e só para a prova certa (nada de dado de cliente). */
export async function situacaoDaCompra(d: DepsAsaas, contaId: string, ref: unknown): Promise<{ paga: boolean }> {
  if (typeof ref !== 'string' || !lerReferencia(ref)) return { paga: false }
  const s = await d.store.sessaoPorId(ref)
  return { paga: !!s && s.conta_gateway_id === contaId && s.paga === true }
}
