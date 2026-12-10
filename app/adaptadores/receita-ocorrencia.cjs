// Parada de chave de pagamento que o Atlas resolve quase sozinho (Luiz, 10/12/2026 16h58: "entregar tudo muito mastigado").
// Caso real: a obra do Eduardo parou pedindo 4 tarefas manuais no Asaas e na Vercel. Só 1 é da pessoa (pegar a chave no site);
// as outras 3 (pôr a chave na Vercel, inventar a senha do aviso, cadastrar o aviso no Asaas) o Atlas faz.
//  - RECONHECER (regra fixa, sem IA): o texto da parada é DADO. Dele saem só o gateway, os NOMES das variáveis (formato conferido)
//    e o caminho /api/... do aviso. O endereço do site vem do no-ar.json da obra (ou de um https://<nome>.vercel.app do texto).
//  - FAZER: a chave colada (ou a que a pessoa já ligou em "Contas") é conferida pelo formato e vai SÓ para a Vercel do cliente.
//    Não fica em arquivo, log nem cofre. A senha do aviso é gerada aqui e vai para a Vercel e para o gateway.
// COMO TESTAR: node --test app/adaptadores/receita-ocorrencia.teste.cjs
'use strict'
const crypto = require('node:crypto')

const EVENTOS = {
  stripe: ['checkout.session.completed', 'checkout.session.async_payment_succeeded', 'checkout.session.async_payment_failed', 'payment_intent.succeeded', 'payment_intent.payment_failed', 'charge.refunded', 'customer.subscription.updated', 'customer.subscription.deleted', 'invoice.paid', 'invoice.payment_failed'],
  asaas: ['PAYMENT_CREATED', 'PAYMENT_CONFIRMED', 'PAYMENT_RECEIVED', 'PAYMENT_OVERDUE', 'PAYMENT_REFUNDED', 'PAYMENT_DELETED'],
}
const NOME_VAR = /^[A-Z][A-Z0-9_]{2,60}$/
const RESERVADAS = /^(VERCEL|NODE|NEXT_PUBLIC|VITE|PATH|HOME|AWS)_?/

const str = (v) => (typeof v === 'string' ? v : '')

/** Todo o texto da parada (para reconhecer). */
function textoDaParada(o) {
  const passos = Array.isArray(o && o.passos) ? o.passos.map((p) => `${str(p && p.titulo)} ${str(p && p.desc)}`).join(' ') : ''
  return [str(o && o.servico), str(o && o.motivo), str(o && o.acao), str(o && o.pessoa), passos, str(o && o.campo && o.campo.rotulo)].join(' ').slice(0, 20_000)
}

/** A receita da parada, ou null (parada comum, segue o passo a passo da obra). */
function receitaDe(o) {
  if (!o) return null
  const t = textoDaParada(o)
  const servico = str(o.servico).toLowerCase()
  const gateway = /asaas/.test(servico) || (!/stripe/.test(servico) && /\basaas\b/i.test(t)) ? 'asaas' : /stripe/i.test(servico) || /\bstripe\b/i.test(t) ? 'stripe' : null
  if (!gateway) return null
  if (!/vercel/i.test(t)) return null // hoje o Atlas sabe pôr a chave na Vercel; outro destino segue o passo a passo
  const nomes = [...new Set(t.match(/\b[A-Z][A-Z0-9_]{2,60}\b/g) || [])].filter((n) => NOME_VAR.test(n) && !RESERVADAS.test(n))
  const prefixo = gateway.toUpperCase()
  const variavel = nomes.find((n) => n.startsWith(prefixo) && /(API_KEY|SECRET_KEY|_KEY|_TOKEN)$/.test(n) && !/WEBHOOK/.test(n))
  if (!variavel) return null
  const modo = gateway === 'asaas'
    ? (/sandbox|hmlg|de teste|modo teste/i.test(t) ? 'teste' : 'real')
    : (/sk_test|modo de teste|ambiente de teste|test mode|de teste/i.test(t) ? 'teste' : 'real')
  const caminho = (t.match(/\/api\/[a-z0-9_/-]*webhook[a-z0-9_/-]*/i) || [])[0]
  const variavelToken = nomes.find((n) => /WEBHOOK/.test(n) && n !== variavel)
  const doTexto = (t.match(/https:\/\/[a-z0-9-]+\.vercel\.app(?=\/api\/)/i) || [])[0]
  const webhook = caminho && variavelToken && caminho.length <= 80 ? { caminho: caminho.replace(/\/+$/, ''), variavelToken, ...(doTexto ? { siteDoTexto: doTexto.toLowerCase() } : {}) } : null
  return { gateway, modo, variavel, ...(webhook ? { webhook } : {}) }
}

/** Os passos da pessoa (fixos, curtos). O resto o Atlas faz. */
function passosDaReceita(r) {
  const asaas = r.gateway === 'asaas'
  const teste = r.modo === 'teste'
  const nome = asaas ? (teste ? 'Asaas de teste (sandbox.asaas.com)' : 'Asaas (asaas.com)') : (teste ? 'Stripe, no ambiente de teste' : 'Stripe (dashboard.stripe.com)')
  return [
    { titulo: `Entre na sua conta do ${nome}.`, desc: asaas && teste ? 'O Asaas de teste é separado: se não tiver conta lá, clique em Criar conta.' : '' },
    asaas
      ? { titulo: 'No menu, abra Integrações e clique em Gerar chave de API. Copie a chave inteira.', desc: 'Ela começa com $aact_ e aparece uma vez só.' }
      : { titulo: 'Em Desenvolvedores → Chaves de API, clique em Revelar chave e copie a chave secreta.', desc: teste ? 'Ela começa com sk_test_.' : 'Ela começa com sk_live_.' },
    { titulo: 'Cole a chave aqui no Atlas. O resto o Atlas faz sozinho.', desc: `Ele põe a chave no servidor do seu sistema${r.webhook ? ', cria a senha do aviso de pagamento e liga o aviso' : ''}.` },
  ]
}

/** Senha do aviso: 40 letras e números. */
const gerarToken = () => { let s = ''; while (s.length < 40) s += crypto.randomBytes(48).toString('base64').replace(/[^A-Za-z0-9]/g, ''); return s.slice(0, 40) }

/**
 * Faz a receita. deps: porNaVercel(pasta, nome, valor), site(pasta) → 'https://x.vercel.app' | null, apiPagamento(gw, teste, metodo, caminho, chave, corpo).
 * `chave` já conferida pelo formato (chavePagamentoDe). Devolve a nota para o livro.
 */
async function fazerReceita(r, pasta, ch, deps) {
  if (!ch || ch.gateway !== r.gateway) throw new Error('chave-de-outro-gateway')
  await deps.porNaVercel(pasta, r.variavel, ch.chave)
  const feito = [`chave posta na Vercel (${r.variavel})`]
  if (r.webhook) {
    const base = (deps.site && deps.site(pasta)) || r.webhook.siteDoTexto || null
    if (!base || !/^https:\/\/[a-z0-9-]+\.vercel\.app$/.test(base)) throw new Error('sem-endereco')
    const url = `${base}${r.webhook.caminho}`
    let segredo = null
    if (r.gateway === 'stripe') {
      const resp = await deps.apiPagamento('stripe', ch.teste, 'POST', '/v1/webhook_endpoints', ch.chave, { url, enabled_events: EVENTOS.stripe, description: 'Atlas: aviso de pagamento do sistema' })
      segredo = resp && typeof resp.secret === 'string' && /^whsec_[A-Za-z0-9]{10,}$/.test(resp.secret) ? resp.secret : null
    } else {
      segredo = gerarToken()
      await deps.apiPagamento('asaas', ch.teste, 'POST', '/v3/webhooks', ch.chave, { name: 'Atlas: aviso de pagamento do sistema', url, enabled: true, interrupted: false, apiVersion: 3, authToken: segredo, sendType: 'SEQUENTIALLY', events: EVENTOS.asaas })
    }
    if (!segredo) throw new Error('gateway-aviso')
    await deps.porNaVercel(pasta, r.webhook.variavelToken, segredo)
    feito.push(`senha do aviso posta na Vercel (${r.webhook.variavelToken})`, `aviso de pagamento ligado em ${url}`)
  }
  return `Resolvida pelo Atlas: ${feito.join('; ')}. As variáveis valem a partir do próximo deploy.`
}

module.exports = { receitaDe, passosDaReceita, fazerReceita, gerarToken, EVENTOS }
