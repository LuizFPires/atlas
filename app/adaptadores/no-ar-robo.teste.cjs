// O robô (Fly.io, o funcionário dos fundos) no "Colocar no ar" (aprovado pelo Luiz em 29/11/2026): só na obra que tem fly.toml;
// sem o Fly.io ligado, só o "Colocar no ar" espera. node --test app/adaptadores/no-ar-robo.teste.cjs
'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { criarNoAr, PASSOS, ondeRobo, appDoRobo, senhasInternas, roboDePe } = require('./no-ar.cjs')

function obra({ robo = 'robo/fly.toml', toml = 'app = "agenda-ze-robo"\nprimary_region = "gru"\n', supabase = true } = {}) {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'noar-robo-'))
  const cwd = path.join(raiz, 'agenda')
  fs.mkdirSync(cwd)
  if (supabase) fs.mkdirSync(path.join(cwd, 'supabase', 'migrations'), { recursive: true })
  fs.writeFileSync(path.join(cwd, '.env.example'), 'VITE_SUPABASE_URL=\nVITE_SUPABASE_ANON_KEY=\n')
  if (robo) { fs.mkdirSync(path.dirname(path.join(cwd, robo)), { recursive: true }); fs.writeFileSync(path.join(cwd, robo), toml) }
  return { raiz, cwd }
}
const cofreMem = (inicial = {}) => { const m = new Map(Object.entries(inicial)); return { ler: async (k) => m.get(k) ?? null, guardar: async (k, v) => { m.set(k, v) } } }

function deps(over = {}) {
  const chamadas = { vercel: [], fly: [] }
  const d = {
    cofre: cofreMem({ 'contas/supabase': 'sbp_' + 'a'.repeat(40) }),
    vercel: async (args) => { chamadas.vercel.push(args); return { codigo: 0, saida: '' } },
    supabase: async () => ({ codigo: 0, saida: '' }),
    git: async () => ({ codigo: 0, saida: 'https://github.com/ze/agenda.git\n' }),
    apiSupabase: async (m, c) => {
      if (c === '/v1/organizations') return [{ id: 'x', slug: 'ze-org' }]
      if (m === 'POST' && c === '/v1/projects') return { id: 'abcdefghijklmnopqrst' }
      if (c === '/v1/projects/abcdefghijklmnopqrst') return { status: 'ACTIVE_HEALTHY' }
      if (c.includes('/api-keys')) return [{ name: 'service_role', type: 'secret', api_key: 'S'.repeat(40) }, { name: 'anon', api_key: 'A'.repeat(40) }]
      return []
    },
    sondar: async () => (!chamadas.vercel.some((v) => v[0] === 'deploy') ? { status: 404, cabecalhos: { 'x-vercel-error': 'DEPLOYMENT_NOT_FOUND' }, corpo: '' } : { status: 200, cabecalhos: {}, corpo: '<html></html>' }),
    perguntar: async () => '{"laudo":"aprovado","bloqueia":[]}',
    corrigir: async () => {},
    esperar: async () => {},
    fly: async (args, o) => { chamadas.fly.push({ args, cwd: o.cwd, entrada: o.entrada ?? null }); return { codigo: 0, saida: '' } },
    flyLigado: async () => true,
    ...over,
  }
  return { d, chamadas }
}

test('o robô é um passo do "Colocar no ar", logo depois de publicar as telas', () => {
  assert.deepEqual(PASSOS, ['vistoria', 'banco', 'publicar', 'robo', 'github', 'teste', 'acesso', 'celular'])
})

test('onde mora o robô: fly.toml na raiz ou em robo/; o nome do app sai do fly.toml (só nomes válidos)', () => {
  const { cwd } = obra()
  assert.equal(ondeRobo(cwd), path.join(cwd, 'robo'))
  assert.equal(appDoRobo('app = "agenda-ze-robo"\n'), 'agenda-ze-robo')
  assert.equal(appDoRobo("app = 'X; rm -rf'\n"), null)
  const sem = obra({ robo: null })
  assert.equal(ondeRobo(sem.cwd), null)
})

test('obra sem robô: o passo é pulado e o Fly.io nunca é chamado', async () => {
  const { raiz } = obra({ robo: null })
  const { d, chamadas } = deps({ flyLigado: async () => { throw new Error('não devia perguntar') } })
  const n = criarNoAr({ raiz, ...d })
  await n.iniciar('agenda', 'agenda-ze')
  await n._esperar('agenda')
  const e = n.estado('agenda')
  assert.equal(e.fase, 'noar', JSON.stringify(e.erro))
  assert.equal(e.passos.find((p) => p.id === 'robo').estado, 'pulado')
  assert.equal(chamadas.fly.length, 0)
})

test('com robô e o Fly.io ligado: cria o app, grava o banco pela entrada (nunca nos argumentos) e põe no ar com uma máquina só', async () => {
  const { raiz, cwd } = obra()
  const { d, chamadas } = deps()
  const n = criarNoAr({ raiz, ...d })
  await n.iniciar('agenda', 'agenda-ze')
  await n._esperar('agenda')
  const e = n.estado('agenda')
  assert.equal(e.fase, 'noar', JSON.stringify(e.erro))
  assert.equal(e.passos.find((p) => p.id === 'robo').estado, 'feito')
  const cmds = chamadas.fly.map((c) => c.args.slice(0, 2).join(' '))
  assert.deepEqual(cmds, ['apps create', 'secrets import', 'deploy --remote-only', 'machine list', 'machine list', 'machine list'])
  assert.deepEqual(chamadas.fly[0].args, ['apps', 'create', 'agenda-ze-robo', '--org', 'personal'])
  assert.ok(chamadas.fly.every((c) => c.cwd === path.join(cwd, 'robo')))
  const seg = chamadas.fly[1]
  assert.ok(seg.args.includes('--stage') && seg.args.includes('agenda-ze-robo'))
  assert.match(seg.entrada, /^SUPABASE_URL=https:\/\/abcdefghijklmnopqrst\.supabase\.co\nSUPABASE_SERVICE_ROLE_KEY=S{40}\n$/)
  assert.ok(!JSON.stringify(chamadas.fly.map((c) => c.args)).includes('S'.repeat(40)))
  assert.deepEqual(chamadas.fly[2].args, ['deploy', '--remote-only', '--yes', '--app', 'agenda-ze-robo', '--ha=false'])
  const reg = JSON.parse(fs.readFileSync(path.join(cwd, '.atlas', 'no-ar.json'), 'utf8'))
  assert.equal(reg.robo.app, 'agenda-ze-robo')
  assert.ok(!JSON.stringify(reg).includes('S'.repeat(40)))
})

test('com robô e SEM o Fly.io ligado: só o "Colocar no ar" espera (nada é publicado) e o motivo é próprio', async () => {
  const { raiz } = obra()
  const { d, chamadas } = deps({ flyLigado: async () => false })
  const n = criarNoAr({ raiz, ...d })
  await n.iniciar('agenda', 'agenda-ze')
  await n._esperar('agenda')
  const e = n.estado('agenda')
  assert.equal(e.fase, 'erro')
  assert.deepEqual(e.erro, { passo: 'robo', motivo: 'fly-desligado' })
  assert.equal(chamadas.vercel.length, 0, 'as telas não sobem pela metade')
  assert.equal(chamadas.fly.length, 0)
})

test('o robô não montou (erro no código dele): vira "fly-build" e a linha corrige; outro erro do Fly.io é "fly-deploy"', async () => {
  const { raiz } = obra()
  const { d } = deps({ fly: async (args) => (args[0] === 'deploy' ? { codigo: 1, saida: 'Error: failed to fetch an image or build from source: error building: SyntaxError: Unexpected token' } : { codigo: 0, saida: '' }) })
  const n = criarNoAr({ raiz, ...d })
  await n.iniciar('agenda', 'agenda-ze')
  await n._esperar('agenda')
  const e = n.estado('agenda')
  assert.equal(e.erro.passo, 'robo')
  assert.equal(e.erro.motivo, 'fly-build')
  const { raiz: r2 } = obra()
  const { d: d2 } = deps({ fly: async (args) => (args[0] === 'deploy' ? { codigo: 1, saida: 'Error: unauthorized' } : { codigo: 0, saida: '' }) })
  const n2 = criarNoAr({ raiz: r2, ...d2 })
  await n2.iniciar('agenda', 'agenda-ze')
  await n2._esperar('agenda')
  assert.equal(n2.estado('agenda').erro.motivo, 'fly-deploy')
})

test('conferirAntes: diz se a obra tem robô e se o Fly.io está ligado (para avisar antes de começar)', async () => {
  const { raiz } = obra({ supabase: false })
  const { d } = deps({ flyLigado: async () => false })
  const n = criarNoAr({ raiz, ...d })
  const a = await n.conferirAntes('agenda')
  assert.equal(a.precisaRobo, true)
  assert.equal(a.roboLigado, false)
  const { raiz: r2 } = obra({ robo: null, supabase: false })
  const a2 = await criarNoAr({ raiz: r2, ...deps().d }).conferirAntes('agenda')
  assert.equal(a2.precisaRobo, false)
})

test('reabrir o app com a obra no ar: o robô aparece feito só se a obra tem robô no ar', async () => {
  const { raiz } = obra({ robo: null })
  const n = criarNoAr({ raiz, ...deps().d })
  await n.iniciar('agenda', 'agenda-ze')
  await n._esperar('agenda')
  const outra = criarNoAr({ raiz, ...deps().d })
  assert.equal(outra.estado('agenda').fase, 'noar')
  assert.equal(outra.estado('agenda').passos.find((p) => p.id === 'robo').estado, 'pulado')
  const c = obra()
  const n2 = criarNoAr({ raiz: c.raiz, ...deps().d })
  await n2.iniciar('agenda', 'agenda-ze')
  await n2._esperar('agenda')
  assert.equal(criarNoAr({ raiz: c.raiz, ...deps().d }).estado('agenda').passos.find((p) => p.id === 'robo').estado, 'feito')
})

// Luiz (28/12/2026 12h56, FIO): "não mandou o boletim às 10h". O robô (o relógio) precisa da ROTINA_TOKEN para chamar as funções; o Atlas
// publicava sem ela, o robô desligava sozinho e a tela dizia "ligado". Em 3 dias, nenhum boletim, lista ou lembrete saiu.
function comRotina(cwd) {
  const por = (p, t) => { fs.mkdirSync(path.dirname(path.join(cwd, p)), { recursive: true }); fs.writeFileSync(path.join(cwd, p), t) }
  por('robo/src/index.ts', "const t = process.env.ROTINA_TOKEN; const u = process.env.SUPABASE_URL; const c = process.env.ANTHROPIC_API_KEY; const s = process.env.CRON_SECRET")
  por('robo/node_modules/x/i.js', 'process.env.ROBO_TOKEN')
  por('supabase/functions/boletim/index.ts', "Deno.env.get('ROTINA_TOKEN'); Deno.env.get('ANTHROPIC_API_KEY'); Deno.env.get('AVISOS_CRON_TOKEN'); Deno.env.get('ROBO_TOKEN')")
}
const maquina = (state, events = []) => JSON.stringify([{ id: 'm1', state, events }])

test('senha interna: só a que os dois lados usam; chave de serviço do cliente e a dos avisos nunca', () => {
  const { cwd } = obra(); comRotina(cwd)
  assert.deepEqual(senhasInternas(cwd), ['ROTINA_TOKEN'])
  assert.deepEqual(senhasInternas(obra({ robo: null }).cwd), [])
})

test('o robô e as funções recebem a MESMA senha, criada pelo Atlas; ela não fica em argumento, registro nem na tela', async () => {
  const { raiz, cwd } = obra(); comRotina(cwd)
  const ordem = []; const gravados = []
  const { d, chamadas } = deps()
  const api = d.apiSupabase; const fly = d.fly
  d.apiSupabase = async (m, c, corpo, tk) => { if (m === 'POST' && c.endsWith('/secrets') && corpo.some((x) => x.name === 'ROTINA_TOKEN')) { ordem.push('servidor'); gravados.push(...corpo) } return api(m, c, corpo, tk) }
  d.fly = async (a, o) => { ordem.push(a[0]); const r = await fly(a, o); return a[0] === 'machine' ? { codigo: 0, saida: maquina('started') } : r }
  const n = criarNoAr({ raiz, ...d })
  await n.iniciar('agenda', 'agenda-ze'); await n._esperar('agenda')
  const e = n.estado('agenda')
  assert.equal(e.fase, 'noar', JSON.stringify(e.erro))
  assert.equal(e.passos.find((p) => p.id === 'robo').estado, 'feito')
  assert.deepEqual(ordem, ['apps', 'secrets', 'deploy', 'servidor', 'machine'], 'o servidor só muda depois que o robô novo montou')
  assert.deepEqual(gravados.map((x) => x.name), ['ROTINA_TOKEN'], 'a chave da Anthropic do cliente não é tocada')
  const senha = gravados[0].value
  assert.match(senha, /^[A-Za-z0-9_-]{43}$/)
  assert.ok(chamadas.fly.find((c) => c.args[0] === 'secrets').entrada.includes(`\nROTINA_TOKEN=${senha}\n`))
  assert.ok(!JSON.stringify(chamadas.fly.map((c) => c.args)).includes(senha))
  assert.ok(!JSON.stringify(e).includes(senha))
  assert.ok(!fs.readFileSync(path.join(cwd, '.atlas', 'no-ar.json'), 'utf8').includes(senha))
})

test('o robô não montou: a senha do servidor não muda, e o que está no ar continua funcionando', async () => {
  const { raiz, cwd } = obra(); comRotina(cwd)
  let mudou = false
  const { d } = deps({ fly: async (a) => (a[0] === 'deploy' ? { codigo: 1, saida: 'unauthorized' } : { codigo: 0, saida: '' }) })
  const api = d.apiSupabase
  d.apiSupabase = async (m, c, corpo, tk) => { if (m === 'POST' && c.endsWith('/secrets') && corpo.some((x) => x.name === 'ROTINA_TOKEN')) mudou = true; return api(m, c, corpo, tk) }
  const n = criarNoAr({ raiz, ...d })
  await n.iniciar('agenda', 'agenda-ze'); await n._esperar('agenda')
  assert.equal(n.estado('agenda').erro.motivo, 'fly-deploy')
  assert.equal(mudou, false)
})

test('o robô desligou sozinho depois de publicado: a tela mostra atenção e diz o que não vai acontecer', async () => {
  const { raiz, cwd } = obra(); comRotina(cwd)
  const caiu = maquina('stopped', [{ type: 'exit', request: { exit_event: { exit_code: 1, requested_stop: false } } }])
  const { d } = deps()
  const fly = d.fly
  d.fly = async (a, o) => (a[0] === 'machine' ? { codigo: 0, saida: caiu } : fly(a, o))
  const n = criarNoAr({ raiz, ...d })
  await n.iniciar('agenda', 'agenda-ze'); await n._esperar('agenda')
  const e = n.estado('agenda')
  assert.equal(e.fase, 'noar')
  assert.equal(e.passos.find((p) => p.id === 'robo').estado, 'atencao')
  assert.ok(e.avisos.some((x) => /não ficou ligado/.test(x)))
})

test('robô de pé: ligado; caindo e religando; troca de versão normal; resposta estranha não assusta', () => {
  const sair = (exit_code, requested_stop) => ({ type: 'exit', request: { exit_event: { exit_code, requested_stop } } })
  assert.equal(roboDePe(maquina('started')), true)
  assert.equal(roboDePe(maquina('started', [{ type: 'start' }, sair(1, false)])), false)
  assert.equal(roboDePe(maquina('started', [{ type: 'start' }, sair(143, true)])), true)
  assert.equal(roboDePe(maquina('stopped')), false)
  assert.equal(roboDePe('Update available\n' + maquina('started')), true)
  assert.equal(roboDePe(''), null); assert.equal(roboDePe('[]'), null)
})

test('o estado diz quando só o computador publica (robô), para o celular não prometer a nuvem', async () => {
  const { criarNoAr } = require('./no-ar.cjs')
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-so-'))
  for (const p of ['com', 'sem']) fs.mkdirSync(path.join(raiz, p, '.atlas'), { recursive: true })
  fs.writeFileSync(path.join(raiz, 'com', 'fly.toml'), 'app = "x"')
  const noAr = criarNoAr({ raiz })
  assert.equal((await noAr.estado('com')).soNoComputador, true)
  assert.equal((await noAr.estado('sem')).soNoComputador, undefined)
})

// FIO (28/12/2026, 14h22): o robô antigo tinha parado de vez (10 quedas). O Fly.io troca a versão de máquina parada, mas não a liga.
test('robô que já estava parado: depois de publicar, o Atlas liga a máquina e confere; queda da versão antiga não conta', async () => {
  const { raiz, cwd } = obra(); comRotina(cwd)
  const queda = { type: 'exit', request: { exit_event: { exit_code: 1, requested_stop: false } } }
  const ligar = async (depois) => {
    let ligada = false; const partidas = []
    const { d } = deps()
    const fly = d.fly
    d.fly = async (a, o) => {
      if (a[0] !== 'machine') return fly(a, o)
      if (a[1] === 'start') { partidas.push(a); ligada = true; return { codigo: 0, saida: '' } }
      return { codigo: 0, saida: ligada ? depois : maquina('stopped', [{ type: 'update' }, queda]) }
    }
    const n = criarNoAr({ raiz, ...d })
    await n.iniciar('agenda', 'agenda-ze'); await n._esperar('agenda')
    return { partidas, robo: n.estado('agenda').passos.find((p) => p.id === 'robo').estado }
  }
  const bom = await ligar(maquina('started', [{ type: 'start' }, { type: 'update' }, queda]))
  assert.equal(bom.robo, 'feito')
  assert.deepEqual(bom.partidas.map((a) => a.slice(0, 5)), [['machine', 'start', 'm1', '--app', 'agenda-ze-robo']])
  const ruim = await ligar(maquina('stopped', [queda, { type: 'start' }, { type: 'update' }]))
  assert.equal(ruim.robo, 'atencao')
  assert.equal(ruim.partidas.length, 1, 'liga uma vez só: caindo de novo, avisa')
})
