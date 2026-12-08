// M96 partes 6 a 9 (07/12/2026) — as regras fixas da nuvem que não dependem da IA:
//  - minutos grátis do GitHub (telas 2 e 4): o computador do dono conta e manda o saldo; com menos de MINUTOS_PARAR a nuvem não dá
//    a partida (a obra espera o computador ligar, o recomendado), a não ser que o dono tenha comprado minutos ou aberto o código;
//  - código aberto por um tempo (tela 5): só com o "Entendi"; a própria máquina da nuvem confere as senhas antes; o Atlas fecha
//    sozinho dia 1º (meia-noite de Brasília), quando o computador liga ou pelo botão;
//  - o jeito de trabalhar (Conta): "só com o computador ligado" vale para todas as obras da licença.
// O repositório muda de privado para público e volta pelo app do Atlas no GitHub (permissão Administration), nunca pelo dono digitar.
import { ErroRegra } from './tipos.ts'
import type { Deps } from './tipos.ts'
import { chaveCurtaDoGithub, type AppGithub, type CanalNuvem, type ObraNuvem } from './nuvem.ts'

export const MINUTOS_PARAR = 30
export const ESCOLHAS = ['esperar-computador', 'esperar-renovar', 'comprar'] as const
export type Escolha = (typeof ESCOLHAS)[number]

const invalido = () => new ErroRegra('pedido_invalido', 'Pedido inválido.', 400)
const naoAchei = () => new ErroRegra('nao_encontrado', 'Esta obra não está ligada à nuvem.', 404)

/** Pode a nuvem trabalhar agora? Nunca olha o computador (isso é de quem chama). */
export function podeDarPartida(o: ObraNuvem, agora: Date): { ok: true } | { ok: false; motivo: 'pausada' | 'sem-minutos' } {
  if (o.pausada) return { ok: false, motivo: 'pausada' }
  if (o.aberto_ate && agora < o.aberto_ate) return { ok: true } // código público não gasta minutos
  if (typeof o.minutos_sobrando === 'number' && o.minutos_sobrando < MINUTOS_PARAR && o.escolha !== 'comprar') return { ok: false, motivo: 'sem-minutos' }
  return { ok: true }
}

/** Meia-noite de Brasília do dia em que os minutos renovam (sem a data: dia 1º do mês seguinte). */
export function fimDoAberto(renova: string | null | undefined, agora: Date): Date {
  if (renova && /^\d{4}-\d{2}-\d{2}$/.test(renova)) return new Date(`${renova}T03:00:00.000Z`)
  const b = new Date(agora.getTime() - 3 * 3600_000)
  return new Date(Date.UTC(b.getUTCFullYear(), b.getUTCMonth() + 1, 1, 3))
}

const DATA = /^\d{4}-\d{2}-\d{2}$/
const inteiro = (v: unknown, max: number) => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= max

/** O computador manda o saldo (mesmos números para cada obra da conta do GitHub dele). */
export async function guardarMinutos(d: Deps, canal: CanalNuvem | undefined, licencaId: string, b: Record<string, unknown>) {
  if (!canal) throw invalido()
  if (typeof b.obra_id !== 'string' || !/^g[0-9a-f]{32}$/.test(b.obra_id)) throw invalido()
  if (!inteiro(b.sobrando, 1_000_000) || !inteiro(b.total, 1_000_000) || typeof b.renova !== 'string' || !DATA.test(b.renova)) throw invalido()
  const ok = await canal.atualizar(licencaId, b.obra_id, { minutos_sobrando: b.sobrando as number, minutos_total: b.total as number, renova_em: b.renova, minutos_estimado: b.estimado === true, minutos_em: d.agora() })
  if (!ok) throw naoAchei()
  const o = (await canal.daLicenca(licencaId)).find((x) => x.obra_id === b.obra_id)
  return { ok: true, pausada: !!o?.pausada }
}

/** "Só com o computador ligado" (computador) ou "computador e nuvem" (nuvem), para todas as obras da licença. */
export async function mudarJeito(canal: CanalNuvem | undefined, licencaId: string, jeito: unknown) {
  if (!canal) throw invalido()
  if (jeito !== 'computador' && jeito !== 'nuvem') throw invalido()
  for (const o of await canal.daLicenca(licencaId)) await canal.atualizar(licencaId, o.obra_id, { pausada: jeito === 'computador' })
  return { ok: true, jeito }
}

/** Torna o repositório público (false) ou privado (true) pelo app do Atlas. */
export async function mudarVisibilidade(d: Deps, app: AppGithub, repo: string, privado: boolean) {
  const { token } = await chaveCurtaDoGithub(d, app, repo)
  const buscar = app.buscar ?? fetch
  const r = await buscar(`https://api.github.com/repos/${repo}`, { method: 'PATCH', headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'User-Agent': 'atlas-ia', 'Content-Type': 'application/json' }, body: JSON.stringify({ private: privado }) })
  if (!r.ok) throw new ErroRegra('github_indisponivel', 'O GitHub não deixou mudar agora. O Atlas tenta de novo sozinho.', 503)
}

/** Fecha o código aberto (botão, computador ligou, dia 1º). Nunca lança: se o GitHub falhar, fica marcado para a próxima vez. */
export async function fecharSeAberto(d: Deps, canal: CanalNuvem, app: AppGithub | undefined, o: ObraNuvem): Promise<boolean> {
  if (!o.aberto_ate && !o.abrindo) return false
  try {
    if (o.aberto_ate && app) await mudarVisibilidade(d, app, o.repo, true)
    await canal.atualizar(o.licenca_id, o.obra_id, { aberto_ate: null, abrindo: false, aberto_bloqueio: false })
    return true
  } catch { return false }
}

/** Fecha sozinho o que passou do dia 1º. */
export async function fecharVencidos(d: Deps, canal: CanalNuvem | undefined, app: AppGithub | undefined, licencaId: string) {
  if (!canal) return
  for (const o of await canal.daLicenca(licencaId)) if (o.aberto_ate && d.agora() >= o.aberto_ate) await fecharSeAberto(d, canal, app, o)
}

/** As ações do celular sobre a nuvem (atendidas pelo servidor, sem esperar o computador, que pode estar desligado). */
export async function acaoDoCelular(d: Deps, canal: CanalNuvem | undefined, app: AppGithub | undefined, licencaId: string, b: Record<string, unknown>) {
  if (!canal) throw invalido()
  if (b.acao === 'jeito') return mudarJeito(canal, licencaId, b.jeito)
  if (typeof b.obra_id !== 'string' || !/^[\w.-]{1,64}$/.test(b.obra_id)) throw invalido()
  const o = await canal.porObraCelular(licencaId, b.obra_id)
  if (!o) throw naoAchei()
  switch (b.acao) {
    case 'escolher':
      if (!(ESCOLHAS as readonly unknown[]).includes(b.escolha)) throw invalido()
      await canal.atualizar(licencaId, o.obra_id, { escolha: b.escolha as Escolha })
      return { ok: true }
    case 'abrir': {
      if (b.entendi !== true) throw invalido()
      if (!app) throw new ErroRegra('nuvem_indisponivel', 'A nuvem do Atlas ainda não está disponível.', 503)
      if (!(await d.store.tentarEvento(`nuvem-abrir:${licencaId}:${o.obra_id}`, 3, 60 * 60_000, d.agora()))) throw new ErroRegra('muitas_solicitacoes', 'Já pedido. Espere a conferência terminar.', 429)
      const { token } = await chaveCurtaDoGithub(d, app, o.repo)
      const buscar = app.buscar ?? fetch
      const r = await buscar(`https://api.github.com/repos/${o.repo}/dispatches`, { method: 'POST', headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'User-Agent': 'atlas-ia', 'Content-Type': 'application/json' }, body: JSON.stringify({ event_type: 'atlas-nuvem-abrir' }) })
      if (r.status !== 204 && !r.ok) throw new ErroRegra('github_indisponivel', 'O GitHub não respondeu agora. Tente de novo em instantes.', 503)
      await canal.atualizar(licencaId, o.obra_id, { abrindo: true, aberto_bloqueio: false })
      return { ok: true, conferindo: true }
    }
    case 'fechar':
      await fecharSeAberto(d, canal, app, o)
      return { ok: true }
    default:
      throw invalido()
  }
}

/** A máquina da nuvem terminou de conferir as senhas. Só abre se o dono pediu (abrindo) e nada foi achado. */
export async function resultadoDaConferencia(d: Deps, canal: CanalNuvem, app: AppGithub | undefined, o: ObraNuvem, limpo: unknown) {
  if (!o.abrindo) throw new ErroRegra('nao_pedido', 'O dono não pediu para abrir o código.', 409)
  if (limpo !== true) {
    await canal.atualizar(o.licenca_id, o.obra_id, { abrindo: false, aberto_bloqueio: true })
    return { aberto: false }
  }
  if (!app) throw new ErroRegra('nuvem_indisponivel', 'A nuvem do Atlas ainda não está disponível.', 503)
  const ate = fimDoAberto(o.renova_em, d.agora())
  await mudarVisibilidade(d, app, o.repo, false)
  await canal.atualizar(o.licenca_id, o.obra_id, { abrindo: false, aberto_ate: ate, aberto_bloqueio: false })
  return { aberto_ate: ate.toISOString() }
}

/** O que o celular vê da nuvem de cada obra (tela 2, 4, 5 e 6), só com o que existe. */
export function extrasParaOCelular(o: ObraNuvem) {
  return {
    ...(typeof o.minutos_sobrando === 'number' && typeof o.minutos_total === 'number' ? { minutos: { sobrando: o.minutos_sobrando, total: o.minutos_total, renova: o.renova_em ?? null, estimado: o.minutos_estimado === true } } : {}),
    ...(o.escolha ? { escolha: o.escolha } : {}),
    ...(o.aberto_ate ? { aberto: { ate: o.aberto_ate.toISOString() } } : o.abrindo ? { aberto: { conferindo: true } } : o.aberto_bloqueio ? { aberto: { bloqueado: true } } : {}),
    ...(o.pausada ? { pausada: true } : {}),
  }
}
