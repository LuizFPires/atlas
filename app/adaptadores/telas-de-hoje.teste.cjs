// node --test app/adaptadores/telas-de-hoje.teste.cjs
'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { spawnSync } = require('node:child_process')
const { criarTelasDeHoje, sessaoDaAmostra } = require('./telas-de-hoje.cjs')

const git = async (args, { cwd }) => { const r = spawnSync('git', args, { cwd, encoding: 'utf8' }); return { codigo: r.status, saida: r.stdout } }
function obra({ amostra = true, noAr = null } = {}) {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-fotos-'))
  const dir = path.join(raiz, 'fio')
  const por = (rel, t) => { fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true }); fs.writeFileSync(path.join(dir, rel), t) }
  por('.gitignore', '.atlas/\nnode_modules/\ndist/\n'); por('package.json', '{"scripts":{"build":"vite build"}}')
  if (amostra) { por('src/lib/amostra.ts', 'x'); por('src/lib/supabase.ts', 'VITE_ATLAS_AMOSTRA') }
  por('src/App.tsx', 'PRONTA'); por('src/App.test.tsx', 'teste')
  const g = (...a) => { const r = spawnSync('git', ['-c', 'user.name=a', '-c', 'user.email=a@a', ...a], { cwd: dir, encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); return r.stdout.trim() }
  g('init', '-q', '-b', 'main'); g('add', '-A'); g('commit', '-qm', 'pronta')
  if (noAr) por('.atlas/no-ar.json', JSON.stringify({ endereco: noAr }))
  const ev = { builds: [], servidas: [], fechou: 0 }
  const rodarBuild = async (d, env) => { ev.builds.push({ app: fs.readFileSync(path.join(d, 'src/App.tsx'), 'utf8'), teste: fs.existsSync(path.join(d, 'src/App.test.tsx')), env }); fs.mkdirSync(path.join(d, 'dist')); fs.writeFileSync(path.join(d, 'dist/index.html'), 'ok'); return 0 }
  const servirPasta = async (d) => { ev.servidas.push(d); return { url: 'http://127.0.0.1:5000', sv: { close: () => ev.fechou++ } } }
  return { raiz, dir, por, g, ev, t: criarTelasDeHoje({ raiz, git, rodarBuild, servirPasta }), deps: { raiz, git, rodarBuild, servirPasta } }
}

test('fotografa a versão PRONTA (a main), com os registros de exemplo, mesmo com a obra no meio de outra mudança', async () => {
  const o = obra({ noAr: 'https://fio.vercel.app' })
  o.g('checkout', '-q', '-b', 'feat/m2-x'); o.por('src/App.tsx', 'PELA METADE')
  const l = await o.t.abrir('fio')
  assert.equal(l.amostra, true); assert.equal(l.url, 'http://127.0.0.1:5000/')
  assert.deepEqual(o.ev.builds, [{ app: 'PRONTA', teste: false, env: { VITE_ATLAS_AMOSTRA: '1' } }])
  // Nada muda na obra, e a cópia do código não fica para trás.
  assert.equal(fs.readFileSync(path.join(o.dir, 'src/App.tsx'), 'utf8'), 'PELA METADE')
  assert.equal(o.g('rev-parse', '--abbrev-ref', 'HEAD'), 'feat/m2-x')
  assert.ok(!fs.existsSync(path.join(o.dir, '.atlas/fotos/codigo')))
  assert.equal(o.g('worktree', 'list').split('\n').length, 1)
  l.fechar(); assert.equal(o.ev.fechou, 1)
})

test('mesma versão: não monta de novo; versão nova: monta e tira a velha', async () => {
  const o = obra()
  await o.t.abrir('fio'); await o.t.abrir('fio')
  assert.equal(o.ev.builds.length, 1)
  o.por('src/App.tsx', 'NOVA'); o.g('add', '-A'); o.g('commit', '-qm', 'nova')
  await o.t.abrir('fio')
  assert.equal(o.ev.builds[1].app, 'NOVA')
  assert.equal(fs.readdirSync(path.join(o.dir, '.atlas/fotos')).length, 1)
})

test('não montou, ou obra sem registros de exemplo: usa o endereço no ar; sem endereço, null', async () => {
  const quebrada = obra({ noAr: 'https://fio.vercel.app' })
  const t = criarTelasDeHoje({ ...quebrada.deps, rodarBuild: async () => 1 })
  assert.deepEqual([(await t.abrir('fio')).url, (await t.abrir('fio')).amostra], ['https://fio.vercel.app/', false])
  assert.equal((await obra({ amostra: false, noAr: 'https://x.com' }).t.abrir('fio')).url, 'https://x.com/')
  assert.equal(await obra({ amostra: false }).t.abrir('fio'), null)
})

test('a sessão de exemplo é a mesma que a amostra da obra guarda ao entrar', () => {
  const s = JSON.parse(sessaoDaAmostra('Administrador')['atlas-amostra-sessao'])
  assert.equal(s.user.email, 'administrador@amostra.test'); assert.equal(s.user.app_metadata.papel, 'administrador')
  assert.equal(sessaoDaAmostra('a b"'), null)
  const fonte = fs.readFileSync(path.join(__dirname, 'fundacao-pecas', 'amostra.ts'), 'utf8')
  assert.ok(fonte.includes("'atlas-amostra-sessao'") && fonte.includes('`amostra-${papel}`'))
})
