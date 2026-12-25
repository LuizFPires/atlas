// Rede do "Colocar no ar" (no-ar.cjs), com a mesma cerca de nomes.cjs: host fixo, DNS conferido na conexão (só IP público),
// https na porta 443, sem seguir redirecionamento, tempo e tamanho limitados.
//  pedirApiSupabase(metodo, caminho, corpo, token): SÓ api.supabase.com, caminho /v1/... fixo do adaptador. O token vai no cabeçalho
//    (nunca no endereço) e nunca aparece em erro. Resposta 2xx = JSON; outra = erro curto ('supabase-<código>').
//  sondarDominio(dominio): só https://<domínio .br do cliente>/ (M57, o cadeado chegou?).
//  sondarSite(url): SÓ https://<nome>.vercel.app/ (ou a mesma origem). Devolve status, cabeçalhos e até 200 KB do corpo.
'use strict'
const https = require('node:https')
const { criarLookupSeguro } = require('./nomes.cjs')

const HOST_API = 'api.supabase.com'
// Fly.io (29/11/2026): só para conferir a chave que a pessoa colou (lista os apps da organização pessoal).
const HOST_FLY = 'api.machines.dev'
const HOST_VERCEL = 'api.vercel.com'
// Fly.io (21/12/2026): só a pergunta "a organização pessoal tem cartão?" (API GraphQL do próprio Fly.io, a que a ferramenta deles usa).
const HOST_FLY_GRAPHQL = 'api.fly.io'
const PERGUNTA_CARTAO = 'query { organization(slug: "personal") { isCreditCardSaved } }'
const SITE = /^https:\/\/([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)\.vercel\.app\/?$/

function pedir({ host, metodo, caminho, corpo = null, form = null, cabecalhos = {}, timeoutMs = 20_000, maxCorpo = 1_000_000, lookup = criarLookupSeguro(), cliente = https }) {
  return new Promise((resolve, reject) => {
    let fim = false
    const acabar = (fn, v) => { if (fim) return; fim = true; clearTimeout(t); fn(v) }
    // `form` (Stripe): corpo de formulário; senão, JSON.
    const dados = form !== null ? Buffer.from(String(form), 'utf8') : corpo === null ? null : Buffer.from(JSON.stringify(corpo), 'utf8')
    const req = cliente.request({
      protocol: 'https:', host, port: 443, path: caminho, method: metodo, agent: false, lookup, timeout: timeoutMs, maxHeaderSize: 16384,
      headers: { 'User-Agent': 'Atlas', Connection: 'close', ...(dados ? { 'Content-Type': form !== null ? 'application/x-www-form-urlencoded' : 'application/json', 'Content-Length': dados.length } : {}), ...cabecalhos },
    }, (res) => {
      let texto = ''
      res.setEncoding('utf8')
      res.on('data', (d) => { if (texto.length < maxCorpo) texto += d })
      res.on('end', () => acabar(resolve, { status: res.statusCode || 0, cabecalhos: res.headers || {}, corpo: texto.slice(0, maxCorpo) }))
      res.on('error', () => acabar(reject, new Error('falhou')))
    })
    const t = setTimeout(() => { req.destroy(); acabar(reject, new Error('timeout')) }, timeoutMs)
    req.on('timeout', () => { req.destroy(); acabar(reject, new Error('timeout')) })
    req.on('error', () => acabar(reject, new Error('falhou')))
    if (dados) req.write(dados)
    req.end()
  })
}

// Pagamento da obra na conta do cliente (30/11/2026): SÓ estes caminhos (conferir a chave e criar o webhook).
const CAMINHOS_PAGAMENTO = {
  stripe: { GET: ['/v1/balance'], POST: ['/v1/webhook_endpoints'] },
  asaas: { GET: ['/v3/customers?limit=1'], POST: ['/v3/webhooks'] },
}
/** Stripe (Bearer, formulário) ou Asaas (access_token, JSON; o ambiente da chave decide o host). A chave nunca vai no erro. */
async function pedirApiPagamento(gateway, teste, metodo, caminho, chave, corpo, { enviar = pedir } = {}) {
  const lista = Object.prototype.hasOwnProperty.call(CAMINHOS_PAGAMENTO, gateway) ? CAMINHOS_PAGAMENTO[gateway] : null
  if (!lista) throw new Error('gateway-invalido')
  if (!(Object.prototype.hasOwnProperty.call(lista, metodo) ? lista[metodo] : []).includes(caminho)) throw new Error('caminho-invalido')
  if (typeof chave !== 'string' || !chave) throw new Error('sem-token')
  let r
  if (gateway === 'stripe') {
    const form = corpo ? Object.entries(corpo).flatMap(([k, v]) => (Array.isArray(v) ? v.map((x) => `${encodeURIComponent(`${k}[]`)}=${encodeURIComponent(x)}`) : [`${encodeURIComponent(k)}=${encodeURIComponent(v)}`])).join('&') : null
    r = await enviar({ host: 'api.stripe.com', metodo, caminho, form, cabecalhos: { Accept: 'application/json', Authorization: `Bearer ${chave}` } })
  } else {
    r = await enviar({ host: teste ? 'api-sandbox.asaas.com' : 'api.asaas.com', metodo, caminho, corpo: corpo ?? null, cabecalhos: { Accept: 'application/json', access_token: chave } })
  }
  if (r.status < 200 || r.status >= 300) throw new Error(`pagamento-${r.status}`)
  try { return JSON.parse(r.corpo || 'null') } catch { throw new Error('pagamento-resposta') }
}

async function pedirApiSupabase(metodo, caminho, corpo, token, { enviar = pedir } = {}) {
  if (!['GET', 'POST', 'PATCH'].includes(metodo)) throw new Error('metodo-invalido')
  if (typeof caminho !== 'string' || !/^\/v1\/[a-z0-9/_-]+(\?reveal=true)?$/.test(caminho) || caminho.includes('..')) throw new Error('caminho-invalido')
  // PATCH só para a configuração de login do projeto (links de senha e envio de e-mail).
  if (metodo === 'PATCH' && !/^\/v1\/projects\/[a-z0-9]{10,40}\/config\/auth$/.test(caminho)) throw new Error('caminho-invalido')
  if (typeof token !== 'string' || !token) throw new Error('sem-token')
  const r = await enviar({ host: HOST_API, metodo, caminho, corpo, cabecalhos: { Accept: 'application/json', Authorization: `Bearer ${token}` } })
  if (r.status < 200 || r.status >= 300) {
    // Conta grátis com 2 projetos ativos (limite do Supabase): motivo próprio, para a tela dizer o que fazer (26/11/2026).
    if ((r.status === 400 || r.status === 402) && /maximum limits?.{0,80}free projects?|free project limit/i.test(String(r.corpo || '').slice(0, 2000))) throw new Error('supabase-limite-gratis')
    // O motivo do Supabase (ex.: o erro do SQL) vai junto para a tela; o token nunca está na resposta.
    let msg = ''
    try { const j = JSON.parse(r.corpo || '{}'); msg = String((j && (j.message || j.error || j.msg)) || '') } catch { msg = String(r.corpo || '') }
    throw Object.assign(new Error(`supabase-${r.status}`), msg ? { detalhe: msg.slice(0, 1500) } : {})
  }
  try { return JSON.parse(r.corpo || 'null') } catch { throw new Error('supabase-resposta') }
}

/** Fly.io: SÓ GET em api.machines.dev/v1/apps?org_slug=<org>. A chave vai no cabeçalho (FlyV1 … ou Bearer), nunca no erro. */
/** A chave do Fly.io como ele espera: a do painel começa com "FlyV1 "; quem colou só o pedaço "fm2_…" ganha o começo. */
const chaveFlyInteira = (c) => (typeof c === 'string' && /^fm\d_/.test(c) ? `FlyV1 ${c}` : c)

/** Vercel (Luiz, 11/12/2026 20h36): só a pergunta "de quem é esta chave?" (GET /v2/user), para conferir a chave colada. */
async function pedirApiVercel(metodo, caminho, token, { enviar = pedir } = {}) {
  if (metodo !== 'GET' || caminho !== '/v2/user') throw new Error('caminho-invalido')
  if (typeof token !== 'string' || !/^[A-Za-z0-9_-]{20,200}$/.test(token)) throw new Error('sem-token')
  const r = await enviar({ host: HOST_VERCEL, metodo, caminho, cabecalhos: { Accept: 'application/json', Authorization: `Bearer ${token}` } })
  if (r.status < 200 || r.status >= 300) throw new Error(`vercel-${r.status}`)
  try { return JSON.parse(r.corpo || 'null') } catch { throw new Error('vercel-resposta') }
}

/** true/false = o Fly.io disse se há cartão; null = não deu para saber (nunca vira aviso falso). A chave só no cabeçalho. */
async function cartaoFly(token, { enviar = pedir } = {}) {
  if (typeof token !== 'string' || !token) return null
  try {
    const r = await enviar({ host: HOST_FLY_GRAPHQL, metodo: 'POST', caminho: '/graphql', corpo: { query: PERGUNTA_CARTAO },
      cabecalhos: { Accept: 'application/json', 'Content-Type': 'application/json', Authorization: `Bearer ${chaveFlyInteira(token)}` } })
    if (r.status < 200 || r.status >= 300) return null
    const v = JSON.parse(r.corpo || 'null')?.data?.organization?.isCreditCardSaved
    return typeof v === 'boolean' ? v : null
  } catch { return null }
}

async function pedirApiFly(metodo, caminho, token, { enviar = pedir } = {}) {
  if (metodo !== 'GET') throw new Error('metodo-invalido')
  if (typeof caminho !== 'string' || !/^\/v1\/apps\?org_slug=[a-z0-9-]{1,63}$/.test(caminho)) throw new Error('caminho-invalido')
  if (typeof token !== 'string' || !token) throw new Error('sem-token')
  // Eduardo, 04/12/2026 ("O Fly.io não aceitou esta chave" com a chave recém-criada no painel): o Fly.io pede a chave como
  // "Bearer", com o começo "FlyV1 " junto (fly.io/auth.md). O Atlas mandava "FlyV1 fm2_…" sem o "Bearer". Agora vai do jeito
  // da documentação; se for recusada, tenta o jeito antigo antes de dizer que a chave é ruim. Quem colou só "fm2_…" ganha o começo.
  const inteira = chaveFlyInteira(token)
  const jeitos = inteira.startsWith('FlyV1 ') ? [`Bearer ${inteira}`, inteira] : [`Bearer ${inteira}`]
  let r = null
  for (const autorizacao of jeitos) {
    r = await enviar({ host: HOST_FLY, metodo, caminho, cabecalhos: { Accept: 'application/json', Authorization: autorizacao } })
    if (r.status !== 401 && r.status !== 403) break
  }
  if (r.status < 200 || r.status >= 300) throw new Error(`fly-${r.status}`)
  try { return JSON.parse(r.corpo || 'null') } catch { throw new Error('fly-resposta') }
}

/** Avisos (29/11/2026): SÓ POST https://<ref>.supabase.co/functions/v1/avisos-enviar, com o token do relógio no cabeçalho. */
async function chamarFuncao(ref, nome, corpo, token, { enviar = pedir } = {}) {
  if (typeof ref !== 'string' || !/^[a-z0-9]{10,40}$/.test(ref) || nome !== 'avisos-enviar') throw new Error('caminho-invalido')
  if (typeof token !== 'string' || !/^[A-Za-z0-9_-]{40,}$/.test(token)) throw new Error('sem-token')
  const r = await enviar({ host: `${ref}.supabase.co`, metodo: 'POST', caminho: `/functions/v1/${nome}`, corpo: corpo || {}, cabecalhos: { Accept: 'application/json', 'x-atlas-cron': token } })
  if (r.status < 200 || r.status >= 300) throw new Error(`avisos-${r.status}`)
  try { return JSON.parse(r.corpo || 'null') } catch { throw new Error('avisos-resposta') }
}

// Conta do dono (primeiro acesso): SÓ https://<ref>.supabase.co/auth/v1/admin/users. A chave secreta vai no cabeçalho, nunca
// no endereço nem no erro.
async function pedirAuthSupabase(ref, metodo, caminho, corpo, chave, { enviar = pedir } = {}) {
  if (typeof ref !== 'string' || !/^[a-z0-9]{10,40}$/.test(ref)) throw new Error('caminho-invalido')
  // POST cria a conta do dono; GET lista (para achar a conta pelo e-mail); PUT grava a senha que o dono digitou no Atlas.
  const ok = (metodo === 'POST' && caminho === '/auth/v1/admin/users')
    || (metodo === 'GET' && /^\/auth\/v1\/admin\/users\?page=\d{1,3}&per_page=\d{1,4}$/.test(caminho))
    || (metodo === 'PUT' && /^\/auth\/v1\/admin\/users\/[0-9a-f-]{36}$/.test(caminho))
    // DELETE: só para apagar a conta de TESTE que o Atlas cria para conferir o acesso do dono (conferir-dono.cjs).
    || (metodo === 'DELETE' && /^\/auth\/v1\/admin\/users\/[0-9a-f-]{36}$/.test(caminho))
  if (!['POST', 'GET', 'PUT', 'DELETE'].includes(metodo)) throw new Error('metodo-invalido')
  if (!ok) throw new Error('caminho-invalido')
  if (typeof chave !== 'string' || !chave) throw new Error('sem-token')
  const r = await enviar({ host: `${ref}.supabase.co`, metodo, caminho, corpo, cabecalhos: { Accept: 'application/json', apikey: chave, Authorization: `Bearer ${chave}` } })
  if (r.status < 200 || r.status >= 300) {
    let msg = ''
    try { const j = JSON.parse(r.corpo || '{}'); msg = String((j && (j.error_code || j.code || j.msg || j.message || j.error)) || '') } catch { msg = '' }
    throw Object.assign(new Error(`supabase-${r.status}`), msg ? { detalhe: msg.replace(/[\w.+-]+@[\w.-]+/g, '[e-mail]').slice(0, 200) } : {})
  }
  try { return JSON.parse(r.corpo || 'null') } catch { return null }
}

async function sondarSite(url, { enviar = pedir } = {}) {
  const m = SITE.exec(String(url))
  if (!m) throw new Error('site-invalido')
  return enviar({ host: `${m[1]}.vercel.app`, metodo: 'GET', caminho: '/', cabecalhos: { Accept: 'text/html' }, maxCorpo: 200_000 })
}

// M57: https://<domínio do cliente>/ — só domínio do Registro.br (dominio.cjs valida), sem seguir redirect, IP público.
async function sondarDominio(dominio, { enviar = pedir } = {}) {
  const { dominioValido } = require('./dominio.cjs')
  if (!dominioValido(dominio)) throw new Error('dominio-invalido')
  return enviar({ host: dominio, metodo: 'GET', caminho: '/', cabecalhos: { Accept: 'text/html' }, maxCorpo: 1000 })
}

// Segurança das obras (05/12/2026): o Atlas TENTA ler uma tabela de fora, sem login, só com a chave pública, como um estranho faria.
// Só GET em <ref>.supabase.co/rest/v1/<tabela>, 1 linha. Devolve só o status e quantas linhas vieram: o conteúdo nunca sai daqui.
async function lerDeForaSupabase(ref, chave, tabela, { enviar = pedir } = {}) {
  if (typeof ref !== 'string' || !/^[a-z0-9]{10,40}$/.test(ref) || typeof tabela !== 'string' || !/^[a-z_][a-z0-9_]{0,62}$/i.test(tabela)) throw new Error('caminho-invalido')
  if (typeof chave !== 'string' || !chave) throw new Error('sem-token')
  const r = await enviar({ host: `${ref}.supabase.co`, metodo: 'GET', caminho: `/rest/v1/${tabela}?select=*&limit=1`, cabecalhos: { Accept: 'application/json', apikey: chave, Authorization: `Bearer ${chave}` }, maxCorpo: 50_000 })
  let linhas = 0
  if (r.status === 200) { try { const j = JSON.parse(r.corpo || '[]'); linhas = Array.isArray(j) ? j.length : 0 } catch { linhas = /^\s*\[\s*\{/.test(String(r.corpo || '')) ? 1 : 0 } }
  return { status: r.status, linhas }
}

// Teste do vizinho (06/12/2026, teste-vizinho.cjs): o Atlas entra com uma conta de TESTE dele (nunca de gente de verdade) e
// tenta ler, mudar e apagar. Só https://<ref>.supabase.co; mudar e apagar só com filtro por id (nunca a tabela inteira).
const RE_CONTA_TESTE = /^teste-atlas-[a-z0-9_-]{1,20}-[a-f0-9]{6}@example\.com$/i
async function entrarSupabase(ref, chave, email, senha, { enviar = pedir } = {}) {
  if (typeof ref !== 'string' || !/^[a-z0-9]{10,40}$/.test(ref)) throw new Error('caminho-invalido')
  if (typeof email !== 'string' || !RE_CONTA_TESTE.test(email) || typeof senha !== 'string' || !senha) throw new Error('conta-invalida')
  if (typeof chave !== 'string' || !chave) throw new Error('sem-token')
  const r = await enviar({ host: `${ref}.supabase.co`, metodo: 'POST', caminho: '/auth/v1/token?grant_type=password', corpo: { email, password: senha }, cabecalhos: { Accept: 'application/json', apikey: chave }, maxCorpo: 50_000 })
  if (r.status < 200 || r.status >= 300) throw new Error(`supabase-${r.status}`)
  let jwt = null
  try { jwt = JSON.parse(r.corpo || '{}').access_token } catch { jwt = null }
  if (typeof jwt !== 'string' || !jwt) throw new Error('supabase-sem-sessao')
  return jwt
}
/** portador: o JWT da conta de teste, ou a chave secreta do servidor (só para a faxina da linha de teste). */
async function restDaObra(ref, chave, portador, metodo, tabela, filtro, corpo, { enviar = pedir } = {}) {
  if (!['GET', 'POST', 'PATCH', 'DELETE'].includes(metodo)) throw new Error('metodo-invalido')
  if (typeof ref !== 'string' || !/^[a-z0-9]{10,40}$/.test(ref) || typeof tabela !== 'string' || !/^[a-z_][a-z0-9_]{0,62}$/i.test(tabela)) throw new Error('caminho-invalido')
  const porId = typeof filtro === 'string' && /^id=eq\.[\w-]{1,64}$/.test(filtro)
  if (filtro !== null && filtro !== undefined && !porId) throw new Error('caminho-invalido')
  if ((metodo === 'PATCH' || metodo === 'DELETE') && !porId) throw new Error('caminho-invalido') // nunca a tabela inteira
  if (metodo === 'POST' && porId) throw new Error('caminho-invalido')
  if (typeof chave !== 'string' || !chave || typeof portador !== 'string' || !portador) throw new Error('sem-token')
  const caminho = `/rest/v1/${tabela}${porId ? `?${filtro}` : metodo === 'GET' ? '?select=*&limit=5' : ''}`
  const cabecalhos = { Accept: 'application/json', apikey: chave, Authorization: `Bearer ${portador}`, ...(metodo === 'GET' ? {} : { Prefer: 'return=representation' }) }
  const r = await enviar({ host: `${ref}.supabase.co`, metodo, caminho, corpo: metodo === 'POST' || metodo === 'PATCH' ? corpo : null, cabecalhos, maxCorpo: 200_000 })
  let linhas = []
  if (r.status >= 200 && r.status < 300) { try { const j = JSON.parse(r.corpo || '[]'); linhas = Array.isArray(j) ? j : [] } catch { linhas = [] } }
  return { status: r.status, linhas }
}

// A Ajuda confere o servidor da obra (Luiz, 25/12/2026). SÓ leitura: quantas chamadas cada função recebeu nas últimas 24 h, quantas
// deram erro, o último status e a hora da última. SQL FIXO (ClickHouse, endpoint de logs do Supabase), sem IP, usuário nem cabeçalho.
const SQL_FUNCOES = "select log_attributes['request.pathname'] as caminho, count() as chamadas, countIf(toInt32OrZero(log_attributes['response.status_code']) >= 400) as erros, max(timestamp) as ultima, argMax(log_attributes['response.status_code'], timestamp) as ultimo_status from logs where source = 'function_edge_logs' and log_attributes['request.method'] != 'OPTIONS' group by caminho order by ultima desc limit 40"
async function logsDasFuncoes(ref, token, { enviar = pedir, agora = () => Date.now() } = {}) {
  if (typeof ref !== 'string' || !/^[a-z0-9]{10,40}$/.test(ref)) throw new Error('ref-invalida')
  if (typeof token !== 'string' || !token) throw new Error('sem-token')
  const fim = agora()
  const q = new URLSearchParams({ sql: SQL_FUNCOES, iso_timestamp_start: new Date(fim - (23 * 60 + 55) * 60_000).toISOString(), iso_timestamp_end: new Date(fim).toISOString() })
  const r = await enviar({ host: HOST_API, metodo: 'GET', caminho: `/v1/projects/${ref}/analytics/endpoints/logs?${q}`, timeoutMs: 8_000, cabecalhos: { Accept: 'application/json', Authorization: `Bearer ${token}` } })
  if (r.status < 200 || r.status >= 300) throw new Error(`supabase-${r.status}`)
  let j
  try { j = JSON.parse(r.corpo || 'null') } catch { throw new Error('supabase-resposta') }
  if (!j || !Array.isArray(j.result)) throw new Error('supabase-resposta')
  return j.result
}

module.exports = { logsDasFuncoes, SQL_FUNCOES, cartaoFly, pedirApiVercel, HOST_VERCEL, entrarSupabase, restDaObra, lerDeForaSupabase, chamarFuncao, pedirApiPagamento, pedirApiFly, chaveFlyInteira, HOST_FLY, pedirApiSupabase, pedirAuthSupabase, sondarSite, sondarDominio, pedir, HOST_API }
