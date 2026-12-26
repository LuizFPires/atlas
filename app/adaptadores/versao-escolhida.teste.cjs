// Publicar só as mudanças escolhidas, com git de verdade (Luiz, 26/12/2026 11h24: "Seria importante poder publicar uma a uma").
// node --test app/adaptadores/versao-escolhida.teste.cjs
'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { spawnSync } = require('node:child_process')
const { criarPosObra } = require('./posobra.cjs')
const ID = ['-c', 'user.name=Teste', '-c', 'user.email=t@t.t', '-c', 'commit.gpgsign=false']
const git = async (args, { cwd }) => { const r = spawnSync('git', args, { cwd, encoding: 'utf8' }); return { codigo: r.status, saida: `${r.stdout || ''}${r.stderr || ''}` } }
const sh = (cwd, ...a) => { const r = spawnSync('git', [...ID, ...a], { cwd, encoding: 'utf8' }); if (r.status !== 0) throw new Error(`${a.join(' ')}: ${r.stderr}`); return r.stdout.trim() }
const por = (cwd, rel, t) => { fs.mkdirSync(path.dirname(path.join(cwd, rel)), { recursive: true }); fs.writeFileSync(path.join(cwd, rel), t) }

/** p001 (M2) mexe em a.txt; p002 (M3) em b.txt; p003 (M4) mexe DE NOVO na linha que p001 criou. Todas mexem no PLAN.md. */
function montar({ no = null, build = async () => 0 } = {}) {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-esc-')); const cwd = path.join(raiz, 'obra'); fs.mkdirSync(cwd)
  sh(cwd, 'init', '-q', '-b', 'main')
  por(cwd, 'PLAN.md', 'plano 1\n'); por(cwd, '.gitignore', '.atlas/\nposobra/\nnode_modules/\n'); por(cwd, 'package.json', '{"scripts":{"build":"x"}}')
  sh(cwd, 'add', '-A'); sh(cwd, 'commit', '-qm', 'base')
  const merge = (m, id, arqs) => {
    sh(cwd, 'checkout', '-qb', `feat/m${m}-x`)
    for (const [k, v] of Object.entries({ ...arqs, 'PLAN.md': `plano ${m}\n` })) por(cwd, k, v)
    sh(cwd, 'add', '-A'); sh(cwd, 'commit', '-qm', `feat(m${m})`); sh(cwd, 'checkout', '-q', 'main')
    sh(cwd, 'merge', '-q', '--no-ff', `feat/m${m}-x`, '-m', `Merge pull request #${m}: M${m} — ${id}`)
    return sh(cwd, 'rev-parse', 'HEAD')
  }
  const s1 = merge(2, 'p001', { 'a.txt': 'um\n' }); merge(3, 'p002', { 'b.txt': 'dois\n' }); merge(4, 'p003', { 'a.txt': 'um e meio\n' })
  por(cwd, 'node_modules/x', '')
  const h = (id, milestone) => ({ id, nome: id, criadoEm: '2026-12-20T10:00:00.000Z', prontoEm: '2026-12-26T00:40:00.000Z', minutos: 20, status: 'para-conferir', milestone })
  por(cwd, 'posobra/historico.json', JSON.stringify({ versao: 1, pedidos: [h('p001', 2), h('p002', 3), h('p003', 4)] }))
  por(cwd, '.atlas/no-ar.json', JSON.stringify({ nome: 'x', endereco: 'https://x.vercel.app', quando: '2026-12-25T19:00:00.000Z', ...(no ? { commit: no === 's1' ? s1 : no } : {}) }))
  const visto = { n: 0 }; let fase = 'parado'
  const noAr = { estado: () => ({ fase }), iniciar: async (_p, nome, o) => { Object.assign(visto, { n: visto.n + 1, nome, o, branch: sh(cwd, 'rev-parse', '--abbrev-ref', 'HEAD'), a: fs.existsSync(path.join(cwd, 'a.txt')) && fs.readFileSync(path.join(cwd, 'a.txt'), 'utf8'), b: fs.existsSync(path.join(cwd, 'b.txt')), plan: fs.readFileSync(path.join(cwd, 'PLAN.md'), 'utf8') }); fase = 'rodando' } }
  const builds = []
  const p = criarPosObra({ raiz, disparo: {}, construcao: { linha: { rodando: () => false, parar() {}, religar() {}, ultimoFim: () => null } }, licenca: {}, git, noAr, rodarBuild: async (d, env) => { builds.push(d); return build(d, env) }, esperar: () => new Promise((r) => setTimeout(r, 1)), agora: () => new Date('2026-12-26T14:00:00Z') })
  const st = async () => Object.fromEntries((await p.historico('obra')).map((x) => [x.id, x.status]))
  return { cwd, p, visto, builds, st, terminar: () => { fase = 'noar' }, main: () => sh(cwd, 'rev-parse', 'main') }
}
const ate = async (f) => { for (let i = 0; i < 500 && !f(); i++) await new Promise((r) => setTimeout(r, 4)) }

test('o que já está dentro da versão publicada aparece como no ar, mesmo que a obra só tenha parado depois', async () => {
  const m = montar({ no: 's1' })
  assert.deepEqual(await m.st(), { p001: 'no-ar', p002: 'para-conferir', p003: 'para-conferir' })
})
test('publicar só uma: vai para o ar a versão pronta sem as outras; a main não muda e a obra volta para ela', async () => {
  const m = montar({ no: 's1' })
  const antes = m.main()
  await m.p.publicarAgora('obra', 'x', ['p003'])
  assert.equal(m.visto.branch, 'atlas/publicar'); assert.equal(m.visto.a, 'um e meio\n'); assert.equal(m.visto.b, false)
  assert.equal(m.visto.plan, 'plano 4\n', 'o plano da obra não volta no tempo')
  assert.deepEqual(m.visto.o, { fora: ['p002'] }); assert.equal(m.builds.length, 1)
  m.terminar(); await ate(() => sh(m.cwd, 'rev-parse', '--abbrev-ref', 'HEAD') === 'main')
  assert.equal(sh(m.cwd, 'rev-parse', '--abbrev-ref', 'HEAD'), 'main'); assert.equal(m.main(), antes); assert.ok(fs.existsSync(path.join(m.cwd, 'b.txt')))
  assert.equal(sh(m.cwd, 'worktree', 'list').split('\n').length, 1)
})
test('a que ficou de fora continua esperando, mesmo a versão publicada tendo a main no histórico', async () => {
  const m = montar({ no: 's1' })
  por(m.cwd, '.atlas/no-ar.json', JSON.stringify({ nome: 'x', endereco: 'https://x.vercel.app', quando: '2026-12-26T15:00:00.000Z', commit: m.main(), fora: ['p002'] }))
  assert.deepEqual(await m.st(), { p001: 'no-ar', p002: 'para-conferir', p003: 'no-ar' })
})
test('uma depende da outra: diz qual precisa ir junto e não mexe em nada', async () => {
  const m = montar({ no: 'nenhum' })
  await assert.rejects(m.p.publicarAgora('obra', 'x', ['p003', 'p002']), /^Error: escolha-depende-p001-p003$/)
  assert.equal(m.visto.n, 0); assert.equal(sh(m.cwd, 'rev-parse', '--abbrev-ref', 'HEAD'), 'main'); assert.equal(sh(m.cwd, 'status', '--porcelain', '--untracked-files=no'), '')
  assert.ok(!fs.existsSync(path.join(m.cwd, '.atlas', 'pausa-publicar.json')))
})
test('sem as outras o sistema não monta: não publica', async () => {
  const m = montar({ no: 's1', build: async () => 1 })
  await assert.rejects(m.p.publicarAgora('obra', 'x', ['p003']), /escolha-nao-monta/)
  assert.equal(m.visto.n, 0)
})
test('todas escolhidas: publica a main, como sempre; nenhuma: recusa; id de outra coisa é ignorado', async () => {
  const m = montar({ no: 's1' })
  await assert.rejects(m.p.publicarAgora('obra', 'x', []), /nada-escolhido/)
  await assert.rejects(m.p.publicarAgora('obra', 'x', ['../x']), /nada-escolhido/)
  await m.p.publicarAgora('obra', 'x', ['p002', 'p003'])
  assert.equal(m.visto.branch, 'main'); assert.deepEqual(m.visto.o, { fora: [] }); assert.equal(m.builds.length, 0)
})
