// node --test app/adaptadores/plano-correcao.teste.cjs — Luiz (01/12/2026): a correção pedida na Ajuda é algo quebrado que o cliente
// vê agora. O "Próximo milestone" do kit (progresso.cjs --curto) aponta para ela antes dos pendentes, sem largar o que está no meio.
'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { lerPlano } = require('../../.claude/hooks/plano.cjs')

const PLAN = [
  '## Milestone 1 — Base', 'peso: 1', '- [x] a', '',
  '## Milestone 2 — Agenda', 'peso: 1', '- [ ] b', '',
  '## Milestone 3 — Relatórios', 'peso: 1', '- [ ] c', '',
  '## Milestone 4 — Correção pela Ajuda p001', 'peso: 1', '- [ ] d', '',
].join('\n')
function obra(plan, roteiro) {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-plano-'))
  fs.writeFileSync(path.join(raiz, 'PLAN.md'), plan)
  if (roteiro) { fs.mkdirSync(path.join(raiz, '.claude')); fs.writeFileSync(path.join(raiz, '.claude', 'roteiro.json'), JSON.stringify(roteiro)) }
  return raiz
}

test('com milestones só pendentes pela frente, a correção pela Ajuda vem primeiro', () => {
  assert.equal(lerPlano(obra(PLAN)).proximo, 4)
})

test('um milestone no meio (tarefa feita ou ciclo do roteiro aberto) termina antes da correção', () => {
  assert.equal(lerPlano(obra(PLAN.replace('- [ ] b', '- [x] b\n- [ ] b2'))).proximo, 2)
  assert.equal(lerPlano(obra(PLAN, { milestone: 'M2', etapa_concluida: 2 })).proximo, 2)
  assert.equal(lerPlano(obra(PLAN, { milestone: 'M1', etapa_concluida: 4 })).proximo, 4)
})

test('sem correção, segue a ordem do PLAN', () => {
  assert.equal(lerPlano(obra(PLAN.replace('Correção pela Ajuda p001', 'Pós-obra p001'))).proximo, 2)
})
