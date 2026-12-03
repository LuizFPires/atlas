// node --test app/adaptadores/ocorrencias-kit.teste.cjs — o livro de ocorrências do kit (.claude/hooks/ocorrencias.cjs).
// Guilherme (03/12/2026): a ocorrência "a Vercel não publica a main sozinha" ganhou hora de liberar no dia seguinte e o plantonista
// (que só olha as vencidas) nunca a pegava: a obra ficou "parada de propósito". Essa ocorrência é sempre da vez: a linha publica.
'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { execFileSync } = require('node:child_process')

const HOOK = path.join(__dirname, '..', '..', '.claude', 'hooks', 'ocorrencias.cjs')
const amanha = new Date(Date.now() + 20 * 3600_000).toISOString()
const oc = (o) => ({ status: 'aberta', acao: 'x', teste: null, bloqueia: ['M25:publicar'], criada_em: '2026-11-28T10:00:00Z', tentativas: [], resolvida_em: null, nota_final: null, ...o })

test('vencidas: a Vercel que não publica sozinha entra sempre; o limite diário de deploys espera a hora', () => {
  const obra = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-oc-'))
  fs.mkdirSync(path.join(obra, 'docs'))
  fs.writeFileSync(path.join(obra, 'docs', 'ocorrencias.json'), JSON.stringify({ proximo_id: 9, ocorrencias: [
    oc({ id: 6, servico: 'Vercel', motivo: 'TEAMACCESSREQUIRED: Git author must have access to the team', liberar_em: amanha }),
    oc({ id: 7, servico: 'Vercel', motivo: 'limite diário de deploys do plano grátis', liberar_em: amanha }),
    oc({ id: 8, servico: 'Vercel', motivo: 'publicação pelo GitHub recusada pelo autor dos commits', liberar_em: amanha }),
  ] }))
  const out = execFileSync(process.execPath, [HOOK, 'vencidas'], { cwd: obra, env: { ...process.env, CLAUDE_PROJECT_DIR: obra } }).toString()
  assert.match(out, /#6 /)
  assert.match(out, /#8 /)
  assert.doesNotMatch(out, /#7 /)
})
