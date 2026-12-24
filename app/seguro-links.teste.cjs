// Luiz (24/12/2026 19h41, FIO): "Abrir a Z-API" no passo a passo não abria nada. O link sai da lista fixa links-do-passo.ts,
// mas a janela do Atlas só deixa abrir os sites da lista de saída (linkParaFora). Toda entrada da lista fixa tem que abrir.
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { linkParaFora } = require('./seguro-puro.cjs')

test('todo link do passo a passo (links-do-passo.ts) abre no navegador', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'src', 'app', 'links-do-passo.ts'), 'utf8')
  const hrefs = [...src.matchAll(/href: '([^']+)'/g)].map((m) => m[1])
  assert.ok(hrefs.length >= 8)
  for (const h of hrefs) assert.ok(linkParaFora(h), `não abre: ${h}`)
})

test('site fora da lista continua bloqueado', () => {
  assert.equal(linkParaFora('https://z-api.io.golpe.com'), null)
  assert.equal(linkParaFora('http://app.z-api.io'), null)
})
