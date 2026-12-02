// Autoteste da preparação do Windows DE VERDADE (Luiz, 02/12/2026: "baixar, instalar, usar" tem de funcionar em qualquer computador).
// Roda no GitHub, num Windows limpo: esconde o Node, o Git e o GitHub que a máquina do GitHub já tem (PATH só com o Windows e
// "Arquivos de Programas" apontando para uma pasta vazia) e faz o Atlas preparar tudo sozinho, baixando de verdade:
// Node portátil, Git portátil, GitHub CLI e Claude Code. No fim confere que o Claude Code, o Git Bash e o gh respondem.
// Uso: node scripts/autoteste-preparar-windows.cjs   (só Windows; sai com 1 se algo falhar)
'use strict'
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { spawnSync, spawn } = require('node:child_process')
const { criarPrepararWindows } = require('../app/adaptadores/preparar-windows.cjs')

if (process.platform !== 'win32') { console.log('Só no Windows.'); process.exit(0) }

const base = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-autoteste-'))
const dadosApp = path.join(base, 'dados'); const home = path.join(base, 'home'); const vazio = path.join(base, 'programas-vazio')
for (const d of [dadosApp, home, vazio]) fs.mkdirSync(d, { recursive: true })
const sys32 = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32')
// Um Windows "sem nada": só o próprio Windows no PATH; nada em Arquivos de Programas, AppData ou pasta pessoal.
const envLimpo = { ...process.env, PATH: `${sys32};${process.env.SystemRoot || 'C:\\Windows'}`, ProgramFiles: vazio, APPDATA: path.join(home, 'AppData', 'Roaming'), LOCALAPPDATA: path.join(home, 'AppData', 'Local'), USERPROFILE: home }
for (const k of ['Path', 'PROGRAMFILES']) delete envLimpo[k]
fs.mkdirSync(envLimpo.APPDATA, { recursive: true }); fs.mkdirSync(envLimpo.LOCALAPPDATA, { recursive: true })

const rodar = (cmd, args, { timeoutMs = 600_000, pathExtra } = {}) => new Promise((ok) => {
  const p = spawn(cmd, args, { env: pathExtra ? { ...envLimpo, PATH: `${pathExtra};${envLimpo.PATH}` } : envLimpo, windowsHide: true, shell: false })
  let saida = ''
  p.stdout.on('data', (d) => { saida += d }); p.stderr.on('data', (d) => { saida += d })
  const t = setTimeout(() => p.kill(), timeoutMs)
  p.on('error', (e) => { clearTimeout(t); ok({ codigo: 1, saida: String(e) }) })
  p.on('close', (c) => { clearTimeout(t); if (c !== 0) console.log(`  ${path.basename(cmd)} saiu com ${c}: ${saida.slice(-1500)}`); ok({ codigo: c ?? 1, saida }) })
})
const baixar = async (url) => {
  const r = await fetch(url, { headers: { 'User-Agent': 'Atlas-autoteste', Accept: '*/*', ...(process.env.GITHUB_TOKEN && url.startsWith('https://api.github.com/') ? { Authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {}) }, redirect: 'follow' })
  if (!r.ok) throw new Error(`http-${r.status} ${url}`)
  return Buffer.from(await r.arrayBuffer())
}

;(async () => {
  const inicio = Date.now()
  const p = criarPrepararWindows({ dadosApp, home, baixar, rodar, env: () => envLimpo })
  const fim = await p.preparar({ aoMudar: (e) => { const a = e.passos.find((x) => x.estado === 'agora'); if (a) console.log(`… ${a.nome}`) } })
  for (const x of fim.passos) console.log(`${x.estado === 'pronto' ? 'OK ' : 'ERRO'} ${x.nome}${x.dica ? ` — ${x.dica}` : ''}`)
  const ferr = path.join(dadosApp, 'ferramentas')
  const confere = (nome, cmd, args) => { const r = spawnSync(cmd, args, { env: envLimpo, encoding: 'utf8', timeout: 120_000, windowsHide: true }); const ok = r.status === 0; console.log(`${ok ? 'OK ' : 'ERRO'} ${nome}: ${(r.stdout || r.stderr || String(r.error || '')).trim().split('\n')[0]}`); return ok }
  const cli = path.join(ferr, 'node', 'node_modules', '@anthropic-ai', 'claude-code', 'cli.js')
  const binClaude = path.join(ferr, 'node', 'node_modules', '@anthropic-ai', 'claude-code', 'bin', 'claude.exe')
  const checks = [
    fim.pronto,
    confere('Node portátil', path.join(ferr, 'node', 'node.exe'), ['--version']),
    confere('Git portátil', path.join(ferr, 'git', 'cmd', 'git.exe'), ['--version']),
    confere('Git Bash (o Claude Code precisa)', path.join(ferr, 'git', 'bin', 'bash.exe'), ['-c', 'echo ok']),
    confere('GitHub CLI', path.join(ferr, 'gh', 'bin', 'gh.exe'), ['--version']),
    fs.existsSync(binClaude) ? confere('Claude Code', binClaude, ['--version']) : confere('Claude Code', path.join(ferr, 'node', 'node.exe'), [cli, '--version']),
  ]
  // O Atlas acha o Claude Code instalado por ele (seguro.cjs, com ATLAS_FERRAMENTAS).
  const { resolverClaude } = require('../app/seguro.cjs')
  const achou = resolverClaude({ ...envLimpo, ATLAS_FERRAMENTAS: ferr })
  console.log(`${achou ? 'OK ' : 'ERRO'} O Atlas acha o Claude Code: ${achou ? achou.cmd : 'não'}`)
  checks.push(!!achou)
  // Segunda vez: nada é baixado de novo.
  let baixou = 0
  const p2 = criarPrepararWindows({ dadosApp, home, baixar: async (u) => { baixou++; return baixar(u) }, rodar, env: () => envLimpo })
  const fim2 = await p2.preparar()
  console.log(`${fim2.pronto && baixou === 0 ? 'OK ' : 'ERRO'} Abrir de novo não baixa nada (${baixou} downloads)`)
  checks.push(fim2.pronto && baixou === 0)
  const tudo = checks.every(Boolean)
  console.log(`\n${tudo ? 'TUDO CERTO' : 'FALHOU'} em ${Math.round((Date.now() - inicio) / 1000)} s`)
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `\n## Preparar um Windows limpo (autoteste)\n- Resultado: **${tudo ? 'tudo certo' : 'FALHOU'}**\n${fim.passos.map((x) => `- ${x.nome}: ${x.estado}`).join('\n')}\n`)
  process.exit(tudo ? 0 : 1)
})().catch((e) => { console.error(e); process.exit(1) })
