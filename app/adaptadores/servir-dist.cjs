// "Ver como ficou" (Luiz, 10/12/2026 19h52): abrir dist/index.html como arquivo (file://) deixava a tela branca, porque o
// sistema pede /assets/... a partir da raiz do endereço. Aqui o Atlas serve a pasta dist da obra num endereço local
// (http://127.0.0.1:<porta livre>/), do mesmo jeito que ela roda na internet.
// Segurança: só escuta neste computador; só lê arquivos de dentro de <obra>/dist (sem link simbólico, sem "..");
// rota que não é arquivo (ex.: /pedidos/12) devolve a página principal, como na Vercel.
// COMO TESTAR: node --test app/adaptadores/servir-dist.teste.cjs
'use strict'
const fs = require('node:fs')
const http = require('node:http')
const path = require('node:path')
const { caminhoSeguro } = require('../seguro.cjs')

const TIPOS = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp',
  '.ico': 'image/x-icon', '.woff': 'font/woff', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.txt': 'text/plain; charset=utf-8',
  '.map': 'application/json', '.wasm': 'application/wasm', '.mp4': 'video/mp4', '.webm': 'video/webm', '.mp3': 'audio/mpeg',
}

/** Arquivo comum dentro de `dist` (nunca link, nunca fora). */
function arquivoDentro(dist, rel) {
  const alvo = path.resolve(dist, '.' + path.posix.normalize('/' + rel))
  if (alvo !== dist && !alvo.startsWith(dist + path.sep)) return null
  try { const st = fs.lstatSync(alvo); return st.isFile() ? alvo : null } catch { return null }
}

function criarServirDist({ raiz }) {
  const servidores = new Map() // pasta → { srv, url }

  async function abrir(pasta) {
    const ja = servidores.get(pasta)
    if (ja) return ja.url
    const dist = caminhoSeguro(raiz, pasta, 'dist')
    const index = path.join(dist, 'index.html')
    let ok = false
    try { const d = fs.lstatSync(dist); ok = d.isDirectory() && fs.lstatSync(index).isFile() } catch { ok = false }
    if (!ok) throw new Error('sem-teste')
    const srv = http.createServer((req, res) => {
      if (req.method !== 'GET' && req.method !== 'HEAD') { res.statusCode = 405; res.end(); return }
      let rel = '/'
      try { rel = decodeURIComponent(new URL(req.url || '/', 'http://x').pathname) } catch { res.statusCode = 400; res.end(); return }
      if (rel.includes('\0')) { res.statusCode = 400; res.end(); return }
      let arq = rel.endsWith('/') ? arquivoDentro(dist, rel + 'index.html') : arquivoDentro(dist, rel)
      // Rota do sistema (sem extensão) → a página principal. Arquivo com extensão que falta → 404.
      if (!arq && !path.posix.extname(rel)) arq = index
      if (!arq) { res.statusCode = 404; res.end('não encontrado'); return }
      res.setHeader('Content-Type', TIPOS[path.extname(arq).toLowerCase()] || 'application/octet-stream')
      res.setHeader('Cache-Control', 'no-store')
      res.setHeader('X-Content-Type-Options', 'nosniff')
      if (req.method === 'HEAD') { res.end(); return }
      fs.createReadStream(arq).on('error', () => { res.statusCode = 500; res.end() }).pipe(res)
    })
    await new Promise((ok2, erro) => { srv.once('error', erro); srv.listen(0, '127.0.0.1', ok2) })
    const url = `http://127.0.0.1:${srv.address().port}/`
    servidores.set(pasta, { srv, url })
    return url
  }

  /** Ao fechar o Atlas (ou quando a obra muda de versão): derruba os endereços. */
  function encerrar(pasta) {
    for (const [p, s] of servidores) {
      if (pasta && p !== pasta) continue
      try { s.srv.close(); s.srv.closeAllConnections?.() } catch { /* já fechou */ }
      servidores.delete(p)
    }
  }

  return { abrir, encerrar }
}

module.exports = { criarServirDist }
