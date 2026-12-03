// Build só da página de medição (scripts/medir-voz/web). O motor (onnxruntime) vai junto em /ort, como no Atlas.
import { defineConfig } from 'vite'
import { copyFileSync, mkdirSync, readdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
const raiz = resolve(import.meta.dirname, '../../..')
export default defineConfig({
  root: import.meta.dirname,
  build: { outDir: join(raiz, 'dist-medir-voz'), emptyOutDir: true, target: 'esnext' },
  worker: { format: 'es' },
  plugins: [{ name: 'ort', closeBundle() {
    const de = join(raiz, 'node_modules', 'onnxruntime-web', 'dist'), para = join(raiz, 'dist-medir-voz', 'ort')
    mkdirSync(para, { recursive: true })
    for (const f of readdirSync(de)) if (/^ort-wasm-simd-threaded(\.jsep)?\.(wasm|mjs)$/.test(f)) copyFileSync(join(de, f), join(para, f))
  } }],
})
