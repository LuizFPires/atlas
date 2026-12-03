// Término esperado (Guilherme, 03/12/2026: "depois que pedi as mudanças ele não calculou mais o tempo esperado").
// Obra que já foi ao ar fica com a etapa "lancamento"/"entregue"; um pedido de mudança reabre o PLAN (94,6%) e a previsão
// dizia "construção concluída" para sempre. Com o PLAN abaixo de 100%, a obra está em construção de novo.
// node --test app/prazo-kit.teste.cjs
'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { montarPlanMd } = require('./adaptadores/plan-md.cjs')
const prazo = require('../.claude/hooks/prazo.cjs')

function obra({ etapa, feitas }) {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-prazo-'))
  const etapas = Array.from({ length: 10 }, (_, i) => ({ n: `M${i + 1}`, nome: `Etapa ${i + 1}`, desc: 'x' }))
  let plan = montarPlanMd('Ponto', etapas)
  let k = 0
  plan = plan.replace(/- \[ \]/g, (m) => (k++ < feitas ? '- [x]' : m))
  fs.writeFileSync(path.join(raiz, 'PLAN.md'), plan)
  const c = path.join(raiz, '.canteiro')
  fs.mkdirSync(c)
  fs.writeFileSync(path.join(c, 'etapa.json'), JSON.stringify({ etapa }))
  const t0 = Date.now() - 6 * 3600e3
  fs.writeFileSync(path.join(c, 'relogio.json'), JSON.stringify({ ultimo: Date.now(), ativoMs: 5 * 3600e3, dias: {} }))
  fs.writeFileSync(path.join(c, 'avanco.jsonl'), `${JSON.stringify({ ts: t0, pct: 5, ativoMs: 0 })}\n${JSON.stringify({ ts: t0 + 3600e3, pct: 50, ativoMs: 2 * 3600e3 })}\n`)
  return raiz
}

test('obra entregue que voltou a ter trabalho (pedido de mudança): estima o término de novo', () => {
  for (const etapa of ['lancamento', 'entregue']) {
    const raiz = obra({ etapa, feitas: 18 })
    const r = prazo.calcularPrazo(raiz)
    assert.equal(r.status, 'estimado', `${etapa}: ${JSON.stringify(r)}`)
    assert.ok(r.restanteMs > 0)
  }
})

test('obra entregue que voltou a ter trabalho: o avanço volta a ser registrado', () => {
  const raiz = obra({ etapa: 'entregue', feitas: 19 })
  const antes = fs.readFileSync(path.join(raiz, '.canteiro', 'avanco.jsonl'), 'utf8').trim().split('\n').length
  prazo.registrarAvanco(raiz)
  assert.equal(fs.readFileSync(path.join(raiz, '.canteiro', 'avanco.jsonl'), 'utf8').trim().split('\n').length, antes + 1)
})

test('obra entregue e a 100%: continua concluída', () => {
  const raiz = obra({ etapa: 'entregue', feitas: 999 })
  assert.equal(prazo.calcularPrazo(raiz).status, 'concluido')
})
