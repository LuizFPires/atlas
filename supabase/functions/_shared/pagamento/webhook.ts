// Item 2 — webhook da Stripe do cliente: confirma pagamento e atualiza licença/pagamentos.
// Ordem: conta → assinatura (corpo bruto) → idempotência por evento → tratamento. Falha ao tratar libera o evento
// e devolve 500 para a Stripe reenviar. Eventos desconhecidos respondem 200 (não adianta reenviar).
import { atribuirVenda } from '../representantes.ts'
import type { Licenca, Pagamento, TipoPagamento } from '../tipos.ts'
import { ErroRegra } from '../tipos.ts'
import { verificarAssinaturaStripe } from './assinatura-stripe.ts'
import { cicloDe, type DepsPagamento, MAX_PARCELAS, planoDe, valorDoPlano, mercadoDe, moedaDo, planoDoTipo, SEGMENTOS_PRATELEIRA, type TipoProduto, valorBaseNoMercado } from './config.ts'
import { marcarAtraso, sairDoAtraso } from './atraso.ts'
import { appProntoPago } from '../apps-prontos.ts'
import { assinaturaAtualizada } from '../troca-plano.ts'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Obj = Record<string, any>
const str = (v: unknown) => (typeof v === 'string' && v ? v : null)
/** Campo que a Stripe devolve como id ou como objeto expandido. */
const idDe = (v: unknown) => (typeof v === 'string' ? v : str((v as Obj | null)?.id))
const reais = (centavos: unknown) => Math.round(Number(centavos ?? 0)) / 100

export async function processarWebhook(d: DepsPagamento, contaId: string, corpoBruto: string, assinatura: string | null): Promise<{ ok: true; duplicado?: boolean; ignorado?: boolean }> {
  const conta = await d.store.contaGateway(contaId)
  if (!conta) throw new ErroRegra('conta_desconhecida', 'Conta de pagamento não encontrada.', 404)
  const whsec = await d.segredos.segredoWebhook(conta.segredo_ref)
  if (!whsec) throw new ErroRegra('gateway_nao_configurado', 'As vendas estão fechadas por um ajuste do nosso lado. Nada foi cobrado. Tente de novo mais tarde.', 503)
  if (!(await verificarAssinaturaStripe(corpoBruto, assinatura, whsec, d.agora().getTime()))) {
    throw new ErroRegra('assinatura_invalida', 'Assinatura inválida.', 400)
  }
  let ev: Obj
  try { ev = JSON.parse(corpoBruto) } catch { throw new ErroRegra('corpo_invalido', 'Corpo inválido.', 400) }
  const eventoId = str(ev?.id)
  const tipo = str(ev?.type)
  const obj = ev?.data?.object as Obj | undefined
  if (!eventoId || !tipo || !obj) throw new ErroRegra('corpo_invalido', 'Evento inválido.', 400)

  if (!(await d.store.registrarEventoGateway(conta.id, eventoId))) return { ok: true, duplicado: true }
  try {
    const tratado = await tratar(d, conta.id, tipo, obj)
    return tratado ? { ok: true } : { ok: true, ignorado: true }
  } catch (e) {
    await d.store.liberarEventoGateway(conta.id, eventoId)
    throw e instanceof ErroRegra ? e : new ErroRegra('webhook_falhou', 'Falha ao processar o evento.', 500)
  }
}

async function tratar(d: DepsPagamento, contaId: string, tipo: string, o: Obj): Promise<boolean> {
  switch (tipo) {
    case 'checkout.session.completed':
      // Pix fica 'unpaid' até compensar: aí vem async_payment_succeeded. Cartão já vem 'paid'.
      // 'no_payment_required' (cupom 100%) NÃO libera: fail-closed.
      if (o.payment_status === 'paid') await sessaoPaga(d, contaId, o)
      return true
    case 'checkout.session.async_payment_succeeded':
      await sessaoPaga(d, contaId, o)
      return true
    case 'checkout.session.async_payment_failed':
      await registrarFalhaSessao(d, contaId, o)
      return true
    case 'invoice.paid':
    case 'invoice.payment_succeeded':
      await faturaPaga(d, contaId, o)
      return true
    case 'invoice.payment_failed':
      await faturaFalhou(d, contaId, o)
      return true
    case 'customer.subscription.deleted':
      await assinaturaEncerrada(d, contaId, o)
      return true
    case 'customer.subscription.updated':
      // M81: troca de plano (a descida agendada começou, ou a subida foi confirmada).
      await assinaturaAtualizada(d, contaId, o, await d.store.licencaPorGateway(contaId, { assinatura: idDe(o) }))
      return true
    case 'charge.refunded':
      await estornado(d, contaId, o)
      return true
    // Luiz (04/12/2026): quem contesta a cobrança no banco recebe o dinheiro de volta e perde o direito de usar o Atlas.
    case 'charge.dispute.created':
      await contestado(d, contaId, o)
      return true
    case 'charge.dispute.closed':
      await contestacaoEncerrada(d, contaId, o)
      return true
    default:
      return false
  }
}

/** Implantação paga → cria cliente+licença (ativa) e registra o pagamento. Mensalidade via Checkout → guarda a assinatura. */
async function sessaoPaga(d: DepsPagamento, contaId: string, s: Obj) {
  const meta = (s.metadata ?? {}) as Obj
  const agora = d.agora()
  if (s.mode === 'subscription' && meta.atlas_tipo === 'assinatura' && !str(meta.atlas_licenca)) {
    await assinaturaContratada(d, contaId, s)
    return
  }
  if (s.mode === 'subscription') {
    const lic = (str(meta.atlas_licenca) && (await d.store.licencaPorId(meta.atlas_licenca))) || (await d.store.licencaPorGateway(contaId, { cliente: idDe(s.customer) }))
    if (!lic || lic.conta_gateway_id !== contaId) return // sessão que não é nossa
    await d.store.atualizarLicencaSe(lic.id, { gateway_assinatura_ref: idDe(s.subscription), gateway_cliente_ref: lic.gateway_cliente_ref ?? idDe(s.customer), mensalidade_encerra_em: null, cancelada_em: null }, { status_diferente: 'cancelada' })
    return
  }
  if (s.mode !== 'payment') return
  // M82: app pronto comprado de dentro do Atlas (pagamento único ligado a uma licença que já existe).
  if (meta.atlas_tipo === 'app_pronto') { await appProntoPago(d, contaId, s); return }
  // Só vale a sessão que NÓS criamos para esta conta, paga, em BRL e com o valor cheio da implantação.
  // Qualquer outra (outro produto, valor menor, cupom, outra conta) é ignorada: nunca concede licença.
  if (s.payment_status !== 'paid' || (meta.atlas_tipo !== 'implantacao' && meta.atlas_tipo !== 'prateleira') || meta.atlas_conta !== contaId) return
  const tipoProduto: TipoProduto = meta.atlas_tipo
  // M31: o mercado vem do metadata que NÓS gravamos; a moeda e o valor têm de bater com ele (dólar só com 'us', real só sem).
  const mercado = mercadoDe(meta.atlas_mercado)
  if (String(s.currency ?? '').toLowerCase() !== moedaDo(mercado) || !(Number(s.amount_total) >= Math.round(valorBaseNoMercado(tipoProduto, mercado) * 100))) return
  const email = str(s.customer_details?.email) ?? str(s.customer_email)
  const pi = idDe(s.payment_intent)
  if (!email || !pi) throw new ErroRegra('sessao_incompleta', 'Não achamos o pagamento desta compra. Volte pela página de pagamento; se já pagou, espere 1 minuto e recarregue.', 400)
  // Trava de integridade do parcelamento: o cliente escolhe as parcelas na tela da Stripe, à parte do que pediu no site.
  // O valor pago tem de cobrir o preço do número de parcelas REALMENTE usado (ex.: 10x pagando preço de 3x → recusa, fail-closed).
  const conta = await d.store.contaGateway(contaId)
  const sk = conta ? await d.segredos.chaveSecreta(conta.segredo_ref) : null
  const parcelasUsadas = (sk && (await d.stripe(sk).parcelasDoPagamento(pi))) || 1
  // Acima do máximo permitido: recusa direto (não arredonda para o teto; fail-closed, sem subcobrança).
  if (parcelasUsadas > MAX_PARCELAS) return
  // Em dólar é sempre à vista: qualquer parcelamento recusa (fail-closed). Em real, o valor cobre o plano das parcelas usadas.
  if (mercado === 'us' ? parcelasUsadas !== 1 : Number(s.amount_total) < Math.round(planoDoTipo(tipoProduto, parcelasUsadas).total * 100)) return
  const valor = reais(s.amount_total)
  // Qual app pronto foi comprado (só prateleira, e só um segmento conhecido; senão nulo).
  const segmento = tipoProduto === 'prateleira' && (SEGMENTOS_PRATELEIRA as readonly string[]).includes(String(meta.atlas_segmento)) ? String(meta.atlas_segmento) : null
  const emailN = email.trim().toLowerCase()
  const jaEra = await jaEraCliente(d, emailN)
  const { licenca } = await d.store.criarCompra({
    email: emailN,
    nome: str(s.customer_details?.name)?.split(' ')[0] ?? emailN.split('@')[0],
    valor,
    conta_gateway_id: contaId,
    gateway_cliente_ref: idDe(s.customer),
    agora,
  })
  // Licença de outra conta (ou sem conta) para este e-mail: não grava nada nem mexe no estado dela.
  if (licenca.conta_gateway_id !== contaId) throw new ErroRegra('conta_divergente', 'Esse e-mail já tem uma licença comprada por outra conta de pagamento. Use outro e-mail ou a Ajuda do Atlas para juntar as compras.', 409)
  if (!jaEra) await atribuirVenda(d, licenca.cliente_id, meta.atlas_rep)
  // M31: o idioma nasce na compra e não muda mais (quem comprou em dólar usa o Atlas em inglês).
  if (mercado === 'us' && licenca.idioma !== 'en') { await d.store.definirIdiomaLicenca(licenca.id, 'en'); licenca.idioma = 'en' }
  // gravarPagamento é atômico (upsert condicional: nunca sobrescreve 'estornado') e devolve o estado anterior.
  // A decisão de reativar usa SÓ esse resultado, não uma leitura prévia (um estorno concorrente não é desfeito).
  const prev = await d.store.gravarPagamento({ licenca_id: licenca.id, conta_gateway_id: contaId, tipo: 'implantacao', valor, status: 'pago', gateway_ref: pi, gateway_pi: pi, pago_em: agora, segmento })
  if (prev === 'estornado') {
    await d.store.atualizarStatusPagamento(contaId, pi, 'estornado') // garantia: segue estornado; reentrega de compra devolvida não reativa
    return
  }
  // Prova da compra para o cadastro (session_id da URL de sucesso). Só depois de descartar o estorno.
  if (str(s.id)) await d.store.marcarSessaoPaga(contaId, s.id, emailN)
  if (licenca.status === 'cancelada') {
    // Recompra depois do arrependimento/cancelamento: reativa com nova janela de 7 dias.
    if (prev !== 'pago') {
      await d.store.atualizarLicencaSe(
        licenca.id,
        { status: 'ativa', comprada_em: agora, pausa_prevista_em: null, avisos_atraso: 0, mensalidade_encerra_em: null, cancelada_em: null, gateway_assinatura_ref: null, gateway_cliente_ref: idDe(s.customer) ?? licenca.gateway_cliente_ref ?? null },
        { status: 'cancelada' },
      )
    }
    return
  }
  // Licença liberada: se ela já existia (reenvio/segunda compra), garante que está em dia.
  if (licenca.status !== 'ativa') await sairDoAtraso(d, licenca)
}

/** M89: quem já tinha licença paga antes desta compra não muda de carteira por comprar de novo com o link de alguém. Teste grátis não conta. */
export async function jaEraCliente(d: DepsPagamento, email: string): Promise<boolean> {
  const c = await d.store.clientePorEmail(email)
  const l = c ? await d.store.licencaDoCliente(c.id) : null
  return !!l && l.tipo !== 'cortesia'
}

/** Planos (Luiz, 28/11/2026): a contratação é a própria assinatura. Pagou o 1º mês (ou o ano) → licença ativa com o plano. */
async function assinaturaContratada(d: DepsPagamento, contaId: string, s: Obj) {
  const meta = (s.metadata ?? {}) as Obj
  const plano = planoDe(meta.atlas_plano)
  const ciclo = cicloDe(meta.atlas_ciclo)
  // Só a sessão que NÓS criamos para esta conta, paga, na moeda do mercado e com o valor cheio do plano. Qualquer outra: ignora.
  if (s.payment_status !== 'paid' || meta.atlas_conta !== contaId || !plano || !ciclo) return
  const mercado = mercadoDe(meta.atlas_mercado)
  if (String(s.currency ?? '').toLowerCase() !== moedaDo(mercado) || !(Number(s.amount_total) >= Math.round(valorDoPlano(plano, ciclo) * 100))) return
  const email = str(s.customer_details?.email) ?? str(s.customer_email)
  if (!email) throw new ErroRegra('sessao_incompleta', 'Não achamos o pagamento desta compra. Volte pela página de pagamento; se já pagou, espere 1 minuto e recarregue.', 400)
  const emailN = email.trim().toLowerCase()
  const agora = d.agora()
  const jaEra = await jaEraCliente(d, emailN)
  const { licenca } = await d.store.criarCompra({ email: emailN, nome: str(s.customer_details?.name)?.split(' ')[0] ?? emailN.split('@')[0], valor: reais(s.amount_total), conta_gateway_id: contaId, gateway_cliente_ref: idDe(s.customer), agora })
  if (licenca.conta_gateway_id !== contaId) throw new ErroRegra('conta_divergente', 'Esse e-mail já tem uma licença comprada por outra conta de pagamento. Use outro e-mail ou a Ajuda do Atlas para juntar as compras.', 409)
  if (!jaEra) await atribuirVenda(d, licenca.cliente_id, meta.atlas_rep)
  if (mercado === 'us' && licenca.idioma !== 'en') { await d.store.definirIdiomaLicenca(licenca.id, 'en'); licenca.idioma = 'en' }
  await d.store.definirPlanoLicenca(licenca.id, plano, ciclo)
  await d.store.atualizarLicencaSe(licenca.id, { status: 'ativa', gateway_assinatura_ref: idDe(s.subscription), gateway_cliente_ref: idDe(s.customer) ?? licenca.gateway_cliente_ref, mensalidade_encerra_em: null, cancelada_em: null, pausa_prevista_em: null, avisos_atraso: 0 }, {})
  if (str(s.id)) await d.store.marcarSessaoPaga(contaId, s.id, emailN)
}

async function registrarFalhaSessao(d: DepsPagamento, contaId: string, s: Obj) {
  const pi = idDe(s.payment_intent)
  const email = str(s.customer_details?.email) ?? str(s.customer_email)
  if (!pi || !email) return
  const cli = await d.store.clientePorEmail(email.trim().toLowerCase())
  const lic = cli && (await d.store.licencaDoCliente(cli.id))
  if (!lic || lic.conta_gateway_id !== contaId) return // compra nunca liberada: nada a desfazer
  await d.store.gravarPagamento({ licenca_id: lic.id, conta_gateway_id: contaId, tipo: 'implantacao', valor: reais(s.amount_total), status: 'falhou', gateway_ref: pi, gateway_pi: pi, pago_em: null })
}

async function licencaDaFatura(d: DepsPagamento, contaId: string, f: Obj): Promise<Licenca | null> {
  return d.store.licencaPorGateway(contaId, { assinatura: idDe(f.subscription), cliente: idDe(f.customer) })
}
const dadosFatura = (f: Obj, tipo: TipoPagamento = 'mensalidade') => ({
  tipo,
  gateway_ref: String(f.id),
  gateway_pi: idDe(f.payment_intent),
})

async function faturaPaga(d: DepsPagamento, contaId: string, f: Obj) {
  const lic = await licencaDaFatura(d, contaId, f)
  if (!lic) throw new ErroRegra('licenca_nao_encontrada', 'Fatura de licença desconhecida (pode chegar antes do checkout).', 409) // 409 → Stripe reenvia
  const agora = d.agora()
  const p: Pagamento = { licenca_id: lic.id, conta_gateway_id: contaId, ...dadosFatura(f), valor: reais(f.amount_paid), status: 'pago', pago_em: agora }
  const antes = await d.store.gravarPagamento(p)
  if (antes === 'estornado') await d.store.atualizarStatusPagamento(contaId, p.gateway_ref, 'estornado') // estorno não é desfeito por reentrega
  else await guardarTaxa(d, contaId, p)
  if (lic.status === 'cancelada') return
  if (!lic.gateway_assinatura_ref && idDe(f.subscription)) await d.store.atualizarLicencaSe(lic.id, { gateway_assinatura_ref: idDe(f.subscription) }, { status_diferente: 'cancelada' })
  await sairDoAtraso(d, (await d.store.licencaPorId(lic.id)) ?? lic)
}

/** M90: guarda a taxa que a Stripe cobrou neste pagamento. Nunca derruba o aviso: sem a taxa, o pagamento vale do mesmo jeito. */
async function guardarTaxa(d: DepsPagamento, contaId: string, p: Pagamento) {
  if (!p.gateway_pi) return
  try {
    const conta = await d.store.contaGateway(contaId)
    const sk = conta ? await d.segredos.chaveSecreta(conta.segredo_ref) : null
    const taxa = sk ? await d.stripe(sk).taxaDoPagamento(p.gateway_pi) : null
    if (taxa !== null) await d.store.gravarTaxaPagamento(contaId, p.gateway_ref, taxa)
  } catch { /* a Stripe não respondeu agora: a taxa fica em branco e o painel avisa */ }
}

async function faturaFalhou(d: DepsPagamento, contaId: string, f: Obj) {
  const lic = await licencaDaFatura(d, contaId, f)
  if (!lic) throw new ErroRegra('licenca_nao_encontrada', 'Fatura de licença desconhecida.', 409)
  const antes = await d.store.pagamentoPorRef(contaId, String(f.id))
  if (antes?.status !== 'pago') {
    await d.store.gravarPagamento({ licenca_id: lic.id, conta_gateway_id: contaId, ...dadosFatura(f), valor: reais(f.amount_due), status: 'falhou', pago_em: null })
  }
  if (antes?.status === 'pago') return // reentrega atrasada de falha antiga: já foi paga
  await marcarAtraso(d, lic)
}

export async function assinaturaEncerrada(d: DepsPagamento, contaId: string, sub: Obj) {
  const lic = await d.store.licencaPorGateway(contaId, { assinatura: idDe(sub) })
  if (!lic || lic.status === 'cancelada') return
  await d.store.atualizarLicencaSe(lic.id, { status: 'cancelada', pausa_prevista_em: null, cancelada_em: lic.cancelada_em ?? d.agora() }, { status_diferente: 'cancelada' }) // vale o PRIMEIRO pedido
}

export const MOTIVO_CONTESTACAO = 'O cliente contestou a cobrança no banco (o banco devolve o dinheiro a ele).'

/** As licenças desta conta ligadas ao pagamento contestado (o mesmo pi_ em outra conta nunca é tocado). */
async function licencasDoPagamento(d: DepsPagamento, contaId: string, o: Obj) {
  const pi = idDe(o.payment_intent)
  if (!pi) return []
  const ids = [...new Set((await d.store.pagamentosPorPi(contaId, pi)).map((p) => p.licenca_id))]
  const lics = await Promise.all(ids.map((id) => d.store.licencaPorId(id)))
  return lics.filter((l): l is NonNullable<typeof l> => !!l && l.conta_gateway_id === contaId)
}

/** Contestação aberta: bloqueia o uso na hora (o /verificar passa a negar) e avisa o admin. Repetir não muda nada. */
export async function contestado(d: DepsPagamento, contaId: string, o: Obj) {
  for (const lic of await licencasDoPagamento(d, contaId, o)) {
    if (lic.bloqueada_em) continue
    await d.store.atualizarLicencaSe(lic.id, { bloqueada_em: d.agora(), bloqueio_motivo: MOTIVO_CONTESTACAO }, {})
    try { await d.store.inserirOcorrencia({ cliente_id: lic.cliente_id, tipo: 'contestacao', descricao: 'Contestou a cobrança no banco. A licença foi bloqueada sozinha. Se foi engano dele, desbloqueie pelo painel.' }) } catch { /* o aviso não derruba o bloqueio */ }
  }
}

/** Contestação encerrada: se o banco decidiu a favor do Atlas (o dinheiro ficou), tira o bloqueio que a contestação pôs.
 *  Bloqueio por outro motivo (posto pelo admin) não é desfeito aqui. Perdida: continua bloqueada. */
export async function contestacaoEncerrada(d: DepsPagamento, contaId: string, o: Obj) {
  if (o.status !== 'won') return
  for (const lic of await licencasDoPagamento(d, contaId, o)) {
    if (!lic.bloqueada_em || lic.bloqueio_motivo !== MOTIVO_CONTESTACAO) continue
    await d.store.atualizarLicencaSe(lic.id, { bloqueada_em: null, bloqueio_motivo: null }, {})
    try { await d.store.inserirOcorrencia({ cliente_id: lic.cliente_id, tipo: 'contestacao', descricao: 'O banco decidiu a contestação a favor do Atlas (o pagamento ficou). A licença foi desbloqueada sozinha.' }) } catch { /* idem */ }
  }
}

async function estornado(d: DepsPagamento, contaId: string, ch: Obj) {
  const pi = idDe(ch.payment_intent)
  if (!pi) return
  // só estorno total muda o status (parcial não derruba a licença)
  if (Number(ch.amount_refunded ?? 0) < Number(ch.amount ?? 1)) return
  // escopo da conta do webhook: o mesmo pi_ em outra conta nunca é tocado
  for (const p of await d.store.pagamentosPorPi(contaId, pi)) {
    const lic = await d.store.licencaPorId(p.licenca_id)
    if (lic?.conta_gateway_id === contaId) await d.store.atualizarStatusPagamento(contaId, p.gateway_ref, 'estornado')
  }
}
