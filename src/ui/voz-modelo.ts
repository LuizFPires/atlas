// Qual Whisper roda e como (Luiz, 29/11/2026: transcrição continua no computador, com um modelo maior).
// O texto confirmado: com placa de vídeo (WebGPU), o large-v3-turbo (o melhor em português, ~560 MB baixados uma vez);
// sem placa, o small no processador. O rascunho ao vivo segue no tiny.
export const MODELO_GRANDE = 'onnx-community/whisper-large-v3-turbo'
const BOM = 'onnx-community/whisper-small'

export interface Escolha { modelo: string; device: 'webgpu' | 'wasm'; dtype: string | Record<string, string> }

/** `lenta`: o Atlas mediu que o grande está lento nesta placa (voz-ritmo.ts); aí o texto confirmado fica no small, na placa. */
export function escolherModelo(pedido: string, maquina: { placa: boolean; f16: boolean; lenta?: boolean }): Escolha {
  if (pedido === BOM && maquina.placa && !maquina.lenta) {
    const q = maquina.f16 ? 'q4f16' : 'q4'
    return { modelo: MODELO_GRANDE, device: 'webgpu', dtype: { encoder_model: q, decoder_model_merged: q } }
  }
  if (maquina.placa) return { modelo: pedido, device: 'webgpu', dtype: { encoder_model: 'fp32', decoder_model_merged: 'q4' } }
  return { modelo: pedido, device: 'wasm', dtype: 'q8' }
}
