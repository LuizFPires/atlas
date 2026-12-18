// M96 — O estado da obra viaja pelo GitHub do próprio cliente (07/12/2026).
//
// POR QUE EXISTE: o código da obra já vive no GitHub do cliente (a versão oficial). Mas o Atlas guarda, fora do git, o ponto em
// que a construção está (.atlas/roteiro.json), o modo, o diário, a revisão geral e os pedidos de mudança (posobra/). Para a nuvem
// continuar do ponto exato em que o computador parou (e o contrário), esse estado precisa ir junto. Ele vai para um ramo à parte
// no repositório do cliente, `atlas-estado`, e NUNCA passa pelo servidor do Atlas.
//
// COMO
//  guardar(dir, lugar): monta uma versão com os arquivos da LISTA (e nada mais), sem tocar na main nem nos arquivos de trabalho
//    (git hash-object / mktree / commit-tree, direto no banco do git) e manda para origin/atlas-estado. Sem mudança: não cria versão.
//  trazer(dir): busca o ramo; se a última versão não é a que este lado já viu ou escreveu, copia os arquivos da LISTA para a pasta
//    e apaga daqui os da lista que não existem mais lá. Qualquer outro caminho no ramo (ex.: alguém pôs um package.json) é ignorado.
//  Só um lado trabalha por vez (vez.cjs): quem entrega guarda antes, quem pega traz antes. Por isso "o último que guardou vale".
'use strict'
const fs = require('node:fs')
const path = require('node:path')

const RAMO = 'atlas-estado'
const REF_LOCAL = 'refs/atlas/estado'
const MANIFESTO = 'estado.json'
const MARCA = path.join('.atlas', 'estado-visto.json')
const MAX_ARQUIVO = 1_000_000
const MAX_TOTAL = 8_000_000

const ATLAS = ['roteiro.json', 'modo.json', 'linha.json', 'fundacao.json', 'capacidades.json', 'cronograma.json', 'estado.json', 'no-ar.json', 'publicar.json', 'seguir.json', 'pausa-publicar.json', 'desempenho.json', 'teste.json', 'diario.jsonl', 'consumo.jsonl']
const NOME = /^[A-Za-z0-9][A-Za-z0-9._-]{0,80}$/

/** O caminho (com /) está na lista do estado? */
function permitido(rel) {
  if (typeof rel !== 'string' || rel.includes('..') || rel.includes('\\') || rel.startsWith('/')) return false
  const p = rel.split('/')
  if (!['.atlas', 'posobra'].includes(p[0]) || !p.slice(1).every((x) => NOME.test(x))) return false
  if (p[0] === '.atlas' && p.length === 2) return ATLAS.includes(p[1])
  if (p[0] === '.atlas' && p.length === 3 && p[1] === 'revisao-geral') return p[2].endsWith('.json')
  // Luiz, 11/12/2026 18h57: o Testar a ideia também roda na nuvem; os testes viajam com o estado.
  if (p[0] === '.atlas' && p.length === 4 && p[1] === 'testes') return /^\d{1,4}$/.test(p[2]) && p[3].endsWith('.json')
  if (p[0] === 'posobra' && p.length === 2) return ['historico.json', 'fila.json', 'previa.json'].includes(p[1])
  if (p[0] === 'posobra' && p.length === 3 && p[1] === 'pedidos') return p[2].endsWith('.md')
  return false
}

/** Os arquivos da lista que existem na pasta da obra (caminhos com /), sem links e sem os grandes demais. */
function arquivosDoEstado(dir) {
  const achados = []
  const olhar = (rel) => {
    let ents
    try { ents = fs.readdirSync(path.join(dir, ...rel.split('/').filter(Boolean)), { withFileTypes: true }) } catch { return }
    for (const e of ents) {
      const r = rel ? `${rel}/${e.name}` : e.name
      if (e.isSymbolicLink()) continue
      if (e.isDirectory() && r.split('/').length < 4) olhar(r)
      else if (e.isFile() && permitido(r)) {
        try { if (fs.statSync(path.join(dir, ...r.split('/'))).size <= MAX_ARQUIVO) achados.push(r) } catch { /* sumiu */ }
      }
    }
  }
  olhar('.atlas'); olhar('posobra')
  return achados.map((r) => r.replace(/^\/+/, ''))
}

/** deps: { rodarGit(args, { cwd, entrada }) -> { codigo, saida, erro }, agora } */
function criarEstadoDaObra({ rodarGit, agora = () => new Date() }) {
  const g = async (cwd, args, entrada) => {
    const r = await rodarGit(args, { cwd, entrada })
    if (r.codigo !== 0) { const e = new Error('estado-git'); e.detalhe = String(r.erro || '').slice(0, 300); throw e }
    return String(r.saida || '').trim()
  }
  const tenta = async (cwd, args) => { const r = await rodarGit(args, { cwd }); return r.codigo === 0 ? String(r.saida || '').trim() : null }
  const buscar = async (cwd) => tenta(cwd, ['fetch', '-q', 'origin', `+refs/heads/${RAMO}:${REF_LOCAL}`]) !== null ? tenta(cwd, ['rev-parse', '-q', '--verify', `${REF_LOCAL}^{commit}`]) : null
  const lerMarca = (dir) => { try { return JSON.parse(fs.readFileSync(path.join(dir, MARCA), 'utf8')).commit || null } catch { return null } }
  const gravarMarca = (dir, commit) => { try { fs.mkdirSync(path.join(dir, '.atlas'), { recursive: true }); fs.writeFileSync(path.join(dir, MARCA), JSON.stringify({ commit }) + '\n') } catch { /* só evita trazer de novo */ } }

  /** Monta as árvores do git de baixo para cima. `blobs`: { 'a/b/c.json': sha }. Devolve o sha da árvore de cima. */
  async function arvore(cwd, blobs) {
    const pastas = new Map([['', []]])
    for (const rel of Object.keys(blobs).sort()) {
      const p = rel.split('/')
      for (let i = 1; i < p.length; i++) { const k = p.slice(0, i).join('/'); if (!pastas.has(k)) { pastas.set(k, []); pastas.get(p.slice(0, i - 1).join('/')).push({ tipo: 'tree', nome: p[i - 1], k }) } }
      pastas.get(p.slice(0, -1).join('/')).push({ tipo: 'blob', nome: p.at(-1), sha: blobs[rel] })
    }
    const feitas = new Map()
    for (const k of [...pastas.keys()].sort((a, b) => b.split('/').length - a.split('/').length || (b > a ? 1 : -1))) {
      const linhas = pastas.get(k).map((x) => x.tipo === 'blob' ? `100644 blob ${x.sha}\t${x.nome}` : `040000 tree ${feitas.get(x.k)}\t${x.nome}`)
      feitas.set(k, await g(cwd, ['mktree'], linhas.join('\n') + (linhas.length ? '\n' : '')))
    }
    return feitas.get('')
  }

  return {
    async guardar(dir, lugar) {
      const rels = arquivosDoEstado(dir)
      let total = 0
      const blobs = {}
      for (const rel of rels) {
        const txt = fs.readFileSync(path.join(dir, ...rel.split('/')), 'utf8')
        total += Buffer.byteLength(txt)
        if (total > MAX_TOTAL) break
        blobs[rel] = await g(dir, ['hash-object', '-w', '--stdin'], txt)
      }
      const conteudo = await arvore(dir, blobs)
      for (let tentativa = 0; tentativa < 3; tentativa++) {
        const pai = await buscar(dir)
        if (pai) {
          let antes = null
          try { antes = JSON.parse(await g(dir, ['show', `${pai}:${MANIFESTO}`])).conteudo } catch { antes = null }
          if (antes === conteudo) { gravarMarca(dir, pai); return { ok: true, mudou: false, commit: pai } }
        }
        const manifesto = JSON.stringify({ versao: 1, de: lugar === 'nuvem' ? 'nuvem' : 'computador', em: agora().toISOString(), conteudo, arquivos: Object.keys(blobs) }) + '\n'
        const tudo = await arvore(dir, { ...blobs, [MANIFESTO]: await g(dir, ['hash-object', '-w', '--stdin'], manifesto) })
        const commit = await g(dir, ['commit-tree', tudo, ...(pai ? ['-p', pai] : []), '-m', `estado da obra (${lugar === 'nuvem' ? 'nuvem' : 'computador'})`])
        if ((await tenta(dir, ['push', '-q', 'origin', `${commit}:refs/heads/${RAMO}`])) !== null) { gravarMarca(dir, commit); return { ok: true, mudou: true, commit } }
      }
      return { ok: false, mudou: false }
    },

    /** Leva a main do computador até a do GitHub, quando dá sem risco: na main e sem arquivo do git mexido aqui; em outro ramo,
     *  só a main anda (sem trocar de ramo). `atrasada`: a main daqui continua atrás da do GitHub (quem chama não deve ligar a
     *  linha: ela refaria o que a nuvem já fez). Sem internet: lança (a vez não é liberada).
     *  TALKIN (15/12/2026): junta com origin/main, nunca com o FETCH_HEAD (a busca do estado da obra troca esse arquivo no meio). */
    async puxar(dir) {
      await g(dir, ['fetch', '-q', 'origin', '+refs/heads/main:refs/remotes/origin/main'])
      const la = await g(dir, ['rev-parse', '-q', '--verify', 'refs/remotes/origin/main^{commit}'])
      const aqui = async () => tenta(dir, ['rev-parse', '-q', '--verify', 'refs/heads/main^{commit}'])
      const atrasada = async () => { const m = await aqui(); return !!m && m !== la && (await tenta(dir, ['merge-base', '--is-ancestor', la, 'refs/heads/main'])) === null }
      const carimbo = () => { const d = agora(); return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}` }
      // ZOE CLINIC (18/12/2026): a main daqui tem commits que nunca subiram e a do GitHub seguiu por outro caminho (a nuvem fez os
      // andares). A main do GitHub é a verdade: a daqui fica guardada num ramo (nada se perde) e a main volta a ser a do GitHub.
      // Só com nada mexido (quem chama já conferiu) e só na main.
      const realinhar = async () => {
        const guardou = `atlas-guardado/main-${carimbo()}`
        if ((await tenta(dir, ['branch', guardou, 'refs/heads/main'])) === null) return null
        if ((await tenta(dir, ['reset', '-q', '--keep', la])) === null) { await tenta(dir, ['branch', '-D', guardou]); return null }
        return guardou
      }
      const ramo = await tenta(dir, ['rev-parse', '--abbrev-ref', 'HEAD'])
      if (ramo !== 'main') {
        // Fora da main: só avança a main daqui se for só andar para frente (nada daqui se perde).
        const m = await aqui()
        if (m && m !== la && (await tenta(dir, ['merge-base', '--is-ancestor', m, la])) !== null) await tenta(dir, ['update-ref', 'refs/heads/main', la, m])
        // Ramo em dia (tem tudo o que a main do GitHub tem): a linha continua o andar de onde parou.
        if ((await tenta(dir, ['merge-base', '--is-ancestor', la, 'HEAD'])) !== null) return { ok: false, andou: false, motivo: 'outro-ramo', atrasada: false }
        // Ramo VELHO (auditoria 15/12/2026, família do TALKIN): a nuvem andou na main enquanto este ramo ficou parado aqui. Seguir
        // nele refaria o que a nuvem já fez. Com nada mexido: guarda o ramo de lado (nada se perde) e volta para a main em dia.
        if ((await tenta(dir, ['status', '--porcelain', '--untracked-files=no'])) !== '') return { ok: false, andou: false, motivo: 'mexido', atrasada: true }
        const temProprio = (await tenta(dir, ['merge-base', '--is-ancestor', 'HEAD', la])) === null
        let guardou = null
        if (temProprio && ramo && ramo !== 'HEAD') {
          guardou = `atlas-guardado/${ramo}-${carimbo()}`
          if ((await tenta(dir, ['branch', '-m', ramo, guardou])) === null) return { ok: false, andou: false, motivo: 'outro-ramo', atrasada: true }
        } else if (temProprio) return { ok: false, andou: false, motivo: 'outro-ramo', atrasada: true } // HEAD solto com trabalho: não mexe
        if ((await tenta(dir, ['checkout', '-q', 'main'])) === null) {
          if (guardou) await tenta(dir, ['branch', '-m', guardou, ramo])
          return { ok: false, andou: false, motivo: 'outro-ramo', atrasada: true }
        }
        if ((await aqui()) !== la && (await tenta(dir, ['merge', '-q', '--ff-only', la])) === null) {
          const main = await realinhar()
          if (!main) return { ok: false, andou: false, motivo: 'separou', atrasada: true }
          return { ok: true, andou: true, guardou: guardou ?? main, ...(guardou ? { guardouMain: main } : {}) }
        }
        return { ok: true, andou: true, ...(guardou ? { guardou } : {}) }
      }
      if ((await tenta(dir, ['status', '--porcelain', '--untracked-files=no'])) !== '') return { ok: false, andou: false, motivo: 'mexido', atrasada: await atrasada() }
      const antes = await aqui()
      if ((await tenta(dir, ['merge', '-q', '--ff-only', la])) === null) {
        // Só realinha quando a main do GitHub não está contida na daqui (separou de verdade, não "daqui à frente").
        if (!(await atrasada())) return { ok: false, andou: false, motivo: 'separou', atrasada: false }
        const guardou = await realinhar()
        if (!guardou) return { ok: false, andou: false, motivo: 'separou', atrasada: true }
        return { ok: true, andou: true, guardou }
      }
      return { ok: true, andou: (await aqui()) !== antes }
    },

    /** O PLAN.md da main do GitHub que o computador já buscou (sem buscar de novo). null se não houver. */
    async planoRemoto(dir) { return tenta(dir, ['show', 'refs/remotes/origin/main:PLAN.md']) },

    async trazer(dir) {
      const ref = await buscar(dir)
      if (!ref || ref === lerMarca(dir)) return { ok: true, trouxe: 0 }
      let man = {}
      try { man = JSON.parse(await g(dir, ['show', `${ref}:${MANIFESTO}`])) } catch { man = {} }
      const la = (await g(dir, ['ls-tree', '-r', '--name-only', ref])).split('\n').filter((r) => permitido(r))
      let trouxe = 0
      for (const rel of la) {
        const r = await rodarGit(['cat-file', 'blob', `${ref}:${rel}`], { cwd: dir })
        if (r.codigo !== 0) continue
        const txt = String(r.saida || '') // sem trim: o arquivo volta exatamente como foi guardado
        const alvo = path.join(dir, ...rel.split('/'))
        fs.mkdirSync(path.dirname(alvo), { recursive: true })
        let atual = null
        try { atual = fs.readFileSync(alvo, 'utf8') } catch { atual = null }
        if (atual !== txt) { const tmp = `${alvo}.${process.pid}.tmp`; fs.writeFileSync(tmp, txt); fs.renameSync(tmp, alvo) }
        trouxe++
      }
      // Os testes da ideia nunca são apagados daqui: cada lado pode ter testes que o outro nunca viu (Luiz, 11/12/2026).
      for (const rel of arquivosDoEstado(dir)) if (!la.includes(rel) && !rel.startsWith('.atlas/testes/')) { try { fs.rmSync(path.join(dir, ...rel.split('/'))) } catch { /* já foi */ } }
      gravarMarca(dir, ref)
      return { ok: true, trouxe, de: man.de === 'nuvem' ? 'nuvem' : 'computador', em: typeof man.em === 'string' ? man.em : null }
    },
  }
}

/** O git de verdade, com saída e erro separados (o conteúdo de um arquivo nunca se mistura com um aviso do git). */
function rodarGitCom(env, { comando = 'git', timeoutMs = 90_000 } = {}) {
  const { spawn } = require('node:child_process')
  return (args, { cwd, entrada } = {}) => new Promise((resolve) => {
    let saida = ''; let erro = ''; let p
    try { p = spawn(comando, args, { cwd, env, windowsHide: true, stdio: [entrada === undefined ? 'ignore' : 'pipe', 'pipe', 'pipe'] }) } catch { resolve({ codigo: 1, saida: '', erro: 'spawn' }); return }
    if (entrada !== undefined) { try { p.stdin.end(String(entrada)) } catch { /* fechou */ } }
    p.stdout.on('data', (b) => { if (saida.length < 12_000_000) saida += String(b) })
    p.stderr.on('data', (b) => { if (erro.length < 20_000) erro += String(b) })
    const t = setTimeout(() => { try { p.kill() } catch { /* já saiu */ } }, timeoutMs)
    p.on('error', () => { clearTimeout(t); resolve({ codigo: 1, saida, erro }) })
    p.on('close', (c) => { clearTimeout(t); resolve({ codigo: c ?? 1, saida, erro }) })
  })
}

module.exports = { criarEstadoDaObra, arquivosDoEstado, permitido, rodarGitCom, RAMO }
