// Andamento real do desenho das telas (pedido do Luiz, 23/11/2026: "Leva uns 8 minutos" era fixo e errava muito).
// Usa o que o Claude já entregou: o mapa de telas (total) e as telas prontas. O tempo restante sai da velocidade real
// desde que o mapa saiu; antes da 1ª tela, usa uma média. A barra segue as telas, não o relógio.

export type AndamentoDesenho = { pct: number; etapa: number; nota: string; desdeMs?: number }

/** Relógio do motor (app/adaptadores/prototipo.cjs): quando começou e cada lote de telas (início e fim, em ms). */
export interface TempoDoDesenho {
  inicioMs: number
  agoraMs: number
  juntos: number
  lotes: { telas: number; inicioMs: number | null; fimMs: number | null }[]
  previstoLoteMs: number | null
  previstoMapaMs: number | null
}

const POR_TELA = 50 // média antes da 1ª tela ficar pronta (segundos)
const CONFERENCIA = 60 // ligar as telas e conferir, depois da última (segundos)

const minutos = (s: number) => (s < 60 ? 'menos de 1 minuto' : `mais ou menos ${Math.max(1, Math.round(s / 60))} ${Math.round(s / 60) <= 1 ? 'minuto' : 'minutos'}`)

// Previsão pelo relógio do motor (Luiz, 02/12/2026: "o usuário ter certeza do prazo"). A tela reaberta no meio media a
// velocidade desde que ELA abriu e errava feio. Agora: duração média dos lotes que já terminaram (ou o ritmo deste computador
// nas obras anteriores, ou a média de fábrica), simulando a fila do motor: o 1º lote sozinho, depois até `juntos` de cada vez.
// Mostra a HORA em que termina, que só muda quando um lote termina (não fica pulando).
const LOTE_PADRAO_MS = 240_000
const MAPA_PADRAO_MS = 90_000
const FECHAMENTO_MS = 10_000 // gravar a versão depois do último lote

const horaCheia = (ms: number) => new Date(Math.ceil(ms / 60_000) * 60_000).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
const quanto = (ms: number) => { const n = Math.ceil(ms / 60_000); return n <= 1 ? '1 minuto' : `uns ${n} minutos` }

function previsao(tempo: TempoDoDesenho, agora: number): { fim: number; medido: boolean; comeco: number } {
  const feitos = tempo.lotes.filter((l) => l.inicioMs !== null && l.fimMs !== null)
  const medido = feitos.length > 0
  const T = medido ? feitos.reduce((s, l) => s + (l.fimMs! - l.inicioMs!), 0) / feitos.length : tempo.previstoLoteMs ?? LOTE_PADRAO_MS
  const folga = Math.max(20_000, 0.15 * T) // lote que já passou da conta: ainda falta um pouco, nunca "zero"
  const rodando = tempo.lotes.filter((l) => l.inicioMs !== null && l.fimMs === null).map((l) => Math.max(l.inicioMs! + T, agora + folga))
  const naFila = tempo.lotes.filter((l) => l.inicioMs === null).length
  const juntos = Math.max(1, tempo.juntos)
  const primeiro = tempo.lotes[0]
  const sozinho = primeiro && primeiro.fimMs === null && tempo.lotes.slice(1).every((l) => l.inicioMs === null)
  let vagas: number[]
  if (sozinho) {
    const fim1 = primeiro.inicioMs === null ? agora + T : Math.max(primeiro.inicioMs + T, agora + folga)
    vagas = Array.from({ length: juntos }, () => fim1)
    rodando.length = 0
    rodando.push(fim1)
  } else vagas = [...rodando, ...Array.from({ length: Math.max(0, juntos - rodando.length) }, () => agora)]
  const fins = [...rodando]
  for (let i = 0; i < naFila; i++) {
    vagas.sort((a, b) => a - b)
    const fim = vagas[0] + T
    vagas[0] = fim
    fins.push(fim)
  }
  const comeco = Math.min(...tempo.lotes.map((l) => l.inicioMs ?? Infinity), tempo.inicioMs)
  return { fim: Math.max(agora, ...fins) + FECHAMENTO_MS, medido: medido || tempo.previstoLoteMs !== null, comeco }
}

function andamentoPeloRelogio({ agoraMs, total, prontas, tempo }: { agoraMs: number; total: number; prontas: number; tempo: TempoDoDesenho }): AndamentoDesenho {
  const desdeMs = tempo.inicioMs
  if (total <= 0) {
    const fimMapa = Math.max(tempo.inicioMs + (tempo.previstoMapaMs ?? MAPA_PADRAO_MS), agoraMs + 15_000)
    const passado = Math.max(0, agoraMs - tempo.inicioMs)
    return { desdeMs, pct: Math.round((10 * passado) / Math.max(1, fimMapa - tempo.inicioMs)), etapa: passado < 15_000 ? 0 : 1, nota: `Montando o mapa de telas: deve sair por volta das ${horaCheia(fimMapa)}. Depois, o Atlas mostra a hora em que as telas ficam prontas.` }
  }
  const feitas = Math.max(0, Math.min(prontas, total))
  if (feitas >= total) return { desdeMs, pct: 96, etapa: 4, nota: `Todas as ${total} telas desenhadas. Quase lá: o Claude está conferindo tudo.` }
  const { fim, medido, comeco } = previsao(tempo, agoraMs)
  const faltam = total - feitas
  const cab = `${faltam === 1 ? 'Falta' : 'Faltam'} ${faltam} de ${total} telas`
  const restante = fim - agoraMs
  const nota = !medido
    ? `${cab} · primeira previsão: por volta das ${horaCheia(fim)}. Fica mais certa quando o primeiro lote ficar pronto.`
    : restante < 60_000 ? `${cab} · termina em menos de 1 minuto.` : `${cab} · termina por volta das ${horaCheia(fim)} (${quanto(restante)}).`
  const pctTempo = (agoraMs - comeco) / Math.max(1, fim - comeco)
  return { desdeMs, pct: Math.round(10 + 85 * Math.max(feitas / total, Math.min(1, pctTempo))), etapa: 2, nota }
}

/** segundos = desde que começou; total = telas no mapa (0 = mapa ainda não saiu); segundosAteMapa = quando o mapa saiu. */
export function andamentoDoDesenho(e: { segundos: number; total: number; prontas: number; segundosAteMapa: number | null; parado?: boolean } | { agoraMs: number; total: number; prontas: number; tempo: TempoDoDesenho }): AndamentoDesenho {
  if ('tempo' in e) return andamentoPeloRelogio(e)
  const { segundos, total, prontas, segundosAteMapa } = e
  if (total <= 0 || segundosAteMapa === null) {
    return { pct: Math.round(10 * (1 - Math.exp(-segundos / 60))), etapa: segundos < 15 ? 0 : 1, nota: 'Montando o mapa de telas. Assim que ele sair, o Atlas mostra quantas telas são e quanto falta.' }
  }
  const feitas = Math.max(0, Math.min(prontas, total))
  // Parado (sem o relógio do motor): o tempo desde que a tela abriu não diz nada; não promete minutos (print do Elias, 02/12/2026).
  if (e.parado && feitas < total) return { pct: Math.round(10 + (85 * feitas) / total), etapa: 2, nota: `${total - feitas === 1 ? 'Falta' : 'Faltam'} ${total - feitas} de ${total} telas. A hora de término aparece assim que o desenho voltar a andar.` }
  if (feitas >= total) return { pct: 96, etapa: 4, nota: `Todas as ${total} telas desenhadas. Quase lá: o Claude está conferindo tudo.` }
  const porTela = feitas > 0 ? Math.max(5, (segundos - segundosAteMapa) / feitas) : POR_TELA
  const faltam = total - feitas
  const restante = faltam * porTela + CONFERENCIA
  return {
    pct: Math.round(10 + (85 * feitas) / total),
    etapa: 2,
    nota: `${faltam === 1 ? 'Falta' : 'Faltam'} ${faltam} de ${total} telas · ${minutos(restante)}.`,
  }
}
