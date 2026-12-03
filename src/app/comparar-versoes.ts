// Versões do protótipo (Luiz, 03/12/2026, protótipo aprovado): antes de voltar, o cliente vê o que muda.
// Tudo aqui é conta sobre as telas que já estão no app; nada vai ao Claude.
import { aparelhoDaTela, type TelaDesenhada, type VersaoProto } from './ponte-prototipo'

/** Uma tela que muda se o cliente voltar: como está agora (null = não existe agora) e como fica. */
export interface ParDeTela { id: string; nome: string; agora: TelaDesenhada | null; fica: TelaDesenhada | null }

export interface Comparacao {
  /** Telas que voltam como eram (diferentes agora, ou que não existem agora). */
  voltam: ParDeTela[]
  /** Telas que existem agora e saem do protótipo. */
  saem: TelaDesenhada[]
  /** Quantas telas continuam iguais. */
  iguais: number
}

/** O que acontece se o cliente sair de `agora` e voltar para `alvo`. */
export function compararVersoes(agora: VersaoProto, alvo: VersaoProto): Comparacao {
  const deAgora = new Map(agora.telas.map((t) => [t.id, t]))
  const doAlvo = new Set(alvo.telas.map((t) => t.id))
  const voltam: ParDeTela[] = []
  let iguais = 0
  for (const t of alvo.telas) {
    const a = deAgora.get(t.id) ?? null
    if (a && a.html === t.html) { iguais++; continue }
    voltam.push({ id: t.id, nome: t.nome, agora: a, fica: t })
  }
  return { voltam, saem: agora.telas.filter((t) => !doAlvo.has(t.id)), iguais }
}

const telas = (n: number) => (n === 1 ? '1 tela' : `${n} telas`)

/** O que a versão mudou em relação à anterior, numa linha ("2 telas mudaram", "+23 telas de computador"). */
export function oQueMudou(v: VersaoProto, anterior: VersaoProto | null): string {
  if (!anterior) {
    const cel = v.telas.filter((t) => aparelhoDaTela(t) === 'celular').length
    const pc = v.telas.length - cel
    return [cel ? `${telas(cel)} de celular` : '', pc ? `${telas(pc)} de computador` : ''].filter(Boolean).join(' e ')
  }
  const antes = new Map(anterior.telas.map((t) => [t.id, t]))
  const novas = v.telas.filter((t) => !antes.has(t.id))
  const mudaram = v.telas.filter((t) => antes.has(t.id) && antes.get(t.id)!.html !== t.html).length
  const ids = new Set(v.telas.map((t) => t.id))
  const sairam = anterior.telas.filter((t) => !ids.has(t.id)).length
  const partes: string[] = []
  if (mudaram) partes.push(mudaram === 1 ? '1 tela mudou' : `${mudaram} telas mudaram`)
  if (novas.length) {
    const cel = novas.filter((t) => aparelhoDaTela(t) === 'celular').length
    const pc = novas.length - cel
    if (cel) partes.push(`+${telas(cel)} de celular`)
    if (pc) partes.push(`+${telas(pc)} de computador`)
  }
  if (sairam) partes.push(sairam === 1 ? '1 saiu' : `${sairam} saíram`)
  return partes.length ? partes.join(' · ') : 'Nenhuma tela mudou'
}

const FUSO = 'America/Sao_Paulo'
const dia = (d: Date) => d.toLocaleDateString('pt-BR', { timeZone: FUSO, day: '2-digit', month: '2-digit', year: 'numeric' })

/** "HOJE 10:32", "ONTEM 18:40" ou "28/11 09:05", sempre no horário de Brasília. */
export function quandoFoi(em: string | undefined, agora = new Date()): string {
  const d = em ? new Date(em) : null
  if (!d || Number.isNaN(d.getTime())) return ''
  const hora = d.toLocaleTimeString('pt-BR', { timeZone: FUSO, hour: '2-digit', minute: '2-digit' })
  if (dia(d) === dia(agora)) return `HOJE ${hora}`
  if (dia(d) === dia(new Date(agora.getTime() - 86_400_000))) return `ONTEM ${hora}`
  return `${dia(d).slice(0, 5)} ${hora}`
}
