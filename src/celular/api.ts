// M33 — o que o app do celular precisa do servidor do Atlas. Quem trabalha é sempre o notebook do cliente; aqui só se lê o estado
// e se deixam pedidos. O servidor decide o dono pelo login do Portal. Sem resposta válida, nada é inventado.
import type { AcaoCaminho } from '../app/caminho-obra'
import type { PortalApi, PreviaTroca } from '../web/portal-api'
import type { ObraStatus } from '../web/obras-status'
import { criarPrototipoFixture, montarNavegavel } from '../app/ponte-prototipo'
import { ESTILOS_EXEMPLO } from '../app/ponte-estilo'
import { criarTestarFixture, type PonteTestar } from '../app/ponte-testar'
import type { EstadoRevisao } from '../app/ponte-revisao'
import { lerPercebeu } from '../app/sucesso/ponte-sucesso'
import { ID_NOTEBOOK, type JeitosDaObra, type MomentoCelular, type NotebookCelular, type TipoPedido, type VisorTelas } from '../app/celular-remoto'
import { lerChavePublica } from '../app/cifra-celular'
import type { ResultadoChave, ServicoFora } from '../app/ponte-posobra'
import { criarAppsProntosFixture, type PonteAppsProntos, type SegmentoApp, type SituacaoApps } from '../app/apps-prontos'
import { configCompra, iniciarCompra } from '../web/compra'
import type { PontePlanoCelular } from './PlanoCelular'
import type { TravaObra } from '../app/travas'
import type { Idioma } from '../i18n/idioma'
export type { TipoPedido }
import type { Faltou } from '../app/ponte-ideia'
import { lerResumoTeste, montarResumoTeste, type ResumoTesteCelular } from '../app/teste-celular'

/** Serviços de fora vindos do computador (dado de fora): só textos curtos, números e ids conhecidos. */
function lerServicos(v: unknown): ServicoFora[] {
  const t = (x: unknown, max: number) => (typeof x === 'string' ? x.slice(0, max) : '')
  return (Array.isArray(v) ? v : []).slice(0, 6).flatMap((x: Record<string, unknown> | null) => {
    if (!x || typeof x !== 'object' || typeof x.id !== 'string' || !/^[a-z]{2,20}$/.test(x.id) || !t(x.nome, 60)) return []
    const c = x.custo as { reais?: unknown; premissa?: unknown } | null | undefined
    const te = x.teste as { resultado?: unknown; em?: unknown } | undefined
    const https = (u: unknown) => (typeof u === 'string' && /^https:\/\/[a-z0-9.-]+(\/[\w./-]*)?$/i.test(u) ? u.slice(0, 200) : '')
    return [{ id: x.id, nome: t(x.nome, 60), curto: t(x.curto, 60), para: t(x.para, 120), custo: c && typeof c.reais === 'number' && Number.isFinite(c.reais) ? { reais: Math.max(0, Math.round(c.reais)), premissa: t(c.premissa, 80) } : null, aParte: t(x.aParte, 200), site: https(x.site),
      ...(t(x.comeca, 12) ? { comeca: t(x.comeca, 12) } : {}), ...(https(x.saldo) ? { saldo: https(x.saldo) } : {}), ...(https(x.criar) ? { criar: https(x.criar) } : {}),
      situacao: x.situacao === 'tem' || x.situacao === 'nao-sei' ? x.situacao : 'falta', ...(te && typeof te.resultado === 'string' ? { teste: { resultado: t(te.resultado, 20) as ResultadoChave, fim: '', em: t(te.em, 40) } } : {}) }]
  })
}

export type FaseProjeto = 'na_fila' | 'perguntas' | 'visual_no_computador' | 'desenhando' | 'telas_prontas' | 'ajustando' | 'pensando_nomes' | 'nomes_prontos' | 'pronto_para_construir' | 'construindo' | 'erro' | 'jeitos'

export interface Projeto {
  obra_id: string
  nome: string
  fase: FaseProjeto
  progresso: { feitas: number; total: number; atual: string; telas: Array<{ nome: string; pronta: boolean }> }
  nomes: Array<{ nome: string; porque: string }>
  /** Luiz (14/12/2026): na fase 'perguntas', o que faltou decidir. */
  perguntas?: Faltou[]
  /** M154: na fase 'jeitos', as frases dos 10 jeitos na ideia do cliente, o tema e as cores. */
  jeitos?: JeitosDaObra
  mensagem: string
  telas_token: string | null
  atualizado_em: string
}
export interface PedidoResumo { id: string; tipo: TipoPedido; obra_id: string; estado: 'pendente' | 'entregue' | 'feito' | 'erro'; mensagem: string; criado_em: string; /** Mudança (10/12/2026) ou ideia nova (21/12/2026) esperando o notebook. */ texto?: string; /** Os nomes dos arquivos que foram junto (27/12/2026). */ arquivos?: string[]; /** Chave trancada esperando o computador: de qual conta (26/12/2026). */ conta?: string }
/** M96: quem está com a obra agora (computador do dono, nuvem do GitHub dele ou ninguém). */
export interface LugarDaObra {
  com: 'computador' | 'nuvem' | null; desde: string | null
  /** Partes 6 a 9: a nuvem devolvendo ao computador, minutos do GitHub, a escolha do dono, o código aberto e o "só com o computador". */
  devolvendo?: boolean
  minutos?: { total: number; sobrando: number; renova: string | null; estimado: boolean }
  escolha?: 'esperar-computador' | 'esperar-renovar' | 'comprar'
  aberto?: { ate?: string; conferindo?: boolean; bloqueado?: boolean }
  pausada?: boolean
}
export interface EstadoCelular {
  computador: { ligado: boolean; visto_em: string | null; ocupado: string | null }
  /** M96: por id da obra, só as obras com a nuvem ligada. */
  nuvem?: Record<string, LugarDaObra>
  projetos: Projeto[]
  pedidos: PedidoResumo[]
  /** Testar a ideia: o resumo que o notebook publicou de cada obra (por id da obra). */
  testes: Record<string, ResumoTesteCelular>
  /** Destravar pelo celular: o momento de cada obra (o mesmo do painel do notebook), por id da obra. */
  momentos: Record<string, MomentoCelular>
  /** Tudo pelo celular: contas do notebook, login em andamento, chave pública para cifrar e a tampa (null = notebook antigo). */
  notebook?: NotebookCelular | null
  /** Luiz, 11/12/2026: as últimas ações de cada obra, ao vivo (por id da obra). */
  atividades?: Record<string, AtividadeObra>
  /** Luiz, 16/12/2026: o protótipo de cada obra para abrir a qualquer hora (por id da obra: o token das telas). */
  prototipos?: Record<string, string>
}
export interface LinhaAtividadeCelular { t: string; ic: string; txt: string; arq?: string }
export interface AtividadeObra { linhas: LinhaAtividadeCelular[]; em: string }
const ICONES_ATIVIDADE = ['escrever', 'ler', 'procurar', 'testar', 'guardar', 'enviar', 'equipe', 'organizar', 'publicar', 'trabalhar']
/** Os protótipos das obras: só id de obra e token com o formato certo passam. */
export function lerPrototipos(v: unknown): Record<string, string> {
  if (!Array.isArray(v)) return {}
  return Object.fromEntries(v.slice(0, 60).flatMap((p) => {
    const o = p && typeof p === 'object' ? (p as { obra_id?: unknown; token?: unknown }) : null
    return o && typeof o.obra_id === 'string' && /^[\w.-]{1,64}$/.test(o.obra_id) && typeof o.token === 'string' && /^[A-Za-z0-9_-]{40,64}$/.test(o.token) ? [[o.obra_id, o.token] as const] : []
  }))
}
export function lerAtividades(v: unknown): Record<string, AtividadeObra> {
  if (!Array.isArray(v)) return {}
  const txt = (x: unknown, max: number) => typeof x === 'string' && x.length > 0 && x.length <= max
  return Object.fromEntries(v.slice(0, 20).flatMap((a) => {
    if (!a || typeof a !== 'object') return []
    const o = a as Record<string, unknown>
    if (!txt(o.obra_id, 64) || !txt(o.em, 40) || !Array.isArray(o.linhas)) return []
    const linhas = o.linhas.slice(0, 8).flatMap((l) => {
      const x = (l ?? {}) as Record<string, unknown>
      if (!txt(x.t, 40) || !ICONES_ATIVIDADE.includes(String(x.ic)) || !txt(x.txt, 100) || (x.arq !== undefined && !txt(x.arq, 120))) return []
      return [{ t: String(x.t), ic: String(x.ic), txt: String(x.txt), ...(x.arq !== undefined ? { arq: String(x.arq) } : {}) }]
    })
    return [[String(o.obra_id), { linhas, em: String(o.em) }]]
  }))
}
export interface Visual { modo: 'prints' | 'marca' | 'sugere'; observacao: string; cores: string[]; referencias: string[] }

export interface ApiCelular {
  logado(): boolean
  /** Por que o login caiu sozinho da última vez (diagnóstico; null se não caiu). */
  ultimaSaida?(): { quando: string; motivo: string } | null
  pedirCodigo(email: string): Promise<void>
  entrar(email: string, codigo: string): Promise<void>
  sair(): void
  nome(): Promise<string>
  /** Luiz, 11/12/2026: o cliente ainda não disse a cidade (pergunta ao entrar). */
  faltaCidade?(): Promise<boolean>
  guardarCidade?(cidade: string, uf: string, pais: string): Promise<void>
  /** M31: o idioma da licença (inglês = o app do celular em inglês). Ausente = português. */
  idioma?(): Promise<Idioma>
  /** `assistindo`: a obra aberta na tela (o notebook manda a atividade ao vivo só nessa hora). */
  estado(assistindo?: string): Promise<EstadoCelular>
  obras(): Promise<ObraStatus[]>
  pedir(tipo: TipoPedido, obraId: string | null, dados: object): Promise<{ id: string; obra_id: string }>
  foto(dataUrl: string): Promise<string>
  /** Sobe um arquivo já trancado para o notebook (planilha, PDF que a obra pediu) e devolve o id dele. */
  arquivo?(cifra: { k: string; iv: string; c: string }): Promise<string>
  /** O documento navegável (já protegido: sem script) das telas do projeto. */
  telas(token: string): Promise<string>
  /** M82: apps prontos (ver, pegar o incluso, comprar). Montar como obra é o pedido 'app_pronto' ao notebook. Ausente = não oferece. */
  appsProntos?: PonteAppsProntos
  /** M96 partes 7 a 9: escolha dos minutos, abrir/fechar o código e o jeito de trabalhar (o servidor atende; sem esperar o computador). */
  nuvem?(acao: Record<string, unknown>): Promise<void>
  /** M41: avisos neste celular (cota voltou, obra parou, obra pronta). Ausente = não oferece. */
  avisos?: { chave(): Promise<string>; assinar(assinatura: unknown): Promise<void>; desligar?(endpoint: string): Promise<void> }
  /** Luiz, 08/12/2026: "Plano e computadores" dentro do app (subir, descer, pagamentos, assinar no teste grátis). Ausente = abre o site. */
  plano?: PontePlanoCelular
}

const falha = (r: { ok: false; mensagem: string }) => new Error(r.mensagem)
const FASES: FaseProjeto[] = ['na_fila', 'perguntas', 'visual_no_computador', 'desenhando', 'telas_prontas', 'ajustando', 'pensando_nomes', 'nomes_prontos', 'pronto_para_construir', 'construindo', 'erro', 'jeitos']

/** Confere a resposta do servidor: o que não tem o formato esperado é descartado. */
export function lerEstado(d: Record<string, unknown>): EstadoCelular {
  const c = (d.computador ?? {}) as Record<string, unknown>
  const projetos = (Array.isArray(d.projetos) ? d.projetos : []).filter((p): p is Projeto => !!p && typeof p === 'object' && typeof (p as Projeto).obra_id === 'string' && FASES.includes((p as Projeto).fase))
  const pedidos = (Array.isArray(d.pedidos) ? d.pedidos : []).filter((p): p is PedidoResumo => !!p && typeof p === 'object' && typeof (p as PedidoResumo).id === 'string')
  return {
    computador: { ligado: c.ligado === true, visto_em: typeof c.visto_em === 'string' ? c.visto_em : null, ocupado: typeof c.ocupado === 'string' ? c.ocupado : null },
    projetos, pedidos,
    momentos: Object.fromEntries((Array.isArray(d.momentos) ? d.momentos : []).flatMap((x) => { const m = lerMomento(x); return m ? [m] : [] })),
    atividades: lerAtividades(d.atividades),
    prototipos: lerPrototipos(d.prototipos),
    notebook: comChaves(lerNotebook((Array.isArray(d.momentos) ? d.momentos : []).find((x) => x && typeof x === 'object' && (x as { obra_id?: unknown }).obra_id === ID_NOTEBOOK)), pedidos),
    testes: Object.fromEntries((Array.isArray(d.testes) ? d.testes : []).flatMap((t) => { const id = t && typeof t === 'object' ? (t as { obra_id?: unknown }).obra_id : null; const r = lerResumoTeste(t); return typeof id === 'string' && r ? [[id, r]] : [] })),
    nuvem: Object.fromEntries((Array.isArray(d.nuvem) ? d.nuvem : []).flatMap((x) => {
      if (!x || typeof x !== 'object' || typeof (x as { obra_id?: unknown }).obra_id !== 'string') return []
      const o = x as Record<string, unknown> & { obra_id: string }
      const com = o.com === 'nuvem' || o.com === 'computador' ? o.com : null
      const l: LugarDaObra = { com, desde: com && typeof o.desde === 'string' ? o.desde : null }
      if (o.devolvendo === true) l.devolvendo = true
      const m = o.minutos && typeof o.minutos === 'object' ? o.minutos as Record<string, unknown> : null
      const n = (v: unknown) => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 1_000_000
      if (m && n(m.total) && n(m.sobrando)) l.minutos = { total: m.total as number, sobrando: m.sobrando as number, renova: typeof m.renova === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(m.renova) ? m.renova : null, estimado: m.estimado === true }
      if (o.escolha === 'esperar-computador' || o.escolha === 'esperar-renovar' || o.escolha === 'comprar') l.escolha = o.escolha
      const a = o.aberto && typeof o.aberto === 'object' ? o.aberto as Record<string, unknown> : null
      if (a && typeof a.ate === 'string' && /^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/.test(a.ate)) l.aberto = { ate: a.ate }
      else if (a && a.conferindo === true) l.aberto = { conferindo: true }
      else if (a && a.bloqueado === true) l.aberto = { bloqueado: true }
      if (o.pausada === true) l.pausada = true
      return [[o.obra_id, l]]
    })),
  }
}

/** Só abre páginas de pagamento da Stripe (nunca um endereço qualquer vindo da resposta). */
// Asaas (16/12/2026): a fatura do Asaas também é página de pagamento oficial.
const STRIPE = /^https:\/\/((checkout|billing)\.stripe\.com|www\.asaas\.com)\//
function urlStripe(u: unknown): string {
  if (typeof u !== 'string' || !STRIPE.test(u)) throw new Error('Não consegui abrir a página de pagamento. Tente de novo em instantes.')
  return u
}

function pontePlanoDoPortal(portal: PortalApi): PontePlanoCelular {
  return {
    async conta() { const r = await portal.conta(); if (!r.ok) throw falha(r); return r.conta },
    async previa(plano, ciclo) { const r = await portal.previaPlano!(plano, ciclo); if (!r.ok) throw falha(r); return r as unknown as PreviaTroca },
    async trocar(plano, ciclo, desligar) {
      const r = await portal.trocarPlano!(plano, ciclo, desligar)
      if (!r.ok) throw falha(r)
      return { direcao: r.direcao, ...(r.muda_em ? { muda_em: r.muda_em } : {}), ...(r.aguardando_pagamento && r.pagar ? { aguardando_pagamento: true, pagar: { ...r.pagar, url: r.pagar.url ? urlStripe(r.pagar.url) : null } } : {}) }
    },
    async desfazer() { const r = await portal.desfazerTrocaPlano!(); if (!r.ok) throw falha(r) },
    async formaPagamento() { const r = await portal.formaPagamento(); if (!r.ok) throw falha(r); return urlStripe(r.url) },
    async assinar(p) {
      const eu = await portal.eu()
      if (!eu.ok) throw falha(eu)
      const r = await iniciarCompra(eu.perfil.email, configCompra(), fetch, p.versaoTermos, 1, undefined, 'app', undefined, p.documento, { plano: p.plano, ciclo: p.ciclo, forma: p.forma })
      if (!r.ok) throw new Error(r.mensagem)
      return { url: urlStripe(r.url), ...(r.pix ? { pix: r.pix } : {}) }
    },
  }
}

export function criarApiCelularPortal(portal: PortalApi): ApiCelular {
  return {
    logado: () => portal.logado(),
    ultimaSaida: () => portal.ultimaSaida?.() ?? null,
    async pedirCodigo(email) { const r = await portal.pedirCodigoLogin(email); if (!r.ok) throw falha(r) },
    async entrar(email, codigo) { const r = await portal.entrar(email, codigo); if (!r.ok) throw falha(r) },
    sair: () => portal.sair(),
    async nome() { const r = await portal.eu(); return r.ok ? r.perfil.nome : '' },
    async faltaCidade() { const r = await portal.eu(); return r.ok && r.perfil.falta_cidade === true },
    async guardarCidade(cidade, uf, pais) { if (!portal.guardarCidade) throw new Error('Atualize o app para responder.'); const r = await portal.guardarCidade(cidade, uf, pais); if (!r.ok) throw falha(r) },
    async idioma() { const r = await portal.eu(); return r.ok && r.perfil.idioma === 'en' ? 'en' : 'pt' },
    async estado(assistindo) {
      if (!portal.celular) throw new Error('O Atlas no celular ainda não está disponível.')
      const r = await portal.celular(assistindo)
      if (!r.ok) throw falha(r)
      return lerEstado(r)
    },
    async obras() { const r = await portal.obras(); if (!r.ok) throw falha(r); return r.obras },
    async pedir(tipo, obraId, dados) {
      const r = await portal.pedirCelular!(tipo, obraId, dados)
      if (!r.ok) throw falha(r)
      return { id: r.id, obra_id: r.obra_id }
    },
    async foto(dataUrl) { const r = await portal.fotoCelular!(dataUrl); if (!r.ok) throw falha(r); return r.id },
    ...(portal.nuvemCelular ? { async nuvem(acao: Record<string, unknown>) { const r = await portal.nuvemCelular!(acao); if (!r.ok) throw falha(r) } } : {}),
    ...(portal.arquivoCelular ? { async arquivo(cifra: { k: string; iv: string; c: string }) { const r = await portal.arquivoCelular!(cifra); if (!r.ok) throw falha(r); return r.id } } : {}),
    ...(portal.chaveAvisos && portal.assinarAvisos ? {
      avisos: {
        async chave() { const r = await portal.chaveAvisos!(); if (!r.ok) throw falha(r); return r.chave },
        async assinar(a: unknown) { const r = await portal.assinarAvisos!(a); if (!r.ok) throw falha(r) },
        async desligar(endpoint: string) { if (!portal.desligarAvisos) return; const r = await portal.desligarAvisos(endpoint); if (!r.ok) throw falha(r) },
      },
    } : {}),
    ...(portal.previaPlano && portal.trocarPlano && portal.desfazerTrocaPlano ? { plano: pontePlanoDoPortal(portal) } : {}),
    ...(portal.appsProntos ? {
      appsProntos: {
        async situacao() { const r = await portal.appsProntos!(); if (!r.ok) throw falha(r); return r as unknown as SituacaoApps },
        async pegar(seg: SegmentoApp) { const r = await portal.pegarAppPronto!(seg); if (!r.ok) throw falha(r); return r as unknown as SituacaoApps },
        async comprar(seg: SegmentoApp) {
          const r = await portal.comprarAppPronto!(seg, configCompra()?.contaId ?? '')
          if (!r.ok) throw falha(r)
          if (typeof r.url !== 'string' || !/^https:\/\/checkout\.stripe\.com\//.test(r.url)) throw new Error('Não consegui abrir a página de pagamento. Tente de novo em instantes.')
          return r.url
        },
      },
    } : {}),
    async telas(token) {
      const r = await portal.verTelas!(token)
      if (!r.ok) throw falha(r)
      if (typeof r.documento !== 'string' || !r.documento.startsWith('<!doctype html><meta http-equiv="Content-Security-Policy" content="default-src \'none\'')) throw new Error('Essas telas não abriram.')
      return r.documento
    },
  }
}

// ── Fixture: um "notebook" de mentira que anda sozinho a cada leitura do estado (demonstração e testes) ──

export interface ApiCelularFixture extends ApiCelular {
  readonly pedidos: Array<{ tipo: TipoPedido; obra_id: string; dados: object }>
  readonly arquivosEnviados: Array<{ k: string; iv: string; c: string }>
  readonly acoesNuvem: Array<Record<string, unknown>>
  /** Simula o dono escolhendo o visual no computador (18/12/2026): a obra passa a desenhar e as telas ficam prontas. */
  computadorEscolheuVisual(obraId?: string): void
  /** As obras que a tela disse estar olhando (atividade ao vivo). */
  readonly assistindo: string[]
  /** A cidade que o celular guardou (Luiz, 11/12/2026). */
  cidadeGuardada: { cidade: string; uf: string; pais: string } | null
  desligar(): void
  /** Testes: o notebook responde erro, com esta mensagem, aos pedidos deste tipo. */
  falharPedido(tipo: TipoPedido, mensagem: string): void
}

export function criarApiCelularFixture(opcoes: { logado?: boolean; ligado?: boolean; travada?: boolean; notebook?: NotebookCelular | null; momentos?: Record<string, MomentoCelular>; projetoComErro?: boolean; projetoPronto?: boolean; projetos?: Projeto[]; idioma?: Idioma; faltaCidade?: boolean; nuvem?: Record<string, LugarDaObra>; atividades?: Record<string, AtividadeObra>; /** Protótipos já publicados, por id da obra (token e o documento que o servidor devolve). */ prototipos?: Record<string, { token: string; doc: string }>; /** O notebook de mentira pergunta o que faltou decidir na obra nova. */ perguntas?: Faltou[] } = {}): ApiCelularFixture {
  const assistindo: string[] = []
  let logado = opcoes.logado ?? true
  let ligado = opcoes.ligado ?? true
  const pedidos: Array<{ tipo: TipoPedido; obra_id: string; dados: object }> = []
  const arquivosEnviados: Array<{ k: string; iv: string; c: string }> = []
  const acoesNuvem: Array<Record<string, unknown>> = []
  const falhas = new Map<TipoPedido, string>()
  const projetos = new Map<string, Projeto>()
  const proto = criarPrototipoFixture()
  /** O "notebook" de mentira também testa a ideia: a obra o1 já tem um teste pronto. */
  const testar = new Map<string, PonteTestar>([['o1', criarTestarFixture()]])
  const resultados = new Map<number, { estado: 'feito' | 'erro'; mensagem: string }>()
  /** A obra o1 travada (o caso do Rafael, 28/11/2026): o celular precisa conseguir destravar. */
  const momentos = new Map<string, MomentoCelular>(opcoes.travada ? [['o1', { nivel: 'defeito', selo: 'Com defeito', rotulo: 'O ATLAS TENTOU 3 VEZES', titulo: 'A obra parou. O Atlas não conseguiu continuar sozinho.', texto: 'Os testes da etapa 10 não passaram depois de 3 tentativas. A Ajuda do Atlas já sabe o que aconteceu e resolve com você.', checagens: [{ nome: 'Claude conectado', ok: true }, { nome: 'Testes da etapa', ok: false, dica: 'Dois testes falharam.' }], acoes: ['ajuda', 'tentar', 'diario'], ajuda: [] }]] : [])
  for (const [id, m] of Object.entries(opcoes.momentos ?? {})) momentos.set(id, m)
  let telasDoc: string | null = null
  const obras: ObraStatus[] = [
    { id: 'o1', nome: 'Agenda da Barbearia', etapa_atual: { numero: 4, rotulo: 'Marcação pelo cliente' }, total_etapas: 7, percentual: 62, estado: 'construindo', ativa_agora: true, ultima_noticia: 'Trabalhando em: Marcação pelo cliente.', quando: new Date(Date.now() - 8 * 60_000).toISOString() },
    { id: 'o2', nome: 'Orçamentos rápidos', etapa_atual: { numero: 5, rotulo: 'Tudo pronto' }, total_etapas: 5, percentual: 100, estado: 'pronta', ativa_agora: false, ultima_noticia: 'Obra pronta.', quando: new Date(Date.now() - 3 * 86_400_000).toISOString() },
  ]
  if (opcoes.projetoPronto) projetos.set('c8', { obra_id: 'c8', nome: 'Navalha', fase: 'pronto_para_construir', progresso: { feitas: 6, total: 6, atual: '', telas: [] }, nomes: [], mensagem: '', telas_token: null, atualizado_em: new Date().toISOString() })
  for (const p of opcoes.projetos ?? []) projetos.set(p.obra_id, structuredClone(p))
  if (opcoes.projetoComErro) projetos.set('c9', { obra_id: 'c9', nome: 'Agenda nova', fase: 'erro', progresso: { feitas: 0, total: 0, atual: '', telas: [] }, nomes: [], mensagem: 'O Claude não respondeu a tempo.', telas_token: null, atualizado_em: new Date().toISOString() })
  const NOMES_TELAS = ['Início', 'Agenda do dia', 'Escolher barbeiro', 'Escolher serviço', 'Novo horário', 'Confirmação']
  const novo = (obra_id: string, nome: string): Projeto => ({ obra_id, nome, fase: 'desenhando', progresso: { feitas: 0, total: NOMES_TELAS.length, atual: NOMES_TELAS[0], telas: NOMES_TELAS.map((n) => ({ nome: n, pronta: false })) }, nomes: [], mensagem: '', telas_token: null, atualizado_em: new Date().toISOString() })
  /** Cada leitura do estado é um "passo" do notebook. */
  const andar = async () => {
    if (!ligado) return
    for (const [id, f] of testar) for (const t of await f.listar(id)) if (t.estado === 'rodando') await f.estado(id, t.n)
    for (const p of projetos.values()) {
      if (p.fase === 'desenhando') {
        const feitas = Math.min(p.progresso.total, p.progresso.feitas + 2)
        p.progresso = { ...p.progresso, feitas, atual: NOMES_TELAS[feitas] ?? '', telas: p.progresso.telas.map((t, i) => ({ ...t, pronta: i < feitas })) }
        if (feitas >= p.progresso.total) {
          if (!telasDoc) {
            const e = await proto.desenhar('demo', p.nome, ESTILOS_EXEMPLO[0], '')
            const v = e.versoes[e.versoes.length - 1]
            telasDoc = montarNavegavel(v.telas, v.telas[0].id)
          }
          Object.assign(p, { fase: 'telas_prontas', telas_token: 'f'.repeat(43) })
        }
      } else if (p.fase === 'ajustando') p.fase = 'telas_prontas'
      else if (p.fase === 'pensando_nomes') Object.assign(p, { fase: 'nomes_prontos', nomes: [{ nome: 'Navalha', porque: 'Curto, forte e com cara de barbearia.' }, { nome: 'Cadeira Livre', porque: 'Diz o que o cliente procura: um horário.' }, { nome: 'Agenda do Zé', porque: 'Leva o seu nome, como a barbearia.' }] })
    }
  }
  const visualNoComputador = new Set<string>()
  const api: ApiCelularFixture = {
    computadorEscolheuVisual(obraId) {
      for (const p of projetos.values()) if (p.fase === 'visual_no_computador' && (!obraId || p.obra_id === obraId)) projetos.set(p.obra_id, novo(p.obra_id, p.nome))
    },
    cidadeGuardada: null,
    pedidos,
    desligar() { ligado = false },
    falharPedido(tipo, mensagem) { falhas.set(tipo, mensagem) },
    appsProntos: criarAppsProntosFixture(),
    logado: () => logado,
    async pedirCodigo() {},
    async entrar(_e, codigo) { if (!/^\d{6,8}$/.test(codigo.replace(/\D/g, ''))) throw new Error('Esse código não confere. Confira os números do e-mail.'); logado = true },
    sair() { logado = false },
    async nome() { return 'Zé' },
    async faltaCidade() { return !!opcoes.faltaCidade && !api.cidadeGuardada },
    async guardarCidade(cidade, uf, pais) { api.cidadeGuardada = { cidade, uf, pais } },
    async idioma() { return opcoes.idioma ?? 'pt' },
    async estado(olhando) {
      if (olhando) assistindo.push(olhando)
      await andar()
      return { computador: { ligado, visto_em: new Date().toISOString(), ocupado: ligado && [...projetos.values()].some((p) => p.fase === 'desenhando') ? 'Desenhando as telas' : null }, projetos: [...projetos.values()].map((p) => structuredClone(p)),
        pedidos: pedidos.map((p, i) => ({ id: String(i + 1).padStart(32, '0'), tipo: p.tipo, obra_id: p.obra_id, estado: falhas.has(p.tipo) ? 'erro' as const : resultados.get(i)?.estado ?? 'pendente' as const, mensagem: falhas.get(p.tipo) ?? resultados.get(i)?.mensagem ?? '', criado_em: new Date().toISOString(), ...(p.tipo === 'mudanca' && typeof (p.dados as { texto?: unknown }).texto === 'string' && !resultados.get(i) && !falhas.has(p.tipo) ? { texto: (p.dados as { texto: string }).texto, ...(Array.isArray((p.dados as { arquivos?: unknown }).arquivos) ? { arquivos: (p.dados as { arquivos: { nome: string }[] }).arquivos.map((a) => a.nome) } : {}) } : {}), ...(p.tipo === 'obra_nova' && !ligado && typeof (p.dados as { relato?: unknown }).relato === 'string' ? { texto: (p.dados as { relato: string }).relato.slice(0, 300) } : {}) })),
        momentos: Object.fromEntries(momentos), notebook: opcoes.notebook ?? null, ...(opcoes.nuvem ? { nuvem: structuredClone(opcoes.nuvem) } : {}), ...(opcoes.atividades ? { atividades: structuredClone(opcoes.atividades) } : {}), ...(opcoes.prototipos ? { prototipos: Object.fromEntries(Object.entries(opcoes.prototipos).map(([id, p]) => [id, p.token])) } : {}),
        testes: Object.fromEntries((await Promise.all([...testar].map(async ([id, f]) => [id, await montarResumoTeste(f, id)] as const))).filter((x): x is [string, ResumoTesteCelular] => !!x[1])) }
    },
    async obras() { return structuredClone(obras) },
    acoesNuvem,
    assistindo,
    async nuvem(a) { acoesNuvem.push(a) },
    async pedir(tipo, obraId, dados) {
      const obra_id = obraId ?? `c${String(pedidos.length).padStart(16, '0')}`
      pedidos.push({ tipo, obra_id, dados })
      const i = pedidos.length - 1
      const p = projetos.get(obra_id)
      const d = dados as { quantidade?: number; mesmos?: boolean; teste?: number; agente?: string; pergunta?: string; texto?: string }
      const f = testar.get(obra_id) ?? (tipo === 'testar' ? (testar.set(obra_id, criarTestarFixture()), testar.get(obra_id)!) : null)
      const mo = momentos.get(obra_id)
      if (ligado && mo && !falhas.has(tipo)) {
        if (tipo === 'continuar' || tipo === 'aprovar_etapa' || tipo === 'decidir') { momentos.set(obra_id, { ...mo, nivel: 'trabalhando', selo: 'Trabalhando', titulo: 'Religando a obra.', texto: '', acoes: ['diario'] }); resultados.set(i, { estado: 'feito', mensagem: '' }) }
        if (tipo === 'ajuda' && (dados as { acao?: string }).acao === 'corrigir') { momentos.set(obra_id, { ...mo, ajuda: [...mo.ajuda.map((t) => ({ de: t.de, texto: t.texto, ...(t.passos ? { passos: t.passos } : {}) })), { de: 'atlas', texto: 'Pronto. O Atlas já está corrigindo isso na obra: ele repete o seu passo, acha a causa, corrige e testa.' }] }); resultados.set(i, { estado: 'feito', mensagem: '' }) }
        else if (tipo === 'ajuda' && (dados as { mensagem?: string }).mensagem === 'O que eu faço agora?') { momentos.set(obra_id, { ...mo, ajuda: [...mo.ajuda, { de: 'cliente', texto: 'O que eu faço agora?' }, { de: 'atlas', texto: 'Achei a causa: a tela de pastas mudou de nome e o teste quebrou. Isso eu corrijo na própria obra.', corrigir: true }] }); resultados.set(i, { estado: 'feito', mensagem: '' }) }
        else if (tipo === 'ajuda') { momentos.set(obra_id, { ...mo, ajuda: [...mo.ajuda, { de: 'cliente', texto: d.texto ?? (dados as { mensagem?: string }).mensagem ?? '' }, { de: 'atlas', texto: 'Dois testes da etapa 10 falharam porque a tela de pastas mudou de nome. Eu já corrigi o teste.', passos: ['Toque em Tentar de novo.', 'A obra continua sozinha.'] }] }); resultados.set(i, { estado: 'feito', mensagem: '' }) }
      }
      if (ligado && f && !falhas.has(tipo)) {
        if (tipo === 'testar') { const ant = d.mesmos ? (await f.listar(obra_id)).find((t) => t.estado === 'pronto') : null; await f.iniciar(obra_id, { quantidade: (d.quantidade ?? 500) as 500, mesmosDe: ant?.n ?? null }).catch(() => {}); resultados.set(i, { estado: 'feito', mensagem: '' }) }
        if (tipo === 'entrevistar') { await f.entrevistar(obra_id, d.teste ?? 1, d.agente ?? '', d.pergunta ?? '').then(() => resultados.set(i, { estado: 'feito', mensagem: '' }), (e) => resultados.set(i, { estado: 'erro', mensagem: (e as Error).message })) }
        if (tipo === 'ajuste' && !p) resultados.set(i, { estado: 'feito', mensagem: 'versao:4' })
      }
      const noComputador = ((dados as { visual?: { modo?: string } }).visual?.modo ?? '') === 'computador'
      if (tipo === 'obra_nova' && noComputador) visualNoComputador.add(obra_id)
      const esperaVisual = (id: string, nome: string): Projeto => ({ ...novo(id, nome), fase: 'visual_no_computador', progresso: { feitas: 0, total: 0, atual: '', telas: [] } })
      // Notebook desligado: a ideia fica só como pedido esperando (como no servidor de verdade) até ele ligar.
      if (tipo === 'obra_nova' && ligado) projetos.set(obra_id, opcoes.perguntas?.length ? { ...novo(obra_id, 'Barbearia três cadeiras'), fase: 'perguntas', perguntas: structuredClone(opcoes.perguntas) } : noComputador ? esperaVisual(obra_id, 'Barbearia três cadeiras') : novo(obra_id, 'Barbearia três cadeiras'))
      else if (p && tipo === 'decisoes') projetos.set(obra_id, visualNoComputador.has(obra_id) ? esperaVisual(obra_id, p.nome) : novo(obra_id, p.nome))
      else if (p && tipo === 'ajuste') p.fase = 'ajustando'
      else if (p && tipo === 'aprovar_telas') p.fase = 'pensando_nomes'
      else if (p && tipo === 'nome') Object.assign(p, { fase: 'pronto_para_construir', nome: String((dados as { nome?: string }).nome ?? p.nome) })
      else if (p && tipo === 'construir') {
        p.fase = 'construindo'
        obras.unshift({ id: obra_id, nome: p.nome, etapa_atual: { numero: 1, rotulo: 'Preparar o canteiro' }, total_etapas: 7, percentual: 0, estado: 'construindo', ativa_agora: false, ultima_noticia: 'Obra começando.', quando: new Date().toISOString() })
      }
      return { id: String(pedidos.length).padStart(32, '0'), obra_id }
    },
    async foto() { return String(pedidos.length + 1).padStart(32, 'a') },
    arquivosEnviados,
    async arquivo(cifra) { arquivosEnviados.push(cifra); return arquivosEnviados.length.toString(16).padStart(32, 'f') },
    async telas(token) { const p = Object.values(opcoes.prototipos ?? {}).find((x) => x.token === token); if (p) return p.doc; if (!telasDoc) throw new Error('Essas telas ainda não estão prontas.'); return telasDoc },
  }
  return api
}

/** Confere o momento que veio do servidor (o que não confere é descartado). */
export function lerMomento(x: unknown): [string, MomentoCelular] | null {
  if (!x || typeof x !== 'object') return null
  const o = x as Record<string, unknown>
  const txt = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '')
  const NIVEIS = ['trabalhando', 'esperando', 'precisa', 'defeito', 'pausada', 'pronta']
  const ACOES = ['tentar', 'continuar', 'planos', 'esperar', 'ajuda', 'contas', 'diario', 'ok', 'teste', 'publicar']
  if (typeof o.obra_id !== 'string' || !NIVEIS.includes(o.nivel as string) || !txt(o.titulo, 300)) return null
  const lista = (v: unknown) => (Array.isArray(v) ? v.filter((i) => i && typeof i === 'object') as Record<string, unknown>[] : [])
  const m: MomentoCelular = {
    nivel: o.nivel as MomentoCelular['nivel'], selo: txt(o.selo, 40), rotulo: txt(o.rotulo, 60), titulo: txt(o.titulo, 300), texto: txt(o.texto, 800),
    ...(txt(o.fala, 600) ? { fala: txt(o.fala, 600) } : {}),
    ...(txt(o.falaToda, 3000) ? { falaToda: txt(o.falaToda, 3000) } : {}),
    ...(txt(o.conta, 20) ? { conta: txt(o.conta, 20) } : {}),
    checagens: lista(o.checagens).slice(0, 8).map((c) => ({ nome: txt(c.nome, 80), ok: c.ok === true, ...(txt(c.dica, 200) ? { dica: txt(c.dica, 200) } : {}) })).filter((c) => c.nome),
    opcoes: lista(o.opcoes).slice(0, 4).map((c) => ({ rotulo: txt(c.rotulo, 80), explica: txt(c.explica, 501), ...(txt(c.tempo, 40) ? { tempo: txt(c.tempo, 40) } : {}), ...(txt(c.consumo, 40) ? { consumo: txt(c.consumo, 40) } : {}), recomendada: c.recomendada === true })).filter((c) => c.rotulo),
    acoes: (Array.isArray(o.acoes) ? o.acoes : []).filter((a): a is MomentoCelular['acoes'][number] => ACOES.includes(a as string)),
    ajuda: lista(o.ajuda).slice(-12).filter((t) => t.de === 'cliente' || t.de === 'atlas').map((t) => ({
      de: t.de as 'cliente' | 'atlas', texto: txt(t.texto, 1200),
      ...(Array.isArray(t.passos) ? { passos: (t.passos as unknown[]).filter((p): p is string => typeof p === 'string').slice(0, 4).map((p) => p.slice(0, 220)) } : {}),
      // Só página oficial em https (a lista fechada do notebook); qualquer outra coisa é descartada.
      ...(typeof t.pagina === 'string' && /^https:\/\/[\w.-]+\.[a-z]{2,}(\/|$)/i.test(t.pagina) ? { pagina: t.pagina.slice(0, 300) } : {}),
      ...(t.de === 'atlas' && t.corrigir === true ? { corrigir: true } : {}),
      ...(t.de === 'atlas' && t.propor === true ? { propor: true } : {}),
    })),
  }
  if (!m.checagens?.length) delete m.checagens
  if (!m.opcoes?.length) delete m.opcoes
  if (o.modo === 'auto' || o.modo === 'passo') m.modo = o.modo
  const trava = lerTrava(o.trava)
  if (trava) m.trava = trava
  const oc = o.ocorrencia && typeof o.ocorrencia === 'object' ? o.ocorrencia as Record<string, unknown> : null
  if (oc && typeof oc.id === 'number' && Number.isInteger(oc.id) && txt(oc.titulo, 200)) {
    const campo = oc.campo && typeof oc.campo === 'object' ? oc.campo as Record<string, unknown> : null
    m.ocorrencia = { id: oc.id, titulo: txt(oc.titulo, 200), motivo: txt(oc.motivo, 500), minutos: typeof oc.minutos === 'number' ? Math.max(0, Math.min(600, oc.minutos)) : 0,
      passos: lista(oc.passos).slice(0, 12).map((q) => ({ titulo: txt(q.titulo, 120), desc: txt(q.desc, 300) })).filter((q) => q.titulo), campo: campo && txt(campo.rotulo, 80) ? { rotulo: txt(campo.rotulo, 80), dica: txt(campo.dica, 200) } : null }
  }
  const na = o.noar && typeof o.noar === 'object' ? o.noar as Record<string, unknown> : null
  const FASES_NO_AR = ['parado', 'rodando', 'vistoria', 'corrigindo', 'noar', 'erro']
  const ESTADOS_PASSO = ['falta', 'agora', 'feito', 'pulado', 'atencao', 'erro']
  if (na && FASES_NO_AR.includes(na.fase as string)) {
    const end = typeof na.endereco === 'string' && /^https:\/\/[a-z0-9.-]+(\/|$)/i.test(na.endereco) ? na.endereco.slice(0, 200) : typeof na.endereco === 'string' && /^[a-z0-9.-]{3,200}$/i.test(na.endereco) ? `https://${na.endereco}` : null
    const nomeOk = (v: unknown) => (typeof v === 'string' && /^[a-z0-9-]{1,50}$/.test(v) ? v : null)
    m.noar = { fase: na.fase as NonNullable<MomentoCelular['noar']>['fase'], nome: nomeOk(na.nome), endereco: end, novidade: na.novidade === true, sugestao: nomeOk(na.sugestao),
      passos: lista(na.passos).slice(0, 10).map((q) => ({ titulo: txt(q.titulo, 120), estado: (ESTADOS_PASSO.includes(q.estado as string) ? q.estado : 'falta') as 'falta' })),
      achados: (Array.isArray(na.achados) ? na.achados : []).filter((a): a is string => typeof a === 'string').slice(0, 8).map((a) => a.slice(0, 300)),
      erro: txt(na.erro, 400) || null, aviso: txt(na.aviso, 400) || null, ...(na.soNoComputador === true ? { soNoComputador: true } : {}) }
  }
  const mu = o.mudanca && typeof o.mudanca === 'object' ? o.mudanca as Record<string, unknown> : null
  if (mu) {
    const pl = mu.plano && typeof mu.plano === 'object' ? mu.plano as Record<string, unknown> : null
    const STATUS = ['no-ar', 'para-conferir', 'em-andamento', 'cancelada', 'descartada']
    const ESTADOS_LISTA = ['fila', 'desenhando', 'pronto', 'aprovado', 'bloqueado', 'erro', 'servico']
    m.mudanca = {
      plano: pl && txt(pl.entendi, 600) ? { entendi: txt(pl.entendi, 600), passos: (Array.isArray(pl.passos) ? pl.passos : []).filter((q): q is string => typeof q === 'string').slice(0, 6).map((q) => q.slice(0, 200)), minutos: typeof pl.minutos === 'number' ? pl.minutos : 0, bloqueado: txt(pl.bloqueado, 300) || null } : null,
      previa: (() => { const pv = mu.previa && typeof mu.previa === 'object' ? mu.previa as Record<string, unknown> : null; return pv && typeof pv.desenho === 'number' ? { desenho: pv.desenho, telas: (Array.isArray(pv.telas) ? pv.telas : []).filter((t): t is string => typeof t === 'string').slice(0, 8).map((t) => t.slice(0, 60)), ...(pv.real === true ? { real: true, resumo: txt(pv.resumo, 300) } : {}), ...(lerVisor(pv.visor) ? { visor: lerVisor(pv.visor)! } : {}) } : null })(),
      // Luiz (09/12/2026): pedido guardado que o Claude não terminou de ler.
      ...((() => { const g = mu.guardado && typeof mu.guardado === 'object' ? mu.guardado as Record<string, unknown> : null; return g && txt(g.texto, 600) ? { guardado: { texto: txt(g.texto, 600), criadoEm: txt(g.criadoEm, 40) } } : {} })()),
      pedidos: lista(mu.pedidos).slice(0, 38).filter((q) => typeof q.id === 'string' && /^[\w.-]{1,64}$/.test(q.id) && STATUS.includes(q.status as string)).map((q) => ({ id: q.id as string, nome: txt(q.nome, 120), status: q.status as 'no-ar', fila: q.fila === 'agora' || q.fila === 'fila' ? q.fila : null, podeCancelar: q.podeCancelar === true, podeDescartar: q.podeDescartar === true, ...(txt(q.texto, 600) ? { texto: txt(q.texto, 600) } : {}), ...(txt(q.titulo, 80) ? { titulo: txt(q.titulo, 80) } : {}), ...(q.origem === 'pedido' || q.origem === 'ajuda' || q.origem === 'print' || q.origem === 'vistoria' ? { origem: q.origem } : {}), ...(typeof q.pct === 'number' && Number.isFinite(q.pct) ? { pct: Math.max(0, Math.min(100, Math.round(q.pct))) } : {}), ...(typeof q.prontoEm === 'string' && /^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/.test(q.prontoEm) ? { prontoEm: q.prontoEm } : {}), ...(Array.isArray(q.combinado) ? { combinado: (q.combinado as unknown[]).filter((c): c is string => typeof c === 'string').slice(0, 5).map((c) => c.slice(0, 200)) } : {}), ...(typeof q.terminaEm === 'string' && /^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/.test(q.terminaEm) ? { terminaEm: q.terminaEm } : {}), ...(q.temPrint === true ? { temPrint: true } : {}), ...(q.prova === 'vista' || q.prova === 'com-erro' || q.prova === 'sem-prova' || q.prova === 'abriu' || q.prova === 'conferindo' ? { prova: q.prova } : {}), ...(q.tentouTestar === true ? { tentouTestar: true } : {}), ...(typeof q.motivoTeste === 'string' && /^[a-z-]{1,30}$/.test(q.motivoTeste) ? { motivoTeste: q.motivoTeste } : {}), ...(txt(q.respostaTeste, 700) ? { respostaTeste: txt(q.respostaTeste, 700) } : {}), ...(q.etapa === 'construindo' || q.etapa === 'testando' ? { etapa: q.etapa } : {}), ...(q.desenhou === true ? { desenhou: true } : {}), ...(q.andamento === 'demorando' || q.andamento === 'parada' || q.andamento === 'cota' || q.andamento === 'teste' || q.andamento === 'publicar' || q.andamento === 'publicando' ? { andamento: q.andamento } : {}), ...(Number.isInteger(q.posicao) && (q.posicao as number) >= 1 && (q.posicao as number) <= 9 ? { posicao: q.posicao as number } : {}), ...(typeof q.comecaEm === 'string' && Number.isFinite(Date.parse(q.comecaEm)) ? { comecaEm: new Date(q.comecaEm).toISOString() } : {}) })),
      ...(mu.semVer === true ? { semVer: true } : {}),
      ...(Number.isInteger(mu.noAr) && (mu.noAr as number) >= 0 ? { noAr: Math.min(9999, mu.noAr as number) } : {}),
      ...(typeof mu.comoFicou === 'string' && /^[\w.-]{1,64}$/.test(mu.comoFicou) ? { comoFicou: mu.comoFicou } : {}),
      // Luiz (25/12/2026 16h33): a lista de pedidos vinha do notebook e era jogada fora aqui ("o pedido sumiu da tela").
      ...(Array.isArray(mu.lista) ? { lista: lista(mu.lista).slice(0, 30).filter((x) => typeof x.id === 'string' && /^[\w.-]{1,64}$/.test(x.id) && ESTADOS_LISTA.includes(x.estado as string) && txt(x.titulo, 80)).map((x) => ({ id: x.id as string, titulo: txt(x.titulo, 80), texto: txt(x.texto, 2000), ...(Array.isArray(x.arquivos) ? { arquivos: (x.arquivos as unknown[]).filter((n): n is string => typeof n === 'string' && !!n.trim()).slice(0, 4).map((n) => n.slice(0, 120)) } : {}), estado: x.estado as 'erro', desde: txt(x.desde, 40), ajustes: Number.isInteger(x.ajustes) ? Math.max(0, Math.min(99, x.ajustes as number)) : 0, ...(x.semTela === true ? { semTela: true as const } : {}), ...(lerServicos(x.servicos).length ? { servicos: lerServicos(x.servicos) } : {}), ...(x.lembrete === true ? { lembrete: true as const } : {}), ...(x.indo === true ? { indo: true as const } : {}), ...(lerAndamento(x.andamento) ? { andamento: lerAndamento(x.andamento)! } : {}), ...((() => { const v = x.versaoNovaDe as { id?: unknown; titulo?: unknown } | undefined; return v && typeof v.id === 'string' && /^[\w.-]{1,64}$/.test(v.id) && txt(v.titulo, 80) ? { versaoNovaDe: { id: v.id, titulo: txt(v.titulo, 80) } } : {} })()) })) } : {}),
      ...(typeof mu.listaNoVisor === 'string' && /^[\w.-]{1,64}$/.test(mu.listaNoVisor) ? { listaNoVisor: mu.listaNoVisor } : {}),
      ...(lerVisor(mu.visor) ? { visor: lerVisor(mu.visor)! } : {}),
    }
  }
  const ml = o.melhoriaLogin && typeof o.melhoriaLogin === 'object' ? o.melhoriaLogin as Record<string, unknown> : null
  if (ml && txt(ml.texto, 600)) m.melhoriaLogin = { texto: txt(ml.texto, 600) }
  const suc = o.sucesso && typeof o.sucesso === 'object' ? o.sucesso as Record<string, unknown> : null
  const cam = suc?.caminho && typeof suc.caminho === 'object' ? suc.caminho as Record<string, unknown> : null
  if (suc && cam && txt(cam.titulo, 200) && (cam.modo === 'cartao' || cam.modo === 'linha') && ['voce', 'andando', 'funcionando'].includes(cam.tom as string)) {
    const ob = suc.objetivo && typeof suc.objetivo === 'object' ? suc.objetivo as Record<string, unknown> : {}
    const acao = ['no-ar', 'publicar', 'pedidos', 'objetivo', 'testar'].includes(cam.acao as string) ? cam.acao as AcaoCaminho : undefined
    m.sucesso = { caminho: { modo: cam.modo, tom: cam.tom as 'voce', titulo: txt(cam.titulo, 200), texto: txt(cam.texto, 300), ...(acao && txt(cam.botao, 40) ? { acao, botao: txt(cam.botao, 40) } : {}),
      passos: lista(cam.passos).slice(0, 8).map((q) => ({ nome: txt(q.nome, 100), feito: q.feito === true, agora: q.agora === true })).filter((q) => q.nome) },
      objetivo: { texto: txt(ob.texto, 300), provadoEm: txt(ob.provadoEm, 30) || null, mudouDepois: ob.mudouDepois === true, falhouEm: txt(ob.falhouEm, 30) || null, publicadoEm: txt(ob.publicadoEm, 30) || null } }
  }
  const fo = o.forca && typeof o.forca === 'object' ? o.forca as Record<string, unknown> : null
  if (fo) m.forca = { nome: txt(fo.nome, 80), repo: typeof fo.repo === 'string' && /^[A-Za-z0-9-]{1,39}\/[\w.-]{1,100}$/.test(fo.repo) ? fo.repo : null, fase: fo.fase === 'construcao' || fo.fase === 'prototipo' ? fo.fase : 'conversa', tentativas: Number.isInteger(fo.tentativas) ? Math.max(0, Math.min(99, fo.tentativas as number)) : 0, aberta: fo.aberta === true }
  const rv = lerRevisao(o.revisao)
  if (rv) m.revisao = rv
  return [o.obra_id, m]
}

const curto = (v: unknown, n: number) => (typeof v === 'string' ? v.slice(0, n) : '')
/** O que o Atlas está fazendo no desenho, com o % de verdade. */
function lerAndamento(x: unknown): { txt: string; pct: number } | null {
  const o = x && typeof x === 'object' ? x as Record<string, unknown> : null
  return o && typeof o.pct === 'number' && Number.isFinite(o.pct) && curto(o.txt, 120) ? { txt: curto(o.txt, 120), pct: Math.max(0, Math.min(99, Math.round(o.pct))) } : null
}
/** As telas para aprovar uma por uma (Luiz, 26/12/2026): só o que confere passa. */
function lerVisor(x: unknown): VisorTelas | null {
  const o = x && typeof x === 'object' ? x as Record<string, unknown> : null
  if (!o || !Array.isArray(o.telas)) return null
  const telas = (o.telas as Record<string, unknown>[]).filter((t) => t && typeof t === 'object' && typeof t.id === 'string' && /^[a-z0-9][a-z0-9-]{0,60}$/.test(t.id) && ['existe', 'nova', 'conversa', 'desenho'].includes(t.tipo as string)).slice(0, 40).map((t) => {
    const d = t.decisao && typeof t.decisao === 'object' ? t.decisao as Record<string, unknown> : null
    return { id: t.id as string, nome: curto(t.nome, 60) || 'Tela', tipo: t.tipo as 'existe', muda: curto(t.muda, 300), quando: curto(t.quando, 30), ...(d?.d === 'aprovada' ? { decisao: { d: 'aprovada' as const } } : d?.d === 'ajustar' ? { decisao: { d: 'ajustar' as const, quer: curto(d.quer, 1000) } } : {}), ...(t.naoSaiu === true ? { naoSaiu: true } : {}) }
  })
  return telas.length ? { telas, amostra: o.amostra === true, faltaram: (Array.isArray(o.faltaram) ? o.faltaram : []).filter((f): f is string => typeof f === 'string').slice(0, 8).map((f) => f.slice(0, 40)) } : null
}
/** Revisão geral vinda do servidor: só o que confere passa. */
function lerRevisao(x: unknown): EstadoRevisao | null {
  if (!x || typeof x !== 'object') return null
  const r = x as Record<string, unknown>
  const txt = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '')
  if (!['nunca', 'revisando', 'pronta', 'em-dia'].includes(r.situacao as string)) return null
  const lista = (v: unknown) => (Array.isArray(v) ? v.filter((i) => i && typeof i === 'object') as Record<string, unknown>[] : [])
  const iso = (v: unknown) => typeof v === 'string' && Number.isFinite(Date.parse(v))
  const e: EstadoRevisao = { situacao: r.situacao as EstadoRevisao['situacao'], convite: r.convite === true, mudancasDesde: typeof r.mudancasDesde === 'number' && Number.isInteger(r.mudancasDesde) && r.mudancasDesde >= 0 ? r.mudancasDesde : null }
  if (Array.isArray(r.passos)) e.passos = lista(r.passos).slice(0, 8).map((q) => ({ nome: txt(q.nome, 60), feito: q.feito === true })).filter((q) => q.nome)
  if (typeof r.pct === 'number' && Number.isFinite(r.pct)) e.pct = Math.max(0, Math.min(100, Math.round(r.pct)))
  if (r.naFila === true) e.naFila = true
  const c = r.conserto && typeof r.conserto === 'object' ? r.conserto as Record<string, unknown> : null
  if (c && typeof c.pedido === 'string' && /^[\w.-]{1,64}$/.test(c.pedido) && iso(c.em)) e.conserto = { pedido: c.pedido, em: c.em as string }
  const u = r.ultima && typeof r.ultima === 'object' ? r.ultima as Record<string, unknown> : null
  if (u && iso(u.em)) {
    const QUEM = ['seguranca', 'qa', 'desempenho', 'fiscal']
    e.ultima = {
      em: u.em as string, commit: typeof u.commit === 'string' && /^[0-9a-f]{4,40}$/.test(u.commit) ? u.commit : null,
      certo: (Array.isArray(u.certo) ? u.certo : []).filter((t): t is string => typeof t === 'string').slice(0, 12).map((t) => t.slice(0, 160)),
      achados: lista(u.achados).slice(0, 40).filter((a) => typeof a.id === 'string' && /^[\w.-]{1,64}$/.test(a.id) && (a.classe === 'consertar' || a.classe === 'melhorar') && QUEM.includes(a.quem as string) && txt(a.titulo, 160))
        .map((a) => ({ id: a.id as string, classe: a.classe as 'consertar', quem: a.quem as 'qa', titulo: txt(a.titulo, 160), explica: txt(a.explica, 400), ...(txt(a.onde, 80) ? { onde: txt(a.onde, 80) } : {}) })),
    }
  }
  return e
}

const TIPOS_TRAVA = ['github-minutos', 'vercel-limite', 'supabase-dormindo', 'conta-desligada']
function lerTrava(x: unknown): TravaObra | null {
  if (!x || typeof x !== 'object') return null
  const t = x as Record<string, unknown>
  if (typeof t.id !== 'number' || !TIPOS_TRAVA.includes(t.tipo as string) || !['GitHub', 'Vercel', 'Supabase'].includes(t.servico as string)) return null
  return { id: t.id, tipo: t.tipo as TravaObra['tipo'], servico: t.servico as TravaObra['servico'], liberaEm: typeof t.liberaEm === 'string' && !Number.isNaN(Date.parse(t.liberaEm)) ? t.liberaEm : null, ...(t.publico === true ? { publico: true } : {}) }
}

/** Confere o que o notebook publicou sobre ele mesmo (contas, login, chave, tampa). */
/** As chaves trancadas que o celular mandou: as que esperam o computador e a que ele não conseguiu usar (o último pedido de cada conta). */
export function comChaves(n: NotebookCelular | null, pedidos: readonly PedidoResumo[]): NotebookCelular | null {
  if (!n) return n
  const ultimo = new Map<string, PedidoResumo>()
  for (const p of pedidos) if (p.tipo === 'chave_conta' && typeof p.conta === 'string' && (ultimo.get(p.conta)?.criado_em ?? '') < String(p.criado_em)) ultimo.set(p.conta, p)
  const chavesEsperando: string[] = []; const chavesErro: Record<string, string> = {}
  for (const [k, p] of ultimo) { if (p.estado === 'erro') { if (p.mensagem) chavesErro[k] = String(p.mensagem).slice(0, 280) } else chavesEsperando.push(k) }
  return { ...n, ...(chavesEsperando.length ? { chavesEsperando } : {}), ...(Object.keys(chavesErro).length ? { chavesErro } : {}) }
}
export function lerNotebook(x: unknown): NotebookCelular | null {
  if (!x || typeof x !== 'object') return null
  const o = x as Record<string, unknown>
  const c = o.contas && typeof o.contas === 'object' ? o.contas as Record<string, unknown> : null
  const conta = (v: unknown) => { const y = v && typeof v === 'object' ? v as Record<string, unknown> : {}; return { ligado: y.ligado === true, usuario: typeof y.usuario === 'string' ? y.usuario.slice(0, 60) : null } }
  const l = o.login && typeof o.login === 'object' ? o.login as Record<string, unknown> : null
  return {
    contas: c ? { github: conta(c.github), supabase: conta(c.supabase), hosp: conta(c.hosp), ...(c.fly ? { fly: conta(c.fly) } : {}),
      ...(c.pagamento && typeof c.pagamento === 'object' ? { pagamento: { ligado: (c.pagamento as { ligado?: unknown }).ligado === true, usuario: null, gateway: ['asaas', 'stripe'].includes(String((c.pagamento as { gateway?: unknown }).gateway)) ? (c.pagamento as { gateway: 'asaas' | 'stripe' }).gateway : null, teste: (c.pagamento as { teste?: unknown }).teste === true } } : {}) } : null,
    // Fly.io (29/11/2026): só as contas novas que o Atlas sabe criar.
    pedidas: Array.isArray(o.pedidas) ? [...new Set(o.pedidas.filter((x): x is 'fly' | 'pagamento' => x === 'fly' || x === 'pagamento'))] : [],
    ...((() => {
      const por = o.pedidasPor && typeof o.pedidasPor === 'object' ? o.pedidasPor as Record<string, unknown> : null
      if (!por) return {}
      const r: Partial<Record<'fly' | 'pagamento', string[]>> = {}
      for (const c of ['fly', 'pagamento'] as const) { const l = por[c]; if (Array.isArray(l)) r[c] = l.filter((x): x is string => typeof x === 'string').slice(0, 5).map((x) => x.slice(0, 60)) }
      return { pedidasPor: r }
    })()),
    login: l && (l.conta === 'github' || l.conta === 'hosp') && typeof l.codigo === 'string' && /^[A-Z0-9-]{4,20}$/.test(l.codigo) ? { conta: l.conta, codigo: l.codigo } : null,
    loginErro: typeof o.loginErro === 'string' ? o.loginErro.slice(0, 200) : null,
    chave: lerChavePublica(o.chave),
    // Supabase sem chave: só o endereço oficial de entrada passa (nunca um link qualquer vindo do servidor).
    ...(o.entrarSupabase === true ? { entrarSupabase: true } : {}),
    // 26/12/2026: estes avisos do notebook eram jogados fora aqui, e a chave da Vercel nunca aparecia no celular de verdade.
    ...(o.vercelChave === true ? { vercelChave: true } : {}), ...(o.githubChave === true ? { githubChave: true } : {}), ...(o.fechaduraFixa === true ? { fechaduraFixa: true } : {}),
    ...(o.noarPergunta === true ? { noarPergunta: true as const } : {}),
    ...(o.supabase && typeof o.supabase === 'object' && typeof (o.supabase as { url?: unknown }).url === 'string' && /^https:\/\/supabase\.com\/dashboard\/cli\/login\?[A-Za-z0-9_=&%.-]{20,600}$/.test((o.supabase as { url: string }).url) ? { supabase: { url: (o.supabase as { url: string }).url } } : {}),
    tampa: typeof o.tampa === 'boolean' ? o.tampa : null,
    ...(o.olha === true ? { olha: true as const } : {}),
    ...(lerPercebeu(o.percebeu) ? { percebeu: lerPercebeu(o.percebeu)! } : {}),
    ...(o.tampaPeloCelular === true ? { tampaPeloCelular: true } : {}),
    versao: typeof o.versao === 'string' && /^\d+\.\d+\.\d+$/.test(o.versao) ? o.versao : null,
    versaoNova: typeof o.versaoNova === 'string' && /^\d+\.\d+\.\d+$/.test(o.versaoNova) ? o.versaoNova : null,
  }
}
