// Teste do adaptador que liga as contas a este computador (node --test app/adaptadores/*.teste.cjs). Sem rede, sem CLI de verdade.
'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { criarContasCli, codigoEEndereco, chaveSupabaseValida, CHAVE_SUPABASE, CHAVE_FLY, CHAVE_VERCEL } = require('./contas-cli.cjs')
const { criarCofreMemoria } = require('../cofre.cjs')

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-contas-'))

/** Processo falso: o teste escreve a saída e termina quando quiser. */
function processosFalsos() {
  const vivos = []
  const iniciar = (cmd, args, o) => {
    const p = { cmd, args, env: o.env, escrito: [], parado: false, falar: (t) => o.onTexto(t), terminar: (c) => o.onFim(c) }
    vivos.push(p)
    return { escrever: (t) => p.escrito.push(t), parar: () => { p.parado = true } }
  }
  return { vivos, iniciar }
}

function montar({ rodar = async () => ({ codigo: 1, saida: '' }), cofre = criarCofreMemoria(), apiSupabase = async () => [], existe = () => true } = {}) {
  const dados = tmp()
  const pf = processosFalsos()
  const chamadas = []
  const r = async (cmd, args, o) => { chamadas.push({ cmd, args, env: o && o.env }); return rodar(cmd, args, o) }
  const api = []
  const contas = criarContasCli({ dadosApp: dados, cofre, rodar: r, iniciar: pf.iniciar, plataforma: 'linux', env: { PATH: '/usr/bin' }, existe, apiSupabase: async (m, c, corpo, token) => { api.push({ m, c, token }); return apiSupabase(m, c, corpo, token) } })
  return { contas, pf, chamadas, cofre, dados, api }
}

test('lê o código e o endereço da saída do gh e da Vercel (só endereços oficiais)', () => {
  assert.deepEqual(codigoEEndereco('github', '! First copy your one-time code: 1A2B-3C4D\nOpen this URL to continue in your web browser: https://github.com/login/device\n'),
    { codigo: '1A2B-3C4D', url: 'https://github.com/login/device' })
  assert.deepEqual(codigoEEndereco('hosp', '\n  Visit https://vercel.com/oauth/device?user_code=WXKD-TPLM\n'),
    { codigo: 'WXKD-TPLM', url: 'https://vercel.com/oauth/device?user_code=WXKD-TPLM' })
  // endereço de outro site nunca é aberto: usa o fixo
  assert.deepEqual(codigoEEndereco('github', 'code: 1A2B-3C4D https://mal.example/login/device'), { codigo: '1A2B-3C4D', url: 'https://github.com/login/device' })
  assert.equal(codigoEEndereco('github', 'ainda carregando'), null)
})

test('ligar o GitHub: roda o login do gh pelo navegador, sem abrir o navegador do computador, e fica ligado quando o gh termina bem', async () => {
  const { contas, pf } = montar({ rodar: async (cmd, args) => (args.includes('status') ? { codigo: 0, saida: 'github.com\n  ✓ Logged in to github.com account ze-barbearia (keyring)\n' } : { codigo: 1, saida: '' }) })
  const prometido = contas.ligar('github')
  const p = pf.vivos[0]
  assert.deepEqual(p.args.slice(0, 2), ['auth', 'login'])
  for (const a of ['--web', '--hostname', 'github.com', '--git-protocol', 'https', '--scopes', 'workflow']) assert.ok(p.args.includes(a), a)
  assert.ok(!p.args.includes('--with-token'))
  p.falar('! First copy your one-time code: 1A2B-3C4D\n')
  p.falar('Open this URL to continue in your web browser: https://github.com/login/device\n')
  assert.deepEqual(await prometido, { codigo: '1A2B-3C4D', url: 'https://github.com/login/device' })
  assert.ok(p.escrito.includes('\n')) // o "aperte Enter" do gh
  assert.equal(contas.estado('github'), 'esperando')
  p.terminar(0)
  await new Promise((r) => setTimeout(r, 5))
  assert.equal(contas.estado('github'), 'ligado')
  assert.deepEqual((await contas.situacao()).github, { ligado: true, usuario: 'ze-barbearia' })
})

test('ligar a Vercel usa a CLI instalada pelo Atlas e não abre o navegador do computador (o Atlas abre o site ao lado)', async () => {
  const { contas, pf } = montar()
  const prometido = contas.ligar('hosp')
  const p = pf.vivos[0]
  assert.ok(p.args.includes('login'))
  assert.equal(p.env.CI, '1')
  p.falar('  Visit https://vercel.com/oauth/device?user_code=WXKD-TPLM\n')
  assert.equal((await prometido).codigo, 'WXKD-TPLM')
  p.terminar(1)
  await new Promise((r) => setTimeout(r, 5))
  assert.equal(contas.estado('hosp'), 'erro')
})

test('ligar de novo derruba o login anterior (nunca dois ao mesmo tempo); sem código em 60 s, falha com calma', async () => {
  const { contas, pf } = montar()
  void contas.ligar('github').catch(() => {})
  void contas.ligar('github').catch(() => {})
  assert.equal(pf.vivos[0].parado, true)
  const { contas: c2, pf: pf2 } = montar()
  const pr = c2.ligar('github', { esperaMs: 10 })
  await assert.rejects(pr, /sem-codigo/)
  assert.equal(pf2.vivos[0].parado, true)
  assert.equal(c2.estado('github'), 'erro')
})

test('Supabase: a chave é conferida pela API do Supabase (HTTPS, sem CLI) e só então vai ao cofre; formato errado nem é testado', async () => {
  const boa = 'sbp_' + 'a'.repeat(40)
  const { contas, cofre, chamadas, dados, api } = montar({ apiSupabase: async (m, c, corpo, token) => { if (token !== boa) throw new Error('supabase-401'); return c === '/v1/organizations' ? [{ slug: 'ana-org' }] : [] } })
  assert.deepEqual(await contas.guardarChaveSupabase('senha123'), { ok: false, motivo: 'formato' })
  assert.equal(api.length, 0)
  assert.deepEqual(await contas.guardarChaveSupabase('sbp_' + 'b'.repeat(40)), { ok: false, motivo: 'recusada' })
  assert.equal(await cofre.ler(CHAVE_SUPABASE), null)
  assert.deepEqual(await contas.guardarChaveSupabase('  ' + boa + '\n'), { ok: true })
  assert.equal(await cofre.ler(CHAVE_SUPABASE), boa)
  assert.equal(contas.chaveSupabase(), boa) // o servidor da obra (Ajuda) lê pelo processo principal
  assert.deepEqual(api.map((a) => [a.m, a.c]), [['GET', '/v1/projects'], ['GET', '/v1/projects'], ['GET', '/v1/organizations']])
  assert.equal(chamadas.length, 0, 'nenhuma ferramenta instalada é usada para ligar o Supabase')
  const tudo = fs.readdirSync(dados, { recursive: true }).map((f) => { try { return fs.readFileSync(path.join(dados, String(f)), 'utf8') } catch { return '' } }).join('')
  assert.ok(!tudo.includes('sbp_'))
  assert.equal(contas.estado('supabase'), 'ligado')
  assert.deepEqual((await contas.situacao()).supabase, { ligado: true, usuario: null })
})

test('Supabase: sem internet NÃO diz que a chave foi recusada (motivo próprio, a pessoa não gera chave à toa)', async () => {
  const { contas, cofre } = montar({ apiSupabase: async () => { throw new Error('timeout') } })
  assert.deepEqual(await contas.guardarChaveSupabase('sbp_' + 'a'.repeat(40)), { ok: false, motivo: 'sem-internet' })
  assert.equal(await cofre.ler(CHAVE_SUPABASE), null)
})

test('chaveSupabaseValida: só sbp_ + 40 letras/números', () => {
  assert.equal(chaveSupabaseValida('sbp_' + 'a1'.repeat(20)), true)
  assert.equal(chaveSupabaseValida('sbp_123'), false)
  assert.equal(chaveSupabaseValida('sbp_' + 'a'.repeat(40) + ' && rm'), false)
})

test('ambiente da linha: chave do Supabase do cofre e as ferramentas do Atlas no PATH; sem chave, nada inventado', async () => {
  const { contas, cofre, dados } = montar()
  assert.equal(contas.envDaLinha().SUPABASE_ACCESS_TOKEN, undefined)
  await cofre.guardar(CHAVE_SUPABASE, 'sbp_' + 'c'.repeat(40))
  await contas.recarregar()
  const env = contas.envDaLinha('/usr/bin')
  assert.equal(env.SUPABASE_ACCESS_TOKEN, 'sbp_' + 'c'.repeat(40))
  // primeiro o guarda do Atlas (o `vercel` que confere antes de publicar), depois as ferramentas
  const partes = env.PATH.split(path.delimiter)
  assert.equal(partes[0], path.join(dados, 'guarda'))
  assert.ok(fs.existsSync(path.join(dados, 'guarda', process.platform === 'win32' ? 'vercel.cmd' : 'vercel')))
  assert.ok(partes[1].startsWith(path.join(dados, 'ferramentas')))
  assert.ok(env.PATH.endsWith('/usr/bin'))
})

test('situacao: GitHub e Vercel perguntam à própria CLI; falha de CLI = não ligado (nunca finge)', async () => {
  const { contas } = montar({ rodar: async (cmd, args) => {
    if (args.includes('whoami')) return { codigo: 0, saida: '> ze-barbearia\n' }
    throw new Error('sem gh')
  } })
  const s = await contas.situacao()
  assert.deepEqual(s.github, { ligado: false, usuario: null })
  assert.deepEqual(s.hosp, { ligado: true, usuario: 'ze-barbearia' })
  assert.deepEqual(s.supabase, { ligado: false, usuario: null })
})

test('instalar as ferramentas: uma de cada vez, versões fixas, dentro da pasta do Atlas, sem global', async () => {
  const { contas, chamadas, dados } = montar({ existe: () => false, rodar: async () => ({ codigo: 0, saida: '' }) })
  assert.equal(await contas.instalarFerramentas(['vercel', 'supabase']), true)
  const inst = chamadas.filter((x) => x.args.includes('install'))
  assert.equal(inst.length, 2, 'cada ferramenta num npm install próprio')
  for (const c of inst) { assert.ok(c.args.includes('--prefix') && c.args.includes(path.join(dados, 'ferramentas'))); assert.ok(!c.args.includes('-g')) }
  assert.ok(inst[0].args.some((a) => /^vercel@\d/.test(a)) && !inst[0].args.some((a) => /^(supabase|eas-cli)@/.test(a)))
  assert.ok(inst[1].args.some((a) => /^supabase@\d/.test(a)))
})

test('instalar as ferramentas: a pesada (Expo) não trava a Vercel; falhou uma vez = tenta de novo', async () => {
  let vercelVezes = 0
  const { contas, chamadas } = montar({ existe: () => false, rodar: async (cmd, args) => {
    if (args.some((a) => /^vercel@/.test(a))) return { codigo: vercelVezes++ === 0 ? 1 : 0, saida: '' }
    if (args.some((a) => /^eas-cli@/.test(a))) return { codigo: 1, saida: '' }
    return { codigo: 0, saida: '' }
  } })
  assert.equal(await contas.instalarFerramentas(['vercel']), true)
  assert.equal(vercelVezes, 2)
  assert.ok(!chamadas.some((c) => c.args.some((a) => /^eas-cli@/.test(a))), 'só instala o que o passo precisa')
  assert.equal(await contas.instalarFerramentas(['eas']), false)
})

test('ferramentas prontas: confere só as pedidas', () => {
  const { contas } = montar({ existe: (f) => f.includes(path.join('vercel', 'dist')) })
  assert.equal(contas.ferramentasProntas(['vercel']), true)
  assert.equal(contas.ferramentasProntas(['vercel', 'eas']), false)
})

test('rodarFerramentaTentando: internet que pisca tenta de novo; erro de montagem e sucesso não repetem', async () => {
  let vezes = 0
  const { contas } = montar({ rodar: async () => (vezes++ < 2 ? { codigo: 1, saida: 'Error: connect ETIMEDOUT 76.76.21.21:443' } : { codigo: 0, saida: 'ok' }) })
  assert.equal((await contas.rodarFerramentaTentando('vercel', ['deploy'], { cwd: '/x' }, { esperar: async () => {} })).codigo, 0)
  assert.equal(vezes, 3)
  let b = 0
  const { contas: c2 } = montar({ rodar: async () => { b++; return { codigo: 1, saida: 'Error: Command "npm run build" exited with 1' } } })
  assert.equal((await c2.rodarFerramentaTentando('vercel', ['deploy'], { cwd: '/x' }, { esperar: async () => {} })).codigo, 1)
  assert.equal(b, 1)
})

test('rodarFerramenta (colocar no ar): só vercel/supabase, na pasta da obra, valor pela entrada', async () => {
  const vistos = []
  const { contas } = montar({ rodar: async (cmd, args, o) => { vistos.push({ args, o }); return { codigo: 0, saida: 'ok' } } })
  const r = await contas.rodarFerramenta('vercel', ['env', 'add', 'VITE_SUPABASE_URL', 'production'], { cwd: '/obras/ponto', entrada: 'https://x.supabase.co' })
  assert.equal(r.codigo, 0)
  assert.equal(vistos[0].o.cwd, '/obras/ponto')
  assert.equal(vistos[0].o.entrada, 'https://x.supabase.co')
  assert.equal(vistos[0].o.env.CI, '1')
  assert.ok(!vistos[0].args.includes('https://x.supabase.co'))
  assert.equal((await contas.rodarFerramenta('gh', ['x'])).codigo, 1)
  assert.equal((await contas.rodarFerramenta('vercel', [1])).codigo, 1)
})

// Guilherme, 27/11/2026: "o Supabase saiu deste computador" com a tela das contas dizendo "Ligado". O cofre (DPAPI) só abre
// depois do "ready" do Electron; a leitura ao abrir o Atlas falhava em silêncio e a linha rodava sem a chave.
test('cofre que ainda não abriu ao iniciar: a tela das contas, ao ler a chave, também a entrega à linha', async () => {
  const chave = 'sbp_' + 'd'.repeat(40)
  let pronto = false
  const base = criarCofreMemoria()
  await base.guardar(CHAVE_SUPABASE, chave)
  const cofre = { ...base, ler: async (c) => { if (!pronto) throw new Error('cofre-indisponivel'); return base.ler(c) } }
  const { contas } = montar({ cofre })
  await contas.recarregar() // antes do "ready": falha
  assert.equal(contas.envDaLinha().SUPABASE_ACCESS_TOKEN, undefined)
  pronto = true
  const s = await contas.situacao()
  assert.equal(s.supabase.ligado, true)
  assert.equal(contas.envDaLinha().SUPABASE_ACCESS_TOKEN, chave, 'se a tela diz Ligado, a linha recebe a chave')
})

test('main.cjs lê a chave do Supabase só depois do "ready" (antes, o cofre do Windows não abre)', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'main.cjs'), 'utf8')
  assert.ok(!/^void contasCli\.recarregar\(\)/m.test(src), 'não pode ler no carregamento do módulo')
  assert.match(src, /app\.whenReady\(\)\.then\(\(\) => contasCli\.recarregar\(\)\)/)
})

// Eduardo (03/12/2026, 21:34–21:37): a obra parava com "o Supabase recusa a chave deste computador", ele escolhia "Religar o
// Supabase", o Atlas dizia "Supabase ligado de novo" e a obra parava de novo, em laço. O Atlas dava o Supabase como ligado só pelo
// FORMATO da chave guardada, sem perguntar ao Supabase. Chave recusada (vencida ou apagada no site) não é conta ligada.
const CHAVE_OK = 'sbp_' + 'a'.repeat(40)
test('Supabase: chave guardada que o Supabase recusa (401) NÃO conta como ligada, e a linha deixa de recebê-la', async () => {
  const cofre = criarCofreMemoria()
  await cofre.guardar(CHAVE_SUPABASE, CHAVE_OK)
  const { contas } = montar({ cofre, apiSupabase: async () => { throw new Error('supabase-401') } })
  const s = await contas.situacao()
  assert.deepEqual(s.supabase, { ligado: false, usuario: null, recusada: true })
  assert.equal(contas.envDaLinha('/usr/bin').SUPABASE_ACCESS_TOKEN, undefined)
})

test('Supabase: chave aceita conta como ligada; sem internet não vira "recusada"; a conferência não se repete a cada leitura', async () => {
  const cofre = criarCofreMemoria()
  await cofre.guardar(CHAVE_SUPABASE, CHAVE_OK)
  const ok = montar({ cofre })
  assert.deepEqual((await ok.contas.situacao()).supabase, { ligado: true, usuario: null })
  await ok.contas.situacao()
  assert.equal(ok.api.length, 1, 'uma conferência serve por alguns minutos')
  const fora = montar({ cofre, apiSupabase: async () => { throw new Error('sem-conexao') } })
  assert.deepEqual((await fora.contas.situacao()).supabase, { ligado: true, usuario: null })
  assert.equal(fora.contas.envDaLinha('/usr/bin').SUPABASE_ACCESS_TOKEN, CHAVE_OK)
})

// Auditoria "afirma sem conferir" (Luiz, 03/12/2026): o Fly.io tinha o mesmo defeito do Supabase. Contava como ligado só por
// existir uma chave guardada com o formato certo, sem perguntar ao Fly.io se ela ainda vale.
const FLY_OK = 'fm2_' + 'a'.repeat(40)
const comFly = async (apiFly) => {
  const cofre = criarCofreMemoria()
  await cofre.guardar(CHAVE_FLY, FLY_OK)
  const chamadas = []
  const contas = criarContasCli({ dadosApp: tmp(), cofre, rodar: async () => ({ codigo: 1, saida: '' }), iniciar: processosFalsos().iniciar, plataforma: 'linux', env: { PATH: '/usr/bin' }, existe: () => true, apiSupabase: async () => [], apiFly: async (...a) => { chamadas.push(a); return apiFly(...a) } })
  return { contas, chamadas }
}
test('Fly.io: chave guardada que o Fly.io recusa (401) NÃO conta como ligada, e a linha deixa de recebê-la', async () => {
  const { contas } = await comFly(async () => { throw new Error('fly-401') })
  assert.deepEqual((await contas.situacao()).fly, { ligado: false, usuario: null, recusada: true })
  assert.equal(contas.envDaLinha('/usr/bin').FLY_API_TOKEN, undefined)
  assert.equal(await contas.flyLigado(), false)
})
test('Fly.io: chave aceita conta como ligada; sem internet não vira "recusada"; a conferência não se repete a cada leitura', async () => {
  const ok = await comFly(async () => ({ apps: [] }))
  assert.deepEqual((await ok.contas.situacao()).fly, { ligado: true, usuario: null })
  await ok.contas.situacao()
  assert.equal(ok.chamadas.length, 1)
  const fora = await comFly(async () => { throw new Error('sem-conexao') })
  assert.deepEqual((await fora.contas.situacao()).fly, { ligado: true, usuario: null })
  assert.equal(fora.contas.envDaLinha('/usr/bin').FLY_API_TOKEN, FLY_OK)
})

// Luiz, 08/12/2026 (13h22): "Não consegui começar a ligação agora (ferramentas-indisponiveis)". No Windows o npm.cmd rodava com
// shell e a pasta "C:\Users\Luiz Felipe\..." (com espaço) ia partida em dois argumentos: a instalação da Vercel nunca terminava.
test('Windows: instala com o node.exe + npm-cli.js, sem shell (pasta com espaço no nome do usuário)', async () => {
  const chamadas = []
  const dados = 'C:\\Users\\Luiz Felipe\\AppData\\Roaming\\Atlas'
  const nodeDir = 'C:\\Program Files\\nodejs'
  const existe = (f) => f === `${nodeDir}\\node.exe` || f === `${nodeDir}\\node_modules\\npm\\bin\\npm-cli.js`
  const contas = criarContasCli({ dadosApp: dados, cofre: criarCofreMemoria(), plataforma: 'win32', env: { PATH: `${nodeDir};C:\\Windows`, ProgramFiles: 'C:\\Program Files' }, existe, rodar: async (cmd, args, o) => { chamadas.push({ cmd, args, o }); return { codigo: 0, saida: '' } }, iniciar: processosFalsos().iniciar })
  const fsMk = fs.mkdirSync; fs.mkdirSync = () => {}
  try { assert.equal(await contas.instalarFerramentas(['vercel']), true) } finally { fs.mkdirSync = fsMk }
  const c = chamadas.find((x) => x.args.includes('install'))
  assert.equal(c.cmd, `${nodeDir}\\node.exe`)
  assert.equal(c.args[0], `${nodeDir}\\node_modules\\npm\\bin\\npm-cli.js`)
  assert.ok(c.args.includes(path.join(dados, 'ferramentas')), 'a pasta com espaço vai inteira, num argumento só')
  assert.ok(c.o.env.PATH.startsWith(nodeDir), 'o Node vai na frente do PATH (scripts de instalação chamam "node")')
})

// Luiz, 11/12/2026 20h36: colocar no ar pela nuvem precisa de uma chave da Vercel (o login com código fica preso ao computador e
// "não pode criar chaves", diz a própria Vercel). A pessoa cria a chave no site e cola; o Atlas confere na Vercel e guarda no cofre.
const VERCEL_OK = 'vcp_' + 'b'.repeat(40)
const comVercel = async (apiVercel, rodar = async () => ({ codigo: 1, saida: '' })) => {
  const cofre = criarCofreMemoria()
  const contas = criarContasCli({ dadosApp: tmp(), cofre, rodar, iniciar: processosFalsos().iniciar, plataforma: 'linux', env: { PATH: '/usr/bin' }, existe: () => true, apiSupabase: async () => [], apiVercel })
  return { contas, cofre }
}
test('Vercel: a chave colada é conferida na própria Vercel e vai para o cofre; a linha e a CLI recebem pelo ambiente', async () => {
  const chamadas = []
  const rodadas = []
  const { contas, cofre } = await comVercel(async (...a) => { chamadas.push(a); return { user: { username: 'luiz' } } }, async (cmd, args, o) => { rodadas.push(o.env || {}); return { codigo: 0, saida: 'luiz' } })
  assert.deepEqual(await contas.guardarChaveVercel(`  ${VERCEL_OK}\n`), { ok: true, usuario: 'luiz' })
  assert.deepEqual(chamadas[0], ['GET', '/v2/user', VERCEL_OK])
  assert.equal(await cofre.ler(CHAVE_VERCEL), VERCEL_OK)
  assert.equal(contas.estado('hosp'), 'ligado')
  assert.equal(contas.envDaLinha('/usr/bin').VERCEL_TOKEN, VERCEL_OK)
  await contas.rodarFerramenta('vercel', ['whoami'], { cwd: '/tmp' })
  assert.equal(rodadas.at(-1).VERCEL_TOKEN, VERCEL_OK)
})
test('Vercel: chave recusada (403), formato errado ou sem internet não vão para o cofre', async () => {
  const recusa = await comVercel(async () => { throw new Error('vercel-403') })
  assert.deepEqual(await recusa.contas.guardarChaveVercel(VERCEL_OK), { ok: false, motivo: 'recusada' })
  assert.equal(await recusa.cofre.ler(CHAVE_VERCEL), null)
  assert.deepEqual(await recusa.contas.guardarChaveVercel('oi'), { ok: false, motivo: 'formato' })
  const fora = await comVercel(async () => { throw new Error('sem-conexao') })
  assert.deepEqual(await fora.contas.guardarChaveVercel(VERCEL_OK), { ok: false, motivo: 'sem-internet' })
})

// Luiz (21/12/2026 14h10): ligar o Supabase tem que deixar tudo pronto; conta sem organização ganha uma ("Atlas") na hora.
test('Supabase: ligar uma conta sem organização já cria a organização na conta do cliente', async () => {
  const boa = 'sbp_' + 'c'.repeat(40)
  const { contas, cofre, api } = montar({ apiSupabase: async (m, c) => (m === 'POST' && c === '/v1/organizations' ? { slug: 'atlas-abc' } : []) })
  assert.deepEqual(await contas.guardarChaveSupabase(boa), { ok: true, organizacaoCriada: true })
  assert.ok(api.some((a) => a.m === 'POST' && a.c === '/v1/organizations'))
  assert.equal(await cofre.ler(CHAVE_SUPABASE), boa)
})

test('Supabase: sem permissão para criar a organização, a chave fica guardada e avisa o que falta', async () => {
  const boa = 'sbp_' + 'd'.repeat(40)
  const { contas, cofre } = montar({ apiSupabase: async (m) => { if (m === 'POST') throw new Error('supabase-403'); return [] } })
  assert.deepEqual(await contas.guardarChaveSupabase(boa), { ok: true, semOrganizacao: true })
  assert.equal(await cofre.ler(CHAVE_SUPABASE), boa)
})

// Igor (26/12/2026 11h58): ligar o GitHub pelo celular com o computador desligado. A chave chega trancada e o gh guarda no cofre dele.
const GH_OK = 'ghp_' + 'a'.repeat(36)
const comGithub = (saida, codigo = 0) => {
  const rodou = []
  const m = montar({ rodar: async (cmd, args, o) => { rodou.push({ args, env: o.env, entrada: o.entrada }); return args.includes('api') ? { codigo, saida } : { codigo: 0, saida: '' } } })
  return { ...m, rodou }
}
test('GitHub por chave: confere quem é e as permissões, e só então entra; a chave nunca vai nos argumentos', async () => {
  const { contas, rodou } = comGithub('HTTP/2.0 200 OK\r\nX-Oauth-Scopes: gist, read:org, repo, workflow\r\n\r\n{"login":"igorfgomes84-bot","id":1}')
  assert.deepEqual(await contas.guardarChaveGithub(` ${GH_OK}\n`), { ok: true, usuario: 'igorfgomes84-bot' })
  const entrar = rodou.find((r) => r.args.includes('--with-token'))
  assert.equal(entrar.entrada, GH_OK + '\n')
  assert.ok(rodou.every((r) => !r.args.join(' ').includes(GH_OK)))
  assert.equal(contas.estado('github'), 'ligado')
})
test('GitHub por chave: sem permissão, recusada, sem internet ou formato errado não mexem no login que existe', async () => {
  const caso = async (saida, codigo, chave = GH_OK) => { const c = comGithub(saida, codigo); const r = await c.contas.guardarChaveGithub(chave); assert.ok(!c.rodou.some((x) => x.args.includes('--with-token'))); return r }
  assert.deepEqual(await caso('HTTP/2.0 200 OK\nX-Oauth-Scopes: repo\n\n{"login":"a"}', 0), { ok: false, motivo: 'permissoes' })
  assert.deepEqual(await caso('HTTP/2.0 401 Unauthorized\n\n{"message":"Bad credentials"}', 1), { ok: false, motivo: 'recusada' })
  assert.deepEqual(await caso('error connecting to api.github.com', 1), { ok: false, motivo: 'sem-internet' })
  assert.deepEqual(await caso('', 0, 'oi'), { ok: false, motivo: 'formato' })
})
