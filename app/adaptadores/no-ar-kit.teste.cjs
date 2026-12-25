// node --test app/adaptadores/no-ar-kit.teste.cjs — .claude/hooks/no-ar.cjs (Luiz, 25/12/2026 17h04, FIO): o Atlas pediu ao dono
// "toque em Colocar no ar" com o sistema JÁ no ar na versão de agora. Antes de pedir isso, a obra confere com este comando.
'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { execFileSync } = require('node:child_process')

const HOOK = path.join(__dirname, '..', '..', '.claude', 'hooks', 'no-ar.cjs')
const git = (cwd, ...a) => execFileSync('git', a, { cwd, env: { ...process.env, GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t' } }).toString().trim()
function obra() {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-noar-'))
  git(d, 'init', '-q', '-b', 'main'); fs.writeFileSync(path.join(d, 'a.txt'), '1'); git(d, 'add', '.'); git(d, 'commit', '-qm', 'um')
  fs.mkdirSync(path.join(d, '.atlas'))
  return d
}
const rodar = (d) => { try { return { out: execFileSync(process.execPath, [HOOK], { cwd: d, env: { ...process.env, CLAUDE_PROJECT_DIR: d } }).toString(), codigo: 0 } } catch (e) { return { out: String(e.stdout), codigo: e.status } } }

test('no ar com a versão de agora: diz que NÃO precisa Colocar no ar (código 0)', () => {
  const d = obra()
  fs.writeFileSync(path.join(d, '.atlas', 'no-ar.json'), JSON.stringify({ endereco: 'https://meu-fio.vercel.app', quando: '2026-12-25T19:19:33.828Z', commit: git(d, 'rev-parse', 'HEAD') }))
  const r = rodar(d)
  assert.equal(r.codigo, 0)
  assert.match(r.out, /já está no ar com a versão de agora/)
  assert.match(r.out, /Não peça "Colocar no ar"/)
})

test('main mais nova que a versão no ar: diz que precisa Colocar no ar (código 10)', () => {
  const d = obra()
  fs.writeFileSync(path.join(d, '.atlas', 'no-ar.json'), JSON.stringify({ endereco: 'https://meu-fio.vercel.app', quando: '2026-12-25T19:19:33.828Z', commit: git(d, 'rev-parse', 'HEAD') }))
  fs.writeFileSync(path.join(d, 'a.txt'), '2'); git(d, 'commit', '-qam', 'dois')
  const r = rodar(d)
  assert.equal(r.codigo, 10)
  assert.match(r.out, /versão nova que ainda não está no ar/)
})

test('nunca foi ao ar: diz isso (código 20)', () => {
  const r = rodar(obra())
  assert.equal(r.codigo, 20)
  assert.match(r.out, /ainda não está no ar/)
})

// O livro de ocorrências recusa pedir ao dono "Colocar no ar" com o sistema já no ar na versão de agora (regra fixa no código).
test('ocorrências: "Colocar no ar" com a versão de agora já no ar é recusado, com a explicação', () => {
  const d = obra()
  fs.mkdirSync(path.join(d, 'docs')); fs.writeFileSync(path.join(d, 'docs', 'ocorrencias.json'), JSON.stringify({ proximo_id: 1, ocorrencias: [] }))
  fs.writeFileSync(path.join(d, '.atlas', 'no-ar.json'), JSON.stringify({ endereco: 'https://meu-fio.vercel.app', quando: '2026-12-25T19:19:33.828Z', commit: git(d, 'rev-parse', 'HEAD') }))
  const OC = path.join(__dirname, '..', '..', '.claude', 'hooks', 'ocorrencias.cjs')
  let erro = ''
  try { execFileSync(process.execPath, [OC, 'abrir', '--servico', 'Vercel', '--motivo', 'versão nova', '--acao', 'testar', '--pessoa', 'Toque em Colocar no ar para publicar a versão nova.', '--destino', 'atlas'], { cwd: d, env: { ...process.env, CLAUDE_PROJECT_DIR: d }, stdio: ['ignore', 'pipe', 'pipe'] }); assert.fail('devia recusar') } catch (e) { erro = String(e.stderr) }
  assert.match(erro, /já está no ar com a versão de agora/)
  assert.equal(JSON.parse(fs.readFileSync(path.join(d, 'docs', 'ocorrencias.json'), 'utf8')).ocorrencias.length, 0)
})

// FIO (25/12/2026 18h41): o único commit depois da publicação foi o livro de ocorrências (docs/). Isso não muda o sistema no ar,
// mas a obra voltou a pedir "Publicar a versão nova". Commit só de documentos não é versão nova.
test('main com commit só de documentos (docs/, .md): continua "já está no ar com a versão de agora"', () => {
  const d = obra()
  fs.writeFileSync(path.join(d, '.atlas', 'no-ar.json'), JSON.stringify({ endereco: 'https://meu-fio.vercel.app', quando: '2026-12-25T19:19:33.828Z', commit: git(d, 'rev-parse', 'HEAD') }))
  fs.mkdirSync(path.join(d, 'docs')); fs.writeFileSync(path.join(d, 'docs', 'ocorrencias.json'), '{}'); fs.writeFileSync(path.join(d, 'PLAN.md'), '# x')
  git(d, 'add', '.'); git(d, 'commit', '-qm', 'chore: livro de ocorrências')
  const r = rodar(d)
  assert.equal(r.codigo, 0)
  assert.match(r.out, /já está no ar com a versão de agora/)
})
