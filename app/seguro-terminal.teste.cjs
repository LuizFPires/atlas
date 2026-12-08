// 08/12/2026 (notebook do Luiz): `claude setup-token` só desenha a tela (e a chave) num terminal de verdade. Sem terminal ele não
// mostra nada e o Atlas ficava em "Esperando você no navegador". executarClaudeNoTerminal roda o CLI num terminal invisível.
'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { executarClaudeNoTerminal } = require('./seguro.cjs')

const TOKEN = 'sk-ant-oat01-' + 'Ab9_-'.repeat(20) + 'ZZ'

function ptyFalso(roteiro) {
  const chamadas = []
  return {
    chamadas,
    spawn(cmd, args, o) {
      chamadas.push({ cmd, args, o })
      let onData = () => {}, onExit = () => {}
      const p = { mortos: 0, onData: (f) => { onData = f; return { dispose() {} } }, onExit: (f) => { onExit = f; return { dispose() {} } }, kill() { p.mortos++; setTimeout(() => onExit({ exitCode: 1 }), 0) } }
      setTimeout(() => roteiro({ escrever: (s) => onData(s), sair: (c) => onExit({ exitCode: c }) }), 0)
      return p
    },
  }
}
const resolvido = { cmd: 'claude.exe', prefixo: [], env: { PATH: 'x' } }

test('terminal invisível: largo (sem quebrar a chave), sem shell, com o mesmo programa e ambiente do Claude', async () => {
  const pty = ptyFalso(({ escrever, sair }) => { escrever('ola'); sair(0) })
  const r = await executarClaudeNoTerminal(['setup-token'], { resolvido, pty, timeoutMs: 2000 })
  assert.equal(r.codigo, 0)
  assert.equal(r.saida, 'ola')
  const c = pty.chamadas[0]
  assert.equal(c.cmd, 'claude.exe')
  assert.deepEqual(c.args, ['setup-token'])
  assert.ok(c.o.cols >= 300)
  assert.deepEqual(c.o.env, { PATH: 'x' })
})

test('a chave apareceu e o programa ficou parado: espera um instante (pode vir em pedaços) e encerra com tudo o que leu', async () => {
  const pty = ptyFalso(({ escrever }) => { escrever(`\x1b[2K Your OAuth token:\r\n\r\n${TOKEN.slice(0, 50)}`); setTimeout(() => escrever(`${TOKEN.slice(50)}\r\n\r\nStore this token securely.`), 20) })
  const r = await executarClaudeNoTerminal(['setup-token'], { resolvido, pty, timeoutMs: 5000, esperaMs: 100, pronto: (s) => s.includes(TOKEN.slice(0, 30)) })
  assert.equal(r.parado, true)
  assert.ok(r.saida.includes(TOKEN))
})

test('sem o terminal invisível (módulo ausente): cai no jeito antigo, sem quebrar', async () => {
  const r = await executarClaudeNoTerminal([], { resolvido: { cmd: process.execPath, prefixo: ['-e', "process.stdout.write('v1')"], env: process.env }, pty: null, timeoutMs: 10_000 })
  assert.equal(r.saida, 'v1')
})

test('demorou demais: encerra e avisa claude-timeout', async () => {
  const pty = ptyFalso(() => {})
  await assert.rejects(executarClaudeNoTerminal(['setup-token'], { resolvido, pty, timeoutMs: 50 }), /claude-timeout/)
})

// O terminal de verdade (Windows e Mac) é conferido por scripts/conferir-pty.cjs no instalador do GitHub (nunca trava o teste).
