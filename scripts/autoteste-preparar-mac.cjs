// Autoteste da preparação do Mac DE VERDADE (revisão geral, Luiz 02/12/2026). Igual ao do Windows: no Mac do GitHub, esconde o
// Node, o GitHub e o Claude Code que a máquina já tem (PATH só com as pastas do sistema e uma pasta pessoal vazia) e faz o Atlas
// preparar tudo sozinho, baixando de verdade. No fim confere que Node, gh e Claude Code respondem.
// Uso: node scripts/autoteste-preparar-mac.cjs   (só Mac; sai com 1 se algo falhar)
'use strict'
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { spawn, spawnSync } = require('node:child_process')
const { criarPrepararMac } = require('../app/adaptadores/preparar-mac.cjs')

if (process.platform !== 'darwin') { console.log('Só no Mac.'); process.exit(0) }

const base = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-autoteste-'))
const dadosApp = path.join(base, 'dados'); const home = path.join(base, 'home')
for (const d of [dadosApp, home]) fs.mkdirSync(d, { recursive: true })
const PATH_LIMPO = '/usr/bin:/bin:/usr/sbin:/sbin'
const envLimpo = { ...process.env, PATH: PATH_LIMPO, HOME: home }

const rodar = (cmd, args, { timeoutMs = 600_000, pathExtra } = {}) => new Promise((ok) => {
  const p = spawn(cmd, args, { env: pathExtra ? { ...envLimpo, PATH: `${pathExtra}:${PATH_LIMPO}` } : envLimpo })
  let saida = ''
  p.stdout.on('data', (d) => { saida += d }); p.stderr.on('data', (d) => { saida += d })
  const t = setTimeout(() => p.kill(), timeoutMs)
  p.on('error', (e) => { clearTimeout(t); ok({ codigo: 1, saida: String(e) }) })
  p.on('close', (c) => { clearTimeout(t); if (c !== 0 && !/xcode-select/.test(cmd)) console.log(`  ${path.basename(cmd)} saiu com ${c}: ${saida.slice(-1500)}`); ok({ codigo: c ?? 1, saida }) })
})
const baixar = async (url) => {
  const r = await fetch(url, { headers: { 'User-Agent': 'Atlas-autoteste', Accept: '*/*', ...(process.env.GITHUB_TOKEN && url.startsWith('https://api.github.com/') ? { Authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {}) }, redirect: 'follow' })
  if (!r.ok) throw new Error(`http-${r.status} ${url}`)
  return Buffer.from(await r.arrayBuffer())
}

;(async () => {
  const inicio = Date.now()
  const ferr = path.join(dadosApp, 'ferramentas')
  const PATH = () => `${path.join(ferr, 'node', 'bin')}:${path.join(ferr, 'bin')}:${PATH_LIMPO}`
  const p = criarPrepararMac({ dadosApp, home, baixar, rodar, PATH, maxEsperaGitMs: 60_000 })
  const fim = await p.preparar({ aoMudar: (e) => { const a = e.passos.find((x) => x.estado === 'agora'); if (a) console.log(`… ${a.nome}`) } })
  for (const x of fim.passos) console.log(`${x.estado === 'pronto' ? 'OK ' : 'ERRO'} ${x.nome}${x.dica ? ` — ${x.dica}` : ''}`)
  const confere = (nome, cmd, args) => { const r = spawnSync(cmd, args, { env: { ...envLimpo, PATH: PATH() }, encoding: 'utf8', timeout: 120_000 }); const ok = r.status === 0; console.log(`${ok ? 'OK ' : 'ERRO'} ${nome}: ${(r.stdout || r.stderr || String(r.error || '')).trim().split('\n')[0]}`); return ok }
  const checks = [
    fim.pronto,
    confere('Node portátil', path.join(ferr, 'node', 'bin', 'node'), ['--version']),
    confere('GitHub CLI', path.join(ferr, 'bin', 'gh'), ['--version']),
    confere('Claude Code', path.join(ferr, 'node', 'bin', 'claude'), ['--version']),
  ]
  let baixou = 0
  const p2 = criarPrepararMac({ dadosApp, home, baixar: async (u) => { baixou++; return baixar(u) }, rodar, PATH })
  const fim2 = await p2.preparar()
  console.log(`${fim2.pronto && baixou === 0 ? 'OK ' : 'ERRO'} Abrir de novo não baixa nada (${baixou} downloads)`)
  checks.push(fim2.pronto && baixou === 0)
  const tudo = checks.every(Boolean)
  console.log(`\n${tudo ? 'TUDO CERTO' : 'FALHOU'} em ${Math.round((Date.now() - inicio) / 1000)} s`)
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `\n## Preparar um Mac limpo (autoteste)\n- Resultado: **${tudo ? 'tudo certo' : 'FALHOU'}**\n${fim.passos.map((x) => `- ${x.nome}: ${x.estado}`).join('\n')}\n`)
  process.exit(tudo ? 0 : 1)
})().catch((e) => { console.error(e); process.exit(1) })
