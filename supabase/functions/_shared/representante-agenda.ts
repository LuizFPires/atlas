// M92 — Agenda do representante e conversa marcada (Luiz, 04/12/2026; telas r1, r2 e r3 aprovadas; construção 12/12/2026).
// Regras fixas (sem IA): o representante diz os dias e as horas em que atende; horário travado nunca é oferecido;
// cada conversa nova vai para o próximo da vez (quem recebeu há mais tempo); "Estou disponível agora" desliga sozinho em 2 horas.
// Toda rota de pessoa começa em `representanteLogado` e só mexe no que é de quem entrou (o que é de outro responde 404).
import type { DepsAdmin } from './admin.ts'
import { posicaoAoSoltar } from './representante-crm.ts'
import { representanteLogado } from './representante-painel.ts'
import { type ConversaMarcada, ErroRegra, type HorariosRep, type Representante, type TravaRep } from './tipos.ts'

/** Aviso ao cliente quando a conversa muda de mãos ou de horário (e-mail; ligado na parte do site). */
export type AvisoConversa = 'passou' | 'trocou' | 'sem_representante'
export type DepsAgenda = Pick<DepsAdmin, 'store' | 'agora' | 'autenticarPortal'> & {
  avisarConversa?: (tipo: AvisoConversa, c: ConversaMarcada, rep: Representante | null) => Promise<void>
}

const FUSO_MS = 3 * 3600_000 // Brasília (UTC−3, sem horário de verão)
const HORA = 3600_000
const DIA = 24 * HORA
export const DURACAO_MS = HORA
export const DISPONIVEL_MS = 2 * HORA
/** Conversa nova só a partir de 1 hora depois de agora (o representante precisa ver e se preparar). */
export const ANTECEDENCIA_MS = HORA
/** Luiz, 13/12/2026: até 3 pessoas por horário, juntas numa chamada de vídeo do representante. */
export const CAPACIDADE = 3
export const HORARIOS_PADRAO: HorariosRep = { dias: [1, 2, 3, 4, 5], inicio: '09:00', fim: '17:00' }
const MAX_TRAVA_DIAS = 120
const DIAS_SEMANA = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']

const DATA_RE = /^\d{4}-\d{2}-\d{2}$/
const HORA_RE = /^([01]\d|2[0-3]):([0-5]\d)$/
const minutos = (h: string) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5))

/** Meia-noite (Brasília) do dia "AAAA-MM-DD", como instante. */
export function meiaNoite(dia: string): Date {
  const [a, m, d] = dia.split('-').map(Number)
  return new Date(Date.UTC(a, m - 1, d) + FUSO_MS)
}
/** O dia (Brasília) de um instante, "AAAA-MM-DD". */
export const diaDe = (t: Date) => new Date(t.getTime() - FUSO_MS).toISOString().slice(0, 10)
const semanaDia = (dia: string) => new Date(`${dia}T12:00:00Z`).getUTCDay()
const somarDias = (dia: string, n: number) => new Date(Date.parse(`${dia}T12:00:00Z`) + n * DIA).toISOString().slice(0, 10)
// Luiz, 19/12/2026: mensagens prontas em inglês para quem recebe em inglês; o horário no fuso do representante (ou Brasília).
const DIAS_EN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
function quandoEn(t: Date, fuso: string | null | undefined, comData: boolean): string {
  const tz = fuso || 'America/Sao_Paulo'
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, weekday: 'long', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(t).map((x) => [x.type, x.value]))
  const dia = DIAS_EN.includes(p.weekday) ? p.weekday : DIAS_EN[t.getUTCDay()]
  return comData ? `on ${dia}, ${p.month}/${p.day}, at ${p.hour}:${p.minute}` : `on ${dia} at ${p.hour}:${p.minute}`
}

export const horaDe = (t: Date) => {
  const x = new Date(t.getTime() - FUSO_MS)
  return `${x.getUTCHours()}h${String(x.getUTCMinutes()).padStart(2, '0')}`
}
/** A segunda-feira (Brasília) da semana do instante. */
export const segundaDa = (t: Date) => { const dia = diaDe(t); return somarDias(dia, -((semanaDia(dia) + 6) % 7)) }

const dataValida = (dia: string) => DATA_RE.test(dia) && diaDe(meiaNoite(dia)) === dia

/** Os começos de conversa de um dia, conforme os horários (de hora em hora, a partir do início). */
export function slotsDoDia(h: HorariosRep, dia: string): Date[] {
  if (!h.dias.includes(semanaDia(dia))) return []
  const base = meiaNoite(dia).getTime()
  const fora: Date[] = []
  const dur = DURACAO_MS / 60_000
  // Intervalos (almoço, treino…): o horário que encosta neles não existe.
  const pausas = (h.pausas ?? []).map((p) => [minutos(p.das), minutos(p.ate)] as const)
  for (let m = minutos(h.inicio); m + dur <= minutos(h.fim); m += dur) {
    if (pausas.some(([a, b]) => m < b && a < m + dur)) continue
    fora.push(new Date(base + m * 60_000))
  }
  return fora
}

const choca = (ini: Date, fim: Date, a: Date, b: Date) => ini < b && a < fim
const travado = (ini: Date, travas: TravaRep[]) => travas.find((t) => choca(ini, new Date(ini.getTime() + DURACAO_MS), t.inicio, t.fim)) ?? null
const noHorario = (ini: Date, cs: ConversaMarcada[]) => cs.filter((c) => c.situacao === 'marcada' && choca(ini, new Date(ini.getTime() + DURACAO_MS), c.inicio, c.fim))
/** O horário está cheio (3 pessoas marcadas). */
const lotado = (ini: Date, cs: ConversaMarcada[]) => noHorario(ini, cs).length >= CAPACIDADE

/** Horários livres de um representante entre dois dias (inclusive), a partir de agora + antecedência. */
export function livresDoRep(r: Representante, de: string, ate: string, travas: TravaRep[], conversas: ConversaMarcada[], agora: Date): Date[] {
  const h = r.horarios ?? HORARIOS_PADRAO
  const limite = agora.getTime() + ANTECEDENCIA_MS
  const minhas = conversas.filter((c) => c.representante_id === r.id)
  const fora: Date[] = []
  for (let dia = de; dia <= ate; dia = somarDias(dia, 1)) {
    for (const s of slotsDoDia(h, dia)) if (s.getTime() >= limite && !travado(s, travas) && !lotado(s, minhas)) fora.push(s)
  }
  return fora
}

/** Recebe conversa pelo site: ativo, convite aceito e com a sala de vídeo salva. */
export const atende = (r: Representante) => r.situacao === 'ativo' && !r.convite_pendente && !!r.sala_video

/**
 * O próximo da vez para um horário: entre quem atende e está livre nele, quem recebeu conversa há mais tempo (ou nunca).
 * Empate: quem entrou primeiro no programa.
 */
export async function proximoDaVez(d: Pick<DepsAgenda, 'store' | 'agora'>, inicio: Date, excluir: string[] = []): Promise<Representante | null> {
  const reps = (await d.store.listarRepresentantes()).filter((r) => atende(r) && !excluir.includes(r.id))
  const dia = diaDe(inicio)
  const conversas = await d.store.conversasEntre(meiaNoite(dia), meiaNoite(somarDias(dia, 1)))
  const livres: Representante[] = []
  for (const r of reps) {
    const h = r.horarios ?? HORARIOS_PADRAO
    if (!slotsDoDia(h, dia).some((s) => s.getTime() === inicio.getTime())) continue
    const travas = await d.store.travasDoRep(r.id)
    if (travado(inicio, travas) || lotado(inicio, conversas.filter((c) => c.representante_id === r.id))) continue
    livres.push(r)
  }
  livres.sort((a, b) => (a.ultima_conversa_em?.getTime() ?? 0) - (b.ultima_conversa_em?.getTime() ?? 0) || a.criado_em.getTime() - b.criado_em.getTime())
  return livres[0] ?? null
}

const tituloDoNegocio = (c: ConversaMarcada) => `Conversa com ${c.nome}${c.resumo?.negocio ? ` · ${c.resumo.negocio}` : ''}`.slice(0, 120)

/** A conversa passa a ser deste representante: contato e cartão em "Conversa marcada" no quadro dele, e a vez dele anda. */
export async function entregarConversa(d: Pick<DepsAgenda, 'store' | 'agora'>, c: ConversaMarcada, r: Representante): Promise<ConversaMarcada> {
  const contato = await d.store.criarContatoRep({ representante_id: r.id, nome: c.nome, email: c.email, telefone: c.whatsapp, empresa: c.resumo?.negocio?.slice(0, 120) ?? null, cargo: null, cidade: c.cidade, uf: c.uf, situacao: 'novo', origem: 'site', criado_em: d.agora() })
  const coluna = (await d.store.negociosDoRep(r.id)).filter((n) => n.etapa === 'conversa_marcada')
  const ultima = coluna.reduce<number | undefined>((m, n) => (m === undefined || n.posicao > m ? n.posicao : m), undefined)
  const negocio = await d.store.criarNegocioRep({ representante_id: r.id, contato_id: contato.id, titulo: tituloDoNegocio(c), valor: 0, etapa: 'conversa_marcada', prazo: diaDe(c.inicio), posicao: posicaoAoSoltar(ultima, undefined), criado_em: d.agora(), etapas_em: { conversa_marcada: d.agora().toISOString() } })
  await d.store.atualizarRepresentante(r.id, { ultima_conversa_em: d.agora() })
  return (await d.store.atualizarConversa(c.id, { representante_id: r.id, situacao: 'marcada', contato_id: contato.id, negocio_id: negocio.id })) ?? c
}

/** Tira a conversa de quem não vai atender: o cartão ainda em "Conversa marcada" sai do quadro dele (o contato fica). */
async function tirarDoQuadro(d: Pick<DepsAgenda, 'store'>, repId: string, c: ConversaMarcada) {
  if (!c.negocio_id) return
  const n = (await d.store.negociosDoRep(repId)).find((x) => x.id === c.negocio_id)
  if (n && n.etapa === 'conversa_marcada') await d.store.apagarNegocioRep(repId, n.id)
}

/** Passa a conversa para o próximo da vez no MESMO horário; sem ninguém, fica "sem representante" (o Luiz vê no admin). */
async function passarAdiante(d: DepsAgenda, c: ConversaMarcada, de: Representante): Promise<{ para: Representante | null }> {
  await tirarDoQuadro(d, de.id, c)
  const para = await proximoDaVez(d, c.inicio, [de.id])
  if (para) {
    const nova = await entregarConversa(d, c, para)
    await d.avisarConversa?.('passou', nova, para)
    return { para }
  }
  const sem = (await d.store.atualizarConversa(c.id, { representante_id: null, situacao: 'sem_representante', contato_id: null, negocio_id: null })) ?? c
  await d.avisarConversa?.('sem_representante', sem, null)
  return { para: null }
}

function podeEscrever(r: Representante) {
  if (r.situacao !== 'ativo') throw new ErroRegra('agenda_fechada', 'A sua agenda está fechada enquanto a sua parceria não estiver ativa.', 403)
}
const semConversa = () => new ErroRegra('conversa_nao_encontrada', 'Não achei essa conversa. Volte à agenda e abra de novo.', 404)
const texto = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')

const conversaParaFora = (c: ConversaMarcada) => ({
  id: c.id, inicio: c.inicio.toISOString(), dia: diaDe(c.inicio), hora: horaDe(c.inicio), semana_dia: DIAS_SEMANA[semanaDia(diaDe(c.inicio))],
  nome: c.nome, email: c.email, whatsapp: c.whatsapp, cidade: c.cidade, uf: c.uf, resumo: c.resumo, negocio_id: c.negocio_id,
})
const travaParaFora = (t: TravaRep) => ({ id: t.id, motivo: t.motivo ?? null, inicio: t.inicio.toISOString(), fim: t.fim.toISOString(), de: diaDe(t.inicio), ate: diaDe(new Date(t.fim.getTime() - 1)), das: horaDe(t.inicio), ate_hora: horaDe(t.fim) })

/** A agenda de quem entrou: horários, "disponível agora", travas futuras, próximas conversas e a semana pedida (padrão: esta). */
export async function verAgenda(d: DepsAgenda, jwt: string, p: { semana?: unknown; de?: unknown; dias?: unknown } = {}) {
  const r = await representanteLogado(d, jwt)
  const agora = d.agora()
  // Agenda em grade (13/12/2026): a tela pede um dia, a semana ou o mês (de + quantos dias, até 42).
  const segunda = typeof p.de === 'string' && dataValida(p.de) ? p.de : typeof p.semana === 'string' && dataValida(p.semana) ? segundaDa(meiaNoite(p.semana)) : segundaDa(agora)
  const nDias = typeof p.dias === 'number' && Number.isInteger(p.dias) && p.dias >= 1 && p.dias <= 42 ? p.dias : 7
  const h = r.horarios ?? HORARIOS_PADRAO
  const travas = (await d.store.travasDoRep(r.id)).filter((t) => t.fim > agora)
  const proximas = (await d.store.conversasEntre(new Date(agora.getTime() - DURACAO_MS), new Date(agora.getTime() + 60 * DIA))).filter((c) => c.representante_id === r.id && c.situacao === 'marcada')
  const daSemana = (await d.store.conversasEntre(meiaNoite(segunda), meiaNoite(somarDias(segunda, nDias)))).filter((c) => c.representante_id === r.id && c.situacao === 'marcada')
  const todasTravas = await d.store.travasDoRep(r.id)
  const dias = Array.from({ length: nDias }, (_, i) => somarDias(segunda, i)).map((dia) => {
    const slots = slotsDoDia(h, dia)
    const cs = daSemana.filter((c) => diaDe(c.inicio) === dia)
    const inicios = new Set([...slots.map((s) => s.getTime()), ...cs.map((c) => c.inicio.getTime())])
    const itens = [...inicios].sort((a, b) => a - b).map((t) => {
      const ini = new Date(t)
      const juntas = noHorario(ini, cs).filter((c) => c.inicio.getTime() === t)
      const tr = travado(ini, todasTravas)
      return juntas.length
        ? { inicio: ini.toISOString(), hora: horaDe(ini), tipo: 'marcada' as const, nome: juntas[0].nome, conversa_id: juntas[0].id, pessoas: juntas.length, vagas: CAPACIDADE }
        : tr ? { inicio: ini.toISOString(), hora: horaDe(ini), tipo: 'travado' as const, trava_id: tr.id, motivo: tr.motivo ?? null } : { inicio: ini.toISOString(), hora: horaDe(ini), tipo: ini.getTime() < agora.getTime() ? ('passou' as const) : ('livre' as const) }
    })
    const diaInteiro = slots.length > 0 && slots.every((s) => travado(s, todasTravas))
    return { dia, semana_dia: DIAS_SEMANA[semanaDia(dia)], atende: slots.length > 0, dia_inteiro_travado: diaInteiro, itens }
  })
  const ligado = !!r.disponivel_ate && r.disponivel_ate > agora
  return {
    horarios: h,
    sala_video: r.sala_video ?? null,
    capacidade: CAPACIDADE,
    disponivel_ate: ligado ? r.disponivel_ate!.toISOString() : null,
    tem_whatsapp: !!r.telefone,
    semana: { de: segunda, ate: somarDias(segunda, nDias - 1), dias },
    hoje: diaDe(agora),
    agora: agora.toISOString(),
    proximas: proximas.map(conversaParaFora),
    travas: travas.map(travaParaFora),
  }
}

export async function salvarHorarios(d: DepsAgenda, jwt: string, p: { dias?: unknown; inicio?: unknown; fim?: unknown; pausas?: unknown }) {
  const r = await representanteLogado(d, jwt)
  podeEscrever(r)
  const dias = Array.isArray(p.dias) ? [...new Set(p.dias.filter((x): x is number => Number.isInteger(x) && x >= 0 && x <= 6))].sort() : []
  const inicio = typeof p.inicio === 'string' && HORA_RE.test(p.inicio) ? p.inicio : ''
  const fim = typeof p.fim === 'string' && HORA_RE.test(p.fim) ? p.fim : ''
  if (!dias.length) throw new ErroRegra('dias_obrigatorios', 'Marque pelo menos um dia em que você atende.')
  if (!inicio || !fim) throw new ErroRegra('hora_invalida', 'Escolha a hora de começar e a de terminar.')
  if (minutos(fim) - minutos(inicio) < DURACAO_MS / 60_000) throw new ErroRegra('hora_invalida', 'O fim precisa ser pelo menos 1 hora depois do começo.')
  const brutas = Array.isArray(p.pausas) ? p.pausas : []
  const MSG_INTERVALO = 'Confira os intervalos: cada um começa antes de terminar, e são no máximo 4.'
  if (brutas.length > 4) throw new ErroRegra('intervalo_invalido', MSG_INTERVALO)
  const pausas: Array<{ das: string; ate: string }> = []
  for (const x of brutas) {
    const das = (x as { das?: unknown })?.das, ate = (x as { ate?: unknown })?.ate
    if (typeof das !== 'string' || typeof ate !== 'string' || !HORA_RE.test(das) || !HORA_RE.test(ate) || minutos(ate) <= minutos(das)) throw new ErroRegra('intervalo_invalido', MSG_INTERVALO)
    // Intervalo fora do horário de atendimento não muda nada: não guarda.
    if (minutos(ate) <= minutos(inicio) || minutos(das) >= minutos(fim)) continue
    pausas.push({ das, ate })
  }
  pausas.sort((a, b) => minutos(a.das) - minutos(b.das))
  const horarios: HorariosRep = { dias, inicio, fim, ...(pausas.length ? { pausas } : {}) }
  await d.store.atualizarRepresentante(r.id, { horarios })
  return { horarios }
}

const SALA_RE = /^https:\/\/[a-z0-9.-]+\.[a-z]{2,}(\/[^\s<>"']*)?$/i
/** A sala de vídeo fixa do representante (Google Meet, Zoom, Teams…). Só link https; vazio apaga (e ele deixa de receber pelo site). */
export async function salvarSala(d: DepsAgenda, jwt: string, p: { sala?: unknown }) {
  const r = await representanteLogado(d, jwt)
  podeEscrever(r)
  const sala = typeof p.sala === 'string' ? p.sala.trim() : ''
  if (sala && (sala.length > 300 || !SALA_RE.test(sala))) throw new ErroRegra('sala_invalida', 'Cole o link da sua sala de vídeo, começando com https:// (por exemplo, https://meet.google.com/abc-defg-hij).')
  await d.store.atualizarRepresentante(r.id, { sala_video: sala || null })
  return { sala_video: sala || null }
}

/** "Estou disponível agora": liga por 2 horas (desliga sozinho) ou desliga na hora. */
export async function ficarDisponivel(d: DepsAgenda, jwt: string, p: { ligado?: unknown }) {
  const r = await representanteLogado(d, jwt)
  podeEscrever(r)
  if (p.ligado === true && !r.telefone) throw new ErroRegra('sem_whatsapp', 'Para atender pelo WhatsApp, o seu cadastro precisa ter um telefone. Peça ao Atlas pela Ajuda.')
  const ate = p.ligado === true ? new Date(d.agora().getTime() + DISPONIVEL_MS) : null
  await d.store.atualizarRepresentante(r.id, { disponivel_ate: ate })
  return { disponivel_ate: ate ? ate.toISOString() : null }
}

/**
 * Travar um horário (um dia, das… até…), um dia inteiro ou vários dias seguidos.
 * Com conversa marcada no período e sem decisão, devolve as conversas para o representante escolher:
 * "manter" (atende essas e trava o resto) ou "passar" (vão para o próximo da vez, no mesmo horário, com aviso ao cliente).
 */
export async function travar(d: DepsAgenda, jwt: string, p: { de?: unknown; ate?: unknown; das?: unknown; ate_hora?: unknown; conflitos?: unknown; motivo?: unknown }) {
  const r = await representanteLogado(d, jwt)
  podeEscrever(r)
  const de = typeof p.de === 'string' && dataValida(p.de) ? p.de : ''
  const ate = typeof p.ate === 'string' && p.ate ? (dataValida(p.ate) ? p.ate : '') : de
  if (!de || !ate) throw new ErroRegra('data_invalida', 'Escolha o dia (ou os dias) que você quer travar.')
  if (ate < de) throw new ErroRegra('data_invalida', 'O último dia precisa ser depois do primeiro.')
  const agora = d.agora()
  let inicio = meiaNoite(de)
  let fim = meiaNoite(somarDias(ate, 1))
  const das = typeof p.das === 'string' ? p.das : ''
  const ateHora = typeof p.ate_hora === 'string' ? p.ate_hora : ''
  if (das || ateHora) {
    if (de !== ate) throw new ErroRegra('data_invalida', 'Horário travado é dentro de um dia só. Para vários dias, trave os dias inteiros.')
    if (!HORA_RE.test(das) || !HORA_RE.test(ateHora) || minutos(ateHora) <= minutos(das)) throw new ErroRegra('hora_invalida', 'Escolha a hora de começar e uma hora de terminar depois dela.')
    inicio = new Date(meiaNoite(de).getTime() + minutos(das) * 60_000)
    fim = new Date(meiaNoite(de).getTime() + minutos(ateHora) * 60_000)
  }
  if (fim <= agora) throw new ErroRegra('data_invalida', 'Esse horário já passou.')
  if ((fim.getTime() - inicio.getTime()) / DIA > MAX_TRAVA_DIAS) throw new ErroRegra('data_invalida', `Dá para travar no máximo ${MAX_TRAVA_DIAS} dias de uma vez.`)
  const marcadas = (await d.store.conversasEntre(new Date(inicio.getTime() - DURACAO_MS), fim)).filter((c) => c.representante_id === r.id && c.situacao === 'marcada' && choca(c.inicio, c.fim, inicio, fim) && c.inicio > agora)
  const escolha = p.conflitos === 'manter' || p.conflitos === 'passar' ? p.conflitos : null
  if (marcadas.length && !escolha) return { precisa_decidir: true as const, conversas: marcadas.map(conversaParaFora) }
  const passadas: Array<{ id: string; para: string | null }> = []
  if (escolha === 'passar') {
    for (const c of marcadas) { const { para } = await passarAdiante(d, c, r); passadas.push({ id: c.id, para: para ? para.nome.split(' ')[0] : null }) }
  }
  const t = await d.store.criarTravaRep({ representante_id: r.id, inicio, fim, criado_em: agora, motivo: texto(p.motivo, 60) || null })
  return { trava: travaParaFora(t), mantidas: escolha === 'manter' ? marcadas.length : 0, passadas }
}

export async function destravar(d: DepsAgenda, jwt: string, p: { id?: unknown }) {
  const r = await representanteLogado(d, jwt)
  podeEscrever(r)
  if (typeof p.id !== 'string' || !(await d.store.apagarTravaRep(r.id, p.id))) throw new ErroRegra('trava_nao_encontrada', 'Não achei esse horário travado. Volte à agenda e abra de novo.', 404)
  return { ok: true }
}

async function minhaConversa(d: DepsAgenda, r: Representante, id: unknown) {
  const c = typeof id === 'string' ? await d.store.conversaPorId(id) : null
  if (!c || c.representante_id !== r.id || c.situacao !== 'marcada') throw semConversa()
  return c
}

/** A conversa marcada: resumo, contato e a mensagem pronta do WhatsApp com o link de venda de quem atende. */
export async function verConversa(d: DepsAgenda, jwt: string, p: { id?: unknown }) {
  const r = await representanteLogado(d, jwt)
  const c = await minhaConversa(d, r, p.id)
  const primeiro = c.nome.split(' ')[0]
  const link = `https://atlas-ia.app.br/r/${r.codigo}`
  const juntas = (await d.store.conversasEntre(c.inicio, new Date(c.inicio.getTime() + 1))).filter((x) => x.id !== c.id && x.representante_id === r.id && x.situacao === 'marcada')
  return {
    conversa: conversaParaFora(c),
    no_mesmo_horario: juntas.map(conversaParaFora),
    sala_video: r.sala_video ?? null,
    link_venda: link,
    ...((c.idioma ?? r.idioma) === 'en'
      ? {
          mensagem_whatsapp: `Hi, ${primeiro}! This is ${r.nome.split(' ')[0]}, from Atlas. We agreed to talk ${quandoEn(c.inicio, r.fuso, false)}${r.sala_video ? `, by video: ${r.sala_video}` : ''}. Whenever you want to subscribe, use my link: ${link}`,
          mensagem_link: `Hi, ${primeiro}! Here is my Atlas link. If you subscribe through it, I keep helping you along: ${link}`,
        }
      : {
          mensagem_whatsapp: `Oi, ${primeiro}! Aqui é ${r.nome.split(' ')[0]}, do Atlas. Combinamos de conversar ${DIAS_SEMANA[semanaDia(diaDe(c.inicio))].toLowerCase()}, às ${horaDe(c.inicio)}${r.sala_video ? `, por vídeo: ${r.sala_video}` : ''}. Quando quiser assinar, use o meu link: ${link}`,
          mensagem_link: `Oi, ${primeiro}! Este é o meu link do Atlas. Assinando por ele, eu continuo te acompanhando: ${link}`,
        }),
  }
}

/** "Não consigo atender": vai para o próximo da vez, no mesmo horário, e o cliente é avisado. */
export async function naoConsigoAtender(d: DepsAgenda, jwt: string, p: { id?: unknown }) {
  const r = await representanteLogado(d, jwt)
  const c = await minhaConversa(d, r, p.id)
  const { para } = await passarAdiante(d, c, r)
  return { ok: true, para: para ? para.nome.split(' ')[0] : null }
}

/** Trocar o horário: só para um horário livre dele; o cliente é avisado. */
export async function trocarHorario(d: DepsAgenda, jwt: string, p: { id?: unknown; inicio?: unknown }) {
  const r = await representanteLogado(d, jwt)
  podeEscrever(r)
  const c = await minhaConversa(d, r, p.id)
  const novo = typeof p.inicio === 'string' ? new Date(p.inicio) : null
  if (!novo || Number.isNaN(novo.getTime())) throw new ErroRegra('horario_invalido', 'Escolha um dos horários livres.')
  const dia = diaDe(novo)
  const outras = (await d.store.conversasEntre(meiaNoite(dia), meiaNoite(somarDias(dia, 1)))).filter((x) => x.id !== c.id)
  const livres = livresDoRep(r, dia, dia, await d.store.travasDoRep(r.id), outras, d.agora())
  if (!livres.some((s) => s.getTime() === novo.getTime())) throw new ErroRegra('horario_ocupado', 'Esse horário não está livre na sua agenda. Escolha outro.', 409)
  const nova = (await d.store.atualizarConversa(c.id, { inicio: novo, fim: new Date(novo.getTime() + DURACAO_MS) }))!
  if (nova.negocio_id) await d.store.atualizarNegocioRep(r.id, nova.negocio_id, { prazo: dia })
  await d.avisarConversa?.('trocou', nova, r)
  return { conversa: conversaParaFora(nova) }
}

/** Horários livres dele nos próximos 14 dias (para "Trocar o horário"). */
export async function meusLivres(d: DepsAgenda, jwt: string) {
  const r = await representanteLogado(d, jwt)
  const agora = d.agora()
  const de = diaDe(agora)
  const ate = somarDias(de, 13)
  const cs = await d.store.conversasEntre(meiaNoite(de), meiaNoite(somarDias(ate, 1)))
  return { livres: livresDoRep(r, de, ate, await d.store.travasDoRep(r.id), cs, agora).map((s) => ({ inicio: s.toISOString(), dia: diaDe(s), semana_dia: DIAS_SEMANA[semanaDia(diaDe(s))], hora: horaDe(s) })) }
}

const ABERTAS: readonly string[] = ['novo', 'conversa_marcada', 'conversando', 'proposta', 'negociacao']

/**
 * Luiz, 13/12/2026 (12h48): o representante marca uma reunião tocando num horário dele (alguém da carteira ou alguém novo).
 * Vira conversa marcada dele (conta na vaga do horário) e o negócio aberto do contato anda para "Conversa marcada".
 * Quem avisa a pessoa é ele (mensagem pronta do WhatsApp): o Atlas não manda e-mail de confirmação nem lembrete.
 */
export async function marcarPeloRepresentante(d: DepsAgenda, jwt: string, p: { inicio?: unknown; contato_id?: unknown; nome?: unknown; whatsapp?: unknown }) {
  const r = await representanteLogado(d, jwt)
  podeEscrever(r)
  const agora = d.agora()
  const inicio = typeof p.inicio === 'string' ? new Date(p.inicio) : null
  if (!inicio || Number.isNaN(inicio.getTime()) || inicio <= agora) throw new ErroRegra('horario_invalido', 'Escolha um horário que ainda não passou.')
  const dia = diaDe(inicio)
  if (!slotsDoDia(r.horarios ?? HORARIOS_PADRAO, dia).some((s) => s.getTime() === inicio.getTime())) throw new ErroRegra('horario_invalido', 'Esse horário está fora do seu horário de atendimento. Mude em “Meus horários”.')
  const minhas = (await d.store.conversasEntre(meiaNoite(dia), meiaNoite(somarDias(dia, 1)))).filter((c) => c.representante_id === r.id)
  if (travado(inicio, await d.store.travasDoRep(r.id)) || lotado(inicio, minhas)) throw new ErroRegra('horario_ocupado', 'Esse horário não está livre na sua agenda. Escolha outro.', 409)
  let contato
  if (typeof p.contato_id === 'string' && p.contato_id) {
    contato = (await d.store.contatosDoRep(r.id)).find((c) => c.id === p.contato_id)
    if (!contato) throw new ErroRegra('contato_nao_encontrado', 'Não achei esse contato na sua carteira.', 404)
  } else {
    const nome = texto(p.nome, 120)
    if (nome.length < 2) throw new ErroRegra('nome_obrigatorio', 'Escreva o nome de quem vai conversar com você.')
    contato = await d.store.criarContatoRep({ representante_id: r.id, nome, email: null, telefone: texto(p.whatsapp, 30) || null, empresa: null, cargo: null, cidade: null, uf: null, situacao: 'novo', origem: 'manual', criado_em: agora })
  }
  const negocios = await d.store.negociosDoRep(r.id)
  const aberto = negocios.filter((n) => n.contato_id === contato.id && ABERTAS.includes(n.etapa)).sort((a, b) => b.criado_em.getTime() - a.criado_em.getTime())[0]
  let negocio
  if (aberto) negocio = (await d.store.atualizarNegocioRep(r.id, aberto.id, { etapa: 'conversa_marcada', prazo: dia, etapas_em: aberto.etapas_em?.conversa_marcada ? aberto.etapas_em : { ...aberto.etapas_em, conversa_marcada: agora.toISOString() } }))!
  else {
    const ultima = negocios.filter((n) => n.etapa === 'conversa_marcada').reduce<number | undefined>((m, n) => (m === undefined || n.posicao > m ? n.posicao : m), undefined)
    negocio = await d.store.criarNegocioRep({ representante_id: r.id, contato_id: contato.id, titulo: `Conversa com ${contato.nome}`.slice(0, 120), valor: 0, etapa: 'conversa_marcada', prazo: dia, posicao: posicaoAoSoltar(ultima, undefined), criado_em: agora, etapas_em: { conversa_marcada: agora.toISOString() } })
  }
  const c = await d.store.criarConversa({ representante_id: r.id, inicio, fim: new Date(inicio.getTime() + DURACAO_MS), nome: contato.nome, email: contato.email ?? '', whatsapp: contato.telefone ?? '', cidade: contato.cidade, uf: contato.uf, resumo: null, situacao: 'marcada', contato_id: contato.id, negocio_id: negocio.id, criado_em: agora, lembrete_1d_em: agora, lembrete_1h_em: agora, idioma: r.idioma === 'en' ? 'en' : 'pt' })
  const primeiroNome = contato.nome.split(' ')[0]
  return {
    conversa: conversaParaFora(c),
    mensagem_whatsapp: r.idioma === 'en'
      ? `Hi, ${primeiroNome}! This is ${r.nome.split(' ')[0]}, from Atlas. We agreed to talk ${quandoEn(inicio, r.fuso, true)}${r.sala_video ? `, by video: ${r.sala_video}` : ''}. Talk soon!`
      : `Oi, ${primeiroNome}! Aqui é ${r.nome.split(' ')[0]}, do Atlas. Combinamos de conversar ${DIAS_SEMANA[semanaDia(dia)].toLowerCase()}, ${Number(dia.slice(8))}/${dia.slice(5, 7)}, às ${horaDe(inicio)}${r.sala_video ? `, por vídeo: ${r.sala_video}` : ''}. Até lá!`,
  }
}

export const _interno = { texto, somarDias, noHorario, lotado, travado, conversaParaFora, tirarDoQuadro, DIAS_SEMANA, semanaDia }
