// Publicar só as mudanças escolhidas (Luiz, 26/12/2026 11h24: "as que já foram testadas e validadas, a gente podia clicar para
// liberar para publicação, não somente nesse pacote de 5").
// Como: numa cópia à parte (.atlas/publicar), o Atlas parte da versão pronta (a main) e tira dela as mudanças que NÃO foram escolhidas
// (o mesmo desfazer de "Tirar esta mudança"). A main nunca muda: as de fora continuam prontas e entram quando ele quiser.
//  - Uma depende da outra: 'escolha-depende-<a que falta>-<a escolhida>'. Nada é publicado.
//  - Sem as outras o sistema não monta: 'escolha-nao-monta'.
//  - Documentos da obra (PLAN, docs, pedidos, protótipo) ficam como estão na main: não são o sistema e mudam em toda mudança.
// COMO TESTAR: node --test app/adaptadores/versao-escolhida.teste.cjs
'use strict'
const fs = require('node:fs')
const path = require('node:path')

const RAMO = 'atlas/publicar'
const docDaObra = (f) => /^(docs|prototipo|posobra|\.atlas|\.canteiro)\//.test(f) || /\.md$/i.test(f)
const linhas = (t) => String(t || '').split(/\r?\n/).filter(Boolean)

/** `git(args, {cwd})` → { codigo, saida }; `autor()` → os -c do autor; `rodarBuild(dir, env)` → código (null: não confere). */
function criarVersaoEscolhida({ git, autor = () => [], rodarBuild = null }) {
  const g = async (cwd, args) => { const r = await git(args, { cwd }); return { codigo: r && typeof r.codigo === 'number' ? r.codigo : 1, saida: String((r && r.saida) || '').trim() } }
  const ok = async (cwd, args) => { const r = await g(cwd, args); if (r.codigo !== 0) throw new Error('escolha-nao-separou'); return r.saida }

  /** O commit que juntou cada milestone na main: { [milestone]: sha } (o mais novo de cada um). */
  async function juntadas(dir, ref = 'HEAD') {
    const r = await g(dir, ['log', '--merges', '--format=%H%x09%s', '-n', '300', ref])
    const out = {}
    if (r.codigo !== 0) return out
    for (const l of linhas(r.saida)) {
      const [sha, titulo = ''] = l.split('\t')
      const m = /(?:^|[^0-9A-Za-z])M(\d+)(?:[^0-9]|$)/.exec(titulo)
      if (m && /^[0-9a-f]{40,64}$/.test(sha) && !out[m[1]]) out[m[1]] = sha
    }
    return out
  }
  const arquivosDe = async (dir, sha) => new Set(linhas((await g(dir, ['diff', '--name-only', `${sha}^1`, sha])).saida).filter((f) => !docDaObra(f)))

  /** Monta a versão sem as mudanças de `fora` e deixa no ramo atlas/publicar. fora/dentro: [{ id, milestone }]. */
  async function montar(dir, { base, fora, dentro }) {
    const shas = await juntadas(dir, base)
    const tirar = fora.map((x) => ({ id: x.id, sha: shas[x.milestone] }))
    if (tirar.some((x) => !x.sha)) throw new Error('escolha-nao-separou')
    // Da mais nova para a mais antiga: a de cima sai antes da de baixo.
    const ordem = linhas(await ok(dir, ['rev-list', '--topo-order', base]))
    tirar.sort((a, b) => ordem.indexOf(a.sha) - ordem.indexOf(b.sha))
    const copia = path.join(dir, '.atlas', 'publicar')
    const limpar = async () => { fs.rmSync(copia, { recursive: true, force: true }); await g(dir, ['worktree', 'prune']) }
    await limpar()
    fs.mkdirSync(path.dirname(copia), { recursive: true })
    try {
      await ok(dir, ['worktree', 'add', '--detach', '--force', copia, base])
      const eu = autor()
      for (const x of tirar) {
        const r = await g(copia, [...eu, 'revert', '-m', '1', '--no-commit', x.sha])
        const emConflito = linhas((await g(copia, ['diff', '--name-only', '--diff-filter=U'])).saida)
        const doSistema = emConflito.filter((f) => !docDaObra(f))
        if (doSistema.length || (r.codigo !== 0 && !emConflito.length)) {
          for (const d of dentro) {
            const arqs = shas[d.milestone] ? await arquivosDe(dir, shas[d.milestone]) : new Set()
            if (doSistema.some((f) => arqs.has(f))) throw new Error(`escolha-depende-${x.id}-${d.id}`)
          }
          throw new Error('escolha-nao-separou')
        }
        const mexidos = [...new Set([...linhas((await g(copia, ['-c', 'core.quotepath=off', 'diff', '--name-only', 'HEAD'])).saida), ...emConflito])].filter(docDaObra)
        for (const f of mexidos) {
          if ((await g(copia, ['cat-file', '-e', `HEAD:${f}`])).codigo === 0) await ok(copia, ['checkout', 'HEAD', '--', f])
          else await ok(copia, ['rm', '-qf', '--', f])
        }
        if ((await g(copia, ['diff', '--cached', '--quiet', 'HEAD'])).codigo === 0) await ok(copia, ['reset', '-q', '--hard', 'HEAD']) // só documentos: nada a tirar
        else await ok(copia, [...eu, 'commit', '--no-verify', '-q', '-m', `Atlas: publica sem ${x.id} (fica pronta para depois)`])
      }
      // A combinação é nova: confere se o sistema monta sem as de fora (as peças instaladas são as da obra, pasta acima).
      let temBuild = false
      try { temBuild = typeof JSON.parse(fs.readFileSync(path.join(copia, 'package.json'), 'utf8')).scripts.build === 'string' } catch { temBuild = false }
      if (rodarBuild && temBuild && fs.existsSync(path.join(dir, 'node_modules')) && (await rodarBuild(copia, {})) !== 0) throw new Error('escolha-nao-monta')
      const sha = await ok(copia, ['rev-parse', 'HEAD'])
      await ok(dir, ['branch', '-f', RAMO, sha])
      return { ramo: RAMO, sha }
    } finally { await limpar().catch(() => {}) }
  }
  return { juntadas, montar }
}

module.exports = { criarVersaoEscolhida, RAMO }
