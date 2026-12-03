// Abre a página de medição num Chromium sem tela, com os cabeçalhos que liberam vários núcleos (como o Atlas libera o
// SharedArrayBuffer), e espera o resultado. Uso: node scripts/medir-voz/navegador.mjs fala.f32 scripts/medir-voz/fala.txt
import { createServer } from 'node:http'
import { readFileSync, existsSync, appendFileSync } from 'node:fs'
import { join, extname, resolve } from 'node:path'
import { chromium } from 'playwright'

const [audio, texto] = process.argv.slice(2).filter((a) => !a.startsWith('--'))
const SEM = process.argv.includes('--sem-rascunho')
const dist = resolve('dist-medir-voz')
const tipos = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.wasm': 'application/wasm', '.txt': 'text/plain; charset=utf-8' }
const srv = createServer((req, res) => {
  const p = decodeURIComponent(new URL(req.url, 'http://x').pathname)
  const arq = p === '/fala.f32' ? audio : p === '/fala.txt' ? texto : join(dist, p === '/' ? 'index.html' : p)
  if (!arq.startsWith(dist) && arq !== audio && arq !== texto) { res.writeHead(403).end(); return }
  if (!existsSync(arq)) { res.writeHead(404).end(); return }
  res.writeHead(200, { 'Content-Type': tipos[extname(arq)] ?? 'application/octet-stream', 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'require-corp', 'Cross-Origin-Resource-Policy': 'cross-origin' })
  res.end(readFileSync(arq))
}).listen(4177)
const nav = await chromium.launch()
const pag = await nav.newPage()
pag.on('console', (m) => { if (m.type() === 'error') console.log('[console]', m.text().slice(0, 300)) })
await pag.goto(`http://localhost:4177/${SEM ? '?semRascunho=1' : ''}`)
await pag.waitForFunction(() => window.__resultado || window.__erro, null, { timeout: 30 * 60_000, polling: 2000 })
const r = await pag.evaluate(() => window.__resultado ?? `ERRO: ${window.__erro}`)
console.log(r)
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, '\n' + r + '\n')
await nav.close(); srv.close()
process.exit(r.startsWith('ERRO') ? 1 : 0)
