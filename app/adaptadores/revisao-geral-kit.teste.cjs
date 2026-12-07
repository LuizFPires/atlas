// Revisão geral (Luiz, 07/12/2026: "deixa esse botão de revisão geral pronto para todos"). O hook do kit grava o resultado da
// revisão por regra fixa: o que é "consertar" e o que é "melhorar", o que sai da lista e o commit conferido são decididos aqui,
// não pela IA.
const test = require('node:test')
const assert = require('node:assert')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { execFileSync } = require('node:child_process')
const HOOK = path.join(__dirname, '..', '..', '.claude', 'hooks', 'revisao-geral.cjs')
const { classificar, gravar } = require(HOOK)

const obraComGit = () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rg-kit-'))
  execFileSync('git', ['init', '-q'], { cwd: dir })
  fs.writeFileSync(path.join(dir, 'a.txt'), 'x')
  execFileSync('git', ['-c', 'user.email=a@a', '-c', 'user.name=a', 'add', '.'], { cwd: dir })
  execFileSync('git', ['-c', 'user.email=a@a', '-c', 'user.name=a', 'commit', '-qm', 'x'], { cwd: dir })
  return dir
}
const A = (quem, gravidade, titulo = 'Achado') => ({ quem, gravidade, titulo, explica: 'Explicação simples.' })

test('consertar = alto de qualquer especialista, ou médio de segurança; o resto que fica é melhorar', () => {
  const r = classificar([A('qa', 'alto'), A('seguranca', 'medio'), A('qa', 'medio'), A('desempenho', 'aparencia'), A('fiscal', 'alto')])
  assert.deepStrictEqual(r.map((x) => x.classe), ['consertar', 'consertar', 'consertar', 'melhorar', 'melhorar'])
})

test('achado baixo não entra na lista (a revisão não pode virar uma lista sem fim)', () => {
  const r = classificar([A('qa', 'baixo'), A('seguranca', 'baixo'), A('desempenho', 'medio')])
  assert.deepStrictEqual(r.map((x) => x.quem), ['desempenho'])
})

test('no máximo 12 achados, os de consertar primeiro', () => {
  const muitos = [...Array.from({ length: 10 }, () => A('qa', 'medio')), ...Array.from({ length: 5 }, () => A('seguranca', 'alto'))]
  const r = classificar(muitos)
  assert.strictEqual(r.length, 12)
  assert.deepStrictEqual(r.slice(0, 5).map((x) => x.classe), Array(5).fill('consertar'))
})

test('achado sem título, de especialista desconhecido ou com gravidade inventada é descartado; textos longos são cortados', () => {
  const r = classificar([{ quem: 'hacker', gravidade: 'alto', titulo: 'x' }, { quem: 'qa', gravidade: 'urgente', titulo: 'y' }, { quem: 'qa', gravidade: 'alto', titulo: '' }, { quem: 'qa', gravidade: 'alto', titulo: 'T'.repeat(300), explica: 'E'.repeat(900) }])
  assert.strictEqual(r.length, 1)
  assert.ok(r[0].titulo.length <= 90 && r[0].explica.length <= 240)
})

test('gravar: escreve .atlas/revisao-geral/resultado.json com o commit conferido (lido do git, não da IA) e responde uma linha', () => {
  const dir = obraComGit()
  const head = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: dir, encoding: 'utf8' }).trim()
  const linha = gravar(dir, { achados: [A('seguranca', 'alto', 'Vendedora vê vendas de outra'), A('qa', 'medio', 'Botão some no celular')], certo: ['Entrar e sair', 'Cadastro de produtos'] }, { agora: () => new Date('2026-12-07T10:00:00Z') })
  assert.match(linha, /^revisão geral gravada: 1 para consertar, 1 para melhorar$/)
  const j = JSON.parse(fs.readFileSync(path.join(dir, '.atlas', 'revisao-geral', 'resultado.json'), 'utf8'))
  assert.strictEqual(j.versao, 1)
  assert.strictEqual(j.commit, head)
  assert.strictEqual(j.em, '2026-12-07T10:00:00.000Z')
  assert.deepStrictEqual(j.achados.map((x) => [x.id, x.classe]), [['r1', 'consertar'], ['r2', 'melhorar']])
  assert.deepStrictEqual(j.certo, ['Entrar e sair', 'Cadastro de produtos'])
})

test('gravar pela linha de comando: --json com a lista, um comando só (a obra libera)', () => {
  const dir = obraComGit()
  const out = execFileSync(process.execPath, [HOOK, 'gravar', '--json', JSON.stringify({ achados: [], certo: ['Tudo conferido'] })], { cwd: dir, encoding: 'utf8', env: { ...process.env, CLAUDE_PROJECT_DIR: dir } })
  assert.match(out, /revisão geral gravada: 0 para consertar, 0 para melhorar/)
  assert.ok(fs.existsSync(path.join(dir, '.atlas', 'revisao-geral', 'resultado.json')))
})

test('gravar com JSON quebrado não grava nada e diz como usar', () => {
  const dir = obraComGit()
  let saida = ''
  try { execFileSync(process.execPath, [HOOK, 'gravar', '--json', '{quebrado'], { cwd: dir, encoding: 'utf8', env: { ...process.env, CLAUDE_PROJECT_DIR: dir } }) } catch (e) { saida = String(e.stdout) }
  assert.match(saida, /--json precisa ser/)
  assert.ok(!fs.existsSync(path.join(dir, '.atlas', 'revisao-geral', 'resultado.json')))
})
