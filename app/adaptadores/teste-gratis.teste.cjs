const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { criarMarcaTeste } = require('./teste-gratis.cjs')

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'teste-gratis-'))

test('marca do teste grátis: começa falsa (na dúvida, o Atlas inteiro) e só vira verdade com true de verdade', () => {
  const m = criarMarcaTeste({ arquivo: path.join(tmp(), 'teste-gratis.json') })
  assert.equal(m.agora(), false)
  for (const v of ['true', 1, {}, null, undefined]) { m.definir(v); assert.equal(m.agora(), false, String(v)) }
  m.definir(true)
  assert.equal(m.agora(), true)
  m.definir(false)
  assert.equal(m.agora(), false)
})

test('marca do teste grátis: lembrada entre aberturas do Atlas (a obra em segundo plano não espera a tela)', () => {
  const arquivo = path.join(tmp(), 'teste-gratis.json')
  criarMarcaTeste({ arquivo }).definir(true)
  assert.equal(criarMarcaTeste({ arquivo }).agora(), true)
  criarMarcaTeste({ arquivo }).definir(false)
  assert.equal(criarMarcaTeste({ arquivo }).agora(), false)
  fs.writeFileSync(arquivo, '{torto')
  assert.equal(criarMarcaTeste({ arquivo }).agora(), false, 'arquivo torto = Atlas inteiro')
})
