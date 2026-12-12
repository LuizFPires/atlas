'use strict'
// Luiz, 11/12/2026 18h57: "Só fazer funcionar mesmo com o computador desligado". Entrada do Testar a ideia na NUVEM do GitHub do
// cliente: o mesmo motor (testar-ideia.cjs) e o mesmo resumo para o celular (src/app/teste-celular.ts). O script
// scripts/gerar-kit-embutido.mjs empacota este arquivo (com o que ele usa) em .claude/hooks/testar-nuvem.cjs, que vai no kit da
// obra: as instruções dos agentes nunca ficam no repositório do cliente.
const fs = require('node:fs')
const path = require('node:path')
const { criarTestarIdeia } = require('./testar-ideia.cjs')
const { montarResumoTeste } = require('../../src/app/teste-celular.ts')

const PUBLICAR_MS = 5_000
const BATER_MS = 60_000

/**
 * dir: o repositório da obra; tarefa: { quantidade, mesmos, proximo } (do servidor); disparo: { perguntar(null, pedido, opts) };
 * publicar(resumo); bater() (a vez da obra); esperar(ms). Devolve { n, estado } quando o teste termina ou para.
 */
async function rodarTesteNaNuvem({ dir, tarefa, disparo, publicar, bater, esperar = (ms) => new Promise((r) => setTimeout(r, ms)), agora = () => new Date() }) {
  const raiz = path.dirname(dir)
  const pasta = path.basename(dir)
  // O número do teste segue o que o celular já conhece (testes feitos no notebook não estão nesta cópia).
  const base = path.join(dir, '.atlas', 'testes')
  for (let k = 1; k < Number(tarefa.proximo); k++) fs.mkdirSync(path.join(base, String(k)), { recursive: true })
  const t = criarTestarIdeia({ raiz, disparo, agora, agendar: () => {} })
  const prontos = (await t.listar(pasta)).filter((x) => x.estado === 'pronto')
  const { n } = await t.iniciar(pasta, { quantidade: tarefa.quantidade, mesmosDe: tarefa.mesmos && prontos[0] ? prontos[0].n : null })
  const enviar = async () => { try { const r = await montarResumoTeste(t, pasta); if (r) await publicar(r) } catch { /* o andamento é extra: tenta de novo */ } }
  let ultimaBatida = 0
  for (;;) {
    const e = await t.estado(pasta, n)
    await enviar()
    if (!e || e.estado !== 'rodando') return { n, estado: e ? e.estado : 'erro' }
    if (agora().getTime() - ultimaBatida >= BATER_MS) { ultimaBatida = agora().getTime(); try { await bater() } catch { /* a vez vence sozinha */ } }
    await esperar(PUBLICAR_MS)
  }
}

/**
 * Luiz, 11/12/2026 21h26: uma pergunta a um agente de um teste, respondida aqui na nuvem (o mesmo motor do notebook). A conversa
 * fica salva no teste (.atlas/testes/<n>/entrevistas.json, que viaja com o estado) e o resumo vai ao celular.
 * tarefa: { teste, agente, pergunta } (do servidor). Devolve { ok: true, resposta } ou { ok: false, motivo }.
 */
async function entrevistarNaNuvem({ dir, tarefa, disparo, publicar, agora = () => new Date() }) {
  const raiz = path.dirname(dir)
  const pasta = path.basename(dir)
  const t = criarTestarIdeia({ raiz, disparo, agora, agendar: () => {} })
  let resposta
  try { ({ resposta } = await t.entrevistar(pasta, Number(tarefa.teste), String(tarefa.agente || ''), String(tarefa.pergunta || ''))) } catch (e) { return { ok: false, motivo: String((e && e.message) || 'entrevista-falhou') } }
  try { const r = await montarResumoTeste(t, pasta); if (r) await publicar(r) } catch { /* a resposta já está salva no teste; o próximo resumo leva */ }
  return { ok: true, resposta }
}

module.exports = { rodarTesteNaNuvem, entrevistarNaNuvem }
