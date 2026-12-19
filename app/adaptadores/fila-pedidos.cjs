'use strict'
// Fila dos pedidos de mudança do protótipo (Luiz, 18/12/2026 19h27–19h29).
//
// O QUE FAZ
//  O cliente manda quantos pedidos quiser, sem travar: cada um entra em <obra>\prototipo\pedidos.json na hora e o Atlas vai fazendo
//  um depois do outro (o ajustar do protótipo, que já espera a vez da obra). Sair da tela, fechar o Atlas: nada se perde; ao abrir
//  de novo, o que estava sendo feito volta para a fila e continua sozinho. Pedidos da MESMA tela que esperam juntos vão numa vez
//  só (mais rápido). "ocupado" (desenho ou revisão rodando na obra) não é erro: volta para a fila e tenta de novo.
//  O texto dos pedidos é DADO do cliente: só é guardado e repassado ao ajustar (que já o trata como dado).
const fs = require('node:fs')
const crypto = require('node:crypto')
const { caminhoSeguro } = require('../seguro.cjs')
const { pastaDaObra, gravarAtomico, lerJson } = require('./obra-fs.cjs')

const MAX_GUARDADOS = 40
const MAX_TEXTO = 500
const MAX_COMPLETO = 4000
const ESTIMADO_PADRAO_MS = 90_000
const ESTADOS = new Set(['fila', 'fazendo', 'pronto', 'erro'])

const corta = (v, n) => String(v ?? '').slice(0, n)

function criarFilaPedidos({ raiz, ajustar, agora = () => Date.now(), esperaOcupadoMs = 15_000, aoMudar = () => {} }) {
  const rodando = new Set() // pastas com o trabalhador andando
  const abertas = new Set() // pastas já conferidas desde que o Atlas abriu (o que estava "fazendo" volta para a fila)

  const arquivo = (pasta) => { pastaDaObra(raiz, pasta); return caminhoSeguro(raiz, pasta, 'prototipo', 'pedidos.json') }
  const ler = (pasta) => {
    const j = lerJson(arquivo(pasta))
    const l = j && Array.isArray(j.pedidos) ? j.pedidos : []
    return l.filter((p) => p && typeof p.id === 'string' && ESTADOS.has(p.estado) && typeof p.completo === 'string').slice(-MAX_GUARDADOS)
  }
  const gravar = (pasta, pedidos) => {
    const dir = caminhoSeguro(raiz, pasta, 'prototipo')
    fs.mkdirSync(dir, { recursive: true })
    gravarAtomico(arquivo(pasta), JSON.stringify({ pedidos: pedidos.slice(-MAX_GUARDADOS) }, null, 1))
    try { aoMudar(pasta) } catch { /* só um aviso */ }
  }
  const mudar = (pasta, ids, campos) => gravar(pasta, ler(pasta).map((p) => (ids.includes(p.id) ? { ...p, ...campos } : p)))

  const estimado = (pedidos) => {
    const d = pedidos.filter((p) => p.estado === 'pronto' && p.inicioEm && p.fimEm).slice(-5).map((p) => p.fimEm - p.inicioEm).filter((x) => x > 0)
    return d.length ? Math.round(d.reduce((a, b) => a + b, 0) / d.length) : ESTIMADO_PADRAO_MS
  }
  const publico = (p) => ({ id: p.id, tela: p.tela, texto: p.texto, estado: p.estado, criadoEm: p.criadoEm, ...(p.inicioEm ? { inicioEm: p.inicioEm } : {}), ...(p.fimEm ? { fimEm: p.fimEm } : {}), ...(p.resposta ? { resposta: p.resposta } : {}), ...(p.erro ? { erro: p.erro } : {}), ...(p.rapido ? { rapido: true } : {}) })
  const resumo = (pasta) => { const l = ler(pasta); return { pedidos: l.map(publico), estimadoMs: estimado(l) } }

  /** Atlas aberto de novo: o que ficou "fazendo" (o Atlas fechou no meio) volta para a fila. */
  const abrir = (pasta) => {
    if (abertas.has(pasta)) return
    abertas.add(pasta)
    const l = ler(pasta)
    if (l.some((p) => p.estado === 'fazendo') && !rodando.has(pasta)) gravar(pasta, l.map((p) => (p.estado === 'fazendo' ? { ...p, estado: 'fila' } : p)))
  }

  async function andar(pasta) {
    if (rodando.has(pasta)) return
    rodando.add(pasta)
    try {
      for (;;) {
        const l = ler(pasta)
        const primeiro = l.find((p) => p.estado === 'fila')
        if (!primeiro) return
        const juntos = l.filter((p) => p.estado === 'fila' && p.tela === primeiro.tela)
        const ids = juntos.map((p) => p.id)
        mudar(pasta, ids, { estado: 'fazendo', inicioEm: agora() })
        const pedido = juntos.length === 1 ? juntos[0].completo : `Faça TODOS estes pedidos do cliente, na ordem, de uma vez:\n\n${juntos.map((p, i) => `${i + 1}) ${p.completo}`).join('\n\n')}`
        try {
          const r = await ajustar(pasta, pedido, primeiro.tela ? { tela: primeiro.tela } : {})
          // Luiz, 19/12/2026: voltou uma pergunta (pedido vago) = nada mudou; não é PRONTO, a pessoa lê a pergunta e refaz.
          if (r && r.pergunta) mudar(pasta, ids, { estado: 'erro', fimEm: agora(), erro: 'pedido-vago', resposta: corta(r.pergunta.texto || r.resposta, 300) })
          else mudar(pasta, ids, { estado: 'pronto', fimEm: agora(), resposta: corta(r && r.resposta, 300), rapido: !!(r && r.rapido) })
        } catch (e) {
          const cod = String((e && e.message) || 'erro').slice(0, 60)
          if (cod === 'ocupado') {
            mudar(pasta, ids, { estado: 'fila', inicioEm: undefined })
            await new Promise((ok) => setTimeout(ok, esperaOcupadoMs))
            continue
          }
          mudar(pasta, ids, { estado: 'erro', fimEm: agora(), erro: cod })
        }
      }
    } finally { rodando.delete(pasta) }
  }
  const acordar = (pasta) => { void andar(pasta).catch(() => {}) }

  return {
    /** Põe o pedido na fila (no disco, na hora) e o Atlas começa sozinho quando for a vez dele. */
    async pedir(pasta, { tela, texto, completo }) {
      pasta = String(pasta)
      abrir(pasta)
      const t = corta(texto, MAX_TEXTO).trim()
      const c = corta(completo, MAX_COMPLETO).trim()
      if (!t || !c) throw new Error('pedido-vazio')
      const p = { id: `${agora().toString(36)}-${crypto.randomBytes(3).toString('hex')}`, tela: typeof tela === 'string' ? corta(tela, 80) : null, texto: t, completo: c, estado: 'fila', criadoEm: agora() }
      gravar(pasta, [...ler(pasta), p])
      acordar(pasta)
      return resumo(pasta)
    },
    /** Os pedidos da obra, do mais antigo ao mais novo, e quanto um costuma levar (para a barrinha). */
    async lista(pasta) {
      pasta = String(pasta)
      abrir(pasta)
      if (!rodando.has(pasta) && ler(pasta).some((p) => p.estado === 'fila')) acordar(pasta)
      return resumo(pasta)
    },
    /** "Tentar de novo" num pedido que não deu: volta para o fim da fila. */
    async refazer(pasta, id) {
      pasta = String(pasta)
      const l = ler(pasta)
      const p = l.find((x) => x.id === String(id) && x.estado === 'erro')
      if (p) { gravar(pasta, [...l.filter((x) => x !== p), { ...p, estado: 'fila', erro: undefined, inicioEm: undefined, fimEm: undefined }]); acordar(pasta) }
      return resumo(pasta)
    },
  }
}

module.exports = { criarFilaPedidos }
