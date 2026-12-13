// Luiz, 13/12/2026 (14h22): avisos do representante (o "sininho"), ideia 2 das referências de CRM (Venture).
// Regras fixas no código, com os dados que o painel já tem: nada é guardado no servidor. O que ele já viu fica marcado
// neste aparelho. Diferente do "Para fazer hoje" (o que fazer no dia), aqui é o que aconteceu ou está para acontecer.
import type { MeuCliente } from './representante-api'
import { diaMes, type ConversaRep } from './representante-agenda'
import { etapaDe, type Contato, type Negocio } from './representante-crm'

export type TipoAviso = 'logo' | 'atrasado' | 'conversa' | 'retorno' | 'novo' | 'parado'
export type AbaDoAviso = 'agenda' | 'propostas' | 'carteira'
export interface Aviso { id: string; tipo: TipoAviso; texto: string; aba: AbaDoAviso }

const ORDEM: TipoAviso[] = ['logo', 'atrasado', 'conversa', 'retorno', 'novo', 'parado']
const DIA = 86_400_000
const hojeEm = (agora: Date) => new Date(agora.getTime() - 3 * 3600_000).toISOString().slice(0, 10)

export function avisosDoRepresentante({ agora = new Date(), proximas, contatos, negocios, clientes }: { agora?: Date; proximas: ConversaRep[]; contatos: Contato[]; negocios: Negocio[]; clientes: MeuCliente[] }): Aviso[] {
  const hoje = hojeEm(agora)
  const fora: Aviso[] = []
  const futuras = [...proximas].filter((c) => new Date(c.inicio).getTime() > agora.getTime()).sort((a, b) => a.inicio.localeCompare(b.inicio))
  for (const c of futuras) {
    const min = Math.round((new Date(c.inicio).getTime() - agora.getTime()) / 60_000)
    if (min <= 60) fora.push({ id: `logo:${c.id}`, tipo: 'logo', texto: `Reunião com ${c.nome} daqui a ${min} ${min === 1 ? 'minuto' : 'minutos'} (${c.hora})`, aba: 'agenda' })
  }
  for (const c of clientes.filter((x) => x.situacao === 'atrasada')) fora.push({ id: `atrasado:${c.email}`, tipo: 'atrasado', texto: `Pagamento atrasado: ${c.nome}`, aba: 'carteira' })
  for (const c of futuras) fora.push({ id: `conversa:${c.id}`, tipo: 'conversa', texto: `Conversa marcada com ${c.nome}: ${c.semana_dia.toLowerCase()} ${diaMes(c.dia)} às ${c.hora}`, aba: 'agenda' })
  const nomeDe = new Map(contatos.map((c) => [c.id, c.nome]))
  const vencidos = negocios.filter((n) => n.prazo && n.prazo < hoje && etapaDe(n.etapa).aberta).sort((a, b) => a.prazo!.localeCompare(b.prazo!))
  for (const n of vencidos) fora.push({ id: `retorno:${n.id}`, tipo: 'retorno', texto: `Retorno de ${(n.contato_id && nomeDe.get(n.contato_id)) || n.contato_nome || n.titulo} venceu em ${diaMes(n.prazo!)}`, aba: 'propostas' })
  for (const c of clientes.filter((x) => x.desde && agora.getTime() - new Date(x.desde).getTime() <= 7 * DIA)) fora.push({ id: `novo:${c.email}`, tipo: 'novo', texto: `Cliente novo: ${c.nome} assinou pelo seu link`, aba: 'carteira' })
  for (const c of clientes.filter((x) => x.uso === 'parado' && x.situacao === 'em_dia')) fora.push({ id: `parado:${c.email}`, tipo: 'parado', texto: `${c.nome} parou de usar o Atlas: vale oferecer ajuda`, aba: 'carteira' })
  return fora.sort((a, b) => ORDEM.indexOf(a.tipo) - ORDEM.indexOf(b.tipo))
}

const CHAVE = 'atlas.representante.avisos-lidos'
const MAX = 300
export function lerLidos(): Set<string> {
  try { const v = JSON.parse(localStorage.getItem(CHAVE) ?? '[]'); return new Set(Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []) } catch { return new Set() }
}
export function marcarLidos(ids: string[]) {
  const todos = [...lerLidos(), ...ids.filter((i) => !lerLidos().has(i))]
  try { localStorage.setItem(CHAVE, JSON.stringify(todos.slice(-MAX))) } catch { /* vale só nesta carga */ }
}
