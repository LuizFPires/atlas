// M4 item 4 — POST /cadastro: completa o cliente criado pelo webhook de pagamento (M3) com as 4 respostas
// e dispara o e-mail de boas-vindas (S10) com o link de instalação de uso único.
// A chave do cadastro é o session_id do Stripe Checkout (prova da compra), nunca o e-mail do corpo:
// o acesso vai SEMPRE para o e-mail da compra. Sem prova válida, uma única resposta genérica.
import { ufValida } from './geo.ts'
import { gerarLink } from './links.ts'
import { type Deps, ErroRegra, type Licenca } from './tipos.ts'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
// A prova da compra: o id da sessão da Stripe (cs_…) ou a referência que NÓS criamos na compra pelo Asaas (atlas1:…, com 16+
// letras sorteadas no fim). Auditoria de 15/12/2026: só a da Stripe era aceita e quem pagava pelo Asaas ficava sem acesso.
const SESSAO_RE = /^(cs_[A-Za-z0-9_]{8,200}|atlas1:(start|team|master):(mensal|anual):\d{1,2}:(-|[A-Za-z0-9_-]{1,40}):[A-Za-z0-9]{16,40})$/
/** Nome de cidade: só letras (com acento), espaço, ponto, apóstrofo e hífen; 2 a 80 caracteres. */
const CIDADE_RE = /^[\p{L}][\p{L} .'’-]{1,79}$/u
const limpar = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '')

/** Texto livre vira e-mail: sem endereço, link ou número comprido (anti-phishing). */
export function suspeito(v: string): boolean {
  return /@|https?:|www\.|\/\/|[a-z0-9-]+\.(com|net|org|app|io|ly|me|co|br|info|xyz|site|link|top)\b/i.test(v) || (v.match(/\d/g)?.length ?? 0) >= 6
}

export interface BoasVindas { nome: string; empresa: string; ramo: string; token: string; expira_em: Date; /** M31: licença em inglês. Ausente = português. */ idioma?: 'pt' | 'en' }

export interface DepsCadastro extends Deps {
  /** Envia o e-mail de boas-vindas. Fixture/testes: grava. Produção: adaptador de e-mail (etapa /entregar). */
  enviarBoasVindas: (email: string, dados: BoasVindas) => Promise<void>
  /** Instalador para baixar. Ausente = ainda não publicado. `link(nome)` devolve um endereço https temporário do arquivo, que
   *  baixa com esse nome (o nome leva o código do link), ou null. */
  instalador?: { link: (nomeDoDownload: string) => Promise<string | null> }
  /** M47: o arquivo do Mac (.dmg), na mesma pasta privada. */
  instaladorMac?: { link: (nomeDoDownload: string) => Promise<string | null> }
  /** O endereço de instalar com o token (o mesmo do e-mail), para a tela mostrar o botão de baixar (04/12/2026). */
  linkInstalar?: (token: string, idioma?: 'en') => string
  /** Avisa o e-mail ANTIGO de que a conta passou para outro (o novo vai mascarado). Falhar não desfaz a troca. */
  avisarTrocaDeEmail?: (antigo: string, novoMascarado: string) => Promise<void>
  /** Troca o e-mail do cliente no gateway (recibos das próximas cobranças). Falhar não desfaz a troca. */
  atualizarEmailNoGateway?: (lic: Licenca, novo: string) => Promise<void>
}

/** Corrigir o e-mail digitado errado na compra: só com a prova da compra e só na primeira hora (Luiz, 04/12/2026). */
export const PRAZO_CORRIGIR_EMAIL_MS = 60 * 60_000

export interface PedidoCadastro { session_id?: unknown; nome?: unknown; empresa?: unknown; ramo?: unknown; email?: unknown; cidade?: unknown; uf?: unknown; /** 'trocar' = o e-mail certo é o digitado agora; 'manter' = o da compra está certo. */ corrigir_email?: unknown }

export type RespostaCadastro =
  | { ok: true; enviado_para: string; email_diferente: boolean; segmento: string | null; link?: string }
  | { ok: false; pendente: true; mensagem: string }
  | { ok: false; confirmar_email: true; email_compra: string; mensagem: string }

/** Resposta única para qualquer pedido sem prova válida: não revela se o e-mail comprou, pagou ou já se cadastrou. */
const semProva = () => new ErroRegra('cadastro_indisponivel', 'Não conseguimos abrir o cadastro por este endereço. Volte pelo botão da página de pagamento. Se acabou de pagar, espere um instante e tente de novo.', 404)

const mascarar = (e: string) => {
  const [u, d] = e.split('@')
  return `${u.slice(0, 1)}***@${d}`
}

export async function cadastrar(d: DepsCadastro, p: PedidoCadastro): Promise<RespostaCadastro> {
  const sid = typeof p.session_id === 'string' ? p.session_id.trim() : ''
  if (!SESSAO_RE.test(sid)) throw semProva()
  const sessao = await d.store.sessaoPorId(sid)
  if (!sessao) throw semProva()
  // Prova válida, mas o Pix ainda não compensou: só quem tem a prova vê este estado.
  if (!sessao.paga) return { ok: false, pendente: true, mensagem: 'O pagamento ainda não caiu. Se você pagou com Pix, espere um instante e tente de novo.' }

  const cliente = await d.store.clientePorEmail(sessao.email)
  const lic = cliente && (await d.store.licencaDoCliente(cliente.id))
  const pagamentos = lic ? await d.store.pagamentosDa(lic.id) : []
  // Planos (28/11/2026): a compra é a própria assinatura, e o pagamento entra como 'mensalidade' (pela fatura), não como 'implantacao'.
  // A fatura pode chegar segundos depois da sessão paga: a assinatura ativa desta mesma conta já vale como prova.
  const pagou = pagamentos.some((x) => (x.tipo === 'implantacao' || x.tipo === 'mensalidade') && x.status === 'pago')
  const assinou = !!lic && !!lic.gateway_assinatura_ref && lic.status === 'ativa'
  const pago = lic && lic.conta_gateway_id === sessao.conta_gateway_id && (pagou || assinou)
  if (!cliente || !lic || lic.status === 'cancelada' || !pago) throw semProva()

  const nome = limpar(p.nome, 60)
  const empresa = limpar(p.empresa, 120)
  const ramo = limpar(p.ramo, 300)
  const digitado = limpar(p.email, 254).toLowerCase()
  const cidadeBruta = limpar(p.cidade, 80)
  const ufBruta = limpar(p.uf, 20) // não trunca: "SPX" deve ser rejeitada, não virar "SP"
  // Cidade e UF são opcionais (cadastro antigo não tinha). Se vierem, precisam ser sãs; a cidade sem UF não tem onde ficar no mapa.
  const uf = ufBruta ? ufValida(ufBruta) : null
  if (ufBruta && !uf) throw new ErroRegra('uf_invalida', 'Escolha o estado na lista.')
  if (cidadeBruta && !CIDADE_RE.test(cidadeBruta)) throw new ErroRegra('cidade_invalida', 'Escolha a cidade na lista.')
  if (cidadeBruta && !uf) throw new ErroRegra('uf_obrigatoria', 'Escolha também o estado da cidade.')
  const cidade = uf && cidadeBruta ? cidadeBruta : null
  if (!nome) throw new ErroRegra('nome_obrigatorio', 'Diga como o Atlas vai te chamar.')
  if (!ramo) throw new ErroRegra('ramo_obrigatorio', 'Conte, com as suas palavras, o que a sua empresa faz.')
  if (digitado && !EMAIL_RE.test(digitado)) throw new ErroRegra('email_invalido', 'Confira o e-mail: ele precisa ter um @ e um final, como .com.br.')
  if ([nome, empresa, ramo].some(suspeito)) {
    throw new ErroRegra('texto_invalido', 'Escreva só com palavras, sem e-mail, endereço de site ou muitos números.')
  }

  // E-mail digitado diferente do da compra, ainda na primeira hora: antes de mandar o acesso, pergunta qual é o certo.
  const noPrazo = !!lic.comprada_em && d.agora().getTime() - lic.comprada_em.getTime() <= PRAZO_CORRIGIR_EMAIL_MS
  const diferente = !!digitado && digitado !== cliente.email_compra.toLowerCase()
  if (diferente && noPrazo && p.corrigir_email !== 'trocar' && p.corrigir_email !== 'manter' && !cliente.cadastro_em) {
    return { ok: false, confirmar_email: true, email_compra: mascarar(cliente.email_compra), mensagem: 'O e-mail que você digitou agora é diferente do e-mail da compra. Qual é o certo?' }
  }
  if (diferente && noPrazo && p.corrigir_email === 'trocar' && !cliente.cadastro_em) await trocarEmail(d, cliente, lic, sid, digitado)

  // Limite por cliente (além do por IP): quem tem a prova também não fica reemitindo acesso sem fim.
  if (!(await d.store.tentarEvento(`cadastro:cliente:${cliente.id}`, 5, 60 * 60_000, d.agora()))) {
    throw new ErroRegra('muitas_solicitacoes', 'Muitas tentativas. Espere uns minutos.', 429)
  }

  // Uma vez só, de forma atômica: dois envios ao mesmo tempo não mandam dois acessos.
  if (!(await d.store.salvarCadastro(cliente.id, { nome, empresa, ramo, cidade, uf }, d.agora()))) {
    throw new ErroRegra('cadastro_feito', 'O seu cadastro já foi feito. O acesso foi enviado: olhe o seu e-mail.', 409)
  }
  const destino = cliente.email_compra
  let link: string | undefined
  try {
    link = await mandarAcesso(d, cliente.id, lic, destino, { nome, empresa, ramo })
  } catch (e) {
    await d.store.invalidarLinks(cliente.id, d.agora())
    await d.store.reabrirCadastro(cliente.id) // o e-mail não saiu: deixa tentar de novo
    if (e instanceof ErroRegra) throw e
    throw new ErroRegra('email_nao_enviado', 'O serviço de e-mail não respondeu agora. Tente de novo em alguns minutos.', 502)
  }
  return { ok: true, enviado_para: mascarar(destino), email_diferente: !!digitado && digitado !== destino.toLowerCase(), segmento: pagamentos.find((x) => x.status === 'pago' && x.segmento)?.segmento ?? null, ...(link ? { link } : {}) }
}

/** Gera o link de uso único (os antigos deixam de valer), manda o e-mail de boas-vindas e devolve o endereço para a tela. */
async function mandarAcesso(d: DepsCadastro, clienteId: string, lic: Licenca, destino: string, c: { nome: string; empresa: string; ramo: string }): Promise<string | undefined> {
  await d.store.invalidarLinks(clienteId, d.agora()) // um reenvio nunca deixa links antigos valendo
  const { token, expira_em } = await gerarLink(d, destino)
  const idioma = await d.store.idiomaDaLicenca(lic.id)
  await d.enviarBoasVindas(destino, { ...c, token, expira_em, ...(idioma === 'en' ? { idioma } : {}) })
  return d.linkInstalar?.(token, idioma === 'en' ? 'en' : undefined)
}

/** A conta passa para o e-mail novo. Muda `cliente.email_compra` no próprio objeto para quem chamou seguir com o novo. */
async function trocarEmail(d: DepsCadastro, cliente: { id: string; email_compra: string }, lic: Licenca, sessaoId: string, novo: string) {
  if (!(await d.store.tentarEvento(`cadastro:email:${cliente.id}`, 2, 24 * 3600_000, d.agora()))) throw new ErroRegra('muitas_solicitacoes', 'O e-mail desta compra já foi corrigido duas vezes. Por aqui não dá para trocar de novo.', 429)
  const antigo = cliente.email_compra
  if (!(await d.store.trocarEmailDoCliente(cliente.id, sessaoId, novo))) throw new ErroRegra('email_em_uso', 'Esse e-mail já tem um Atlas. Use outro e-mail, ou entre na conta que já existe com ele.', 409)
  cliente.email_compra = novo
  try { await d.store.inserirOcorrencia({ cliente_id: cliente.id, tipo: 'email_corrigido', descricao: `O cliente corrigiu o e-mail da compra na primeira hora: de ${mascarar(antigo)} para ${mascarar(novo)}.` }) } catch { /* o registro para o admin não derruba a troca */ }
  try { await d.avisarTrocaDeEmail?.(antigo, mascarar(novo)) } catch { /* o e-mail antigo pode nem existir */ }
  try { await d.atualizarEmailNoGateway?.(lic, novo) } catch { /* o recibo é da Stripe: se falhar, o acesso já está no e-mail certo */ }
}

/** Tela "olhe o seu e-mail": o cliente percebe que o e-mail da compra está errado e corrige ali, com a prova da compra. */
export async function corrigirEmailDaCompra(d: DepsCadastro, p: { session_id?: unknown; email?: unknown }): Promise<{ ok: true; enviado_para: string; link?: string }> {
  const sid = typeof p.session_id === 'string' ? p.session_id.trim() : ''
  if (!SESSAO_RE.test(sid)) throw semProva()
  const sessao = await d.store.sessaoPorId(sid)
  if (!sessao || !sessao.paga) throw semProva()
  const cliente = await d.store.clientePorEmail(sessao.email)
  const lic = cliente && (await d.store.licencaDoCliente(cliente.id))
  if (!cliente || !lic || lic.status === 'cancelada' || lic.conta_gateway_id !== sessao.conta_gateway_id) throw semProva()
  const novo = limpar(p.email, 254).toLowerCase()
  if (!EMAIL_RE.test(novo)) throw new ErroRegra('email_invalido', 'Confira o e-mail: ele precisa ter um @ e um final, como .com.br.')
  if (novo === cliente.email_compra.toLowerCase()) throw new ErroRegra('email_igual', 'Esse já é o e-mail da sua compra. O acesso foi para ele.', 409)
  if (!lic.comprada_em || d.agora().getTime() - lic.comprada_em.getTime() > PRAZO_CORRIGIR_EMAIL_MS) {
    throw new ErroRegra('fora_do_prazo', 'Por segurança, o e-mail só pode ser corrigido por aqui na primeira hora depois da compra, e esse prazo já passou.', 409)
  }
  await trocarEmail(d, cliente, lic, sid, novo)
  let link: string | undefined
  // Quem já respondeu o cadastro recebe o acesso de novo, agora no e-mail certo. Quem ainda não respondeu recebe ao responder.
  if (cliente.cadastro_em) {
    try { link = await mandarAcesso(d, cliente.id, lic, novo, { nome: cliente.nome_tratamento, empresa: cliente.empresa ?? '', ramo: cliente.ramo ?? '' }) } catch {
      throw new ErroRegra('email_nao_enviado', 'O e-mail foi corrigido, mas o serviço de e-mail não respondeu agora. Tente de novo em alguns minutos.', 502)
    }
  }
  return { ok: true, enviado_para: mascarar(novo), ...(link ? { link } : {}) }
}
