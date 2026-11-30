// O robô (Fly.io, o funcionário dos fundos) no "Colocar no ar" (aprovado pelo Luiz em 29/11/2026): só na obra que tem fly.toml;
// sem o Fly.io ligado, só o "Colocar no ar" espera. node --test app/adaptadores/no-ar-robo.teste.cjs
'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { criarNoAr, PASSOS, ondeRobo, appDoRobo } = require('./no-ar.cjs')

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
  assert.deepEqual(cmds, ['apps create', 'secrets import', 'deploy --remote-only'])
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
