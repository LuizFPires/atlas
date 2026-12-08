// M96 parte 7 — minutos grátis do GitHub: o computador conta pela conta do dono (gh) e manda ao servidor.
'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { minutosDoGithub, renovaEm, horasDeObra } = require('./minutos.cjs')

const gh = (respostas) => async (args) => {
  const chave = args.join(' ')
  for (const [k, v] of Object.entries(respostas)) if (chave === k || (k.includes('/') && chave.includes(k))) return v
  return { codigo: 1, saida: 'não achei' }
}
const agora = () => new Date('2026-12-20T15:00:00Z')

test('renova dia 1º do mês seguinte (data de Brasília)', () => {
  assert.equal(renovaEm(new Date('2026-12-20T15:00:00Z')), '2027-01-01')
  assert.equal(renovaEm(new Date('2027-01-01T01:00:00Z')), '2027-01-01') // ainda 31/12 em Brasília
})

test('plano Free (2.000 min) e o relatório de cobrança do GitHub: soma só os minutos do Actions do mês', async () => {
  const r = await minutosDoGithub({ agora, gh: gh({
    'api user': { codigo: 0, saida: JSON.stringify({ login: 'ana', plan: { name: 'free' } }) },
    'settings/billing/usage': { codigo: 0, saida: JSON.stringify({ usageItems: [{ product: 'actions', unitType: 'Minutes', quantity: 400 }, { product: 'Actions', unitType: 'minutes', quantity: 180 }, { product: 'packages', unitType: 'GigabyteHours', quantity: 99 }] }) },
  }) })
  assert.deepEqual(r, { usados: 580, total: 2000, sobrando: 1420, renova: '2027-01-01', estimado: false })
  assert.equal(horasDeObra(r.sobrando), 23)
})

test('plano Pro: 3.000 minutos', async () => {
  const r = await minutosDoGithub({ agora, gh: gh({ 'api user': { codigo: 0, saida: JSON.stringify({ login: 'ana', plan: { name: 'pro' } }) }, 'settings/billing/usage': { codigo: 0, saida: '{"usageItems":[]}' } }) })
  assert.equal(r.total, 3000)
  assert.equal(r.sobrando, 3000)
})

test('sem acesso ao relatório: estima pelas máquinas que rodaram este mês nos repositórios das obras (arredonda cada uma para cima)', async () => {
  const runs = { workflow_runs: [
    { run_started_at: '2026-12-10T10:00:00Z', updated_at: '2026-12-10T10:30:10Z' }, // 31
    { run_started_at: '2026-12-11T10:00:00Z', updated_at: '2026-12-11T10:00:20Z' }, // 1
    { run_started_at: null, updated_at: '2026-12-11T10:00:20Z' },
  ] }
  const r = await minutosDoGithub({ agora, repos: ['ana/agenda'], gh: gh({
    'api user': { codigo: 0, saida: JSON.stringify({ login: 'ana', plan: { name: 'free' } }) },
    'repos/ana/agenda/actions/runs': { codigo: 0, saida: JSON.stringify(runs) },
  }) })
  assert.deepEqual(r, { usados: 32, total: 2000, sobrando: 1968, renova: '2027-01-01', estimado: true })
})

test('GitHub fora do ar ou sem login: null (a tela não inventa número)', async () => {
  assert.equal(await minutosDoGithub({ agora, gh: gh({}) }), null)
})
