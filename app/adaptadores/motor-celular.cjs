// O motor avisa o celular quando a janela do Atlas fica muda (Luiz, 29/12/2026 11h45: "Está parado em 36%?").
//
// O celular recebe tudo pela JANELA (celular-remoto.ts). Naquele dia ela ficou 33 minutos sem mandar nada, com o MOTOR (este
// processo) construindo normalmente. Aqui o motor observa a janela: muda há 45 s, tenta acordar; muda há 75 s, avisa ele mesmo o
// servidor que o computador está ligado e manda o andamento dos pedidos. Nunca pega pedido do celular: quem executa é a janela.
'use strict'
const RODADA_MS = 20_000
const ACORDAR_MS = 45_000
const MUDA_MS = 75_000
const AVISAR_MS = 3 * 60_000
const REPETIR_MS = 5 * 60_000
const MAX_MOMENTO = 30_000

const corte = (t, n) => String(t ?? '').slice(0, n)
/** O pedido como o celular recebe. Igual a pedidoParaCelular (celular-remoto.ts): o teste motor-celular.test.ts compara os dois. */
function pedidoParaCelular(q) {
  return {
    id: q.id, nome: corte(q.nome, 120), status: q.status, fila: q.fila ?? null, podeCancelar: !!q.podeCancelar, podeDescartar: !!q.podeDescartar,
    ...(q.texto ? { texto: corte(q.texto, 600) } : {}), ...(q.titulo ? { titulo: corte(q.titulo, 80) } : {}), ...(q.origem ? { origem: q.origem } : {}),
    ...(typeof q.pct === 'number' ? { pct: q.pct } : {}), ...(q.prontoEm ? { prontoEm: q.prontoEm } : {}),
    ...(q.combinado?.length ? { combinado: q.combinado.slice(0, 5).map((c) => corte(c, 200)) } : {}),
    ...(q.terminaEm ? { terminaEm: q.terminaEm } : {}), ...(q.temPrint ? { temPrint: true } : {}), ...(q.prova ? { prova: q.prova } : {}),
    ...(q.tentouTestar ? { tentouTestar: true } : {}), ...(q.motivoTeste ? { motivoTeste: q.motivoTeste } : {}),
    ...(q.respostaTeste ? { respostaTeste: corte(q.respostaTeste, 700) } : {}), ...(q.etapa ? { etapa: q.etapa } : {}), ...(q.desenhou ? { desenhou: true } : {}),
    ...(q.andamento ? { andamento: q.andamento } : {}), ...(q.posicao ? { posicao: q.posicao } : {}), ...(q.comecaEm ? { comecaEm: q.comecaEm } : {}),
  }
}
const pedidosParaCelular = (h) => [...h.filter((q) => q.status === 'em-andamento' || q.status === 'para-conferir').slice(0, 30), ...h.filter((q) => q.status === 'no-ar').slice(0, 8)].map(pedidoParaCelular)
/** A obra andando (equipe, último sinal, andares). Igual a vivaParaCelular (celular-remoto.ts). */
function vivaParaCelular(e) {
  return {
    equipe: e.agora.slice(0, 4).map((q) => ({ sigla: corte(q.sigla, 3), quem: corte(q.quem, 40), oque: corte(q.oque, 90), tom: q.tom })),
    sinal: e.agora.length && e.sinal ? e.sinal : null,
    etapas: e.etapas.slice(0, 40).map((q) => ({ n: q.n, nome: corte(q.nome, 60), feitas: q.feitas, total: q.total })),
    restante: e.restante ? corte(e.restante, 30) : null,
  }
}
const tamanho = (x) => Buffer.byteLength(JSON.stringify(x))

/** deps: agora() ms, postar(rota, corpo) já com a credencial, historico(pasta), estado(pasta) (painel.ler), rodando(pasta),
 *  acordar() (tira a janela do modo lento e pede uma batida), avisar() (aviso no computador: há pedido esperando). */
function criarMotorCelular({ agora = () => Date.now(), postar, historico, estado, rodando, acordar, avisar }) {
  let ultima = 0 // a última vez que a JANELA falou com o servidor. 0 = nunca (sem ativação): o motor fica quieto.
  let avisou = false
  let emRodada = false
  const obras = new Map() // pasta -> { obra_id, momento, chave, em }

  async function andamento(pasta, o) {
    const h = await historico(pasta)
    if (!Array.isArray(h) || !o.momento.mudanca) return
    let pedidos = pedidosParaCelular(h)
    const viva = o.momento.viva && rodando(pasta) ? vivaParaCelular(await estado(pasta)) : o.momento.viva
    const montar = () => ({ ...o.momento, ...(viva ? { viva } : {}), mudanca: { ...o.momento.mudanca, pedidos, noAr: h.filter((q) => q.status === 'no-ar').length } })
    if (tamanho(montar()) > MAX_MOMENTO) pedidos = pedidos.map((q) => { if (q.status !== 'no-ar') return q; const { texto: _t, combinado: _c, ...r } = q; void _t; void _c; return r })
    const momento = montar()
    if (tamanho(momento) > MAX_MOMENTO) return
    const chave = JSON.stringify(momento)
    if (o.chave === chave && agora() - o.em < REPETIR_MS) return
    const r = await postar('/celular/momento', { obra_id: o.obra_id, momento })
    if (r && r.status === 200) { o.chave = chave; o.em = agora() }
  }

  return {
    /** Tudo o que a janela manda ao servidor passa por aqui (só olha; não muda nada). */
    daJanela(rota, corpo) {
      if (rota === '/celular/sinal') { ultima = agora(); avisou = false }
      const m = rota === '/celular/momento' && corpo ? corpo.momento : null
      if (m && typeof m === 'object' && typeof m.pasta === 'string') obras.set(m.pasta, { obra_id: corpo.obra_id, momento: m, chave: '', em: 0 })
    },
    async rodada() {
      if (!ultima || emRodada) return
      const muda = agora() - ultima
      if (muda < ACORDAR_MS) return
      emRodada = true
      try {
        try { acordar() } catch { /* janela fechando */ }
        if (muda < MUDA_MS) return
        const r = await postar('/celular/sinal', { ocupado: null, vida: true }).catch(() => null)
        let esperando = 0
        try { esperando = Number(JSON.parse(r.corpo).esperando) || 0 } catch { esperando = 0 }
        if (esperando > 0 && muda >= AVISAR_MS && !avisou) { avisou = true; try { avisar() } catch { /* aviso é extra */ } }
        for (const [pasta, o] of obras) await andamento(pasta, o).catch(() => {})
      } finally { emRodada = false }
    },
  }
}

module.exports = { criarMotorCelular, pedidoParaCelular, pedidosParaCelular, vivaParaCelular, RODADA_MS }
