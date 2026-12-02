// Onde o Atlas procura o Claude Code no Windows (Luiz, 02/12/2026: primeiro uso parou em "Não consegui abrir o Claude agora").
// O instalador põe o Claude Code numa pasta que pode ainda não estar no PATH do Atlas que acabou de abrir.
'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { pastasDoClaudeWindows } = require('./seguro.cjs')

test('procura também nas pastas onde o Claude Code costuma ficar, mesmo fora do PATH', () => {
  const env = { PATH: 'C:\\Windows', APPDATA: 'C:\\Users\\ze\\AppData\\Roaming', USERPROFILE: 'C:\\Users\\ze', ProgramFiles: 'C:\\Program Files', LOCALAPPDATA: 'C:\\Users\\ze\\AppData\\Local' }
  const p = pastasDoClaudeWindows(env)
  assert.equal(p[0], 'C:\\Windows', 'o PATH vem primeiro')
  for (const d of ['C:\\Users\\ze\\AppData\\Roaming\\npm', 'C:\\Users\\ze\\.local\\bin', 'C:\\Program Files\\nodejs']) assert.ok(p.includes(d), d)
  assert.equal(new Set(p).size, p.length, 'sem repetir')
})

test('sem variáveis de ambiente: só o PATH, sem pasta relativa', () => {
  assert.deepEqual(pastasDoClaudeWindows({ PATH: 'C:\\x;relativa' }), ['C:\\x'])
})
