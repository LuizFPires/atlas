// Confere, num computador de verdade (instalador do GitHub, Windows e Mac), que o terminal invisível do Atlas funciona: o
// programa filho se vê num terminal (isTTY) e a saída chega. Mostra cada pedaço que chegou, com o tempo, para o log contar o que
// aconteceu. Nunca trava: em 40 s encerra sozinho com erro. Uso: node scripts/conferir-pty.cjs
'use strict'
const { executarClaudeNoTerminal } = require('../app/seguro.cjs')
const { tokenDaSaida } = require('../app/adaptadores/nuvem.cjs')

const TOKEN = 'sk-ant-oat01-' + 'Ab9_-'.repeat(20) + 'ZZ'
const t0 = Date.now()
setTimeout(() => { console.log(`TRAVOU: passou de 40 s (${process.platform})`); process.exit(2) }, 40_000).unref()

async function main() {
  let pty
  try { pty = require('node-pty') } catch (e) { console.log('node-pty não carregou:', e && e.message); process.exit(1) }
  const espiao = { spawn: (...a) => { const p = pty.spawn(...a); p.onData((d) => console.log(`+${Date.now() - t0}ms dado: ${JSON.stringify(d).slice(0, 300)}`)); p.onExit((x) => console.log(`+${Date.now() - t0}ms saiu: ${JSON.stringify(x)}`)); return p } }
  // Como o setup-token: mostra a chave e fica parado esperando tecla.
  const script = `process.stdout.write(process.stdout.isTTY ? 'TERMINAL-OK\\r\\n\\r\\n${TOKEN}\\r\\n\\r\\nStore this token.' : 'SEM-TERMINAL'); setInterval(() => {}, 1000)`
  const r = await executarClaudeNoTerminal([], { resolvido: { cmd: process.execPath, prefixo: ['-e', script], env: process.env }, timeoutMs: 30_000, pty: espiao, pronto: (s) => !!tokenDaSaida(s) })
  const ok = /TERMINAL-OK/.test(r.saida) && tokenDaSaida(r.saida) === TOKEN && r.parado === true
  console.log(`+${Date.now() - t0}ms resultado: ${ok ? 'OK' : 'FALHOU'} parado=${r.parado} codigo=${r.codigo}`)
  process.exit(ok ? 0 : 1)
}
main().catch((e) => { console.log(`+${Date.now() - t0}ms erro: ${e && e.message}`); process.exit(1) })
