// Cortesia no celular (Luiz, 28/12/2026 21h27 a 21h37, protótipo aprovado): quem tem cortesia via "Plano Start, R$ 197 por mês" sem botão
// nenhum. Agora a conta diz que é cortesia, até quando vale, e o dono é avisado no celular quando ela está perto de acabar.
import { enviarAviso, type CanalPush, type EnvioPush } from './push.ts'
import type { Deps, Licenca } from './tipos.ts'

const DIA_MS = 24 * 3600_000
/** DECISÃO MINHA (para o Luiz conferir): o aviso sai uma vez só, nos últimos 7 dias. */
export const DIAS_DO_AVISO = 7

export interface CortesiaPortal { ate: Date | null; dias: number; vencida: boolean }

/** Dia do calendário no Brasil: "acaba em 4 dias" conta dias, não blocos de 24 horas. */
const diaBR = (d: Date) => Math.floor((d.getTime() - 3 * 3600_000) / DIA_MS)

/** Só a cortesia que o gestor libera. O teste grátis (origem 'degustacao') tem a tela dele. */
export function cortesiaNoPortal(l: Licenca, agora: Date): CortesiaPortal | null {
  if (l.tipo !== 'cortesia' || l.origem === 'degustacao') return null
  const ate = l.validade_em ?? null
  const vencida = l.status !== 'ativa' || !ate || ate.getTime() <= agora.getTime()
  return { ate, vencida, dias: vencida || !ate ? 0 : Math.max(0, diaBR(ate) - diaBR(agora)) }
}

const TEXTOS = {
  pt: { hoje: 'Sua cortesia acaba hoje', um: 'Sua cortesia acaba amanhã', n: (d: number) => `Sua cortesia acaba em ${d} dias`, texto: 'Abra Conta e assine um plano para o Atlas não parar. Suas obras ficam guardadas.' },
  en: { hoje: 'Your free access ends today', um: 'Your free access ends tomorrow', n: (d: number) => `Your free access ends in ${d} days`, texto: 'Open Account and get a plan so Atlas does not stop. Your projects stay saved.' },
}

/** Relógio diário: um aviso por cortesia (renovou, a validade muda e o aviso volta a valer). Quem não ligou os avisos vê na tela. */
export async function lembrarCortesias(d: Deps, canal: CanalPush | undefined, envio: EnvioPush | undefined) {
  if (!canal || !envio) return { avisadas: 0 }
  const agora = d.agora()
  let avisadas = 0
  for (const l of await d.store.listarLicencas()) {
    const c = cortesiaNoPortal(l, agora)
    if (!c || c.vencida || !c.ate || c.dias > DIAS_DO_AVISO || l.bloqueada_em) continue
    if (!(await canal.listar(l.id)).length) continue
    if (!(await d.store.tentarEvento(`cortesia-acaba:${l.id}:${c.ate.toISOString().slice(0, 10)}`, 1, 30 * DIA_MS, agora))) continue
    const t = TEXTOS[l.idioma === 'en' ? 'en' : 'pt']
    const r = await enviarAviso(d, canal, envio, l.id, c.dias === 0 ? t.hoje : c.dias === 1 ? t.um : t.n(c.dias), t.texto).catch(() => ({ enviados: 0 }))
    if (r.enviados) avisadas++
  }
  return { avisadas }
}
