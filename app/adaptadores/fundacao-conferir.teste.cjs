'use strict'
// Conferência da fundação por código, sem IA (Luiz, 06/12/2026, revisão do agente implementador): instala as peças, monta e testa.
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { conferir, linhaDoResultado } = require('../../.claude/hooks/fundacao.cjs')
const { gravarFundacao } = require('./fundacao.cjs')

const obra = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'fund-conf-')); gravarFundacao(d, { nome: 'Loja' }); return d }
const registro = (d) => JSON.parse(fs.readFileSync(path.join(d, '.atlas', 'fundacao.json'), 'utf8'))

test('obra sem fundação (ou já conferida): não roda nada', () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'fund-conf-'))
  const feitos = []
  assert.deepEqual(conferir(d, { rodar: (...a) => { feitos.push(a); return { ok: true, saida: '' } } }), { estado: 'nada' })
  assert.equal(feitos.length, 0)
})

test('instala, monta e testa, nessa ordem; passou tudo: marca conferida e diz o que guardar no git', () => {
  const d = obra()
  const feitos = []
  const r = conferir(d, { rodar: (cmd, args) => { feitos.push([cmd, ...args].join(' ')); if (args[0] === 'install') fs.writeFileSync(path.join(d, 'package-lock.json'), '{}\n'); return { ok: true, saida: '' } } })
  assert.deepEqual(feitos, ['npm install --no-audit --no-fund', 'npm run build', 'npm test'])
  assert.equal(r.estado, 'pronta')
  assert.ok(r.arquivos.includes('package.json') && r.arquivos.includes('package-lock.json') && r.arquivos.includes('.github/workflows/ci.yml'))
  assert.ok(!r.arquivos.some((a) => a.startsWith('.atlas')))
  assert.equal(registro(d).conferida, true)
  assert.deepEqual(conferir(d, { rodar: () => { throw new Error('não era para rodar de novo') } }), { estado: 'nada' })
})

test('falhou num passo: para ali, guarda o fim da saída e não tenta de novo sozinha', () => {
  const d = obra()
  const feitos = []
  const r = conferir(d, { rodar: (cmd, args) => { feitos.push(args.join(' ')); return args[1] === 'build' ? { ok: false, saida: 'x\n'.repeat(200) + 'error TS2304: Cannot find name' } : { ok: true, saida: '' } } })
  assert.deepEqual(feitos, ['install --no-audit --no-fund', 'run build'])
  assert.equal(r.estado, 'falhou')
  assert.equal(r.passo, 'montar')
  assert.match(r.saida, /TS2304/)
  assert.ok(r.saida.length <= 1500)
  assert.equal(registro(d).conferida, 'falhou')
  assert.deepEqual(conferir(d, { rodar: () => { throw new Error('não era para rodar de novo') } }), { estado: 'nada' })
})

test('registro estragado ou de fora da obra (link): nada a fazer, sem erro', () => {
  const d = obra()
  fs.writeFileSync(path.join(d, '.atlas', 'fundacao.json'), '{quebrado')
  assert.deepEqual(conferir(d, { rodar: () => { throw new Error('não') } }), { estado: 'nada' })
})

test('a resposta para a linha é uma linha só, em português simples, com o próximo passo', () => {
  assert.match(linhaDoResultado({ estado: 'nada' }), /^fundacao: nada a fazer/)
  const p = linhaDoResultado({ estado: 'pronta', arquivos: ['package.json', 'src/App.tsx'] })
  assert.match(p, /^fundacao: pronta/)
  assert.match(p, /git add package\.json src\/App\.tsx/)
  const f = linhaDoResultado({ estado: 'falhou', passo: 'testar', saida: 'FAIL src/App.test.tsx' })
  assert.match(f, /^fundacao: falhou ao testar/)
  assert.match(f, /FAIL src\/App\.test\.tsx/)
})
