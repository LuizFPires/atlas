// Primitivas seguras compartilhadas pelos adaptadores do processo principal (Electron, só Windows).
//
// O QUE FAZ:
//  1. caminhoSeguro / criarArquivoExclusivo / copiarExclusivo: tudo dentro de uma raiz (Atlas\Obras), sem symlink, sem sobrescrever.
//  2. abrirExterno: shell.openExternal só para hosts oficiais da allowlist (nunca URL vinda de dado).
//  3. executarClaude / iniciarClaudeEmFluxo: roda o Claude Code CLI de forma controlada (spawn, args fixos, sem shell, timeout, saída limitada).
//
// COMO TESTAR (Windows): `node -e "const s=require('./app/seguro.cjs'); console.log(s.caminhoSeguro('C:/r','a/b'))"`;
// tentar '..' ou um link simbólico dentro da raiz deve lançar 'caminho-fora-da-raiz' / 'caminho-com-link'.
'use strict'
const fs = require('node:fs')
const path = require('node:path')
const { spawn } = require('node:child_process')

const { caminhoSeguro, urlOficial, HOSTS_OFICIAIS } = require('./seguro-puro.cjs')

/** Cria um arquivo NOVO (flag 'wx': EEXIST se já existe). */
function criarArquivoExclusivo(caminho, conteudo) {
  fs.writeFileSync(caminho, conteudo, { flag: 'wx' })
}

/** Copia sem sobrescrever (COPYFILE_EXCL) e recusa origem que seja link simbólico. */
function copiarExclusivo(origem, destino) {
  if (fs.lstatSync(origem).isSymbolicLink()) throw new Error('origem-com-link')
  fs.copyFileSync(origem, destino, fs.constants.COPYFILE_EXCL)
}

/** Variáveis que um processo-filho (Claude, canteiro) realmente precisa. Nada de chaves/tokens do ambiente do app.
 *  Mac (28/11/2026): sem USER o Claude não acha o login no Chaveiro e responde "Not logged in" (claude-falhou nos estilos). */
const ENV_PERMITIDAS = ['PATH', 'PATHEXT', 'SYSTEMROOT', 'WINDIR', 'COMSPEC', 'USERPROFILE', 'HOME', 'HOMEDRIVE', 'HOMEPATH', 'APPDATA', 'LOCALAPPDATA', 'TEMP', 'TMP', 'PROGRAMDATA', 'PROGRAMFILES', 'PROGRAMFILES(X86)', 'PROGRAMW6432', 'USERNAME', 'USER', 'LOGNAME', 'SHELL', 'TMPDIR', 'LC_ALL', 'LC_CTYPE', '__CF_USER_TEXT_ENCODING', 'COMPUTERNAME', 'OS', 'PROCESSOR_ARCHITECTURE', 'NUMBER_OF_PROCESSORS', 'LANG', 'TERM', 'HTTPS_PROXY', 'HTTP_PROXY', 'NO_PROXY', 'SSL_CERT_FILE', 'NODE_EXTRA_CA_CERTS', 'CLAUDE_CODE_GIT_BASH_PATH', 'ATLAS_CLAUDE_EXE', 'ATLAS_FERRAMENTAS']

/** Ambiente MÍNIMO para filhos: só ENV_PERMITIDAS (comparação sem diferenciar maiúsculas, como o Windows) + `extra`. */
function envMinimo(extra = {}, origem = process.env) {
  const out = {}
  for (const k of Object.keys(origem)) if (ENV_PERMITIDAS.includes(k.toUpperCase()) && typeof origem[k] === 'string') out[k] = origem[k]
  return { ...out, ...extra }
}

/** shell.openExternal só para host oficial. `shell` vem do chamador (facilita teste). */
async function abrirExterno(shell, url, hosts = HOSTS_OFICIAIS) {
  await shell.openExternal(urlOficial(url, hosts))
}

/**
 * Localiza o Claude Code CLI de forma segura (sem shell, sem `where`). Devolve { cmd, prefixo, env } ou null.
 * Ordem: ATLAS_CLAUDE_EXE; no PATH, claude.exe; ou claude.cmd do npm -> usa o binário/cli.js que o shim aponta
 * (node_modules/@anthropic-ai/claude-code), pois .cmd não roda sem shell. Funciona com espaço no caminho (args em array).
 */
/** Pastas onde procurar o Claude Code no Windows: o PATH e, depois, onde ele costuma ficar mesmo fora do PATH (Luiz, 02/12/2026:
 *  o instalador acaba de pôr o Claude Code numa pasta que o Atlas recém-aberto ainda não tem no PATH). */
function pastasDoClaudeWindows(env) {
  const w = path.win32
  const doPath = String(env.PATH || env.Path || '').split(';').filter((d) => d && w.isAbsolute(d))
  const extras = [
    env.APPDATA && w.join(env.APPDATA, 'npm'), // npm install -g (o instalador do Atlas)
    env.USERPROFILE && w.join(env.USERPROFILE, '.local', 'bin'), // instalador oficial do Claude Code
    env.ProgramFiles && w.join(env.ProgramFiles, 'nodejs'),
    env.LOCALAPPDATA && w.join(env.LOCALAPPDATA, 'Programs', 'claude'),
    env.ATLAS_FERRAMENTAS && w.join(env.ATLAS_FERRAMENTAS, 'node'), // Claude Code instalado pelo próprio Atlas (preparar-windows.cjs)
  ].filter(Boolean)
  return [...new Set([...doPath, ...extras])]
}

function resolverClaude(env = process.env) {
  const fixo = env.ATLAS_CLAUDE_EXE
  if (fixo) return /\.(cmd|bat)$/i.test(fixo) ? null : { cmd: fixo, prefixo: [], env }
  if (process.platform !== 'win32') {
    // Mac (M46): caminho completo, achado no PATH já com as pastas do Mac (plataforma.cjs). Sem ele: "o Claude não está instalado".
    const cmd = require('./plataforma.cjs').acharPrograma('claude', env.PATH)
    return cmd ? { cmd, prefixo: [], env } : null
  }
  for (const d of pastasDoClaudeWindows(env)) {
    const exe = path.join(d, 'claude.exe')
    if (fs.existsSync(exe)) return { cmd: exe, prefixo: [], env }
    if (fs.existsSync(path.join(d, 'claude.cmd'))) {
      const pkg = path.join(d, 'node_modules', '@anthropic-ai', 'claude-code')
      const bin = path.join(pkg, 'bin', 'claude.exe')
      if (fs.existsSync(bin)) return { cmd: bin, prefixo: [], env }
      const cli = path.join(pkg, 'cli.js')
      if (fs.existsSync(cli)) return { cmd: process.execPath, prefixo: [cli], env: { ...env, ELECTRON_RUN_AS_NODE: '1' } }
    }
  }
  return null
}

/**
 * Roda o Claude Code CLI. `args` é SEMPRE uma lista fixa escrita no código (nunca montada com texto do cliente
 * como flag); texto do cliente só entra por `entrada` (stdin). Sem shell (nunca), com timeout e saída limitada.
 * `cwd` (pasta da obra) deve vir de caminhoSeguro. Executável: resolverClaude (ou `resolvido` injetado em teste).
 */
// O Claude que está rodando, com a pasta onde roda (Luiz, 17/12/2026): ao excluir uma obra, o Atlas para o que estiver lá dentro,
// porque o Windows não manda para a Lixeira uma pasta com programa trabalhando dentro.
const RODANDO = new Set()
const dentroDe = (dir, cwd) => { const r = path.relative(path.resolve(dir), path.resolve(String(cwd || ''))); return r === '' || (!!r && !r.startsWith('..') && !path.isAbsolute(r)) }
/** Para o Claude que roda dentro de `dir`; quem esperava recebe "obra-excluida". Espera os programas fecharem. Devolve quantos parou. */
async function pararClaudeEm(dir) {
  const alvos = [...RODANDO].filter((x) => dentroDe(dir, x.cwd))
  await Promise.all(alvos.map((x) => x.parar()))
  return alvos.length
}

function executarClaude(args, { cwd, entrada, timeoutMs = 30_000, maxSaida = 1_000_000, env = process.env, resolvido, pronto } = {}) {
  if (!Array.isArray(args) || args.some((a) => typeof a !== 'string' || /[\r\n\0]/.test(a))) return Promise.reject(new Error('args-invalidos'))
  const r = resolvido || resolverClaude(env)
  if (!r) return Promise.reject(new Error('claude-nao-instalado'))
  return new Promise((resolve, reject) => {
    let filho
    try { filho = spawn(r.cmd, [...r.prefixo, ...args], { cwd, env: r.env, windowsHide: true, shell: false, stdio: ['pipe', 'pipe', 'pipe'], detached: process.platform !== 'win32' }) } catch (e) {
      reject(new Error(e && e.code === 'ENOENT' ? 'claude-nao-instalado' : 'claude-falhou')); return
    }
    let out = ''
    let err = ''
    let fim = false
    let fechou
    const fechado = new Promise((r) => { fechou = r })
    const vivo = { cwd, parar: async () => { require('./plataforma.cjs').pararArvore(filho); encerrar(reject, new Error('obra-excluida')); await Promise.race([fechado, new Promise((r) => setTimeout(r, 5000))]) } }
    RODANDO.add(vivo)
    filho.on('close', () => { RODANDO.delete(vivo); fechou() })
    filho.on('error', () => { RODANDO.delete(vivo); fechou() })
    const t = setTimeout(() => { require('./plataforma.cjs').pararArvore(filho); encerrar(reject, new Error('claude-timeout')) }, timeoutMs)
    function encerrar(fn, v) { if (fim) return; fim = true; clearTimeout(t); fn(v) }
    filho.stdout.on('data', (d) => {
      out += d
      if (out.length > maxSaida) { filho.kill(); encerrar(reject, new Error('claude-saida-grande')); return }
      // `pronto(saida)` (08/12/2026): a saída já tem o que precisa e o programa ficou parado esperando tecla: encerra e segue.
      if (typeof pronto === 'function' && !fim) { let ok = false; try { ok = !!pronto(out) } catch { ok = false } if (ok) { require('./plataforma.cjs').pararArvore(filho); encerrar(resolve, { codigo: null, saida: out, erro: err, parado: true }) } }
    })
    filho.stderr.on('data', (d) => { err = (err + d).slice(-4000) })
    filho.on('error', (e) => encerrar(reject, new Error(e.code === 'ENOENT' ? 'claude-nao-instalado' : 'claude-falhou')))
    filho.stdin.on('error', () => encerrar(reject, new Error('claude-indisponivel'))) // EPIPE: CLI fechou cedo
    filho.on('close', (codigo) => encerrar(resolve, { codigo, saida: out, erro: err }))
    try {
      if (typeof entrada === 'string') filho.stdin.end(entrada)
      else filho.stdin.end()
    } catch { encerrar(reject, new Error('claude-indisponivel')) }
  })
}

/** node-pty (terminal invisível), se existir neste computador. Sem ele, null. */
function ptyDoSistema() {
  let pty = null
  try { pty = require('node-pty') } catch { return null }
  // Mac: o spawn-helper do node-pty precisa poder executar (o postinstall já arruma; aqui é a garantia no computador do cliente).
  if (process.platform === 'darwin') {
    try { const base = path.dirname(require.resolve('node-pty/package.json')).replace('app.asar', 'app.asar.unpacked'); fs.chmodSync(path.join(base, 'prebuilds', `darwin-${process.arch}`, 'spawn-helper'), 0o755) } catch { /* já está certo ou não dá */ }
  }
  return pty
}

/**
 * 08/12/2026 (notebook do Luiz): `claude setup-token` só desenha a tela, e a chave, num TERMINAL de verdade. Rodando por baixo
 * (sem terminal) ele não mostra nada. Aqui o CLI roda num terminal invisível (node-pty, o mesmo do VS Code), largo para a chave
 * não quebrar. `pronto(saida)`: quando a saída já tem o que precisa, espera `esperaMs` (a chave pode chegar em pedaços) e encerra.
 * Sem node-pty, cai no executarClaude. Devolve { codigo, saida, erro, parado? }.
 */
function executarClaudeNoTerminal(args, { timeoutMs = 30_000, maxSaida = 1_000_000, env = process.env, resolvido, pronto, esperaMs = 1500, pty = ptyDoSistema() } = {}) {
  if (!pty) return executarClaude(args, { timeoutMs, maxSaida, env, resolvido, pronto })
  if (!Array.isArray(args) || args.some((a) => typeof a !== 'string' || /[\r\n\0]/.test(a))) return Promise.reject(new Error('args-invalidos'))
  const r = resolvido || resolverClaude(env)
  if (!r) return Promise.reject(new Error('claude-nao-instalado'))
  return new Promise((resolve, reject) => {
    let t1 = null
    let proc
    try { proc = pty.spawn(r.cmd, [...r.prefixo, ...args], { name: 'xterm-256color', cols: 400, rows: 60, env: r.env, ...(process.platform === 'win32' ? { useConpty: true } : {}) }) } catch {
      reject(new Error('claude-falhou')); return
    }
    let out = ''
    let fim = false
    const encerrar = (fn, v) => { if (fim) return; fim = true; clearTimeout(t); if (t1) clearTimeout(t1); fn(v) }
    const matar = () => { try { proc.kill() } catch { /* já saiu */ } }
    const t = setTimeout(() => { matar(); encerrar(reject, new Error('claude-timeout')) }, timeoutMs)
    proc.onData((d) => {
      out += d
      if (out.length > maxSaida) { matar(); encerrar(reject, new Error('claude-saida-grande')); return }
      if (!t1 && typeof pronto === 'function') {
        let ok = false
        try { ok = !!pronto(out) } catch { ok = false }
        if (ok) t1 = setTimeout(() => { matar(); encerrar(resolve, { codigo: null, saida: out, erro: '', parado: true }) }, esperaMs)
      }
    })
    proc.onExit(({ exitCode }) => encerrar(resolve, { codigo: exitCode, saida: out, erro: '' }))
  })
}

/**
 * Roda o Claude Code CLI de forma LONGA (a linha de produção), entregando a saída linha a linha em `onLinha`. Mesmas regras de
 * executarClaude: args fixos, sem shell, texto só por stdin. Sem timeout (a obra dura horas); quem manda parar é `parar()`,
 * que derruba a árvore inteira de processos (no Windows, taskkill /T). Lança 'claude-nao-instalado' se não achar o CLI.
 * Devolve { parar, fim }; `fim` resolve { codigo, erro, parado } e NUNCA rejeita.
 */
function iniciarClaudeEmFluxo(args, { cwd, entrada, env = process.env, resolvido, onLinha = () => {}, maxLinha = 200_000 } = {}) {
  if (!Array.isArray(args) || args.some((a) => typeof a !== 'string' || /[\r\n\0]/.test(a))) throw new Error('args-invalidos')
  const r = resolvido || resolverClaude(env)
  if (!r) throw new Error('claude-nao-instalado')
  let filho
  try { filho = spawn(r.cmd, [...r.prefixo, ...args], { cwd, env: r.env, windowsHide: true, shell: false, stdio: ['pipe', 'pipe', 'pipe'], detached: process.platform !== 'win32' }) } catch (e) {
    throw new Error(e && e.code === 'ENOENT' ? 'claude-nao-instalado' : 'claude-falhou')
  }
  let parado = false
  let resto = ''
  let err = ''
  const fim = new Promise((resolve) => {
    let feito = false
    const acabar = (codigo) => {
      if (feito) return
      feito = true
      if (resto.trim()) { try { onLinha(resto.slice(0, maxLinha)) } catch { /* quem escuta não derruba a linha */ } }
      resolve({ codigo, erro: err, parado })
    }
    filho.stdout.on('data', (d) => {
      resto += d
      let i
      while ((i = resto.indexOf('\n')) >= 0) {
        const linha = resto.slice(0, i); resto = resto.slice(i + 1)
        if (linha.trim()) { try { onLinha(linha.slice(0, maxLinha)) } catch { /* idem */ } }
      }
      if (resto.length > maxLinha) resto = '' // linha monstruosa: descarta
    })
    filho.stderr.on('data', (d) => { err = (err + d).slice(-4000) })
    filho.on('error', () => acabar(null))
    filho.stdin.on('error', () => {}) // EPIPE: o fim chega por 'close'
    filho.on('close', (codigo) => acabar(codigo))
  })
  try { if (typeof entrada === 'string') filho.stdin.end(entrada); else filho.stdin.end() } catch { /* idem */ }
  const parar = () => {
    parado = true
    require('./plataforma.cjs').pararArvore(filho) // Windows: taskkill /T; Mac: o grupo inteiro (Claude e subagentes)
  }
  return { parar, fim }
}

module.exports = { envMinimo, caminhoSeguro, criarArquivoExclusivo, copiarExclusivo, HOSTS_OFICIAIS, urlOficial, abrirExterno, executarClaude, pararClaudeEm, executarClaudeNoTerminal, iniciarClaudeEmFluxo, resolverClaude, pastasDoClaudeWindows }
