// M82 — apps prontos dentro do Atlas (Luiz, 28/11/2026). R$ 590 / US$ 590 cada, pagamento único, comprado de dentro do Atlas;
// inclusos só no plano anual (Team 1, Master 2). A licença vem SEMPRE da credencial do computador (nunca do corpo).
import { iguais, sha256 } from './cripto.ts'
import { appsIncluidos, type DepsPagamento, SEGMENTOS_PRATELEIRA, type SegmentoPrateleira, VALOR_APP_PRONTO } from './pagamento/config.ts'
import { MARCA_CHECKOUT } from './pagamento/checkout.ts'
import { situacaoDaEntrega } from './entrega.ts'
import { aplicarMarca, aviso, marcaDagua } from './kit.ts'
import { clienteLogado, type DepsPortal } from './portal.ts'
import { type AppProntoDaLicenca, type Deps, ErroRegra, HASH_RE, type Licenca } from './tipos.ts'

export interface Credencial { email: string; computador_hash: string; token_dispositivo: string }
export interface SituacaoAppsProntos { valor: number; moeda: 'brl' | 'usd'; inclusos: number; inclusos_usados: number; meus: AppProntoDaLicenca[]; /** os que já podem ser pegos ou comprados */ disponiveis: SegmentoPrateleira[]; /** é o administrador do Atlas (pode mandar obras para a prateleira) */ admin?: boolean }

const negado = () => new ErroRegra('negado', 'A licença deste computador não foi reconhecida (ela vale para um computador ativo por vez). Confira no portal do Atlas qual computador está ativo.', 401)

async function licencaDoComputador(d: Deps, a: Credencial): Promise<Licenca> {
  if (!HASH_RE.test(a.computador_hash ?? '')) throw negado()
  const cliente = await d.store.clientePorEmail((a.email ?? '').trim().toLowerCase())
  const lic = cliente && (await d.store.licencaDoCliente(cliente.id))
  if (!lic) throw negado()
  const ativa = await d.store.ativacaoDoComputador(lic.id, a.computador_hash)
  if (!ativa || !ativa.token_hash || !iguais(await sha256(a.token_dispositivo || '-'), ativa.token_hash)) throw negado()
  return lic
}

function segmentoDe(v: unknown): SegmentoPrateleira {
  if (!(SEGMENTOS_PRATELEIRA as readonly string[]).includes(String(v))) throw new ErroRegra('segmento_invalido', 'Escolha um dos apps prontos da lista.', 400)
  return v as SegmentoPrateleira
}

/** Só assinatura paga e em dia compra ou pega app pronto (cortesia e teste grátis não). */
function exigirAssinaturaEmDia(lic: Licenca) {
  if (lic.tipo === 'cortesia') throw new ErroRegra('so_assinatura', 'Os apps prontos são para quem assina o Atlas. Escolha um plano para pegar o seu.', 403)
  if (lic.status !== 'ativa' && lic.status !== 'atrasada') throw new ErroRegra('assinatura_parada', 'A sua assinatura do Atlas parou. Contrate de novo para pegar apps prontos.', 403)
}

async function disponiveis(d: Deps): Promise<SegmentoPrateleira[]> {
  if (!d.appsDisponiveis) return [...SEGMENTOS_PRATELEIRA]
  const lista = await d.appsDisponiveis().catch(() => [] as string[])
  return SEGMENTOS_PRATELEIRA.filter((s) => lista.includes(s))
}
const EM_PREPARO = () => new ErroRegra('app_em_preparo', 'Este app pronto ainda está sendo preparado. Ele chega em breve.', 409)

async function inclusosDa(d: Deps, lic: Licenca) {
  if (lic.tipo === 'cortesia') return 0
  const { plano, ciclo } = await d.store.planoDaLicenca(lic.id)
  return appsIncluidos(plano, ciclo)
}

export async function situacaoAppsProntos(d: Deps, a: Credencial, emailsAdmin: readonly string[] = []): Promise<SituacaoAppsProntos> {
  const lic = await licencaDoComputador(d, a)
  const s = await situacaoDa(d, lic)
  // O administrador vê, na mesma tela, como mandar uma obra para a prateleira.
  const email = ((await d.store.clientePorId(lic.cliente_id))?.email_compra ?? '').trim().toLowerCase()
  return emailsAdmin.length && email && emailsAdmin.includes(email) ? { ...s, admin: true } : s
}

async function situacaoDa(d: Deps, lic: Licenca): Promise<SituacaoAppsProntos> {
  const meus = await d.store.appsProntosDaLicenca(lic.id)
  const moeda = (await d.store.idiomaDaLicenca(lic.id)) === 'en' ? 'usd' : 'brl'
  return { valor: VALOR_APP_PRONTO, moeda, inclusos: await inclusosDa(d, lic), inclusos_usados: meus.filter((x) => x.origem === 'incluso').length, meus, disponiveis: await disponiveis(d) }
}

export async function pegarAppIncluso(d: Deps, a: Credencial & { segmento: unknown }): Promise<SituacaoAppsProntos> {
  return pegarDa(d, await licencaDoComputador(d, a), a.segmento)
}

async function pegarDa(d: Deps, lic: Licenca, seg: unknown): Promise<SituacaoAppsProntos> {
  const segmento = segmentoDe(seg)
  exigirAssinaturaEmDia(lic)
  const meus = await d.store.appsProntosDaLicenca(lic.id)
  if (meus.some((x) => x.segmento === segmento)) throw new ErroRegra('ja_tem', 'Esse app pronto já é seu.', 409)
  if (!(await disponiveis(d)).includes(segmento)) throw EM_PREPARO()
  const inclusos = await inclusosDa(d, lic)
  if (meus.filter((x) => x.origem === 'incluso').length >= inclusos) {
    throw new ErroRegra('sem_incluso', inclusos > 0 ? 'Você já pegou os apps inclusos no seu plano. Os próximos são comprados aqui mesmo.' : 'O seu plano não inclui apps prontos (eles vêm no anual do Team e do Master). Você pode comprar aqui mesmo.', 403)
  }
  if (!(await d.store.registrarAppPronto({ licenca_id: lic.id, segmento, origem: 'incluso', sessao_ref: null }, d.agora()))) throw new ErroRegra('ja_tem', 'Esse app pronto já é seu.', 409)
  return situacaoDa(d, lic)
}

/** Abre o pagamento único do app pronto na conta da Stripe do Atlas. O app só vira do cliente no webhook. */
export async function comprarAppPronto(d: DepsPagamento, a: Credencial & { segmento: unknown; conta_id: string }): Promise<{ url: string }> {
  return comprarDa(d, await licencaDoComputador(d, a), a.segmento, a.conta_id)
}

async function comprarDa(d: DepsPagamento, lic: Licenca, seg: unknown, contaId: string): Promise<{ url: string }> {
  const segmento = segmentoDe(seg)
  exigirAssinaturaEmDia(lic)
  if ((await d.store.appsProntosDaLicenca(lic.id)).some((x) => x.segmento === segmento)) throw new ErroRegra('ja_tem', 'Esse app pronto já é seu.', 409)
  if (!(await disponiveis(d)).includes(segmento)) throw EM_PREPARO()
  if (d.stripeDesligada) throw new ErroRegra('stripe_desligada', 'A compra de apps prontos extras abre em breve. Nada foi cobrado.', 409)
  const conta = await d.store.contaGateway(contaId)
  if (!conta) throw new ErroRegra('conta_desconhecida', 'Conta de pagamento não encontrada.', 404)
  const sk = await d.segredos.chaveSecreta(conta.segredo_ref)
  if (!sk) throw new ErroRegra('gateway_nao_configurado', 'As vendas estão fechadas por um ajuste do nosso lado. Nada foi cobrado. Tente de novo mais tarde.', 503)
  let base: URL | null
  try { base = conta.base_retorno ? new URL(/\.vercel\.app(\/|$)/i.test(conta.base_retorno) ? 'https://atlas-ia.app.br' : conta.base_retorno) : null } catch { base = null }
  if (!base || base.protocol !== 'https:') throw new ErroRegra('retorno_nao_configurado', 'As vendas estão fechadas por um ajuste do nosso lado. Nada foi cobrado. Tente de novo mais tarde.', 503)
  const en = (await d.store.idiomaDaLicenca(lic.id)) === 'en'
  const cliente = await d.store.clientePorId(lic.cliente_id)
  const meta = { atlas_conta: conta.id, atlas_tipo: 'app_pronto', atlas_licenca: lic.id, atlas_segmento: segmento, ...(en ? { atlas_mercado: 'us' } : {}) }
  const s = await d.stripe(sk).criarCheckout(
    {
      mode: 'payment',
      success_url: `${base.origin}/compra/pelo-app?app=${segmento}`,
      cancel_url: `${base.origin}/compra/pelo-app/cancelada`,
      locale: en ? 'en' : 'pt-BR',
      branding_settings: MARCA_CHECKOUT,
      customer_email: cliente?.email_compra,
      payment_method_types: en ? ['card'] : ['card', 'pix'],
      ...(en ? {} : { payment_method_options: { pix: { expires_after_seconds: 3600 } } }),
      line_items: [{ quantity: 1, price_data: { currency: en ? 'usd' : 'brl', unit_amount: VALOR_APP_PRONTO * 100, product_data: { name: en ? `Atlas — ready-made app (${segmento})` : `Atlas — app pronto (${segmento})` } } }],
      metadata: meta,
      payment_intent_data: { metadata: meta },
    },
    `checkout-app-${crypto.randomUUID()}`,
  )
  return { url: s.url }
}

/** Webhook: sessão paga de app pronto. Só vale a sessão que NÓS criamos, paga, na moeda da licença e com o valor cheio. */
export async function appProntoPago(d: Deps, contaId: string, s: { id?: unknown; payment_status?: unknown; currency?: unknown; amount_total?: unknown; metadata?: unknown }) {
  const meta = (s.metadata ?? {}) as Record<string, unknown>
  if (s.payment_status !== 'paid' || meta.atlas_conta !== contaId) return
  if (!(SEGMENTOS_PRATELEIRA as readonly string[]).includes(String(meta.atlas_segmento))) return
  const lic = typeof meta.atlas_licenca === 'string' ? await d.store.licencaPorId(meta.atlas_licenca) : null
  if (!lic) return
  const moeda = (await d.store.idiomaDaLicenca(lic.id)) === 'en' ? 'usd' : 'brl'
  if (String(s.currency ?? '').toLowerCase() !== moeda || !(Number(s.amount_total) >= VALOR_APP_PRONTO * 100)) return
  await d.store.registrarAppPronto({ licenca_id: lic.id, segmento: meta.atlas_segmento as SegmentoPrateleira, origem: 'compra', sessao_ref: typeof s.id === 'string' ? s.id : null }, d.agora())
}

// ── Entrega: o app pronto vira obra do cliente (M82 + M32 "vira obra dele") ──
export interface ArquivoApp { caminho: string; conteudo: string; /** imagens e outros binários */ base64?: boolean }
/** Fonte dos arquivos do app pronto (no servidor: pasta privada "apps-prontos/<segmento>/"). Injetada para teste. */
export type CarregarApp = (segmento: SegmentoPrateleira) => Promise<ArquivoApp[]>

const PARTE_OK = /^[A-Za-z0-9_@][A-Za-z0-9_.@-]{0,99}$/
const MAX_ARQUIVOS_APP = 600
/** Caminho relativo, com "/", só partes simples (nada de "..", absoluto, "\", ":" ou ponto inicial, exceto .gitignore e afins). */
export function caminhoDeAppSeguro(c: string): boolean {
  if (typeof c !== 'string' || !c || c.length > 300 || c.startsWith('/')) return false
  return c.split('/').every((p) => p !== '.' && p !== '..' && (PARTE_OK.test(p) || /^\.[A-Za-z0-9][A-Za-z0-9_.-]{0,40}$/.test(p)))
}

/** Aviso de licença e marca do cliente no topo dos arquivos de código (CLAUDE.md: "aviso de licença no topo dos arquivos entregues").
 *  JSON não aceita comentário e fica como está; binário também. */
function marcarArquivoApp(a: ArquivoApp, nome: string, marca: string): ArquivoApp {
  if (a.base64) return a
  const ext = a.caminho.slice(a.caminho.lastIndexOf('.')).toLowerCase()
  if (ext === '.css') return { ...a, conteudo: `/* ${aviso(nome, marca)} */\n${a.conteudo}` }
  if (['.ts', '.tsx', '.js', '.mjs', '.cjs', '.jsx', '.html', '.md'].includes(ext)) return aplicarMarca(a, nome, marca)
  return a
}

export async function entregarAppPronto(d: Deps, carregar: CarregarApp, a: Credencial & { segmento: unknown }) {
  const lic = await licencaDoComputador(d, a)
  const segmento = segmentoDe(a.segmento)
  exigirAssinaturaEmDia(lic)
  if (!(await d.store.appsProntosDaLicenca(lic.id)).some((x) => x.segmento === segmento)) throw new ErroRegra('nao_e_seu', 'Esse app pronto ainda não é seu. Pegue ou compre na tela de apps prontos.', 403)
  // Luiz, 08/12/2026: o app incluso no anual só chega depois dos 7 dias para desistir (quem desiste não leva o código e o
  // dinheiro). O comprado à parte é outro pagamento e chega na hora.
  const meu = (await d.store.appsProntosDaLicenca(lic.id)).find((x) => x.segmento === segmento)!
  const prazo = situacaoDaEntrega(lic, d.agora())
  if (meu.origem === 'incluso' && !prazo.liberada && prazo.libera_em) {
    const dia = new Date(prazo.libera_em).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit' })
    throw new ErroRegra('app_no_prazo', `Este app pronto já é seu e chega em ${dia}, quando terminam os 7 dias para desistir da compra. Até lá, ele fica guardado aqui.`, 409)
  }
  const brutos = await carregar(segmento)
  if (brutos.length === 0) throw new ErroRegra('app_em_preparo', 'Este app pronto ainda está sendo preparado. Ele continua guardado como seu: assim que ficar pronto, é só montar.', 409)
  if (brutos.length > MAX_ARQUIVOS_APP || !brutos.every((f) => caminhoDeAppSeguro(f.caminho) && typeof f.conteudo === 'string')) {
    throw new ErroRegra('app_invalido', 'O app pronto não pôde ser entregue agora (um arquivo veio errado do nosso lado). Nada foi gravado no seu computador. Tente de novo mais tarde.', 500)
  }
  const cliente = await d.store.clientePorId(lic.cliente_id)
  const marca = await marcaDagua(d, lic.id)
  const arquivos = brutos.map((f) => marcarArquivoApp({ caminho: f.caminho, conteudo: f.conteudo, ...(f.base64 ? { base64: true } : {}) }, cliente?.nome_tratamento ?? 'cliente', marca))
  await d.store.inserirEntrega({ licenca_id: lic.id, obra_id: `app-pronto-${segmento}`, marca_dagua: marca, baixado_em: d.agora() })
  return { segmento, marca_dagua: marca, arquivos }
}

// ── Pelo celular (login do Portal): o dono vê, pega e compra; montar como obra é um pedido ao notebook ('app_pronto'). ──
export const situacaoAppsProntosPortal = async (d: DepsPortal, jwt: string) => situacaoDa(d, (await clienteLogado(d, jwt)).licenca)
export const pegarAppInclusoPortal = async (d: DepsPortal, jwt: string, segmento: unknown) => pegarDa(d, (await clienteLogado(d, jwt)).licenca, segmento)
export const comprarAppProntoPortal = async (d: DepsPortal, jwt: string, segmento: unknown, contaId: string) => comprarDa(d, (await clienteLogado(d, jwt)).licenca, segmento, contaId)

// ── Mandar uma obra para a prateleira (Luiz, 28/11/2026) ──
// Os apps prontos são construídos no próprio Atlas, até antes de ir ao ar (sem Vercel, sem domínio, sem lojas): quem compra
// é que coloca no ar, com as contas dele. O administrador manda a pasta da obra pelo Atlas do computador: os arquivos vão
// para um RASCUNHO e só entram na prateleira no "publicar" (quem compra nunca recebe um app pela metade).
export interface PortaPrateleira {
  gravarRascunho(segmento: SegmentoPrateleira, caminho: string, a: { conteudo: string; base64?: boolean }): Promise<void>
  limparRascunho(segmento: SegmentoPrateleira): Promise<void>
  /** Troca o app da prateleira pelo rascunho inteiro. Devolve quantos arquivos ficaram (0 = rascunho vazio, nada mudou). */
  publicarRascunho(segmento: SegmentoPrateleira): Promise<number>
}
export type DepsPrateleira = Deps & { emailsAdmin: readonly string[]; prateleira: PortaPrateleira }

/** O que nunca vai para a prateleira: instruções de agente, segredos, ligação com o ar (Vercel, registro do Atlas) e lixo de build. */
const FORA_DA_PRATELEIRA = /(^|\/)(claude\.md|claude\.local\.md|\.claude|\.mcp\.json|\.env(\..*)?|\.vercel|\.atlas|\.git|node_modules|dist|\.supabase|\.temp)(\/|$)/i
const MAX_ARQUIVO_PRATELEIRA = 8 * 1024 * 1024

async function soAdmin(d: DepsPrateleira, a: Credencial) {
  const lic = await licencaDoComputador(d, a)
  const cliente = await d.store.clientePorId(lic.cliente_id)
  const email = (cliente?.email_compra ?? '').trim().toLowerCase()
  if (!email || !d.emailsAdmin.includes(email)) throw new ErroRegra('so_admin', 'Só o administrador do Atlas manda apps para a prateleira.', 403)
}

export async function iniciarEnvioPrateleira(d: DepsPrateleira, a: Credencial & { segmento: unknown }) {
  await soAdmin(d, a)
  const segmento = segmentoDe(a.segmento)
  await d.prateleira.limparRascunho(segmento)
  return { segmento }
}

export async function enviarArquivoPrateleira(d: DepsPrateleira, a: Credencial & { segmento: unknown; caminho: unknown; conteudo: unknown; base64: unknown }) {
  await soAdmin(d, a)
  const segmento = segmentoDe(a.segmento)
  const caminho = typeof a.caminho === 'string' ? a.caminho : ''
  if (!caminhoDeAppSeguro(caminho) || FORA_DA_PRATELEIRA.test(caminho) || typeof a.conteudo !== 'string' || a.conteudo.length > MAX_ARQUIVO_PRATELEIRA) {
    throw new ErroRegra('arquivo_recusado', `Esse arquivo não vai para a prateleira: ${caminho.slice(0, 120)}`, 400)
  }
  await d.prateleira.gravarRascunho(segmento, caminho, { conteudo: a.conteudo, ...(a.base64 === true ? { base64: true } : {}) })
  return { ok: true }
}

export async function publicarEnvioPrateleira(d: DepsPrateleira, a: Credencial & { segmento: unknown }) {
  await soAdmin(d, a)
  const segmento = segmentoDe(a.segmento)
  const arquivos = await d.prateleira.publicarRascunho(segmento)
  if (arquivos === 0) throw new ErroRegra('envio_vazio', 'Nenhum arquivo chegou. Mande a obra de novo.', 409)
  return { segmento, arquivos }
}
