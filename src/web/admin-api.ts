// Painel do administrador (F16) — cliente da API. Só o Luiz usa. O login é o mesmo do Atlas (Supabase Auth, e-mail + senha),
// mas QUEM é admin é decidido no servidor (JWT validado + lista ATLAS_ADMIN_EMAILS): esconder o link aqui não protege nada.
// A sessão fica só nesta aba e em chave própria (a do portal do cliente nunca abre o painel).
import type { Regiao } from './mapa-brasil'
import { semMensagem } from './sem-mensagem'
import { configPortal, type ConfigPortal, type Resp } from './portal-api'

export type Situacao = 'em_dia' | 'atrasada' | 'pausada' | 'cancelada' | 'ativando'

export interface IndicadoresAdmin {
  clientes_ativos: number
  receita: { recorrente_mensal: number; recebida_no_mes: number; implantacoes_recebidas_no_mes: number; /** M31: licenças em inglês, em dólar, à parte (ausente = nenhuma). */ em_dolar?: { recorrente_mensal: number; recebida_no_mes: number } }
  ativacoes: { no_mes: number; meta: number; computadores_ativos: number }
  inadimplencia: { atrasadas: number; pausadas: number; valor_em_aberto: number }
  travados: number
  /** Cancelamentos do mês. Ausente = o servidor ainda não informa (pendência); a tela mostra "—", nunca inventa. */
  cancelamentos_no_mes?: number
}
export interface LinhaCliente {
  licenca_id: string; nome: string; empresa: string; ramo: string; situacao: Situacao; obras: number
  ultimo_sinal_em: string | null; travado_em: 'cadastro' | 'instalacao' | null
  /** O admin bloqueou esta licença (contra pirataria). */
  bloqueada?: boolean
  /** Cortesia do gestor (com vencimento) ou licença paga. Ausente = paga. */
  tipo?: 'paga' | 'cortesia'; validade_em?: string | null
}
export interface ItemAtencao { id: string; tipo: string; quem: string; oque: string; quando: string; licenca_id: string | null; dominio_sugerido?: string }
export interface CortesiaAtiva { email: string; nome: string; validade_em: string; /** Já passou do prazo (aparece até 90 dias depois, para renovar). */ vencida?: boolean }
export interface DominioBloqueado { dominio: string; motivo: string; criado_em: string }
export interface PainelAdmin { gerado_em: string; indicadores: IndicadoresAdmin; atencao: ItemAtencao[]; clientes: LinhaCliente[] }
export interface LinhaEntrega { licenca_id: string; cliente: string; obra_id: string; marca_dagua: string; baixado_em: string }
export interface LinhaCadastro { licenca_id: string; nome: string; empresa: string; ramo: string; email: string; cadastro_em: string | null; comprada_em: string | null; situacao: 'feito' | 'pendente' }

export interface MesCaixa { mes: string; implantacoes: number; prateleira: number; mensalidades: number; /** M31: entradas em dólar do mês, fora do total em real. */ dolar?: number }
/** Entradas por mês (AAAA-MM). Saídas/despesas ainda não existem: ficam para depois. */
export interface FluxoCaixa { meses: MesCaixa[] }

export type TipoSinal = 'instancia_recusada' | 'troca_frequente' | 'regioes_distantes' | 'degustacao_repetida' | 'duas_sessoes'
export type GravidadeSinal = 'alta' | 'media' | 'baixa'
/** Detalhes por tipo. Só informação já resumida: hash CURTO do dispositivo, nunca token, computador_hash inteiro ou IP. */
export interface DetalhesSinal {
  regioes?: [string, string]
  trocas?: number; dias?: number
  dispositivo_hash?: string
  tentativas?: number
}
export interface SinalRadar { id: string; tipo: TipoSinal; gravidade: GravidadeSinal; licenca_id: string | null; cliente: string; descricao: string; quando: string; detalhes: DetalhesSinal }
export interface ResumoRadar { licencas_sob_suspeita: number; sinais_abertos: number; por_tipo: Record<TipoSinal, number> }
/** `ligado:false` = o servidor ainda não tem a rota: a tela explica e NÃO inventa número. */
export interface RadarPirataria { ligado: boolean; mensagem?: string; resumo: ResumoRadar; sinais: SinalRadar[] }

export interface LinhaUf { uf: string; regiao: Regiao; clientes: number; compras: number }
/** Só agregado por estado (nunca IP, nome ou e-mail). `ligado:false` = o servidor ainda não guarda a região: a tela explica e NÃO inventa ponto. */
export interface CidadeCliente { uf: string; cidade: string; clientes: number }
/**
 * `por_cidade` é OPCIONAL: cidade + UF vêm do CADASTRO do cliente (informadas por ele, nunca derivadas de IP; o IP cru não é guardado).
 * Se o servidor não devolver, fica `undefined` e a tela explica. A posição (lon/lat) vem da base CIDADES pelo nome + UF; cidade fora da
 * base não ganha bolha.
 */
/** O mundo do mapa (só o que veio bem formado; servidor antigo = nada). */
function mundoDoServidor(r: { total_brasil?: unknown; por_pais?: unknown; por_cidade_mundo?: unknown }): Pick<MapaClientes, 'total_brasil' | 'por_pais' | 'por_cidade_mundo'> {
  const sigla = (v: unknown) => typeof v === 'string' && /^[A-Z]{2}$/.test(v)
  const por_pais = Array.isArray(r.por_pais) ? (r.por_pais as LinhaPais[]).filter((x) => x && sigla(x.pais) && typeof x.clientes === 'number' && typeof x.compras === 'number') : undefined
  const por_cidade_mundo = Array.isArray(r.por_cidade_mundo) ? (r.por_cidade_mundo as CidadeMundoCliente[]).filter((x) => x && sigla(x.pais) && typeof x.cidade === 'string' && typeof x.clientes === 'number' && x.clientes > 0) : undefined
  return { ...(typeof r.total_brasil === 'number' ? { total_brasil: r.total_brasil } : {}), ...(por_pais ? { por_pais } : {}), ...(por_cidade_mundo ? { por_cidade_mundo } : {}) }
}
export interface MapaClientes {
  ligado: boolean; mensagem?: string; total: number; por_uf: LinhaUf[]; por_cidade?: CidadeCliente[]; atualizado_em: string
  /** Filtro por representante (07/12/2026): cada um com quantos clientes tem no mapa; e quantos vieram sem representante. */
  representantes?: Array<{ id: string; nome: string; clientes: number }>; sem_representante?: number
  /** Mapa do mundo (Luiz, 11/12/2026): total só do Brasil, clientes por país e as cidades de fora. Ausentes = servidor antigo. */
  total_brasil?: number; por_pais?: LinhaPais[]; por_cidade_mundo?: CidadeMundoCliente[]
}
export interface LinhaPais { pais: string; clientes: number; compras: number }
export interface CidadeMundoCliente { pais: string; cidade: string; clientes: number }

export interface AdminApi {
  logado(): boolean
  /** Login por e-mail + senha (Supabase Auth, password grant). A allowlist continua valendo no servidor. */
  entrar(email: string, senha: string): Promise<Resp>
  /** O servidor confirma que este login é de administrador (senão: 403 e a sessão é descartada). */
  /** Pede o e-mail de "criar senha nova". Resposta neutra: nunca revela se o e-mail é de admin. */
  recuperarSenha(email: string): Promise<Resp>
  /** Grava a senha nova com o token do link de recuperação. */
  definirNovaSenha(token: string, senha: string): Promise<Resp>
  eu(): Promise<Resp<{ email: string }>>
  painel(): Promise<Resp<{ painel: PainelAdmin }>>
  liberarTroca(licencaId: string, motivo: string): Promise<Resp<{ ja_liberada: boolean }>>
  /** Bloqueia ou desbloqueia a licença: o Atlas do cliente nega até desbloquear. Não mexe em cobrança. */
  bloquearLicenca(licencaId: string, bloquear: boolean, motivo: string): Promise<Resp<{ bloqueada: boolean }>>
  resolverOcorrencia(id: string): Promise<Resp>
  /** Libera (ou renova) uma cortesia. `validadeEm` é um instante ISO; o servidor valida tudo de novo. */
  liberarCortesia(email: string, validadeEm: string, nome?: string, idioma?: 'pt' | 'en'): Promise<Resp<{ nova: boolean; validade_em: string; email_enviado: boolean; link?: string | null }>>
  /** Estende o prazo em silêncio: sem link novo e sem e-mail. */
  estenderCortesia(email: string, validadeEm: string): Promise<Resp<{ nova: boolean; validade_em: string }>>
  /** Cortesias em vigor (não vencidas), para estender o prazo. */
  listarCortesias(): Promise<Resp<{ cortesias: CortesiaAtiva[] }>>
  /** Reenvia o e-mail da cortesia (novo link de instalação). Erro claro se não houver cortesia ativa para o e-mail. */
  reenviarCortesia(email: string, semEmail?: boolean): Promise<Resp<{ email_enviado: boolean; link?: string | null }>>
  /** Canal de teste (revisão geral, 02/12/2026): quem recebe as versões novas do Atlas antes de todos. */
  testadores(): Promise<Resp<{ testadores: { email: string; nome: string }[] }>>
  definirTestador(email: string, ligado: boolean): Promise<Resp<{ email: string; ligado: boolean }>>
  /** Teste grátis: sem argumentos só lê; com `ativa`/`dias` liga, desliga ou ajusta (1 a 30 dias). O servidor valida de novo. */
  degustacao(mudanca?: { ativa?: boolean; dias?: number }): Promise<Resp<{ ativa: boolean; dias: number }>>
  /** Domínios de e-mail descartável bloqueados no teste grátis (a lista que o gestor edita). */
  dominios(): Promise<Resp<{ dominios: DominioBloqueado[] }>>
  bloquearDominio(dominio: string): Promise<Resp<{ dominio: string; ja_existia: boolean }>>
  liberarDominio(dominio: string): Promise<Resp<{ dominio: string }>>
  entregas(filtro?: { marca?: string; licenca_id?: string }): Promise<Resp<{ entregas: LinhaEntrega[] }>>
  cadastros(): Promise<Resp<{ cadastros: LinhaCadastro[] }>>
  /** Fluxo de caixa (só entradas). Se o servidor ainda não tem a rota, devolve ok:false com mensagem honesta. */
  fluxoCaixa(): Promise<Resp<{ fluxo: FluxoCaixa }>>
  /** Radar de pirataria: sinais suspeitos agregados. Sem a rota no servidor, devolve ok:true com `ligado:false`. */
  radarPirataria(): Promise<Resp<{ radar: RadarPirataria }>>
  /** "Já verifiquei" um sinal (POST /admin/radar/resolver). Só baixa o sinal; não mexe na licença nem apaga histórico. */
  resolverSinalRadar(id: string): Promise<Resp>
  /** Mapa do Brasil: clientes e compras por estado. Sem a rota no servidor, devolve ok:true com `ligado:false`. */
  /** representante: id (só a carteira dele), 'sem' (vendas sem representante) ou nada (todos). */
  mapaClientes(representante?: string): Promise<Resp<{ mapa: MapaClientes }>>
  /** M65: tentativas bloqueadas e obras embargadas (o Atlas não constrói outro Atlas). */
  politica(): Promise<Resp<{ politica: PainelPolitica }>>
  /** Travas recentes: onde as obras dos clientes emperraram nos últimos 7 dias. */
  travas(): Promise<Resp<{ travas: PainelTravas }>>
  /** Saúde das obras (Luiz, 18/12/2026): o que travou em silêncio, por regra fixa. */
  saude(): Promise<Resp<{ saude: PainelSaude }>>
  /** Onde o cliente trava: de cada 100 obras que começaram no período, quantas chegam a cada etapa. */
  funil(dias: 7 | 30 | 90): Promise<Resp<{ funil: PainelFunil }>>
  /** Consumo: onde a cota do Claude dos clientes foi nos últimos 7 dias. */
  consumo(): Promise<Resp<{ consumo: PainelConsumo }>>
  /** A decisão é sempre da equipe: liberar a obra, manter o embargo ou recusar o uso do Atlas. */
  decidirPolitica(licencaId: string, obraId: string, decisao: DecisaoPolitica): Promise<Resp>
  /** M89: representantes (quem vende o Atlas), com o resumo e as vendas que chegaram sem representante definido. */
  representantes(): Promise<Resp<PainelRepresentantes>>
  verRepresentante(id: string): Promise<Resp<{ representante: LinhaRepresentante; clientes: ClienteDaCarteira[] }>>
  /** Convite (07/12/2026): `convite_enviado` = o e-mail com o link do contrato saiu. O login nasce quando ele aceita. */
  criarRepresentante(d: NovoRepresentante): Promise<Resp<{ representante: LinhaRepresentante; convite_enviado?: boolean }>>
  /** "Mandar o convite de novo": token novo, o anterior para de valer. */
  reenviarConvite(id: string): Promise<Resp<{ convite_enviado: boolean }>>
  /** Cria de novo o login do painel do representante (quando falhou na criação). Não mexe em senha. */
  prepararLoginRepresentante(id: string): Promise<Resp<{ login_pronto: boolean }>>
  /** Suspender, reativar ou desligar (desligar é definitivo; o servidor guarda o percentual do dia). */
  situacaoRepresentante(id: string, situacao: SituacaoRepresentante): Promise<Resp<{ representante: LinhaRepresentante }>>
  /** M157: muda o idioma e o fuso do representante. */
  idiomaRepresentante(id: string, idioma: 'pt' | 'en', fuso: string): Promise<Resp<{ representante: LinhaRepresentante }>>
  /** Liga um cliente (pelo e-mail da compra) a um representante. `id` nulo = deixar sem representante. */
  ligarClienteRepresentante(id: string | null, email: string): Promise<Resp>
  sair(): void
}

export type SituacaoRepresentante = 'ativo' | 'suspenso' | 'desligado'
export interface LinhaRepresentante {
  id: string; nome: string; cidade: string | null; uf: string | null; email: string; telefone: string | null; codigo: string; link: string
  situacao: SituacaoRepresentante; criado_em: string; desligado_em: string | null; percentual_saida: number | null
  /** Convite (07/12/2026): ainda não aceitou o contrato; o link de venda não leva vendas para a carteira. */
  convite_pendente?: boolean
  /** M157: o idioma dos e-mails e do painel dele, e o fuso dos horários (null = Brasília). */
  idioma?: 'pt' | 'en'; fuso?: string | null
  /** `faturou_mes` é o bruto (define a faixa do mês seguinte). `liquido_mes` = bruto − `taxa_mes`; `recebe_mes` = faixa × líquido. */
  clientes: number; faturou_mes: number; taxa_mes: number; liquido_mes: number; pagamentos_sem_taxa: number; fechou_mes_anterior: number; faixa: number; recebe_mes: number; recebe_ate: string | null
}
export interface ResumoRepresentantes { ativos: number; suspensos: number; desligados: number; clientes_carteiras: number; clientes_atlas: number; faturamento_carteiras: number; liquido_carteiras: number; vai_para_representantes: number }
export interface VendaSemRepresentante { cliente_id: string; nome: string; email: string; codigo: string }
export interface PainelRepresentantes { representantes: LinhaRepresentante[]; resumo: ResumoRepresentantes; sem_representante: VendaSemRepresentante[] }
export interface ClienteDaCarteira { cliente_id: string; nome: string; email: string; plano: 'start' | 'team' | 'master' | null; ciclo: 'mensal' | 'anual' | null; pagou_mes: number; situacao: 'em_dia' | 'atrasada' | 'pausada' | 'cancelada'; origem: 'link' | 'manual' | null }
export interface NovoRepresentante { nome: string; cidade?: string; uf?: string; email: string; telefone?: string; codigo: string; idioma?: 'pt' | 'en'; fuso?: string }

export type DecisaoPolitica = 'liberar' | 'manter' | 'recusar'
export interface CasoPolitica { licenca_id: string; obra_id: string; cliente: string; bloqueios: number; ultimo: { onde: string; texto: string; quando: string }; analise: string | null; situacao: 'livre' | 'embargada' | 'mantida' | 'recusada' | 'liberada' }
export interface PainelPolitica { casos: CasoPolitica[]; no_mes: number }
export type TipoTrava = 'parada' | 'defeito' | 'pedido' | 'retomada' | 'entrega'
export interface ObraTravada { licenca_id: string; obra_id: string; obra_nome: string; cliente: string; paradas: number; sem_avanco: number; cota: number; defeitos: number; pedidos: number; retomadas: number; ultima_em: string; ultimas: Array<{ tipo: TipoTrava; texto: string; em: string }> }
export interface PainelTravas { obras: ObraTravada[]; total_7d: number }
export type TipoAchado = 'nuvem-nao-ligou' | 'nuvem-falhou' | 'esperando-dono' | 'conta-caida' | 'sem-sinal' | 'versao-antiga' | 'cota'
export interface AchadoSaude { licenca_id: string; obra_id: string; obra_nome: string; cliente: string; tipo: TipoAchado; texto: string; desde: string; detalhe: string; gravidade: 'atencao' | 'vigiar' }
export interface PainelSaude { resumo: { atencao: number; vigiar: number; saudaveis: number; ativas: number }; obras: AchadoSaude[] }
export interface EtapaFunil { id: string; nome: string; chegaram: number; pct: number; tempo_medio_ms: number | null }
export interface PainelFunil { dias: number; total: number; etapas: EtapaFunil[]; mais_param: { id: string; de_cada_100: number } | null; mais_demora: { id: string; ms: number | null } | null; desistencias: number }
export interface ObraConsumo { licenca_id: string; obra_id: string; obra_nome: string; cliente: string; custo: number; rodadas: number; sem_avanco: number; passos_por_rodada: number; cache_pct: number; por_tipo: Record<string, number>; agentes?: Array<{ agente: string; custo: number }> }
export interface PainelConsumo { obras: ObraConsumo[]; por_tipo: Array<{ tipo: string; custo: number; rodadas: number }>; por_agente: Array<{ agente: string; custo: number; chamadas: number }>; total_7d: number }

export const RESUMO_VAZIO: ResumoRadar = { licencas_sob_suspeita: 0, sinais_abertos: 0, por_tipo: { instancia_recusada: 0, troca_frequente: 0, regioes_distantes: 0, degustacao_repetida: 0, duas_sessoes: 0 } }

export const CHAVE_SESSAO_ADMIN = 'atlas.admin.sessao'
const MSG_OFF = 'O painel ainda não está aberto por aqui.'
const MSG_REDE = 'Sem conexão com o servidor. Veja a sua internet e tente de novo.'
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
export const MSG_RECUPERACAO = 'Se esse e-mail for de administrador, enviamos um link pra criar uma senha nova. Olhe sua caixa de entrada.'
export const MSG_LINK_VENCIDO = 'Esse link venceu ou já foi usado. Volte ao login e peça um link novo em “Esqueci minha senha”.'
export const SENHA_MINIMA = 8

/** Confere a senha nova e a confirmação. Devolve a mensagem de erro, ou '' se estiver tudo certo. */
export function validarNovaSenha(senha: string, confirmacao: string): string {
  if (senha.length < SENHA_MINIMA) return `A senha precisa ter pelo menos ${SENHA_MINIMA} caracteres.`
  if (senha !== confirmacao) return 'As duas senhas não são iguais. Confira e escreva de novo.'
  return ''
}

/** Lê o token do link de recuperação do Supabase (#access_token=…&type=recovery). Devolve '' se a URL não for de recuperação. */
export function tokenDeRecuperacao(hash: string): string {
  const p = new URLSearchParams(hash.replace(/^#/, ''))
  return p.get('type') === 'recovery' ? (p.get('access_token') ?? '') : ''
}
/** O link voltou com erro (ex.: vencido): #error=access_denied&error_code=otp_expired. */
export function linkDeRecuperacaoComErro(hash: string): boolean {
  const p = new URLSearchParams(hash.replace(/^#/, ''))
  return p.has('error') || p.has('error_code')
}

const ler = () => { try { return sessionStorage.getItem(CHAVE_SESSAO_ADMIN) ?? '' } catch { return '' } }
const guardar = (t: string) => { try { if (t) sessionStorage.setItem(CHAVE_SESSAO_ADMIN, t); else sessionStorage.removeItem(CHAVE_SESSAO_ADMIN) } catch { /* vale só nesta carga */ } }

/** Dentro do aplicativo (perfis, 13/12/2026): as chamadas vão pelo login do app (`via`); sem login próprio. */
export interface PeloApp { via: <T extends object>(rota: string, corpo?: object) => Promise<Resp<T>>; como?: string }

export function criarAdminApi(cfg: ConfigPortal | null = configPortal(), f: typeof fetch = fetch, peloApp?: PeloApp): AdminApi {
  let token = peloApp ? 'app' : ler()
  const auth = async (caminho: string, corpo: object) => {
    const r = await f(`${cfg!.authUrl}${caminho}`, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: cfg!.anonKey }, body: JSON.stringify(corpo) })
    return { r, d: (await r.json().catch(() => ({}))) as Record<string, unknown> }
  }
  /** POST autenticado. 401/403 derrubam a sessão local: quem não é admin não fica com token guardado. */
  const servidor = async <T extends object>(rota: string, corpo: object = {}): Promise<Resp<T>> => {
    if (peloApp) return peloApp.via<T>(rota, peloApp.como ? { ...corpo, como: peloApp.como } : corpo)
    if (!cfg || !token) return { ok: false, mensagem: MSG_OFF }
    try {
      const r = await f(`${cfg.api}${rota}`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify(corpo) })
      const c = (await r.json().catch(() => ({}))) as Record<string, unknown> & { mensagem?: string }
      if (r.status === 401 || r.status === 403) { token = ''; guardar(''); return { ok: false, mensagem: c.mensagem ?? 'Entre de novo.' } }
      if (!r.ok) return { ok: false, mensagem: c.mensagem ?? semMensagem(r.status) }
      return { ok: true, ...(c as T) }
    } catch { return { ok: false, mensagem: MSG_REDE } }
  }
  return {
    logado: () => token !== '',
    async entrar(email, senha) {
      const e = email.trim().toLowerCase()
      if (!EMAIL_RE.test(e)) return { ok: false, mensagem: 'Confira o e-mail: ele precisa ter um @ e um final, como .com.br.' }
      if (!senha) return { ok: false, mensagem: 'Digite a sua senha.' }
      if (!cfg) return { ok: false, mensagem: MSG_OFF }
      try {
        // Senha só vai no corpo desta chamada; nunca é guardada nem registrada. Quem é admin o servidor decide (allowlist) em /admin/eu.
        const { r, d } = await auth('/token?grant_type=password', { email: e, password: senha })
        if (r.status === 429) return { ok: false, mensagem: 'Tentativas demais. Espere uns minutos e tente de novo.' }
        const t = d.access_token
        if (!r.ok || typeof t !== 'string') return { ok: false, mensagem: 'E-mail ou senha incorretos.' }
        token = t
        guardar(t)
        return { ok: true }
      } catch { return { ok: false, mensagem: MSG_REDE } }
    },
    async recuperarSenha(email) {
      const e = email.trim().toLowerCase()
      if (!EMAIL_RE.test(e)) return { ok: false, mensagem: 'Escreva o seu e-mail no campo acima e toque de novo em “Esqueci minha senha”.' }
      if (!cfg) return { ok: false, mensagem: MSG_OFF }
      try {
        const volta = encodeURIComponent(`${globalThis.location?.origin ?? ''}/admin`)
        const { r } = await auth(`/recover?redirect_to=${volta}`, { email: e })
        if (r.status === 429) return { ok: false, mensagem: 'Pedidos demais. Espere uns minutos e tente de novo.' }
        // Resposta neutra: não revela se o e-mail existe nem se é de administrador.
        return { ok: true }
      } catch { return { ok: false, mensagem: MSG_REDE } }
    },
    async definirNovaSenha(tokenRecuperacao, senha) {
      const falha = validarNovaSenha(senha, senha)
      if (falha) return { ok: false, mensagem: falha }
      if (!cfg) return { ok: false, mensagem: MSG_OFF }
      try {
        // Token e senha só vão nesta chamada; nunca são guardados nem registrados.
        const r = await f(`${cfg.authUrl}/user`, { method: 'PUT', headers: { 'Content-Type': 'application/json', apikey: cfg.anonKey, Authorization: `Bearer ${tokenRecuperacao}` }, body: JSON.stringify({ password: senha }) })
        if (r.status === 401 || r.status === 403) return { ok: false, mensagem: MSG_LINK_VENCIDO }
        if (r.status === 422) return { ok: false, mensagem: 'Essa senha não foi aceita. Escolha uma diferente da anterior e mais difícil de adivinhar.' }
        if (!r.ok) return { ok: false, mensagem: semMensagem(r.status) }
        return { ok: true }
      } catch { return { ok: false, mensagem: MSG_REDE } }
    },
    eu: () => servidor<{ email: string }>('/admin/eu'),
    async painel() {
      const r = await servidor<PainelAdmin>('/admin/painel')
      if (!r.ok) return r
      const painel: Record<string, unknown> = { ...r }; delete painel.ok
      return { ok: true, painel: painel as unknown as PainelAdmin }
    },
    liberarTroca: (licencaId, motivo) => servidor<{ ja_liberada: boolean }>('/admin/liberar-troca', { licenca_id: licencaId, motivo }),
    bloquearLicenca: (licencaId, bloquear, motivo) => servidor<{ bloqueada: boolean }>('/admin/licenca/bloquear', { licenca_id: licencaId, bloquear, motivo }),
    liberarCortesia(email, validadeEm, nome, idioma) {
      const e = email.trim().toLowerCase()
      if (!EMAIL_RE.test(e)) return Promise.resolve({ ok: false, mensagem: 'Confira o e-mail: ele precisa ter um @ e um final, como .com.br.' })
      return servidor<{ nova: boolean; validade_em: string; email_enviado: boolean; link?: string | null }>('/admin/cortesia', { email: e, validade_em: validadeEm, ...(nome?.trim() ? { nome: nome.trim() } : {}), ...(idioma === 'en' ? { idioma } : {}) })
    },
    estenderCortesia(email, validadeEm) {
      const e = email.trim().toLowerCase()
      if (!EMAIL_RE.test(e)) return Promise.resolve({ ok: false, mensagem: 'Confira o e-mail: ele precisa ter um @ e um final, como .com.br.' })
      return servidor<{ nova: boolean; validade_em: string }>('/admin/cortesia', { email: e, validade_em: validadeEm, silencioso: true })
    },
    listarCortesias: () => servidor<{ cortesias: CortesiaAtiva[] }>('/admin/cortesias'),
    reenviarCortesia(email, semEmail) {
      const e = email.trim().toLowerCase()
      if (!EMAIL_RE.test(e)) return Promise.resolve({ ok: false, mensagem: 'Confira o e-mail: ele precisa ter um @ e um final, como .com.br.' })
      return servidor<{ email_enviado: boolean; link?: string | null }>('/admin/cortesia/reenviar', semEmail ? { email: e, sem_email: true } : { email: e })
    },
    testadores: () => servidor<{ testadores: { email: string; nome: string }[] }>('/admin/testadores'),
    definirTestador(email, ligado) {
      const e = email.trim().toLowerCase()
      if (!EMAIL_RE.test(e)) return Promise.resolve({ ok: false, mensagem: 'Confira o e-mail: ele precisa ter um @ e um final, como .com.br.' })
      return servidor<{ email: string; ligado: boolean }>('/admin/testadores/definir', { email: e, ligado })
    },
    degustacao: (mudanca = {}) => servidor<{ ativa: boolean; dias: number }>('/admin/degustacao', mudanca),
    dominios: () => servidor<{ dominios: DominioBloqueado[] }>('/admin/dominios'),
    bloquearDominio: (dominio) => servidor<{ dominio: string; ja_existia: boolean }>('/admin/dominios/adicionar', { dominio }),
    liberarDominio: (dominio) => servidor<{ dominio: string }>('/admin/dominios/remover', { dominio }),
    resolverOcorrencia: (id) => servidor('/admin/ocorrencias/resolver', { id }),
    entregas: (filtro = {}) => servidor<{ entregas: LinhaEntrega[] }>('/admin/entregas', filtro),
    cadastros: () => servidor<{ cadastros: LinhaCadastro[] }>('/admin/cadastros'),
    async fluxoCaixa() {
      const r = await servidor<FluxoCaixa>('/admin/fluxo-caixa')
      if (r.ok) return { ok: true, fluxo: { meses: Array.isArray(r.meses) ? r.meses : [] } }
      // Rota ainda não existe no servidor (pendência): mensagem honesta em vez de erro técnico.
      return { ok: false, mensagem: 'O fluxo de caixa ainda não está ligado no servidor. Por enquanto só aparece no modo demonstração.' }
    },
    async radarPirataria() {
      const r = await servidor<{ resumo?: ResumoRadar; sinais?: SinalRadar[] }>('/admin/radar')
      if (r.ok && Array.isArray(r.sinais) && r.resumo) return { ok: true, radar: { ligado: true, resumo: r.resumo, sinais: r.sinais } }
      // Rota ainda não existe (pendência): estado honesto, sem número inventado.
      return { ok: true, radar: { ligado: false, mensagem: 'O Radar ainda está sendo ligado no servidor. Quando estiver pronto, os sinais aparecem aqui sozinhos.', resumo: RESUMO_VAZIO, sinais: [] } }
    },
    resolverSinalRadar: (id) => servidor('/admin/radar/resolver', { id }),
    async consumo() {
      const r = await servidor<{ obras?: ObraConsumo[]; por_tipo?: PainelConsumo['por_tipo']; por_agente?: PainelConsumo['por_agente']; total_7d?: number }>('/admin/consumo')
      if (r.ok && Array.isArray(r.obras)) return { ok: true, consumo: { obras: r.obras, por_tipo: Array.isArray(r.por_tipo) ? r.por_tipo : [], por_agente: Array.isArray(r.por_agente) ? r.por_agente : [], total_7d: typeof r.total_7d === 'number' ? r.total_7d : 0 } }
      return r.ok ? { ok: true, consumo: { obras: [], por_tipo: [], por_agente: [], total_7d: 0 } } : r
    },
    async saude() {
      const r = await servidor<Partial<PainelSaude>>('/admin/saude')
      if (r.ok && r.resumo && Array.isArray(r.obras)) return { ok: true, saude: { resumo: r.resumo, obras: r.obras } }
      return r.ok ? { ok: true, saude: { resumo: { atencao: 0, vigiar: 0, saudaveis: 0, ativas: 0 }, obras: [] } } : r
    },
    async funil(dias) {
      const r = await servidor<Partial<PainelFunil>>('/admin/funil', { dias })
      if (r.ok && Array.isArray(r.etapas)) return { ok: true, funil: { dias: r.dias ?? dias, total: r.total ?? 0, etapas: r.etapas, mais_param: r.mais_param ?? null, mais_demora: r.mais_demora ?? null, desistencias: r.desistencias ?? 0 } }
      return r.ok ? { ok: true, funil: { dias, total: 0, etapas: [], mais_param: null, mais_demora: null, desistencias: 0 } } : r
    },
    async travas() {
      const r = await servidor<{ obras?: ObraTravada[]; total_7d?: number }>('/admin/travas')
      if (r.ok && Array.isArray(r.obras)) return { ok: true, travas: { obras: r.obras, total_7d: typeof r.total_7d === 'number' ? r.total_7d : 0 } }
      return r.ok ? { ok: true, travas: { obras: [], total_7d: 0 } } : r
    },
    async politica() {
      const r = await servidor<{ casos?: CasoPolitica[]; no_mes?: number }>('/admin/politica')
      if (r.ok && Array.isArray(r.casos)) return { ok: true, politica: { casos: r.casos, no_mes: typeof r.no_mes === 'number' ? r.no_mes : 0 } }
      return r.ok ? { ok: true, politica: { casos: [], no_mes: 0 } } : r
    },
    decidirPolitica: (licenca_id, obra_id, decisao) => servidor('/admin/politica/decidir', { licenca_id, obra_id, decisao }),
    async mapaClientes(representante) {
      const r = await servidor<{ total?: number; por_uf?: LinhaUf[]; por_cidade?: CidadeCliente[]; atualizado_em?: string; representantes?: MapaClientes['representantes']; sem_representante?: number; total_brasil?: number; por_pais?: LinhaPais[]; por_cidade_mundo?: CidadeMundoCliente[] }>('/admin/mapa', representante ? { representante } : {})
      if (r.ok && Array.isArray(r.por_uf) && typeof r.total === 'number') {
        // Honestidade: só repassa cidade que o servidor mandou (e bem formada). Não mandou → undefined; nada é inventado.
        const por_cidade = Array.isArray(r.por_cidade) ? r.por_cidade.filter((c) => c && typeof c.uf === 'string' && typeof c.cidade === 'string' && typeof c.clientes === 'number' && c.clientes > 0) : undefined
        const representantes = Array.isArray(r.representantes) ? r.representantes.filter((x) => x && typeof x.id === 'string' && typeof x.nome === 'string' && typeof x.clientes === 'number') : undefined
        return { ok: true, mapa: { ligado: true, total: r.total, por_uf: r.por_uf, ...(por_cidade ? { por_cidade } : {}), atualizado_em: r.atualizado_em ?? '', ...(representantes ? { representantes } : {}), ...(typeof r.sem_representante === 'number' ? { sem_representante: r.sem_representante } : {}), ...mundoDoServidor(r) } }
      }
      // Rota ainda não existe e o servidor ainda não guarda a região do comprador (pendência): estado honesto, sem ponto inventado.
      return { ok: true, mapa: { ligado: false, mensagem: 'O Mapa ainda está sendo ligado: o Atlas precisa passar a guardar o estado de quem compra (só o estado, nunca o endereço). Quando estiver pronto, os estados se pintam aqui sozinhos.', total: 0, por_uf: [], atualizado_em: '' } }
    },
    async representantes() {
      const r = await servidor<Partial<PainelRepresentantes>>('/admin/representantes')
      if (!r.ok) return r
      if (!Array.isArray(r.representantes) || !r.resumo) return { ok: false, mensagem: 'A lista de representantes ainda está sendo ligada no servidor. Tente de novo em alguns minutos.' }
      return { ok: true, representantes: r.representantes, resumo: r.resumo, sem_representante: Array.isArray(r.sem_representante) ? r.sem_representante : [] }
    },
    verRepresentante: (id) => servidor<{ representante: LinhaRepresentante; clientes: ClienteDaCarteira[] }>('/admin/representantes/ver', { id }),
    criarRepresentante: (d) => servidor<{ representante: LinhaRepresentante; convite_enviado?: boolean }>('/admin/representantes/criar', { ...d }),
    reenviarConvite: (id) => servidor<{ convite_enviado: boolean }>('/admin/representantes/convite', { id }),
    prepararLoginRepresentante: (id) => servidor<{ login_pronto: boolean }>('/admin/representantes/login', { id }),
    situacaoRepresentante: (id, situacao) => servidor<{ representante: LinhaRepresentante }>('/admin/representantes/situacao', { id, situacao }),
    idiomaRepresentante: (id, idioma, fuso) => servidor<{ representante: LinhaRepresentante }>('/admin/representantes/idioma', { id, idioma, fuso }),
    ligarClienteRepresentante: (id, email) => servidor('/admin/representantes/ligar', { id, email: email.trim().toLowerCase() }),
    sair() { token = ''; guardar('') },
  }
}
