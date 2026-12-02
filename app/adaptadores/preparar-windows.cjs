// Primeiro uso no Windows dentro do Atlas (Luiz, 02/12/2026, caso do Elias). O instalador tenta pelo winget; quando ele falha (winget
// ausente ou velho, internet que caiu), o Atlas termina a preparação sozinho ao abrir, igual ao Mac (preparar-mac.cjs), SEM winget e
// sem senha de administrador:
//  1. Node portátil (a última LTS oficial de nodejs.org), conferido pela impressão digital oficial (SHASUMS256.txt);
//  2. Git portátil oficial (git-for-windows, PortableGit): o Claude Code no Windows precisa do Git Bash. Conferido pelo SHA-256
//     que o GitHub publica para o arquivo (ou pela tabela da página da versão);
//  3. GitHub CLI: o .zip oficial, conferido pelo checksums oficial;
//  4. Claude Code: pelo npm (do Node portátil ou do que já existe), na pasta do Atlas;
//  5. a pasta das obras: %USERPROFILE%\Atlas\Obras.
// Tudo em <userData>\ferramentas\{node,git,gh}. O que já existe no computador é aproveitado (não baixa de novo). O main põe essas
// pastas no PATH (plataforma.cjs) e aponta o Git Bash para o Claude Code (construcao.cjs, via ATLAS_FERRAMENTAS).
'use strict'
const fs = require('node:fs')
const path = require('node:path')
const crypto = require('node:crypto')
const { ultimaLts, shaOficial } = require('./preparar-mac.cjs')

const w = path.win32
const PASSOS = [
  { id: 'node', nome: 'Motor do Atlas (Node)', txt: 'Fica dentro da pasta do Atlas. Não mexe no resto do computador.' },
  { id: 'git', nome: 'Git', txt: 'A versão portátil oficial, dentro da pasta do Atlas.' },
  { id: 'gh', nome: 'GitHub', txt: 'Guarda o código do seu sistema na sua conta.' },
  { id: 'claude', nome: 'Claude Code (oficial)', txt: 'O construtor. O login é o seu, do seu plano do Claude.' },
  { id: 'obras', nome: 'Pasta das obras', txt: 'Atlas › Obras, na sua pasta pessoal (fora do OneDrive, para nada sumir).' },
]
const DICA_REDE = 'Não consegui baixar agora. Confira a internet e toque em "Tentar de novo".'
const shaDe = (buf) => crypto.createHash('sha256').update(buf).digest('hex')

/** SHA-256 oficial do arquivo do Git para Windows: o "digest" que o GitHub publica para o arquivo ou, sem ele, a tabela da página. */
function shaDoGit(rel, nome) {
  const a = Array.isArray(rel && rel.assets) ? rel.assets.find((x) => x && x.name === nome) : null
  const d = a && /^sha256:([0-9a-f]{64})$/.exec(String(a.digest || ''))
  if (d) return d[1]
  const esc = nome.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const m = new RegExp(`${esc}\\s*\\|\\s*([0-9a-f]{64})`).exec(String((rel && rel.body) || ''))
  return m ? m[1] : null
}

/** deps: { dadosApp, home, baixar(url) → Buffer, rodar(cmd, args, {timeoutMs, pathExtra}) → {codigo}, arch, env() → variáveis, existe? }
 *  pathExtra: pasta que vai na frente do PATH do comando (o Claude Code roda "node install.cjs" ao instalar: o Node tem de estar
 *  no PATH; autoteste num Windows limpo, 02/12/2026). */
function criarPrepararWindows({ dadosApp, home, baixar, rodar, arch = process.arch, env = () => process.env, existe = fs.existsSync }) {
  const ferr = path.join(dadosApp, 'ferramentas')
  const tar = () => w.join(env().SystemRoot || 'C:\\Windows', 'System32', 'tar.exe')
  let estado = PASSOS.map((p) => ({ ...p, estado: 'fila' }))
  let rodando = null
  const montarEstado = () => {
    const prontos = estado.filter((p) => p.estado === 'pronto').length
    return { passos: estado.map((p) => ({ ...p })), percentual: Math.round((prontos / estado.length) * 100), pronto: prontos === estado.length }
  }
  const marcar = (id, mud, aoMudar) => { estado = estado.map((p) => (p.id === id ? { ...p, ...mud } : p)); try { aoMudar(montarEstado()) } catch { /* tela */ } }

  // Pastas do Atlas com o separador da máquina; as do sistema sempre no formato do Windows (os testes rodam em Linux e Mac).
  const junta = (d, ...p) => (d.startsWith(ferr) ? path.join(d, ...p) : w.join(d, ...p))
  const doPath = () => String(env().PATH || env().Path || '').split(';').filter((d) => d && w.isAbsolute(d))
  const pf = () => env().ProgramFiles || 'C:\\Program Files'
  /** Primeira pasta (das candidatas) onde todos os arquivos existem. */
  const acharEm = (pastas, ...arquivos) => pastas.find((d) => arquivos.every((a) => existe(junta(d, a)))) || null

  const nodeDoSistema = () => acharEm([...doPath(), w.join(pf(), 'nodejs')], 'node.exe', w.join('node_modules', 'npm', 'bin', 'npm-cli.js'))
  const nodeDir = () => (existe(path.join(ferr, 'node', 'node.exe')) ? path.join(ferr, 'node') : nodeDoSistema())
  const temGit = () => existe(path.join(ferr, 'git', 'bin', 'bash.exe')) || existe(w.join(pf(), 'Git', 'bin', 'bash.exe'))
  const temGh = () => existe(path.join(ferr, 'gh', 'bin', 'gh.exe')) || existe(w.join(pf(), 'GitHub CLI', 'gh.exe')) || !!acharEm(doPath(), 'gh.exe')
  const temClaude = () => {
    const e = env()
    const pastas = [...doPath(), path.join(ferr, 'node'), e.APPDATA && w.join(e.APPDATA, 'npm'), e.USERPROFILE && w.join(e.USERPROFILE, '.local', 'bin')].filter(Boolean)
    return pastas.some((d) => existe(junta(d, 'claude.exe')) || (existe(junta(d, 'claude.cmd')) && (existe(junta(d, 'node_modules', '@anthropic-ai', 'claude-code', 'cli.js')) || existe(junta(d, 'node_modules', '@anthropic-ai', 'claude-code', 'bin', 'claude.exe')))))
  }

  async function baixarConferido(url, esperado) {
    const buf = await baixar(url)
    if (!esperado || shaDe(buf) !== esperado) throw new Error('impressao-digital')
    return buf
  }
  /** Extrai um .zip com o tar do próprio Windows (Windows 10 de 2018 em diante) numa pasta limpa. */
  async function extrairZip(buf, nomeZip, dest) {
    fs.rmSync(dest, { recursive: true, force: true }); fs.mkdirSync(dest, { recursive: true })
    const zip = path.join(ferr, nomeZip)
    fs.writeFileSync(zip, buf)
    try { const r = await rodar(tar(), ['-xf', zip, '-C', dest], { timeoutMs: 300_000 }); if (r.codigo !== 0) throw new Error('extrair') } finally { fs.rmSync(zip, { force: true }) }
  }

  const etapas = {
    async node() {
      if (nodeDir()) return
      const v = ultimaLts(JSON.parse((await baixar('https://nodejs.org/dist/index.json')).toString('utf8')))
      if (!v) throw new Error('sem-versao')
      const nome = `node-${v}-win-${arch === 'arm64' ? 'arm64' : 'x64'}`
      const somas = (await baixar(`https://nodejs.org/dist/${v}/SHASUMS256.txt`)).toString('utf8')
      const buf = await baixarConferido(`https://nodejs.org/dist/${v}/${nome}.zip`, shaOficial(somas, `${nome}.zip`))
      fs.mkdirSync(ferr, { recursive: true })
      const tmp = path.join(ferr, 'node-tmp')
      await extrairZip(buf, `${nome}.zip`, tmp)
      if (!existe(path.join(tmp, nome, 'node.exe'))) throw new Error('extrair')
      fs.rmSync(path.join(ferr, 'node'), { recursive: true, force: true })
      fs.renameSync(path.join(tmp, nome), path.join(ferr, 'node'))
      fs.rmSync(tmp, { recursive: true, force: true })
    },
    async git() {
      if (temGit()) return
      const rel = JSON.parse((await baixar('https://api.github.com/repos/git-for-windows/git/releases/latest')).toString('utf8'))
      const sufixo = arch === 'arm64' ? '-arm64.7z.exe' : '-64-bit.7z.exe'
      const a = (Array.isArray(rel && rel.assets) ? rel.assets : []).find((x) => x && /^PortableGit-[\d.]+/.test(String(x.name)) && String(x.name).endsWith(sufixo))
      if (!a || !/^https:\/\/github\.com\/git-for-windows\/git\/releases\/download\//.test(String(a.browser_download_url))) throw new Error('sem-versao')
      const buf = await baixarConferido(a.browser_download_url, shaDoGit(rel, a.name))
      fs.mkdirSync(ferr, { recursive: true })
      const exe = path.join(ferr, a.name)
      fs.writeFileSync(exe, buf)
      const dest = path.join(ferr, 'git')
      fs.rmSync(dest, { recursive: true, force: true })
      try {
        // Arquivo autoextraível oficial do Git (7-Zip): -y = sem perguntas, -o<pasta> = destino. Não pede administrador.
        const r = await rodar(exe, ['-y', `-o${dest}`], { timeoutMs: 600_000 })
        if (r.codigo !== 0 || !existe(path.join(dest, 'bin', 'bash.exe'))) throw new Error('extrair')
      } finally { fs.rmSync(exe, { force: true }) }
    },
    async gh() {
      if (temGh()) return
      const rel = JSON.parse((await baixar('https://api.github.com/repos/cli/cli/releases/latest')).toString('utf8'))
      const tag = String((rel && rel.tag_name) || '')
      if (!/^v\d+\.\d+\.\d+$/.test(tag)) throw new Error('sem-versao')
      const v = tag.slice(1)
      const nome = `gh_${v}_windows_${arch === 'arm64' ? 'arm64' : 'amd64'}`
      const base = `https://github.com/cli/cli/releases/download/${tag}`
      const somas = (await baixar(`${base}/gh_${v}_checksums.txt`)).toString('utf8')
      const buf = await baixarConferido(`${base}/${nome}.zip`, shaOficial(somas, `${nome}.zip`))
      fs.mkdirSync(ferr, { recursive: true })
      await extrairZip(buf, `${nome}.zip`, path.join(ferr, 'gh'))
      if (!existe(path.join(ferr, 'gh', 'bin', 'gh.exe'))) throw new Error('extrair')
    },
    async claude() {
      if (temClaude()) return
      const dir = nodeDir()
      if (!dir) throw new Error('sem-node')
      const prefixo = path.join(ferr, 'node')
      fs.mkdirSync(prefixo, { recursive: true })
      const r = await rodar(junta(dir, 'node.exe'), [junta(dir, 'node_modules', 'npm', 'bin', 'npm-cli.js'), 'install', '-g', '@anthropic-ai/claude-code', '--prefix', prefixo, '--no-audit', '--no-fund'], { timeoutMs: 600_000, pathExtra: dir })
      if (r.codigo !== 0 || !temClaude()) throw new Error('npm')
    },
    async obras() { fs.mkdirSync(path.join(home, 'Atlas', 'Obras'), { recursive: true }) },
  }

  return {
    estado: montarEstado,
    /** Faz os 5 passos em ordem; para no primeiro erro ("Tentar de novo" continua: o que ficou pronto não é refeito). Nunca lança. */
    preparar({ aoMudar = () => {} } = {}) {
      if (rodando) return rodando
      rodando = (async () => {
        estado = PASSOS.map((p) => ({ ...p, estado: 'fila' }))
        for (const p of PASSOS) {
          marcar(p.id, { estado: 'agora' }, aoMudar)
          try { await etapas[p.id](aoMudar); marcar(p.id, { estado: 'pronto', txt: p.txt }, aoMudar) } catch {
            marcar(p.id, { estado: 'erro', dica: DICA_REDE }, aoMudar)
            break
          }
        }
        return montarEstado()
      })().finally(() => { rodando = null })
      return rodando
    },
  }
}

module.exports = { criarPrepararWindows, shaDoGit }
