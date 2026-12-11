// M96 — A vez da obra (07/12/2026). Só um lugar trabalha numa obra por vez: o computador do dono ou a nuvem do GitHub dele.
// O servidor guarda SÓ quem está com a obra, desde quando, a última batida de ponto e se o computador pediu a obra de volta.
// Nunca o código, nunca o texto dos pedidos. Assim os dois lados nunca mexem nos mesmos arquivos ao mesmo tempo: a troca
// acontece no fim de um passo, depois de guardado no GitHub do cliente (que é a versão oficial).
//
// REGRAS
//  - Ninguém com a obra, ou quem estava parou de bater o ponto há mais de VEZ_VALIDA_MS: quem pede pega.
//  - O mesmo lugar pedindo de novo continua com a obra (é a batida).
//  - A nuvem com a obra e o computador pede: o computador espera e a nuvem fica marcada para DEVOLVER no fim do passo.
//    (O computador é mais rápido e não gasta minutos do GitHub; por isso ele tem a preferência.)
//  - O computador com a obra e a nuvem pede: a nuvem não pega e encerra sem gastar.
import { ErroRegra } from './tipos.ts'

export type Lugar = 'computador' | 'nuvem'
export const LUGARES: readonly Lugar[] = ['computador', 'nuvem']
export interface Vez { lugar: Lugar; desde: Date; batida: Date; devolver: boolean }
/** A batida é a cada ~1 minuto; 3 minutos sem bater = o lugar caiu (computador desligado de repente, máquina da nuvem morta). */
export const VEZ_VALIDA_MS = 3 * 60_000

/** Porta do armazenamento (tabela obra_vez). `trocar` é comparar-e-trocar: só grava se a vez ainda for `antes` (corrida entre os dois lados). */
export interface CanalVez {
  ler(licencaId: string, obraId: string): Promise<Vez | null>
  trocar(licencaId: string, obraId: string, antes: Vez | null, depois: Vez | null): Promise<boolean>
  /** Luiz, 11/12/2026: obras com a vez no computador que parou de bater o ponto entre `desde` e `ate` (o servidor confere sozinho). */
  sumidas?(desde: Date, ate: Date): Promise<{ licencaId: string; obraId: string }[]>
}

export type Decisao = { pega: true; vez: Vez } | { pega: false; com: Lugar; vez: Vez }

const viva = (v: Vez, agora: Date) => agora.getTime() - v.batida.getTime() <= VEZ_VALIDA_MS

export function decidirPegar(atual: Vez | null, lugar: Lugar, agora: Date): Decisao {
  if (!atual || !viva(atual, agora)) return { pega: true, vez: { lugar, desde: agora, batida: agora, devolver: false } }
  if (atual.lugar === lugar) return { pega: true, vez: { ...atual, batida: agora } }
  if (lugar === 'computador') return { pega: false, com: atual.lugar, vez: { ...atual, devolver: true } }
  return { pega: false, com: atual.lugar, vez: atual }
}

const OBRA_RE = /^[\w.-]{1,64}$/
const invalido = () => new ErroRegra('pedido_invalido', 'Pedido inválido.', 400)
export const vezIndisponivel = () => new ErroRegra('nuvem_indisponivel', 'A nuvem do Atlas ainda não está disponível. A obra segue no computador.', 503)

export function lerAlvo(b: { obra_id?: unknown; lugar?: unknown }): { obraId: string; lugar: Lugar } {
  if (typeof b.obra_id !== 'string' || !OBRA_RE.test(b.obra_id)) throw invalido()
  if (typeof b.lugar !== 'string' || !LUGARES.includes(b.lugar as Lugar)) throw invalido()
  return { obraId: b.obra_id, lugar: b.lugar as Lugar }
}

/** Tenta algumas vezes porque o outro lado pode ter mexido entre a leitura e a gravação. */
async function comTentativas<T>(f: () => Promise<T | undefined>): Promise<T> {
  for (let i = 0; i < 4; i++) { const r = await f(); if (r !== undefined) return r }
  throw new ErroRegra('vez_ocupada', 'A obra estava trocando de lugar. Tente de novo em instantes.', 409)
}

export async function pegarVez(canal: CanalVez, licencaId: string, obraId: string, lugar: Lugar, agora: Date) {
  return comTentativas(async () => {
    const atual = await canal.ler(licencaId, obraId)
    const d = decidirPegar(atual, lugar, agora)
    const mudou = !atual || d.vez !== atual
    if (mudou && !(await canal.trocar(licencaId, obraId, atual, d.vez))) return undefined
    return d.pega ? { pega: true, com: lugar, devolver: d.vez.devolver } : { pega: false, com: d.com, devolver: d.vez.devolver }
  })
}

/** Batida de ponto de quem está com a obra. Quem não está mais (perdeu a vez) recebe com_a_obra:false e deve parar. */
export async function baterVez(canal: CanalVez, licencaId: string, obraId: string, lugar: Lugar, agora: Date) {
  return comTentativas(async () => {
    const atual = await canal.ler(licencaId, obraId)
    if (!atual || atual.lugar !== lugar) return { com_a_obra: false, devolver: false }
    if (!(await canal.trocar(licencaId, obraId, atual, { ...atual, batida: agora }))) return undefined
    return { com_a_obra: true, devolver: atual.devolver }
  })
}

export async function soltarVez(canal: CanalVez, licencaId: string, obraId: string, lugar: Lugar) {
  return comTentativas(async () => {
    const atual = await canal.ler(licencaId, obraId)
    if (!atual || atual.lugar !== lugar) return { ok: true }
    if (!(await canal.trocar(licencaId, obraId, atual, null))) return undefined
    return { ok: true }
  })
}

/** Quem está com a obra agora (sem pegar nem marcar nada). Vez vencida conta como ninguém. */
export async function verVez(canal: CanalVez, licencaId: string, obraId: string, agora: Date) {
  const atual = await canal.ler(licencaId, obraId)
  const v = atual && viva(atual, agora) ? atual : null
  return { com: v ? v.lugar : null, ...(v && v.lugar === 'nuvem' && v.devolver ? { devolvendo: true } : {}) }
}
