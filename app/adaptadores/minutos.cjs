// M96 parte 7 (07/12/2026) — Minutos grátis do GitHub (telas 2 e 4 do protótipo aprovado, docs/prototipos/nuvem-da-obra).
// Regra fixa, sem IA. O computador do dono pergunta pela conta DELE (gh já logado):
//   1. o plano (Free: 2.000 minutos por mês em repositório privado; Pro: 3.000);
//   2. o relatório de cobrança do GitHub do mês (minutos do Actions). Se o GitHub não deixar ler (o login do gh não tem a
//      permissão de cobrança), estima somando as máquinas que rodaram este mês nos repositórios das obras, cada uma arredondada
//      para cima como o GitHub cobra. Aí o número vai marcado como estimado.
// Renova dia 1º (o Atlas trata o mês pela data de Brasília). Uma hora de obra na nuvem gasta cerca de 60 minutos.
'use strict'

const TOTAL = { free: 2000, pro: 3000 }

/** Data de Brasília (UTC-3, sem horário de verão) como {ano, mes (1-12)}. */
const brasilia = (d) => { const b = new Date(d.getTime() - 3 * 3600_000); return { ano: b.getUTCFullYear(), mes: b.getUTCMonth() + 1 } }
const doisDigitos = (n) => String(n).padStart(2, '0')

/** Dia 1º do mês seguinte (YYYY-MM-DD). */
function renovaEm(agora) {
  const { ano, mes } = brasilia(agora)
  return mes === 12 ? `${ano + 1}-01-01` : `${ano}-${doisDigitos(mes + 1)}-01`
}

/** "dá para ~23 h de obra". */
const horasDeObra = (minutos) => Math.floor(Math.max(0, minutos) / 60)

const json = (r) => { try { return r && r.codigo === 0 ? JSON.parse(String(r.saida || '')) : null } catch { return null } }

/**
 * gh(args) -> { codigo, saida } (o gh do computador, logado na conta do dono).
 * repos: os repositórios das obras com a nuvem ligada (só para a estimativa).
 * Devolve { usados, total, sobrando, renova, estimado } ou null (não deu para saber).
 */
async function minutosDoGithub({ gh, agora = () => new Date(), repos = [] }) {
  const quem = json(await gh(['api', 'user']).catch(() => null))
  const login = quem && typeof quem.login === 'string' && /^[\w-]{1,60}$/.test(quem.login) ? quem.login : null
  if (!login) return null
  const plano = String((quem.plan && quem.plan.name) || 'free').toLowerCase()
  const total = TOTAL[plano] || TOTAL.free
  const hoje = agora()
  const { ano, mes } = brasilia(hoje)
  const renova = renovaEm(hoje)

  let usados = null
  let estimado = false
  const rel = json(await gh(['api', `users/${login}/settings/billing/usage?year=${ano}&month=${mes}`]).catch(() => null))
  if (rel && Array.isArray(rel.usageItems)) {
    usados = rel.usageItems
      .filter((i) => i && /^actions$/i.test(String(i.product)) && /^minutes?$/i.test(String(i.unitType)))
      .reduce((s, i) => s + (Number(i.quantity ?? i.grossQuantity) || 0), 0)
  } else {
    let soma = 0
    let leu = false
    const desde = `${ano}-${doisDigitos(mes)}-01`
    for (const repo of repos.filter((r) => /^[\w.-]+\/[\w.-]+$/.test(r)).slice(0, 20)) {
      const j = json(await gh(['api', `repos/${repo}/actions/runs?created=>=${desde}&per_page=100`]).catch(() => null))
      if (!j || !Array.isArray(j.workflow_runs)) continue
      leu = true
      for (const run of j.workflow_runs) {
        const ini = Date.parse(run && run.run_started_at); const fim = Date.parse(run && run.updated_at)
        if (Number.isFinite(ini) && Number.isFinite(fim) && fim > ini) soma += Math.ceil((fim - ini) / 60_000)
      }
    }
    if (!leu) return null
    usados = soma
    estimado = true
  }
  usados = Math.max(0, Math.round(usados))
  return { usados, total, sobrando: Math.max(0, total - usados), renova, estimado }
}

module.exports = { minutosDoGithub, renovaEm, horasDeObra, TOTAL }
