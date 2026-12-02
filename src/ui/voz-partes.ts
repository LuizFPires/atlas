// Transcrição em partes (23/11/2026, "a transcrição de áudio está muito lenta"): enquanto a pessoa fala, os trechos já falados
// vão sendo transcritos no Worker. Ao parar, falta só o finalzinho, e o texto aparece quase na hora.
// Corte sempre num respiro (o trecho mais silencioso perto do fim), para não partir uma palavra ao meio.
import type { Transcritor } from './voz-motor'

export const TAXA = 16000

/** O Whisper às vezes "escreve" o barulho: [Música], [Som de fio], (risos). Isso nunca vai para o campo. */
export function limparTranscricao(t: string): string {
  return t.replace(/\[[^\]]{1,40}\]|\([^)]{1,40}\)|♪+/g, ' ').replace(/\s+/g, ' ').trim()
}

/** Índice de corte entre `de` e `ate`: o meio da janela de 0,3 s mais silenciosa nos últimos 3 s. Sem respiro claro, `ate`. */
export function pontoDeCorte(audio: Float32Array, de: number, ate: number): number {
  const janela = Math.round(0.3 * TAXA)
  const passo = Math.round(0.05 * TAXA)
  const inicio = Math.max(de, ate - 3 * TAXA)
  let melhor = -1
  let menor = Infinity
  for (let i = inicio; i + janela <= ate; i += passo) {
    let e = 0
    for (let j = i; j < i + janela; j++) e += audio[j] * audio[j]
    e /= janela
    if (e < menor) { menor = e; melhor = i }
  }
  // Só conta como respiro se for bem mais baixo que a fala (RMS < 0,02).
  if (melhor < 0 || Math.sqrt(menor) > 0.02) return ate
  return melhor + Math.round(janela / 2)
}

/**
 * `aoPronto` (texto ao vivo, 23/11/2026): cada trecho vai para o campo assim que fica pronto, sempre na ordem da fala;
 * aí `terminar` entrega o resto por ele e devolve ''. Sem `aoPronto`, tudo volta junto no `terminar` (como antes).
 */
export function criarTranscricaoEmPartes(t: Transcritor, o: { minSegundos?: number; aoPronto?: (texto: string) => void; reserva?: Transcritor | null; maxAtrasoSegundos?: number; aoAtraso?: () => void; esperaFinalMs?: number } = {}) {
  const min = (o.minSegundos ?? 12) * TAXA
  // Texto acompanha a fala (Luiz, 02/12/2026, caso do Elias): se o Whisper bom acumular mais que isto de fala para escrever, os
  // próximos trechos vão para o rápido (`reserva`). Sem reserva, tudo segue no bom.
  const maxAtraso = (o.maxAtrasoSegundos ?? 8) * TAXA
  let atrasoBom = 0 // amostras mandadas ao bom que ele ainda não devolveu
  let avisouAtraso = false
  let total = 0 // amostras mandadas (para o progresso real)
  let feitas = 0 // amostras já escritas
  let cortado = 0
  const partes: Promise<string>[] = []
  // Trechos ainda no bom, com uma cópia do áudio (o original vai para o Worker): ao parar, o que demorar é escrito pelo rápido.
  const noBom = new Set<{ copia: Float32Array; ok: (s: string) => void; n: number }>()
  let fila: Promise<void> = Promise.resolve() // entrega em ordem: cada trecho espera o anterior sair
  const mandar = (seg: Float32Array) => {
    const n = seg.length
    const usarReserva = !!o.reserva && atrasoBom > maxAtraso
    if (usarReserva && !avisouAtraso) { avisouAtraso = true; try { o.aoAtraso?.() } catch { /* aviso é extra */ } }
    if (!usarReserva) atrasoBom += n
    total += n
    const copia = !usarReserva && o.reserva ? seg.slice() : null
    const original = (usarReserva ? o.reserva! : t).transcrever(seg)
    let item: { copia: Float32Array; ok: (s: string) => void; n: number } | null = null
    let contou = false
    const p = new Promise<string>((ok, erro) => {
      if (copia) { item = { copia, ok, n }; noBom.add(item) }
      original.then(ok, erro)
    })
    void p.then(() => { if (!contou) { contou = true; feitas += n } }, () => {})
    void original.then(() => {}, () => {}).finally(() => { if (!usarReserva) atrasoBom -= n; if (item) noBom.delete(item) })
    p.catch(() => {}) // o erro aparece no terminar(); aqui só evita aviso de promessa sem dono
    partes.push(p)
    if (o.aoPronto) {
      const entregar = o.aoPronto
      fila = fila.then(() => p).then((s) => { const x = s.trim(); if (x) entregar(x) })
      fila.catch(() => {})
    }
  }
  return {
    /** Progresso de verdade (Luiz, 02/12/2026: "o percentual devia acompanhar a velocidade da transcrição"): segundos de fala
     *  já escritos e mandados para escrever. */
    progresso: () => ({ feitos: feitas / TAXA, total: total / TAXA }),
    /** O áudio que ainda não foi mandado para o Whisper bom: o que o rascunho ao vivo mostra. */
    pendente: (ateAgora: Float32Array) => ateAgora.subarray(Math.min(cortado, ateAgora.length)),
    /** Recebe o áudio gravado até agora; se já tem um trecho grande o bastante, manda transcrever. */
    async adiantar(ateAgora: Float32Array) {
      if (ateAgora.length - cortado < min) return
      const corte = pontoDeCorte(ateAgora, cortado, ateAgora.length)
      if (corte - cortado < min / 2) return
      mandar(ateAgora.slice(cortado, corte))
      cortado = corte
    },
    /** Áudio completo ao parar: transcreve o resto e junta tudo, na ordem. */
    async terminar(final: Float32Array): Promise<string> {
      const resto = final.slice(Math.min(cortado, final.length))
      if (resto.length > 0.3 * TAXA || partes.length === 0) mandar(resto)
      // Ninguém espera minutos (vídeo do Luiz, 02/12/2026): o que ainda estiver no bom depois de `esperaFinalMs` vai também para o
      // rápido; o primeiro a responder vale.
      const reserva = o.reserva
      const limite = reserva && noBom.size ? setTimeout(() => {
        for (const it of [...noBom]) { noBom.delete(it); void reserva.transcrever(it.copia).then(it.ok, () => {}) }
      }, o.esperaFinalMs ?? 6000) : null
      try {
        if (o.aoPronto) { await fila; return '' }
        const textos = await Promise.all(partes)
        return textos.map((s) => s.trim()).filter(Boolean).join(' ')
      } finally { if (limite) clearTimeout(limite) }
    },
  }
}
