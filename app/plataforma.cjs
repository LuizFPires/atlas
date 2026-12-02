// O que muda entre Mac e Windows (M46: o Atlas roda no Mac, aprovado pelo Luiz em 24/11/2026). Lógica pura e testável.
//  - pastasDeProgramasMac / pathCompleto: um app aberto pelo Finder recebe um PATH mínimo (/usr/bin:/bin…) e não acha claude, gh,
//    git nem node. O Atlas acrescenta as pastas certas (as dele primeiro: o Node portátil e as ferramentas que ele instala).
//  - acharPrograma: o caminho completo de um programa no PATH (null = não instalado: a tela explica, nada quebra no meio).
//  - idDoMac: o número de hardware do Mac (IOPlatformUUID) para a licença, nunca o nome do computador.
//  - pararArvore: pausar derruba a linha inteira. No Mac, o Claude e os subagentes rodam num grupo próprio de processos (spawn com
//    detached) e o grupo todo recebe o sinal; no Windows, taskkill /T. Sem isso um subagente seguiria escondido, gastando cota.
'use strict'
const fs = require('node:fs')
const path = require('node:path')

function pastasDeProgramasMac({ home, dadosApp }) {
  return [
    path.posix.join(dadosApp, 'ferramentas', 'node', 'bin'),
    path.posix.join(dadosApp, 'ferramentas', 'bin'),
    path.posix.join(home, '.local', 'bin'), // Claude Code (instalador oficial)
    path.posix.join(home, '.claude', 'local'),
    '/opt/homebrew/bin', '/usr/local/bin', // Homebrew (chip da Apple / Intel)
    '/usr/bin', '/bin', '/usr/sbin', '/sbin',
  ]
}

/** Windows (Elias, 02/12/2026): as ferramentas portáteis do Atlas (preparar-windows.cjs) primeiro e, depois, onde Node, Git,
 *  GitHub CLI e Claude Code costumam ficar mesmo quando o PATH do Atlas recém-aberto ainda é o de antes da instalação. */
function pastasDeProgramasWindows({ env, dadosApp }) {
  const w = path.win32
  const pf = env.ProgramFiles || 'C:\\Program Files'
  return [
    w.join(dadosApp, 'ferramentas', 'node'), w.join(dadosApp, 'ferramentas', 'git', 'cmd'), w.join(dadosApp, 'ferramentas', 'gh', 'bin'),
    w.join(pf, 'nodejs'), w.join(pf, 'Git', 'cmd'), w.join(pf, 'GitHub CLI'),
    env.APPDATA && w.join(env.APPDATA, 'npm'), env.USERPROFILE && w.join(env.USERPROFILE, '.local', 'bin'),
  ].filter(Boolean)
}

function pathCompleto(atual, extras, delim = ':') {
  const vistos = new Set()
  const out = []
  for (const d of [...extras, ...String(atual || '').split(delim)]) {
    if (!d || vistos.has(d)) continue
    vistos.add(d); out.push(d)
  }
  return out.join(delim)
}

function acharPrograma(nome, PATH, existe = fs.existsSync, delim = ':') {
  if (!/^[a-z][a-z0-9-]{0,30}$/.test(String(nome))) return null
  for (const d of String(PATH || '').split(delim)) {
    if (!d || !d.startsWith('/')) continue
    const f = path.posix.join(d, nome)
    try { if (existe(f)) return f } catch { /* próxima */ }
  }
  return null
}

function idDoMac(saidaIoreg) {
  const m = /"IOPlatformUUID"\s*=\s*"([0-9A-Fa-f-]{36})"/.exec(String(saidaIoreg || ''))
  return m ? m[1].toUpperCase() : null
}

function pararArvore(filho, { plataforma = process.platform, kill = process.kill, executar = null, agendar = (f) => setTimeout(f, 3000).unref?.() } = {}) {
  if (!filho || !filho.pid) { try { filho && filho.kill() } catch { /* já saiu */ } return }
  if (plataforma === 'win32') {
    const rodar = executar || ((cmd, args) => require('node:child_process').execFile(cmd, args, { windowsHide: true }, () => {}))
    try { rodar('taskkill', ['/pid', String(filho.pid), '/T', '/F']) } catch { filho.kill() }
    return
  }
  try { kill(-filho.pid, 'SIGTERM') } catch { try { filho.kill('SIGTERM') } catch { /* já saiu */ } }
  agendar(() => { try { kill(-filho.pid, 'SIGKILL') } catch { /* o grupo já acabou */ } })
}

/** Atualização no Mac (M48): espera o Atlas fechar, abre o .zip conferido e troca o Atlas.app. Se a troca falhar, volta a versão antiga.
 *  Argumentos: $1 pid do Atlas, $2 .zip, $3 caminho do Atlas.app, $4 1 = reabrir ("Atualizar agora"). */
const SCRIPT_TROCA = [
  'pid="$1"; zip="$2"; app="$3"; reabrir="$4"',
  'i=0; while kill -0 "$pid" 2>/dev/null && [ $i -lt 120 ]; do sleep 1; i=$((i+1)); done',
  'tmp=$(mktemp -d) || exit 1',
  '/usr/bin/ditto -x -k "$zip" "$tmp" || exit 1',
  'novo="$tmp/Atlas.app"; [ -d "$novo" ] || exit 1',
  'rm -rf "$app.old"',
  'mv "$app" "$app.old" || exit 1',
  'if mv "$novo" "$app"; then rm -rf "$app.old" "$zip"; else mv "$app.old" "$app"; fi',
  'rm -rf "$tmp"',
  '[ "$reabrir" = "1" ] && /usr/bin/open "$app"',
  'exit 0',
].join('\n')

function trocarAppMac(zip, { reabrir = false } = {}, { spawn = require('node:child_process').spawn, execPath = process.execPath, pid = process.pid } = {}) {
  const app = path.posix.resolve(execPath, '..', '..', '..')
  if (!app.endsWith('.app')) return false
  spawn('/bin/sh', ['-c', SCRIPT_TROCA, 'atlas-atualizar', String(pid), String(zip), app, reabrir ? '1' : '0'], { detached: true, stdio: 'ignore' }).unref()
  return true
}

/**
 * Mac (Luiz, 28/11/2026): aberto de dentro do .dmg ou de Downloads, o Atlas roda num lugar só de leitura e a atualização nunca
 * consegue trocar o app (a faixa "Nova versão" volta toda vez). Então ele se muda sozinho para Aplicativos e reabre de lá,
 * substituindo uma cópia antiga. Devolve true quando pediu a mudança (o Electron reabre o Atlas). Erro: segue de onde está.
 */
function irParaAplicativos(app, plataforma = process.platform) {
  if (plataforma !== 'darwin' || !app.isPackaged) return false
  try {
    if (app.isInApplicationsFolder()) return false
    return app.moveToApplicationsFolder({ conflictHandler: () => true }) === true
  } catch { return false }
}

module.exports = { irParaAplicativos, pastasDeProgramasMac, pastasDeProgramasWindows, pathCompleto, acharPrograma, idDoMac, pararArvore, trocarAppMac, SCRIPT_TROCA }
