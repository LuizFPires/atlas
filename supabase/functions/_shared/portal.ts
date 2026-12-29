// M6 — Portal do cliente (F15), lado do servidor.
// Regra de ouro: TUDO aqui parte do cliente AUTENTICADO. Nenhuma função recebe id de cliente, licença,
// pagamento ou e-mail do corpo da requisição: o dono é sempre descoberto pelo login (anti-IDOR).
// O portal também nunca devolve token_hash, refs do gateway (cus_/sub_/pi_/in_), conta do gateway nem hash do computador.
import { cortesiaNoPortal, type CortesiaPortal } from './cortesia.ts'
import { asaasDaLicenca, cobrancaDaLicenca, ehAssinaturaAsaas } from './pagamento/gateway-da-licenca.ts'
import { consumirCodigo, solicitarCodigo } from './ativacao.ts'
import { faltaCidade, guardarCidade } from './cidade-cliente.ts'
import type { DepsCadastro } from './cadastro.ts'
import { prepararLink, idiomaDoCliente } from './links.ts'
import { cancelarCompra, cancelarMensalidade } from './pagamento/cancelamento.ts'
import { type DepsPagamento, PRAZO_ARREPENDIMENTO_MS, VALOR_MENSALIDADE } from './pagamento/config.ts'
import { type Cliente, ErroRegra, type Licenca, type StatusLicenca, type StatusPagamento, type TipoPagamento } from './tipos.ts'
import { INTERVALO_TROCA_MS, registrarTrocaAntecipada } from './troca.ts'
import { COMPUTADORES } from './planos.ts'
import { desligar, planoNoPortal, type PlanoPortal, soltarTrocaAntesDeCancelar } from './troca-plano.ts'

/** Quem o Supabase Auth diz que está logado. `email` já vem CONFIRMADO (o login é por código enviado a ele). */
export interface IdentidadePortal { auth_user_id: string; email: string }

export interface DepsPortal extends DepsPagamento, DepsCadastro {
  /** Valida o JWT do Supabase Auth (produção: GET /auth/v1/user com o token; exige e-mail confirmado). null = inválido/vencido. */
  autenticarPortal: (jwt: string) => Promise<IdentidadePortal | null>
  /** LGPD: apaga o usuário do Supabase Auth (login + sessões). Produção: DELETE /auth/v1/admin/users/<id> com a service_role. Falhou = lança. */
  removerUsuarioAuth: (authUserId: string) => Promise<void>
  /** Luiz (04/12/2026): confirma o cancelamento por e-mail, com o que acontece com o que o cliente construiu. Falhar não desfaz nada. */
  enviarCancelamento?: (email: string, d: { tipo: 'compra' | 'mensalidade'; nome: string; encerra_em: Date | null; idioma?: 'en' }) => Promise<void>
}

const norm = (e: string) => e.trim().toLowerCase()
const semAcesso = () => new ErroRegra('nao_autenticado', 'Entre de novo na sua conta para continuar.', 401)

/** Contexto de uma requisição autenticada: o cliente e a licença DELE, e mais nada. */
export interface SessaoPortal { cliente: Cliente; licenca: Licenca }

/**
 * Descobre o cliente dono do login. Primeiro acesso: liga o usuário do Auth ao cliente cujo e-mail de compra
 * é igual ao e-mail confirmado (uma vez só; se o cliente já está ligado a OUTRO usuário, recusa).
 */
export async function clienteLogado(d: DepsPortal, jwt: string, opcoes?: { permitirExcluido?: boolean; permitirSemLicenca?: false }): Promise<SessaoPortal>
export async function clienteLogado(d: DepsPortal, jwt: string, opcoes: { permitirExcluido?: boolean; permitirSemLicenca: true }): Promise<{ cliente: Cliente; licenca: Licenca | null }>
export async function clienteLogado(d: DepsPortal, jwt: string, opcoes: { permitirExcluido?: boolean; permitirSemLicenca?: boolean } = {}): Promise<{ cliente: Cliente; licenca: Licenca | null }> {
  const token = jwt.trim()
  if (!token) throw semAcesso()
  const id = await d.autenticarPortal(token)
  if (!id || !id.auth_user_id || !id.email) throw semAcesso()
  if (!(await d.store.tentarEvento(`portal:usuario:${id.auth_user_id}`, 120, 60_000, d.agora()))) {
    throw new ErroRegra('muitas_solicitacoes', 'Muitas ações seguidas. Espere um minuto.', 429)
  }
  let cliente = await d.store.clientePorAuthUser(id.auth_user_id)
  if (!cliente) {
    const porEmail = await d.store.clientePorEmail(norm(id.email))
    // Mensagem única para "e-mail sem compra" e "compra ligada a outro login": não revela quem é cliente.
    const recusa = () => new ErroRegra('sem_compra', 'Não achamos uma compra do Atlas para esse e-mail. Use o e-mail que você usou no pagamento.', 403)
    if (!porEmail || porEmail.auth_user_id) throw recusa()
    if (!(await d.store.vincularAuthUser(porEmail.id, id.auth_user_id))) throw recusa()
    cliente = await d.store.clientePorAuthUser(id.auth_user_id)
    if (!cliente) throw recusa()
  }
  // Conta excluída (LGPD): o login não abre mais nada; só a própria exclusão pode ser repetida.
  if (cliente.excluido_em && !opcoes.permitirExcluido) throw semAcesso()
  const licenca = await d.store.licencaDoCliente(cliente.id)
  // Só a exclusão de conta (LGPD) funciona sem licença; todo o resto continua exigindo uma.
  if (!licenca && !opcoes.permitirSemLicenca) throw new ErroRegra('sem_licenca', 'Não achamos essa licença. Confira se é o mesmo e-mail da compra.', 404)
  return { cliente, licenca }
}

/** Quem sou eu (item 1): só o que a tela precisa para o cabeçalho. */
export async function eu(d: DepsPortal, jwt: string) {
  const { cliente } = await clienteLogado(d, jwt)
  // M31: licença em inglês → o app do celular abre em inglês (sem o campo: português).
  return { nome: cliente.nome_tratamento, empresa: cliente.empresa ?? '', email: cliente.email_compra, falta_cidade: await faltaCidade(d, cliente), ...(await idiomaDoCliente(d, cliente.id)) }
}

/** Luiz, 11/12/2026: o cliente diz a cidade pelo celular ou pelo portal (só grava se ainda não tinha). */
export async function cidadeDoPortal(d: DepsPortal, jwt: string, a: { cidade: unknown; uf: unknown; pais?: unknown }) {
  const { cliente } = await clienteLogado(d, jwt)
  return guardarCidade(d, cliente, a.cidade, a.uf, a.pais)
}

export interface ContaPortal {
  perfil: { nome: string; empresa: string; email: string }
  licenca: {
    status: StatusLicenca
    /** Quando a implantação foi paga. */
    comprada_em: Date | null
    mensalidade_valor: number
    mensalidade_ativa: boolean
    /** Mensalidade cancelada: a licença vale até aqui. */
    mensalidade_encerra_em: Date | null
    proxima_cobranca_em: Date | null
    /** Arrependimento (CDC art. 49): até quando dá para desistir e receber tudo de volta. */
    arrependimento_ate: Date | null
    pode_cancelar_compra: boolean
    pode_cancelar_mensalidade: boolean
    pode_mudar_pagamento: boolean
    /** Teste grátis (cortesia do degustação): o celular oferece assinar. Ausente = não é teste. */
    teste_gratis?: true
    /** Cortesia do gestor: não paga nada, vale até `ate`. Ausente = não é cortesia. */
    cortesia?: CortesiaPortal
  }
  /** Só data de ativação: o identificador do computador nunca sai do servidor. */
  computador: { ativado_em: Date } | null
  /** M81: todos os computadores ligados (Team e Master têm mais de um). `id` é o da ativação, nunca o hash do computador. */
  computadores: Array<{ id: string; ativado_em: Date }>
  /** M81: plano, ciclo e troca agendada. */
  plano: PlanoPortal
  troca: { pode_agora: boolean; proxima_troca_em: Date | null }
  pagamentos: Array<{ data: Date | null; descricao: string; valor: number; status: StatusPagamento; tipo: TipoPagamento }>
}

const DESCRICAO: Record<TipoPagamento, string> = {
  implantacao: 'Implantação do Atlas (curso, treinamento e licença)',
  mensalidade: 'Manutenção mensal',
}

const maisUmMes = (d: Date) => { const r = new Date(d); r.setUTCMonth(r.getUTCMonth() + 1); return r }

/** Quando dá para trocar de computador de novo (null = já pode). Respeita o override manual do admin. */
export async function proximaTroca(d: DepsPortal, lic: Licenca): Promise<Date | null> {
  if (lic.troca_liberada_em) return null
  const ultima = (await d.store.trocasDa(lic.id)).reduce<Date | null>((m, t) => (!m || t.feita_em > m ? t.feita_em : m), null)
  const proxima = ultima && new Date(ultima.getTime() + INTERVALO_TROCA_MS)
  return proxima && proxima > d.agora() ? proxima : null
}

/** Tela inteira do portal (item 2). Tudo escopado pela licença do cliente logado; só campos seguros. */
export async function conta(d: DepsPortal, jwt: string): Promise<ContaPortal> {
  const { cliente, licenca: l } = await clienteLogado(d, jwt)
  const agora = d.agora()
  const [ativos, bloqueadaAte0, pags, plano] = await Promise.all([d.store.ativacoesAtivas(l.id), proximaTroca(d, l), d.store.pagamentosDa(l.id), planoNoPortal(d, l)])
  const lista = [...ativos].sort((a, b) => a.ativado_em.getTime() - b.ativado_em.getTime())
  const ativ = lista[0] ?? null
  // Team e Master: desligar um computador não tem espera (só o código do e-mail).
  const bloqueadaAte = COMPUTADORES[plano.plano] > 1 ? null : bloqueadaAte0
  const ordenados = [...pags].sort((a, b) => (b.pago_em?.getTime() ?? Infinity) - (a.pago_em?.getTime() ?? Infinity))
  const ativa = l.status !== 'cancelada'
  const mensalidade_ativa = ativa && !!l.gateway_assinatura_ref && !l.mensalidade_encerra_em
  const ultimaCobranca = pags.filter((p) => p.status === 'pago' && p.pago_em).reduce<Date | null>((m, p) => (!m || (p.pago_em as Date) > m ? (p.pago_em as Date) : m), null)
  const base = ultimaCobranca ?? l.comprada_em ?? null
  const arrependimento_ate = l.comprada_em ? new Date(l.comprada_em.getTime() + PRAZO_ARREPENDIMENTO_MS) : null
  return {
    perfil: { nome: cliente.nome_tratamento, empresa: cliente.empresa ?? '', email: cliente.email_compra },
    licenca: {
      status: l.status,
      comprada_em: l.comprada_em ?? null,
      mensalidade_valor: VALOR_MENSALIDADE,
      mensalidade_ativa,
      mensalidade_encerra_em: l.mensalidade_encerra_em ?? null,
      proxima_cobranca_em: mensalidade_ativa && l.status === 'ativa' && base ? maisUmMes(base) : null,
      arrependimento_ate,
      pode_cancelar_compra: ativa && !!arrependimento_ate && agora <= arrependimento_ate,
      pode_cancelar_mensalidade: mensalidade_ativa,
      pode_mudar_pagamento: ativa && !!l.gateway_cliente_ref && !!l.conta_gateway_id,
      // Luiz, 08/12/2026: no teste grátis o celular mostra "Assine o Atlas" (em vez de trocar de plano).
      ...(l.tipo === 'cortesia' && l.origem === 'degustacao' ? { teste_gratis: true } : {}),
      ...(cortesiaNoPortal(l, agora) ? { cortesia: cortesiaNoPortal(l, agora)! } : {}),
    },
    computador: ativ ? { ativado_em: ativ.ativado_em } : null,
    computadores: lista.map((a) => ({ id: a.id, ativado_em: a.ativado_em })),
    plano,
    troca: { pode_agora: ativa && !bloqueadaAte, proxima_troca_em: bloqueadaAte },
    pagamentos: ordenados.map((p) => ({ data: p.pago_em, descricao: DESCRICAO[p.tipo], valor: p.valor, status: p.status, tipo: p.tipo })),
  }
}

/** Asaas (16/12/2026): não há portal de cobrança. A próxima cobrança (a em atraso primeiro) passa a aceitar Pix, boleto ou cartão
 *  e abre a página dela. DECISÃO MINHA (para o Luiz conferir): cartão salvo para de ser cobrado sozinho; a pessoa escolhe na página. */
async function formaDePagamentoAsaas(d: DepsPortal, l: Licenca): Promise<{ url: string }> {
  const fechado = 'A troca da forma de pagamento está indisponível por um ajuste do nosso lado. Nada mudou na sua assinatura. Tente de novo mais tarde.'
  const api = await asaasDaLicenca(d, l, fechado)
  const ref = l.gateway_assinatura_ref ?? ''
  const abertas = (ehAssinaturaAsaas(ref) ? await api.cobrancasDaAssinatura(ref) : await api.cobrancasDoParcelamento(ref)).filter((c) => (c.status === 'OVERDUE' || c.status === 'PENDING') && !!c.invoiceUrl)
  const c = abertas.find((x) => x.status === 'OVERDUE') ?? abertas[0]
  if (!c?.invoiceUrl) throw new ErroRegra('sem_cobranca_aberta', 'Nenhuma cobrança em aberto agora. A próxima chega por e-mail alguns dias antes do vencimento, e lá você escolhe Pix, boleto ou cartão.', 409)
  if (ehAssinaturaAsaas(ref)) await api.atualizarAssinatura(ref, { billingType: 'UNDEFINED', updatePendingPayments: true })
  return { url: c.invoiceUrl }
}

/** "Trocar forma de pagamento": abre o portal de cobrança da Stripe na conta DO CLIENTE; o retorno vem do servidor. */
export async function formaDePagamento(d: DepsPortal, jwt: string): Promise<{ url: string }> {
  const { licenca: l } = await clienteLogado(d, jwt)
  const contaGw = l.status !== 'cancelada' && l.conta_gateway_id ? await d.store.contaGateway(l.conta_gateway_id) : null
  if (!contaGw || !l.gateway_cliente_ref) throw new ErroRegra('sem_pagamento', 'Não há forma de pagamento para trocar agora.', 409)
  if (!contaGw.base_retorno) throw new ErroRegra('retorno_nao_configurado', 'A troca da forma de pagamento está indisponível por um ajuste do nosso lado. Nada mudou na sua assinatura. Tente de novo mais tarde.', 503)
  if (contaGw.gateway === 'asaas') return formaDePagamentoAsaas(d, l)
  const sk = await d.segredos.chaveSecreta(contaGw.segredo_ref)
  if (!sk) throw new ErroRegra('gateway_nao_configurado', 'A troca da forma de pagamento está indisponível por um ajuste do nosso lado. Nada mudou na sua assinatura. Tente de novo mais tarde.', 503)
  return { url: await d.stripe(sk).criarPortalCobranca(l.gateway_cliente_ref, `${new URL(contaGw.base_retorno).origin}/conta`) }
}

const mascarar = (e: string) => {
  const [u, dom] = e.split('@')
  return `${u.slice(0, 1)}***@${dom}`
}

/** Pede o código de 6 dígitos para trocar de computador. Vai SEMPRE para o e-mail da compra (o do login confirmado). */
export async function pedirCodigoTroca(d: DepsPortal, jwt: string, ip: string) {
  const { cliente, licenca: l } = await clienteLogado(d, jwt)
  if (l.status === 'cancelada') throw new ErroRegra('sem_licenca', 'Essa licença está cancelada. Para usar o Atlas de novo, faça uma nova assinatura.', 409)
  const bloqueada = (await variosComputadores(d, l)) ? null : await proximaTroca(d, l)
  if (bloqueada) { await registrarTrocaAntecipada(d, cliente.id, bloqueada); throw erroLimite(bloqueada) }
  await solicitarCodigo(d, cliente.email_compra, 'troca', ip)
  return { ok: true, enviado_para: mascarar(cliente.email_compra) }
}

/** M81: Team e Master (mais de um computador) desligam qualquer um, a qualquer hora, só com o código do e-mail. */
const variosComputadores = async (d: DepsPortal, l: Licenca) => COMPUTADORES[(await d.store.planoDaLicenca(l.id)).plano] > 1

function erroLimite(proxima: Date) {
  const e = new ErroRegra('troca_limite', 'Você já trocou de computador há pouco. Só dá para trocar 1 vez a cada 7 dias.', 429)
  return Object.assign(e, { proxima_troca_em: proxima })
}

/** Gera o link novo e manda para o e-mail da compra. O link antigo só deixa de valer depois que o e-mail saiu. */
async function enviarNovoAcesso(d: DepsPortal, cliente: Cliente) {
  const { token, expira_em, registro } = await prepararLink(d, cliente.email_compra)
  try {
    await d.enviarBoasVindas(cliente.email_compra, { nome: cliente.nome_tratamento, empresa: cliente.empresa ?? '', ramo: cliente.ramo ?? '', token, expira_em, ...(await idiomaDoCliente(d, cliente.id)) })
  } catch {
    throw new ErroRegra('email_nao_enviado', 'Não deu para enviar o e-mail agora. Use "Enviar o acesso de novo" daqui a pouco.', 502)
  }
  await d.store.trocarLinks(registro, d.agora())
}

/**
 * Desativa o computador atual SEM precisar dele (roubo, perda, quebra): vale o e-mail + código.
 * Depois manda o link de instalação para o computador novo. Limite: 1 troca a cada 7 dias (override do admin respeitado).
 */
export async function desativarComputador(d: DepsPortal, jwt: string, codigo: string, ativacaoId?: unknown) {
  const { cliente, licenca: l } = await clienteLogado(d, jwt)
  if (l.status === 'cancelada') throw new ErroRegra('sem_licenca', 'Essa licença está cancelada. Para usar o Atlas de novo, faça uma nova assinatura.', 409)
  if (await variosComputadores(d, l)) return desligarUm(d, cliente, l, codigo, ativacaoId)
  const atual = await d.store.ativacaoAtiva(l.id)
  if (!atual) throw new ErroRegra('sem_ativacao', 'Nenhum computador está com a licença agora.', 409)
  const bloqueada = await proximaTroca(d, l)
  if (bloqueada) { await registrarTrocaAntecipada(d, cliente.id, bloqueada); throw erroLimite(bloqueada) }
  await consumirCodigo(d, cliente.id, 'troca', typeof codigo === 'string' ? codigo : '')
  const override = l.troca_liberada_em !== null
  const feita = await d.store.liberarAtivacao({
    licenca_id: l.id,
    ativacao_atual_id: atual.id,
    de_hash: atual.computador_hash,
    quando: d.agora(),
    por_admin: override,
    intervalo_ms: override ? 0 : INTERVALO_TROCA_MS,
  })
  if (!feita) throw new ErroRegra('troca_conflito', 'A troca não pôde ser concluída agora. Peça um novo código e tente de novo.', 409)
  await enviarNovoAcesso(d, cliente)
  return { ok: true, enviado_para: mascarar(cliente.email_compra), proxima_troca_em: new Date(d.agora().getTime() + INTERVALO_TROCA_MS) }
}

/** M81 — Team e Master: desliga o computador escolhido (o código do e-mail confirma que é o dono). Sem espera, quantas vezes precisar. */
async function desligarUm(d: DepsPortal, cliente: Cliente, l: Licenca, codigo: string, ativacaoId: unknown) {
  const ativos = await d.store.ativacoesAtivas(l.id)
  if (!ativos.length) throw new ErroRegra('sem_ativacao', 'Nenhum computador está com a licença agora.', 409)
  const alvo = typeof ativacaoId === 'string' && ativacaoId ? ativos.find((a) => a.id === ativacaoId) : ativos.length === 1 ? ativos[0] : undefined
  if (!alvo) throw new ErroRegra('computador_invalido', 'Escolha qual computador desligar. Se a lista mudou, atualize a página.', 400)
  await consumirCodigo(d, cliente.id, 'troca', typeof codigo === 'string' ? codigo : '')
  if (!(await desligar(d, l, alvo))) throw new ErroRegra('troca_conflito', 'Não deu para desligar agora. Peça um novo código e tente de novo.', 409)
  return { ok: true, enviado_para: mascarar(cliente.email_compra), proxima_troca_em: null, desligado: alvo.id }
}

/** Computador já liberado e o e-mail não chegou: manda o acesso de novo (só sem computador ativo; 3 por hora). */
export async function reenviarAcesso(d: DepsPortal, jwt: string) {
  const { cliente, licenca: l } = await clienteLogado(d, jwt)
  if (l.status === 'cancelada') throw new ErroRegra('sem_licenca', 'Essa licença está cancelada. Para usar o Atlas de novo, faça uma nova assinatura.', 409)
  const limite = COMPUTADORES[(await d.store.planoDaLicenca(l.id)).plano]
  if ((await d.store.ativacoesAtivas(l.id)).length >= limite) {
    throw new ErroRegra('ja_ativo', limite === 1 ? 'Já existe um computador com a licença. Para trocar, desative-o primeiro.' : `Os ${limite} computadores do seu plano já estão ligados. Para ligar outro, desligue um primeiro.`, 409)
  }
  if (!(await d.store.tentarEvento(`reenvio:cliente:${cliente.id}`, 3, 60 * 60_000, d.agora()))) {
    throw new ErroRegra('muitas_solicitacoes', 'Você já pediu o acesso algumas vezes. Espere uns minutos e olhe o seu e-mail.', 429)
  }
  await enviarNovoAcesso(d, cliente)
  return { ok: true, enviado_para: mascarar(cliente.email_compra) }
}

/**
 * Cancelar compra (arrependimento de 7 dias, CDC art. 49) e cancelar mensalidade (sem fidelidade).
 * O e-mail usado é o do cliente LOGADO (nunca o do corpo) e o estorno sai da conta Stripe do próprio cliente (M3).
 * Exige `confirmar: true` explícito: um clique perdido não devolve nem cancela nada.
 */
export async function cancelarPeloPortal(d: DepsPortal, jwt: string, tipo: 'compra' | 'mensalidade', confirmar: unknown, emailConfirmacao?: unknown) {
  const { cliente } = await clienteLogado(d, jwt)
  if (confirmar !== true) throw new ErroRegra('confirmacao_necessaria', 'Confirme que você quer mesmo cancelar.', 400)
  // O e-mail digitado na tela só confere que é a própria pessoa (não escolhe quem cancela: é sempre o dono do login).
  if (emailConfirmacao !== undefined && (typeof emailConfirmacao !== 'string' || norm(emailConfirmacao) !== norm(cliente.email_compra))) {
    throw new ErroRegra('email_nao_confere', 'O e-mail digitado não é o desta conta. Confira e digite de novo.', 400)
  }
  if (!(await d.store.tentarEvento(`portal:cancelar:${cliente.id}`, 5, 60 * 60_000, d.agora()))) {
    throw new ErroRegra('muitas_solicitacoes', 'Muitas tentativas. Espere um pouco e olhe a sua conta.', 429)
  }
  if (tipo === 'mensalidade') {
    const l = await d.store.licencaDoCliente(cliente.id)
    if (l) await soltarTrocaAntesDeCancelar(d, l)
  }
  const r = tipo === 'compra' ? await cancelarCompra(d, cliente.email_compra) : await cancelarMensalidade(d, cliente.email_compra)
  try {
    const lic = await d.store.licencaDoCliente(cliente.id)
    const idioma = lic ? await d.store.idiomaDaLicenca(lic.id) : null
    await d.enviarCancelamento?.(cliente.email_compra, { tipo, nome: cliente.nome_tratamento, encerra_em: 'encerra_em' in r ? r.encerra_em : null, ...(idioma === 'en' ? { idioma } : {}) })
  } catch { /* o cancelamento já valeu; o e-mail é só a confirmação */ }
  return r
}

/**
 * LGPD art. 18, VI — o cliente exclui a própria conta. O dono é SEMPRE o login (anti-IDOR); exige `confirmar: true`.
 * Ordem (fail-closed, cada passo só segue se o anterior deu certo, e repetir é seguro):
 *  1. para a cobrança na conta Stripe DO CLIENTE (senão a mensalidade continuaria sendo cobrada de quem não tem mais conta);
 *  2. anonimiza/apaga os dados pessoais no banco (RPC excluir_conta; mantém só pagamentos, por obrigação fiscal);
 *  3. apaga o login no Supabase Auth (encerra as sessões).
 * Não devolve dinheiro: para desistir da compra existe o "Cancelar a compra" (7 dias).
 */
export async function excluirConta(d: DepsPortal, jwt: string, confirmar: unknown): Promise<{ ok: true }> {
  const { cliente, licenca } = await clienteLogado(d, jwt, { permitirExcluido: true, permitirSemLicenca: true })
  if (confirmar !== true) throw new ErroRegra('confirmacao_necessaria', 'Confirme que você quer mesmo excluir a sua conta.', 400)
  if (!(await d.store.tentarEvento(`portal:excluir:${cliente.id}`, 5, 60 * 60_000, d.agora()))) {
    throw new ErroRegra('muitas_solicitacoes', 'Muitas tentativas. Espere um pouco e olhe a sua conta.', 429)
  }
  if (!cliente.excluido_em && licenca && licenca.gateway_assinatura_ref && licenca.status !== 'cancelada') {
    // Stripe ou Asaas, pela conta de pagamento da licença (16/12/2026).
    const api = await cobrancaDaLicenca(d, licenca, 'Não deu para parar a cobrança da mensalidade agora, então nada foi apagado. Tente de novo em instantes.')
    await api.cancelarAssinatura(licenca.gateway_assinatura_ref, true)
  }
  if (!(await d.store.excluirConta(cliente.id, d.agora()))) throw new ErroRegra('sem_conta', 'Não achamos essa conta. Confira se é o mesmo e-mail da compra.', 404)
  if (cliente.auth_user_id) {
    try { await d.removerUsuarioAuth(cliente.auth_user_id) } catch {
      throw new ErroRegra('login_nao_removido', 'Apagamos os seus dados, mas faltou encerrar o seu login. Tente de novo em instantes para terminar.', 502)
    }
  }
  try {
    await d.store.inserirOcorrencia({ cliente_id: null, tipo: 'conta_excluida', descricao: 'Conta excluída pelo próprio cliente (LGPD art. 18, VI).', resolvida: true })
  } catch { /* registro de auditoria sem dado pessoal; a exclusão já valeu */ }
  return { ok: true }
}
