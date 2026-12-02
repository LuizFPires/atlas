// Publicações na Vercel com economia GARANTIDA no código (Luiz, 29/11/2026: "máximo de uso com o mínimo de gasto").
//
// POR QUE: no plano grátis a Vercel aceita 100 publicações a cada 24 h, contadas por CONTA (todas as obras juntas). Na obra do
// Guilherme a linha publicava pela CLI a partir de ramos de trabalho (prévias bloqueadas) e a mesma versão da main saiu 4 vezes.
// Regra só no texto do kit não segura: o agente esquece.
// COMO: a linha não chama a CLI da Vercel direto. O PATH dela começa por uma pasta do Atlas com um `vercel` de mentira (o guarda,
// montado por montarGuarda) que, antes de publicar, confere:
//   1. só a main/master publica (ramo de trabalho: recusa, com o motivo);
//   2. a mesma versão (commit) desta obra já publicada com sucesso: não publica de novo (responde que já está no ar, código 0);
//   3. 90 ou mais publicações nas últimas 24 h (somando as obras): recusa e diz a hora em que a mais antiga sai da janela,
//      para a linha registrar a ocorrência da Vercel e seguir construindo.
// Comandos que não publicam (whoami, ls, env, link, logs...) passam direto. O "Colocar no ar" do Atlas (no-ar.cjs) não passa
// pelo guarda (ele também troca variáveis, que pedem nova montagem), mas registra cada publicação aqui, para a conta ficar certa.
'use strict'
const fs = require('node:fs')
const path = require('node:path')

const ARQUIVO = 'vercel-publicacoes.json'
const JANELA_MS = 24 * 60 * 60 * 1000
const TETO = 90 // a Vercel corta em 100; a folga cobre as publicações que o GitHub dispara sozinho (merge na main)
const RAMOS_PRINCIPAIS = new Set(['main', 'master'])
/** Subcomandos da CLI da Vercel que NÃO criam publicação. Qualquer outro primeiro argumento (ou nenhum) publica. */
const NAO_PUBLICA = new Set(['whoami', 'ls', 'list', 'env', 'link', 'unlink', 'project', 'projects', 'inspect', 'logs', 'pull', 'domains', 'domain', 'dns', 'certs', 'cert', 'login', 'logout', 'teams', 'team', 'switch', 'help', 'init', 'dev', 'build', 'remove', 'rm', 'secrets', 'git', 'integration', 'integrations', 'telemetry', 'bisect', 'blob', 'cache', 'target', 'targets', 'microfrontends', 'mcp', 'open', 'api', 'curl', 'httpstat', 'guidance', 'redirects', 'routes', 'flags', 'webhooks', 'alias', 'aliases', 'rollback', 'promote'])
const SO_INFO = new Set(['--version', '-v', '--help', '-h'])
/** A Vercel recusou pelo autor do commit (plano grátis: e-mail que não é de uma conta do GitHub). Igual ao no-ar.cjs. */
// TEAM_ACCESS_REQUIRED / "Git author <e-mail> must have access to the team" (Guilherme, 02/12/2026: o e-mail do GitHub é longo).
const RE_BLOQUEADO = /deployment (was )?blocked|commit author|contributing access|associate the committer|no git user associated|team_access_required|git author .{0,160}?(access|member)|could not be matched to a github account/i
const RECADO_BLOQUEADO = 'Atlas: a Vercel não reconheceu quem assinou as mudanças. Publicando de novo sem o histórico do GitHub (o código é o mesmo).'
const RECADO_AINDA_BLOQUEADO = 'Atlas: a Vercel recusou de novo, mesmo sem o histórico do GitHub. Não tente de novo nem mexa no e-mail do git: registre a ocorrência da Vercel ("publicação bloqueada pelo autor do commit") e peça ao dono o botão "Colocar no ar" do Atlas, que confere a conta da Vercel ligada.'

/** Os argumentos pedem uma publicação nova? (`vercel`, `vercel deploy`, `vercel --prod`, `vercel redeploy`, `vercel ./pasta`) */
function ehPublicacao(args) {
  const lista = Array.isArray(args) ? args.map(String) : []
  if (lista.some((a) => SO_INFO.has(a))) return false
  const primeiro = lista.find((a) => !a.startsWith('-'))
  if (primeiro === undefined) return true
  return !NAO_PUBLICA.has(primeiro.toLowerCase())
}

function ler(dadosApp) {
  try {
    const j = JSON.parse(fs.readFileSync(path.join(dadosApp, ARQUIVO), 'utf8'))
    const lista = Array.isArray(j && j.lista) ? j.lista.filter((x) => x && typeof x.quando === 'string' && typeof x.obra === 'string') : []
    return { lista }
  } catch { return { lista: [] } }
}
function gravar(dadosApp, dados) {
  fs.mkdirSync(dadosApp, { recursive: true })
  const tmp = path.join(dadosApp, `${ARQUIVO}.${process.pid}.tmp`)
  fs.writeFileSync(tmp, JSON.stringify(dados))
  fs.renameSync(tmp, path.join(dadosApp, ARQUIVO))
}
const naJanela = (lista, agora) => lista.filter((x) => agora - new Date(x.quando).getTime() < JANELA_MS)
/** Obra = a pasta (nome da pasta, igual para o guarda e para o no-ar). */
const obraDe = (cwd) => path.basename(path.resolve(String(cwd || '.')))

/** Decide antes de publicar. Devolve { ok: true } ou { ok: false, motivo: 'ramo'|'repetida'|'limite', ... }. */
function podePublicar(dadosApp, { cwd, ramo, commit, agora = Date.now() }) {
  if (ramo && !RAMOS_PRINCIPAIS.has(ramo)) return { ok: false, motivo: 'ramo', ramo }
  const { lista } = ler(dadosApp)
  const obra = obraDe(cwd)
  if (commit) {
    const ultima = [...lista].reverse().find((x) => x.obra === obra)
    if (ultima && ultima.commit === commit) return { ok: false, motivo: 'repetida', quando: ultima.quando, commit }
  }
  const janela = naJanela(lista, agora).sort((a, b) => a.quando.localeCompare(b.quando))
  if (janela.length >= TETO) {
    const libera = new Date(new Date(janela[janela.length - TETO].quando).getTime() + JANELA_MS)
    return { ok: false, motivo: 'limite', total: janela.length, liberaEm: libera.toISOString() }
  }
  return { ok: true, total: janela.length }
}

/** Registra uma publicação que deu certo (guarda só as das últimas 24 h e a última de cada obra). */
function registrar(dadosApp, { cwd, commit = null, origem = 'linha', agora = Date.now() }) {
  const { lista } = ler(dadosApp)
  const nova = { quando: new Date(agora).toISOString(), obra: obraDe(cwd), commit: commit || null, origem }
  const ultimasPorObra = new Map()
  for (const x of [...lista, nova]) ultimasPorObra.set(x.obra, x)
  const manter = new Set([...naJanela([...lista, nova], agora), ...ultimasPorObra.values()])
  gravar(dadosApp, { lista: [...lista, nova].filter((x) => manter.has(x)).slice(-500) })
}

/** Texto que o guarda mostra para a linha (o agente lê e age: segue, ou registra a ocorrência da Vercel). */
function recado(r) {
  if (r.motivo === 'ramo') return `Atlas: na obra do Atlas só a versão principal (main) vai para a Vercel. Este ramo (${r.ramo}) não publica: faça o merge na main e siga.`
  if (r.motivo === 'repetida') return `Atlas: esta versão (${String(r.commit).slice(0, 7)}) já foi publicada em ${r.quando}. Nada a fazer: ela já está no ar.`
  if (r.motivo === 'limite') return `Atlas: a conta da Vercel já tem ${r.total} publicações nas últimas 24 h (o plano grátis corta em 100). Não publique agora: registre a ocorrência da Vercel ("limite diário de deploys do plano grátis") com --liberar-em ${r.liberaEm} e siga construindo.`
  return ''
}

/**
 * Monta o guarda: `<dir>/vercel-guarda.cjs` + o `vercel` (sh) e o `vercel.cmd` que o chamam pelo Node do próprio Atlas.
 * `real`: o vc.js da CLI da Vercel instalada pelo Atlas. Devolve a pasta para pôr no começo do PATH da linha.
 */
function montarGuarda({ dir, dadosApp, real, execPath, plataforma = process.platform }) {
  fs.mkdirSync(dir, { recursive: true })
  const guarda = path.join(dir, 'vercel-guarda.cjs')
  const modulo = path.join(dir, 'publicacoes.cjs')
  fs.writeFileSync(modulo, fs.readFileSync(__filename, 'utf8'))
  fs.writeFileSync(guarda, [
    '// Gerado pelo Atlas a cada abertura. Não editar. Ver app/adaptadores/publicacoes.cjs.',
    "'use strict'",
    "const { spawnSync } = require('node:child_process')",
    `const p = require(${JSON.stringify(modulo)})`,
    `const DADOS = ${JSON.stringify(dadosApp)}`,
    `const REAL = ${JSON.stringify(real)}`,
    'const args = process.argv.slice(2)',
    "const git = (a) => { const r = spawnSync('git', a, { encoding: 'utf8' }); return r.status === 0 ? String(r.stdout).trim() : '' }",
    'const rodar = () => spawnSync(process.execPath, [REAL, ...args], { stdio: \'inherit\', env: process.env }).status ?? 1',
    // Publicação: a saída passa para a linha e fica guardada para ver se a Vercel bloqueou pelo autor do commit (Guilherme, 02/12/2026).
    'const publicar = (env) => { const r = spawnSync(process.execPath, [REAL, ...args], { stdio: [\'inherit\', \'pipe\', \'pipe\'], env, encoding: \'utf8\', maxBuffer: 64 * 1024 * 1024 }); process.stdout.write(r.stdout || \'\'); process.stderr.write(r.stderr || \'\'); return { codigo: r.status ?? 1, saida: `${r.stdout || \'\'}\\n${r.stderr || \'\'}` } }',
    "const semGit = () => ({ ...process.env, GIT_DIR: require('node:path').join(require('node:os').tmpdir(), 'atlas-sem-git-nao-existe'), GIT_CEILING_DIRECTORIES: require('node:path').dirname(process.cwd()) })",
    'if (!p.ehPublicacao(args)) process.exit(rodar())',
    "const ramo = git(['rev-parse', '--abbrev-ref', 'HEAD']); const commit = git(['rev-parse', 'HEAD'])",
    'const r = p.podePublicar(DADOS, { cwd: process.cwd(), ramo, commit })',
    "if (!r.ok) { console.log(p.recado(r)); process.exit(r.motivo === 'repetida' ? 0 : 1) }",
    'let d = publicar(process.env)',
    'if (d.codigo !== 0 && p.RE_BLOQUEADO.test(d.saida)) {',
    '  console.log(p.RECADO_BLOQUEADO)',
    '  d = publicar(semGit())',
    '  if (d.codigo !== 0 && p.RE_BLOQUEADO.test(d.saida)) console.log(p.RECADO_AINDA_BLOQUEADO)',
    '}',
    'const codigo = d.codigo',
    "if (codigo === 0) { try { p.registrar(DADOS, { cwd: process.cwd(), commit, origem: 'linha' }) } catch {} }",
    'process.exit(codigo)',
    '',
  ].join('\n'))
  const exe = String(execPath)
  if (plataforma === 'win32') {
    fs.writeFileSync(path.join(dir, 'vercel.cmd'), `@echo off\r\nset ELECTRON_RUN_AS_NODE=1\r\n"${exe}" "${guarda}" %*\r\n`)
  } else {
    const q = (s) => `'${String(s).split("'").join("'\\''")}'`
    const sh = path.join(dir, 'vercel')
    fs.writeFileSync(sh, `#!/bin/sh\nELECTRON_RUN_AS_NODE=1 exec ${q(exe)} ${q(guarda)} "$@"\n`)
    fs.chmodSync(sh, 0o755)
  }
  return dir
}

module.exports = { ehPublicacao, podePublicar, registrar, recado, montarGuarda, TETO, JANELA_MS, RE_BLOQUEADO, RECADO_BLOQUEADO, RECADO_AINDA_BLOQUEADO }
