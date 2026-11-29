// Guilherme, 29/11/2026: a Vercel (plano grátis) bloqueou o deploy porque o commit saía com obra@atlas-ia.app.br.
'use strict'
const test = require('node:test')
const assert = require('node:assert')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { PADRAO, autorDaSaida, autorSalvo, atualizarAutor, garantirAutor } = require('./autor-git.cjs')
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'autor-'))

test('o login do gh vira o autor com o e-mail "sem resposta" do GitHub (reconhecido pela Vercel, sem expor o e-mail pessoal)', () => {
  assert.deepEqual(autorDaSaida('1234567\tguilhermemartins1\n'), { nome: 'guilhermemartins1', email: '1234567+guilhermemartins1@users.noreply.github.com' })
  assert.equal(autorDaSaida('x\ty'), null)
  assert.equal(autorDaSaida('12\tnome com espaço'), null)
  assert.equal(autorDaSaida('12\t-comeca-com-traco'), null)
})

test('atualizar guarda o autor; sem gh logado, fica o autor antigo e a obra segue', async () => {
  const dir = tmp()
  assert.deepEqual(autorSalvo(dir), PADRAO)
  const falha = (_c, _a, _o, cb) => cb(new Error('not logged in'), '')
  assert.equal(await atualizarAutor(dir, 'gh', falha), null)
  assert.deepEqual(autorSalvo(dir), PADRAO)
  let chamado = null
  const ok = (c, a, _o, cb) => { chamado = [c, a]; cb(null, '99\tze-barbeiro\n') }
  await atualizarAutor(dir, '"C:/Program Files/GitHub CLI/gh.exe"', ok)
  assert.equal(chamado[0], 'C:/Program Files/GitHub CLI/gh.exe')
  assert.deepEqual(chamado[1].slice(0, 2), ['api', 'user'])
  assert.deepEqual(autorSalvo(dir), { nome: 'ze-barbeiro', email: '99+ze-barbeiro@users.noreply.github.com' })
})

test('arquivo guardado adulterado não vira autor (só login e e-mail do GitHub)', () => {
  const dir = tmp()
  fs.writeFileSync(path.join(dir, 'autor-git.json'), JSON.stringify({ nome: 'x\n[core]', email: 'a@b.com' }))
  assert.deepEqual(autorSalvo(dir), PADRAO)
})

test('garantir: sem autor guardado pergunta ao gh na hora uma vez; com autor guardado, não pergunta', () => {
  const dir = tmp()
  let vezes = 0
  const exec = () => { vezes++; return '7\tana\n' }
  assert.equal(garantirAutor(dir, 'gh', exec).nome, 'ana')
  assert.equal(garantirAutor(dir, 'gh', exec).nome, 'ana')
  assert.equal(vezes, 1)
})

test('os commits da linha saem com o autor guardado (git isolado)', (t) => {
  const { spawnSync } = require('node:child_process')
  if (spawnSync('git', ['--version']).status !== 0) return t.skip('git indisponível')
  const { envGitIsolado } = require('./construcao.cjs')
  const dados = tmp(); const repo = tmp()
  fs.writeFileSync(path.join(dados, 'autor-git.json'), JSON.stringify({ nome: 'ana', email: '7+ana@users.noreply.github.com' }))
  const env = { ...process.env, ...envGitIsolado(dados) }
  spawnSync('git', ['init', '-q'], { cwd: repo, env })
  const ler = (k) => spawnSync('git', ['config', '--get', k], { cwd: repo, env, encoding: 'utf8' }).stdout.trim()
  assert.equal(ler('user.name'), 'ana')
  assert.equal(ler('user.email'), '7+ana@users.noreply.github.com')
})
