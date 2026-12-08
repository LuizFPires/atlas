// 08/12/2026 (notebook do Luiz): `claude setup-token` sem terminal mostra a chave e fica parado. executarClaude com `pronto`
// encerra o programa assim que a saída já tem o que precisa, sem esperar ele sair sozinho.
'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { executarClaude } = require('./seguro.cjs')

test('executarClaude: com `pronto`, encerra o programa parado e devolve a saída lida', async () => {
  const script = "process.stdout.write('chave: X\\n\\nPress Enter'); setInterval(() => {}, 1000)"
  const resolvido = { cmd: process.execPath, prefixo: ['-e', script], env: process.env }
  const t0 = Date.now()
  const r = await executarClaude([], { resolvido, timeoutMs: 20_000, pronto: (s) => s.includes('Press Enter') })
  assert.equal(r.parado, true)
  assert.match(r.saida, /chave: X/)
  assert.ok(Date.now() - t0 < 10_000)
})
