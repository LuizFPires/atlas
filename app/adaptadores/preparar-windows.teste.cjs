// Primeiro uso no Windows dentro do Atlas (Luiz, 02/12/2026, caso do Elias: o instalador parou e a mensagem prometia "abra o
// Atlas de novo para continuarmos de onde parou", mas no Windows nada continuava). Sem rede e sem Windows: tudo simulado.
'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const crypto = require('node:crypto')
const { criarPrepararWindows, shaDoGit } = require('./preparar-windows.cjs')

const sha = (b) => crypto.createHash('sha256').update(b).digest('hex')
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-prepw-'))

function montar({ sistema = {}, shaErrado = false, gitSemDigest = false } = {}) {
  const dadosApp = tmp(); const home = tmp()
  const ferr = path.join(dadosApp, 'ferramentas')
  const chamadas = []
  const NODE_ZIP = Buffer.from('node-zip'); const GH_ZIP = Buffer.from('gh-zip'); const GIT_EXE = Buffer.from('portable-git')
  const gitAsset = 'PortableGit-2.47.1-64-bit.7z.exe'
  const arquivos = {
    'https://nodejs.org/dist/index.json': JSON.stringify([{ version: 'v25.0.0', lts: false }, { version: 'v24.11.0', lts: 'Krypton' }]),
    'https://nodejs.org/dist/v24.11.0/SHASUMS256.txt': `${shaErrado ? 'f'.repeat(64) : sha(NODE_ZIP)}  node-v24.11.0-win-x64.zip\n`,
    'https://nodejs.org/dist/v24.11.0/node-v24.11.0-win-x64.zip': NODE_ZIP,
    'https://api.github.com/repos/git-for-windows/git/releases/latest': JSON.stringify({
      tag_name: 'v2.47.1.windows.1',
      body: `| File | SHA-256 |\n| --- | --- |\n| ${gitAsset} | ${sha(GIT_EXE)} |\n`,
      assets: [{ name: gitAsset, browser_download_url: `https://github.com/git-for-windows/git/releases/download/v2.47.1.windows.1/${gitAsset}`, ...(gitSemDigest ? {} : { digest: `sha256:${sha(GIT_EXE)}` }) }],
    }),
    [`https://github.com/git-for-windows/git/releases/download/v2.47.1.windows.1/${gitAsset}`]: GIT_EXE,
    'https://api.github.com/repos/cli/cli/releases/latest': JSON.stringify({ tag_name: 'v2.80.0' }),
    'https://github.com/cli/cli/releases/download/v2.80.0/gh_2.80.0_checksums.txt': `${sha(GH_ZIP)}  gh_2.80.0_windows_amd64.zip\n`,
    'https://github.com/cli/cli/releases/download/v2.80.0/gh_2.80.0_windows_amd64.zip': GH_ZIP,
  }
  const baixar = async (url) => { chamadas.push(`baixar ${url}`); if (!(url in arquivos)) throw new Error('404'); const v = arquivos[url]; return Buffer.isBuffer(v) ? v : Buffer.from(v) }
  const criar = (f) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, '') }
  const rodar = async (cmd, args, o = {}) => {
    chamadas.push(`${path.win32.basename(cmd)} ${args.join(' ')}`)
    if (path.win32.basename(cmd) === 'tar.exe') {
      const zip = args[1]; const dest = args[3]
      if (/node-v24/.test(zip)) { criar(path.join(dest, 'node-v24.11.0-win-x64', 'node.exe')); criar(path.join(dest, 'node-v24.11.0-win-x64', 'node_modules', 'npm', 'bin', 'npm-cli.js')) }
      if (/gh_2/.test(zip)) criar(path.join(dest, 'bin', 'gh.exe'))
      return { codigo: 0, saida: '' }
    }
    if (cmd.endsWith('.7z.exe')) { const dest = args.find((a) => a.startsWith('-o')).slice(2); criar(path.join(dest, 'cmd', 'git.exe')); criar(path.join(dest, 'bin', 'bash.exe')); return { codigo: 0, saida: '' } }
    if (cmd.endsWith('node.exe') && args[0].endsWith('npm-cli.js') && !o.pathExtra) return { codigo: 1, saida: "'node' is not recognized" } // como no Windows limpo
    if (cmd.endsWith('node.exe') && args[0].endsWith('npm-cli.js')) { criar(path.join(ferr, 'node', 'claude.cmd')); criar(path.join(ferr, 'node', 'node_modules', '@anthropic-ai', 'claude-code', 'cli.js')); return { codigo: 0, saida: '' } }
    return { codigo: 1, saida: '' }
  }
  const env = { PATH: 'C:\\Windows\\System32', ProgramFiles: 'C:\\Program Files', APPDATA: 'C:\\Users\\e\\AppData\\Roaming', USERPROFILE: 'C:\\Users\\e', SystemRoot: 'C:\\Windows' }
  const existe = (f) => !!sistema[f] || (f.startsWith(dadosApp) || f.startsWith(home) ? fs.existsSync(f) : false)
  const p = criarPrepararWindows({ dadosApp, home, baixar, rodar, arch: 'x64', env: () => env, existe })
  return { p, chamadas, ferr, home }
}

test('Windows limpo: Node, Git (portátil), GitHub e Claude Code na pasta do Atlas, e a pasta das obras; sem winget nem administrador', async () => {
  const { p, chamadas, ferr, home } = montar()
  const fim = await p.preparar()
  assert.equal(fim.pronto, true, JSON.stringify(fim.passos))
  assert.deepEqual(fim.passos.map((x) => x.estado), ['pronto', 'pronto', 'pronto', 'pronto', 'pronto'])
  assert.ok(fs.existsSync(path.join(ferr, 'node', 'node.exe')))
  assert.ok(fs.existsSync(path.join(ferr, 'git', 'bin', 'bash.exe')), 'o Claude Code no Windows precisa do Git Bash')
  assert.ok(fs.existsSync(path.join(ferr, 'gh', 'bin', 'gh.exe')))
  assert.ok(chamadas.some((c) => /^node\.exe .*npm-cli\.js install -g @anthropic-ai\/claude-code --prefix /.test(c)))
  assert.ok(fs.existsSync(path.join(home, 'Atlas', 'Obras')))
  assert.ok(!chamadas.some((c) => /winget|runas|powershell/i.test(c)))
})

test('o que o instalador já deixou pronto não é baixado de novo', async () => {
  const pf = 'C:\\Program Files'
  const { p, chamadas } = montar({ sistema: {
    [path.win32.join(pf, 'nodejs', 'node.exe')]: true, [path.win32.join(pf, 'nodejs', 'node_modules', 'npm', 'bin', 'npm-cli.js')]: true,
    [path.win32.join(pf, 'Git', 'cmd', 'git.exe')]: true, [path.win32.join(pf, 'Git', 'bin', 'bash.exe')]: true,
    [path.win32.join(pf, 'GitHub CLI', 'gh.exe')]: true,
    'C:\\Users\\e\\AppData\\Roaming\\npm\\claude.cmd': true, 'C:\\Users\\e\\AppData\\Roaming\\npm\\node_modules\\@anthropic-ai\\claude-code\\cli.js': true,
  } })
  const fim = await p.preparar()
  assert.equal(fim.pronto, true)
  assert.ok(!chamadas.some((c) => c.startsWith('baixar')), chamadas.join('\n'))
})

test('arquivo que não bate com a impressão digital oficial: não instala e diz o que fazer', async () => {
  const { p, ferr } = montar({ shaErrado: true })
  const fim = await p.preparar()
  assert.equal(fim.pronto, false)
  assert.equal(fim.passos[0].estado, 'erro')
  assert.match(fim.passos[0].dica, /internet|de novo/i)
  assert.ok(!fs.existsSync(path.join(ferr, 'node', 'node.exe')))
})

test('Git: sem o "digest" na resposta do GitHub, usa a tabela de SHA-256 da própria página da versão', async () => {
  const { p } = montar({ gitSemDigest: true })
  assert.equal((await p.preparar()).pronto, true)
  assert.equal(shaDoGit({ body: '| a.exe | ' + 'b'.repeat(64) + ' |' }, 'a.exe'), 'b'.repeat(64))
  assert.equal(shaDoGit({ assets: [{ name: 'a.exe', digest: 'sha256:' + 'c'.repeat(64) }] }, 'a.exe'), 'c'.repeat(64))
  assert.equal(shaDoGit({}, 'a.exe'), null)
})

test('caiu no meio: "Tentar de novo" continua de onde parou', async () => {
  const m = montar()
  const r1 = await m.p.preparar()
  assert.equal(r1.pronto, true)
  m.chamadas.length = 0
  assert.equal((await m.p.preparar()).pronto, true)
  assert.ok(!m.chamadas.some((c) => c.startsWith('baixar')), 'nada é baixado de novo')
})
