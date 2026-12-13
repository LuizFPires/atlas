// M92 parte 3 — Ponte do site com o servidor para marcar, trocar e desmarcar a conversa com um representante.
// O token do link do e-mail chega no # do endereço (nunca vai para o servidor do site) e só é mandado no corpo das chamadas.
import { configCompra } from './compra'

export interface RepPublico { codigo: string; nome: string }
export interface Horario { inicio: string; dia: string; semana_dia: string; hora: string; representante: RepPublico }
export interface Horarios { representante: RepPublico | null; horarios: Horario[] }
export interface ResumoCliente { negocio?: string; quer?: string; hoje?: string }
export interface DadosMarcar { inicio: string; codigo: string; nome: string; email: string; whatsapp: string; resumo?: ResumoCliente | null }
export interface Marcada { quando: string; dia: string; semana_dia: string; hora: string; representante: RepPublico; email?: string }
export interface ConversaDoLink { nome: string; quando: string; dia: string; semana_dia: string; hora: string; representante: RepPublico | null; situacao: string }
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
export function sugestoes(hs: Horario[], hoje: string): Array<{ rotulo: string; h: Horario }> {
  if (!hs.length) return []
  const amanha = new Date(Date.parse(`${hoje}T12:00:00Z`) + 86_400_000).toISOString().slice(0, 10)
  const horaNum = (h: Horario) => Number(h.hora.split('h')[0])
  const fora: Array<{ rotulo: string; h: Horario }> = [{ rotulo: 'O mais cedo', h: hs[0] }]
  const usados = new Set([hs[0].inicio])
  const add = (rotulo: string, h: Horario | undefined) => { if (h && !usados.has(h.inicio)) { fora.push({ rotulo, h }); usados.add(h.inicio) } }
  add('Amanhã de manhã', hs.find((h) => h.dia === amanha && horaNum(h) < 12))
  add('Amanhã à tarde', hs.find((h) => h.dia === amanha && horaNum(h) >= 12))
  for (const h of hs) { if (fora.length >= 3) break; add('Outra opção', h) }
  // Na ordem do relógio, para a lista ler de cima para baixo.
  return fora.slice(0, 3).sort((a, b) => a.h.inicio.localeCompare(b.h.inicio))
}

const DIAS_LONGOS: Record<string, string> = { Dom: 'Domingo', Seg: 'Segunda', Ter: 'Terça', Qua: 'Quarta', Qui: 'Quinta', Sex: 'Sexta', Sáb: 'Sábado' }
/** "Terça, 15/12, às 10h00". */
export const quandoLongo = (h: { semana_dia: string; dia: string; hora: string }) => `${DIAS_LONGOS[h.semana_dia] ?? h.semana_dia}, ${h.dia.slice(8, 10)}/${h.dia.slice(5, 7)}, às ${h.hora}`
export const iniciais = (nome: string) => nome.trim().split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]!.toUpperCase()).join('')
