// Regras PURAS de segurança (sem electron, sem spawn): caminho dentro da raiz e URL oficial.
// Compartilhado por app/seguro.cjs e pelo teste vitest (src/app/seguro-puro.test.ts).
'use strict'
const fs = require('node:fs')
const path = require('node:path')

const norm = process.platform === 'win32' ? (s) => s.toLowerCase() : (s) => s

/** Resolve `partes` dentro de `raiz`. Lança se sair da raiz, tiver fluxo ADS (a:b) ou algum pedaço existente for link/junção. */
function caminhoSeguro(raiz, ...partes) {
  const base = path.resolve(raiz)
  for (const p of partes.map(String)) {
    if (path.isAbsolute(p) || /^[a-z]:/i.test(p) || p.includes('\0')) throw new Error('caminho-fora-da-raiz')
    if (/:/.test(p)) throw new Error('caminho-invalido')
  }
  const alvo = path.resolve(base, ...partes.map(String))
  const prefixo = base.endsWith(path.sep) ? base : base + path.sep
  if (norm(alvo) !== norm(base) && !norm(alvo).startsWith(norm(prefixo))) throw new Error('caminho-fora-da-raiz')
  const resto = path.relative(base, alvo)
  let atual = base
  for (const p of ['', ...(resto ? resto.split(path.sep) : [])]) {
    atual = p ? path.join(atual, p) : atual
    let st
    try { st = fs.lstatSync(atual) } catch (e) { if (e.code === 'ENOENT') break; throw e }
    if (st.isSymbolicLink()) throw new Error('caminho-com-link')
  }
  return alvo
}

// Hosts oficiais. Acrescentar é mudar o código, nunca aceitar URL de dado.
const HOSTS_OFICIAIS = Object.freeze(['claude.ai', 'www.claude.ai', 'docs.claude.com', 'support.claude.com', 'github.com', 'vercel.com'])

// Pagamento: a compra de dentro do app abre SÓ a página de pagamento da Stripe (lista separada da dos sites oficiais).
// Compra de dentro do app (15/12/2026): no Brasil, boleto e cartão abrem a fatura do Asaas; em dólar, a Stripe.
// Luiz (24/12/2026): os sites dos links do passo a passo (src/app/links-do-passo.ts) — a lista fixa; o teste seguro-links confere.
const HOSTS_DOS_PASSOS = Object.freeze(['sandbox.asaas.com', 'www.asaas.com', 'supabase.com', 'dashboard.stripe.com', 'app.z-api.io', 'resend.com'])

const HOSTS_PAGAMENTO = Object.freeze(['checkout.stripe.com', 'www.asaas.com'])

/** Valida (https, sem usuário/senha, sem porta, host na allowlist). Devolve a URL normalizada ou lança. */
function urlOficial(url, hosts = HOSTS_OFICIAIS) {
  let u
  try { u = new URL(String(url)) } catch { throw new Error('url-invalida') }
  if (u.protocol !== 'https:' || u.username || u.password || u.port !== '' || !hosts.includes(u.hostname.toLowerCase())) throw new Error('host-nao-permitido')
  return u.toString()
}

/**
 * Links que a janela do Atlas pode abrir no navegador do computador (Rafael, 28/11/2026: "Mandar pelo WhatsApp" e "Abrir o
 * sistema" não faziam nada, porque a janela negava todo link novo). Só https, sem usuário/senha/porta, e só: WhatsApp
 * (wa.me), o endereço grátis da Vercel (*.vercel.app), o domínio próprio do sistema (.com.br) os sites oficiais e a página de planos do Atlas.
 * Devolve a URL normalizada ou null.
 */
function linkParaFora(url) {
  let u
  try { u = new URL(String(url)) } catch { return null }
  if (u.protocol !== 'https:' || u.username || u.password || u.port !== '') return null
  const h = u.hostname.toLowerCase()
  const ok = h === 'wa.me' || h === 'api.whatsapp.com' || /^[a-z0-9-]+\.vercel\.app$/.test(h) || /^(?:www\.)?[a-z0-9-]+\.com\.br$/.test(h) || HOSTS_OFICIAIS.includes(h) || HOSTS_DOS_PASSOS.includes(h) || h === 'atlas-ia.app.br' || h === 'use-atlas-ai.com'
  return ok ? u.toString() : null
}

module.exports = { caminhoSeguro, urlOficial, linkParaFora, HOSTS_OFICIAIS, HOSTS_PAGAMENTO }
