// M92 — Agenda do representante: os tipos que o servidor devolve e as contas simples da tela.
export interface HorariosRep { dias: number[]; inicio: string; fim: string; pausas?: Array<{ das: string; ate: string }> }
export type TipoItemAgenda = 'livre' | 'marcada' | 'travado' | 'passou'
export interface ItemAgenda { inicio: string; hora: string; tipo: TipoItemAgenda; nome?: string; conversa_id?: string; pessoas?: number; vagas?: number; trava_id?: string; motivo?: string | null }
export interface DiaAgenda { dia: string; semana_dia: string; atende: boolean; dia_inteiro_travado: boolean; itens: ItemAgenda[] }
export interface ResumoConversa { negocio?: string; quer?: string; hoje?: string; quem_usa?: string; nao_pode_faltar?: string }
export interface ConversaRep { id: string; inicio: string; dia: string; hora: string; semana_dia: string; nome: string; email: string; whatsapp: string; cidade: string | null; uf: string | null; resumo: ResumoConversa | null; negocio_id: string | null }
export interface TravaRep { id: string; inicio: string; fim: string; de: string; ate: string; das: string; ate_hora: string; motivo?: string | null }
export interface AgendaRep { hoje?: string; agora?: string; horarios: HorariosRep; sala_video?: string | null; capacidade?: number; disponivel_ate: string | null; tem_whatsapp: boolean; semana: { de: string; ate: string; dias: DiaAgenda[] }; proximas: ConversaRep[]; travas: TravaRep[] }
export interface DetalheConversa { conversa: ConversaRep; no_mesmo_horario?: ConversaRep[]; sala_video?: string | null; link_venda: string; mensagem_whatsapp: string; mensagem_link: string }
export interface HorarioLivre { inicio: string; dia: string; semana_dia: string; hora: string }
export interface PedidoTrava { de: string; ate?: string; das?: string; ate_hora?: string; conflitos?: 'manter' | 'passar'; motivo?: string }
/** Reunião que o representante marca tocando num horário: alguém da carteira (contato_id) ou alguém novo (nome). */
export interface PedidoReuniao { inicio: string; contato_id?: string; nome?: string; whatsapp?: string }
export type RespostaTrava = { precisa_decidir: true; conversas: ConversaRep[] } | { precisa_decidir?: undefined; trava: TravaRep; mantidas: number; passadas: Array<{ id: string; para: string | null }> }

const NOMES = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado']
export const DIAS_CURTOS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']
export const horaBonita = (h: string) => `${Number(h.slice(0, 2))}h${h.slice(3, 5)}`

/** "segunda a sexta", "segunda, quarta e sexta", "segunda a quinta e sábado". */
export function diasPorExtenso(dias: number[]): string {
  const ord = [...dias].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)) // segunda primeiro
  const blocos: number[][] = []
  for (const d of ord) {
    const ult = blocos.at(-1)
    if (ult && (ult.at(-1)! + 1) % 7 === d) ult.push(d)
    else blocos.push([d])
  }
  const partes = blocos.map((b) => (b.length >= 3 ? `${NOMES[b[0]]} a ${NOMES[b.at(-1)!]}` : b.map((d) => NOMES[d]).join(', ')))
  return partes.length > 1 ? `${partes.slice(0, -1).join(', ')} e ${partes.at(-1)}` : partes[0] ?? ''
}

/** Link do WhatsApp com a mensagem pronta (número do Brasil ganha o 55). */
export function linkWhatsapp(numero: string, texto: string): string {
  const dig = numero.replace(/\D/g, '')
  const comPais = dig.length === 10 || dig.length === 11 ? `55${dig}` : dig
  return `https://wa.me/${comPais}?text=${encodeURIComponent(texto)}`
}

/** "22/12" a partir de "2026-12-22". */
export const diaMes = (dia: string) => `${dia.slice(8, 10)}/${dia.slice(5, 7)}`

/** O que a agenda em grade pede: um dia, a semana ou o mês (até 42 dias a partir de "de"). */
export interface JanelaAgenda { de: string; dias: number }
const MESES_LONGOS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
export const mesLongo = (dia: string) => MESES_LONGOS[Number(dia.slice(5, 7)) - 1]
export const somarDias = (dia: string, n: number) => new Date(Date.parse(`${dia}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10)
export const diaDaSemana = (dia: string) => new Date(`${dia}T12:00:00Z`).getUTCDay()
export const segundaDe = (dia: string) => somarDias(dia, -((diaDaSemana(dia) + 6) % 7))
/** "9h00" → "09:00". */
export const horaParaHHMM = (h: string) => { const [a, b] = h.split('h'); return `${a.padStart(2, '0')}:${(b || '00').padStart(2, '0')}` }
