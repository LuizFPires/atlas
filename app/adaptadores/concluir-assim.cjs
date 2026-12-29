// "Concluir assim" conclui mesmo (Luiz, 29/12/2026 14h30, FIO): ele escolheu fechar sem a prova real e a obra voltou a pedir a chave,
// duas vezes. Quando só falta o teste, quem fecha é o Atlas, no PLAN e no livro de ocorrências, antes de religar a obra.
'use strict'
const fs = require('node:fs')
const path = require('node:path')
const { gravarAtomico, lerJson } = require('./obra-fs.cjs')

const RE_CONCLUIR = /^concluir assim\b/i
const doMilestone = (o, ns) => { const b = Array.isArray(o.bloqueia) ? o.bloqueia.map((x) => Number((/^\s*M(\d+)\b/i.exec(String(x)) || [])[1])) : []; return b.length > 0 && b.every((n) => ns.includes(n)) }

/** Fecha no livro o que só existia por causa destas etapas. Falhar aqui nunca derruba quem chamou. */
function fecharOcorrencias(cwd, ns, nota, agora = () => new Date()) {
  try {
    const arq = path.join(cwd, 'docs', 'ocorrencias.json')
    const d = lerJson(arq)
    if (!d || !Array.isArray(d.ocorrencias)) return 0
    const abertas = d.ocorrencias.filter((o) => o && o.status === 'aberta' && doMilestone(o, ns))
    for (const o of abertas) { o.status = 'resolvida'; o.resolvida_em = agora().toISOString(); o.nota_final = nota }
    if (abertas.length) gravarAtomico(arq, JSON.stringify(d, null, 2) + '\n')
    return abertas.length
  } catch { return 0 }
}

/** As etapas fechadas ([] = a escolha não é esta, ou ainda há o que construir: aí quem decide é a obra). */
function concluirAssim(cwd, decisao, agora = () => new Date()) {
  if (!RE_CONCLUIR.test(String(decisao || '').trim())) return []
  const { blocoDoMilestone, soFaltaTestar } = require('./posobra.cjs')
  const arq = path.join(cwd, 'PLAN.md')
  let plan
  try { plan = fs.readFileSync(arq, 'utf8') } catch { return [] }
  const ns = [...plan.matchAll(/^## Milestone (\d+)\b/gm)].map((m) => Number(m[1])).filter((n) => (blocoDoMilestone(plan, n) || {}).faltam > 0)
  if (!ns.length || !ns.every((n) => soFaltaTestar(plan, n))) return []
  const dia = agora().toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', timeZone: 'America/Sao_Paulo' })
  const nota = `concluída pelo dono sem conferência (${dia}): falta o teste com dados reais.`
  for (const n of ns) {
    const b = blocoDoMilestone(plan, n)
    let t = b.texto.replace(/^- \[ \]/gm, '- [x]')
    t = /^Notas:.*$/m.test(t) ? t.replace(/^Notas:.*$/m, (l) => `${l.trimEnd()}${l.trim() === 'Notas:' ? ' ' : ' | '}${nota}`) : `${t.trimEnd()}\nNotas: ${nota}\n\n`
    plan = plan.slice(0, b.inicio) + t + plan.slice(b.fim)
  }
  gravarAtomico(arq, plan)
  fecharOcorrencias(cwd, ns, 'O cliente escolheu "Concluir assim". Não peça de novo.', agora)
  return ns
}
module.exports = { concluirAssim, fecharOcorrencias }
