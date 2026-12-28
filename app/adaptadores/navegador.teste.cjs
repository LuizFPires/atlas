'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { criarNavegador, SITES, urlPermitida, contaPronta } = require('./navegador.cjs')

// Luiz, 23/11/2026: "abrir o browser de verdade nessa tela lateral do Atlas, para o usuário fazer tudo sem sair do Atlas".
test('só os sites das contas abrem dentro do Atlas (https, domínio exato ou subdomínio)', () => {
  for (const u of ['https://github.com/signup', 'https://supabase.com/dashboard', 'https://vercel.com/new', 'https://dashboard.stripe.com/register', 'https://api.github.com/x']) assert.equal(urlPermitida(u), true, u)
  for (const u of ['http://github.com', 'https://github.com.evil.com', 'https://evilgithub.com', 'file:///c:/x', 'javascript:alert(1)', 'https://accounts.google.com/o/oauth2', 'https://claude.ai/login', 'lixo']) assert.equal(urlPermitida(u), false, u)
})

test('o endereço inicial de cada conta é fixo, nunca vem da tela', () => {
  assert.deepEqual(Object.keys(SITES), ['github', 'supabase', 'hosp', 'pag', 'fly', 'asaas', 'stripe'])
  for (const s of Object.values(SITES)) assert.equal(urlPermitida(s), true)
})

test('conta pronta: Supabase e Vercel pelo painel; GitHub pelo login feito', () => {
  assert.equal(contaPronta('supabase', 'https://supabase.com/dashboard/projects', false), true)
  assert.equal(contaPronta('supabase', 'https://supabase.com/dashboard/sign-in', false), false)
  assert.equal(contaPronta('hosp', 'https://vercel.com/new', false), true)
  assert.equal(contaPronta('hosp', 'https://vercel.com/signup', false), false)
  assert.equal(contaPronta('hosp', 'https://vercel.com/', false), false)
  assert.equal(contaPronta('github', 'https://github.com/', true), true)
  assert.equal(contaPronta('github', 'https://github.com/signup', false), false)
})

function falso() {
  const views = []
  const criarView = () => {
    const ev = {}
    const v = { carregados: [], bounds: null, visivel: true, destruida: false, url: '',
      loadURL(u) { this.carregados.push(u); this.url = u; (ev['did-navigate'] || []).forEach((f) => f({}, u)) },
      setBounds(b) { this.bounds = b }, setVisible(x) { this.visivel = x }, destruir() { this.destruida = true },
      on(n, f) { (ev[n] = ev[n] || []).push(f) }, emitir(n, ...a) { (ev[n] || []).forEach((f) => f(...a)) }, voltar() {}, recarregar() {} }
    views.push(v)
    return v
  }
  const avisos = []
  const externos = []
  const nav = criarNavegador({ criarView, avisar: (d) => avisos.push(d), abrirFora: (u) => externos.push(u), logadoNoGithub: async () => true })
  return { nav, views, avisos, externos }
}

test('abrir: cria um navegador só, carrega o site fixo da conta e avisa a tela da página e se a conta ficou pronta', async () => {
  const { nav, views, avisos } = falso()
  await nav.abrir('supabase', { x: 10, y: 20, width: 500, height: 600 })
  await nav.abrir('hosp', { x: 10, y: 20, width: 500, height: 600 })
  assert.equal(views.length, 1)
  assert.deepEqual(views[0].carregados, [SITES.supabase, SITES.hosp])
  assert.deepEqual(views[0].bounds, { x: 10, y: 20, width: 500, height: 600 })
  views[0].emitir('did-navigate', {}, 'https://vercel.com/new')
  await new Promise((ok) => setImmediate(ok))
  assert.deepEqual(avisos.at(-1), { conta: 'hosp', url: 'https://vercel.com/new', pronta: true })
  assert.equal(await nav.pronta('hosp'), true)
  assert.equal(await nav.pronta('supabase'), false)
})

test('conta desconhecida ou posição estranha: recusa sem abrir nada', async () => {
  const { nav, views } = falso()
  await assert.rejects(nav.abrir('banco', { x: 0, y: 0, width: 10, height: 10 }), /conta-invalida/)
  await assert.rejects(nav.abrir('github', { x: 'a' }), /posicao-invalida/)
  assert.equal(views.length, 0)
})

test('link para fora (ex.: entrar com o Google) não abre dentro: vai para o navegador do computador', () => {
  const { nav, views, externos } = falso()
  nav.abrir('github', { x: 0, y: 0, width: 100, height: 100 })
  const evento = { prevented: false, preventDefault() { this.prevented = true } }
  views[0].emitir('will-navigate', evento, 'https://accounts.google.com/signin')
  assert.equal(evento.prevented, true)
  assert.deepEqual(externos, ['https://accounts.google.com/signin'])
  const ev2 = { prevented: false, preventDefault() { this.prevented = true } }
  views[0].emitir('will-navigate', ev2, 'https://github.com/login')
  assert.equal(ev2.prevented, false)
})

test('esconder e fechar: o navegador some (para o vídeo e a ajuda aparecerem por cima) e fecha de vez ao sair das contas', () => {
  const { nav, views } = falso()
  nav.abrir('github', { x: 0, y: 0, width: 100, height: 100 })
  nav.mostrar(false)
  assert.equal(views[0].visivel, false)
  nav.mostrar(true)
  assert.equal(views[0].visivel, true)
  nav.fechar()
  assert.equal(views[0].destruida, true)
})

test('ligar as contas: abre o endereço que o Atlas recebeu da CLI só se for de um site das contas', async () => {
  const { nav, views } = falso()
  const b = { x: 0, y: 0, width: 600, height: 700 }
  await nav.abrirEndereco('https://github.com/login/device', b)
  assert.equal(views[0].carregados.at(-1), 'https://github.com/login/device')
  await assert.rejects(nav.abrirEndereco('https://mal.example/login/device', b), /endereco-invalido/)
  await assert.rejects(nav.abrirEndereco('https://vercel.com/device', { x: -1 }), /posicao-invalida/)
  assert.equal(views[0].carregados.length, 1)
})

// M58: guias com o site de verdade ao lado (Registro.br, Stripe, Asaas). Google e Apple não abrem aqui dentro.
test('guias: o endereço inicial é fixo e só abre o site do guia', () => {
  const { GUIAS_SITE } = require('./navegador.cjs')
  assert.deepEqual(Object.keys(GUIAS_SITE).sort(), ['asaas', 'asaas-conta', 'asaas-teste', 'github-apps', 'github-inicio', 'registro', 'stripe', 'stripe-chaves', 'stripe-chaves-teste', 'supabase-painel', 'supabase-plano', 'vercel-novo', 'vercel-painel'])
  for (const u of Object.values(GUIAS_SITE)) assert.equal(urlPermitida(u), true, u)
  assert.equal(urlPermitida('https://registro.br/painel/'), true)
  assert.equal(urlPermitida('https://www.asaas.com/onboarding/createAccount'), true)
  assert.equal(urlPermitida('https://registro.br.evil.com/'), false)
  assert.equal(urlPermitida('https://play.google.com/console'), false)
})

test('abrirGuia: carrega o site do guia e avisa cada página com o guia (para o passo andar sozinho)', async () => {
  const { nav, views, avisos } = falso()
  await nav.abrirGuia('registro', { x: 1, y: 2, width: 300, height: 400 })
  assert.equal(views[0].carregados[0], 'https://registro.br/painel/')
  await new Promise((r) => setImmediate(r))
  views[0].emitir('did-navigate-in-page', {}, 'https://registro.br/painel/dominios/pontoampla.com.br')
  await new Promise((r) => setImmediate(r))
  assert.deepEqual(avisos.at(-1), { guia: 'registro', url: 'https://registro.br/painel/dominios/pontoampla.com.br', pronta: false })
  await assert.rejects(nav.abrirGuia('google', { x: 1, y: 2, width: 3, height: 4 }), /guia-invalido/)
})

test('capturar: só a página que está à mostra; escondida ou fechada = null', async () => {
  const { nav, views } = falso()
  assert.equal(await nav.capturar(), null)
  await nav.abrirGuia('stripe', { x: 1, y: 2, width: 300, height: 400 })
  views[0].capturar = async () => Buffer.from('png')
  assert.equal(String(await nav.capturar()), 'png')
  nav.mostrar(false)
  assert.equal(await nav.capturar(), null)
})

// Luiz, 28/11/2026 (opção A aprovada, depois do Rafael não achar onde clicar): o Atlas acende, dentro do site, o campo e o botão
// certos. Só CSS: nada de script, nada lido da página.
test('realce dentro do site: GitHub e Vercel nas páginas do aparelho; outras páginas sem realce', () => {
  const { realceDoSite } = require('./navegador.cjs')
  const gh = realceDoSite('https://github.com/login/device')
  assert.match(gh, /outline/)
  assert.match(gh, /form\[action\*="\/login\/device"\]/)
  assert.ok(realceDoSite('https://github.com/login/device/confirm'))
  assert.ok(realceDoSite('https://vercel.com/device'))
  assert.equal(realceDoSite('https://github.com/'), null)
  assert.equal(realceDoSite('https://github.com.evil.com/login/device'), null)
  assert.equal(realceDoSite('lixo'), null)
  assert.doesNotMatch(gh, /<script|javascript:|url\(/i)
})

test('realce dentro do site: aplicado a cada página que abre, só como estilo', () => {
  const css = []
  const views = []
  const criarView = () => {
    const ev = {}
    const v = { loadURL(u) { (ev['did-navigate'] || []).forEach((f) => f({}, u)) }, setBounds() {}, setVisible() {}, destruir() {}, on(n, f) { (ev[n] = ev[n] || []).push(f) }, voltar() {}, recarregar() {}, inserirCSS(c) { css.push(c) } }
    views.push(v)
    return v
  }
  const nav = criarNavegador({ criarView, avisar: () => {}, abrirFora: () => {}, logadoNoGithub: async () => true })
  nav.abrirEndereco('https://github.com/login/device', { x: 0, y: 0, width: 400, height: 600 })
  assert.equal(css.length, 1)
  nav.abrirEndereco('https://supabase.com/dashboard/account/tokens', { x: 0, y: 0, width: 400, height: 600 })
  assert.equal(css.length, 1)
})

test('criar a conta do GitHub (Luiz, 28/11/2026, no Mac): o site acende os campos e o botão de criar, só com estilo', () => {
  const { realceDoSite } = require('./navegador.cjs')
  const css = realceDoSite('https://github.com/signup?source=atlas')
  assert.ok(css, 'a página de criar conta também acende')
  assert.match(css, /input\[type=email\]/)
  assert.match(css, /\[type=submit\]/)
  assert.doesNotMatch(css, /<script|javascript:|url\(/i, 'só estilo, sem script nem imagem de fora')
})

// Luiz, 29/11/2026 ("cadê aquela sinalização de colorir a borda?"): no Supabase e na Vercel o botão "Continue with GitHub" também
// acende. Seletores conferidos no site de verdade em 29/11/2026.
test('Supabase e Vercel: o botão Continue with GitHub acende, só com estilo', () => {
  const { realceDoSite } = require('./navegador.cjs')
  const sb = realceDoSite('https://supabase.com/dashboard/sign-in')
  assert.ok(sb)
  assert.match(sb, /fieldset div\.relative:first-child > div\.w-full > button\[data-size="large"\]\[type="button"\]/)
  assert.ok(realceDoSite('https://supabase.com/dashboard/sign-up'))
  const vc = realceDoSite('https://vercel.com/signup')
  assert.match(vc, /\[data-testid="login\/github-button"\]/)
  assert.ok(realceDoSite('https://vercel.com/login'))
  assert.equal(realceDoSite('https://supabase.com/dashboard/projects'), null)
  for (const c of [sb, vc]) assert.doesNotMatch(c, /<script|javascript:|url\(/i)
})

// Luiz, 29/11/2026: no "Ligar as contas" a tela precisa saber em que página o site está para a instrução ser fiel ao que aparece
// (ex.: o Supabase abriu no "entrar", não na página das chaves). Sem conta nem guia, avisa só o endereço.
test('abrirEndereco: a cada página avisa o endereço (sem conta, sem "pronta")', async () => {
  const avisos = []
  const criarView = () => { const ev = {}; return { loadURL(u) { (ev['did-navigate'] || []).forEach((f) => f({}, u)) }, setBounds() {}, setVisible() {}, destruir() {}, on(n, f) { (ev[n] = ev[n] || []).push(f) }, voltar() {}, recarregar() {} } }
  const nav = criarNavegador({ criarView, avisar: (d) => avisos.push(d), abrirFora: () => {}, logadoNoGithub: async () => true })
  await nav.abrirEndereco('https://supabase.com/dashboard/sign-in', { x: 0, y: 0, width: 400, height: 600 })
  await new Promise((r) => setTimeout(r, 0))
  assert.deepEqual(avisos, [{ url: 'https://supabase.com/dashboard/sign-in', pronta: false }])
})

test('Fly.io (o funcionário dos fundos): o site abre dentro, começa no criar conta e fica pronto ao chegar no painel', () => {
  const { SITES, urlPermitida, contaPronta, realceDoSite } = require('./navegador.cjs')
  assert.equal(SITES.fly, 'https://fly.io/app/sign-up')
  assert.equal(urlPermitida('https://fly.io/dashboard/personal/tokens'), true)
  assert.equal(urlPermitida('https://fly.io.mal.example/'), false)
  assert.equal(contaPronta('fly', 'https://fly.io/app/sign-up'), false)
  assert.equal(contaPronta('fly', 'https://fly.io/app/sign-in'), false)
  assert.equal(contaPronta('fly', 'https://fly.io/dashboard/personal'), true)
  assert.equal(contaPronta('fly', 'https://outro.com/dashboard'), false)
  assert.match(realceDoSite('https://fly.io/app/sign-up'), /github/i)
  assert.equal(realceDoSite('https://fly.io/docs/'), null)
})

test('pagamento da obra (Asaas ou Stripe): abre no criar conta e fica pronto ao chegar no painel', () => {
  const { SITES, contaPronta } = require('./navegador.cjs')
  assert.equal(SITES.asaas, 'https://www.asaas.com/onboarding/createAccount')
  assert.equal(SITES.stripe, 'https://dashboard.stripe.com/register')
  assert.equal(contaPronta('asaas', 'https://www.asaas.com/onboarding/createAccount'), false)
  assert.equal(contaPronta('asaas', 'https://www.asaas.com/dashboard'), true)
  assert.equal(contaPronta('stripe', 'https://dashboard.stripe.com/register'), false)
  assert.equal(contaPronta('stripe', 'https://dashboard.stripe.com/test/dashboard'), true)
})

// Luiz (04/12/2026): o Atlas lê o código do Supabase sozinho. Quem abre o endereço pode pedir para "olhar" cada página (endereço e
// texto), e de tempos em tempos enquanto ela está aberta (o código aparece sem a página mudar de endereço).
test('abrirEndereco com observador: recebe o endereço e o texto a cada página e a cada batida; para ao abrir outra coisa ou fechar', async () => {
  const vistos = []
  let bater = null, parou = 0
  const criarView = () => { const ev = {}; let atual = ''; return { loadURL(u) { atual = u; (ev['did-navigate'] || []).forEach((f) => f({}, u)) }, url: () => atual, lerTexto: async () => `texto de ${atual}`, setBounds() {}, setVisible() {}, destruir() {}, on(n, f) { (ev[n] = ev[n] || []).push(f) }, voltar() {}, recarregar() {} } }
  const nav = criarNavegador({ criarView, avisar: () => {}, abrirFora: () => {}, logadoNoGithub: async () => true, repetir: (f) => { bater = f; return () => { parou++; bater = null } } })
  const B = { x: 0, y: 0, width: 400, height: 600 }
  await nav.abrirEndereco('https://supabase.com/dashboard/cli/login?session_id=x', B, { observar: async (url, texto) => { vistos.push([url, texto]) } })
  await new Promise((r) => setTimeout(r, 0))
  assert.deepEqual(vistos, [['https://supabase.com/dashboard/cli/login?session_id=x', 'texto de https://supabase.com/dashboard/cli/login?session_id=x']])
  await bater()
  assert.equal(vistos.length, 2)
  await nav.abrir('github', B)
  assert.equal(parou, 1)
  await new Promise((r) => setTimeout(r, 0))
  assert.equal(vistos.length, 2, 'outra página aberta: ninguém mais olha')
})

test('quem já tem a conta abre em entrar, nunca em criar conta (Igor, 27/12/2026)', async () => {
  const { criarNavegador, SITES_ENTRAR, urlPermitida } = require('./navegador.cjs')
  for (const s of Object.values(SITES_ENTRAR)) assert.equal(urlPermitida(s), true)
  const abertos = []; const fora = []
  const nav = criarNavegador({ criarView: () => ({ on() {}, setBounds() {}, setVisible() {}, loadURL: (u) => abertos.push(u) }), avisar() {}, abrirFora: (u) => fora.push(u), logadoNoGithub: async () => false })
  const b = { x: 0, y: 0, width: 10, height: 10 }
  await nav.abrir('github', b, true); await nav.abrir('supabase', b, true); await nav.abrir('github', b)
  assert.deepEqual(abertos, ['https://github.com/login', 'https://supabase.com/dashboard/sign-in', 'https://github.com/signup'])
  nav.abrirNoComputador('github', true); nav.abrirNoComputador('github')
  assert.deepEqual(fora, ['https://github.com/login', 'https://github.com/signup'])
})

test('página em branco: o Atlas percebe sozinho, avisa, e desavisa se ela aparecer depois', async () => {
  const relogio = []; const avisos = []; const ev = {}; let texto = ''; let atual = ''
  const nav = criarNavegador({
    criarView: () => ({ on: (n, f) => { ev[n] = f }, setBounds() {}, setVisible() {}, loadURL: (u) => { atual = u; ev['did-navigate']({}, u) }, url: () => atual, lerTexto: async () => texto, destruir() {} }),
    avisar: (d) => avisos.push(d), abrirFora() {}, logadoNoGithub: async () => false, depois: (f) => { relogio.push(f) },
  })
  const u = 'https://github.com/login/device'
  await nav.abrirEndereco(u, { x: 0, y: 0, width: 10, height: 10 })
  await relogio.shift()()
  assert.deepEqual(avisos.at(-1), { url: u, pronta: false, vazia: true })
  texto = 'Device Activation'
  await relogio.shift()()
  assert.deepEqual(avisos.at(-1), { url: u, pronta: false, vazia: false })
  assert.equal(relogio.length, 0, 'apareceu: para de conferir')
  // A página não carregou (sem rede, recusada): avisa na hora. Troca de página no meio (-3) não é falha.
  const antes = avisos.length
  ev['did-fail-load']({}, -3, '', u, true)
  assert.equal(avisos.length, antes)
  ev['did-fail-load']({}, -105, '', u, true)
  assert.equal(avisos.at(-1).vazia, true)
})
