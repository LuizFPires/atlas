// Pagamento online da obra, SEMPRE na conta do cliente (Stripe ou Asaas, gateway dele; regra do CLAUDE.md). Pedido do Luiz em
// 30/11/2026 ("execute como recomendou"): a conta só aparece quando a obra cobra, igual ao Fly.io, e só o "Colocar no ar" espera.
//  - CHAVE: a pessoa cria no site do gateway e cola; o Atlas reconhece o gateway pelo começo (sk_/rk_ = Stripe, $aact_ = Asaas),
//    confere no próprio gateway e guarda no COFRE deste computador. Nunca em arquivo, log ou linha de comando.
//  - COLOCAR NO AR: cria o webhook UMA vez (Stripe devolve o segredo; no Asaas o Atlas gera o token) e grava nos segredos das
//    funções do Supabase do cliente: PAGAMENTO_GATEWAY, PAGAMENTO_MODO (teste|real), PAGAMENTO_CHAVE e PAGAMENTO_WEBHOOK_SEGREDO.
//    A obra (feita pela linha, skill pagamento-cliente) traz a função supabase/functions/pagamento-webhook, que confere a
//    assinatura com esse segredo. O registro .atlas/pagamento.json guarda só o gateway, o modo e o id do webhook.
// COMO TESTAR: node --test app/adaptadores/pagamento-obra.teste.cjs
'use strict'
const fs = require('node:fs')
const path = require('node:path')
const crypto = require('node:crypto')
const { caminhoSeguro } = require('../seguro.cjs')
const { pastaDaObra, pastaAtlas, gravarAtomico, lerJson } = require('./obra-fs.cjs')

const CHAVE_PAGAMENTO = 'contas/pagamento'
const FUNCAO = 'pagamento-webhook'
const REF = /^[a-z0-9]{10,40}$/
const EVENTOS = {
  stripe: ['checkout.session.completed', 'checkout.session.async_payment_succeeded', 'checkout.session.async_payment_failed', 'payment_intent.succeeded', 'payment_intent.payment_failed', 'charge.refunded'],
  asaas: ['PAYMENT_CONFIRMED', 'PAYMENT_RECEIVED', 'PAYMENT_OVERDUE', 'PAYMENT_REFUNDED', 'PAYMENT_DELETED'],
}
const hashDe = (v) => crypto.createHash('sha256').update(String(v)).digest('hex').slice(0, 16)
const chaveWebhook = (pasta) => `pagamento/${hashDe(pasta)}/webhook`

/** Gateway, modo e a chave limpa; null = não é chave secreta de Stripe nem de Asaas. */
function chavePagamentoDe(bruta) {
  const c = String(bruta ?? '').trim()
  if (c.length > 400) return null
  let m = /^(sk|rk)_(test|live)_[A-Za-z0-9]{20,}$/.exec(c)
  if (m) return { gateway: 'stripe', teste: m[2] === 'test', chave: c }
  m = /^\$aact_(?:(prod|hmlg)_)?[A-Za-z0-9_=+/:.-]{20,}$/.exec(c)
  if (m) return { gateway: 'asaas', teste: m[1] === 'hmlg', chave: c }
  return null
}

/** A obra cobra? A capacidade escolhida antes de começar, ou a função do webhook que a linha fez. */
function obraTemPagamento(cwd) {
  if (fs.existsSync(path.join(cwd, 'supabase', 'functions', FUNCAO, 'index.ts'))) return true
  try { const j = JSON.parse(fs.readFileSync(path.join(cwd, '.atlas', 'capacidades.json'), 'utf8')); return Array.isArray(j.tem) && j.tem.includes('pagamento-cliente') } catch { return false }
}

/** deps: { raiz, cofre, apiSupabase(m, caminho, corpo, token), apiPagamento(gateway, teste, m, caminho, chave, corpo), emailDoDono } */
function criarPagamentoObra({ raiz, cofre, apiSupabase, apiPagamento, emailDoDono = async () => null }) {
  const lerChave = async () => { try { return chavePagamentoDe(await cofre.ler(CHAVE_PAGAMENTO)) } catch { return null } }
  const arqReg = (pasta) => caminhoSeguro(raiz, String(pasta), '.atlas', 'pagamento.json')
  const lerReg = (pasta) => { try { const j = lerJson(arqReg(pasta)); return j && typeof j === 'object' ? j : {} } catch { return {} } }
  return {
    obraTemPagamento: (pasta) => obraTemPagamento(pastaDaObra(raiz, String(pasta))),

    /** Confere no próprio gateway (no ambiente da chave) e só então guarda. 401/403 = recusada; sem internet não é recusa. */
    async guardarChave(bruta) {
      const k = chavePagamentoDe(bruta)
      if (!k) return { ok: false, motivo: 'formato' }
      try { await apiPagamento(k.gateway, k.teste, 'GET', k.gateway === 'stripe' ? '/v1/balance' : '/v3/customers?limit=1', k.chave, null) } catch (e) {
        const m = String((e && e.message) || '')
        return { ok: false, motivo: /^pagamento-40[13]$/.test(m) ? 'recusada' : 'sem-internet' }
      }
      await cofre.guardar(CHAVE_PAGAMENTO, k.chave)
      // 21/12/2026 (revisão das contas): chave de verdade numa conta que o gateway ainda não liberou = cobrança que falha para
      // o cliente do sistema. Confere e avisa; se não der para conferir, liga sem aviso (nunca um aviso falso).
      if (!k.teste) {
        let pendente = false
        try {
          if (k.gateway === 'stripe') { const a = await apiPagamento('stripe', false, 'GET', '/v1/account', k.chave, null); pendente = !!a && a.charges_enabled === false }
          else { const a = await apiPagamento('asaas', false, 'GET', '/v3/myAccount/status', k.chave, null); pendente = !!a && typeof a.general === 'string' && a.general !== 'APPROVED' }
        } catch { pendente = false }
        if (pendente) return { ok: true, gateway: k.gateway, teste: false, ativacao: 'pendente' }
      }
      return { ok: true, gateway: k.gateway, teste: k.teste }
    },
    async situacao() { const k = await lerChave(); return k ? { ligado: true, gateway: k.gateway, teste: k.teste } : { ligado: false, gateway: null, teste: false } },

    /** No "Colocar no ar", com o banco pronto: webhook (uma vez por chave) e os segredos das funções. */
    async preparar(pasta, ref, tk) {
      if (!REF.test(String(ref))) throw new Error('caminho-invalido')
      const k = await lerChave()
      if (!k) throw Object.assign(new Error('pagamento-desligado'), { passo: 'banco' })
      const url = `https://${ref}.supabase.co/functions/v1/${FUNCAO}`
      const marca = hashDe(`${k.chave}|${url}`)
      const reg = lerReg(pasta)
      let segredo = null
      try { segredo = await cofre.ler(chaveWebhook(pasta)) } catch { segredo = null }
      if (reg.marca !== marca || !segredo) {
        let id = null
        if (k.gateway === 'stripe') {
          const r = await apiPagamento('stripe', k.teste, 'POST', '/v1/webhook_endpoints', k.chave, { url, enabled_events: EVENTOS.stripe, description: 'Atlas: confirmação dos pagamentos do sistema' })
          segredo = r && typeof r.secret === 'string' && /^whsec_[A-Za-z0-9]{10,}$/.test(r.secret) ? r.secret : null
          id = r && typeof r.id === 'string' ? r.id.slice(0, 80) : null
        } else {
          segredo = crypto.randomBytes(36).toString('base64url')
          let email = null
          try { email = await emailDoDono() } catch { email = null }
          const corpo = { name: 'Atlas: pagamentos do sistema', url, enabled: true, interrupted: false, apiVersion: 3, authToken: segredo, sendType: 'SEQUENTIALLY', events: EVENTOS.asaas,
            ...(typeof email === 'string' && /^[^\s@<>"']+@[^\s@<>"']+\.[a-z]{2,}$/i.test(email) ? { email } : {}) }
          const r = await apiPagamento('asaas', k.teste, 'POST', '/v3/webhooks', k.chave, corpo)
          id = r && typeof r.id === 'string' ? r.id.slice(0, 80) : null
        }
        if (!segredo) throw Object.assign(new Error('pagamento-webhook'), { passo: 'banco' })
        await cofre.guardar(chaveWebhook(pasta), segredo)
        pastaAtlas(raiz, String(pasta))
        gravarAtomico(arqReg(pasta), JSON.stringify({ versao: 1, gateway: k.gateway, modo: k.teste ? 'teste' : 'real', webhook: id, marca }) + '\n')
      }
      await apiSupabase('POST', `/v1/projects/${ref}/secrets`, [
        { name: 'PAGAMENTO_GATEWAY', value: k.gateway },
        { name: 'PAGAMENTO_MODO', value: k.teste ? 'teste' : 'real' },
        { name: 'PAGAMENTO_CHAVE', value: k.chave },
        { name: 'PAGAMENTO_WEBHOOK_SEGREDO', value: segredo },
      ], tk)
      return { gateway: k.gateway, teste: k.teste }
    },
  }
}

module.exports = { CHAVE_PAGAMENTO, EVENTOS, FUNCAO, chavePagamentoDe, obraTemPagamento, criarPagamentoObra }
