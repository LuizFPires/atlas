'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { lerTexto, itensDoMenu } = require('./area-copia.cjs')
const { permissaoDoSite } = require('./permissoes.cjs')
const area = (t, img = false) => ({ readText: () => t, readImage: () => ({ isEmpty: () => !img }) })

test('"Colar": traz o texto copiado; vazio ou imagem dizem o que há', () => {
  assert.deepEqual(lerTexto(area('FlyV1 fm2_x')), { texto: 'FlyV1 fm2_x' })
  assert.deepEqual(lerTexto(area('  ')), { vazio: 'nada' })
  assert.deepEqual(lerTexto(area('', true)), { vazio: 'imagem' })
  assert.equal(lerTexto(area('a'.repeat(30_000))).texto.length, 20_000)
})
test('botão direito: colar no campo, copiar no texto marcado, nada no resto', () => {
  const f = { canCut: false, canCopy: false, canPaste: true, canSelectAll: true }
  assert.deepEqual(itensDoMenu({ isEditable: true, editFlags: f }).filter((x) => x.enabled).map((x) => x.label), ['Colar', 'Selecionar tudo'])
  assert.deepEqual(itensDoMenu({ selectionText: 'oi', editFlags: { canCopy: true } }, 'en').map((x) => x.label), ['Copy'])
  assert.deepEqual(itensDoMenu({ selectionText: '' }), [])
})
test('site aberto dentro do Atlas: o botão de copiar dele funciona; ler o que está copiado e todo o resto continuam negados', () => {
  assert.equal(permissaoDoSite('clipboard-sanitized-write'), true)
  for (const p of ['clipboard-read', 'media', 'geolocation', 'notifications', 'openExternal', 'midi', '']) assert.equal(permissaoDoSite(p), false, p)
  const main = fs.readFileSync(path.join(__dirname, 'main.cjs'), 'utf8')
  assert.match(main, /setPermissionRequestHandler\(\(_wc, p, ok\) => ok\(permissaoDoSite\(p\)\)\)/)
  assert.match(main, /setPermissionCheckHandler\(\(_wc, p\) => permissaoDoSite\(p\)\)/)
  assert.equal((main.match(/menuDoBotaoDireito\(/g) || []).length, 3, 'definido uma vez e ligado na janela do app e no site')
})
