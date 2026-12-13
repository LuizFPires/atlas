// M92 parte 3 — Ponte do site com o servidor para marcar, trocar e desmarcar a conversa com um representante.
// O token do link do e-mail chega no # do endereço (nunca vai para o servidor do site) e só é mandado no corpo das chamadas.
import { configCompra } from './compra'

export interface RepPublico { codigo: string; nome: string }
export interface Horario { inicio: string; dia: string; semana_dia: string; hora: string; representante: RepPublico; /** hora cheia (0–23) no fuso de quem vê */ h24?: number }
export interface Horarios { representante: RepPublico | null; horarios: Horario[] }
export interface ResumoCliente { negocio?: string; quer?: string; hoje?: string }
export interface DadosMarcar { inicio: string; codigo: string; nome: string; email: string; whatsapp: string; resumo?: ResumoCliente | null; idioma?: 'pt' | 'en'; fuso?: string }
export interface Marcada { quando: string; dia: string; semana_dia: string; hora: string; representante: RepPublico; email?: string }
export interface ConversaDoLink { nome: string; quando: string; dia: string; semana_dia: string; hora: string; representante: RepPublico | null; situacao: string; idioma?: 'pt' | 'en' }
export type Resp<T extends object = object> = ({ ok: true } & T) | { ok: false; mensagem: string; erro?: string }

export interface ConversaApi {
  horarios(codigo?: string | null): Promise<Resp<Horarios>>
  marcar(d: DadosMarcar): Promise<Resp<Marcada>>
  falarAgora(codigo?: string | null): Promise<Resp<{ disponivel: boolean; nome?: string; whatsapp?: string }>>
  ver(token: string): Promise<Resp<ConversaDoLink>>
  horariosTroca(token: string, outros: boolean): Promise<Resp<Horarios>>
  trocar(token: string, inicio: string, codigo: string): Promise<Resp<Marcada>>
  desmarcar(token: string): Promise<Resp>
}

const MSG_OFF = 'A agenda ainda não está aberta por aqui.'
const MSG_REDE = 'Sem conexão com o servidor. Veja a sua internet e tente de novo.'

export function criarConversaApi(cfg = configCompra(), f: typeof fetch = (...a) => fetch(...a)): ConversaApi {
  const chamar = async <T extends object>(rota: string, corpo: object = {}): Promise<Resp<T>> => {
    if (!cfg) return { ok: false, mensagem: MSG_OFF }
    try {
      const r = await f(`${cfg.api}${rota}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) })
      const j = (await r.json().catch(() => ({}))) as Record<string, unknown>
      if (!r.ok || j.erro) return { ok: false, erro: typeof j.erro === 'string' ? j.erro : undefined, mensagem: typeof j.mensagem === 'string' ? j.mensagem : 'Não deu certo agora. Tente de novo em instantes.' }
      return { ok: true, ...(j as T) }
    } catch { return { ok: false, mensagem: MSG_REDE } }
  }
  return {
    horarios: (codigo) => chamar<Horarios>('/conversa/horarios', codigo ? { codigo } : {}),
    marcar: (d) => chamar<Marcada>('/conversa/marcar', d),
    falarAgora: (codigo) => chamar('/conversa/falar-agora', codigo ? { codigo } : {}),
    ver: (token) => chamar<ConversaDoLink>('/conversa/ver', { token }),
    horariosTroca: (token, outros) => chamar<Horarios>('/conversa/horarios-troca', { token, outros }),
    trocar: (token, inicio, codigo) => chamar<Marcada>('/conversa/trocar', { token, inicio, codigo }),
    desmarcar: (token) => chamar('/conversa/desmarcar', { token }),
  }
}

/** As 3 sugestões prontas (opção C, aprovada pelo Luiz em 13/12/2026): o mais cedo, amanhã de manhã e amanhã à tarde.
 *  Sem amanhã de manhã ou de tarde, completa com os próximos horários (sem repetir). */
export function sugestoes(hs: Horario[], hoje: string, en = false): Array<{ rotulo: string; h: Horario }> {
  if (!hs.length) return []
  const amanha = new Date(Date.parse(`${hoje}T12:00:00Z`) + 86_400_000).toISOString().slice(0, 10)
  const horaNum = (h: Horario) => h.h24 ?? Number(h.hora.split('h')[0])
  const R = en ? ['The earliest', 'Tomorrow morning', 'Tomorrow afternoon', 'Another option'] : ['O mais cedo', 'Amanhã de manhã', 'Amanhã à tarde', 'Outra opção']
  const fora: Array<{ rotulo: string; h: Horario }> = [{ rotulo: R[0], h: hs[0] }]
  const usados = new Set([hs[0].inicio])
  const add = (rotulo: string, h: Horario | undefined) => { if (h && !usados.has(h.inicio)) { fora.push({ rotulo, h }); usados.add(h.inicio) } }
  add(R[1], hs.find((h) => h.dia === amanha && horaNum(h) < 12))
  add(R[2], hs.find((h) => h.dia === amanha && horaNum(h) >= 12))
  for (const h of hs) { if (fora.length >= 3) break; add(R[3], h) }
  // Na ordem do relógio, para a lista ler de cima para baixo.
  return fora.slice(0, 3).sort((a, b) => a.h.inicio.localeCompare(b.h.inicio))
}

const DIAS_PT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']
const DIAS_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const LONGO: Record<string, string> = { Dom: 'Domingo', Seg: 'Segunda', Ter: 'Terça', Qua: 'Quarta', Qui: 'Quinta', Sex: 'Sexta', Sáb: 'Sábado', Sun: 'Sunday', Mon: 'Monday', Tue: 'Tuesday', Wed: 'Wednesday', Thu: 'Thursday', Fri: 'Friday', Sat: 'Saturday' }
const MESES_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
/** "Terça, 15/12, às 10h00" ou "Tuesday, Dec 15, at 10:00 AM". */
export const quandoLongo = (h: { semana_dia: string; dia: string; hora: string }, en = false) =>
  en ? `${LONGO[h.semana_dia] ?? h.semana_dia}, ${MESES_EN[Number(h.dia.slice(5, 7)) - 1]} ${Number(h.dia.slice(8, 10))}, at ${h.hora}` : `${LONGO[h.semana_dia] ?? h.semana_dia}, ${h.dia.slice(8, 10)}/${h.dia.slice(5, 7)}, às ${h.hora}`
export const iniciais = (nome: string) => nome.trim().split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]!.toUpperCase()).join('')

/** O fuso deste aparelho (IANA); sem ele, Brasília. */
export function fusoDoAparelho(): string {
  try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Sao_Paulo' } catch { return 'America/Sao_Paulo' }
}
/** Dia, dia da semana e hora de um instante no fuso de quem vê, no idioma da tela (o Atlas é internacional). */
export function noFuso(iso: string, en = false, fuso = fusoDoAparelho()): { dia: string; semana_dia: string; hora: string; h24: number } {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: fuso, weekday: 'short', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(iso)).map((x) => [x.type, x.value]))
  const h24 = Number(p.hour)
  const sem = DIAS_EN.indexOf(p.weekday)
  return { dia: `${p.year}-${p.month}-${p.day}`, semana_dia: (en ? DIAS_EN : DIAS_PT)[sem], hora: en ? `${((h24 + 11) % 12) + 1}:${p.minute} ${h24 < 12 ? 'AM' : 'PM'}` : `${h24}h${p.minute}`, h24 }
}
export const localizarHorario = (h: Horario, en = false, fuso = fusoDoAparelho()): Horario => ({ ...h, ...noFuso(h.inicio, en, fuso) })
/** "(horário de Brasília)", "(no seu horário)" ou "(your local time)". */
export const rotuloFuso = (en: boolean, fuso = fusoDoAparelho()) => (en ? 'your local time' : fuso === 'America/Sao_Paulo' ? 'horário de Brasília' : 'no seu horário')
/** "Hoje" no fuso de quem vê. */
export const hojeNoFuso = (fuso = fusoDoAparelho()) => noFuso(new Date().toISOString(), false, fuso).dia
