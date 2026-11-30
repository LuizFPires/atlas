// "Já tenho um sistema" (Luiz, 29/11/2026, protótipo aprovado no quadro: TrazerOrigem → TrazerOlhando → TrazerContas → TrazerPronto).
// Traz para o Atlas um sistema feito fora dele (Claude Code, um programador, outra ferramenta) e o deixa pronto para "Pedir mudança".
//
// O QUE FAZ (processo principal)
//  repos(): os repositórios do GitHub do próprio cliente (gh repo list, só leitura).
//  escolherPasta(): diálogo de pasta; o renderer recebe só o nome e um TOKEN (o caminho fica aqui).
//  trazer(origem): COPIA para <Atlas\Obras>\<nome> (nunca mexe no original): GitHub = gh repo clone; pasta = cópia sem node_modules,
//    builds e links. Nome livre como nas obras novas (nome, nome-2…).
//  analisar(pasta): olha os arquivos (só lê) e devolve o inventário: com que foi feito, banco, hospedagem, telas, testes, o que o Atlas
//    cuida e o que fica de fora (avisos). Função pura `inventariar` (testada).
//  adotar(pasta, nome): deixa a obra no formato do Atlas SEM mudar o sistema: (1) as instruções do Claude Code que vieram no sistema
//    (CLAUDE.md, .claude, .mcp.json) vão para .atlas/trazido/ (a linha do Atlas não roda com config de projeto; ver obra-fs.cjs);
//    (2) PLAN.md no formato do painel com UM milestone "O sistema como chegou", tudo marcado (obra pronta, aparece em Concluídas e
//    aceita "Pedir mudança"); um PLAN.md que já existia fora do formato vira PLAN-antes-do-atlas.md; (3) .atlas/trazido.json.
//
// COMO TESTAR: `node --test app/adaptadores/sistema-existente.teste.cjs`. No Windows: Nova obra → Já tenho um sistema → um repositório
// seu → a pasta aparece em Atlas\Obras, a obra fica em Concluídas e "Pedir mudança" funciona.
'use strict'
const fs = require('node:fs')
const path = require('node:path')
const crypto = require('node:crypto')
const { execFile } = require('node:child_process')
const { caminhoSeguro } = require('../seguro.cjs')
const { validarPlanObra, comoDado } = require('./plan-md.cjs')

const IGNORAR = new Set(['node_modules', '.next', 'dist', 'build', '.turbo', '.vercel', 'coverage', '.cache', '.parcel-cache', 'out'])
const LIMITE_ARQUIVOS = 20000
const LIMITE_BYTES = 1024 * 1024 * 1024 // 1 GB sem node_modules: maior que isso não é um sistema para trazer assim
const CONFIG_CLAUDE = ['.claude', 'CLAUDE.md', 'CLAUDE.local.md', '.mcp.json']
const RE_REPO = /^[A-Za-z0-9-]{1,39}\/[A-Za-z0-9._-]{1,100}$/

/** Igual a nomeParaPasta (obras.cjs / src/app/ponte-obras.ts). */
function nomeParaPasta(nome) {
  const s = String(nome).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60).replace(/-+$/g, '')
  const base = s || 'sistema'
  return /^(con|prn|aux|nul|com\d|lpt\d)$/.test(base) ? `${base}-obra` : base
}

/** Lista os arquivos (caminhos relativos, com "/") sem node_modules, builds, .git e links. Para no limite. */
function listarArquivos(raiz, limite = LIMITE_ARQUIVOS) {
  const out = []
  const andar = (rel) => {
    let itens
    try { itens = fs.readdirSync(path.join(raiz, rel), { withFileTypes: true }) } catch { return }
    for (const d of itens) {
      if (out.length >= limite) return
      if (d.isSymbolicLink()) continue
      const r = rel ? `${rel}/${d.name}` : d.name
      if (d.isDirectory()) { if (!IGNORAR.has(d.name) && d.name !== '.git' && d.name !== '.atlas') andar(r) } else if (d.isFile()) out.push(r)
    }
  }
  andar('')
  return out
}

const bonito = (s) => { const t = String(s).replace(/\.(t|j)sx?$|\.vue$|\.svelte$/i, '').replace(/[-_]+/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').trim(); return t ? t[0].toUpperCase() + t.slice(1) : '' }

/**
 * O que o Atlas encontrou (pura). `arquivos`: caminhos relativos com "/"; `pacote`: o package.json lido (ou null).
 * `contas`: só as contas que o sistema usa (GitHub sempre: é onde o código mora).
 */
function inventariar({ arquivos, pacote }) {
  const deps = { ...(pacote && typeof pacote.dependencies === 'object' ? pacote.dependencies : {}), ...(pacote && typeof pacote.devDependencies === 'object' ? pacote.devDependencies : {}) }
  const tem = (n) => Object.prototype.hasOwnProperty.call(deps, n)
  const temArq = (re) => arquivos.some((a) => re.test(a))
  const stack = []
  if (tem('next')) stack.push('Next.js')
  else if (tem('react')) stack.push('React')
  if (tem('vue')) stack.push('Vue')
  if (tem('svelte') || tem('@sveltejs/kit')) stack.push('Svelte')
  if (tem('vite')) stack.push('Vite')
  if (tem('expo') || tem('react-native')) stack.push('App de celular (Expo)')
  if (tem('typescript') || temArq(/\.tsx?$/)) stack.push('TypeScript')
  if (!stack.length) stack.push(pacote ? 'JavaScript' : temArq(/\.py$/) ? 'Python' : temArq(/\.html?$/) ? 'Site (HTML)' : 'Não reconhecido')

  let banco = null
  if (tem('@supabase/supabase-js') || temArq(/^supabase\/(config\.toml|migrations\/)/)) banco = 'Supabase'
  else if (tem('firebase') || tem('firebase-admin')) banco = 'Firebase'
  else if (tem('@prisma/client') || temArq(/^prisma\/schema\.prisma$/)) banco = 'Prisma (banco próprio)'
  else if (tem('mongoose') || tem('mongodb')) banco = 'MongoDB'

  let hospedagem = null
  if (temArq(/^vercel\.json$/) || tem('vercel')) hospedagem = 'Vercel'
  else if (temArq(/^netlify\.toml$/)) hospedagem = 'Netlify'

  const ehTela = (a) => /\.(t|j)sx$|\.vue$|\.svelte$/.test(a) && !/\.(test|spec)\./.test(a) && (
    /(^|\/)(pages|routes|screens|telas|views)\//.test(a) || /(^|\/)app\/(.+\/)?page\.(t|j)sx$/.test(a) || /(Page|Tela|Screen)\.(t|j)sx$/.test(a))
  const telasArq = arquivos.filter(ehTela)
  const testes = arquivos.filter((a) => /\.(test|spec)\.[cm]?[jt]sx?$|(^|\/)__tests__\//.test(a) || /\.teste\.cjs$/.test(a)).length
  const nomesTelas = []
  for (const a of telasArq) {
    const partes = a.split('/')
    let n = partes[partes.length - 1]
    if (/^(index|page)\.(t|j)sx$/.test(n)) n = partes[partes.length - 2] || 'Início'
    const b = bonito(n.replace(/(Page|Tela|Screen)(?=\.)/, ''))
    if (b && !/^\[|^\(/.test(b) && !nomesTelas.includes(b)) nomesTelas.push(b)
  }

  const avisos = []
  // Robô no Fly.io (29/11/2026): onde o "Colocar no ar" procura (no-ar.cjs, ondeRobo) vira conta; em outro lugar, só aviso.
  const roboFly = temArq(/^((robo|worker|fundos)\/)?fly\.toml$/)
  if (!roboFly && temArq(/(^|\/)fly\.toml$/)) avisos.push('O sistema tem uma parte que roda num serviço chamado Fly.io (um robô ou servidor separado), numa pasta que o Atlas ainda não publica: essa parte continua funcionando como está, e as mudanças nela ficam com quem fez.')
  else if (!roboFly && temArq(/(^|\/)Dockerfile$/)) avisos.push('O sistema tem um servidor separado (Dockerfile). O Atlas cuida das telas e do banco; esse servidor continua como está.')
  if (banco === 'Firebase') avisos.push('O banco é o Firebase. O Atlas ainda não liga essa conta: mudanças nas telas funcionam, mas o banco continua como está.')
  if (banco && /Prisma|MongoDB/.test(banco)) avisos.push(`O banco é ${banco}. O Atlas ainda não cuida dele: mudanças nas telas funcionam, mas o banco continua como está.`)
  if (hospedagem === 'Netlify') avisos.push('O sistema está na Netlify. O Atlas publica pela Vercel: na primeira vez, ele publica lá com um endereço novo e o antigo continua no ar até você desligar.')
  if (!pacote) avisos.push('Não achei um package.json: o Atlas consegue olhar e explicar o sistema, mas pode não conseguir testar as mudanças sozinho.')

  const contas = ['github']
  if (banco === 'Supabase') contas.push('supabase')
  if (hospedagem !== 'Netlify') contas.push('hosp')
  if (tem('resend')) contas.push('resend')
  if (roboFly) contas.push('fly')

  return { arquivos: arquivos.length, stack, banco, hospedagem, telas: telasArq.length, nomesTelas: nomesTelas.slice(0, 8), testes, avisos, contas }
}

/** PLAN.md da obra trazida: um milestone, tudo marcado (o sistema chegou pronto). Texto do sistema entra como dado (comoDado). */
function montarPlanTrazido(nome, inv, quando = new Date()) {
  const n = comoDado(nome, 160).join(' ').slice(0, 80).trim() || 'Sistema'
  const d = `${String(quando.getDate()).padStart(2, '0')}/${String(quando.getMonth() + 1).padStart(2, '0')}/${quando.getFullYear()}`
  const tarefas = (inv.nomesTelas.length ? inv.nomesTelas : ['O sistema como estava']).map((t) => `- [x] Tela: ${comoDado(t, 120).join(' ').slice(0, 60)}`)
  return [
    `# PLAN — ${n}`,
    'Fonte da verdade: o código do sistema, do jeito que ele chegou ao Atlas',
    '',
    'Sistema trazido para o Atlas ("Já tenho um sistema"). Cada melhoria pedida depois vira um milestone novo.',
    '',
    '## Milestone 1 — O sistema como chegou',
    'peso: 3',
    'spec: o código do sistema',
    'tela: ',
    ...tarefas,
    '- [x] Trazido para o Atlas sem mudar nada',
    `Notas: Trazido em ${d}. Feito com ${inv.stack.join(', ')}${inv.banco ? `; banco ${inv.banco}` : ''}${inv.hospedagem ? `; no ar pela ${inv.hospedagem}` : ''}. ${inv.telas} telas e ${inv.testes} testes encontrados.`,
    '',
  ].join('\n')
}

/** Guarda as instruções do Claude Code que vieram no sistema em .atlas/trazido/ (até 2 níveis, como a varredura da linha). */
function guardarConfigClaude(dir) {
  const guardados = []
  const destinoBase = path.join(dir, '.atlas', 'trazido', 'claude-original')
  const mover = (rel) => {
    const de = path.join(dir, rel)
    const para = path.join(destinoBase, rel)
    fs.mkdirSync(path.dirname(para), { recursive: true })
    fs.renameSync(de, para)
    guardados.push(rel.split(path.sep).join('/'))
  }
  const olhar = (rel, nivel) => {
    for (const nome of CONFIG_CLAUDE) {
      const r = rel ? path.join(rel, nome) : nome
      try { fs.lstatSync(path.join(dir, r)); mover(r) } catch { /* não tem */ }
    }
    if (nivel >= 2) return
    let itens = []
    try { itens = fs.readdirSync(path.join(dir, rel), { withFileTypes: true }) } catch { return }
    for (const d of itens) if (d.isDirectory() && !d.isSymbolicLink() && !IGNORAR.has(d.name) && d.name !== '.git' && d.name !== '.atlas') olhar(rel ? path.join(rel, d.name) : d.name, nivel + 1)
  }
  olhar('', 0)
  return guardados
}

/** deps: { raiz, dialog, janela, gh (caminho do gh), exec (execFile), agora } */
function criarSistemaExistente({ raiz, dialog, janela = () => null, gh = 'gh', exec = execFile, agora = () => new Date() } = {}) {
  const tokens = new Map()
  const rodar = (args, opts = {}) => new Promise((ok, falha) => {
    exec(gh, args, { timeout: opts.timeout ?? 60_000, windowsHide: true, maxBuffer: 8 * 1024 * 1024, ...opts }, (e, out) => (e ? falha(e) : ok(String(out))))
  })
  const destinoLivre = (nome) => {
    fs.mkdirSync(raiz, { recursive: true })
    const base = nomeParaPasta(nome)
    for (let i = 1; i < 1000; i++) {
      const pasta = i === 1 ? base : `${base}-${i}`
      const alvo = caminhoSeguro(raiz, pasta)
      if (!fs.existsSync(alvo)) return { pasta, alvo }
    }
    throw new Error('sem-nome-livre')
  }
  return {
    async repos() {
      const out = await rodar(['repo', 'list', '--limit', '60', '--json', 'nameWithOwner,isPrivate,updatedAt,description'])
      const lista = JSON.parse(out)
      return (Array.isArray(lista) ? lista : []).filter((r) => r && RE_REPO.test(r.nameWithOwner)).map((r) => ({
        repo: r.nameWithOwner, nome: r.nameWithOwner.split('/')[1], privado: !!r.isPrivate, atualizado: typeof r.updatedAt === 'string' ? r.updatedAt : null,
        descricao: comoDado(r.description || '', 300).join(' ').slice(0, 140),
      }))
    },
    async escolherPasta() {
      const opcoes = { properties: ['openDirectory'] }
      const j = janela()
      const r = j ? await dialog.showOpenDialog(j, opcoes) : await dialog.showOpenDialog(opcoes)
      if (r.canceled || !r.filePaths[0]) return null
      const origem = path.resolve(r.filePaths[0])
      const st = fs.lstatSync(origem)
      if (st.isSymbolicLink() || !st.isDirectory()) throw new Error('nao-e-pasta')
      const raizRes = path.resolve(raiz)
      if (origem === raizRes || origem.startsWith(raizRes + path.sep) || raizRes.startsWith(origem + path.sep)) throw new Error('pasta-das-obras')
      const token = crypto.randomBytes(16).toString('hex')
      tokens.set(token, origem)
      return { token, nome: path.basename(origem) }
    },
    /** origem: { tipo: 'github', repo: 'dono/nome' } | { tipo: 'pasta', token } */
    async trazer(origem) {
      if (origem && origem.tipo === 'github') {
        const repo = String(origem.repo || '')
        if (!RE_REPO.test(repo)) throw new Error('repo-invalido')
        const { pasta, alvo } = destinoLivre(repo.split('/')[1])
        try { await rodar(['repo', 'clone', repo, alvo, '--', '--depth', '50'], { timeout: 10 * 60_000 }) } catch (e) { try { fs.rmSync(alvo, { recursive: true, force: true }) } catch { /* nada */ } throw new Error('nao-clonou') }
        return { pasta, nome: bonito(repo.split('/')[1]) || pasta }
      }
      if (origem && origem.tipo === 'pasta') {
        const de = tokens.get(String(origem.token))
        tokens.delete(String(origem.token))
        if (!de) throw new Error('token-invalido')
        const lista = listarArquivos(de, LIMITE_ARQUIVOS + 1)
        if (lista.length > LIMITE_ARQUIVOS) throw new Error('grande-demais')
        let bytes = 0
        for (const a of lista) { try { bytes += fs.statSync(path.join(de, a)).size } catch { /* some */ } if (bytes > LIMITE_BYTES) throw new Error('grande-demais') }
        const { pasta, alvo } = destinoLivre(path.basename(de))
        fs.cpSync(de, alvo, {
          recursive: true, errorOnExist: true, force: false, verbatimSymlinks: true,
          filter: (src) => { try { if (fs.lstatSync(src).isSymbolicLink()) return false } catch { return false } return !IGNORAR.has(path.basename(src)) },
        })
        return { pasta, nome: bonito(path.basename(de)) || pasta }
      }
      throw new Error('origem-invalida')
    },
    async analisar(pasta) {
      const dir = caminhoSeguro(raiz, String(pasta))
      const arquivos = listarArquivos(dir)
      let pacote = null
      try { pacote = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8')) } catch { pacote = null }
      return inventariar({ arquivos, pacote })
    },
    async adotar(pasta, nome) {
      const dir = caminhoSeguro(raiz, String(pasta))
      const inv = await this.analisar(pasta)
      const guardados = guardarConfigClaude(dir)
      const plan = path.join(dir, 'PLAN.md')
      let anterior = null
      try { anterior = fs.readFileSync(plan, 'utf8') } catch { anterior = null }
      if (anterior !== null && !validarPlanObra(anterior).ok) { fs.renameSync(plan, path.join(dir, 'PLAN-antes-do-atlas.md')); anterior = null }
      if (anterior === null) {
        const md = montarPlanTrazido(nome, inv, agora())
        if (!validarPlanObra(md).ok) throw new Error('plan-invalido')
        fs.writeFileSync(plan, md, { flag: 'wx' })
      }
      fs.mkdirSync(path.join(dir, '.atlas'), { recursive: true })
      // O que é do Atlas não vai para o repositório do cliente (o kit e as anotações ficam fora: CLAUDE.md do Atlas).
      try {
        const exc = path.join(dir, '.git', 'info', 'exclude')
        if (fs.existsSync(path.join(dir, '.git'))) { fs.mkdirSync(path.dirname(exc), { recursive: true }); const t = fs.existsSync(exc) ? fs.readFileSync(exc, 'utf8') : ''; if (!/^\.atlas\/?$/m.test(t)) fs.appendFileSync(exc, `${t && !t.endsWith('\n') ? '\n' : ''}.atlas/\n`) }
      } catch { /* sem git: nada a fazer */ }
      fs.writeFileSync(path.join(dir, '.atlas', 'trazido.json'), JSON.stringify({ quando: agora().toISOString(), guardados, contas: inv.contas }, null, 2))
      return { ...inv, guardados }
    },
  }
}

module.exports = { criarSistemaExistente, inventariar, montarPlanTrazido, guardarConfigClaude, listarArquivos, nomeParaPasta }
