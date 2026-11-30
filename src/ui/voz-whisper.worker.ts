// Worker do Whisper (transcrição no computador). Roda fora da tela para não travar nada.
// Modelo: com placa de vídeo, o whisper-large-v3-turbo; sem placa, o whisper-small q8 (voz-modelo.ts, Luiz 29/11/2026). Baixado uma vez do Hugging Face e guardado no cache do app.
// Os arquivos do motor (onnxruntime .wasm) vão junto do app em ./ort/ (nada de CDN): ver o plugin em vite.config.ts.
import { env, pipeline, type AutomaticSpeechRecognitionPipeline } from '@huggingface/transformers'
import { limparTranscricao } from './voz-partes'
import { escolherModelo } from './voz-modelo'

// Qual modelo vem em cada mensagem (voz-motor.ts): o bom (small) confirma o texto; o rápido (base) faz o rascunho ao vivo.
// Cada um roda no seu próprio Worker. Sem modelo na mensagem: o bom.
const MODELO = 'onnx-community/whisper-small'

env.allowLocalModels = false
env.useBrowserCache = true
const onnx = env.backends.onnx as { wasm?: { wasmPaths?: string; numThreads?: number } }
if (onnx.wasm) {
  onnx.wasm.wasmPaths = new URL('../ort/', import.meta.url).href
  // Vários núcleos do processador quando o Atlas libera o SharedArrayBuffer (main.cjs); senão, um só, como antes.
  const nucleos = typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || 2 : 2
  // Metade dos núcleos (até 4): o resto fica livre para a tela seguir leve enquanto a fala é escrita (Luiz, 29/11/2026).
  onnx.wasm.numThreads = typeof SharedArrayBuffer !== 'undefined' ? Math.max(1, Math.min(4, Math.floor(nucleos / 2))) : 1
}

let asr: Promise<AutomaticSpeechRecognitionPipeline> | null = null
let modeloCarregado = ''
const progressoPorArquivo = new Map<string, { carregado: number; total: number }>()

// `pipeline` tem tipos genéricos pesados demais para o TypeScript: chamamos por uma assinatura simples.
const criar = pipeline as unknown as (tarefa: string, modelo: string, o: Record<string, unknown>) => Promise<AutomaticSpeechRecognitionPipeline>
const progresso = (p: { status?: string; file?: string; loaded?: number; total?: number }) => {
  if (p.status !== 'progress' || !p.file || !p.total) return
  progressoPorArquivo.set(p.file, { carregado: p.loaded ?? 0, total: p.total })
  let c = 0, t = 0
  for (const v of progressoPorArquivo.values()) { c += v.carregado; t += v.total }
  self.postMessage({ tipo: 'progresso', pct: t ? Math.min(99, Math.round((c / t) * 100)) : 0 })
}

/** Placa de vídeo (WebGPU): o Whisper grande (voz-modelo.ts). Sem ela, ou se falhar, o small no processador (wasm, q8). */
async function criarPipeline(modelo: string, lenta: boolean) {
  const gpu = (self.navigator as Navigator & { gpu?: { requestAdapter(): Promise<{ features?: Set<string> } | null> } }).gpu
  if (gpu) {
    try {
      const placa = await gpu.requestAdapter()
      if (placa) {
        const e = escolherModelo(modelo, { placa: true, f16: !!placa.features?.has('shader-f16'), lenta })
        return await criar('automatic-speech-recognition', e.modelo, { device: e.device, dtype: e.dtype, progress_callback: progresso })
      }
    } catch { /* placa sem suporte: segue no processador */ }
  }
  const e = escolherModelo(modelo, { placa: false, f16: false })
  return criar('automatic-speech-recognition', e.modelo, { dtype: e.dtype, device: e.device, progress_callback: progresso })
}

function carregar(modelo: string, lenta: boolean) {
  const chave = `${modelo}|${lenta}`
  if (!asr || modeloCarregado !== chave) {
    modeloCarregado = chave
    asr = criarPipeline(modelo, lenta)
    asr.catch(() => { asr = null })
  }
  return asr
}

// Uma transcrição por vez (os trechos chegam enquanto a pessoa ainda fala): fila simples, na ordem.
let fila: Promise<unknown> = Promise.resolve()
self.onmessage = (ev: MessageEvent) => { fila = fila.then(() => tratar(ev)) }

async function tratar(ev: MessageEvent) {
  const m = ev.data as { tipo: string; id: number; audio?: Float32Array; modelo?: string; lenta?: boolean; idioma?: string }
  const lenta = m.lenta === true
  const modelo = typeof m.modelo === 'string' && /^onnx-community\/whisper-[a-z0-9.-]+$/.test(m.modelo) ? m.modelo : MODELO
  try {
    if (m.tipo === 'preparar') {
      await carregar(modelo, lenta)
      self.postMessage({ tipo: 'progresso', pct: 100 })
      self.postMessage({ tipo: 'texto', id: m.id, texto: '' })
      return
    }
    if (m.tipo === 'transcrever' && m.audio) {
      const t = await carregar(modelo, lenta)
      const r = await t(m.audio, { language: m.idioma === 'en' ? 'english' : 'portuguese', task: 'transcribe', chunk_length_s: 30, stride_length_s: 5 })
      const texto = limparTranscricao(Array.isArray(r) ? r.map((x) => x.text).join(' ') : r.text)
      self.postMessage({ tipo: 'texto', id: m.id, texto })
    }
  } catch (e) {
    self.postMessage({ tipo: 'erro', id: m.id, erro: e instanceof Error ? e.message : String(e) })
  }
}
