// Navegador de verdade dentro do Atlas, na tela das contas (pedido do Luiz, 23/11/2026: "abrir o browser de verdade nessa tela
// lateral do Atlas, para o usuário fazer tudo sem sair do Atlas"). O guia fica à esquerda; o site real (GitHub, Supabase, Vercel,
// Stripe) à direita. O Claude NÃO entra aqui: o login dele continua no Chrome do cliente (já costuma estar logado lá).
//
// SEGURANÇA
//  - Um navegador só, isolado (main.cjs cria com partition própria 'persist:atlas-contas', sandbox, sem preload, sem Node, sem
//    permissões de câmera/microfone/arquivo). O Atlas não injeta script nem lê o que a pessoa digita: a senha vai direto ao site.
//    Só acrescenta ESTILO (realceDoSite) para acender o campo e o botão certos nas páginas de ligar um aparelho.
//  - Só abre os sites das contas (urlPermitida: https e domínio exato ou subdomínio da lista). Qualquer outro endereço (ex.:
//    "entrar com o Google", que o Google bloqueia dentro de apps) vai para o navegador do computador (abrirFora).
//  - O endereço inicial de cada conta é fixo aqui (SITES); a tela só diz QUAL conta.
//
// DETECÇÃO (contaPronta): Supabase e Vercel quando a pessoa chega no painel; GitHub quando o login está feito (cookie logged_in
// do próprio navegador embutido, lido em main.cjs). A tela recebe { conta, url, pronta } a cada página e avança o passo sozinha.
//
// COMO TESTAR: `node --test app/adaptadores/navegador.teste.cjs`. No Windows: Obra nova → … → As contas: o site abre na metade
// direita; criar a conta do GitHub; ao entrar, o passo fica verde sozinho.
'use strict'

const SITES = {
  github: 'https://github.com/signup',
  supabase: 'https://supabase.com/dashboard/sign-in',
  hosp: 'https://vercel.com/signup',
  pag: 'https://dashboard.stripe.com/register',
  // Fly.io (Luiz, 29/11/2026): só na obra que precisa de um robô ligado o tempo todo.
  fly: 'https://fly.io/app/sign-up',
  // Pagamento da obra na conta do cliente (30/11/2026): só na obra que cobra. A conta é dele, no nome dele.
  asaas: 'https://www.asaas.com/onboarding/createAccount',
  stripe: 'https://dashboard.stripe.com/register',
}
// Quem já tem a conta (Igor, 27/12/2026): nunca a página de criar conta, nem ao tocar em voltar. As outras seguem em SITES.
const SITES_ENTRAR = { github: 'https://github.com/login', hosp: 'https://vercel.com/login', pag: 'https://dashboard.stripe.com/login', stripe: 'https://dashboard.stripe.com/login', fly: 'https://fly.io/app/sign-in', asaas: 'https://www.asaas.com/login' }
const siteDa = (conta, jaTem) => (jaTem === true && SITES_ENTRAR[conta]) || SITES[conta]
// M58: guias clique por clique com o site de verdade ao lado. Google (bloqueia login dentro de apps) e Apple (é no iPhone) não abrem aqui.
const GUIAS_SITE = {
  registro: 'https://registro.br/painel/',
  stripe: 'https://dashboard.stripe.com/register',
  asaas: 'https://www.asaas.com/onboarding/createAccount',
  // Parada da chave de pagamento (10/12/2026): o site da chave abre ao lado e a pessoa cola a chave no próprio guia.
  'asaas-teste': 'https://sandbox.asaas.com/login',
  'asaas-conta': 'https://www.asaas.com/login',
  'stripe-chaves-teste': 'https://dashboard.stripe.com/test/apikeys',
  'stripe-chaves': 'https://dashboard.stripe.com/apikeys',
  // Ajuda do Atlas (Luiz, 21/12/2026): a "página certa" abre aqui dentro, com os passos ao lado, em vez do navegador comum.
  'github-apps': 'https://github.com/settings/installations',
  'github-inicio': 'https://github.com',
  'vercel-novo': 'https://vercel.com/new',
  'vercel-painel': 'https://vercel.com/dashboard',
  'supabase-painel': 'https://supabase.com/dashboard',
  // Plano do Supabase (21/12/2026): a cobrança da organização ("_" = o Supabase pergunta qual, ou abre a única).
  'supabase-plano': 'https://supabase.com/dashboard/org/_/billing',
}
const DOMINIOS = ['github.com', 'supabase.com', 'vercel.com', 'stripe.com', 'registro.br', 'asaas.com', 'resend.com', 'fly.io']

function urlPermitida(url) {
  let u
  try { u = new URL(String(url)) } catch { return false }
  if (u.protocol !== 'https:') return false
  return DOMINIOS.some((d) => u.hostname === d || u.hostname.endsWith(`.${d}`))
}

function contaPronta(conta, url, logadoGithub) {
  let u
  try { u = new URL(String(url)) } catch { return false }
  const p = u.pathname
  if (conta === 'supabase') return u.hostname === 'supabase.com' && p.startsWith('/dashboard') && !/^\/dashboard\/(sign-in|sign-up|forgot-password)/.test(p)
  if (conta === 'hosp') return u.hostname === 'vercel.com' && (p.startsWith('/new') || p.startsWith('/dashboard') || /^\/[a-z0-9-]+-projects(\/|$)/.test(p))
  if (conta === 'github') return u.hostname === 'github.com' && logadoGithub === true && !/^\/(signup|login|session|sessions)/.test(p)
  if (conta === 'fly') return u.hostname === 'fly.io' && p.startsWith('/dashboard')
  if (conta === 'asaas') return /(^|\.)asaas\.com$/.test(u.hostname) && !/^\/(onboarding|login)/.test(p) && p !== '/'
  if (conta === 'stripe') return u.hostname === 'dashboard.stripe.com' && !/^\/(register|login|confirm)/.test(p)
  if (conta === 'pag') return u.hostname === 'dashboard.stripe.com' && !/^\/(register|login)/.test(p)
  return false
}

// Foco nas contas (Luiz, 28/11/2026, opção A): nas páginas de ligar um aparelho, o Atlas acende o campo do código e o botão de
// seguir, para a pessoa saber onde tocar. Só estilo (insertCSS): nenhum script, nada é lido nem preenchido na página.
const ANEL = 'outline:3px solid #C6F135!important;outline-offset:4px!important;border-radius:6px!important;animation:atlasRealce 1.4s ease-in-out infinite!important'
const ANIMA = '@keyframes atlasRealce{50%{outline-offset:8px;outline-color:rgba(198,241,53,.45)}}'
function realceDoSite(url) {
  let u
  try { u = new URL(String(url)) } catch { return null }
  if (u.protocol !== 'https:') return null
  if (u.hostname === 'github.com' && /^\/login\/(device|oauth)/.test(u.pathname)) {
    return `${ANIMA} form[action*="/login/device"] input:not([type=hidden]), form[action*="/login/device"] [type=submit], form[action*="/login/oauth"] [type=submit], button[name="authorize"] { ${ANEL} }`
  }
  // Criar a conta do GitHub (Luiz, 28/11/2026): os campos (e-mail, senha, usuário) e o botão de criar ficam acesos.
  if (u.hostname === 'github.com' && /^\/signup/.test(u.pathname)) {
    return `${ANIMA} form input[type=email], form input[type=password], form input[name="user[login]"], form input#login, form [type=submit] { ${ANEL} }`
  }
  // Supabase e Vercel (Luiz, 29/11/2026): o botão "Continue with GitHub" acende. Seletores conferidos no site em 29/11/2026.
  if (u.hostname === 'supabase.com' && /^\/dashboard\/sign-(in|up)/.test(u.pathname)) {
    return `${ANIMA} fieldset div.relative:first-child > div.w-full > button[data-size="large"][type="button"] { ${ANEL} }`
  }
  if (u.hostname === 'vercel.com' && /^\/(signup|login)/.test(u.pathname)) {
    return `${ANIMA} [data-testid="login/github-button"] { ${ANEL} }`
  }
  // Fly.io: o "Sign up with GitHub" acende (a ligação com o GitHub é um link para o GitHub no próprio site). Só estilo.
  if (u.hostname === 'fly.io' && /^\/app\/sign-(up|in)/.test(u.pathname)) {
    return `${ANIMA} a[href*="github" i], button[value*="github" i], form[action*="github" i] [type=submit] { ${ANEL} }`
  }
  if (u.hostname === 'vercel.com' && /^\/(device|oauth\/device)/.test(u.pathname)) {
    return `${ANIMA} main form input:not([type=hidden]), main form [type=submit] { ${ANEL} }`
  }
  return null
}

const VAZIA_MS = 8_000
const posicaoValida = (b) => b && ['x', 'y', 'width', 'height'].every((k) => Number.isFinite(b[k]) && b[k] >= 0 && b[k] <= 20000)

/**
 * deps: { criarView() → view (loadURL, setBounds, setVisible, destruir, on(evento), voltar, recarregar, url),
 *         avisar({conta, url, pronta}), abrirFora(url), logadoNoGithub() → Promise<boolean> }
 */
function criarNavegador({ criarView, avisar, abrirFora, logadoNoGithub, depois = (f, ms) => { const t = setTimeout(() => { void f() }, ms); if (typeof t.unref === 'function') t.unref() }, repetir = (f) => { const t = setInterval(() => { void f() }, 2000); if (typeof t.unref === 'function') t.unref(); return () => clearInterval(t) } }) {
  let view = null
  let contaAtual = null
  let guiaAtual = null
  let visivel = false
  const prontas = new Set()
  // Quem abriu o endereço pode pedir para olhar a página (endereço e texto): é assim que o Atlas lê sozinho o código do Supabase.
  let observador = null
  let pararDeOlhar = null
  const olhar = async (url) => {
    const o = observador
    if (!o || !view) return
    let texto = ''
    try { if (typeof view.lerTexto === 'function') texto = String((await view.lerTexto()) || '') } catch { texto = '' }
    if (observador === o) { try { await o(String(url || ''), texto) } catch { /* quem olha não derruba o navegador */ } }
  }
  const soltarObservador = () => { observador = null; if (pararDeOlhar) { try { pararDeOlhar() } catch { /* já parou */ } pararDeOlhar = null } }

  // Página em branco (Igor, 27/12/2026): o site abriu e nada apareceu. O Atlas confere sozinho (só se há algum texto na tela) e
  // conta à tela, que oferece o caminho certo no navegador do computador. Continua conferindo: se aparecer depois, desavisa.
  const contarVazia = (url, vazia) => { if (!guiaAtual) avisar({ ...(contaAtual ? { conta: contaAtual } : {}), url: String(url).slice(0, 300), pronta: false, vazia }) }
  let vez = 0
  const conferirVazia = (url, avisou = false) => {
    if (!view || guiaAtual || typeof view.lerTexto !== 'function') return
    const minha = ++vez
    depois(async () => {
      if (minha !== vez || !view) return
      let texto = null
      try { texto = String((await view.lerTexto()) ?? '').trim() } catch { return }
      if (minha !== vez || !view) return
      if (texto) { if (avisou) contarVazia(url, false); return }
      if (!avisou) contarVazia(url, true)
      conferirVazia(url, true)
    }, VAZIA_MS)
  }

  const pagina = async (url) => {
    conferirVazia(url)
    if (observador) void olhar(url)
    const css = realceDoSite(url)
    if (css && view && typeof view.inserirCSS === 'function') { try { view.inserirCSS(css) } catch { /* página fechou */ } }
    if (guiaAtual) { avisar({ guia: guiaAtual, url: String(url).slice(0, 300), pronta: false }); return }
    // Ligar as contas (abrirEndereco): só o endereço, para a tela dar a instrução certa para a página que está aberta.
    if (!contaAtual) { avisar({ url: String(url).slice(0, 300), pronta: false }); return }
    const conta = contaAtual
    const logado = conta === 'github' ? await logadoNoGithub().catch(() => false) : false
    const pronta = contaPronta(conta, url, logado)
    if (pronta) prontas.add(conta)
    avisar({ conta, url: String(url).slice(0, 300), pronta })
  }

  function garantir() {
    if (view) return view
    view = criarView()
    const bloquearFora = (e, url) => { if (!urlPermitida(url)) { e.preventDefault(); if (/^https:\/\//.test(String(url))) abrirFora(String(url)) } }
    view.on('will-navigate', bloquearFora)
    view.on('will-redirect', bloquearFora)
    view.on('did-navigate', (_e, url) => { void pagina(url) })
    view.on('did-fail-load', (_e, codigo, _d, url, principal) => { if (principal && codigo !== -3) contarVazia(url, true) })
    view.on('did-navigate-in-page', (_e, url) => { void pagina(url) })
    return view
  }

  return {
    SITES,
    async abrir(conta, bounds, jaTem = false) {
      if (!Object.prototype.hasOwnProperty.call(SITES, conta)) throw new Error('conta-invalida')
      if (!posicaoValida(bounds)) throw new Error('posicao-invalida')
      const v = garantir()
      soltarObservador()
      contaAtual = conta
      guiaAtual = null
      v.setBounds({ x: Math.round(bounds.x), y: Math.round(bounds.y), width: Math.round(bounds.width), height: Math.round(bounds.height) })
      v.setVisible(true); visivel = true
      v.loadURL(siteDa(conta, jaTem))
    },
    /** M58: o site do guia (endereço fixo aqui). A cada página a tela recebe { guia, url } e decide se o passo andou. */
    async abrirGuia(guia, bounds) {
      if (!Object.prototype.hasOwnProperty.call(GUIAS_SITE, guia)) throw new Error('guia-invalido')
      if (!posicaoValida(bounds)) throw new Error('posicao-invalida')
      const v = garantir()
      soltarObservador()
      contaAtual = null
      guiaAtual = guia
      v.setBounds({ x: Math.round(bounds.x), y: Math.round(bounds.y), width: Math.round(bounds.width), height: Math.round(bounds.height) })
      v.setVisible(true); visivel = true
      v.loadURL(GUIAS_SITE[guia])
    },
    abrirGuiaNoComputador(guia) { if (Object.prototype.hasOwnProperty.call(GUIAS_SITE, guia)) abrirFora(GUIAS_SITE[guia]) },
    /** "Chamar o Claude" num passo: o print é do site que o cliente está vendo (só se estiver à mostra). */
    async capturar() {
      if (!view || !visivel || typeof view.capturar !== 'function') return null
      try { return await view.capturar() } catch { return null }
    },
    /** Ligar as contas (contas-cli.cjs): abre o endereço que o PROCESSO PRINCIPAL recebeu da CLI (nunca da tela), só de site das contas. */
    async abrirEndereco(url, bounds, { observar = null } = {}) {
      if (!urlPermitida(url)) throw new Error('endereco-invalido')
      if (!posicaoValida(bounds)) throw new Error('posicao-invalida')
      const v = garantir()
      soltarObservador()
      if (typeof observar === 'function') {
        observador = observar
        pararDeOlhar = repetir(() => olhar(view && typeof view.url === 'function' ? view.url() : ''))
      }
      contaAtual = null // aqui não há "conta pronta" a detectar: quem diz se ligou é a própria CLI
      guiaAtual = null
      v.setBounds({ x: Math.round(bounds.x), y: Math.round(bounds.y), width: Math.round(bounds.width), height: Math.round(bounds.height) })
      v.setVisible(true); visivel = true
      v.loadURL(String(url))
    },
    posicionar(bounds) {
      if (!view || !posicaoValida(bounds)) return
      view.setBounds({ x: Math.round(bounds.x), y: Math.round(bounds.y), width: Math.round(bounds.width), height: Math.round(bounds.height) })
    },
    mostrar(sim) { if (view) { view.setVisible(!!sim); visivel = !!sim } },
    voltar() { if (view) view.voltar() },
    recarregar() { if (view) view.recarregar() },
    /** Abre o site da conta no navegador do computador (botão "abrir no meu navegador"). */
    abrirNoComputador(conta, jaTem = false) { if (Object.prototype.hasOwnProperty.call(SITES, conta)) abrirFora(siteDa(conta, jaTem)) },
    async pronta(conta) { return prontas.has(conta) },
    fechar() { soltarObservador(); if (view) { view.destruir(); view = null; contaAtual = null; guiaAtual = null; visivel = false } },
  }
}

module.exports = { criarNavegador, SITES, SITES_ENTRAR, GUIAS_SITE, urlPermitida, contaPronta, realceDoSite }
