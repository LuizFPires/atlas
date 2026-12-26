// Print do sistema DE VERDADE (Luiz, 02/12/2026: "Todo usuário, quando for ver essa melhoria, vai ver como tá e como vai ficar
// direto na tela dele. Não pode ser um desenho esquemático"). Abre o sistema no ar num navegador do computador (Edge ou Chrome,
// sem janela, perfil novo e vazio: nada das contas do cliente), faz o passo dele, aplica as trocas da melhoria (quando pedidas)
// e devolve o print da página inteira e uma cópia do HTML da tela (sem scripts) para o Claude saber o que trocar.
// Mesma técnica do .claude/hooks/ao-vivo.cjs (protocolo do navegador por WebSocket), mas dentro do app: o processo principal nunca
// executa código vindo do kit da obra.
'use strict'
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { spawn } = require('node:child_process')

function acharNavegador(env = process.env, plataforma = process.platform, existe = fs.existsSync) {
  if (env.ATLAS_NAVEGADOR && existe(env.ATLAS_NAVEGADOR)) return env.ATLAS_NAVEGADOR
  const c = []
  if (plataforma === 'win32') {
    for (const base of [env['ProgramFiles(x86)'], env.ProgramFiles, env.LOCALAPPDATA].filter(Boolean)) {
      c.push(path.join(base, 'Microsoft', 'Edge', 'Application', 'msedge.exe'), path.join(base, 'Google', 'Chrome', 'Application', 'chrome.exe'))
    }
  } else if (plataforma === 'darwin') {
    c.push('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge', '/Applications/Chromium.app/Contents/MacOS/Chromium')
  } else {
    for (const d of (env.PATH || '').split(':').concat(['/usr/bin', '/usr/local/bin'])) for (const n of ['google-chrome', 'chromium', 'chromium-browser', 'microsoft-edge']) c.push(path.join(d, n))
  }
  return c.find((x) => { try { return existe(x) } catch { return false } }) || null
}

const enderecoValido = (u) => { try { const x = new URL(u); return x.protocol === 'http:' || x.protocol === 'https:' } catch { return false } }

function conectar(ws) {
  let id = 0
  const pendentes = new Map()
  const ouvintes = []
  ws.addEventListener('message', (ev) => {
    let m
    try { m = JSON.parse(typeof ev.data === 'string' ? ev.data : Buffer.from(ev.data).toString('utf8')) } catch { return }
    if (m.id && pendentes.has(m.id)) { const p = pendentes.get(m.id); pendentes.delete(m.id); if (m.error) p.nao(new Error(m.error.message)); else p.ok(m.result) }
    else if (m.method) for (const o of ouvintes) o(m.method, m.params || {})
  })
  return {
    mandar: (method, params = {}, ms = 30_000) => new Promise((ok, nao) => {
      const n = ++id
      const t = setTimeout(() => { pendentes.delete(n); nao(new Error(`sem resposta: ${method}`)) }, ms)
      pendentes.set(n, { ok: (r) => { clearTimeout(t); ok(r) }, nao: (e) => { clearTimeout(t); nao(e) } })
      ws.send(JSON.stringify({ id: n, method, params }))
    }),
    ouvir: (f) => ouvintes.push(f),
  }
}

// Roda NA PÁGINA: acha campos e botões pelo que a pessoa vê, aplica as trocas (sem script nem evento) e tira a cópia do HTML.
const AJUDANTES = `(() => {
  const vis = (e) => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' }
  const norm = (t) => String(t || '').replace(/\\s+/g, ' ').trim().toLowerCase()
  window.__atlasClicar = (texto) => {
    const alvo = norm(texto)
    const todos = [...document.querySelectorAll('button, a, [role=button], input[type=submit], input[type=button], summary, label, [onclick]')].filter(vis)
    const nome = (e) => norm(e.innerText || e.value || e.getAttribute('aria-label') || e.title)
    const e = todos.find((x) => nome(x) === alvo) || todos.find((x) => nome(x).includes(alvo))
    if (!e) return false
    e.scrollIntoView({ block: 'center' }); e.click(); return true
  }
  window.__atlasEscrever = (campo, texto) => {
    const alvo = norm(campo)
    const campos = [...document.querySelectorAll('input, textarea, [contenteditable=true]')].filter(vis)
    const rot = (e) => { const l = e.id && document.querySelector('label[for="' + CSS.escape(e.id) + '"]'); return norm([e.placeholder, e.getAttribute('aria-label'), e.name, l && l.innerText, e.closest('label') && e.closest('label').innerText].filter(Boolean).join(' | ')) }
    const e = campos.find((x) => rot(x).split(' | ').includes(alvo)) || campos.find((x) => rot(x).includes(alvo))
    if (!e) return false
    e.focus()
    if (e.isContentEditable) { e.textContent = texto } else {
      const proto = e.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype
      Object.getOwnPropertyDescriptor(proto, 'value').set.call(e, texto)
    }
    e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true }))
    if (e.form) e.form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    return true
  }
  const limpar = (html) => {
    const t = document.createElement('template'); t.innerHTML = String(html || '')
    t.content.querySelectorAll('script, iframe, object, embed, base, meta, link[rel=import]').forEach((x) => x.remove())
    t.content.querySelectorAll('*').forEach((x) => { for (const a of [...x.attributes]) { if (/^on/i.test(a.name) || /^\\s*javascript:/i.test(a.value)) x.removeAttribute(a.name) } })
    return t.innerHTML
  }
  window.__atlasTrocar = (trocas) => {
    let feitas = 0
    for (const tr of trocas) {
      if (tr.modo === 'estilo') { const s = document.createElement('style'); s.textContent = String(tr.html || ''); document.head.appendChild(s); feitas++; continue }
      let alvos = []
      try { alvos = [...document.querySelectorAll(tr.seletor)].slice(0, 60) } catch { alvos = [] }
      for (const el of alvos) {
        const h = limpar(tr.html)
        if (tr.modo === 'dentro') el.innerHTML = h
        else if (tr.modo === 'antes') el.insertAdjacentHTML('beforebegin', h)
        else if (tr.modo === 'depois') el.insertAdjacentHTML('afterend', h)
        else el.outerHTML = h
        feitas++
      }
    }
    return feitas
  }
  window.__atlasCopia = (max) => {
    const c = document.documentElement.cloneNode(true)
    c.querySelectorAll('script, noscript, iframe, svg path, link[rel=preload], link[rel=modulepreload]').forEach((x) => x.remove())
    c.querySelectorAll('*').forEach((x) => { for (const a of [...x.attributes]) { if (/^on/i.test(a.name)) x.removeAttribute(a.name); else if (a.name === 'style' && a.value.length > 300) x.setAttribute('style', a.value.slice(0, 300)) } })
    c.querySelectorAll('style').forEach((x) => { if (x.textContent.length > 4000) x.textContent = x.textContent.slice(0, 4000) + ' /* … */' })
    const h = c.outerHTML
    return h.length > max ? h.slice(0, max) + '\\n<!-- … (cortado) -->' : h
  }
  return true
})()`

async function abrir(navegador, { celular }) {
  const perfil = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-previa-'))
  const proc = spawn(navegador, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${perfil}`, '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--disable-sync', '--hide-scrollbars', `--window-size=${celular ? '390,844' : '1280,900'}`, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] })
  const fechar = () => { try { proc.kill() } catch { /* já fechou */ } setTimeout(() => { try { fs.rmSync(perfil, { recursive: true, force: true }) } catch { /* fica no temp */ } }, 500).unref() }
  try {
    const porta = await new Promise((ok, nao) => {
      let buf = ''
      const t = setTimeout(() => nao(new Error('navegador-nao-abriu')), 20_000)
      proc.stderr.on('data', (d) => { buf += d; const m = /DevTools listening on ws:\/\/[^:]+:(\d+)\//.exec(buf); if (m) { clearTimeout(t); ok(Number(m[1])) } })
      proc.on('exit', () => { clearTimeout(t); nao(new Error('navegador-nao-abriu')) })
    })
    const lista = await (await fetch(`http://127.0.0.1:${porta}/json/list`)).json()
    const ws = new WebSocket(lista.find((x) => x.type === 'page').webSocketDebuggerUrl)
    await new Promise((ok, nao) => { ws.addEventListener('open', ok); ws.addEventListener('error', () => nao(new Error('navegador-nao-abriu'))) })
    return { cdp: conectar(ws), fechar: () => { try { ws.close() } catch { /* já fechou */ } fechar() } }
  } catch (e) { fechar(); throw e }
}

/**
 * Print da página inteira (até `alturaMax` px) depois dos passos e das trocas.
 * @returns {Promise<{ png: Buffer, html: string, titulo: string, endereco: string, passos: boolean[], trocasFeitas: number }>}
 */
async function capturarTela({ url, guardar = null, passos = [], trocas = [], celular = false, alturaMax = 2400, maxHtml = 120_000, navegador = acharNavegador() }) {
  if (!enderecoValido(url)) throw new Error('endereco-invalido')
  if (!navegador) throw new Error('sem-navegador')
  const { cdp, fechar } = await abrir(navegador, { celular })
  const esperar = (ms) => new Promise((r) => setTimeout(r, ms))
  const avaliar = async (expr) => (await cdp.mandar('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true })).result.value
  try {
    await cdp.mandar('Page.enable'); await cdp.mandar('Runtime.enable')
    const largura = celular ? 390 : 1280
    await cdp.mandar('Emulation.setDeviceMetricsOverride', { width: largura, height: celular ? 844 : 900, deviceScaleFactor: celular ? 2 : 1, mobile: celular })
    let carregou = null
    cdp.ouvir((m) => { if (m === 'Page.loadEventFired' && carregou) carregou() })
    const carregar = async (u) => {
      let limite
      await Promise.race([new Promise((ok) => { carregou = ok; cdp.mandar('Page.navigate', { url: u }).catch(() => ok()) }), new Promise((ok) => { limite = setTimeout(ok, 30_000) })])
      clearTimeout(limite)
      await esperar(1800)
      await avaliar(AJUDANTES)
    }
    // Fotos das telas de hoje (26/12/2026): a sessão de exemplo entra antes de a página abrir, só na memória deste navegador.
    if (guardar) await cdp.mandar('Page.addScriptToEvaluateOnNewDocument', { source: `try { for (const [k, v] of Object.entries(${JSON.stringify(guardar)})) if (sessionStorage.getItem(k) === null) sessionStorage.setItem(k, v) } catch {}` })
    await carregar(url)
    const feitos = []
    for (const p of passos.slice(0, 12)) {
      let ok = true
      if (p.clicar) ok = !!(await avaliar(`window.__atlasClicar(${JSON.stringify(String(p.clicar))})`))
      else if (p.escrever) ok = !!(await avaliar(`window.__atlasEscrever(${JSON.stringify(String(p.escrever.campo))}, ${JSON.stringify(String(p.escrever.texto ?? ''))})`))
      else if (p.esperar) await esperar(Math.min(Number(p.esperar) || 0, 10_000))
      else if (p.ir && enderecoValido(p.ir)) await carregar(p.ir)
      else ok = false
      feitos.push(ok)
      if (!p.esperar) { await esperar(1500); await avaliar(AJUDANTES) }
    }
    const trocasFeitas = trocas.length ? Number(await avaliar(`window.__atlasTrocar(${JSON.stringify(trocas)})`)) || 0 : 0
    if (trocas.length) await esperar(1500) // imagens novas carregando
    const html = String(await avaliar(`window.__atlasCopia(${Number(maxHtml)})`) || '')
    const altura = Math.min(alturaMax, Math.max(celular ? 844 : 900, Number(await avaliar('Math.max(document.documentElement.scrollHeight, document.body ? document.body.scrollHeight : 0)')) || 0))
    await cdp.mandar('Emulation.setDeviceMetricsOverride', { width: largura, height: altura, deviceScaleFactor: celular ? 2 : 1, mobile: celular })
    await esperar(400)
    const shot = await cdp.mandar('Page.captureScreenshot', { format: 'png' })
    const titulo = String(await avaliar('document.title') || '')
    const endereco = String(await avaliar('location.href') || url)
    return { png: Buffer.from(shot.data, 'base64'), html, titulo, endereco, passos: feitos, trocasFeitas }
  } finally { fechar() }
}

/**
 * Quanto o sistema demora para abrir e quanto pesa, em tela de celular (revisão do agente desempenho, 06/12/2026).
 * Medido daqui, pela internet deste computador, com o navegador vazio (sem nada guardado de visitas anteriores).
 * @returns {Promise<{ ms: number, kb: number, pedidos: number, largura: number }>}
 */
async function medirAbertura({ url, navegador = acharNavegador() }) {
  if (!enderecoValido(url)) throw new Error('endereco-invalido')
  if (!navegador) throw new Error('sem-navegador')
  const { cdp, fechar } = await abrir(navegador, { celular: true })
  const esperar = (ms) => new Promise((r) => setTimeout(r, ms))
  try {
    await cdp.mandar('Page.enable'); await cdp.mandar('Runtime.enable')
    await cdp.mandar('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true })
    let limite
    await Promise.race([new Promise((ok) => { cdp.ouvir((m) => { if (m === 'Page.loadEventFired') ok() }); cdp.mandar('Page.navigate', { url }).catch(() => ok()) }), new Promise((ok) => { limite = setTimeout(ok, 30_000) })])
    clearTimeout(limite)
    await esperar(1500) // o que a página busca logo depois de abrir (dados da primeira tela) entra na conta do peso
    const r = (await cdp.mandar('Runtime.evaluate', { returnByValue: true, expression: `(() => { const n = performance.getEntriesByType('navigation')[0]; const rs = performance.getEntriesByType('resource'); const peso = (e) => e.transferSize || e.encodedBodySize || 0; return { ms: Math.round(n ? (n.loadEventEnd || n.domContentLoadedEventEnd || n.responseEnd || 0) : 0), bytes: (n ? peso(n) : 0) + rs.reduce((s, x) => s + peso(x), 0), pedidos: rs.length + (n ? 1 : 0) } })()` })).result.value || {}
    if (!(r.ms > 0)) throw new Error() // não mediu: quem chamou não diz nada (fica só aqui dentro)
    return { ms: r.ms, kb: Math.round((Number(r.bytes) || 0) / 1024), pedidos: Number(r.pedidos) || 0, largura: 390 }
  } finally { fechar() }
}

module.exports = { acharNavegador, capturarTela, medirAbertura, enderecoValido }
