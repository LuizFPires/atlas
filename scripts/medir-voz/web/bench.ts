// Medição no navegador (Chromium, o mesmo motor da janela do Atlas): dois Workers (small e tiny), o código de partes do app,
// o áudio chegando no ritmo real da fala. Resultado em window.__resultado.
import { criarTranscricaoEmPartes, TAXA } from '../../../src/ui/voz-partes'

const saida = document.getElementById('saida')!
const linhas: string[] = []
const log = (s: string) => { linhas.push(s); saida.textContent = linhas.join('\n'); console.log(s) }
const seg = (ms: number) => (ms / 1000).toFixed(1)
const w = window as unknown as { __resultado?: string; __erro?: string }

function transcritor(modelo: string) {
  const wk = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
  let id = 0
  const esperando = new Map<number, (r: { texto?: string; erro?: string; threads?: number }) => void>()
  wk.onmessage = (e) => { esperando.get(e.data.id)?.(e.data); esperando.delete(e.data.id) }
  const pedir = (tipo: string, audio?: Float32Array) => new Promise<{ texto?: string; erro?: string; threads?: number }>((ok) => { const n = ++id; esperando.set(n, ok); wk.postMessage({ tipo, id: n, modelo, audio }) })
  return {
    preparar: async () => { const r = await pedir('preparar'); if (r.erro) throw new Error(r.erro); return r.threads },
    transcrever: async (a: Float32Array) => { const r = await pedir('transcrever', a); if (r.erro) throw new Error(r.erro); return r.texto ?? '' },
  }
}

const normalizar = (t: string) => t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter(Boolean)
function erroPorPalavra(certo: string, escrito: string) {
  const a = normalizar(certo), b = normalizar(escrito)
  let ant = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i++) { const cur = [i]; for (let j = 1; j <= b.length; j++) cur[j] = Math.min(ant[j] + 1, cur[j - 1] + 1, ant[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); ant = cur }
  return ant[b.length] / Math.max(1, a.length)
}

const SEM_RASCUNHO = new URLSearchParams(location.search).has('semRascunho')

async function medir() {
  const audio = new Float32Array(await (await fetch('/fala.f32')).arrayBuffer())
  const certo = await (await fetch('/fala.txt')).text()
  const duracao = audio.length / TAXA
  log(`# No navegador (Chromium, motor da janela do Atlas): ${seg(duracao * 1000)} s de fala${SEM_RASCUNHO ? ', SEM o rascunho cinza' : ', com o rascunho cinza'}`)
  log(`Núcleos: ${navigator.hardwareConcurrency}; isolado (vários núcleos liberados): ${self.crossOriginIsolated}; placa de vídeo: não usada (wasm)`)
  const bom = transcritor('onnx-community/whisper-small'), rapido = transcritor('onnx-community/whisper-tiny')
  const c0 = performance.now(); const th = await bom.preparar(); await rapido.preparar()
  log(`Modelos prontos em ${seg(performance.now() - c0)} s (inclui download). Whisper com ${th} núcleos.`)
  await bom.transcrever(audio.slice(0, 3 * TAXA)); await rapido.transcrever(audio.slice(0, 3 * TAXA))
  // Ritmo de cada modelo num trecho típico de 5 s (o que o Atlas manda a cada respiro).
  const t5 = audio.slice(20 * TAXA, 25 * TAXA)
  let x = performance.now(); await bom.transcrever(t5.slice()); const msSmall5 = performance.now() - x
  x = performance.now(); await rapido.transcrever(t5.slice()); const msTiny5 = performance.now() - x
  log(`Um trecho de 5 s de fala: small ${seg(msSmall5)} s, tiny ${seg(msTiny5)} s.`)

  const enviados: { seg: number; modelo: string }[] = []
  const rot = (t: ReturnType<typeof transcritor>, nome: string) => ({ preparar: async () => {}, transcrever: (a: Float32Array) => { enviados.push({ seg: a.length / TAXA, modelo: nome }); return t.transcrever(a) } })
  const textos: string[] = []
  let atrasou: number | null = null
  const inicio = performance.now()
  const agora = () => (performance.now() - inicio) / 1000
  const partes = criarTranscricaoEmPartes(rot(bom, 'small'), { minSegundos: 5, maxAtrasoSegundos: 8, reserva: rot(rapido, 'tiny'), aoAtraso: () => { atrasou = agora() }, aoPronto: (s) => { textos.push(s) } })
  let ocupadoR = false, rascunhos = 0
  const tR = setInterval(() => {
    if (ocupadoR || SEM_RASCUNHO) return
    const resto = partes.pendente(audio.subarray(0, Math.min(audio.length, Math.floor(agora() * TAXA)))).slice(-12 * TAXA)
    if (resto.length <= 0.4 * TAXA) return
    ocupadoR = true; rascunhos++
    void rapido.transcrever(resto.slice()).finally(() => { ocupadoR = false })
  }, 1000)
  const tA = setInterval(() => { void partes.adiantar(audio.slice(0, Math.min(audio.length, Math.floor(agora() * TAXA)))) }, 1000)
  const amostras: number[] = []
  const tS = setInterval(() => { amostras.push(Math.max(0, Math.min(agora(), duracao) - partes.progresso().feitos)) }, 10_000)
  await new Promise((ok) => setTimeout(ok, duracao * 1000))
  clearInterval(tR); clearInterval(tA); clearInterval(tS)
  const parou = performance.now()
  const pAntes = partes.progresso()
  await partes.terminar(audio)
  const espera = performance.now() - parou
  const tiny = enviados.filter((e) => e.modelo === 'tiny').reduce((s, e) => s + e.seg, 0)
  const small = enviados.filter((e) => e.modelo === 'small').reduce((s, e) => s + e.seg, 0)
  log('')
  log('## Para a pessoa')
  log(`- Ao tocar em PARAR faltavam ${(pAntes.total - pAntes.feitos + (duracao - pAntes.total)).toFixed(0)} s de fala por escrever; o texto completo apareceu em **${seg(espera)} s**.`)
  log(`- Durante a fala, o texto definitivo ficou no máximo **${Math.max(0, ...amostras).toFixed(0)} s** atrás da voz (a cada 10 s: ${amostras.map((a) => a.toFixed(0)).join(', ')}).`)
  log(`- Rascunho cinza atualizado ${rascunhos} vezes.`)
  log(`- ${atrasou === null ? 'O small acompanhou a fala o tempo todo' : `O small ficou para trás aos ${atrasou.toFixed(0)} s e o tiny assumiu`}: ${small.toFixed(0)} s de fala no small, ${tiny.toFixed(0)} s no tiny.`)
  log(`- Erro por palavra do texto que a pessoa recebeu: **${(erroPorPalavra(certo, textos.join(' ')) * 100).toFixed(0)}%**.`)
  w.__resultado = linhas.join('\n')
}
medir().catch((e) => { w.__erro = String(e); log(`ERRO: ${String(e)}`) })
