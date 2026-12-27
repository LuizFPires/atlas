'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs'); const os = require('node:os'); const path = require('node:path')
const { criarObjetivo } = require('./objetivo.cjs')
function obra() {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-obj-')); fs.mkdirSync(path.join(raiz, 'fio', '.atlas'), { recursive: true })
  let t = Date.parse('2026-12-27T07:00:00Z'); const diario = []
  const publicar = (commit) => fs.writeFileSync(path.join(raiz, 'fio', '.atlas', 'no-ar.json'), JSON.stringify({ endereco: 'https://a.vercel.app', commit, quando: '2026-12-27T06:57:29.591Z' }))
  return { raiz, publicar, diario, o: criarObjetivo({ raiz, agora: () => new Date((t += 1000)), diario: { registrar: (_d, e) => diario.push(e) } }) }
}
test('objetivo: guarda limpo e curto; vazio é recusado; obra sem objetivo lê em branco', async () => {
  const { o } = obra()
  assert.equal((await o.ler('fio')).texto, '')
  await assert.rejects(o.gravar('fio', '  '), /objetivo-vazio/)
  assert.equal((await o.gravar('fio', ' A equipe manda\n\u202emensagem  e o FIO anota ')).texto, 'A equipe manda mensagem e o FIO anota')
  assert.equal((await o.gravar('fio', 'x'.repeat(900))).texto.length, 300)
  await assert.rejects(o.ler('../fora'), /obra-invalida/)
})
test('a prova é do sistema no ar: sem objetivo ou sem publicar, recusa; funcionou e não funcionou ficam no diário', async () => {
  const { o, publicar, diario } = obra()
  await assert.rejects(o.provar('fio', true), /objetivo-vazio/)
  await o.gravar('fio', 'anotar'); await assert.rejects(o.provar('fio', true), /sem-publicacao/)
  publicar('aaa')
  const nao = await o.provar('fio', false); assert.ok(nao.falhouEm); assert.equal(nao.provadoEm, null)
  const sim = await o.provar('fio', true); assert.ok(sim.provadoEm); assert.equal(sim.falhouEm, null); assert.equal(sim.mudouDepois, false)
  assert.deepEqual(diario.map((d) => d.tipo), ['defeito', 'entrega'])
})
test('publicou outra versão depois do teste: avisa; mudou o objetivo: a prova antiga não vale; o mesmo texto não apaga a prova', async () => {
  const { o, publicar } = obra(); publicar('aaa')
  await o.gravar('fio', 'anotar'); await o.provar('fio', true)
  assert.ok((await o.gravar('fio', 'anotar')).provadoEm)
  publicar('bbb'); assert.equal((await o.ler('fio')).mudouDepois, true)
  assert.equal((await o.gravar('fio', 'anotar e cobrar')).provadoEm, null)
})
