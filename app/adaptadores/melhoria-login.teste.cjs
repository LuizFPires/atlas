'use strict'
// Caminho 2 aprovado pelo Luiz (07/12/2026): o Atlas acha sozinho as obras com login por link e oferece trocar por código.
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { criarMelhoriaLogin, TEXTO_PEDIDO } = require('./melhoria-login.cjs')

function obra(codigo) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-ml-'))
  fs.mkdirSync(path.join(d, 'src'))
  if (codigo) fs.writeFileSync(path.join(d, 'src', 'entrar.tsx'), codigo)
  return d
}

test('obra com link no e-mail: mostra a melhoria com o pedido já escrito; com código ou sem login: não mostra', () => {
  let t = Date.parse('2026-12-07T23:00:00Z')
  const m = criarMelhoriaLogin({ agora: () => new Date(t) })
  assert.deepEqual(m.estado(obra("supabase.auth.resetPasswordForEmail(email, { redirectTo })")), { mostrar: true, texto: TEXTO_PEDIDO })
  assert.deepEqual(m.estado(obra("supabase.auth.verifyOtp({ email, token, type: 'recovery' })")), { mostrar: false })
  assert.deepEqual(m.estado(obra(null)), { mostrar: false })
})

test('"Agora não" esconde por 7 dias e depois volta a aparecer', () => {
  let t = Date.parse('2026-12-07T23:00:00Z')
  const m = criarMelhoriaLogin({ agora: () => new Date(t) })
  const d = obra("supabase.auth.signInWithOtp({ email, options: { emailRedirectTo } })")
  m.dispensar(d)
  assert.equal(m.estado(d).mostrar, false)
  t += 7 * 86_400_000 + 1
  assert.equal(m.estado(d).mostrar, true)
})

test('o pedido já escrito diz o problema e o conserto em português simples', () => {
  assert.match(TEXTO_PEDIDO, /código de 6 números/)
  assert.match(TEXTO_PEDIDO, /esqueci a senha/i)
  assert.ok(TEXTO_PEDIDO.length < 600)
})
