// Entrar no Supabase pelo navegador, sem criar chave à mão (Luiz, 03/12/2026: "o Atlas vai ser usado por completos leigos").
//
// É o MESMO login automático da ferramenta oficial do Supabase (`supabase login`, desde a 1.114.0), feito aqui porque ela só roda
// num terminal de verdade:
//  1. o Atlas cria um par de chaves (ECDH P-256) e um número de sessão, e abre
//     https://supabase.com/dashboard/cli/login?session_id=…&token_name=…&public_key=… (nada secreto no endereço);
//  2. a pessoa entra na conta dela no site e o site mostra um código curto;
//  3. com o código, o Atlas busca em https://api.supabase.com/platform/cli/login/<sessão>?device_code=<código> a chave que o
//     Supabase criou, CIFRADA para a chave pública deste computador (AES-256-GCM; os últimos 16 bytes são a conferência);
//  4. o Atlas decifra em memória e entrega a `guardarChave` (contas-cli: confere com o Supabase e guarda no cofre do sistema).
// A chave nunca vai a arquivo, log, linha de comando nem ao servidor do Atlas. Um pedido vale 15 minutos e uma vez só.
//
// COMO TESTAR: `node --test app/adaptadores/supabase-login.teste.cjs` (um Supabase de mentira cifra a chave do mesmo jeito).
'use strict'
const crypto = require('node:crypto')
const os = require('node:os')

const PAINEL = 'https://supabase.com/dashboard/cli/login'
const API = 'https://api.supabase.com/platform/cli/login'
const VALE_MS = 15 * 60_000
const RE_CODIGO = /^[A-Za-z0-9-]{4,64}$/
const RE_CHAVE = /^sbp_[A-Za-z0-9_]{20,200}$/
const RE_HEX = /^[0-9a-f]+$/i

function criarSupabaseLogin({ buscar = globalThis.fetch, guardarChave, agora = () => Date.now(), computador = os.hostname() } = {}) {
  let pedido = null // { ecdh, sessao, em }
  const nomeDoComputador = String(computador || 'computador').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 30) || 'computador'
  return {
    /** Começa uma entrada nova (a anterior deixa de valer) e devolve o endereço para abrir no navegador. */
    iniciar() {
      const ecdh = crypto.createECDH('prime256v1')
      ecdh.generateKeys()
      const sessao = crypto.randomUUID()
      pedido = { ecdh, sessao, em: agora() }
      const q = new URLSearchParams({ session_id: sessao, token_name: `atlas_${nomeDoComputador}_${Math.floor(agora() / 1000)}`, public_key: ecdh.getPublicKey('hex', 'uncompressed') })
      return { url: `${PAINEL}?${q}` }
    },
    /** O código que apareceu no site. { ok: true } ou { ok: false, motivo: 'sem-pedido' | 'codigo' | 'sem-internet' | 'resposta' | <motivo de guardarChave> }. */
    async confirmar(bruto) {
      if (!pedido || agora() - pedido.em > VALE_MS) { pedido = null; return { ok: false, motivo: 'sem-pedido' } }
      const codigo = String(bruto ?? '').trim()
      if (!RE_CODIGO.test(codigo)) return { ok: false, motivo: 'codigo' }
      let r
      try { r = await buscar(`${API}/${pedido.sessao}?device_code=${encodeURIComponent(codigo)}`, { headers: { Accept: 'application/json', 'User-Agent': 'atlas' }, redirect: 'error', signal: AbortSignal.timeout(15_000) }) } catch { return { ok: false, motivo: 'sem-internet' } }
      if (!r || r.status >= 500) return { ok: false, motivo: 'sem-internet' }
      if (!r.ok) return { ok: false, motivo: 'codigo' }
      let chave = null
      try {
        const j = await r.json()
        if (![j.access_token, j.public_key, j.nonce].every((x) => typeof x === 'string' && RE_HEX.test(x) && x.length <= 4000) || j.access_token.length <= 32) return { ok: false, motivo: 'resposta' }
        const segredo = pedido.ecdh.computeSecret(Buffer.from(j.public_key, 'hex'))
        const d = crypto.createDecipheriv('aes-256-gcm', segredo, Buffer.from(j.nonce, 'hex'))
        d.setAuthTag(Buffer.from(j.access_token.slice(-32), 'hex'))
        chave = Buffer.concat([d.update(Buffer.from(j.access_token.slice(0, -32), 'hex')), d.final()]).toString('utf8')
      } catch { return { ok: false, motivo: 'resposta' } }
      if (!RE_CHAVE.test(chave)) return { ok: false, motivo: 'resposta' }
      pedido = null // vale uma vez
      const g = await guardarChave(chave)
      return g && g.ok ? { ok: true } : { ok: false, motivo: (g && g.motivo) || 'recusada' }
    },
  }
}

/**
 * O código curto que o site do Supabase mostra depois que a pessoa entra (Luiz, 04/12/2026: o cliente só entra na conta; o Atlas
 * lê o código sozinho). Só vale na página de entrada do Supabase. Primeiro o do endereço (?device_code=…), depois o que, no texto
 * da página, parece código (8 letras e números com pelo menos um número). No máximo 4 candidatos.
 */
function codigosDaPagina(url, texto) {
  let u = null
  try { u = new URL(String(url)) } catch { return [] }
  if (u.protocol !== 'https:' || u.hostname !== 'supabase.com' || !u.pathname.replace(/\/+$/, '').endsWith('/dashboard/cli/login')) return []
  const achados = []
  const por = (c) => { if (typeof c === 'string' && /^[A-Za-z0-9]{6,12}$/.test(c) && /\d/.test(c) && !achados.includes(c) && achados.length < 4) achados.push(c) }
  por(u.searchParams.get('device_code'))
  const palavras = String(texto || '').slice(0, 6000).split(/[^A-Za-z0-9]+/)
  for (const p of palavras) if (/^[0-9a-f]{8}$/i.test(p)) por(p)
  return achados
}

/** Confirma sozinho os códigos que aparecem (cada um uma vez, no máximo 6 tentativas por entrada) e avisa quando liga. */
/** A pessoa já entrou no Supabase, mas está no painel (o site não voltou para a página do código)? */
function noPainelDoSupabase(url) {
  try { const u = new URL(String(url)); return u.protocol === 'https:' && u.hostname === 'supabase.com' && /^\/dashboard\/(organizations|projects|org\/|project\/|account)/.test(u.pathname) } catch { return false }
}

function criarLeitorDeCodigo({ confirmar, aoLigar, voltar = null }) {
  let voltas = 0
  const tentados = new Set()
  let ligado = false
  let ocupado = false
  return {
    async olhar(url, texto) {
      if (ligado || ocupado) return
      ocupado = true
      try {
        // Entrou e caiu no painel: volta sozinho para a página do código (no máximo 2 vezes, para não brigar com a pessoa).
        if (voltar && voltas < 2 && noPainelDoSupabase(url)) { voltas++; try { voltar() } catch { /* a tela tem "Abrir a página de novo" */ } return }
        for (const c of codigosDaPagina(url, texto)) {
          if (tentados.has(c) || tentados.size >= 6) continue
          tentados.add(c)
          let r = null
          try { r = await confirmar(c) } catch { r = null }
          if (r && r.ok) { ligado = true; try { aoLigar() } catch { /* a tela confere sozinha */ } return }
          if (!r || r.motivo === 'sem-internet') tentados.delete(c) // não foi o código que errou: tenta de novo na próxima batida
          if (r && r.motivo === 'sem-pedido') return
        }
      } finally { ocupado = false }
    },
    situacao: () => ({ ligado }),
  }
}

module.exports = { criarSupabaseLogin, PAINEL, codigosDaPagina, criarLeitorDeCodigo }
