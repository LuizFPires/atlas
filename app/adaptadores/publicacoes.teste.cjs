// Economia garantida na Vercel (Luiz e caso Guilherme, 29/11/2026): só a main publica, a mesma versão não sai duas vezes,
// e perto do limite de 100 por 24 h a linha para de publicar e registra a ocorrência.
'use strict'
const test = require('node:test')
const assert = require('node:assert')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { spawnSync } = require('node:child_process')
const { ehPublicacao, podePublicar, registrar, recado, montarGuarda, TETO } = require('./publicacoes.cjs')
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'pub-'))

test('o que publica e o que não publica na CLI da Vercel', () => {
  for (const a of [[], ['--prod'], ['--prod', '--yes'], ['deploy', '--prod'], ['redeploy', 'x'], ['.'], ['--yes', '--prod']]) assert.equal(ehPublicacao(a), true, a.join(' '))
  for (const a of [['whoami'], ['ls', '--prod'], ['env', 'ls', 'production'], ['link', '--yes'], ['logs', 'x'], ['--version'], ['inspect', 'u'], ['pull']]) assert.equal(ehPublicacao(a), false, a.join(' '))
})

test('ramo de trabalho não publica; a main publica', () => {
  const d = tmp()
  assert.deepEqual(podePublicar(d, { cwd: '/x/ponto', ramo: 'feat/m25-posobra', commit: 'a' }), { ok: false, motivo: 'ramo', ramo: 'feat/m25-posobra' })
  assert.equal(podePublicar(d, { cwd: '/x/ponto', ramo: 'main', commit: 'a' }).ok, true)
  assert.match(recado({ motivo: 'ramo', ramo: 'feat/x' }), /só a versão principal/)
})

test('a mesma versão da mesma obra não publica de novo; outra obra com o mesmo commit publica', () => {
  const d = tmp()
  registrar(d, { cwd: '/x/ponto', commit: 'ce41d42' })
  const r = podePublicar(d, { cwd: '/x/ponto', ramo: 'main', commit: 'ce41d42' })
  assert.equal(r.motivo, 'repetida')
  assert.match(recado(r), /já foi publicada/)
  assert.equal(podePublicar(d, { cwd: '/x/ponto', ramo: 'main', commit: 'novo' }).ok, true)
  assert.equal(podePublicar(d, { cwd: '/x/outra', ramo: 'main', commit: 'ce41d42' }).ok, true)
})

test('perto do limite (90 em 24 h, todas as obras): recusa e diz quando a mais antiga sai da janela', () => {
  const d = tmp()
  const agora = Date.parse('2026-11-29T15:00:00Z')
  for (let i = 0; i < TETO; i++) registrar(d, { cwd: `/x/obra${i % 3}`, commit: `c${i}`, agora: agora - (23 * 60 - i) * 60_000 })
  const r = podePublicar(d, { cwd: '/x/obra9', ramo: 'main', commit: 'novo', agora })
  assert.equal(r.motivo, 'limite')
  assert.equal(r.total, TETO)
  assert.equal(r.liberaEm, new Date(agora - 23 * 60 * 60_000 + 24 * 60 * 60_000).toISOString())
  assert.match(recado(r), /--liberar-em/)
  // 2 h depois, as mais antigas saíram da janela
  assert.equal(podePublicar(d, { cwd: '/x/obra9', ramo: 'main', commit: 'novo', agora: agora + 2 * 60 * 60_000 }).ok, true)
})

test('o guarda de verdade: ramo de trabalho recusa, repetida responde 0 sem chamar a Vercel, comando comum passa direto', (t) => {
  if (process.platform === 'win32') return t.skip('o .cmd é conferido no Windows real')
  if (spawnSync('git', ['--version']).status !== 0) return t.skip('git indisponível')
  const dados = tmp(); const dir = tmp(); const obra = tmp()
  const real = path.join(tmp(), 'vc.js')
  fs.writeFileSync(real, "require('node:fs').appendFileSync(process.env.REGISTRO, process.argv.slice(2).join(' ') + '\\n')")
  const bin = montarGuarda({ dir, dadosApp: dados, real, execPath: process.execPath })
  const reg = path.join(tmp(), 'chamadas.txt'); fs.writeFileSync(reg, '')
  const env = { ...process.env, REGISTRO: reg, PATH: `${bin}${path.delimiter}${process.env.PATH}`, GIT_AUTHOR_NAME: 'a', GIT_AUTHOR_EMAIL: 'a@a', GIT_COMMITTER_NAME: 'a', GIT_COMMITTER_EMAIL: 'a@a' }
  const sh = (c) => spawnSync('sh', ['-c', c], { cwd: obra, env, encoding: 'utf8' })
  sh('git init -q -b main && git commit -q --allow-empty -m x')
  assert.equal(sh('vercel whoami').status, 0)
  assert.equal(sh('vercel --prod --yes').status, 0)
  const outra = sh('vercel --prod --yes')
  assert.equal(outra.status, 0)
  assert.match(outra.stdout, /já foi publicada/)
  sh('git checkout -q -b feat/m2-x && git commit -q --allow-empty -m y')
  const ramo = sh('vercel deploy')
  assert.equal(ramo.status, 1)
  assert.match(ramo.stdout, /só a versão principal/)
  assert.deepEqual(fs.readFileSync(reg, 'utf8').trim().split('\n'), ['whoami', '--prod --yes'])
})
