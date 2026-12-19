// M91 — Painel do representante: cliente da API. O login é o mesmo do Atlas (Supabase Auth, e-mail + senha).
// Quem é representante o servidor decide (o e-mail do login tem de ser o de um representante cadastrado).
// A senha só vai no corpo da chamada de entrar; nunca é guardada nem registrada. O token fica só nesta aba (sessionStorage).
import { linkDeRecuperacaoComErro, tokenDeRecuperacao, validarNovaSenha, MSG_LINK_VENCIDO } from './admin-api'
import { configPortal, type ConfigPortal } from './portal-api'
import type { Atividade, Contato, EtapaNegocio, Negocio, SituacaoContato, TipoAtividade } from './representante-crm'
import type { AgendaRep, ConversaRep, DetalheConversa, HorarioLivre, HorariosRep, JanelaAgenda, PedidoReuniao, PedidoTrava, RespostaTrava } from './representante-agenda'
import { semMensagem } from './sem-mensagem'

export { linkDeRecuperacaoComErro, tokenDeRecuperacao, validarNovaSenha, MSG_LINK_VENCIDO }
export type Resp<T extends object = object> = ({ ok: true } & T) | { ok: false; mensagem: string }
export type SituacaoRep = 'ativo' | 'suspenso' | 'desligado'
export interface MeuResumo {
  nome: string; cidade: string | null; uf: string | null; codigo: string; link: string; situacao: SituacaoRep; desligado_em: string | null; recebe_ate: string | null
  clientes: number; faturou_mes: number; liquido_mes: number; fechou_mes_anterior: number; faixa: number; recebe_mes: number
  /** Quanto falta de faturamento bruto neste mês para o próximo degrau (que vale no mês seguinte). null = já está no mais alto. */
  proxima: { faixa: number; falta: number } | null
}
export type NivelDeUso = 'muito_ativo' | 'ativo' | 'pouco_uso' | 'parado'
export interface MeuCliente {
  nome: string; email: string; cidade: string | null; uf: string | null; plano: 'start' | 'team' | 'master' | null; ciclo: 'mensal' | 'anual' | null; situacao: 'em_dia' | 'atrasada' | 'pausada' | 'cancelada'; pagou_mes: number; rende_mes: number
  /** Carteira (13/12/2026): desde quando é cliente, o último sinal das obras, quantas obras e o nível de uso do Atlas. Ausentes = servidor antigo. */
  desde?: string | null; ultimo_uso?: string | null; obras?: number; uso?: NivelDeUso
}
import type { ModeloMensagem } from './representante-modelos'
export type Anotacao = Atividade & { contato_id: string; contato_nome: string | null; contato_empresa: string | null }
export interface MetasRep { receita: number | null; clientes: number | null; reunioes: number | null }
export interface MeuMes { mes: string; faturou: number; liquido: number; faixa: number; valor: number; fechado: boolean; /** Quantos clientes pagaram no mês (Análises). */ pagantes?: number }
export interface PainelDoRepresentante { representante: MeuResumo; clientes: MeuCliente[]; recebimentos: MeuMes[]; faixas?: Array<{ piso: number; faixa: number }>; metas?: MetasRep; modelos?: ModeloMensagem[] | null }

export interface RepresentanteApi {
  logado(): boolean
  entrar(email: string, senha: string): Promise<Resp>
  /** Pede o e-mail de criar/trocar a senha. Resposta neutra: nunca revela se o e-mail é de representante. */
  recuperarSenha(email: string): Promise<Resp>
  definirNovaSenha(token: string, senha: string): Promise<Resp>
  eu(): Promise<Resp<{ nome: string; email: string; situacao: SituacaoRep; idioma?: 'pt' | 'en'; fuso?: string | null }>>
  /** M157: guarda no cadastro o idioma escolhido no painel e o fuso do aparelho (para os e-mails). */
  salvarIdioma(idioma: 'pt' | 'en', fuso: string): Promise<Resp<{ ok: true }>>
  painel(): Promise<Resp<PainelDoRepresentante>>
  /** Metas do mês (13/12/2026). Vazio apaga aquela meta. */
  salvarMetas(m: MetasRep): Promise<Resp<{ metas: MetasRep }>>
  /** Análises (13/12/2026): as reuniões de cada mês, nos últimos 24 meses. */
  analises(): Promise<Resp<{ reunioes: Array<{ mes: string; quantas: number }> }>>
  /** Modelos de mensagem (13/12/2026): a lista toda de uma vez. */
  salvarModelos(m: ModeloMensagem[]): Promise<Resp<{ modelos: ModeloMensagem[] }>>
  // ── CRM (M91 parte 2): contatos, quadro de negócios e histórico. Tudo só de quem está logado. ──
  crm(): Promise<Resp<{ contatos: Contato[]; negocios: Negocio[] }>>
  salvarContato(c: DadosContato): Promise<Resp<{ contato: Contato }>>
  apagarContato(id: string): Promise<Resp>
  historico(contatoId: string): Promise<Resp<{ atividades: Atividade[] }>>
  /** Anotações em cartões (13/12/2026): as mais novas de todos os contatos dele. */
  anotacoes(): Promise<Resp<{ atividades: Anotacao[] }>>
  /** Luiz, 13/12/2026 (17h12): anotação resolvida vai para "Arquivadas" (true) ou volta (false). */
  arquivarAnotacao(id: string, arquivar: boolean): Promise<Resp<{ atividade: Atividade }>>
  criarAtividade(a: { contato_id: string; tipo: TipoAtividade; descricao: string; ocorreu_em?: string }): Promise<Resp<{ atividade: Atividade }>>
  salvarNegocio(n: DadosNegocio): Promise<Resp<{ negocio: Negocio }>>
  /** Arrastar e soltar (ou "Mover"): só a etapa e a posição do cartão. */
  moverNegocio(id: string, etapa: EtapaNegocio, posicao: number): Promise<Resp<{ negocio: Negocio }>>
  apagarNegocio(id: string): Promise<Resp>
  // ── Agenda (M92): só de quem está logado. ──
  /** Sem argumento: esta semana. Com uma data: a semana dela. Com { de, dias }: um dia, a semana ou o mês. */
  agenda(janela?: string | JanelaAgenda): Promise<Resp<AgendaRep>>
  salvarHorarios(h: HorariosRep): Promise<Resp<{ horarios: HorariosRep }>>
  salvarSala(sala: string): Promise<Resp<{ sala_video: string | null }>>
  disponivel(ligado: boolean): Promise<Resp<{ disponivel_ate: string | null }>>
  travar(p: PedidoTrava): Promise<Resp<RespostaTrava>>
  destravar(id: string): Promise<Resp>
  marcar(p: PedidoReuniao): Promise<Resp<{ conversa: ConversaRep; mensagem_whatsapp: string }>>
  conversa(id: string): Promise<Resp<DetalheConversa>>
  naoConsigo(id: string): Promise<Resp<{ para: string | null }>>
  trocarHorario(id: string, inicio: string): Promise<Resp<{ conversa: ConversaRep }>>
  livres(): Promise<Resp<{ livres: HorarioLivre[] }>>
  sair(): void
}
export interface DadosContato { id?: string; nome: string; email?: string; telefone?: string; empresa?: string; cargo?: string; cidade?: string; uf?: string; situacao?: SituacaoContato }
export interface DadosNegocio { id?: string; titulo: string; valor: number | string; etapa?: EtapaNegocio; prazo?: string | null; contato_id?: string | null }

export const CHAVE_SESSAO_REPRESENTANTE = 'atlas.representante.sessao'
export const MSG_SENHA_ENVIADA = 'Se esse e-mail for de um representante, enviamos um link para você criar a sua senha. Olhe a sua caixa de entrada (e o spam).'
const MSG_OFF = 'O painel ainda não está aberto por aqui.'
const MSG_REDE = 'Sem conexão com o servidor. Veja a sua internet e tente de novo.'
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** Marca, neste aparelho, que o representante pediu o link de criar a senha. Se o link do e-mail cair na página inicial
 *  (o Supabase faz isso quando o endereço de volta não está na lista dele), o site sabe mandar para o painel certo. */
const CHAVE_SENHA_PEDIDA = 'atlas.representante.senha-pedida'
const marcarPedidoDeSenha = () => { try { localStorage.setItem(CHAVE_SENHA_PEDIDA, String(Date.now())) } catch { /* sem armazenamento: vale o endereço de volta */ } }
export function pediuSenhaHaPouco(agora = Date.now()): boolean {
  try { const t = Number(localStorage.getItem(CHAVE_SENHA_PEDIDA)); return Number.isFinite(t) && t > 0 && agora - t < 24 * 3600_000 } catch { return false }
}

const ler = () => { try { return sessionStorage.getItem(CHAVE_SESSAO_REPRESENTANTE) ?? '' } catch { return '' } }
const guardar = (t: string) => { try { if (t) sessionStorage.setItem(CHAVE_SESSAO_REPRESENTANTE, t); else sessionStorage.removeItem(CHAVE_SESSAO_REPRESENTANTE) } catch { /* vale só nesta carga */ } }

/** Dentro do aplicativo (perfis, 13/12/2026): as chamadas vão pelo login do app (`via`); sem login próprio. */
export interface PeloApp { via: <T extends object>(rota: string, corpo?: object) => Promise<Resp<T>>; como?: string }

export function criarRepresentanteApi(cfg: ConfigPortal | null = configPortal(), f: typeof fetch = fetch, peloApp?: PeloApp): RepresentanteApi {
  let token = peloApp ? 'app' : ler()
  const auth = async (caminho: string, corpo: object) => {
    const r = await f(`${cfg!.authUrl}${caminho}`, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: cfg!.anonKey }, body: JSON.stringify(corpo) })
    return { r, d: (await r.json().catch(() => ({}))) as Record<string, unknown> }
  }
  /** POST autenticado. 401/403 derrubam a sessão local: quem não é representante não fica com token guardado. */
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
        const { r, d } = await auth('/token?grant_type=password', { email: e, password: senha })
        if (r.status === 429) return { ok: false, mensagem: 'Tentativas demais. Espere uns minutos e tente de novo.' }
        const t = d.access_token
        if (!r.ok || typeof t !== 'string') return { ok: false, mensagem: 'E-mail ou senha incorretos. Se é o seu primeiro acesso, toque em “Criar ou trocar a minha senha”.' }
        token = t
        guardar(t)
        return { ok: true }
      } catch { return { ok: false, mensagem: MSG_REDE } }
    },
    async recuperarSenha(email) {
      const e = email.trim().toLowerCase()
      if (!EMAIL_RE.test(e)) return { ok: false, mensagem: 'Escreva o seu e-mail no campo acima e toque de novo em “Criar ou trocar a minha senha”.' }
      if (!cfg) return { ok: false, mensagem: MSG_OFF }
      try {
        const volta = encodeURIComponent(`${globalThis.location?.origin ?? ''}/representante`)
        const { r } = await auth(`/recover?redirect_to=${volta}`, { email: e })
        if (r.status === 429) return { ok: false, mensagem: 'Pedidos demais. Espere uns minutos e tente de novo.' }
        marcarPedidoDeSenha()
        return { ok: true } // resposta neutra: não revela se o e-mail existe nem se é de representante
      } catch { return { ok: false, mensagem: MSG_REDE } }
    },
    async definirNovaSenha(tokenRecuperacao, senha) {
      const falha = validarNovaSenha(senha, senha)
      if (falha) return { ok: false, mensagem: falha }
      if (!cfg) return { ok: false, mensagem: MSG_OFF }
      try {
        const r = await f(`${cfg.authUrl}/user`, { method: 'PUT', headers: { 'Content-Type': 'application/json', apikey: cfg.anonKey, Authorization: `Bearer ${tokenRecuperacao}` }, body: JSON.stringify({ password: senha }) })
        if (r.status === 401 || r.status === 403) return { ok: false, mensagem: MSG_LINK_VENCIDO }
        if (r.status === 422) return { ok: false, mensagem: 'Essa senha não foi aceita. Escolha uma diferente da anterior e mais difícil de adivinhar.' }
        if (!r.ok) return { ok: false, mensagem: semMensagem(r.status) }
        return { ok: true }
      } catch { return { ok: false, mensagem: MSG_REDE } }
    },
    eu: () => servidor<{ nome: string; email: string; situacao: SituacaoRep; idioma?: 'pt' | 'en'; fuso?: string | null }>('/representante/eu'),
    salvarIdioma: (idioma, fuso) => servidor<{ ok: true }>('/representante/idioma', { idioma, fuso }),
    salvarMetas: (m) => servidor<{ metas: MetasRep }>('/representante/metas', m),
    analises: async () => {
      const r = await servidor<{ reunioes?: Array<{ mes: string; quantas: number }> }>('/representante/analises')
      if (!r.ok) return r
      return { ok: true, reunioes: Array.isArray(r.reunioes) ? r.reunioes : [] } // servidor antigo: sem reuniões
    },
    salvarModelos: (modelos) => servidor<{ modelos: ModeloMensagem[] }>('/representante/modelos', { modelos }),
    async painel() {
      const r = await servidor<Partial<PainelDoRepresentante>>('/representante/painel')
      if (!r.ok) return r
      if (!r.representante || !Array.isArray(r.clientes) || !Array.isArray(r.recebimentos)) return { ok: false, mensagem: 'O seu painel ainda está sendo ligado no servidor. Tente de novo em alguns minutos.' }
      return { ok: true, representante: r.representante, clientes: r.clientes, recebimentos: r.recebimentos, faixas: r.faixas, metas: r.metas, modelos: r.modelos }
    },
    async crm() {
      const r = await servidor<{ contatos?: Contato[]; negocios?: Negocio[] }>('/representante/crm')
      if (!r.ok) return r
      if (!Array.isArray(r.contatos) || !Array.isArray(r.negocios)) return { ok: false, mensagem: 'Os seus contatos e negócios ainda estão sendo ligados no servidor. Tente de novo em alguns minutos.' }
      return { ok: true, contatos: r.contatos, negocios: r.negocios }
    },
    salvarContato: (c) => servidor<{ contato: Contato }>('/representante/crm/contato/salvar', c),
    apagarContato: (id) => servidor('/representante/crm/contato/apagar', { id }),
    historico: (id) => servidor<{ atividades: Atividade[] }>('/representante/crm/contato/historico', { id }),
    arquivarAnotacao: (id, arquivar) => servidor<{ atividade: Atividade }>('/representante/crm/atividade/arquivar', { id, arquivar }),
    criarAtividade: (a) => servidor<{ atividade: Atividade }>('/representante/crm/atividade/criar', a),
    anotacoes: () => servidor<{ atividades: Anotacao[] }>('/representante/crm/atividades', {}),
    salvarNegocio: (n) => servidor<{ negocio: Negocio }>('/representante/crm/negocio/salvar', n),
    moverNegocio: (id, etapa, posicao) => servidor<{ negocio: Negocio }>('/representante/crm/negocio/mover', { id, etapa, posicao }),
    apagarNegocio: (id) => servidor('/representante/crm/negocio/apagar', { id }),
    async agenda(janela) {
      const r = await servidor<Partial<AgendaRep>>('/representante/agenda', typeof janela === 'string' ? { semana: janela } : janela ? { de: janela.de, dias: janela.dias } : {})
      if (!r.ok) return r
      if (!r.horarios || !r.semana || !Array.isArray(r.proximas) || !Array.isArray(r.travas)) return { ok: false, mensagem: 'A sua agenda ainda está sendo ligada no servidor. Tente de novo em alguns minutos.' }
      return r as Resp<AgendaRep>
    },
    salvarHorarios: (h) => servidor<{ horarios: HorariosRep }>('/representante/agenda/horarios', h),
    salvarSala: (sala) => servidor<{ sala_video: string | null }>('/representante/agenda/sala', { sala }),
    disponivel: (ligado) => servidor<{ disponivel_ate: string | null }>('/representante/agenda/disponivel', { ligado }),
    travar: (p) => servidor<RespostaTrava>('/representante/agenda/travar', p) as Promise<Resp<RespostaTrava>>,
    destravar: (id) => servidor('/representante/agenda/destravar', { id }),
    marcar: (p) => servidor<{ conversa: ConversaRep; mensagem_whatsapp: string }>('/representante/agenda/marcar', p) as Promise<Resp<{ conversa: ConversaRep; mensagem_whatsapp: string }>>,
    conversa: (id) => servidor<DetalheConversa>('/representante/agenda/conversa', { id }),
    naoConsigo: (id) => servidor<{ para: string | null }>('/representante/agenda/nao-consigo', { id }),
    trocarHorario: (id, inicio) => servidor<{ conversa: ConversaRep }>('/representante/agenda/trocar', { id, inicio }),
    livres: () => servidor<{ livres: HorarioLivre[] }>('/representante/agenda/livres'),
    sair() { token = ''; guardar('') },
  }
}
