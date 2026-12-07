#!/usr/bin/env node
// Revisão geral da obra (Luiz, 07/12/2026: "deixa esse botão de revisão geral pronto para todos").
// Os especialistas conferem o sistema INTEIRO (não só a última mudança) e o coordenador grava o resultado com este hook.
// As regras ficam aqui, fixas, e não com a IA:
//   - "consertar" = achado alto de qualquer especialista, ou médio de segurança (põe dado ou dinheiro em risco);
//   - "melhorar" = o resto (médio ou de aparência); achado baixo não entra (a revisão não pode virar uma lista sem fim);
//   - no máximo 12 achados, os de consertar primeiro; o commit conferido é lido do git, não do que a IA disse.
// Uso (um comando só, que a obra libera):
//   node .claude/hooks/revisao-geral.cjs gravar --json '{"achados":[{"quem":"seguranca","gravidade":"alto","titulo":"…","explica":"…","onde":"…"}],"certo":["…"]}'
'use strict'
const fs = require('node:fs')
const path = require('node:path')
const { execFileSync } = require('node:child_process')

const QUEM = ['seguranca', 'qa', 'desempenho', 'fiscal']
const GRAVIDADES = ['alto', 'medio', 'aparencia', 'baixo']
const MAX = 12
const linha = (t, max) => String(t ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max).trim()

/** Lista de achados da IA -> lista validada e classificada (consertar | melhorar), sem os baixos, no máximo 12. */
function classificar(achados) {
  const ok = (Array.isArray(achados) ? achados : []).filter((a) => a && QUEM.includes(a.quem) && GRAVIDADES.includes(a.gravidade) && linha(a.titulo, 90) && a.gravidade !== 'baixo')
    .map((a) => ({
      classe: a.gravidade === 'alto' || (a.quem === 'seguranca' && a.gravidade === 'medio') ? 'consertar' : 'melhorar',
      quem: a.quem,
      titulo: linha(a.titulo, 90),
      explica: linha(a.explica, 240),
      ...(linha(a.onde, 160) ? { onde: linha(a.onde, 160) } : {}),
    }))
  return [...ok.filter((a) => a.classe === 'consertar'), ...ok.filter((a) => a.classe === 'melhorar')].slice(0, MAX)
}

/** Grava .atlas/revisao-geral/resultado.json na obra e devolve a linha de resposta. */
function gravar(raiz, entrada, { agora = () => new Date() } = {}) {
  let commit = null
  try { commit = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: raiz, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim() } catch { commit = null }
  if (commit && !/^[0-9a-f]{40}$/.test(commit)) commit = null
  const achados = classificar(entrada && entrada.achados).map((a, i) => ({ id: `r${i + 1}`, ...a }))
  const certo = (Array.isArray(entrada && entrada.certo) ? entrada.certo : []).map((c) => linha(c, 60)).filter(Boolean).slice(0, 12)
  const dir = path.join(raiz, '.atlas', 'revisao-geral')
  fs.mkdirSync(dir, { recursive: true })
  const tmp = path.join(dir, `.resultado-${process.pid}.json`)
  fs.writeFileSync(tmp, JSON.stringify({ versao: 1, commit, em: agora().toISOString(), achados, certo }, null, 2) + '\n')
  fs.renameSync(tmp, path.join(dir, 'resultado.json'))
  const n = (c) => achados.filter((a) => a.classe === c).length
  return `revisão geral gravada: ${n('consertar')} para consertar, ${n('melhorar')} para melhorar`
}

const COMO_USAR = 'Uso: node .claude/hooks/revisao-geral.cjs gravar --json \'{"achados":[{"quem":"seguranca|qa|desempenho|fiscal","gravidade":"alto|medio|aparencia|baixo","titulo":"…","explica":"…","onde":"arquivo ou tela"}],"certo":["o que foi conferido e está certo"]}\''

function main(argv) {
  if (argv[0] !== 'gravar') { console.log(COMO_USAR); process.exitCode = argv[0] === '--help' ? 0 : 2; return }
  const i = argv.indexOf('--json')
  let entrada = null
  try { entrada = JSON.parse(argv[i + 1]) } catch { entrada = null }
  if (i < 0 || !entrada || typeof entrada !== 'object' || Array.isArray(entrada)) { console.log(`--json precisa ser um objeto em JSON entre aspas simples. ${COMO_USAR}`); process.exitCode = 2; return }
  const raiz = process.env.CLAUDE_PROJECT_DIR || process.cwd()
  console.log(gravar(raiz, entrada))
}

if (require.main === module) main(process.argv.slice(2))
module.exports = { classificar, gravar }
