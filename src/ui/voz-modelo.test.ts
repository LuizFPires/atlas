import { escolherModelo, MODELO_GRANDE } from './voz-modelo'

// Luiz (29/11/2026): "a transcrição ficou muito ruim" e escolheu continuar no computador com um Whisper maior.
test('com placa de vídeo, o texto confirmado usa o Whisper grande (large-v3-turbo) no formato da placa', () => {
  expect(escolherModelo('onnx-community/whisper-small', { placa: true, f16: true })).toEqual({ modelo: MODELO_GRANDE, device: 'webgpu', dtype: { encoder_model: 'q4f16', decoder_model_merged: 'q4f16' } })
  expect(escolherModelo('onnx-community/whisper-small', { placa: true, f16: false }).dtype).toEqual({ encoder_model: 'q4', decoder_model_merged: 'q4' })
})
test('sem placa, fica no small (não mais o base) no processador', () => {
  expect(escolherModelo('onnx-community/whisper-small', { placa: false, f16: false })).toEqual({ modelo: 'onnx-community/whisper-small', device: 'wasm', dtype: 'q8' })
})
test('o rascunho ao vivo continua no tiny, rápido', () => {
  expect(escolherModelo('onnx-community/whisper-tiny', { placa: true, f16: true }).modelo).toBe('onnx-community/whisper-tiny')
  expect(escolherModelo('onnx-community/whisper-tiny', { placa: false, f16: false }).device).toBe('wasm')
})
