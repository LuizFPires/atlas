// M92 parte 3 — O cliente marca a conversa pelo site (Luiz, 13/12/2026; telas aprovadas: sugestões prontas que abrem o calendário).
// Regras fixas: só horários dentro dos horários do representante, sem trava, com vaga (até 3 pessoas) e com sala de vídeo salva.
// Quem chegou pelo link de um representante vê primeiro os horários dele. O link do e-mail (trocar ou desmarcar) é um token
// guardado só como hash; ele vale até o horário da conversa.
import { type AvisoRep, fusoValido, montarAvisoRepresentante, montarConfirmacaoConversa, montarLembreteConversa, montarSemRepresentante, type EmailMontado } from './emails-conversa.ts'
import { atende, DURACAO_MS, diaDe, entregarConversa, HORARIOS_PADRAO, horaDe, livresDoRep, meiaNoite, _interno, type AvisoConversa } from './representante-agenda.ts'
import { limparCodigo } from './representantes.ts'
import { type ConversaMarcada, ErroRegra, type Representante, type ResumoConversa, type Store } from './tipos.ts'

export const SITE_CONVERSA = 'https://atlas-ia.app.br/conversa'
export const DIAS_OFERTA = 30
export interface DepsConversa {
  store: Store
  agora: () => Date
  enviarEmailConversa?: (para: string, m: EmailMontado) => Promise<void>
  /** Token aleatório do link do e-mail (nos testes, fixo). */
  novoToken?: () => string
}

const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/
// Tira caracteres de controle (quebras e afins viram espaço): o que o cliente escreve é dado, nunca formatação.
const semControle = (t: string) => [...t].map((ch) => (ch.charCodeAt(0) < 32 || ch.charCodeAt(0) === 127 ? ' ' : ch)).join('')
const texto = (v: unknown, max: number) => (typeof v === 'string' ? semControle(v).trim().slice(0, max) : '')
const somarDias = _interno.somarDias
const DIAS = _interno.DIAS_SEMANA

function tokenAleatorio(): string {
  const b = new Uint8Array(32)
  crypto.getRandomValues(b)
  return btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}
export async function hashToken(t: string): Promise<string> {
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t))
  return [...new Uint8Array(h)].map((x) => x.toString(16).padStart(2, '0')).join('')
}
const linkGerenciar = (token: string) => `${SITE_CONVERSA}#t=${token}`

async function enviar(d: DepsConversa, para: string, m: EmailMontado) {
  if (!d.enviarEmailConversa) return
  try { await d.enviarEmailConversa(para, m) } catch { /* e-mail é aviso: a conversa já está marcada */ }
}

const nomePublico = (r: Representante) => ({ codigo: r.codigo, nome: r.nome })
const paraFora = (s: Date, r: Representante) => ({ inicio: s.toISOString(), dia: diaDe(s), semana_dia: DIAS[_interno.semanaDia(diaDe(s))], hora: horaDe(s), representante: nomePublico(r) })

/**
 * Os horários que o site oferece nos próximos 30 dias. Com o código de um representante (link dele, ou a conversa atual dele),
 * só os horários dele ("so_dele"). Sem código: para cada horário, o próximo da vez entre quem está livre.
 */
export async function horariosDoSite(d: DepsConversa, p: { codigo?: unknown; excluir?: string[] }) {
  const agora = d.agora()
  const de = diaDe(agora)
  const ate = somarDias(de, DIAS_OFERTA - 1)
  const reps = (await d.store.listarRepresentantes()).filter((r) => atende(r) && !(p.excluir ?? []).includes(r.codigo))
  const conversas = await d.store.conversasEntre(meiaNoite(de), meiaNoite(somarDias(ate, 1)))
  const travas = new Map<string, Awaited<ReturnType<Store['travasDoRep']>>>()
  for (const r of reps) travas.set(r.id, await d.store.travasDoRep(r.id))
  const codigo = limparCodigo(p.codigo)
  const dele = codigo ? reps.find((r) => r.codigo === codigo) ?? null : null
  if (dele) {
    const livres = livresDoRep(dele, de, ate, travas.get(dele.id)!, conversas, agora)
    return { representante: nomePublico(dele), horarios: livres.map((s) => paraFora(s, dele)) }
  }
  // Sem representante escolhido: junta os horários de todos; cada horário fica com o próximo da vez (quem recebeu há mais tempo).
  const fila = [...reps].sort((a, b) => (a.ultima_conversa_em?.getTime() ?? 0) - (b.ultima_conversa_em?.getTime() ?? 0) || a.criado_em.getTime() - b.criado_em.getTime())
  const porHorario = new Map<number, Representante>()
  for (const r of fila) for (const s of livresDoRep(r, de, ate, travas.get(r.id)!, conversas, agora)) if (!porHorario.has(s.getTime())) porHorario.set(s.getTime(), r)
  const horarios = [...porHorario.entries()].sort((a, b) => a[0] - b[0]).map(([t, r]) => paraFora(new Date(t), r))
  return { representante: null, horarios }
}

function lerResumo(v: unknown): ResumoConversa | null {
  if (!v || typeof v !== 'object') return null
  const o = v as Record<string, unknown>
  const r: ResumoConversa = {}
  for (const k of ['negocio', 'quer', 'hoje', 'quem_usa', 'nao_pode_faltar'] as const) { const t = texto(o[k], 300); if (t) r[k] = t }
  return Object.keys(r).length ? r : null
}

async function repLivreNo(d: DepsConversa, codigo: string, inicio: Date, ignorar?: string): Promise<Representante | null> {
  const r = (await d.store.listarRepresentantes()).find((x) => x.codigo === codigo)
  if (!r || !atende(r)) return null
  const dia = diaDe(inicio)
  const cs = (await d.store.conversasEntre(meiaNoite(dia), meiaNoite(somarDias(dia, 1)))).filter((c) => c.id !== ignorar)
  return livresDoRep(r, dia, dia, await d.store.travasDoRep(r.id), cs, d.agora()).some((s) => s.getTime() === inicio.getTime()) ? r : null
}
const ocupado = () => new ErroRegra('horario_ocupado', 'Esse horário acabou de ser preenchido. Escolha outro, por favor.', 409)

/** O cliente marca: confere o horário de novo (pode ter enchido), cria a conversa, põe no quadro do representante e manda os e-mails. */
export async function marcarConversa(d: DepsConversa, p: Record<string, unknown>) {
  const nome = texto(p.nome, 80)
  const email = texto(p.email, 254).toLowerCase()
  const whatsapp = texto(p.whatsapp, 20).replace(/[^\d+()\s-]/g, '')
  if (!nome) throw new ErroRegra('nome_obrigatorio', 'Escreva o seu nome.')
  if (!EMAIL_RE.test(email)) throw new ErroRegra('email_invalido', 'Confira o seu e-mail. A confirmação vai para ele.')
  if (whatsapp.replace(/\D/g, '').length < 10) throw new ErroRegra('whatsapp_invalido', 'Escreva o seu WhatsApp com DDD.')
  const inicio = typeof p.inicio === 'string' ? new Date(p.inicio) : null
  const codigo = limparCodigo(p.codigo)
  if (!inicio || Number.isNaN(inicio.getTime()) || !codigo) throw new ErroRegra('horario_invalido', 'Escolha um dos horários da lista.')
  const r = await repLivreNo(d, codigo, inicio)
  if (!r) throw ocupado()
  const token = (d.novoToken ?? tokenAleatorio)()
  const base = await d.store.criarConversa({ representante_id: null, inicio, fim: new Date(inicio.getTime() + DURACAO_MS), nome, email, whatsapp, cidade: texto(p.cidade, 80) || null, uf: texto(p.uf, 4) || null, resumo: lerResumo(p.resumo), situacao: 'marcada', contato_id: null, negocio_id: null, criado_em: d.agora(), token_hash: await hashToken(token), idioma: p.idioma === 'en' ? 'en' : 'pt', fuso: fusoValido(p.fuso) })
  const c = await entregarConversa(d, base, r)
  await enviar(d, email, montarConfirmacaoConversa(c, r, linkGerenciar(token), 'marcada'))
  await enviar(d, r.email, montarAvisoRepresentante('nova', c, r))
  return { ok: true, quando: c.inicio.toISOString(), dia: diaDe(c.inicio), semana_dia: DIAS[_interno.semanaDia(diaDe(c.inicio))], hora: horaDe(c.inicio), representante: nomePublico(r), email }
}

async function pelaChave(d: DepsConversa, token: unknown) {
  const t = typeof token === 'string' ? token.trim() : ''
  const c = /^[A-Za-z0-9_-]{20,100}$/.test(t) ? await d.store.conversaPorToken(await hashToken(t)) : null
  const vencido = () => new ErroRegra('link_vencido', 'Este link não vale mais. Se quiser, marque uma conversa nova no site.', 404)
  if (!c || c.situacao === 'cancelada' || c.inicio <= d.agora()) throw vencido()
  const r = c.representante_id ? (await d.store.listarRepresentantes()).find((x) => x.id === c.representante_id) ?? null : null
  return { c, r, token: t }
}

/** A página do link do e-mail: a conversa e com quem. Só o primeiro nome do cliente volta (o resto ele já sabe). */
export async function verPeloLink(d: DepsConversa, p: { token?: unknown }) {
  const { c, r } = await pelaChave(d, p.token)
  return { nome: c.nome.split(' ')[0], quando: c.inicio.toISOString(), dia: diaDe(c.inicio), semana_dia: DIAS[_interno.semanaDia(diaDe(c.inicio))], hora: horaDe(c.inicio), representante: r ? nomePublico(r) : null, situacao: c.situacao, idioma: c.idioma ?? 'pt' }
}

/** Horários para trocar: os do mesmo representante, ou os dos outros ("outros": true). */
export async function horariosParaTrocar(d: DepsConversa, p: { token?: unknown; outros?: unknown }) {
  const { c, r } = await pelaChave(d, p.token)
  if (p.outros === true || !r) return horariosDoSite(d, { excluir: r ? [r.codigo] : [] })
  const h = await horariosDoSite(d, { codigo: r.codigo })
  // O horário atual dela não aparece como opção.
  return { ...h, horarios: h.horarios.filter((x) => x.inicio !== c.inicio.toISOString()) }
}

/** O cliente troca o horário (com o mesmo representante ou com outro). */
export async function trocarPeloLink(d: DepsConversa, p: { token?: unknown; inicio?: unknown; codigo?: unknown }) {
  const { c, r: antigo, token } = await pelaChave(d, p.token)
  const inicio = typeof p.inicio === 'string' ? new Date(p.inicio) : null
  const codigo = limparCodigo(p.codigo)
  if (!inicio || Number.isNaN(inicio.getTime()) || !codigo) throw new ErroRegra('horario_invalido', 'Escolha um dos horários da lista.')
  const novo = await repLivreNo(d, codigo, inicio, c.id)
  if (!novo) throw ocupado()
  const mesmo = antigo?.id === novo.id
  let atual: ConversaMarcada = (await d.store.atualizarConversa(c.id, { inicio, fim: new Date(inicio.getTime() + DURACAO_MS), lembrete_1d_em: null, lembrete_1h_em: null, ...(antigo ? {} : { situacao: 'marcada' as const }) }))!
  if (mesmo) {
    if (atual.negocio_id) await d.store.atualizarNegocioRep(novo.id, atual.negocio_id, { prazo: diaDe(inicio) })
  } else {
    if (antigo) await _interno.tirarDoQuadro(d, antigo.id, atual)
    atual = await entregarConversa(d, atual, novo)
  }
  await enviar(d, atual.email, montarConfirmacaoConversa(atual, novo, linkGerenciar(token), mesmo ? 'trocada' : 'passou'))
  if (mesmo) await enviar(d, novo.email, montarAvisoRepresentante('trocou', atual, novo))
  else {
    if (antigo) await enviar(d, antigo.email, montarAvisoRepresentante('saiu', c, antigo))
    await enviar(d, novo.email, montarAvisoRepresentante('nova', atual, novo))
  }
  return { ok: true, quando: atual.inicio.toISOString(), dia: diaDe(atual.inicio), semana_dia: DIAS[_interno.semanaDia(diaDe(atual.inicio))], hora: horaDe(atual.inicio), representante: nomePublico(novo) }
}

/** O cliente desmarca: o horário volta a ficar livre, o cartão sai do quadro e o representante é avisado. */
export async function desmarcarPeloLink(d: DepsConversa, p: { token?: unknown }) {
  const { c, r } = await pelaChave(d, p.token)
  if (r) await _interno.tirarDoQuadro(d, r.id, c)
  await d.store.atualizarConversa(c.id, { situacao: 'cancelada', negocio_id: null })
  if (r) await enviar(d, r.email, montarAvisoRepresentante('desmarcou', c, r))
  return { ok: true }
}

/** "Falar agora no WhatsApp": só aparece com alguém disponível (ligou há menos de 2 horas). Volta o primeiro nome e o número dele. */
export async function falarAgora(d: DepsConversa, p: { codigo?: unknown } = {}) {
  const agora = d.agora()
  const disp = (await d.store.listarRepresentantes()).filter((r) => r.situacao === 'ativo' && !r.convite_pendente && r.telefone && r.disponivel_ate && r.disponivel_ate > agora)
  const codigo = limparCodigo(p.codigo)
  const r = disp.find((x) => x.codigo === codigo) ?? disp.sort((a, b) => (a.ultima_conversa_em?.getTime() ?? 0) - (b.ultima_conversa_em?.getTime() ?? 0))[0]
  if (!r) return { disponivel: false as const }
  const dig = r.telefone!.replace(/\D/g, '')
  return { disponivel: true as const, nome: r.nome, whatsapp: dig.length === 10 || dig.length === 11 ? `55${dig}` : dig }
}

/** Agendador (a cada 10 min): lembretes de 1 dia e de 1 hora antes, uma vez por conversa. */
export async function lembrarConversas(d: DepsConversa) {
  const agora = d.agora()
  const cs = (await d.store.conversasEntre(agora, new Date(agora.getTime() + 25 * 3600_000))).filter((c) => c.situacao === 'marcada' && c.representante_id)
  const reps = await d.store.listarRepresentantes()
  let enviados = 0
  for (const c of cs) {
    const r = reps.find((x) => x.id === c.representante_id)
    if (!r) continue
    const falta = c.inicio.getTime() - agora.getTime()
    // O token não é guardado (só o hash): o lembrete aponta para o botão do e-mail de confirmação.
    if (falta <= 65 * 60_000 && !c.lembrete_1h_em) {
      await d.store.atualizarConversa(c.id, { lembrete_1h_em: agora, lembrete_1d_em: c.lembrete_1d_em ?? agora })
      await enviar(d, c.email, montarLembreteConversa(c, r, '1h')); enviados++
    } else if (falta > 2 * 3600_000 && falta <= 24 * 3600_000 && !c.lembrete_1d_em) {
      await d.store.atualizarConversa(c.id, { lembrete_1d_em: agora })
      await enviar(d, c.email, montarLembreteConversa(c, r, '1d')); enviados++
    }
  }
  return { ok: true, enviados }
}

/** Avisos ao cliente quando o REPRESENTANTE mexe (passou, trocou de horário, ninguém livre). Ligado em DepsAgenda.avisarConversa. */
export function avisosDoRepresentante(d: DepsConversa): (tipo: AvisoConversa, c: ConversaMarcada, r: Representante | null) => Promise<void> {
  return async (tipo, c, r) => {
    // Reunião marcada pelo próprio representante, com alguém sem e-mail: quem avisa é ele (WhatsApp).
    if (!c.email) return
    // O token não é guardado: o cliente recebe um link novo, que passa a valer no lugar do antigo.
    const token = (d.novoToken ?? tokenAleatorio)()
    await d.store.atualizarConversa(c.id, { token_hash: await hashToken(token), lembrete_1d_em: null, lembrete_1h_em: null })
    if (tipo === 'sem_representante' || !r) return enviar(d, c.email, montarSemRepresentante(c, linkGerenciar(token)))
    await enviar(d, c.email, montarConfirmacaoConversa(c, r, linkGerenciar(token), tipo === 'trocou' ? 'trocada' : 'passou'))
    if (tipo === 'passou') await enviar(d, r.email, montarAvisoRepresentante('nova' as AvisoRep, c, r))
  }
}

export const _conversaInterno = { HORARIOS_PADRAO }
