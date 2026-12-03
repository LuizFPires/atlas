// Medição da voz do Atlas (Luiz, 03/12/2026: "quero a medição de 5 minutos de fala primeiro para entendermos").
// Faz o mesmo caminho do Atlas instalado num computador SEM placa de vídeo: o áudio "chega" no ritmo real da fala, a cada 1 s o
// Atlas manda os trechos já falados (cortados nas pausas) para o Whisper bom (small, q8), o rápido (tiny) faz o rascunho cinza
// e assume quando o bom fica para trás (src/ui/voz-partes.ts, o MESMO código do app). Mede quanto o texto fica atrás da fala e
// quanto a pessoa espera depois de tocar em parar.
// Uso: node --experimental-strip-types scripts/medir-voz/medir.mjs fala-16k.f32 scripts/medir-voz/fala.txt [--falso] [--threads=N]
import { readFileSync, appendFileSync } from 'node:fs'
import { criarTranscricaoEmPartes, TAXA } from '../../src/ui/voz-partes.ts'

const args = process.argv.slice(2)
const [arqAudio, arqTexto] = args.filter((a) => !a.startsWith('--'))
const FALSO = args.includes('--falso')
const THREADS = Number((args.find((a) => a.startsWith('--threads=')) ?? '').split('=')[1]) || 2
const OPCOES = { language: 'portuguese', task: 'transcribe', chunk_length_s: 30, stride_length_s: 5 } // = voz-whisper.worker.ts
const bruto = readFileSync(arqAudio)
const audio = new Float32Array(bruto.buffer.slice(bruto.byteOffset, bruto.byteOffset + bruto.byteLength))
const duracao = audio.length / TAXA
const seg = (ms) => (ms / 1000).toFixed(1)
const linhas = []
const log = (s) => { console.log(s); linhas.push(s) }

/** Um "Worker" por modelo: uma transcrição por vez, na ordem (como voz-whisper.worker.ts). */
async function criarTranscritor(modelo) {
  if (FALSO) {
    let fila = Promise.resolve()
    return { nome: modelo, dispositivo: 'falso', cargaMs: 0, transcrever: (a) => (fila = fila.then(() => new Promise((ok) => setTimeout(() => ok('palavra '.repeat(Math.round(a.length / TAXA * 2))), (a.length / TAXA) * (modelo.includes('tiny') ? 40 : 250))))) }
  }
  const { pipeline, env } = await import('@huggingface/transformers')
  if (env.backends.onnx.wasm) env.backends.onnx.wasm.numThreads = THREADS
  const t0 = Date.now()
  let asr, dispositivo
  for (const device of ['wasm', 'cpu']) {
    try { asr = await pipeline('automatic-speech-recognition', modelo, { dtype: 'q8', device, session_options: { intraOpNumThreads: THREADS } }); dispositivo = device; break } catch (e) { log(`  (${modelo} em ${device} não rodou: ${String(e?.message ?? e).slice(0, 120)})`) }
  }
  if (!asr) throw new Error(`não consegui carregar ${modelo}`)
  const cargaMs = Date.now() - t0
  let fila = Promise.resolve()
  const limpar = (t) => t.replace(/\[[^\]]{1,40}\]|\([^)]{1,40}\)|♪+/g, ' ').replace(/\s+/g, ' ').trim()
  return {
    nome: modelo, dispositivo, cargaMs, asr,
    transcrever: (a) => (fila = fila.then(async () => { const r = await asr(a, OPCOES); return limpar(Array.isArray(r) ? r.map((x) => x.text).join(' ') : r.text) })),
  }
}

const normalizar = (t) => t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter(Boolean)
/** Erro por palavra (WER): edições mínimas entre o texto falado e o escrito, sobre o número de palavras faladas. */
function erroPorPalavra(certo, escrito) {
  const a = normalizar(certo), b = normalizar(escrito)
  let ant = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i++) {
    const cur = [i]
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(ant[j] + 1, cur[j - 1] + 1, ant[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    ant = cur
  }
  return ant[b.length] / Math.max(1, a.length)
}

log(`# Medição da voz do Atlas: ${seg(duracao * 1000)} s de fala (${(duracao / 60).toFixed(1)} min)`)
log(`Máquina: ${(await import('node:os')).cpus().length} núcleos (${(await import('node:os')).cpus()[0]?.model ?? '?'}), sem placa de vídeo; o Whisper usa ${THREADS} (como o Atlas: metade, até 4).`)
const bom = await criarTranscritor('onnx-community/whisper-small')
const rapido = await criarTranscritor('onnx-community/whisper-tiny')
log(`Carga dos modelos (download da 1ª vez + abrir): small ${seg(bom.cargaMs)} s em ${bom.dispositivo}; tiny ${seg(rapido.cargaMs)} s em ${rapido.dispositivo}.`)
// Aquece (a 1ª passada é sempre mais lenta; no Atlas o modelo é preparado enquanto a pessoa começa a falar).
await bom.transcrever(audio.slice(0, 3 * TAXA)); await rapido.transcrever(audio.slice(0, 3 * TAXA))

// ---------- Simulação no ritmo real da fala ----------
const entregas = [] // { quando (ms desde o início), ateSeg (fim do áudio já escrito) }
const enviados = [] // { quando, de, ate, modelo }
let falado = 0 // amostras já "faladas" (mandadas por adiantar)
let atrasou = null
const rotulado = (t, nome) => ({ preparar: async () => {}, transcrever: (a) => { enviados.push({ quando: Date.now() - inicio, seg: a.length / TAXA, modelo: nome }); return t.transcrever(a) } })
let escritoAte = 0
const textos = [] // o que a pessoa vê no campo, na ordem
const partes = criarTranscricaoEmPartes(rotulado(bom, 'small'), {
  minSegundos: 5, maxAtrasoSegundos: 8, reserva: rotulado(rapido, 'tiny'), aoAtraso: () => { atrasou = Date.now() - inicio },
  aoPronto: (x) => { textos.push(x); const p = partes.progresso(); escritoAte = p.feitos; entregas.push({ quando: Date.now() - inicio, ateSeg: p.feitos }) },
})
const inicio = Date.now()
const agoraSeg = () => (Date.now() - inicio) / 1000
// O rascunho cinza: a cada 1 s o tiny escreve os últimos 12 s ainda não confirmados (pula a vez se o anterior não voltou).
let ocupadoR = false, rascunhos = 0
const timerR = setInterval(() => {
  if (ocupadoR) return
  const ate = Math.min(audio.length, Math.floor(agoraSeg() * TAXA))
  const resto = partes.pendente(audio.subarray(0, ate)).slice(-12 * TAXA)
  if (resto.length <= 0.4 * TAXA) return
  ocupadoR = true; rascunhos++
  void rapido.transcrever(resto.slice()).finally(() => { ocupadoR = false })
}, 1000)
// Amostra do atraso do texto a cada 10 s de fala.
const amostras = []
const timer = setInterval(() => {
  const ate = Math.min(audio.length, Math.floor(agoraSeg() * TAXA))
  falado = ate
  void partes.adiantar(audio.subarray(0, ate).slice())
}, 1000)
const timerA = setInterval(() => { const t = Math.min(agoraSeg(), duracao); amostras.push({ t, atraso: Math.max(0, t - partes.progresso().feitos) }) }, 10_000)
await new Promise((ok) => setTimeout(ok, duracao * 1000))
clearInterval(timer); clearInterval(timerR); clearInterval(timerA)
const parou = Date.now() - inicio
const ultimoAntes = entregas.at(-1)
await partes.terminar(audio)
const fim = Date.now() - inicio
void falado; void escritoAte

// ---------- Resultado ----------
const esperaFinal = fim - parou
const pior = amostras.reduce((m, a) => Math.max(m, a.atraso), 0)
const mandadosTiny = enviados.filter((e) => e.modelo === 'tiny').reduce((s, e) => s + e.seg, 0)
const mandadosSmall = enviados.filter((e) => e.modelo === 'small').reduce((s, e) => s + e.seg, 0)
log('')
log('## Para a pessoa')
log(`- Depois de tocar em PARAR, o texto completo apareceu em **${seg(esperaFinal)} s**.`)
log(`- Durante a fala, o texto definitivo ficou no máximo **${pior.toFixed(0)} s** atrás da voz (a cada 10 s: ${amostras.map((a) => a.atraso.toFixed(0)).join(', ')}).`)
log(`- O rascunho cinza foi atualizado ${rascunhos} vezes em ${seg(duracao * 1000)} s.`)
log(`- O Whisper bom ${atrasou === null ? 'acompanhou a fala o tempo todo' : `ficou para trás aos ${seg(atrasou)} s e o rápido assumiu parte do texto`}: ${mandadosSmall.toFixed(0)} s de fala no small, ${mandadosTiny.toFixed(0)} s no tiny.`)
void ultimoAntes

// Qualidade: cada modelo escrevendo a fala inteira (fora do tempo real), para comparar com o texto de verdade.
if (arqTexto && !FALSO) {
  const certo = readFileSync(arqTexto, 'utf8')
  log(`- O texto que a pessoa recebeu (em partes, small + tiny): erro por palavra de **${(erroPorPalavra(certo, textos.join(' ')) * 100).toFixed(0)}%**.`)
  const t1 = Date.now(); const soSmall = await bom.transcrever(audio); const tSmall = Date.now() - t1
  const t2 = Date.now(); const soTiny = await rapido.transcrever(audio); const tTiny = Date.now() - t2
  log('')
  log('## Sem escrever em partes (como era antes de 23/11), só para comparar')
  log(`- small escrevendo os ${(duracao / 60).toFixed(1)} min de uma vez: ${seg(tSmall)} s (${(tSmall / 1000 / duracao).toFixed(2)}× o tempo da fala). Erro por palavra: ${(erroPorPalavra(certo, soSmall) * 100).toFixed(0)}%.`)
  log(`- tiny de uma vez: ${seg(tTiny)} s (${(tTiny / 1000 / duracao).toFixed(2)}×). Erro por palavra: ${(erroPorPalavra(certo, soTiny) * 100).toFixed(0)}%.`)
  log('')
  log('<details><summary>Texto do small</summary>')
  log('')
  log(soSmall)
  log('</details>')
}
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, linhas.join('\n') + '\n')
process.exit(0)
