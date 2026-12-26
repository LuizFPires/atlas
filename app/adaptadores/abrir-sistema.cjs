// Conferência automática, parte A (Luiz, 04/12/2026): em 2 de 9 rodadas do teste de verdade a obra deu a mudança como pronta
// sem o fiscal ter aberto o sistema (a conferência é só uma instrução para a IA, e de vez em quando ela pula). Aqui o PRÓPRIO
// Atlas monta o sistema neste computador (npm run build), liga (npm run preview numa porta livre), abre a tela inicial num
// navegador de verdade e desliga. Não gasta nada do plano do Claude do cliente.
//
// O que isto prova: o sistema monta, liga e a tela inicial mostra alguma coisa. O que NÃO prova: a mudança em si (não entra
// com conta de teste nem repete o passo do cliente). Isso é a parte B (o fiscal chamado de novo, em posobra.cjs).
//
// Segurança: só os comandos "build" e "preview" do package.json da própria obra (os mesmos que a linha já roda), sem texto do
// cliente em argumento; o servidor escuta só neste computador e é derrubado no fim, com todos os filhos.
'use strict'
const fs = require('node:fs')
const net = require('node:net')
const path = require('node:path')
const childProcess = require('node:child_process')
const { caminhoSeguro } = require('../seguro.cjs')

const PASTA_OK = /^[a-z0-9][a-z0-9-]*$/
const portaLivre = () => new Promise((ok, erro) => { const s = net.createServer(); s.once('error', erro); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => ok(p)) }) })
const esperar = (ms) => new Promise((r) => setTimeout(r, ms))

/** Derruba o processo e os filhos (o npm abre o servidor num filho). */
function derrubar(proc, plataforma) {
  if (!proc || proc.exitCode !== null) return
  try {
    if (plataforma === 'win32') childProcess.spawnSync('taskkill', ['/pid', String(proc.pid), '/T', '/F'], { windowsHide: true })
    else process.kill(-proc.pid, 'SIGKILL')
  } catch { try { proc.kill('SIGKILL') } catch { /* já saiu */ } }
}

/** O texto que a pessoa veria na tela (sem marcação, script nem estilo). */
const textoVisivel = (html) => String(html || '').replace(/<(script|style|noscript|template)\b[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&[a-z#0-9]+;/gi, ' ').replace(/\s+/g, ' ').trim()

/**
 * `capturar`: o navegador de verdade (print-sistema.cjs capturarTela). Devolve sempre um objeto, nunca lança:
 *   { estado: 'abriu', print }            a tela inicial carregou e mostra alguma coisa
 *   { estado: 'com-erro', motivo, print } abriu, mas a tela veio vazia
 *   { estado: 'nao-abriu', motivo }       sem-comando | nao-montou | nao-ligou | sem-navegador | pasta-invalida
 */
function criarAbrirSistema({ raiz, capturar, plataforma = process.platform, env: envBase = process.env, limites = {}, configurar = null }) {
  const LIM = { montar: 4 * 60_000, subir: 40_000, ...limites }
  const npm = plataforma === 'win32' ? 'npm.cmd' : 'npm'
  const opcoes = (cwd, env = envBase) => ({ cwd, env, windowsHide: true, shell: plataforma === 'win32', detached: plataforma !== 'win32', stdio: 'ignore' })
  const ateSair = (proc, ms) => new Promise((ok) => {
    const t = setTimeout(() => { derrubar(proc, plataforma); ok(null) }, ms)
    proc.once('error', () => { clearTimeout(t); ok(null) })
    proc.once('exit', (c) => { clearTimeout(t); ok(c) })
  })
  return async function abrirSistema(pasta) {
    pasta = String(pasta)
    let dir = null
    try { if (PASTA_OK.test(pasta)) { const d = caminhoSeguro(raiz, pasta); if (fs.statSync(d).isDirectory()) dir = d } } catch { dir = null }
    if (!dir) return { estado: 'nao-abriu', motivo: 'pasta-invalida' }
    let scripts = null
    try { scripts = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8')).scripts } catch { scripts = null }
    if (!scripts || typeof scripts.build !== 'string' || typeof scripts.preview !== 'string') return { estado: 'nao-abriu', motivo: 'sem-comando' }
    // Com as configurações públicas do banco (Luiz, 26/12/2026, FIO): sem elas o print da conferência era "ainda não está ligado ao banco".
    let publicas = {}
    if (configurar) { try { publicas = (await configurar(dir)) || {} } catch { publicas = {} } }
    if ((await ateSair(childProcess.spawn(npm, ['run', 'build'], opcoes(dir, { ...envBase, ...publicas })), LIM.montar)) !== 0) return { estado: 'nao-abriu', motivo: 'nao-montou' }
    let porta
    try { porta = await portaLivre() } catch { return { estado: 'nao-abriu', motivo: 'nao-ligou' } }
    const url = `http://localhost:${porta}/`
    const srv = childProcess.spawn(npm, ['run', 'preview', '--', '--port', String(porta), '--strictPort'], opcoes(dir))
    srv.once('error', () => {})
    try {
      const fim = Date.now() + LIM.subir
      let ligou = false
      while (!ligou && Date.now() < fim && srv.exitCode === null) {
        try { const r = await fetch(url, { signal: AbortSignal.timeout(2500) }); ligou = r.status < 500 } catch { ligou = false }
        if (!ligou) await esperar(400)
      }
      if (!ligou) return { estado: 'nao-abriu', motivo: 'nao-ligou' }
      let c
      try { c = await capturar({ url }) } catch { return { estado: 'nao-abriu', motivo: 'sem-navegador' } }
      const print = c && Buffer.isBuffer(c.png) && c.png.length ? c.png : null
      if (textoVisivel(c && c.html).length < 20) return { estado: 'com-erro', motivo: 'tela-vazia', ...(print ? { print } : {}) }
      return { estado: 'abriu', ...(print ? { print } : {}) }
    } finally {
      derrubar(srv, plataforma)
      await esperar(150)
    }
  }
}

module.exports = { criarAbrirSistema, textoVisivel }
