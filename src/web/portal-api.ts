// Portal do cliente (F15) — cliente da API. O login é PRÓPRIO do Atlas (Supabase Auth, código de 6 dígitos por e-mail),
// independente do login do Claude. O navegador só guarda o token de sessão desta aba (nunca segredo de pagamento).
// Todas as chamadas ao servidor vão com esse token: o servidor descobre o dono por ele, nunca por id enviado daqui.
import { configCompra } from './compra'
import { semMensagem } from './sem-mensagem'
import type { ObraStatus } from './obras-status'
import type { Personalizacao, PersonalizacaoLida } from './personalizacao'

export type Resp<T = object> = ({ ok: true } & T) | { ok: false; mensagem: string }

export interface PerfilPortal { nome: string; empresa: string; email: string; /** M31: só vem quando a licença é em inglês. */ idioma?: 'en'; /** Luiz, 11/12/2026: ainda não disse a cidade. */ falta_cidade?: true }

/** O que a tela de /conta mostra (datas em ISO). Só campos seguros: o servidor nunca manda hash, ref do gateway nem dados de outro cliente. */
export interface ContaPortal {
  perfil: PerfilPortal
  licenca: {
    status: 'ativa' | 'atrasada' | 'pausada' | 'cancelada'
    comprada_em: string | null
    mensalidade_valor: number
    mensalidade_ativa: boolean
    mensalidade_encerra_em: string | null
    proxima_cobranca_em: string | null
    arrependimento_ate: string | null
    pode_cancelar_compra: boolean
    pode_cancelar_mensalidade: boolean
    pode_mudar_pagamento: boolean
    /** Teste grátis: o celular oferece "Assine o Atlas" em vez de trocar de plano. */
    teste_gratis?: true
    /** Cortesia do gestor: não paga nada, vale até `ate`. */
    cortesia?: { ate: string | null; dias: number; vencida: boolean }
  }
  computador: { ativado_em: string } | null
  /** M81: cada computador ligado (Team e Master têm mais de um). `id` é o da ativação, nunca a identidade da máquina. Ausente em servidor antigo. */
  computadores?: Array<{ id: string; ativado_em: string }>
  /** M81: plano, ciclo e a troca marcada para o fim do ciclo. Ausente em servidor antigo. */
  plano?: PlanoDaConta
  troca: { pode_agora: boolean; proxima_troca_em: string | null }
  pagamentos: Array<{ data: string | null; descricao: string; valor: number; status: 'pendente' | 'pago' | 'falhou' | 'estornado'; tipo: 'implantacao' | 'mensalidade' }>
}

export type NomePlano = 'start' | 'team' | 'master'
export type Ciclo = 'mensal' | 'anual'
export interface PlanoDaConta {
  plano: NomePlano
  ciclo: Ciclo
  valor: number
  computadores: number
  pendente: { plano: NomePlano; ciclo: Ciclo; em: string; desligar: number } | null
  pode_trocar: boolean
}
/** M81: o que acontece se trocar (subir cobra a diferença agora; descer muda no fim do ciclo). */
export type PreviaTroca =
  | { direcao: 'igual'; valor: number }
  | { direcao: 'subir'; valor: number; cobra_agora: number | null; /** Asaas (16/12/2026): a diferença é paga numa cobrança à parte (Pix aqui, boleto ou cartão). */ pagar_por?: 'pagina' }
  | { direcao: 'descer'; valor: number; muda_em: string; desligar_quantos: number }

/** Resultado da troca. Asaas (16/12/2026): subir pode ficar esperando a diferença ser paga (pagar). */
export interface ResultadoTroca { direcao: 'subir' | 'descer' | 'igual'; muda_em?: string; aguardando_pagamento?: boolean; pagar?: { valor: number; url: string | null; pix?: { imagem: string; copia: string } } }

export interface PortalApi {
  /** Já existe uma sessão aberta nesta aba? */
  logado(): boolean
  /** Celular: por que o login caiu sozinho da última vez (null se a pessoa saiu ou nunca caiu). */
  ultimaSaida?(): SaidaDoLogin | null
  pedirCodigoLogin(email: string): Promise<Resp>
  entrar(email: string, codigo: string): Promise<Resp>
  eu(): Promise<Resp<{ perfil: PerfilPortal }>>
  /** Perfis no app (13/12/2026): chamada autenticada com o mesmo login (renova sozinha). Os painéis do representante e do
   *  administrador usam isto dentro do app, em vez de um login próprio. */
  postar?<T extends object>(rota: string, corpo?: object): Promise<Resp<T>>
  /** Luiz, 11/12/2026: guarda a cidade de quem ainda não tinha (o servidor nunca troca a que já existe). */
  guardarCidade?(cidade: string, uf: string, pais: string): Promise<Resp<object>>
  conta(): Promise<Resp<{ conta: ContaPortal }>>
  /** Endereço (https) do portal de cobrança do cliente para trocar a forma de pagamento. */
  formaPagamento(): Promise<Resp<{ url: string }>>
  /** Manda o código de 6 dígitos para o e-mail da compra (começo da troca de computador). */
  pedirCodigoTroca(): Promise<Resp<{ enviado_para: string }>>
  /** Desativa o computador atual (não precisa dele) e manda o link de instalação do novo. */
  desativarComputador(codigo: string, computador?: string): Promise<Resp<{ enviado_para: string; proxima_troca_em: string | null }>>
  /** M81: trocar de plano (prévia, troca confirmada e desfazer a descida marcada). */
  previaPlano?(plano: NomePlano, ciclo: Ciclo): Promise<Resp<PreviaTroca>>
  trocarPlano?(plano: NomePlano, ciclo: Ciclo, desligar: string[]): Promise<Resp<ResultadoTroca>>
  desfazerTrocaPlano?(): Promise<Resp>
  /** Arrependimento (7 dias, CDC art. 49): devolve tudo e encerra a licença. */
  cancelarCompra(emailConfirmacao?: string): Promise<Resp<{ estornados: number }>>
  /** Sem fidelidade: para de cobrar; a licença vale até o fim do período pago. */
  cancelarMensalidade(emailConfirmacao?: string): Promise<Resp<{ encerra_em: string }>>
  /** Resumo das obras do dono logado (relay M30). O servidor escopa pelo login; nada de id no corpo. */
  obras(): Promise<Resp<{ obras: ObraStatus[] }>>
  /** Personalização do app pronto do dono logado (M32 b). O servidor acha a licença pelo login; nada de id no corpo. */
  personalizacao(): Promise<Resp<PersonalizacaoLida>>
  salvarPersonalizacao(p: Personalizacao): Promise<Resp<PersonalizacaoLida>>
  /** Computador já liberado e o e-mail não chegou: manda o acesso de novo. */
  reenviarAcesso(): Promise<Resp<{ enviado_para: string }>>
  /** LGPD: exclui a conta de forma definitiva (anonimiza os dados, para a cobrança e apaga o login). Só vale com o servidor confirmando. */
  excluirConta(): Promise<Resp>
  sair(): void
  /** M33: o celular como controle remoto do notebook (estado, pedidos, fotos e as telas do projeto). */
  celular?(assistindo?: string): Promise<Resp<Record<string, unknown>>>
  pedirCelular?(tipo: string, obra_id: string | null, dados: object): Promise<Resp<{ id: string; obra_id: string }>>
  /** M96 partes 7 a 9: escolhas da nuvem atendidas direto pelo servidor. */
  nuvemCelular?(acao: Record<string, unknown>): Promise<Resp<{ ok: true }>>
  fotoCelular?(imagem: string): Promise<Resp<{ id: string }>>
  /** Arquivo trancado (só o notebook abre) que a obra pediu numa parada (04/12/2026). */
  arquivoCelular?(arquivo: { k: string; iv: string; c: string }): Promise<Resp<{ id: string }>>
  /** M41: avisos no celular (Web Push): a chave pública e a assinatura deste celular. */
  chaveAvisos?(): Promise<Resp<{ chave: string }>>
  assinarAvisos?(assinatura: unknown): Promise<Resp<{ ok: boolean }>>
  desligarAvisos?(endpoint: string): Promise<Resp<{ ok: boolean }>>
  verTelas?(token: string): Promise<Resp<{ documento: string }>>
  /** M82: apps prontos pelo celular (a licença vem do login). */
  appsProntos?(): Promise<Resp<Record<string, unknown>>>
  pegarAppPronto?(segmento: string): Promise<Resp<Record<string, unknown>>>
  comprarAppPronto?(segmento: string, contaId: string): Promise<Resp<{ url: string }>>
}

export interface ConfigPortal { api: string; authUrl: string; anonKey: string }

/** Endereços públicos do build (a chave "anon" do Supabase é pública por desenho; quem protege os dados é o RLS e o servidor). */
export function configPortal(): ConfigPortal | null {
  const base = configCompra()
  const url = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.replace(/\/+$/, '')
  const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined
  return base && url && anonKey ? { api: base.api, authUrl: `${url}/auth/v1`, anonKey } : null
}

export const CHAVE_SESSAO = 'atlas.portal.sessao'
const MSG_OFF = 'O portal ainda não está aberto por aqui. Volte daqui a pouco.'
const MSG_REDE = 'Sem conexão com o servidor. Veja a sua internet e tente de novo.'
const MSG_PEDIDO_NAO_FOI = 'A internet do celular caiu e o pedido não foi. Quando ela voltar, toque de novo.'
const ESPERAS_REDE_MS = [1_000, 2_000, 4_000, 8_000, 15_000, 30_000]
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function lerSessao(): string {
  try { return sessionStorage.getItem(CHAVE_SESSAO) ?? '' } catch { return '' }
}
function guardarSessao(t: string) {
  try { if (t) sessionStorage.setItem(CHAVE_SESSAO, t); else sessionStorage.removeItem(CHAVE_SESSAO) } catch { /* sem armazenamento: vale só nesta carga */ }
}

// M52 (Luiz, 25/11/2026: "toda hora desconecta ... precisa sustentar o login"). No app do celular (/app) o login fica guardado no
// aparelho e se renova sozinho: guardamos a chave de renovação do Supabase Auth (refresh token, que troca a cada uso) e pedimos um
// acesso novo antes do de 1 hora vencer, ou quando o servidor responde 401. Só sai com "Sair" ou se a renovação for recusada.
export const CHAVE_SESSAO_LONGA = 'atlas.celular.sessao'
interface SessaoLonga { acesso: string; renovar: string; venceEm: number }
function lerLonga(): SessaoLonga | null {
  try {
    const j = JSON.parse(localStorage.getItem(CHAVE_SESSAO_LONGA) ?? 'null') as Partial<SessaoLonga> | null
    return j && typeof j.acesso === 'string' && typeof j.renovar === 'string' && j.renovar && typeof j.venceEm === 'number' ? { acesso: j.acesso, renovar: j.renovar, venceEm: j.venceEm } : null
  } catch { return null }
}
function guardarLonga(s: SessaoLonga | null) {
  try { if (s) localStorage.setItem(CHAVE_SESSAO_LONGA, JSON.stringify(s)); else localStorage.removeItem(CHAVE_SESSAO_LONGA) } catch { /* sem armazenamento: vale só nesta carga */ }
}
const MARGEM_MS = 2 * 60_000
// Por que o login caiu sozinho (só no celular): guardado no aparelho para a próxima tela de entrar contar. Sem dado da pessoa.
export const CHAVE_SAIDA = 'atlas.celular.saida'
export interface SaidaDoLogin { quando: string; motivo: string }
function lerSaida(): SaidaDoLogin | null {
  try { const j = JSON.parse(localStorage.getItem(CHAVE_SAIDA) ?? 'null') as SaidaDoLogin | null; return j && typeof j.motivo === 'string' && typeof j.quando === 'string' ? j : null } catch { return null }
}
function gravarSaida(motivo: string | null) {
  try { if (motivo) localStorage.setItem(CHAVE_SAIDA, JSON.stringify({ quando: new Date().toISOString(), motivo: motivo.slice(0, 120) })); else localStorage.removeItem(CHAVE_SAIDA) } catch { /* sem armazenamento */ }
}

export function criarPortalApi(cfg: ConfigPortal | null = configPortal(), f: typeof fetch = fetch, opcoes: { lembrar?: boolean; agora?: () => number; esperar?: (ms: number) => Promise<void> } = {}): PortalApi {
  const lembrar = opcoes.lembrar === true
  const agora = opcoes.agora ?? (() => Date.now())
  const esperar = opcoes.esperar ?? ((ms: number) => new Promise<void>((r) => { setTimeout(r, ms) }))
  let longa = lembrar ? lerLonga() : null
  let token = longa ? longa.acesso : lerSessao()
  const guardar = (acesso: string, renovar?: unknown, expiraEm?: unknown) => {
    token = acesso
    if (lembrar && acesso && typeof renovar === 'string' && renovar) {
      longa = { acesso, renovar, venceEm: agora() + (typeof expiraEm === 'number' && expiraEm > 0 ? expiraEm : 3600) * 1000 }
      guardarLonga(longa)
    } else if (!acesso) { longa = null; if (lembrar) guardarLonga(null) }
    if (!lembrar) guardarSessao(acesso)
  }
  /** Troca a chave de renovação por um acesso novo (uma troca por vez). false = recusada: o login acabou de verdade. */
  let renovando: Promise<boolean> | null = null
  const renovar = (): Promise<boolean> => {
    if (!cfg || !longa) return Promise.resolve(false)
    if (renovando) return renovando
    const chave = longa.renovar
    renovando = (async () => {
      try {
        const r = await f(`${cfg.authUrl}/token?grant_type=refresh_token`, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: cfg.anonKey }, body: JSON.stringify({ refresh_token: chave }) })
        const d = (await r.json().catch(() => ({}))) as Record<string, unknown>
        if (r.ok && typeof d.access_token === 'string') { guardar(d.access_token, d.refresh_token, d.expires_in); return true }
        if (r.status === 400 || r.status === 401 || r.status === 403) { if (lembrar) gravarSaida(`renovacao-${r.status} ${String(d.error_code ?? d.code ?? d.msg ?? d.error ?? '')}`.trim()); guardar('') } // recusada: volta para o login
        return false
      } catch { return false } // sem internet: mantém o login e tenta de novo depois
      finally { renovando = null }
    })()
    return renovando
  }
  const auth = async (caminho: string, corpo: object) => {
    const r = await f(`${cfg!.authUrl}${caminho}`, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: cfg!.anonKey }, body: JSON.stringify(corpo) })
    return { r, d: (await r.json().catch(() => ({}))) as Record<string, unknown> }
  }
  /** POST autenticado. 401 = sessão vencida: derruba a sessão local para a tela voltar ao login. */
  const servidor = async <T extends object>(rota: string, corpo: object = {}, limiteMs = 0): Promise<Resp<T>> => {
    if (!cfg || (!token && !longa)) return { ok: false, mensagem: MSG_OFF }
    if (longa && agora() > longa.venceEm - MARGEM_MS) await renovar()
    if (!token) return { ok: false, mensagem: 'Entre de novo na sua conta.' }
    try {
      const chamar = () => f(`${cfg.api}${rota}`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify(corpo), ...(limiteMs ? { signal: AbortSignal.timeout(limiteMs) } : {}) })
      let r = await chamar()
      if (r.status === 401 && longa && await renovar()) r = await chamar() // acesso vencido: renova uma vez e tenta de novo
      const c = (await r.json().catch(() => ({}))) as Record<string, unknown> & { mensagem?: string }
      if (r.status === 401) { if (lembrar && !lerSaida()) gravarSaida(`servidor-401 ${rota}`); guardar(''); return { ok: false, mensagem: c.mensagem ?? 'Entre de novo na sua conta.' } }
      if (!r.ok) return { ok: false, mensagem: c.mensagem ?? semMensagem(r.status) }
      return { ok: true, ...(c as T) }
    } catch { return { ok: false, mensagem: MSG_REDE } }
  }
  /** Luiz (28/12/2026 15h46): a internet do celular oscilou bem no toque em "Construir" e o pedido se perdeu. Sem resposta da rede, tenta de
   *  novo sozinho por cerca de 1 minuto, com a mesma chave: se o pedido já tinha chegado, o servidor não cria outro. */
  const mandarPedido = async (tipo: string, obra_id: string | null, dados: object): Promise<Resp<{ id: string; obra_id: string }>> => {
    const chave = [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('')
    const corpo = { tipo, ...(obra_id ? { obra_id } : {}), dados, chave }
    for (const ms of [...ESPERAS_REDE_MS, 0]) {
      const r = await servidor<{ id: string; obra_id: string }>('/portal/celular/pedido', corpo, 20_000)
      if (r.ok || r.mensagem !== MSG_REDE) return r
      if (ms) await esperar(ms)
    }
    return { ok: false, mensagem: MSG_PEDIDO_NAO_FOI }
  }
  return {
    logado: () => token !== '' || longa !== null,
    postar: (rota, corpo = {}) => servidor(rota, corpo),
    async pedirCodigoLogin(email) {
      const e = email.trim().toLowerCase()
      if (!EMAIL_RE.test(e)) return { ok: false, mensagem: 'Confira o e-mail: ele precisa ter um @ e um final, como .com.br.' }
      if (!cfg) return { ok: false, mensagem: MSG_OFF }
      try {
        // O código sai pelo servidor do Atlas (e-mail do Atlas, só para quem tem licença), não pelo envio padrão do Supabase
        // Auth, que é limitado e não chegava para quem tinha cortesia (Luiz, 24/11/2026). A verificação continua no Auth.
        const r = await f(`${cfg.api}/portal/entrar/codigo`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: e }) })
        if (r.status === 429) return { ok: false, mensagem: 'Você pediu códigos demais. Espere uns minutos e tente de novo.' }
        // Resposta neutra: não revelamos se esse e-mail é de um cliente.
        return r.ok ? { ok: true } : { ok: false, mensagem: semMensagem(r.status) }
      } catch { return { ok: false, mensagem: MSG_REDE } }
    },
    async entrar(email, codigo) {
      const c = codigo.replace(/\s+/g, '')
      if (!/^\d{6,8}$/.test(c)) return { ok: false, mensagem: 'O código tem 6 números. Confira o e-mail que mandamos.' }
      if (!cfg) return { ok: false, mensagem: MSG_OFF }
      try {
        const { r, d } = await auth('/verify', { type: 'email', email: email.trim().toLowerCase(), token: c })
        const t = d.access_token
        if (!r.ok || typeof t !== 'string') return { ok: false, mensagem: 'Código incorreto ou vencido. Peça um novo.' }
        guardar(t, d.refresh_token, d.expires_in)
        if (lembrar) gravarSaida(typeof d.refresh_token === 'string' && d.refresh_token ? null : 'entrou-sem-chave-de-renovacao')
        return { ok: true }
      } catch { return { ok: false, mensagem: MSG_REDE } }
    },
    async eu() {
      const r = await servidor<PerfilPortal>('/portal/eu')
      return r.ok ? { ok: true, perfil: { nome: r.nome ?? '', empresa: r.empresa ?? '', email: r.email ?? '', ...(r.idioma === 'en' ? { idioma: 'en' as const } : {}), ...(r.falta_cidade === true ? { falta_cidade: true as const } : {}) } } : r
    },
    async conta() {
      const r = await servidor<ContaPortal>('/portal/conta')
      if (!r.ok) return r
      const conta: Record<string, unknown> = { ...r }; delete conta.ok
      return { ok: true, conta: conta as unknown as ContaPortal }
    },
    async formaPagamento() {
      const r = await servidor<{ url: string }>('/portal/forma-pagamento')
      return r.ok && !String(r.url).startsWith('https://') ? { ok: false, mensagem: 'O sistema de pagamento devolveu um endereço que o Atlas não reconhece, e por segurança ele não abriu. Tente de novo em alguns minutos; se continuar, use a Ajuda do Atlas.' } : r
    },
    pedirCodigoTroca: () => servidor<{ enviado_para: string }>('/portal/trocar/solicitar-codigo'),
    desativarComputador: (codigo, computador) => servidor<{ enviado_para: string; proxima_troca_em: string | null }>('/portal/trocar/desativar', { codigo: codigo.replace(/\s+/g, ''), ...(computador ? { computador } : {}) }),
    guardarCidade: (cidade, uf, pais) => servidor<object>('/portal/cidade', { cidade, uf, pais }),
    previaPlano: (plano, ciclo) => servidor<PreviaTroca>('/portal/plano/previa', { plano, ciclo }),
    trocarPlano: (plano, ciclo, desligar) => servidor<ResultadoTroca>('/portal/plano/trocar', { plano, ciclo, desligar, confirmar: true }),
    desfazerTrocaPlano: () => servidor('/portal/plano/desfazer'),
    reenviarAcesso: () => servidor<{ enviado_para: string }>('/portal/reenviar-acesso'),
    async obras() {
      const r = await servidor<{ obras: ObraStatus[] }>('/portal/obras')
      return r.ok ? { ok: true, obras: Array.isArray(r.obras) ? r.obras : [] } : r
    },
    async personalizacao() {
      const r = await servidor<PersonalizacaoLida>('/portal/personalizacao')
      return r.ok ? { ok: true, segmento: r.segmento ?? null, personalizacao: r.personalizacao ?? null } : r
    },
    salvarPersonalizacao: (p) => servidor<PersonalizacaoLida>('/portal/personalizacao/salvar', { nome_negocio: p.nome_negocio, logo_url: p.logo_url, cor_principal: p.cor_principal, cor_apoio: p.cor_apoio }),
    cancelarCompra: (e) => servidor<{ estornados: number }>('/portal/compra/cancelar', { confirmar: true, ...(e ? { email_confirmacao: e } : {}) }),
    cancelarMensalidade: (e) => servidor<{ encerra_em: string }>('/portal/mensalidade/cancelar', { confirmar: true, ...(e ? { email_confirmacao: e } : {}) }),
    async excluirConta() {
      const r = await servidor('/portal/conta/excluir', { confirmar: true })
      if (r.ok) guardar('') // a sessão morreu junto com a conta
      return r
    },
    sair() { if (lembrar) gravarSaida(null); guardar('') },
    ultimaSaida: () => (lembrar ? lerSaida() : null),
    celular: (assistindo) => servidor<Record<string, unknown>>('/portal/celular', assistindo ? { assistindo } : {}),
    pedirCelular: mandarPedido,
    nuvemCelular: (acao) => servidor<{ ok: true }>('/portal/celular/nuvem', acao),
    fotoCelular: (imagem) => servidor<{ id: string }>('/portal/celular/referencia', { imagem }),
    arquivoCelular: (arquivo) => servidor<{ id: string }>('/portal/celular/referencia', { arquivo }),
    chaveAvisos: () => servidor<{ chave: string }>('/portal/celular/push/chave'),
    assinarAvisos: (assinatura) => servidor<{ ok: boolean }>('/portal/celular/push/assinar', { assinatura }),
    desligarAvisos: (endpoint) => servidor<{ ok: boolean }>('/portal/celular/push/desligar', { endpoint }),
    verTelas: (t) => servidor<{ documento: string }>('/prototipo/ver', { token: t }),
    appsProntos: () => servidor<Record<string, unknown>>('/portal/apps-prontos'),
    pegarAppPronto: (segmento) => servidor<Record<string, unknown>>('/portal/apps-prontos/pegar', { segmento }),
    comprarAppPronto: (segmento, contaId) => servidor<{ url: string }>('/portal/apps-prontos/comprar', { segmento, conta_id: contaId }),
  }
}
