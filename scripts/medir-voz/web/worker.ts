// O MESMO jeito do voz-whisper.worker.ts do Atlas: wasm, q8, metade dos núcleos (até 4), uma transcrição por vez.
import { env, pipeline } from '@huggingface/transformers'
import { limparTranscricao } from '../../../src/ui/voz-partes'

env.allowLocalModels = false
const onnx = env.backends.onnx as { wasm?: { wasmPaths?: string; numThreads?: number } }
if (onnx.wasm) {
  onnx.wasm.wasmPaths = new URL('/ort/', self.location.href).href
  const nucleos = navigator.hardwareConcurrency || 2
  onnx.wasm.numThreads = typeof SharedArrayBuffer !== 'undefined' ? Math.max(1, Math.min(4, Math.floor(nucleos / 2))) : 1
}
const criar = pipeline as unknown as (t: string, m: string, o: Record<string, unknown>) => Promise<(a: Float32Array, o: Record<string, unknown>) => Promise<{ text: string } | { text: string }[]>>
let asr: ReturnType<typeof criar> | null = null
let fila: Promise<unknown> = Promise.resolve()
self.onmessage = (ev: MessageEvent) => { fila = fila.then(() => tratar(ev.data)) }
async function tratar(m: { tipo: string; id: number; modelo: string; audio?: Float32Array }) {
  try {
    if (!asr) asr = criar('automatic-speech-recognition', m.modelo, { device: 'wasm', dtype: 'q8' })
    const t = await asr
    if (m.tipo === 'preparar') { self.postMessage({ id: m.id, texto: '', threads: onnx.wasm?.numThreads }); return }
    const r = await t(m.audio!, { language: 'portuguese', task: 'transcribe', chunk_length_s: 30, stride_length_s: 5 })
    self.postMessage({ id: m.id, texto: limparTranscricao(Array.isArray(r) ? r.map((x) => x.text).join(' ') : r.text) })
  } catch (e) { self.postMessage({ id: m.id, erro: String(e) }) }
}
