'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { criarNoAr, nomeValido, nomeDaObra, candidatos, variaveisSupabase, chavePublica, laudoDoTexto, chaveSenha } = require('./no-ar.cjs')

function obra({ supabase = true, migrations = true, envExample = 'VITE_SUPABASE_URL=\nVITE_SUPABASE_ANON_KEY=\n' } = {}) {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'noar-'))
  const cwd = path.join(raiz, 'ponto')
  fs.mkdirSync(cwd)
  if (supabase) fs.mkdirSync(path.join(cwd, 'supabase', migrations ? 'migrations' : 'x'), { recursive: true })
  if (envExample !== null) fs.writeFileSync(path.join(cwd, '.env.example'), envExample)
  return { raiz, cwd }
}

function cofreMem(inicial = {}) {
  const m = new Map(Object.entries(inicial))
  return { ler: async (k) => m.get(k) ?? null, guardar: async (k, v) => { m.set(k, v) }, _m: m }
}

const APROVADO = '{"laudo":"aprovado","bloqueia":[]}'

function deps(over = {}) {
  const chamadas = { vercel: [], supabase: [], api: [], sql: [] }
  const base = {
    cofre: cofreMem({ 'contas/supabase': 'sbp_' + 'a'.repeat(40) }),
    vercel: async (args, o) => { chamadas.vercel.push({ args, entrada: o.entrada }); return { codigo: 0, saida: '' } },
    supabase: async (args, o) => { chamadas.supabase.push({ args, env: o.env }); return { codigo: 0, saida: '' } },
    git: async () => ({ codigo: 0, saida: 'https://github.com/ana/ponto.git\n' }),
    apiSupabase: async (m, c, corpo) => {
      chamadas.api.push({ m, c, corpo })
      if (c.endsWith('/database/query')) { chamadas.sql.push(corpo.query); return over.query ? over.query(corpo.query) : [] }
      if (c === '/v1/organizations') return [{ id: 'x', slug: 'ana-org' }]
      if (m === 'POST' && c === '/v1/projects') return { id: 'abcdefghijklmnopqrst' }
      if (c === '/v1/projects/abcdefghijklmnopqrst') return { status: 'ACTIVE_HEALTHY' }
      if (c.endsWith('/api-keys')) return [{ name: 'service_role', api_key: 'S'.repeat(40) }, { name: 'anon', api_key: 'A'.repeat(40) }]
      return null
    },
    sondar: async (url) => (url === 'https://ponto.vercel.app/' && !chamadas.vercel.some((v) => v.args[0] === 'deploy')
      ? { status: 404, cabecalhos: { 'x-vercel-error': 'DEPLOYMENT_NOT_FOUND' }, corpo: '' }
      : { status: 200, cabecalhos: {}, corpo: '<!doctype html><html></html>' }),
    perguntar: async () => APROVADO,
    corrigir: async () => {},
    esperar: async () => {},
    gerarSenha: () => 'senha-gerada-123',
  }
  return { d: { ...base, ...over }, chamadas }
}

test('nomes: válidos, a partir do nome da obra e sugestões', () => {
  assert.equal(nomeValido('pontoampla'), true)
  assert.equal(nomeValido('Ponto'), false)
  assert.equal(nomeValido('a'), false)
  assert.equal(nomeValido('ponto--x'), false)
  assert.equal(nomeDaObra('Ponto da Ampla'), 'ponto-da-ampla')
  assert.equal(nomeDaObra('Ação & Cia'), 'acao-cia')
  assert.deepEqual(candidatos('ponto', 'Ampla').slice(0, 3), ['ponto', 'pontoampla', 'ponto-ampla'])
})

test('variáveis do Supabase vêm só pelos NOMES do .env.example', () => {
  const v = variaveisSupabase('# banco\nVITE_SUPABASE_URL=https://x\nVITE_SUPABASE_ANON_KEY=\nSTRIPE_SECRET=\n')
  assert.deepEqual(v, { url: ['VITE_SUPABASE_URL'], chave: ['VITE_SUPABASE_ANON_KEY'], secreta: [] })
})

test('chave pública: nunca a service_role', () => {
  assert.equal(chavePublica([{ name: 'service_role', api_key: 'S'.repeat(40) }]), null)
  assert.equal(chavePublica([{ name: 'anon', api_key: 'A'.repeat(40) }]), 'A'.repeat(40))
  assert.equal(chavePublica([{ type: 'secret', api_key: 'S'.repeat(40) }, { type: 'publishable', api_key: 'P'.repeat(40) }]), 'P'.repeat(40))
})

test('laudo estranho = reprovado (fail-closed); aprovado não traz achados', () => {
  assert.equal(laudoDoTexto('não sei').laudo, 'reprovado')
  assert.deepEqual(laudoDoTexto(APROVADO), { laudo: 'aprovado', achados: [] })
  const r = laudoDoTexto('{"laudo":"reprovado","bloqueia":["Um funcionário via o ponto de outro."]}')
  assert.deepEqual(r.achados, ['Um funcionário via o ponto de outro.'])
})

test('nome livre: só DEPLOYMENT_NOT_FOUND é livre; o nome que já é da obra é "seu"', async () => {
  const { raiz } = obra()
  const { d } = deps({ sondar: async (u) => (u.startsWith('https://livre') ? { status: 404, cabecalhos: { 'x-vercel-error': 'DEPLOYMENT_NOT_FOUND' } } : u.startsWith('https://caiu') ? Promise.reject(new Error('x')) : { status: 200, cabecalhos: {} }) })
  const n = criarNoAr({ raiz, ...d })
  assert.equal(await n.nomeLivre('livre-1'), 'livre')
  assert.equal(await n.nomeLivre('ponto'), 'ocupado')
  assert.equal(await n.nomeLivre('caiu-1'), 'incerto')
  assert.equal(await n.nomeLivre('X'), 'invalido')
})

test('um clique: vistoria, banco em São Paulo, Vercel com variáveis pela entrada, GitHub, teste e no ar', async () => {
  const { raiz, cwd } = obra()
  const { d, chamadas } = deps()
  const n = criarNoAr({ raiz, ...d })
  await n.iniciar('ponto', 'ponto')
  await n._esperar('ponto')
  const e = n.estado('ponto')
  assert.equal(e.fase, 'noar', JSON.stringify(e))
  assert.equal(e.endereco, 'https://ponto.vercel.app')
  assert.ok(e.passos.every((p) => p.estado === 'feito' || ((p.id === 'acesso' || p.id === 'robo') && p.estado === 'pulado')), 'sem entrada com senha, o acesso do dono é pulado; sem fly.toml, o robô também')
  const criar = chamadas.api.find((a) => a.m === 'POST')
  assert.equal(criar.corpo.region, 'sa-east-1')
  assert.equal(criar.corpo.organization_slug, 'ana-org')
  assert.equal(await d.cofre.ler(chaveSenha('ponto')), 'senha-gerada-123')
  // senha e token nunca na linha de comando: só no ambiente
  for (const s of chamadas.supabase) assert.ok(!s.args.join(' ').includes('senha-gerada-123'))
  // banco pela API de gestão (HTTPS), nunca pela conexão direta do Postgres (Guilherme, 27/11/2026)
  assert.ok(!chamadas.supabase.some((s) => s.args[0] === 'link' || s.args[0] === 'db'))
  // variáveis pela entrada, nunca nos argumentos; nunca a service_role
  const envs = chamadas.vercel.filter((v) => v.args[0] === 'env')
  assert.deepEqual(envs.map((v) => v.args[2]), ['VITE_SUPABASE_URL', 'VITE_SUPABASE_ANON_KEY'])
  assert.deepEqual(envs.map((v) => v.entrada), ['https://abcdefghijklmnopqrst.supabase.co', 'A'.repeat(40)])
  assert.ok(!JSON.stringify(chamadas.vercel.map((v) => v.args)).includes('A'.repeat(40)))
  assert.ok(chamadas.vercel.some((v) => v.args.join(' ') === 'deploy --prod --yes'))
  assert.ok(chamadas.vercel.some((v) => v.args.join(' ') === 'git disconnect --yes'), 'mudança só vai ao ar com a aprovação')
  assert.ok(!chamadas.vercel.some((v) => v.args.join(' ') === 'git connect --yes'))
  // registro sem segredo
  const reg = fs.readFileSync(path.join(cwd, '.atlas', 'no-ar.json'), 'utf8')
  assert.ok(reg.includes('abcdefghijklmnopqrst') && reg.includes('https://ponto.vercel.app'))
  assert.ok(!reg.includes('senha') && !reg.includes('A'.repeat(40)) && !reg.includes('sbp_'))
})

test('obra sem supabase/: pula o banco e publica', async () => {
  const { raiz } = obra({ supabase: false })
  const { d, chamadas } = deps()
  const n = criarNoAr({ raiz, ...d })
  await n.iniciar('ponto', 'ponto')
  await n._esperar('ponto')
  const e = n.estado('ponto')
  assert.equal(e.fase, 'noar')
  assert.equal(e.passos.find((p) => p.id === 'banco').estado, 'pulado')
  assert.equal(chamadas.api.length, 0)
})

test('religar reaproveita o projeto do Supabase (não cria outro)', async () => {
  const { raiz, cwd } = obra()
  fs.mkdirSync(path.join(cwd, '.atlas'), { recursive: true })
  fs.writeFileSync(path.join(cwd, '.atlas', 'no-ar.json'), JSON.stringify({ nome: 'ponto', ref: 'abcdefghijklmnopqrst' }))
  const { d, chamadas } = deps()
  d.cofre._m.set(chaveSenha('ponto'), 'antiga')
  const n = criarNoAr({ raiz, ...d })
  await n.iniciar('ponto', 'ponto')
  await n._esperar('ponto')
  assert.equal(n.estado('ponto').fase, 'noar')
  // Não cria projeto: os únicos POST são as consultas (só leitura) das trancas do banco e o endereço do sistema (27/12/2026).
  assert.ok(!chamadas.api.some((a) => a.m === 'POST' && !a.c.endsWith('/database/query') && !(a.c.endsWith('/secrets') && a.corpo.every((x) => x.name === 'ENDERECO_DO_SISTEMA'))))
  assert.ok(chamadas.sql.every((q) => /^select\b/i.test(q)))
})

test('vistoria reprovada: para antes de publicar e mostra os pontos; corrigir manda pela linha', async () => {
  const { raiz } = obra()
  const corrigidos = []
  let rodando = 2
  const { d, chamadas } = deps({ perguntar: async () => (corrigidos.length ? APROVADO : '{"laudo":"reprovado","bloqueia":["Falta a página de privacidade."]}'), corrigir: async (p, a) => { corrigidos.push([p, a]) }, linhaRodando: () => rodando-- > 0 })
  const n = criarNoAr({ raiz, ...d })
  await n.iniciar('ponto', 'ponto')
  await n._esperar('ponto')
  const e = n.estado('ponto')
  assert.equal(e.fase, 'vistoria')
  assert.deepEqual(e.achados, ['Falta a página de privacidade.'])
  assert.equal(chamadas.vercel.length, 0)
  assert.equal(chamadas.api.length, 0)
  const c = await n.corrigir('ponto')
  assert.equal(c.fase, 'corrigindo')
  assert.deepEqual(corrigidos, [['ponto', ['Falta a página de privacidade.']]])
  await n._esperar('ponto')
  assert.equal(n.estado('ponto').fase, 'noar', 'depois da correção, confere de novo e publica sozinho')
})

test('sem a conta do Supabase ligada: erro no passo do banco, nada publicado', async () => {
  const { raiz } = obra()
  const { d, chamadas } = deps({ cofre: cofreMem({}) })
  const n = criarNoAr({ raiz, ...d })
  await n.iniciar('ponto', 'ponto')
  await n._esperar('ponto')
  const e = n.estado('ponto')
  assert.equal(e.fase, 'erro')
  assert.deepEqual(e.erro, { passo: 'banco', motivo: 'sem-conta-supabase' })
  assert.equal(chamadas.vercel.length, 0)
})

test('nome ocupado por outra pessoa é recusado antes de começar', async () => {
  const { raiz } = obra()
  const { d } = deps({ sondar: async () => ({ status: 200, cabecalhos: {}, corpo: '' }) })
  const n = criarNoAr({ raiz, ...d })
  await assert.rejects(n.iniciar('ponto', 'ponto'), /nome-ocupado/)
})

test('o site não respondeu no teste: erro no passo teste (não diz que está no ar)', async () => {
  const { raiz } = obra({ supabase: false })
  let depois = false
  const { d } = deps({ vercel: async (a) => { if (a[0] === 'deploy') depois = true; return { codigo: 0, saida: '' } }, sondar: async () => (depois ? { status: 500, cabecalhos: {}, corpo: '' } : { status: 404, cabecalhos: { 'x-vercel-error': 'DEPLOYMENT_NOT_FOUND' } }) })
  const n = criarNoAr({ raiz, ...d })
  await n.iniciar('ponto', 'ponto')
  await n._esperar('ponto')
  const e = n.estado('ponto')
  assert.equal(e.fase, 'erro')
  assert.equal(e.erro.passo, 'teste')
  assert.equal(e.endereco, null)
})

test('GitHub sem remoto: publica e avisa (não trava)', async () => {
  const { raiz } = obra({ supabase: false })
  const { d } = deps({ git: async () => ({ codigo: 1, saida: '' }) })
  const n = criarNoAr({ raiz, ...d })
  await n.iniciar('ponto', 'ponto')
  await n._esperar('ponto')
  const e = n.estado('ponto')
  assert.equal(e.fase, 'noar')
  assert.equal(e.passos.find((p) => p.id === 'github').estado, 'atencao')
  assert.equal(e.avisos.filter((a) => !/navegador/i.test(a)).length, 1, JSON.stringify(e.avisos))
})

test('estado depois de reabrir o app: o registro diz que está no ar', () => {
  const { raiz, cwd } = obra()
  fs.mkdirSync(path.join(cwd, '.atlas'), { recursive: true })
  fs.writeFileSync(path.join(cwd, '.atlas', 'no-ar.json'), JSON.stringify({ nome: 'ponto', endereco: 'https://ponto.vercel.app' }))
  const { d } = deps()
  const n = criarNoAr({ raiz, ...d })
  const e = n.estado('ponto')
  assert.equal(e.fase, 'noar')
  assert.equal(e.endereco, 'https://ponto.vercel.app')
})

test('pasta fora da raiz é recusada', async () => {
  const { raiz } = obra()
  const { d } = deps()
  const n = criarNoAr({ raiz, ...d })
  await assert.rejects(n.iniciar('../fora', 'ponto'))
})

const { pedirApiSupabase, sondarSite } = require('./no-ar-rede.cjs')

test('rede: só api.supabase.com com caminho /v1 fixo, token no cabeçalho', async () => {
  const vistos = []
  const enviar = async (o) => { vistos.push(o); return { status: 200, cabecalhos: {}, corpo: '[{"slug":"x"}]' } }
  assert.deepEqual(await pedirApiSupabase('GET', '/v1/organizations', null, 'sbp_t', { enviar }), [{ slug: 'x' }])
  assert.equal(vistos[0].host, 'api.supabase.com')
  assert.equal(vistos[0].cabecalhos.Authorization, 'Bearer sbp_t')
  await assert.rejects(pedirApiSupabase('DELETE', '/v1/projects/x', null, 't', { enviar }), /metodo-invalido/)
  await assert.rejects(pedirApiSupabase('GET', 'https://mal.com/v1/x', null, 't', { enviar }), /caminho-invalido/)
  await assert.rejects(pedirApiSupabase('GET', '/v1/x', null, 't', { enviar: async () => ({ status: 401, corpo: '' }) }), /supabase-401/)
})

test('rede: o motivo do Supabase (erro do SQL) vem junto no erro, para a tela', async () => {
  const corpo = JSON.stringify({ message: 'Failed to run sql query: ERROR:  42P01: relation "x" does not exist' })
  await assert.rejects(pedirApiSupabase('POST', '/v1/projects/abc/database/query', { query: 'x' }, 't', { enviar: async () => ({ status: 400, corpo }) }),
    (e) => e.message === 'supabase-400' && /relation "x" does not exist/.test(e.detalhe))
})

test('rede: sondar só endereço .vercel.app', async () => {
  const enviar = async (o) => ({ status: 200, cabecalhos: {}, corpo: o.host })
  assert.equal((await sondarSite('https://ponto.vercel.app/', { enviar })).corpo, 'ponto.vercel.app')
  await assert.rejects(sondarSite('https://ponto.vercel.app.mal.com/', { enviar }), /site-invalido/)
  await assert.rejects(sondarSite('http://ponto.vercel.app/', { enviar }), /site-invalido/)
})

test('API do Supabase: limite de 2 projetos grátis vira um motivo próprio (o cliente sabe o que fazer)', async () => {
  const corpo = JSON.stringify({ message: 'The following organization members have reached their maximum limits for the number of active free projects within organizations where they are an administrator or owner: guilherme (2 project limit).' })
  for (const status of [400, 402]) {
    await assert.rejects(pedirApiSupabase('POST', '/v1/projects', { name: 'ponto' }, 't', { enviar: async () => ({ status, corpo }) }), /^Error: supabase-limite-gratis$/)
  }
  await assert.rejects(pedirApiSupabase('POST', '/v1/projects', {}, 't', { enviar: async () => ({ status: 400, corpo: '{"message":"bad"}' }) }), /^Error: supabase-400$/)
})

test('conferirAntes: avisa ANTES de começar quanto banco a conta do Supabase já tem (limite grátis = 2)', async () => {
  const { raiz } = obra()
  const ativos = [{ status: 'ACTIVE_HEALTHY' }, { status: 'COMING_UP' }, { status: 'INACTIVE' }]
  const { d } = deps({ apiSupabase: async (m, c) => (c === '/v1/projects' ? ativos : null) })
  const n = criarNoAr({ raiz, ...d })
  assert.deepEqual(await n.conferirAntes('ponto'), { precisaBanco: true, bancoNovo: true, contaLigada: true, bancosAtivos: 2, precisaRobo: false, roboLigado: false })
  // sem pasta supabase: não precisa de banco
  const semBanco = obra({ supabase: false })
  assert.deepEqual(await criarNoAr({ raiz: semBanco.raiz, ...d }).conferirAntes('ponto'), { precisaBanco: false, bancoNovo: false, contaLigada: true, bancosAtivos: null, precisaRobo: false, roboLigado: false })
  // conta não ligada: diz isso, sem chamar a API
  const { d: d2, chamadas } = deps({ cofre: cofreMem({}) })
  assert.deepEqual(await criarNoAr({ raiz, ...d2 }).conferirAntes('ponto'), { precisaBanco: true, bancoNovo: true, contaLigada: false, bancosAtivos: null, precisaRobo: false, roboLigado: false })
  assert.equal(chamadas.api.length, 0)
  // API fora: não trava nada, só não sabe contar
  const { d: d3 } = deps({ apiSupabase: async () => { throw new Error('supabase-500') } })
  assert.equal((await criarNoAr({ raiz, ...d3 }).conferirAntes('ponto')).bancosAtivos, null)
})

test('banco que já existe na conta é desta obra: não pede banco novo nem avisa do limite (LOCAPONTO do Guilherme, 14/12/2026)', async () => {
  // O registro local perdeu a ref (a obra foi publicada pela nuvem do GitHub), mas o banco da obra está na conta.
  const projetos = [{ id: 'outrobancoqualquer01', name: 'invest-diario', status: 'ACTIVE_HEALTHY' }, { id: 'refdolocaponto00001', name: 'locaponto-app', status: 'ACTIVE_HEALTHY' }]
  const api = async (m, c) => (c === '/v1/projects' ? projetos : c === '/v1/organizations' ? [{ id: 'x', slug: 'ana-org' }] : null)
  // 1) pelo endereço do banco que a obra já usa (.env local: só a URL é lida)
  const a = obra()
  fs.writeFileSync(path.join(a.cwd, '.env'), 'VITE_SUPABASE_URL=https://refdolocaponto00001.supabase.co\nVITE_SUPABASE_ANON_KEY=xyz\n')
  const ra = await criarNoAr({ raiz: a.raiz, ...deps({ apiSupabase: api }).d }).conferirAntes('ponto')
  assert.equal(ra.bancoNovo, false)
  assert.equal(JSON.parse(fs.readFileSync(path.join(a.cwd, '.atlas', 'no-ar.json'), 'utf8')).ref, 'refdolocaponto00001')
  // 2) pelo nome do endereço guardado no registro
  const b = obra()
  fs.mkdirSync(path.join(b.cwd, '.atlas'), { recursive: true })
  fs.writeFileSync(path.join(b.cwd, '.atlas', 'no-ar.json'), JSON.stringify({ nome: 'locaponto-app' }))
  assert.equal((await criarNoAr({ raiz: b.raiz, ...deps({ apiSupabase: api }).d }).conferirAntes('ponto')).bancoNovo, false)
  // 3) URL de um banco que NÃO está na conta: não é desta obra; segue pedindo banco novo
  const c = obra()
  fs.writeFileSync(path.join(c.cwd, '.env.local'), 'VITE_SUPABASE_URL=https://bancodeoutraconta001.supabase.co\n')
  assert.equal((await criarNoAr({ raiz: c.raiz, ...deps({ apiSupabase: api }).d }).conferirAntes('ponto')).bancoNovo, true)
})

test('colocar no ar reaproveita o banco desta obra que já está na conta, sem criar outro', async () => {
  const o = obra()
  fs.writeFileSync(path.join(o.cwd, '.env'), 'VITE_SUPABASE_URL=https://abcdefghijklmnopqrst.supabase.co\n')
  const { d, chamadas } = deps()
  const base = d.apiSupabase
  d.apiSupabase = async (m, c, corpo) => (m === 'GET' && c === '/v1/projects' ? [{ id: 'abcdefghijklmnopqrst', name: 'ponto', status: 'ACTIVE_HEALTHY' }] : base(m, c, corpo))
  const n = criarNoAr({ raiz: o.raiz, ...d })
  await n.iniciar('ponto', 'ponto')
  await n._esperar('ponto')
  assert.equal(n.estado('ponto').fase, 'noar', JSON.stringify(n.estado('ponto')))
  assert.equal(chamadas.api.some((x) => x.m === 'POST' && x.c === '/v1/projects'), false)
  assert.equal(JSON.parse(fs.readFileSync(path.join(o.cwd, '.atlas', 'no-ar.json'), 'utf8')).ref, 'abcdefghijklmnopqrst')
})

function obraComMigrations() {
  const o = obra()
  const dir = path.join(o.cwd, 'supabase', 'migrations')
  fs.writeFileSync(path.join(dir, '20261120_ponto.sql'), 'create table public.marcacoes (id bigint primary key);\n')
  fs.writeFileSync(path.join(dir, '20261121_funcionarios.sql'), "create table public.funcionarios (id bigint primary key, nome text default 'x');\n")
  fs.writeFileSync(path.join(dir, 'leia-me.txt'), 'não é migration')
  return o
}
const erroApi = (msg, detalhe) => Object.assign(new Error(msg), detalhe ? { detalhe } : {})

test('migrations pela API de gestão do Supabase (HTTPS), em ordem, sem conexão direta ao Postgres (Guilherme, 27/11/2026)', async () => {
  const { raiz } = obraComMigrations()
  const { d, chamadas } = deps()
  const n = criarNoAr({ raiz, ...d })
  await n.iniciar('ponto', 'ponto')
  await n._esperar('ponto')
  assert.equal(n.estado('ponto').fase, 'noar', JSON.stringify(n.estado('ponto')))
  assert.ok(!chamadas.supabase.some((s) => s.args[0] === 'link' || s.args[0] === 'db'), 'nada de supabase link / db push')
  assert.ok(chamadas.api.filter((a) => a.c.endsWith('/database/query')).every((a) => a.m === 'POST' && a.c === '/v1/projects/abcdefghijklmnopqrst/database/query'))
  const sql = chamadas.sql
  assert.match(sql[0], /create table if not exists supabase_migrations\.schema_migrations/)
  const iPonto = sql.findIndex((q) => q.includes('public.marcacoes'))
  const iFunc = sql.findIndex((q) => q.includes('public.funcionarios'))
  assert.ok(iPonto > 0 && iFunc > iPonto, 'em ordem de nome')
  assert.match(sql[iPonto], /^begin;[\s\S]*insert into supabase_migrations\.schema_migrations[\s\S]*'20261120'[\s\S]*commit;$/)
  assert.ok(!sql.some((q) => q.includes('não é migration')))
})

test('migration já aplicada não roda de novo (religar ou "Tentar de novo")', async () => {
  const { raiz } = obraComMigrations()
  const { d, chamadas } = deps({ query: async (q) => (/select version/.test(q) ? [{ version: '20261120' }] : []) })
  const n = criarNoAr({ raiz, ...d })
  await n.iniciar('ponto', 'ponto')
  await n._esperar('ponto')
  assert.equal(n.estado('ponto').fase, 'noar')
  assert.ok(!chamadas.sql.some((q) => q.includes('public.marcacoes')))
  assert.ok(chamadas.sql.some((q) => q.includes('public.funcionarios')))
})

const ERRO_SQL = 'Failed to run sql query: ERROR:  42P01: relation "public.funcionarios" does not exist postgresql://postgres.abcdefghijklmnopqrst:senha-gerada-123@aws-0-sa-east-1.pooler.supabase.com:5432/postgres'

test('tabelas não subiram (erro de SQL): o erro vem resumido, sem senha, e "corrigir" manda para a linha e depois publica sozinho (Ponto, 26/11/2026)', async () => {
  const { raiz } = obraComMigrations()
  const corrigidos = []
  let falhas = 0, rodando = 1
  const { d } = deps({
    query: async (q) => { if (q.includes('public.marcacoes') && falhas++ === 0) throw erroApi('supabase-400', ERRO_SQL); return [] },
    corrigir: async (p, a) => { corrigidos.push([p, a]) },
    linhaRodando: () => rodando-- > 0,
  })
  const n = criarNoAr({ raiz, ...d })
  await n.iniciar('ponto', 'ponto')
  await n._esperar('ponto')
  const e = n.estado('ponto')
  assert.equal(e.fase, 'erro')
  assert.equal(e.erro.motivo, 'supabase-migrations')
  assert.match(e.erro.detalhe, /relation "public\.funcionarios" does not exist/)
  assert.match(e.erro.detalhe, /20261120_ponto\.sql/, 'diz qual arquivo falhou')
  assert.doesNotMatch(e.erro.detalhe, /senha-gerada-123|postgresql:\/\//)
  assert.equal(falhas, 1, 'erro de SQL não adianta repetir: não tenta de novo sozinho')
  const c = await n.corrigir('ponto')
  assert.equal(c.fase, 'corrigindo')
  assert.equal(corrigidos.length, 1)
  assert.match(corrigidos[0][1][0], /tabelas do banco.*supabase\/migrations/i)
  assert.match(corrigidos[0][1][0], /relation "public\.funcionarios" does not exist/)
  await n._esperar('ponto')
  assert.equal(n.estado('ponto').fase, 'noar', 'depois da correção, confere de novo e publica sozinho')
})

test('banco recém-criado ainda não responde: tenta de novo sozinho antes de desistir', async () => {
  const { raiz } = obraComMigrations()
  let vezes = 0
  const { d } = deps({ query: async (q) => { if (/create table if not exists/.test(q) && vezes++ < 2) throw erroApi('supabase-503'); return [] } })
  const n = criarNoAr({ raiz, ...d })
  await n.iniciar('ponto', 'ponto')
  await n._esperar('ponto')
  assert.equal(n.estado('ponto').fase, 'noar')
  assert.equal(vezes, 3)
})

test('internet cai sempre: motivo próprio (supabase-conexao), sem achar que é defeito da obra', async () => {
  const { raiz } = obraComMigrations()
  const { d } = deps({ query: async () => { throw erroApi('timeout') } })
  const n = criarNoAr({ raiz, ...d })
  await n.iniciar('ponto', 'ponto')
  await n._esperar('ponto')
  assert.equal(n.estado('ponto').erro.motivo, 'supabase-conexao')
  await assert.rejects(n.corrigir('ponto'), /nada-para-corrigir/)
})

test('chave do Supabase sem permissão no banco (401/403): motivo próprio, explicado na tela', async () => {
  const { raiz } = obraComMigrations()
  const { d } = deps({ query: async () => { throw erroApi('supabase-403') } })
  const n = criarNoAr({ raiz, ...d })
  await n.iniciar('ponto', 'ponto')
  await n._esperar('ponto')
  assert.equal(n.estado('ponto').erro.motivo, 'supabase-sem-permissao-banco')
})

function obraComFuncao() {
  const o = obra()
  fs.mkdirSync(path.join(o.cwd, 'supabase', 'functions', 'avisar'), { recursive: true })
  fs.writeFileSync(path.join(o.cwd, 'supabase', 'functions', 'avisar', 'index.ts'), 'Deno.serve(() => new Response("ok"))\n')
  fs.mkdirSync(path.join(o.cwd, 'supabase', 'functions', '_shared'), { recursive: true })
  return o
}

test('funções do servidor: montadas pelo próprio Supabase (--use-api), sem Docker e sem conexão direta ao banco', async () => {
  const { raiz } = obraComFuncao()
  const { d, chamadas } = deps()
  const n = criarNoAr({ raiz, ...d })
  await n.iniciar('ponto', 'ponto')
  await n._esperar('ponto')
  assert.equal(n.estado('ponto').fase, 'noar')
  const dep = chamadas.supabase.filter((s) => s.args[0] === 'functions')
  assert.equal(dep.length, 1, '_shared não é função')
  // 08/12/2026 (FIO do Luiz): o Supabase CLI 3 pede confirmação para mudar o projeto e, sem terminal, recusa
  // (HostedMutationConsentRequiredError). O "sim" do dono é o clique em Colocar no ar: vai --yes.
  assert.deepEqual(dep[0].args, ['functions', 'deploy', 'avisar', '--project-ref', 'abcdefghijklmnopqrst', '--use-api', '--yes'])
  assert.equal(dep[0].env.SUPABASE_ACCESS_TOKEN, 'sbp_' + 'a'.repeat(40))
  assert.equal(dep[0].env.SUPABASE_DB_PASSWORD, undefined, 'senha do banco não é necessária')
})

test('funções: internet/Supabase instável tenta de novo sozinho; não manda "corrigir" o que não é defeito da obra', async () => {
  const { raiz } = obraComFuncao()
  let vezes = 0
  const { d } = deps({ supabase: async (args) => (args[0] === 'functions' && vezes++ < 2 ? { codigo: 1, saida: 'Error: request failed: 503 Service Unavailable' } : { codigo: 0, saida: '' }) })
  const n = criarNoAr({ raiz, ...d })
  await n.iniciar('ponto', 'ponto')
  await n._esperar('ponto')
  assert.equal(n.estado('ponto').fase, 'noar')
  assert.equal(vezes, 3)
  const sempre = obraComFuncao()
  const { d: d2 } = deps({ supabase: async (args) => (args[0] === 'functions' ? { codigo: 1, saida: 'fetch failed: ETIMEDOUT' } : { codigo: 0, saida: '' }) })
  const n2 = criarNoAr({ raiz: sempre.raiz, ...d2 })
  await n2.iniciar('ponto', 'ponto')
  await n2._esperar('ponto')
  assert.equal(n2.estado('ponto').erro.motivo, 'supabase-conexao')
})

test('funções: chave sem permissão vira motivo explicado; erro no código da função vai para "Corrigir e continuar"', async () => {
  const a = obraComFuncao()
  const { d } = deps({ supabase: async (args) => (args[0] === 'functions' ? { codigo: 1, saida: 'Unexpected error deploying Function: 401 Unauthorized' } : { codigo: 0, saida: '' }) })
  const n = criarNoAr({ raiz: a.raiz, ...d })
  await n.iniciar('ponto', 'ponto')
  await n._esperar('ponto')
  assert.equal(n.estado('ponto').erro.motivo, 'supabase-sem-permissao-banco')
  const b = obraComFuncao()
  let vezes = 0
  const { d: d2 } = deps({ supabase: async (args) => { if (args[0] === 'functions') { vezes++; return { codigo: 1, saida: 'error: Module not found "npm:stripe@99"' } } return { codigo: 0, saida: '' } } })
  const n2 = criarNoAr({ raiz: b.raiz, ...d2 })
  await n2.iniciar('ponto', 'ponto')
  await n2._esperar('ponto')
  assert.equal(n2.estado('ponto').erro.motivo, 'supabase-funcoes')
  assert.equal(vezes, 1)
})

test('teste do endereço: espera até ~5 min (DNS e certificado do endereço novo) antes de dizer que não respondeu', async () => {
  const { raiz } = obra({ supabase: false })
  let sondas = 0
  const { d } = deps({ sondar: async (u) => {
    if (u === 'https://ponto.vercel.app/' && sondas === 0) { sondas++; return { status: 404, cabecalhos: { 'x-vercel-error': 'DEPLOYMENT_NOT_FOUND' }, corpo: '' } }
    sondas++
    return sondas < 20 ? { status: 404, cabecalhos: {}, corpo: '' } : { status: 200, cabecalhos: {}, corpo: '<!doctype html>' }
  } })
  const n = criarNoAr({ raiz, ...d })
  await n.iniciar('ponto', 'ponto')
  await n._esperar('ponto')
  assert.equal(n.estado('ponto').fase, 'noar')
})

test('Vercel que pisca (ligar, variáveis, publicar) tenta de novo sozinho; build quebrado não repete', async () => {
  const { raiz } = obra()
  const vezes = { link: 0, env: 0, deploy: 0 }
  let publicado = false
  const { d } = deps({
    vercel: async (args) => {
      const k = args[0]
      if (k in vezes && vezes[k]++ < 2) return { codigo: 1, saida: 'Error: getaddrinfo EAI_AGAIN api.vercel.com' }
      if (k === 'deploy') publicado = true
      return { codigo: 0, saida: '' }
    },
    sondar: async () => (publicado ? { status: 200, cabecalhos: {}, corpo: '<!doctype html>' } : { status: 404, cabecalhos: { 'x-vercel-error': 'DEPLOYMENT_NOT_FOUND' }, corpo: '' }),
  })
  const n = criarNoAr({ raiz, ...d })
  await n.iniciar('ponto', 'ponto')
  await n._esperar('ponto')
  assert.equal(n.estado('ponto').fase, 'noar', JSON.stringify(n.estado('ponto').erro))
  assert.equal(vezes.link, 3)
  assert.equal(vezes.deploy, 3)
})

test('chave pública do banco ainda não apareceu: espera e busca de novo; nunca publica o sistema sem ela', async () => {
  const { raiz } = obra()
  let pedidos = 0
  const base = deps().d.apiSupabase
  const { d, chamadas } = deps({ apiSupabase: async (m, c, corpo, t) => {
    if (c.endsWith('/api-keys')) { pedidos++; return pedidos < 3 ? [] : [{ name: 'anon', api_key: 'A'.repeat(40) }] }
    return base(m, c, corpo, t)
  } })
  const n = criarNoAr({ raiz, ...d })
  await n.iniciar('ponto', 'ponto')
  await n._esperar('ponto')
  assert.equal(n.estado('ponto').fase, 'noar')
  assert.equal(pedidos, 3)
  const sem = obra()
  const { d: d2 } = deps({ apiSupabase: async (m, c, corpo, t) => (c.endsWith('/api-keys') ? [] : base(m, c, corpo, t)) })
  const n2 = criarNoAr({ raiz: sem.raiz, ...d2 })
  await n2.iniciar('ponto', 'ponto')
  await n2._esperar('ponto')
  assert.equal(n2.estado('ponto').erro.motivo, 'supabase-sem-chave')
  void chamadas
})

test('acompanhamento: cada etapa conta o avanço de verdade (tabelas, funções), guarda quanto levou e o diário com hora', async () => {
  const { raiz, cwd } = obraComMigrations()
  fs.mkdirSync(path.join(cwd, 'supabase', 'functions', 'avisar'), { recursive: true })
  const vistos = []
  let n = null
  const relogio = { t: Date.parse('2026-11-27T08:40:00Z') }
  const { d } = deps({ query: async (q) => { if (/public\.(marcacoes|funcionarios)/.test(q)) vistos.push(n.estado('ponto').sub); return [] } })
  n = criarNoAr({ raiz, ...d, agora: () => new Date((relogio.t += 1000)) })
  await n.iniciar('ponto', 'ponto')
  await n._esperar('ponto')
  const e = n.estado('ponto')
  assert.equal(e.fase, 'noar')
  assert.deepEqual(vistos.map((s) => s.texto), ['Criando as tabelas · 1 de 2', 'Criando as tabelas · 2 de 2'])
  assert.ok(vistos[0].pct < vistos[1].pct, 'a barra anda com a contagem')
  assert.equal(typeof vistos[0].inicio, 'number')
  assert.equal(typeof vistos[0].noticia, 'number')
  for (const p of ['vistoria', 'banco', 'publicar']) assert.ok(e.duracoes[p] > 0, p)
  const textos = e.diario.map((l) => l.texto)
  assert.ok(textos.includes('Vistoria aprovada.'))
  assert.ok(textos.includes('Tabelas prontas: 2 arquivos.'))
  assert.ok(textos.some((t) => /Vercel publicou o sistema/.test(t)))
  assert.ok(e.diario.every((l) => /^\d{4}-\d\d-\d\dT/.test(l.hora)))
  assert.ok(e.diario.length <= 30)
  assert.equal(e.sub, null, 'no fim não fica etapa "agora"')
})

test('a Vercel não conseguiu montar o sistema (erro de build): vira "vercel-build" com o resumo e a linha corrige', async () => {
  const { raiz } = obra()
  const corrigidos = []
  let deploys = 0
  const { d } = deps({
    vercel: async (args) => (args[0] === 'deploy' && deploys++ === 0 ? { codigo: 1, saida: 'Building...\nsrc/App.tsx(12,3): error TS2304: Cannot find name \'Ponto\'.\nError: Command "npm run build" exited with 2\n' } : { codigo: 0, saida: '' }),
    corrigir: async (p, a) => { corrigidos.push(a) },
    linhaRodando: () => false,
    sondar: async () => (deploys > 1 ? { status: 200, cabecalhos: {}, corpo: '<!doctype html><html></html>' } : { status: 404, cabecalhos: { 'x-vercel-error': 'DEPLOYMENT_NOT_FOUND' }, corpo: '' }),
  })
  const n = criarNoAr({ raiz, ...d })
  await n.iniciar('ponto', 'ponto')
  await n._esperar('ponto')
  const e = n.estado('ponto')
  assert.equal(e.erro.motivo, 'vercel-build')
  assert.match(e.erro.detalhe, /error TS2304/)
  await n.corrigir('ponto')
  assert.match(corrigidos[0][0], /npm run build.*error TS2304/s)
  await n._esperar('ponto')
  assert.equal(n.estado('ponto').fase, 'noar')
})

// Achado em 26/11/2026 (Guilherme sem cota do Claude): a vistoria lançava 'claude-cota' e a tela dizia "defeito do Atlas".
// Agora a obra espera a cota renovar sozinha (mostrando que está esperando) e continua de onde parou.
test('cota do Claude acabou na vistoria: espera sozinho (mostra na tela) e continua quando renova', async () => {
  const { raiz } = obra({ supabase: false })
  let vezes = 0
  let vistoDuranteEspera = null
  const { d } = deps({
    perguntar: async () => { vezes++; if (vezes <= 2) throw new Error('claude-cota'); return APROVADO },
    esperar: async () => { if (vistoDuranteEspera === null) vistoDuranteEspera = n.estado('ponto') },
  })
  const n = criarNoAr({ raiz, ...d })
  await n.iniciar('ponto', 'ponto')
  await n._esperar('ponto')
  assert.equal(vistoDuranteEspera.esperandoCota, true)
  assert.equal(vistoDuranteEspera.fase, 'rodando')
  const e = n.estado('ponto')
  assert.equal(e.fase, 'noar')
  assert.equal(e.esperandoCota, false)
  assert.equal(vezes, 3)
})

test('cota que não renova nunca: depois do prazo vira erro explicado (claude-cota), não fica girando para sempre', async () => {
  const { raiz } = obra({ supabase: false })
  const { d } = deps({ perguntar: async () => { throw new Error('claude-cota') } })
  const n = criarNoAr({ raiz, ...d, esperasCota: 3 })
  await n.iniciar('ponto', 'ponto')
  await n._esperar('ponto')
  const e = n.estado('ponto')
  assert.equal(e.fase, 'erro')
  assert.equal(e.erro.motivo, 'claude-cota')
  assert.equal(e.esperandoCota, false)
})

// Guilherme, 27/11/2026: "Deploy bloqueado" na Vercel (o autor das mudanças é o Atlas, que a Vercel não reconhece) e
// "não consegui acessar" (o sistema só entra por convite e ninguém criava a conta do dono).
const { chaveSecreta, usaLogin, RE_BLOQUEADO } = require('./no-ar.cjs')
const BLOQUEIO = 'Error: The Deployment was blocked because the commit author does not have contributing access to the project on Vercel. Hobby teams do not support collaboration.'

test('bloqueio da Vercel pelo autor: publica de novo sem o histórico do GitHub junto e devolve o .git no lugar', async () => {
  const { raiz, cwd } = obra()
  fs.mkdirSync(path.join(cwd, '.git'))
  fs.writeFileSync(path.join(cwd, '.git', 'HEAD'), 'ref: refs/heads/main\n')
  const deploys = []
  let publicado = false
  const { d } = deps({
    vercel: async (args, o) => {
      if (args[0] !== 'deploy') return { codigo: 0, saida: '' }
      deploys.push({ env: o.env || null, temGit: fs.existsSync(path.join(cwd, '.git')) })
      if (deploys.length === 1) return { codigo: 1, saida: BLOQUEIO }
      publicado = true
      return { codigo: 0, saida: '' }
    },
    sondar: async () => (publicado ? { status: 200, cabecalhos: {}, corpo: '<!doctype html>' } : { status: 404, cabecalhos: { 'x-vercel-error': 'DEPLOYMENT_NOT_FOUND' }, corpo: '' }),
  })
  const n = criarNoAr({ raiz, ...d })
  await n.iniciar('ponto', 'ponto')
  await n._esperar('ponto')
  assert.equal(n.estado('ponto').fase, 'noar', JSON.stringify(n.estado('ponto').erro))
  assert.equal(deploys.length, 2)
  assert.equal(deploys[0].temGit, true)
  assert.equal(deploys[1].temGit, false, 'na segunda vez o .git fica fora da pasta enviada')
  assert.ok(deploys[1].env && deploys[1].env.GIT_DIR, 'e o git não acha o histórico')
  assert.equal(fs.readFileSync(path.join(cwd, '.git', 'HEAD'), 'utf8'), 'ref: refs/heads/main\n', 'o .git volta inteiro')
  assert.equal(fs.readdirSync(raiz).filter((x) => x.startsWith('.atlas-git-pausa')).length, 0)
})

test('bloqueio da Vercel que continua: motivo próprio (vercel-bloqueado), sem mandar a linha "corrigir" e com o .git de volta', async () => {
  const { raiz, cwd } = obra()
  fs.mkdirSync(path.join(cwd, '.git'))
  const { d } = deps({ vercel: async (args) => (args[0] === 'deploy' ? { codigo: 1, saida: BLOQUEIO } : { codigo: 0, saida: '' }) })
  const n = criarNoAr({ raiz, ...d })
  await n.iniciar('ponto', 'ponto')
  await n._esperar('ponto')
  const e = n.estado('ponto')
  assert.equal(e.erro && e.erro.motivo, 'vercel-bloqueado')
  assert.ok(fs.existsSync(path.join(cwd, '.git')))
})

test('o Atlas fechou no meio da publicação de novo: o .git volta na próxima vez', async () => {
  const { raiz, cwd } = obra()
  const pausa = path.join(raiz, '.atlas-git-pausa-ponto')
  fs.mkdirSync(pausa)
  fs.writeFileSync(path.join(pausa, 'HEAD'), 'x')
  const { d } = deps()
  const n = criarNoAr({ raiz, ...d })
  await n.iniciar('ponto', 'ponto')
  await n._esperar('ponto')
  assert.equal(fs.readFileSync(path.join(cwd, '.git', 'HEAD'), 'utf8'), 'x')
  assert.ok(!fs.existsSync(pausa))
})

test('RE_BLOQUEADO reconhece as mensagens da Vercel e não confunde com build quebrado', () => {
  for (const m of [BLOQUEIO, 'The Deployment was blocked because GitHub could not associate the committer with a GitHub user.', 'The Deployment was blocked because there was no git user associated with the commit.']) assert.ok(RE_BLOQUEADO.test(m), m)
  assert.ok(!RE_BLOQUEADO.test('Error: Command "npm run build" exited with 1'))
})

const LOGIN = "import { supabase } from './banco'\nexport const entrar = (e, s) => supabase.auth.signInWithPassword({ email: e, password: s })\n"
function obraComLogin() {
  const o = obra()
  fs.mkdirSync(path.join(o.cwd, 'src'))
  fs.writeFileSync(path.join(o.cwd, 'src', 'entrar.ts'), LOGIN)
  return o
}
const comChaves = (base) => async (m, c, corpo) => (c.endsWith('/api-keys?reveal=true') ? [{ type: 'publishable', api_key: 'P'.repeat(40) }, { type: 'secret', api_key: 'sb_secret_' + 'S'.repeat(40) }] : base(m, c, corpo))

test('primeiro acesso: cria a conta do dono com o e-mail da licença (confirmada, sem senha, papel dono) e não repete', async () => {
  const { raiz, cwd } = obraComLogin()
  const criadas = []
  const { d } = deps()
  const n = criarNoAr({ raiz, ...d, apiSupabase: comChaves(d.apiSupabase), emailDoDono: async () => ' Gui@Exemplo.com ', authSupabase: async (ref, m, c, corpo, chave) => { criadas.push({ ref, m, c, corpo, chave }); return { id: 'u1' } } })
  await n.iniciar('ponto', 'ponto')
  await n._esperar('ponto')
  const e = n.estado('ponto')
  assert.equal(e.fase, 'noar', JSON.stringify(e.erro))
  assert.equal(e.passos.find((p) => p.id === 'acesso').estado, 'feito')
  assert.deepEqual(e.acesso, { email: 'gui@exemplo.com', novo: true, senha: false })
  assert.equal(criadas.length, 1)
  assert.deepEqual(criadas[0], { ref: 'abcdefghijklmnopqrst', m: 'POST', c: '/auth/v1/admin/users', corpo: { email: 'gui@exemplo.com', email_confirm: true, app_metadata: { papel: 'dono' } }, chave: 'sb_secret_' + 'S'.repeat(40) })
  assert.ok(!('password' in criadas[0].corpo), 'o Atlas não define senha')
  const registro = fs.readFileSync(path.join(cwd, '.atlas', 'no-ar.json'), 'utf8')
  assert.ok(!registro.includes('sb_secret_'), 'a chave secreta nunca vai para arquivo')
  // Colocar no ar de novo (ex.: depois de uma mudança): não cria de novo
  await n.iniciar('ponto', 'ponto')
  await n._esperar('ponto')
  assert.equal(criadas.length, 1)
  assert.deepEqual(n.estado('ponto').acesso, { email: 'gui@exemplo.com', novo: true, senha: false })
})

test('primeiro acesso: o e-mail já tinha conta (422) segue normal, sem erro', async () => {
  const { raiz } = obraComLogin()
  const { d } = deps()
  const n = criarNoAr({ raiz, ...d, apiSupabase: comChaves(d.apiSupabase), emailDoDono: async () => 'gui@exemplo.com', authSupabase: async () => { throw Object.assign(new Error('supabase-422'), { detalhe: 'email_exists' }) } })
  await n.iniciar('ponto', 'ponto')
  await n._esperar('ponto')
  const e = n.estado('ponto')
  assert.equal(e.fase, 'noar')
  assert.deepEqual(e.acesso, { email: 'gui@exemplo.com', novo: false, senha: false })
})

test('primeiro acesso: sistema sem entrada com senha pula; sem e-mail ou sem chave avisa, mas o sistema fica no ar', async () => {
  { // sem login no código
    const { raiz } = obra()
    let chamou = false
    const { d } = deps()
    const n = criarNoAr({ raiz, ...d, apiSupabase: comChaves(d.apiSupabase), emailDoDono: async () => 'a@b.com', authSupabase: async () => { chamou = true } })
    await n.iniciar('ponto', 'ponto'); await n._esperar('ponto')
    assert.equal(n.estado('ponto').passos.find((p) => p.id === 'acesso').estado, 'pulado')
    assert.equal(chamou, false)
  }
  { // sem e-mail
    const { raiz } = obraComLogin()
    const { d } = deps()
    const n = criarNoAr({ raiz, ...d, apiSupabase: comChaves(d.apiSupabase), emailDoDono: async () => null, authSupabase: async () => ({}) })
    await n.iniciar('ponto', 'ponto'); await n._esperar('ponto')
    const e = n.estado('ponto')
    assert.equal(e.fase, 'noar')
    assert.equal(e.passos.find((p) => p.id === 'acesso').estado, 'atencao')
    assert.ok(e.avisos.some((a) => /seu e-mail/.test(a)))
  }
  { // Supabase fora na hora de criar
    const { raiz } = obraComLogin()
    const { d } = deps()
    const n = criarNoAr({ raiz, ...d, apiSupabase: comChaves(d.apiSupabase), emailDoDono: async () => 'a@b.com', authSupabase: async () => { throw new Error('timeout') } })
    await n.iniciar('ponto', 'ponto'); await n._esperar('ponto')
    const e = n.estado('ponto')
    assert.equal(e.fase, 'noar')
    assert.equal(e.passos.find((p) => p.id === 'acesso').estado, 'atencao')
    assert.equal(e.acesso, null)
  }
})

test('chave secreta: só a de verdade (nunca a pública nem a mascarada)', () => {
  assert.equal(chaveSecreta([{ type: 'publishable', api_key: 'P'.repeat(40) }]), null)
  assert.equal(chaveSecreta([{ type: 'secret', api_key: 'sb_secret_••••••••••••••••••••••' }]), null)
  assert.equal(chaveSecreta([{ name: 'anon', api_key: 'A'.repeat(40) }, { name: 'service_role', api_key: 'S'.repeat(40) }]), 'S'.repeat(40))
})

test('usaLogin: acha o Supabase Auth no código, ignora node_modules', () => {
  const { cwd } = obra()
  fs.mkdirSync(path.join(cwd, 'node_modules', 'x'), { recursive: true })
  fs.writeFileSync(path.join(cwd, 'node_modules', 'x', 'i.js'), LOGIN)
  assert.equal(usaLogin(cwd), false)
  fs.mkdirSync(path.join(cwd, 'app'))
  fs.writeFileSync(path.join(cwd, 'app', 'login.tsx'), LOGIN)
  assert.equal(usaLogin(cwd), true)
})

test('pedirAuthSupabase: só <ref>.supabase.co/auth/v1/admin/users, chave no cabeçalho, erro sem e-mail', async () => {
  const { pedirAuthSupabase } = require('./no-ar-rede.cjs')
  const vistos = []
  const enviar = async (o) => { vistos.push(o); return { status: 422, corpo: JSON.stringify({ error_code: 'email_exists', msg: 'gui@x.com já existe' }) } }
  await assert.rejects(pedirAuthSupabase('abcdefghijklmnopqrst', 'POST', '/auth/v1/admin/users', { email: 'gui@x.com' }, 'sb_secret_x', { enviar }), (e) => e.message === 'supabase-422' && e.detalhe === 'email_exists')
  assert.equal(vistos[0].host, 'abcdefghijklmnopqrst.supabase.co')
  assert.equal(vistos[0].cabecalhos.apikey, 'sb_secret_x')
  assert.ok(!vistos[0].caminho.includes('sb_secret'))
  for (const [ref, m, c] of [['evil.com/x', 'POST', '/auth/v1/admin/users'], ['abcdefghijklmnopqrst', 'DELETE', '/auth/v1/admin/users'], ['abcdefghijklmnopqrst', 'POST', '/auth/v1/admin/users/1'], ['abcdefghijklmnopqrst', 'POST', '/rest/v1/perfis']]) {
    await assert.rejects(pedirAuthSupabase(ref, m, c, {}, 'k', { enviar }))
  }
  assert.equal(vistos.length, 1)
})

test('licença: email() devolve o e-mail guardado no cofre (ou null)', async () => {
  const { criarLicenca } = require('./licenca.cjs')
  const com = criarLicenca({ cofre: cofreMem({ 'atlas/dispositivo': JSON.stringify({ token: 't', email: 'gui@exemplo.com' }) }), hashComputador: async () => 'h' })
  assert.equal(await com.email(), 'gui@exemplo.com')
  const sem = criarLicenca({ cofre: cofreMem(), hashComputador: async () => 'h' })
  assert.equal(await sem.email(), null)
})


// Guilherme, 28/11/2026: "não funcionou o reset de senha". O e-mail padrão do Supabase só vai para a equipe do projeto e o link
// apontava para localhost:3000. Agora: links apontados para o endereço do sistema e senha criada no próprio Atlas.
const UID = '11111111-2222-3333-4444-555555555555'
function comConfig(base, cfg, patches) {
  return comChaves(async (m, c, corpo) => {
    if (c.endsWith('/config/auth')) { if (m === 'PATCH') { patches.push(corpo); return {} } return cfg }
    return base(m, c, corpo)
  })
}

// Luiz (27/12/2026, FIO): o botão "Corrigir" precisava do endereço do sistema, e ele teve de colar à mão no Supabase.
const doEndereco = (api) => api.filter((x) => x.m === 'POST' && x.c.endsWith('/secrets') && Array.isArray(x.corpo)).flatMap((x) => x.corpo).filter((x) => x.name === 'ENDERECO_DO_SISTEMA')
test('publicar grava sozinho o endereço do sistema nos segredos das funções, mesmo sem login', async () => {
  const { raiz } = obra()
  const { d, chamadas } = deps()
  const n = criarNoAr({ raiz, ...d })
  await n.iniciar('ponto', 'ponto'); await n._esperar('ponto')
  assert.equal(n.estado('ponto').fase, 'noar')
  assert.deepEqual(doEndereco(chamadas.api), [{ name: 'ENDERECO_DO_SISTEMA', value: 'https://ponto.vercel.app' }])
})

test('publicar: com domínio próprio, o endereço gravado é o do cliente', async () => {
  const { raiz } = obra()
  const { d, chamadas } = deps()
  const n = criarNoAr({ raiz, ...d, apiSupabase: async (m, c, corpo) => (m === 'GET' && c.endsWith('/config/auth') ? { site_url: 'https://ponto.com.br/' } : d.apiSupabase(m, c, corpo)) })
  await n.iniciar('ponto', 'ponto'); await n._esperar('ponto')
  assert.deepEqual(doEndereco(chamadas.api).map((x) => x.value), ['https://ponto.com.br'])
})

test('publicar: se o endereço não gravar, o sistema fica no ar e o Atlas avisa', async () => {
  const { raiz, cwd } = obra()
  fs.mkdirSync(path.join(cwd, 'supabase', 'functions'))
  const { d } = deps()
  const n = criarNoAr({ raiz, ...d, apiSupabase: async (m, c, corpo) => { if (m === 'POST' && c.endsWith('/secrets') && corpo.some((x) => x.name === 'ENDERECO_DO_SISTEMA')) throw new Error('fora'); return d.apiSupabase(m, c, corpo) } })
  await n.iniciar('ponto', 'ponto'); await n._esperar('ponto')
  assert.equal(n.estado('ponto').fase, 'noar')
  assert.ok(n.estado('ponto').avisos.some((a) => /endereço do sistema/.test(a)))
})

test('links de senha: troca o localhost:3000 do projeto novo pelo endereço do sistema e libera o endereço para voltar', async () => {
  const { raiz } = obraComLogin()
  const patches = []
  const { d } = deps()
  const n = criarNoAr({ raiz, ...d, apiSupabase: comConfig(d.apiSupabase, { site_url: 'http://localhost:3000', uri_allow_list: '' }, patches), emailDoDono: async () => 'gui@exemplo.com', authSupabase: async () => ({ id: UID }) })
  await n.iniciar('ponto', 'ponto'); await n._esperar('ponto')
  assert.deepEqual(patches, [{ site_url: 'https://ponto.vercel.app', uri_allow_list: 'https://ponto.vercel.app/**' }])
})

test('links de senha: endereço que o cliente já configurou fica; só acrescenta o do sistema à lista', async () => {
  const { raiz } = obraComLogin()
  const patches = []
  const { d } = deps()
  const n = criarNoAr({ raiz, ...d, apiSupabase: comConfig(d.apiSupabase, { site_url: 'https://ponto.com.br', uri_allow_list: 'https://ponto.com.br/**' }, patches), emailDoDono: async () => 'gui@exemplo.com', authSupabase: async () => ({ id: UID }) })
  await n.iniciar('ponto', 'ponto'); await n._esperar('ponto')
  assert.deepEqual(patches, [{ uri_allow_list: 'https://ponto.com.br/**,https://ponto.vercel.app/**' }])
})

test('senha do dono criada no Atlas: grava na conta (PUT com a chave secreta), marca "senha criada" e não guarda a senha', async () => {
  const { raiz, cwd } = obraComLogin()
  const chamadas = []
  const { d } = deps()
  const n = criarNoAr({ raiz, ...d, apiSupabase: comChaves(d.apiSupabase), emailDoDono: async () => 'gui@exemplo.com', authSupabase: async (ref, m, c, corpo, chave) => { chamadas.push({ m, c, corpo, chave }); return m === 'POST' ? { id: UID } : {} } })
  await n.iniciar('ponto', 'ponto'); await n._esperar('ponto')
  await assert.rejects(n.definirSenha('ponto', 'curta'), /senha-curta/)
  assert.deepEqual(await n.definirSenha('ponto', 'pontodaampla26'), { ok: true })
  const put = chamadas.find((x) => x.m === 'PUT')
  assert.deepEqual(put, { m: 'PUT', c: `/auth/v1/admin/users/${UID}`, corpo: { password: 'pontodaampla26' }, chave: 'sb_secret_' + 'S'.repeat(40) })
  assert.equal(n.estado('ponto').acesso.senha, true)
  const reg = fs.readFileSync(path.join(cwd, '.atlas', 'no-ar.json'), 'utf8')
  assert.ok(!reg.includes('pontodaampla26') && !reg.includes('sb_secret_'), 'nem a senha nem a chave vão para arquivo')
  assert.match(reg, /"senha":true/)
})

test('senha do dono: conta criada antes (sem id guardado) é achada pelo e-mail', async () => {
  const { raiz, cwd } = obraComLogin()
  fs.mkdirSync(path.join(cwd, '.atlas'), { recursive: true })
  fs.writeFileSync(path.join(cwd, '.atlas', 'no-ar.json'), JSON.stringify({ versao: 1, nome: 'ponto', ref: 'abcdefghijklmnopqrst', endereco: 'https://ponto.vercel.app', acesso: { email: 'gui@exemplo.com', novo: true } }))
  const chamadas = []
  const { d } = deps()
  const n = criarNoAr({ raiz, ...d, apiSupabase: comChaves(d.apiSupabase), authSupabase: async (ref, m, c) => { chamadas.push(`${m} ${c}`); return m === 'GET' ? { users: [{ id: 'aaaaaaaa-2222-3333-4444-555555555555', email: 'outra@x.com' }, { id: UID, email: 'Gui@Exemplo.com' }] } : {} } })
  assert.deepEqual(await n.definirSenha('ponto', 'pontodaampla26'), { ok: true })
  assert.deepEqual(chamadas, ['GET /auth/v1/admin/users?page=1&per_page=200', `PUT /auth/v1/admin/users/${UID}`])
})

test('pedirAuthSupabase e pedirApiSupabase: só os caminhos da senha e da configuração de login', async () => {
  const { pedirAuthSupabase, pedirApiSupabase } = require('./no-ar-rede.cjs')
  const enviar = async () => ({ status: 200, corpo: '{}' })
  await pedirAuthSupabase('abcdefghijklmnopqrst', 'PUT', `/auth/v1/admin/users/${UID}`, { password: 'x' }, 'k', { enviar })
  await pedirAuthSupabase('abcdefghijklmnopqrst', 'GET', '/auth/v1/admin/users?page=1&per_page=200', null, 'k', { enviar })
  await assert.rejects(pedirAuthSupabase('abcdefghijklmnopqrst', 'PUT', '/auth/v1/admin/users', {}, 'k', { enviar }))
  await assert.rejects(pedirAuthSupabase('abcdefghijklmnopqrst', 'GET', '/auth/v1/admin/users?page=1&per_page=200&x=1', null, 'k', { enviar }))
  await pedirApiSupabase('PATCH', '/v1/projects/abcdefghijklmnopqrst/config/auth', {}, 't', { enviar })
  await assert.rejects(pedirApiSupabase('PATCH', '/v1/projects/abcdefghijklmnopqrst/database/query', {}, 't', { enviar }))
})

test('Resend verificado: o login do sistema passa a mandar e-mail pelo Resend do domínio do cliente (só o domínio fica no registro)', async () => {
  const { raiz, cwd } = obraComLogin()
  const patches = []
  const { d } = deps()
  const cfg = { dominio: 'ampla.com.br', senha: 're_' + 'E'.repeat(30) }
  const n = criarNoAr({ raiz, ...d, apiSupabase: comConfig(d.apiSupabase, { site_url: 'https://ponto.vercel.app', uri_allow_list: 'https://ponto.vercel.app/**' }, patches), emailDoDono: async () => 'gui@exemplo.com', authSupabase: async () => ({ id: UID }), emailDoSistema: async () => cfg })
  await n.iniciar('ponto', 'ponto'); await n._esperar('ponto')
  assert.deepEqual(patches, [{ external_email_enabled: true, smtp_admin_email: 'nao-responda@ampla.com.br', smtp_host: 'smtp.resend.com', smtp_port: '465', smtp_user: 'resend', smtp_pass: cfg.senha, smtp_sender_name: 'ponto' }])
  assert.deepEqual(n.estado('ponto').email, { dominio: 'ampla.com.br' })
  const reg = fs.readFileSync(path.join(cwd, '.atlas', 'no-ar.json'), 'utf8')
  assert.ok(!reg.includes('re_E'), 'a chave de envio não vai para arquivo')
  // obra já publicada: ligarEmails() direto (quando o domínio verifica depois)
  patches.length = 0
  assert.deepEqual(await n.ligarEmails('ponto'), { ok: true, dominio: 'ampla.com.br' })
  assert.equal(patches.length, 1)
  const sem = criarNoAr({ raiz, ...d, apiSupabase: comChaves(d.apiSupabase), emailDoSistema: async () => null })
  assert.deepEqual(await sem.ligarEmails('ponto'), { ok: false, motivo: 'resend-sem-dominio' })
})

// Pessoas da equipe (Luiz, 28/11/2026, abas 4 e 5 aprovadas): o dono coloca gente da equipe pelo Atlas, sem depender de e-mail.
function obraPublicada(papeis) {
  const o = obraComLogin()
  fs.mkdirSync(path.join(o.cwd, '.atlas'), { recursive: true })
  fs.writeFileSync(path.join(o.cwd, '.atlas', 'no-ar.json'), JSON.stringify({ versao: 1, nome: 'ponto', ref: 'abcdefghijklmnopqrst', endereco: 'https://ponto.vercel.app', acesso: { email: 'gui@exemplo.com', novo: true, id: UID, senha: true } }))
  if (papeis !== undefined) { fs.mkdirSync(path.join(o.cwd, 'docs'), { recursive: true }); fs.writeFileSync(path.join(o.cwd, 'docs', 'papeis.json'), typeof papeis === 'string' ? papeis : JSON.stringify(papeis)) }
  return o
}
const PAPEIS4 = { papeis: [
  { id: 'dono', nome: 'Dono', descricao: 'vê e muda tudo', interno: true },
  { id: 'gerente', nome: 'Gerente', descricao: 'cuida da agenda', interno: true },
  { id: 'profissional', nome: 'Profissional', descricao: 'vê os próprios horários', interno: true },
  { id: 'cliente', nome: 'Cliente', descricao: 'marca horário', interno: false },
] }
const U2 = 'aaaaaaaa-2222-3333-4444-555555555555'

test('papéis da equipe: lê docs/papeis.json da obra (só os internos); sem o arquivo, dono e funcionário', async () => {
  const { raiz } = obraPublicada(PAPEIS4)
  const { d } = deps()
  const n = criarNoAr({ raiz, ...d })
  assert.deepEqual((await n.papeis('ponto')).map((p) => p.id), ['dono', 'gerente', 'profissional'])
  const o2 = obraPublicada()
  const n2 = criarNoAr({ raiz: o2.raiz, ...d })
  assert.deepEqual((await n2.papeis('ponto')).map((p) => [p.id, p.nome]), [['dono', 'Dono'], ['equipe', 'Funcionário']])
  const o3 = obraPublicada('{ quebrado')
  assert.deepEqual((await criarNoAr({ raiz: o3.raiz, ...d }).papeis('ponto')).map((p) => p.id), ['dono', 'equipe'])
})

test('colocar uma pessoa: cria a conta confirmada com papel, nome e senha inicial que obriga trocar; a senha não vai para arquivo', async () => {
  const { raiz, cwd } = obraPublicada(PAPEIS4)
  const chamadas = []
  const { d } = deps()
  const n = criarNoAr({ raiz, ...d, apiSupabase: comChaves(d.apiSupabase), authSupabase: async (ref, m, c, corpo, chave) => { chamadas.push({ m, c, corpo, chave }); return { id: U2 } } })
  const r = await n.colocarPessoa('ponto', { nome: ' Rafael Souza ', email: ' Rafael@Ampla.com.br ', papel: 'gerente' })
  assert.equal(r.ok, true)
  assert.equal(r.id, U2)
  assert.match(r.senha, /^[a-z]+-[a-z]+-[a-z]+-\d{2}$/)
  assert.ok(r.senha.length >= 12)
  assert.deepEqual(chamadas, [{ m: 'POST', c: '/auth/v1/admin/users', chave: 'sb_secret_' + 'S'.repeat(40), corpo: { email: 'rafael@ampla.com.br', password: r.senha, email_confirm: true, app_metadata: { papel: 'gerente', trocar_senha: true }, user_metadata: { nome: 'Rafael Souza' } } }])
  const tudo = fs.readdirSync(path.join(cwd, '.atlas')).map((f) => fs.readFileSync(path.join(cwd, '.atlas', f), 'utf8')).join('\n')
  assert.ok(!tudo.includes(r.senha))
})

test('colocar uma pessoa: recusa papel de fora da equipe, e-mail torto, nome vazio e e-mail que já tem conta', async () => {
  const { raiz } = obraPublicada(PAPEIS4)
  const { d } = deps()
  const n = criarNoAr({ raiz, ...d, apiSupabase: comChaves(d.apiSupabase), authSupabase: async () => { throw Object.assign(new Error('supabase-422'), { detalhe: 'email_exists' }) } })
  await assert.rejects(n.colocarPessoa('ponto', { nome: 'Ana', email: 'ana@x.com', papel: 'cliente' }), /papel-invalido/)
  await assert.rejects(n.colocarPessoa('ponto', { nome: 'Ana', email: 'ana', papel: 'gerente' }), /pessoa-invalida/)
  await assert.rejects(n.colocarPessoa('ponto', { nome: '  ', email: 'ana@x.com', papel: 'gerente' }), /pessoa-invalida/)
  await assert.rejects(n.colocarPessoa('ponto', { nome: 'Ana', email: 'ana@x.com', papel: 'gerente' }), /pessoa-ja-existe/)
})

test('pessoas da equipe: lista quem é da equipe (o dono primeiro, marcado), sem o público, com quem foi bloqueado e quem ainda vai trocar a senha', async () => {
  const { raiz } = obraPublicada(PAPEIS4)
  const { d } = deps()
  const users = [
    { id: U2, email: 'rafael@ampla.com.br', user_metadata: { nome: 'Rafael' }, app_metadata: { papel: 'gerente', trocar_senha: true } },
    { id: 'bbbbbbbb-2222-3333-4444-555555555555', email: 'cli@x.com', app_metadata: { papel: 'cliente' } },
    { id: 'cccccccc-2222-3333-4444-555555555555', email: 'ex@ampla.com.br', user_metadata: { nome: 'Ex' }, app_metadata: { papel: 'profissional' }, banned_until: '3000-01-01T00:00:00Z' },
    { id: UID, email: 'gui@exemplo.com', app_metadata: { papel: 'dono' } },
  ]
  const n = criarNoAr({ raiz, ...d, apiSupabase: comChaves(d.apiSupabase), authSupabase: async () => ({ users }) })
  const r = await n.pessoas('ponto')
  assert.deepEqual(r.map((p) => [p.email, p.papel, p.voce, p.bloqueado, p.trocarSenha]), [
    ['gui@exemplo.com', 'dono', true, false, false],
    ['rafael@ampla.com.br', 'gerente', false, false, true],
    ['ex@ampla.com.br', 'profissional', false, true, false],
  ])
  assert.equal(r[1].nome, 'Rafael')
})

test('nova senha e tirar acesso: só por id de verdade; o dono não tira o próprio acesso', async () => {
  const { raiz } = obraPublicada(PAPEIS4)
  const chamadas = []
  const { d } = deps()
  const n = criarNoAr({ raiz, ...d, apiSupabase: comChaves(d.apiSupabase), authSupabase: async (ref, m, c, corpo) => { chamadas.push({ m, c, corpo }); return {} } })
  const r = await n.novaSenha('ponto', U2)
  assert.match(r.senha, /^[a-z]+-[a-z]+-[a-z]+-\d{2}$/)
  assert.deepEqual(chamadas[0], { m: 'PUT', c: `/auth/v1/admin/users/${U2}`, corpo: { password: r.senha, app_metadata: { trocar_senha: true } } })
  assert.deepEqual(await n.tirarAcesso('ponto', U2), { ok: true })
  assert.deepEqual(chamadas[1], { m: 'PUT', c: `/auth/v1/admin/users/${U2}`, corpo: { ban_duration: '876000h' } })
  await assert.rejects(n.tirarAcesso('ponto', UID), /nao-pode-tirar-dono/)
  await assert.rejects(n.novaSenha('ponto', '../x'), /pessoa-invalida/)
  assert.equal(chamadas.length, 2)
})

// Guilherme (28/11/2026): a obra já publicada ficou pronta de novo e "Publicar" dizia que já estava no ar, sem subir a versão nova.
test('versão nova: guarda a versão publicada e avisa quando a obra mudou depois', async () => {
  const { raiz, cwd } = obra({ supabase: false })
  let head = 'a'.repeat(40)
  const { d } = deps({ git: async (args) => (args[0] === 'rev-parse' ? { codigo: 0, saida: `${head}\n` } : { codigo: 0, saida: 'https://github.com/ana/ponto.git\n' }) })
  const n = criarNoAr({ raiz, ...d })
  assert.deepEqual(await n.novidade('ponto'), { temNovidade: false }) // nunca publicada: não é "versão nova"
  await n.iniciar('ponto', 'ponto')
  await n._esperar('ponto')
  assert.equal(JSON.parse(fs.readFileSync(path.join(cwd, '.atlas', 'no-ar.json'), 'utf8')).commit, 'a'.repeat(40))
  assert.deepEqual(await n.novidade('ponto'), { temNovidade: false })
  head = 'b'.repeat(40)
  assert.deepEqual(await n.novidade('ponto'), { temNovidade: true })
})

// FIO (25/12/2026 18h41): depois da publicação só entrou o livro de ocorrências (docs/). Não é "versão nova" do sistema.
test('versão nova: commit só de documentos (docs/, .md) não é novidade', async () => {
  const { raiz, cwd } = obra({ supabase: false })
  let head = 'a'.repeat(40)
  let mudou = 'docs/ocorrencias.json\nPLAN.md\n'
  const { d } = deps({ git: async (args) => (args[0] === 'rev-parse' ? { codigo: 0, saida: `${head}\n` } : args[0] === 'diff' ? { codigo: 0, saida: mudou } : { codigo: 0, saida: 'https://github.com/ana/ponto.git\n' }) })
  const n = criarNoAr({ raiz, ...d })
  await n.iniciar('ponto', 'ponto')
  await n._esperar('ponto')
  head = 'b'.repeat(40)
  assert.deepEqual(await n.novidade('ponto'), { temNovidade: false })
  mudou = 'docs/x.md\nsrc/App.tsx\n'
  assert.deepEqual(await n.novidade('ponto'), { temNovidade: true })
  assert.ok(cwd)
})

test('versão nova em obra publicada antes desta conta (sem a versão guardada): compara a data do último commit', async () => {
  const { raiz, cwd } = obra({ supabase: false })
  fs.mkdirSync(path.join(cwd, '.atlas'), { recursive: true })
  fs.writeFileSync(path.join(cwd, '.atlas', 'no-ar.json'), JSON.stringify({ nome: 'ponto', endereco: 'https://ponto.vercel.app', quando: '2026-11-27T10:00:00.000Z' }))
  let data = '2026-11-28T08:00:00-03:00'
  const { d } = deps({ git: async (args) => (args[0] === 'log' ? { codigo: 0, saida: `${data}\n` } : args[0] === 'rev-parse' ? { codigo: 0, saida: 'c'.repeat(40) } : { codigo: 0, saida: '' }) })
  const n = criarNoAr({ raiz, ...d })
  assert.deepEqual(await n.novidade('ponto'), { temNovidade: true })
  data = '2026-11-27T06:00:00-03:00'
  assert.deepEqual(await n.novidade('ponto'), { temNovidade: false })
})

test('versão nova: sem git ou com erro, não inventa novidade', async () => {
  const { raiz, cwd } = obra({ supabase: false })
  fs.mkdirSync(path.join(cwd, '.atlas'), { recursive: true })
  fs.writeFileSync(path.join(cwd, '.atlas', 'no-ar.json'), JSON.stringify({ nome: 'ponto', endereco: 'https://ponto.vercel.app', commit: 'a'.repeat(40) }))
  const { d } = deps({ git: async () => ({ codigo: 128, saida: 'fatal' }) })
  assert.deepEqual(await criarNoAr({ raiz, ...d }).novidade('ponto'), { temNovidade: false })
})

// Rafael (28/11/2026): 100%, "Seu sistema já está funcionando", mas o endereço dava 404 da Vercel. O teste tinha falhado, só que o
// registro já guardava o endereço e, com o Atlas reaberto (atualização), a tela lia o registro e dizia "no ar".
test('o teste falhou e o Atlas reabriu: NÃO diz que está no ar (o registro só guarda o endereço depois do teste)', async () => {
  const { raiz } = obra({ supabase: false })
  let depois = false
  const { d } = deps({ vercel: async (a) => { if (a[0] === 'deploy') depois = true; return { codigo: 0, saida: '' } }, sondar: async () => (depois ? { status: 404, cabecalhos: { 'x-vercel-error': 'NOT_FOUND' }, corpo: '<html>404</html>' } : { status: 404, cabecalhos: { 'x-vercel-error': 'DEPLOYMENT_NOT_FOUND' } }) })
  const n = criarNoAr({ raiz, ...d })
  await n.iniciar('ponto', 'ponto')
  await n._esperar('ponto')
  const reaberto = criarNoAr({ raiz, ...d })
  const e = reaberto.estado('ponto')
  assert.notEqual(e.fase, 'noar')
  assert.equal(e.endereco, null)
})

test('a Vercel publicou mas a página inicial dá 404 (NOT_FOUND): vira defeito que a linha corrige, com o motivo', async () => {
  const { raiz } = obra({ supabase: false })
  let depois = false
  const { d } = deps({ vercel: async (a) => { if (a[0] === 'deploy') depois = true; return { codigo: 0, saida: '' } }, sondar: async () => (depois ? { status: 404, cabecalhos: { 'x-vercel-error': 'NOT_FOUND' }, corpo: '<html>404</html>' } : { status: 404, cabecalhos: { 'x-vercel-error': 'DEPLOYMENT_NOT_FOUND' } }) })
  const n = criarNoAr({ raiz, ...d })
  await n.iniciar('ponto', 'ponto')
  await n._esperar('ponto')
  const e = n.estado('ponto')
  assert.equal(e.fase, 'erro')
  assert.equal(e.erro.motivo, 'vercel-404')
})

test('publicação antiga (antes desta correção) que hoje dá 404: o Atlas confere sozinho e deixa de dizer "no ar"', async () => {
  const { raiz, cwd } = obra({ supabase: false })
  fs.mkdirSync(path.join(cwd, '.atlas'), { recursive: true })
  const { d } = deps({ sondar: async () => ({ status: 404, cabecalhos: { 'x-vercel-error': 'NOT_FOUND' }, corpo: '' }) })
  const n = criarNoAr({ raiz, ...d })
  n._gravarRegistro('ponto', { nome: 'ponto', endereco: 'https://ponto.vercel.app', quando: '2026-11-28T12:00:00Z' })
  assert.equal(n.estado('ponto').fase, 'noar') // na hora: ainda não conferiu
  await n._conferido('ponto')
  const e = n.estado('ponto')
  assert.equal(e.fase, 'erro')
  assert.equal(e.erro.passo, 'teste')
  assert.equal(e.endereco, null)
})

// Regra B (Luiz, 28/11/2026): ao colocar no ar, a obra é registrada no servidor do Atlas e recebe a chave que o sistema usa
// para perguntar se a assinatura está ativa (aviso na área do dono; nunca trava os clientes do dono).
test('regra B: registra a obra e grava a chave e o endereço do servidor do Atlas como variáveis do sistema', async () => {
  const { raiz } = obra()
  const registrados = []
  const { d, chamadas } = deps({ registrarObra: async (pasta) => { registrados.push(pasta); return 'c'.repeat(32) }, apiAtlas: 'https://api.atlas.test/functions/v1/api' })
  const n = criarNoAr({ raiz, ...d })
  await n.iniciar('ponto', 'ponto')
  await n._esperar('ponto')
  assert.equal(n.estado('ponto').fase, 'noar')
  assert.deepEqual(registrados, ['ponto'])
  const envs = chamadas.vercel.filter((v) => v.args[0] === 'env').map((v) => [v.args[2], v.entrada])
  assert.deepEqual(envs.slice(-2), [['VITE_ATLAS_OBRA', 'c'.repeat(32)], ['VITE_ATLAS_API', 'https://api.atlas.test/functions/v1/api']])
})

test('regra B: sem resposta do servidor do Atlas, publica mesmo assim (o aviso só não aparece) e conta o motivo', async () => {
  const { raiz } = obra()
  const { d, chamadas } = deps({ registrarObra: async () => { throw new Error('sem-conexao') }, apiAtlas: 'https://api.atlas.test' })
  const n = criarNoAr({ raiz, ...d })
  await n.iniciar('ponto', 'ponto')
  await n._esperar('ponto')
  const e = n.estado('ponto')
  assert.equal(e.fase, 'noar')
  assert.ok(!chamadas.vercel.some((v) => v.args[0] === 'env' && v.args[2] === 'VITE_ATLAS_OBRA'))
  assert.ok(e.avisos.some((a) => /assinatura do Atlas/.test(a)))
})

test('licença em inglês (M31): o banco nasce nos EUA (Virgínia), perto de quem vai usar', async () => {
  const { raiz } = obra()
  const { d, chamadas } = deps({ cofre: cofreMem({ 'contas/supabase': 'sbp_' + 'a'.repeat(40), 'atlas/dispositivo': JSON.stringify({ token: 't', email: 'john@shop.com', idioma: 'en' }) }) })
  const n = criarNoAr({ raiz, ...d })
  await n.iniciar('ponto', 'ponto')
  await n._esperar('ponto')
  assert.equal(chamadas.api.find((a) => a.m === 'POST').corpo.region, 'us-east-1')
  assert.ok(n.estado('ponto').passos.some((p) => (p.detalhes || []).concat(p.texto || '').join(' ').includes('Banco criado no Supabase, nos EUA.')) || JSON.stringify(n.estado('ponto')).includes('Banco criado no Supabase, nos EUA.'))
})

// Eduardo (01/12/2026): o envio de planta quebrava no site publicado porque o "Colocar no ar" nunca gravava a chave secreta do
// banco na Vercel (as funções de servidor da obra precisam dela). O Atlas tem as duas contas: grava sozinho, só com nome de servidor.
test('variáveis secretas: só nomes de servidor; nome que vai para o navegador (VITE_, NEXT_PUBLIC_) nunca recebe a secreta', () => {
  const v = variaveisSupabase('VITE_SUPABASE_URL=\nSUPABASE_URL=\nSUPABASE_SERVICE_ROLE_KEY=\nSUPABASE_SECRET_KEY=\nVITE_SUPABASE_SERVICE_ROLE_KEY=\nNEXT_PUBLIC_SUPABASE_SECRET_KEY=\n')
  assert.deepEqual(v.secreta, ['SUPABASE_SERVICE_ROLE_KEY', 'SUPABASE_SECRET_KEY'])
  assert.deepEqual(variaveisSupabase('VITE_SUPABASE_URL=\n').secreta, [])
})

test('Colocar no ar grava a chave secreta do banco na Vercel quando o sistema pede (pela entrada, nunca nos argumentos)', async () => {
  const { raiz } = obra({ envExample: 'VITE_SUPABASE_URL=\nVITE_SUPABASE_ANON_KEY=\nSUPABASE_URL=\nSUPABASE_SERVICE_ROLE_KEY=\n' })
  const { d, chamadas } = deps()
  const n = criarNoAr({ raiz, ...d, apiSupabase: comChaves(d.apiSupabase) })
  await n.iniciar('ponto', 'ponto')
  await n._esperar('ponto')
  assert.equal(n.estado('ponto').fase, 'noar', JSON.stringify(n.estado('ponto').erro))
  const envs = chamadas.vercel.filter((v) => v.args[0] === 'env').map((v) => [v.args[2], v.entrada])
  assert.deepEqual(envs.find(([nome]) => nome === 'SUPABASE_SERVICE_ROLE_KEY'), ['SUPABASE_SERVICE_ROLE_KEY', 'sb_secret_' + 'S'.repeat(40)])
  assert.ok(envs.some(([nome]) => nome === 'SUPABASE_URL'))
  assert.ok(!JSON.stringify(chamadas.vercel.map((v) => v.args)).includes('sb_secret_'))
  const reg = fs.readFileSync(path.join(raiz, 'ponto', '.atlas', 'no-ar.json'), 'utf8')
  assert.ok(!reg.includes('sb_secret_'), 'a secreta nunca vai para arquivo')
})

// Guilherme (03/12/2026, 15:50): "Publiquei, e em seguida já mandou o recado que a obra parou". A linha faz o merge no GitHub e a
// main deste computador fica para trás: o "Publicar agora" subiu de novo a versão antiga (ac9017d), e não a 8f3d1fd.
test('antes de publicar, traz a main do GitHub (só avança, nunca apaga nada daqui)', async () => {
  const { raiz } = obra({ supabase: false })
  const ordem = []
  const { d } = deps({
    git: async (args) => { ordem.push(`git ${args.join(' ')}`); if (args[0] === 'rev-parse' && args.includes('--abbrev-ref')) return { codigo: 0, saida: 'main\n' }; if (args[0] === 'rev-parse') return { codigo: 0, saida: `${'a'.repeat(40)}\n` }; return { codigo: 0, saida: 'https://github.com/ana/ponto.git\n' } },
    vercel: async (args) => { ordem.push(`vercel ${args.join(' ')}`); return { codigo: 0, saida: '' } },
  })
  const n = criarNoAr({ raiz, ...d })
  await n.iniciar('ponto', 'ponto')
  await n._esperar('ponto')
  const fetch = ordem.indexOf('git fetch origin main')
  const ff = ordem.indexOf('git merge --ff-only origin/main')
  const deploy = ordem.findIndex((x) => x.startsWith('vercel deploy'))
  assert.ok(fetch >= 0 && ff > fetch, ordem.join('\n'))
  assert.ok(deploy > ff)
})

test('sem internet ou main daqui diferente da do GitHub: publica mesmo assim o que tem aqui', async () => {
  const { raiz } = obra({ supabase: false })
  const { d, chamadas } = deps({ git: async (args) => (args[0] === 'fetch' ? { codigo: 128, saida: 'fatal: unable to access' } : args.includes('--abbrev-ref') ? { codigo: 0, saida: 'main\n' } : { codigo: 0, saida: 'https://github.com/ana/ponto.git\n' }) })
  const n = criarNoAr({ raiz, ...d })
  await n.iniciar('ponto', 'ponto')
  await n._esperar('ponto')
  assert.ok(chamadas.vercel.some((v) => v.args[0] === 'deploy'))
  // Auditoria (04/12/2026): publicava a versão deste computador calado. Agora diz que não trouxe a mais nova do GitHub.
  assert.ok(n.estado('ponto').avisos.some((a) => /não consegui buscar a versão mais nova no GitHub/i.test(a)), n.estado('ponto').avisos.join(' | '))
})

// FIO (02/01/2027, 11h49): a busca falhou por um instante, a versão nova já estava neste computador e a de dois dias antes foi para o
// ar, com o diário dizendo "versão nova".
const gitVelho = (o) => {
  const ordem = []
  let junto = !o.velha
  const git = async (args) => {
    ordem.push(args.join(' '))
    if (args[0] === 'fetch') return { codigo: o.buscas && o.buscas.length ? o.buscas.shift() : 0, saida: '' }
    if (args[0] === 'merge') { if (o.juntaNa && ordem.filter((x) => x.startsWith('merge --ff')).length >= o.juntaNa) junto = true; return { codigo: junto ? 0 : 128, saida: '' } }
    if (args[0] === 'merge-base') return { codigo: junto ? 0 : 1, saida: '' }
    if (args.includes('--abbrev-ref')) return { codigo: 0, saida: 'main\n' }
    if (args[0] === 'rev-parse') return { codigo: 0, saida: `${'a'.repeat(40)}\n` }
    return { codigo: 0, saida: 'https://github.com/ana/ponto.git\n' }
  }
  return { git, ordem, puxar: async () => { ordem.push('puxar'); if (o.puxarResolve) junto = true } }
}
const publicarCom = async (o) => {
  const { raiz } = obra({ supabase: false })
  const g = gitVelho(o)
  const fim = []
  const { d, chamadas } = deps({ git: g.git })
  const n = criarNoAr({ raiz, ...d, esperar: async () => {}, puxarMain: g.puxar, ocupada: () => !!o.ocupada, aoFicarNoAr: async (_p, como) => { fim.push(como) } })
  return { n, g, fim, chamadas, rodar: async () => { await n.iniciar('ponto', 'ponto'); await n._esperar('ponto'); return n.estado('ponto') } }
}
test('busca que falhou uma vez: tenta de novo, junta e publica a versão mais nova', async () => {
  const x = await publicarCom({ velha: true, buscas: [128, 0], juntaNa: 1 })
  const e = await x.rodar()
  assert.ok(x.chamadas.vercel.some((v) => v.args[0] === 'deploy'))
  assert.deepEqual(x.fim, [{ versaoCerta: true }])
  assert.ok(!e.avisos.some((a) => /GitHub/.test(a)), e.avisos.join(' | '))
})
test('o git daqui não avança: usa o caminho cuidadoso e publica a mais nova', async () => {
  const x = await publicarCom({ velha: true, puxarResolve: true })
  await x.rodar()
  assert.ok(x.g.ordem.includes('puxar')); assert.ok(x.chamadas.vercel.some((v) => v.args[0] === 'deploy')); assert.deepEqual(x.fim, [{ versaoCerta: true }])
})
test('sabe que a do GitHub é mais nova e não consegue trazer: não publica a velha e diz por quê', async () => {
  const x = await publicarCom({ velha: true })
  const e = await x.rodar()
  assert.ok(!x.chamadas.vercel.some((v) => v.args[0] === 'deploy')); assert.equal(e.fase, 'erro'); assert.equal(e.erro.motivo, 'versao-velha'); assert.deepEqual(x.fim, [])
})
test('sem internet: publica o que tem aqui, mas não diz que é a versão nova', async () => {
  const x = await publicarCom({ buscas: Array(20).fill(128) })
  await x.rodar()
  assert.deepEqual(x.fim, [{ versaoCerta: false }])
})
test('o Claude direto está com a obra: não publica por cima', async () => {
  const x = await publicarCom({ ocupada: true })
  await assert.rejects(x.rodar(), /claude-com-a-obra/)
})

test('versão nova: conta a main do GitHub (a linha faz o merge lá), não só a daqui', async () => {
  const { raiz } = obra({ supabase: false })
  const aqui = 'a'.repeat(40), la = 'b'.repeat(40)
  const { d } = deps({ git: async (args) => (args.includes('--abbrev-ref') ? { codigo: 0, saida: 'main\n' } : args[0] === 'rev-parse' && args[1] === 'origin/main' ? { codigo: 0, saida: `${la}\n` } : args[0] === 'rev-parse' ? { codigo: 0, saida: `${aqui}\n` } : args[0] === 'merge' ? { codigo: 1, saida: '' } : { codigo: 0, saida: 'https://github.com/ana/ponto.git\n' }) })
  const n = criarNoAr({ raiz, ...d })
  await n.iniciar('ponto', 'ponto')
  await n._esperar('ponto')
  assert.deepEqual(await n.novidade('ponto'), { temNovidade: true })
})

// Luiz (04/12/2026): "a gente não deveria fazer de tudo para resolver o problema e avançar?" Publicou e deu problema que é defeito
// da obra: o Atlas abre o conserto sozinho (uma vez por tentativa de publicar), sem o cliente tocar em nada, e publica de novo.
const depsQuebraDepois = (extra = {}) => {
  let deploys = 0
  const corrigidos = []
  let rodando = 1
  const { d } = deps({
    vercel: async (a) => { if (a[0] === 'deploy') deploys++; return { codigo: 0, saida: '' } },
    sondar: async () => (deploys === 0 ? { status: 404, cabecalhos: { 'x-vercel-error': 'DEPLOYMENT_NOT_FOUND' } } : deploys === 1 || extra.sempreQuebrado ? { status: 500, cabecalhos: {}, corpo: '' } : { status: 200, cabecalhos: {}, corpo: '<!doctype html><html></html>' }),
    corrigir: async (p, a) => { if (extra.semLicenca) throw new Error('sem-licenca'); corrigidos.push([p, a]); rodando = 1 },
    linhaRodando: () => rodando-- > 0,
  })
  return { d, corrigidos, deploys: () => deploys }
}
test('conserto sozinho: publicou e o sistema não respondeu no teste: a linha corrige sem ninguém tocar e o Atlas publica de novo', async () => {
  const { raiz } = obra({ supabase: false })
  const { d, corrigidos, deploys } = depsQuebraDepois()
  const n = criarNoAr({ raiz, ...d, corrigirSozinho: true })
  await n.iniciar('ponto', 'ponto')
  await n._esperar('ponto')
  assert.equal(corrigidos.length, 1, 'abriu o conserto sem o cliente pedir')
  assert.match(corrigidos[0][1][0], /não respondeu/)
  assert.match(corrigidos[0][1][0], /ponto\.vercel\.app/)
  const e = n.estado('ponto')
  assert.equal(e.fase, 'noar', 'depois do conserto, publicou de novo e conferiu')
  assert.equal(deploys(), 2)
})
test('conserto sozinho: no meio, a tela sabe que o Atlas está consertando por conta própria', async () => {
  const { raiz } = obra({ supabase: false })
  const { d } = depsQuebraDepois()
  let solto = null
  const n = criarNoAr({ raiz, ...d, corrigirSozinho: true, linhaRodando: () => true, esperar: () => new Promise((r) => { solto = r }) })
  await n.iniciar('ponto', 'ponto')
  for (let i = 0; i < 400 && n.estado('ponto').fase !== 'corrigindo'; i++) { if (solto) { const s = solto; solto = null; s() } await new Promise((r) => setImmediate(r)) }
  assert.deepEqual([n.estado('ponto').fase, n.estado('ponto').sozinho], ['corrigindo', true])
})
// Auditoria de lançamento (15/12/2026): pedir "Colocar no ar" de novo (clique repetido, ou pelo celular) enquanto o Atlas conserta
// criava uma segunda publicação na mesma pasta; a primeira voltava do conserto e as duas rodavam juntas.
test('enquanto o Atlas conserta, pedir "Colocar no ar" de novo não começa outra publicação por cima', async () => {
  const { raiz } = obra({ supabase: false })
  const { d } = depsQuebraDepois()
  let solto = null
  const n = criarNoAr({ raiz, ...d, corrigirSozinho: true, linhaRodando: () => true, esperar: () => new Promise((r) => { solto = r }) })
  await n.iniciar('ponto', 'ponto')
  for (let i = 0; i < 400 && n.estado('ponto').fase !== 'corrigindo'; i++) { if (solto) { const s = solto; solto = null; s() } await new Promise((r) => setImmediate(r)) }
  assert.equal(n.estado('ponto').fase, 'corrigindo')
  await assert.rejects(() => n.iniciar('ponto', 'ponto'), /ja-rodando/)
  assert.deepEqual([n.estado('ponto').fase, n.estado('ponto').sozinho], ['corrigindo', true], 'o conserto em andamento continua o mesmo')
})
test('conserto sozinho: só uma vez por tentativa; se quebrar de novo fica o erro explicado (não entra em laço)', async () => {
  const { raiz } = obra({ supabase: false })
  const { d, corrigidos } = depsQuebraDepois({ sempreQuebrado: true })
  const n = criarNoAr({ raiz, ...d, corrigirSozinho: true })
  await n.iniciar('ponto', 'ponto')
  await n._esperar('ponto'); await n._esperar('ponto')
  assert.equal(corrigidos.length, 1)
  assert.deepEqual([n.estado('ponto').fase, n.estado('ponto').erro.motivo], ['erro', 'teste-falhou'])
})
test('conserto sozinho: se o conserto não pode começar (sem licença), fica o erro de sempre', async () => {
  const { raiz } = obra({ supabase: false })
  const { d } = depsQuebraDepois({ semLicenca: true })
  const n = criarNoAr({ raiz, ...d, corrigirSozinho: true })
  await n.iniciar('ponto', 'ponto')
  await n._esperar('ponto')
  assert.equal(n.estado('ponto').fase, 'erro')
})

test('conserto sozinho: antes de mandar a linha corrigir, espera a obra ser devolvida do "Publicar agora" (senão o pedido cai na fila e o Atlas publica de novo a mesma coisa quebrada)', async () => {
  const { raiz } = obra({ supabase: false })
  const { d, corrigidos } = depsQuebraDepois()
  const ordem = []
  const n = criarNoAr({ raiz, ...d, corrigirSozinho: true, antesDeCorrigir: async (p) => { ordem.push(`livre:${p}`) }, corrigir: async (p, a) => { ordem.push('corrigir'); return d.corrigir(p, a) } })
  await n.iniciar('ponto', 'ponto')
  await n._esperar('ponto')
  assert.deepEqual(ordem, ['livre:ponto', 'corrigir'])
  assert.equal(corrigidos.length, 1)
})

test('ficou no ar: avisa quem fecha as paradas que a publicação resolve', async () => {
  const { raiz } = obra({ supabase: false })
  const { d } = deps({})
  const avisados = []
  const n = criarNoAr({ raiz, ...d, aoFicarNoAr: async (p) => { avisados.push(p) } })
  await n.iniciar('ponto', 'ponto')
  await n._esperar('ponto')
  assert.equal(n.estado('ponto').fase, 'noar')
  assert.deepEqual(avisados, ['ponto'])
})

// Auditoria (04/12/2026): a tela dizia "ele avisa no celular quando estiver pronto" e o "Colocar no ar" nunca avisava.
test('parou com erro: avisa quem manda o recado ao celular (uma vez, e não enquanto o conserto sozinho ainda vai tentar)', async () => {
  const { raiz } = obra({ supabase: false })
  const a = depsQuebraDepois({ sempreQuebrado: true })
  const parou = []
  const n = criarNoAr({ raiz, ...a.d, corrigirSozinho: true, aoParar: async (p, erro) => { parou.push([p, erro.motivo]) } })
  await n.iniciar('ponto', 'ponto')
  await n._esperar('ponto'); await n._esperar('ponto')
  assert.deepEqual(parou, [['ponto', 'teste-falhou']])
})

test('parou com erro e o conserto sozinho nem pôde começar: avisa do mesmo jeito', async () => {
  const { raiz } = obra({ supabase: false })
  const a = depsQuebraDepois({ semLicenca: true })
  const parou = []
  const n = criarNoAr({ raiz, ...a.d, corrigirSozinho: true, aoParar: async (p) => { parou.push(p) } })
  await n.iniciar('ponto', 'ponto')
  await n._esperar('ponto')
  assert.deepEqual(parou, ['ponto'])
})

// ───────────── Segurança das obras (Luiz, 05/12/2026): conferência automática, sem IA, no "Colocar no ar" ─────────────
const { CONSULTAS: CONSULTAS_SEG } = require('./seguranca-auto.cjs')
const bancoDeVerdade = (r) => (q) => (q === CONSULTAS_SEG.tabelas ? r.tabelas || [] : q === CONSULTAS_SEG.politicas ? r.politicas || [] : q === CONSULTAS_SEG.baldes ? r.baldes || [] : [])

test('segurança: tabela sem tranca no banco de verdade para ANTES de publicar o site, com o ponto em português', async () => {
  const { raiz } = obraComMigrations()
  const { d, chamadas } = deps({ query: bancoDeVerdade({ tabelas: [{ nome: 'marcacoes', tipo: 'r', rls: false, opcoes: '' }, { nome: 'funcionarios', tipo: 'r', rls: true, opcoes: '' }] }) })
  const n = criarNoAr({ raiz, ...d })
  await n.iniciar('ponto', 'ponto')
  await n._esperar('ponto')
  const e = n.estado('ponto')
  assert.equal(e.fase, 'vistoria', JSON.stringify(e))
  assert.equal(e.achados.length, 1)
  assert.match(e.achados[0], /"marcacoes".*sem tranca/)
  assert.ok(!chamadas.vercel.some((v) => v.args[0] === 'deploy'), 'o site não foi publicado')
  // "Corrigir" manda os pontos pela linha da obra, como na vistoria.
  let mandou = null
  const { d: d2 } = deps({ query: bancoDeVerdade({ tabelas: [{ nome: 'marcacoes', tipo: 'r', rls: false, opcoes: '' }] }), corrigir: async (_p, achados) => { mandou = achados } })
  const n2 = criarNoAr({ raiz, ...d2 })
  await n2.iniciar('ponto', 'ponto'); await n2._esperar('ponto')
  await n2.corrigir('ponto')
  assert.match(mandou[0], /marcacoes/)
})

test('segurança: banco trancado e com regras de dono publica normalmente', async () => {
  const { raiz } = obraComMigrations()
  const { d } = deps({ query: bancoDeVerdade({ tabelas: [{ nome: 'marcacoes', tipo: 'r', rls: true, opcoes: '' }], politicas: [{ tabela: 'marcacoes', nome: 'dono', cmd: 'SELECT', papeis: 'authenticated', usando: '(auth.uid() = dono)', conferindo: '' }] }) })
  const n = criarNoAr({ raiz, ...d })
  await n.iniciar('ponto', 'ponto'); await n._esperar('ponto')
  assert.equal(n.estado('ponto').fase, 'noar', JSON.stringify(n.estado('ponto')))
})

test('segurança: tabela pública declarada em docs/seguranca.json (com motivo) não segura a publicação', async () => {
  const { raiz, cwd } = obraComMigrations()
  fs.mkdirSync(path.join(cwd, 'docs'), { recursive: true })
  fs.writeFileSync(path.join(cwd, 'docs', 'seguranca.json'), JSON.stringify({ publico: [{ tabela: 'marcacoes', quem: 'todos', pode: ['ler'], motivo: 'quadro público de horários' }] }))
  const aberto = { tabelas: [{ nome: 'marcacoes', tipo: 'r', rls: true, opcoes: '' }], politicas: [{ tabela: 'marcacoes', nome: 'todos', cmd: 'SELECT', papeis: 'public', usando: 'true', conferindo: '' }] }
  const { d } = deps({ query: bancoDeVerdade(aberto), lerDeFora: async () => ({ status: 200, linhas: 3 }) })
  const n = criarNoAr({ raiz, ...d })
  await n.iniciar('ponto', 'ponto'); await n._esperar('ponto')
  assert.equal(n.estado('ponto').fase, 'noar', JSON.stringify(n.estado('ponto')))
})

test('segurança: tentativa de fora (sem login) que consegue ler uma tabela não declarada segura a publicação', async () => {
  const { raiz } = obraComMigrations()
  const pediu = []
  const { d, chamadas } = deps({
    query: bancoDeVerdade({ tabelas: [{ nome: 'marcacoes', tipo: 'r', rls: true, opcoes: '' }, { nome: 'funcionarios', tipo: 'r', rls: true, opcoes: '' }] }),
    lerDeFora: async (ref, chave, tabela) => { pediu.push({ ref, chave, tabela }); return tabela === 'funcionarios' ? { status: 200, linhas: 1 } : { status: 200, linhas: 0 } },
  })
  const n = criarNoAr({ raiz, ...d })
  await n.iniciar('ponto', 'ponto'); await n._esperar('ponto')
  const e = n.estado('ponto')
  assert.equal(e.fase, 'vistoria', JSON.stringify(e))
  assert.match(e.achados[0], /"funcionarios"/)
  assert.match(e.achados[0], /sem entrar no sistema/)
  assert.deepEqual(pediu.map((p) => p.tabela), ['marcacoes', 'funcionarios'])
  assert.ok(pediu.every((p) => p.ref === 'abcdefghijklmnopqrst' && p.chave === 'A'.repeat(40)), 'usa só a chave pública')
  assert.ok(!chamadas.vercel.some((v) => v.args[0] === 'deploy'))
})

test('segurança: se a conferência do banco não rodar, publica mas AVISA que não conferiu (nunca diz que conferiu)', async () => {
  const { raiz } = obraComMigrations()
  const { d } = deps({ query: (q) => { if (Object.values(CONSULTAS_SEG).includes(q)) throw new Error('supabase-500'); return [] } })
  const n = criarNoAr({ raiz, ...d })
  await n.iniciar('ponto', 'ponto'); await n._esperar('ponto')
  const e = n.estado('ponto')
  assert.equal(e.fase, 'noar', JSON.stringify(e))
  assert.ok(e.avisos.some((a) => /não consegui conferir as trancas do banco/i.test(a)), JSON.stringify(e.avisos))
})

test('segurança: chave secreta nos arquivos guardados reprova na hora, sem gastar a vistoria do Claude', async () => {
  const { raiz, cwd } = obra()
  fs.mkdirSync(path.join(cwd, 'src'))
  fs.writeFileSync(path.join(cwd, 'src', 'pagar.ts'), `const chave = "${'sk_' + 'live_' + 'a1B2c3D4e5F6g7H8i9J0k1L2'}"\n`)
  let perguntou = 0
  const { d, chamadas } = deps({ git: async (args) => (args[0] === 'ls-files' ? { codigo: 0, saida: 'src/pagar.ts\n.env.example\n' } : { codigo: 0, saida: 'https://github.com/ana/ponto.git\n' }), perguntar: async () => { perguntou++; return APROVADO } })
  const n = criarNoAr({ raiz, ...d })
  await n.iniciar('ponto', 'ponto'); await n._esperar('ponto')
  const e = n.estado('ponto')
  assert.equal(e.fase, 'vistoria', JSON.stringify(e))
  assert.match(e.achados[0], /src\/pagar\.ts, linha 1/)
  assert.equal(perguntou, 0)
  assert.equal(chamadas.api.length, 0, 'nem o banco foi tocado')
})

test('segurança: obra sem git (ou git falhando) procura as chaves andando pela pasta, sem olhar o .env local nem node_modules', async () => {
  const { raiz, cwd } = obra()
  fs.mkdirSync(path.join(cwd, 'src')); fs.mkdirSync(path.join(cwd, 'node_modules', 'x'), { recursive: true })
  const chave = 'sk_' + 'live_' + 'a1B2c3D4e5F6g7H8i9J0k1L2'
  fs.writeFileSync(path.join(cwd, '.env'), `STRIPE=${chave}\n`)
  fs.writeFileSync(path.join(cwd, 'node_modules', 'x', 'a.js'), `"${chave}"`)
  const { d } = deps({ git: async () => ({ codigo: 128, saida: 'fatal: not a git repository' }) })
  const n = criarNoAr({ raiz, ...d })
  await n.iniciar('ponto', 'ponto'); await n._esperar('ponto')
  assert.equal(n.estado('ponto').fase, 'noar', JSON.stringify(n.estado('ponto')))
  fs.writeFileSync(path.join(cwd, 'src', 'pagar.ts'), `const k = "${chave}"`)
  const n2 = criarNoAr({ raiz, ...deps({ git: async () => ({ codigo: 128, saida: '' }) }).d })
  await n2.iniciar('ponto', 'ponto'); await n2._esperar('ponto')
  assert.equal(n2.estado('ponto').fase, 'vistoria')
  assert.match(n2.estado('ponto').achados[0], /src\/pagar\.ts/)
})

test('segurança: proteções do navegador faltando viram um aviso só, sem segurar a publicação', async () => {
  const { raiz } = obra()
  const { d } = deps()
  const n = criarNoAr({ raiz, ...d })
  await n.iniciar('ponto', 'ponto'); await n._esperar('ponto')
  const e = n.estado('ponto')
  assert.equal(e.fase, 'noar', JSON.stringify(e))
  assert.equal(e.avisos.filter((a) => /proteç(ão|ões) do navegador/i.test(a)).length, 1, JSON.stringify(e.avisos))
  const completos = { 'strict-transport-security': 'max-age=1', 'content-security-policy': "default-src 'self'; frame-ancestors 'none'", 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer' }
  const x = deps()
  const d2 = { ...x.d, sondar: async () => (x.chamadas.vercel.some((v) => v.args[0] === 'deploy') ? { status: 200, cabecalhos: completos, corpo: '<!doctype html><html></html>' } : { status: 404, cabecalhos: { 'x-vercel-error': 'DEPLOYMENT_NOT_FOUND' }, corpo: '' }) }
  const n2 = criarNoAr({ raiz: obra().raiz, ...d2 })
  await n2.iniciar('ponto', 'ponto'); await n2._esperar('ponto')
  assert.equal(n2.estado('ponto').avisos.filter((a) => /navegador/i.test(a)).length, 0, JSON.stringify(n2.estado('ponto').avisos))
})

test('segurança: a vistoria do Claude olha o sistema INTEIRO contra ataque, não só segredos e tranca', () => {
  const { PEDIDO_VISTORIA } = require('./no-ar.cjs')
  for (const re of [/trocando o (id|n[uú]mero)/i, /servidor/i, /inje[cç][aã]o/i, /webhook|aviso de pagamento/i, /docs\/seguranca\.json/, /limite de tentativas/i, /Só LEIA/]) assert.match(PEDIDO_VISTORIA, re)
})

test('rede: ler de fora só fala com <ref>.supabase.co/rest/v1/<tabela>, só GET, só 1 linha, e devolve só a contagem', async () => {
  const { lerDeForaSupabase } = require('./no-ar-rede.cjs')
  const pedidos = []
  const enviar = async (p) => { pedidos.push(p); return { status: 200, cabecalhos: {}, corpo: JSON.stringify([{ id: 1, cpf: '123' }]) } }
  const r = await lerDeForaSupabase('abcdefghijklmnopqrst', 'A'.repeat(40), 'clientes', { enviar })
  assert.deepEqual(r, { status: 200, linhas: 1 })
  assert.equal(pedidos[0].host, 'abcdefghijklmnopqrst.supabase.co')
  assert.equal(pedidos[0].metodo, 'GET')
  assert.equal(pedidos[0].caminho, '/rest/v1/clientes?select=*&limit=1')
  await assert.rejects(lerDeForaSupabase('abcdefghijklmnopqrst', 'A'.repeat(40), 'clientes?x=1', { enviar }), /caminho-invalido/)
  await assert.rejects(lerDeForaSupabase('mal.com/x', 'A'.repeat(40), 'clientes', { enviar }), /caminho-invalido/)
  assert.deepEqual(await lerDeForaSupabase('abcdefghijklmnopqrst', 'A'.repeat(40), 'clientes', { enviar: async () => ({ status: 401, cabecalhos: {}, corpo: '{"message":"x"}' }) }), { status: 401, linhas: 0 })
})

// Teste do vizinho (06/12/2026): a rede das contas de teste. Só <ref>.supabase.co, só os caminhos certos, e o JWT/senha nunca
// saem em erro.
test('rede: entrar com a conta de teste só fala com <ref>.supabase.co/auth/v1/token e devolve só o JWT', async () => {
  const { entrarSupabase } = require('./no-ar-rede.cjs')
  const pedidos = []
  const enviar = async (p) => { pedidos.push(p); return { status: 200, cabecalhos: {}, corpo: JSON.stringify({ access_token: 'jwt.de.teste', refresh_token: 'x', user: { id: 'u' } }) } }
  assert.equal(await entrarSupabase('abcdefghijklmnopqrst', 'A'.repeat(40), 'teste-atlas-vizinho-b-abc123@example.com', 'senha', { enviar }), 'jwt.de.teste')
  assert.equal(pedidos[0].host, 'abcdefghijklmnopqrst.supabase.co')
  assert.equal(pedidos[0].metodo, 'POST')
  assert.equal(pedidos[0].caminho, '/auth/v1/token?grant_type=password')
  assert.deepEqual(pedidos[0].corpo, { email: 'teste-atlas-vizinho-b-abc123@example.com', password: 'senha' })
  // só conta de TESTE do Atlas: nunca tenta entrar como gente de verdade
  await assert.rejects(entrarSupabase('abcdefghijklmnopqrst', 'A'.repeat(40), 'dono@barbearia.com.br', 'senha', { enviar }), /conta-invalida/)
  await assert.rejects(entrarSupabase('mal.com/x', 'A'.repeat(40), 'teste-atlas-vizinho-b-abc123@example.com', 'senha', { enviar }), /caminho-invalido/)
  const falha = await entrarSupabase('abcdefghijklmnopqrst', 'A'.repeat(40), 'teste-atlas-vizinho-b-abc123@example.com', 'senha-secreta', { enviar: async () => ({ status: 400, cabecalhos: {}, corpo: '{"error":"invalid_grant"}' }) }).catch((e) => e)
  assert.match(falha.message, /supabase-400/)
  assert.ok(!/senha-secreta/.test(JSON.stringify(falha) + falha.message))
})

test('rede: as tentativas do teste do vizinho só alcançam /rest/v1/<tabela>, com filtro só por id, e devolvem as linhas', async () => {
  const { restDaObra } = require('./no-ar-rede.cjs')
  const pedidos = []
  const enviar = async (p) => { pedidos.push(p); return { status: 200, cabecalhos: {}, corpo: JSON.stringify([{ id: 'a1', nome: 'x' }]) } }
  const ref = 'abcdefghijklmnopqrst'; const chave = 'A'.repeat(40)
  assert.deepEqual(await restDaObra(ref, chave, 'jwt.b', 'GET', 'clientes', null, null, { enviar }), { status: 200, linhas: [{ id: 'a1', nome: 'x' }] })
  assert.equal(pedidos[0].caminho, '/rest/v1/clientes?select=*&limit=5')
  assert.equal(pedidos[0].cabecalhos.apikey, chave)
  assert.equal(pedidos[0].cabecalhos.Authorization, 'Bearer jwt.b')
  await restDaObra(ref, chave, 'jwt.b', 'PATCH', 'clientes', 'id=eq.11111111-1111-4111-8111-111111111111', { nome: 'teste-atlas-b' }, { enviar })
  assert.equal(pedidos[1].caminho, '/rest/v1/clientes?id=eq.11111111-1111-4111-8111-111111111111')
  assert.equal(pedidos[1].cabecalhos.Prefer, 'return=representation')
  await restDaObra(ref, chave, 'jwt.a', 'POST', 'clientes', null, { nome: 'teste-atlas' }, { enviar })
  assert.equal(pedidos[2].caminho, '/rest/v1/clientes')
  // mudar ou apagar SEM filtro por id mexeria na tabela inteira: recusado antes de sair
  await assert.rejects(restDaObra(ref, chave, 'jwt.b', 'DELETE', 'clientes', null, null, { enviar }), /caminho-invalido/)
  await assert.rejects(restDaObra(ref, chave, 'jwt.b', 'PATCH', 'clientes', 'nome=like.*', {}, { enviar }), /caminho-invalido/)
  await assert.rejects(restDaObra(ref, chave, 'jwt.b', 'GET', 'clientes?select=senha', null, null, { enviar }), /caminho-invalido/)
  await assert.rejects(restDaObra(ref, chave, 'jwt.b', 'PUT', 'clientes', null, null, { enviar }), /metodo-invalido/)
  await assert.rejects(restDaObra('mal.com/x', chave, 'jwt.b', 'GET', 'clientes', null, null, { enviar }), /caminho-invalido/)
  assert.equal(pedidos.length, 3)
  assert.deepEqual(await restDaObra(ref, chave, 'jwt.b', 'GET', 'clientes', null, null, { enviar: async () => ({ status: 401, cabecalhos: {}, corpo: '{"message":"JWT expired"}' }) }), { status: 401, linhas: [] })
})

// Teste do vizinho no "Colocar no ar" (Luiz, 06/12/2026): antes de publicar, o Atlas TENTA, no banco de verdade, alcançar com
// uma conta de teste o dado de outra. Achou = para como na vistoria (a linha corrige). Não deu para testar = publica e avisa.
const { CONSULTA_COLUNAS: Q_COLUNAS } = require('./teste-vizinho.cjs')
function mundoDoVizinho({ regra, quebraEntrar = false } = {}) {
  const contas = new Map(); const linhas = []; const auth = []
  let n = 0
  const authSupabase = async (ref, m, c, corpo, chave) => {
    auth.push({ m, c, chave })
    if (m === 'GET') return { users: [...contas].map(([id, email]) => ({ id, email })) }
    if (m === 'POST') { const id = `0000000${++n}-0000-4000-8000-000000000000`; contas.set(id, corpo.email); return { id } }
    if (m === 'DELETE') { contas.delete(c.split('/').pop()); return {} }
    return {}
  }
  const vizinho = {
    entrar: async (ref, chave, email) => { if (quebraEntrar) throw new Error('supabase-500'); return `jwt:${[...contas].find(([, e]) => e === email)[0]}` },
    rest: async (ref, chave, portador, metodo, tabela, filtro, corpo) => {
      const quem = portador.startsWith('jwt:') ? portador.slice(4) : 'servidor'
      const pode = (acao, l) => quem === 'servidor' || regra(acao, quem, l)
      const alvo = (l) => { const m = /^id=eq\.(.+)$/.exec(filtro || ''); return l.tabela === tabela && (m ? l.id === m[1] : true) }
      if (metodo === 'GET') return { status: 200, linhas: linhas.filter((l) => alvo(l) && pode('ler', l)) }
      if (metodo === 'POST') { const l = { id: `linha-${linhas.length}`, tabela, ...corpo }; if (!pode('criar', l)) return { status: 403, linhas: [] }; linhas.push(l); return { status: 201, linhas: [l] } }
      const ls = linhas.filter((l) => alvo(l) && pode(metodo === 'PATCH' ? 'mudar' : 'apagar', l))
      if (metodo === 'DELETE') for (const l of ls) linhas.splice(linhas.indexOf(l), 1)
      return { status: 200, linhas: ls }
    },
  }
  return { authSupabase, vizinho, contas, linhas, auth }
}
const TABELA_MARCACOES = { tabelas: [{ nome: 'marcacoes', tipo: 'r', rls: true, opcoes: '' }], politicas: [{ tabela: 'marcacoes', nome: 'dono', cmd: 'ALL', papeis: 'authenticated', usando: '(auth.uid() = dono)', conferindo: '(auth.uid() = dono)' }] }
const COLUNAS_MARCACOES = [{ tabela: 'marcacoes', coluna: 'id', tipo: 'uuid', obrigatoria: true, tem_padrao: true, aponta_para: null, chave: true }, { tabela: 'marcacoes', coluna: 'dono', tipo: 'uuid', obrigatoria: true, tem_padrao: false, aponta_para: 'auth.users', chave: false }, { tabela: 'marcacoes', coluna: 'obs', tipo: 'text', obrigatoria: true, tem_padrao: false, aponta_para: null, chave: false }]
const consultaComColunas = (q) => (q === Q_COLUNAS ? COLUNAS_MARCACOES : bancoDeVerdade(TABELA_MARCACOES)(q))
const comSecreta = (api) => async (m, c, corpo, token) => (c.includes('/api-keys') ? [{ name: 'service_role', api_key: 'S'.repeat(40) }, { name: 'anon', api_key: 'A'.repeat(40) }] : api(m, c, corpo, token))

test('teste do vizinho: uma conta alcança o dado da outra no banco de verdade = não publica, e o achado vai para a linha corrigir', async () => {
  const { raiz } = obraComMigrations()
  const m = mundoDoVizinho({ regra: () => true }) // as regras parecem certas no papel, mas o banco deixa tudo
  const { d, chamadas } = deps({ query: consultaComColunas })
  const n = criarNoAr({ raiz, ...d, apiSupabase: comSecreta(d.apiSupabase), authSupabase: m.authSupabase, vizinho: m.vizinho })
  await n.iniciar('ponto', 'ponto'); await n._esperar('ponto')
  const e = n.estado('ponto')
  assert.equal(e.fase, 'vistoria', JSON.stringify(e))
  assert.equal(e.achados.length, 1)
  assert.match(e.achados[0], /teste do vizinho.*"marcacoes".*ler, mudar e apagar/)
  assert.ok(!chamadas.vercel.some((v) => v.args[0] === 'deploy'), 'o site não foi publicado')
  assert.equal(m.contas.size, 0, 'as contas de teste foram apagadas')
  assert.equal(m.linhas.length, 0, 'a linha de teste foi apagada')
})

test('teste do vizinho: tranca certa no banco de verdade publica normalmente e o diário conta que testou', async () => {
  const { raiz } = obraComMigrations()
  const m = mundoDoVizinho({ regra: (acao, quem, l) => l.dono === quem })
  const { d } = deps({ query: consultaComColunas })
  const n = criarNoAr({ raiz, ...d, apiSupabase: comSecreta(d.apiSupabase), authSupabase: m.authSupabase, vizinho: m.vizinho })
  await n.iniciar('ponto', 'ponto'); await n._esperar('ponto')
  const e = n.estado('ponto')
  assert.equal(e.fase, 'noar', JSON.stringify(e))
  assert.ok(JSON.stringify(e).includes('Teste do vizinho feito: uma conta não alcança o dado da outra'), JSON.stringify(e).slice(0, 600))
  assert.equal(m.linhas.length, 0)
})

test('teste do vizinho: se não der para testar (rede, chave), publica e AVISA que não testou; nunca diz que testou', async () => {
  const { raiz } = obraComMigrations()
  const m = mundoDoVizinho({ regra: () => true, quebraEntrar: true })
  const { d } = deps({ query: consultaComColunas })
  const n = criarNoAr({ raiz, ...d, apiSupabase: comSecreta(d.apiSupabase), authSupabase: m.authSupabase, vizinho: m.vizinho })
  await n.iniciar('ponto', 'ponto'); await n._esperar('ponto')
  const e = n.estado('ponto')
  assert.equal(e.fase, 'noar', JSON.stringify(e))
  assert.ok(e.avisos.some((a) => /teste do vizinho/i.test(a) && /Você não precisa fazer nada/.test(a)), JSON.stringify(e.avisos))
  assert.ok(!JSON.stringify(e).includes('Teste do vizinho feito'))
  assert.equal(m.contas.size, 0)
})

test('teste do vizinho: sem a peça ligada (Atlas antigo, obra sem banco) nada muda', async () => {
  const { raiz } = obraComMigrations()
  const { d } = deps({ query: consultaComColunas })
  const n = criarNoAr({ raiz, ...d })
  await n.iniciar('ponto', 'ponto'); await n._esperar('ponto')
  assert.equal(n.estado('ponto').fase, 'noar')
})

// Velocidade de verdade (Luiz, 06/12/2026, revisão do agente desempenho: "só avisar por enquanto"): depois de publicar, o Atlas
// mede quanto o sistema demora para abrir em tela de celular. Conta no diário; se abrir devagar, AVISA. Nunca segura a publicação.
test('velocidade: o diário conta em quanto tempo o sistema abre no celular e quanto pesa, em português simples', async () => {
  const { raiz } = obra({ supabase: false })
  const { d } = deps()
  const pediu = []
  const n = criarNoAr({ raiz, ...d, medirVelocidade: async (url) => { pediu.push(url); return { ms: 1234, kb: 231, pedidos: 9 } } })
  await n.iniciar('ponto', 'ponto'); await n._esperar('ponto')
  const e = n.estado('ponto')
  assert.equal(e.fase, 'noar', JSON.stringify(e))
  assert.deepEqual(pediu, ['https://ponto.vercel.app/'])
  assert.ok(JSON.stringify(e).includes('Seu sistema abre em 1,2 segundo em tela de celular e pesa 231 KB (medido daqui, pela internet deste computador).'), JSON.stringify(e).slice(0, 900))
  assert.ok(!e.avisos.some((a) => /devagar|demorou/i.test(a)))
})

test('velocidade: abriu devagar ou pesado = só avisa, dizendo o que o dono pode pedir; a publicação segue no ar', async () => {
  const { raiz } = obra({ supabase: false })
  const { d } = deps()
  const n = criarNoAr({ raiz, ...d, medirVelocidade: async () => ({ ms: 6400, kb: 3100, pedidos: 40 }) })
  await n.iniciar('ponto', 'ponto'); await n._esperar('ponto')
  const e = n.estado('ponto')
  assert.equal(e.fase, 'noar')
  const a = e.avisos.find((x) => /demorou 6,4 segundos/.test(x))
  assert.ok(a, JSON.stringify(e.avisos))
  assert.match(a, /Você não precisa fazer nada agora/)
  assert.match(a, /"Pedir mudança"/)
  assert.match(a, /deixe o sistema mais rápido para abrir/)
})

test('velocidade: sem navegador ou sem conseguir medir, nada é dito e nada trava (nunca inventa número)', async () => {
  const { raiz } = obra({ supabase: false })
  const { d } = deps()
  const n = criarNoAr({ raiz, ...d, medirVelocidade: async () => { throw new Error('sem-navegador') } })
  await n.iniciar('ponto', 'ponto'); await n._esperar('ponto')
  const e = n.estado('ponto')
  assert.equal(e.fase, 'noar')
  assert.ok(!JSON.stringify(e).includes('Seu sistema abre em'))
})

// Guilherme (07/12/2026): "o link que chega por e-mail já nasce expirado". Entrada por e-mail passa a ser por CÓDIGO de 6 números.
test('jeitoDoLogin: código (verifyOtp), link (pede e-mail sem conferir código) ou nenhum', () => {
  const { jeitoDoLogin } = require('./no-ar.cjs')
  const { cwd } = obra()
  assert.equal(jeitoDoLogin(cwd), null)
  fs.mkdirSync(path.join(cwd, 'src'))
  fs.writeFileSync(path.join(cwd, 'src', 'entrar.tsx'), "await supabase.auth.resetPasswordForEmail(email, { redirectTo })")
  assert.equal(jeitoDoLogin(cwd), 'link')
  fs.writeFileSync(path.join(cwd, 'src', 'codigo.tsx'), "await supabase.auth.verifyOtp({ email, token, type: 'email' })")
  assert.equal(jeitoDoLogin(cwd), 'codigo')
})

test('emailsDeCodigo: os e-mails do Supabase mandam só o código ({{ .Token }}), sem link, vale 10 minutos', () => {
  const { emailsDeCodigo } = require('./no-ar.cjs')
  const c = emailsDeCodigo('Barbearia do Zé')
  assert.equal(c.mailer_otp_exp, 600)
  assert.equal(c.mailer_otp_length, 6)
  for (const k of ['mailer_templates_magic_link_content', 'mailer_templates_recovery_content', 'mailer_templates_confirmation_content', 'mailer_templates_email_change_content']) {
    assert.match(c[k], /\{\{ \.Token \}\}/, k)
    assert.doesNotMatch(c[k], /ConfirmationURL|href=/i, k)
    assert.match(c[k], /Barbearia do Zé/)
  }
  assert.match(c.mailer_subjects_magic_link, /código/i)
  // Nome com < > & não quebra o e-mail.
  assert.doesNotMatch(emailsDeCodigo('A<b>&C').mailer_templates_recovery_content, /<b>/)
})

test('sistema de link: ao publicar, os e-mails do Supabase ficam como estão (trocar quebraria a entrada)', async () => {
  const { raiz } = obraComLogin()
  const patches = []
  const { d } = deps()
  const n = criarNoAr({ raiz, ...d, apiSupabase: comConfig(d.apiSupabase, { site_url: 'https://ponto.vercel.app', uri_allow_list: 'https://ponto.vercel.app/**' }, patches), emailDoDono: async () => 'gui@exemplo.com', authSupabase: async () => ({ id: UID }) })
  await n.iniciar('ponto', 'ponto'); await n._esperar('ponto')
  assert.deepEqual(patches, [])
})

test('sistema que confere código: ao publicar, os e-mails do Supabase passam a levar só o código (10 minutos)', async () => {
  const { raiz, cwd } = obraComLogin()
  fs.writeFileSync(path.join(cwd, 'src', 'codigo.tsx'), "await supabase.auth.verifyOtp({ email, token, type: 'email' })")
  const patches = []
  const { d } = deps()
  const n = criarNoAr({ raiz, ...d, apiSupabase: comConfig(d.apiSupabase, { site_url: 'https://ponto.vercel.app', uri_allow_list: 'https://ponto.vercel.app/**' }, patches), emailDoDono: async () => 'gui@exemplo.com', authSupabase: async () => ({ id: UID }) })
  await n.iniciar('ponto', 'ponto'); await n._esperar('ponto')
  assert.equal(patches.length, 1)
  assert.match(patches[0].mailer_templates_recovery_content, /\{\{ \.Token \}\}/)
  assert.equal(patches[0].mailer_otp_exp, 600)
})

// Luiz, 08/12/2026: a conta dele tem 20 bancos ativos numa organização paga e o Atlas avisava "limite grátis = 2".
test('conferirAntes: organização paga do Supabase não tem o limite de 2 (conta só os bancos da organização que vai receber o banco)', async () => {
  const { raiz } = obra()
  const projetos = [...Array(20)].map(() => ({ status: 'ACTIVE_HEALTHY', organization_id: 'org-paga' })).concat([{ status: 'ACTIVE_HEALTHY', organization_id: 'outra' }])
  const api = async (m, c) => (c === '/v1/projects' ? projetos : c === '/v1/organizations' ? [{ id: 'org-paga', slug: 'org-paga' }] : c === '/v1/organizations/org-paga' ? { plan: 'pro' } : null)
  const a = await criarNoAr({ raiz, ...deps({ apiSupabase: api }).d }).conferirAntes('ponto')
  assert.equal(a.bancosAtivos, 20)
  assert.equal(a.supabasePago, true)
  const gratis = async (m, c) => (c === '/v1/organizations/org-paga' ? { plan: 'free' } : api(m, c))
  const b = await criarNoAr({ raiz, ...deps({ apiSupabase: gratis }).d }).conferirAntes('ponto')
  assert.equal(b.supabasePago, false)
})

// Matheus (11/12/2026): ninguém sabia se ele tinha tocado em "Colocar no ar" — o histórico da publicação só existia no computador
// dele. Agora o começo, o fim e a parada da publicação avisam (main.cjs grava no diário da obra, que vai ao servidor e ao celular).
test('colocar no ar avisa quando começa, quando fica no ar e quando para', async () => {
  const o = obra()
  const marcos = []
  const { d } = deps({ aoComecar: async (p, nome) => marcos.push(['comecou', p, nome]), aoFicarNoAr: async (p) => marcos.push(['noar', p]), aoParar: async (p, erro) => marcos.push(['parou', p, erro && erro.motivo]) })
  const n = criarNoAr({ raiz: o.raiz, ...d })
  await n.iniciar('ponto', 'ponto')
  await n._esperar('ponto')
  assert.deepEqual(marcos.map((x) => x[0]), ['comecou', 'noar'])
  assert.deepEqual(marcos[0], ['comecou', 'ponto', 'ponto'])
})

// Auditoria de lançamento (Luiz, 14/12/2026): no teste de domingo (13/12) a vistoria achou um ponto e a publicação ficou
// parada esperando alguém tocar em "Corrigir e continuar". O mesmo princípio do conserto sozinho (04/12/2026): o que a linha
// corrige não espera o clique. Uma vez por tentativa; se a vistoria reprovar de novo, mostra os pontos como sempre.
test('conserto sozinho: vistoria reprovada manda os pontos para a linha sem ninguém tocar e publica depois', async () => {
  const { raiz } = obra()
  const corrigidos = []
  let rodando = 2
  const { d } = deps({ perguntar: async () => (corrigidos.length ? APROVADO : '{"laudo":"reprovado","bloqueia":["Falta a página de privacidade."]}'), corrigir: async (p, a) => { corrigidos.push([p, a]) }, linhaRodando: () => rodando-- > 0 })
  const n = criarNoAr({ raiz, ...d, corrigirSozinho: true })
  await n.iniciar('ponto', 'ponto')
  await n._esperar('ponto')
  assert.deepEqual(corrigidos, [['ponto', ['Falta a página de privacidade.']]])
  assert.equal(n.estado('ponto').fase, 'noar')
})
test('conserto sozinho da vistoria: só uma vez; reprovou de novo, para e mostra os pontos para o cliente', async () => {
  const { raiz } = obra()
  const corrigidos = []
  const { d, chamadas } = deps({ perguntar: async () => '{"laudo":"reprovado","bloqueia":["Falta a página de privacidade."]}', corrigir: async (p, a) => { corrigidos.push([p, a]) }, linhaRodando: () => false })
  const n = criarNoAr({ raiz, ...d, corrigirSozinho: true })
  await n.iniciar('ponto', 'ponto')
  await n._esperar('ponto')
  assert.equal(corrigidos.length, 1)
  const e = n.estado('ponto')
  assert.deepEqual([e.fase, e.achados], ['vistoria', ['Falta a página de privacidade.']])
  assert.equal(chamadas.vercel.length, 0, 'nada foi publicado com a vistoria reprovada')
})
test('conserto sozinho da vistoria: se o conserto não pode começar, ficam os pontos na tela', async () => {
  const { raiz } = obra()
  const { d } = deps({ perguntar: async () => '{"laudo":"reprovado","bloqueia":["Falta a página de privacidade."]}', corrigir: async () => { throw new Error('sem-licenca') } })
  const n = criarNoAr({ raiz, ...d, corrigirSozinho: true })
  await n.iniciar('ponto', 'ponto')
  await n._esperar('ponto')
  assert.deepEqual([n.estado('ponto').fase, n.estado('ponto').achados.length], ['vistoria', 1])
})

// Talkin (14/12/2026): o diário só guardou "Colocar no ar parou (supabase-400)". Sem o passo e o motivo do Supabase, ninguém
// conseguiu saber o que falhou depois. Agora o diário leva o passo e o motivo, sem segredo nenhum.
test('diário da parada: leva o passo e o motivo do serviço, sem chave nem e-mail, e curto', () => {
  const { textoDaParada } = require('./no-ar.cjs')
  const t = textoDaParada({ passo: 'banco', motivo: 'supabase-400', detalhe: `relation "reunioes" already exists; token ${'sbp' + '_' + '0a'.repeat(20)} ${'eyJ' + 'hbGciOiJIUzI1NiJ9'}.eyJyb2xlIjoic2VydmljZV9yb2xlIn0.abc123 dono@empresa.com.br` })
  assert.match(t, /^Colocar no ar parou no passo do banco de dados \(supabase-400\): relation "reunioes" already exists/)
  assert.doesNotMatch(t, /sbp_0a0a|eyJhbGci|dono@empresa/)
  assert.ok(t.length <= 400, `longo demais: ${t.length}`)
  assert.match(t, /O sistema no ar continua o de antes\.$/)
  assert.equal(textoDaParada({ motivo: 'vercel-build' }), 'Colocar no ar parou (vercel-build). O sistema no ar continua o de antes.')
  assert.equal(textoDaParada(null), 'Colocar no ar parou. O sistema no ar continua o de antes.')
})

// Teste pago de 15/12/2026: o conserto sozinho não começou e ninguém soube por quê (o motivo era engolido).
test('conserto sozinho que não pôde começar: o erro diz por quê (conserto: <motivo>)', async () => {
  const { raiz } = obra({ supabase: false })
  const { d } = depsQuebraDepois()
  const n = criarNoAr({ raiz, ...d, corrigirSozinho: true, corrigir: async () => { throw new Error('plano-invalido') } })
  await n.iniciar('ponto', 'ponto')
  await n._esperar('ponto')
  const e = n.estado('ponto')
  assert.equal(e.fase, 'erro')
  assert.equal(e.erro.conserto, 'plano-invalido')
})

// Teste pago de 15/12/2026: outra obra ainda segurava o computador, então o conserto entrou na FILA (não começou na hora).
// O Atlas só esperava "a linha desta obra rodando" (não estava), publicou de novo a mesma versão quebrada e desistiu.
test('conserto sozinho que entrou na fila: espera a correção da fila ser aplicada e a linha terminar antes de publicar de novo', async () => {
  const { raiz } = obra({ supabase: false })
  const { d, deploys } = depsQuebraDepois()
  let naFila = false; let aplicada = false; let rodando = 0; const ordem = []
  const n = criarNoAr({ raiz, ...d, corrigirSozinho: true,
    corrigir: async () => { naFila = true; ordem.push('na-fila'); return { naFila: true } },
    correcaoNaFila: () => naFila,
    aplicarCorrecao: async () => { if (aplicada) return false; aplicada = true; naFila = false; rodando = 2; ordem.push('aplicou'); return true },
    linhaRodando: () => rodando-- > 0,
  })
  await n.iniciar('ponto', 'ponto')
  await n._esperar('ponto')
  assert.deepEqual(ordem, ['na-fila', 'aplicou'])
  assert.equal(n.estado('ponto').fase, 'noar', 'publicou de novo só depois da correção, e ficou no ar')
  assert.equal(deploys(), 2)
})

// Luiz, 19/12/2026 04h24: "Vamos deixar por default o colocar no ar com o computador desligado. Não precisa ter o clique."
test('nuvem por padrão: pode → o pedido vai para a nuvem, o computador não publica e mostra o andamento de lá; no ar fica registrado', async () => {
  const { raiz } = obra()
  const { d, chamadas } = deps()
  const pedidos = []
  const respostas = [null,
    { fase: 'rodando', est: { fase: 'rodando', nome: 'ponto', passos: [{ id: 'vistoria', estado: 'rodando' }], achados: [], endereco: null, erro: null } },
    { fase: 'noar', est: { fase: 'noar', nome: 'ponto', passos: [{ id: 'vistoria', estado: 'feito' }], achados: [], endereco: 'https://ponto.vercel.app', erro: null, acesso: { email: 'ana@loja.com', novo: true } } }]
  const nuvem = { pode: async () => ({ ok: true }), iniciar: async (pasta, nome) => { pedidos.push({ pasta, nome }) }, andamento: async () => respostas.shift() ?? null }
  const n = criarNoAr({ raiz, ...d, nuvem })
  const e0 = await n.iniciar('ponto', 'ponto')
  assert.equal(e0.nuvem, true)
  assert.deepEqual(pedidos, [{ pasta: 'ponto', nome: 'ponto' }])
  await n._esperar('ponto')
  const e = n.estado('ponto')
  assert.equal(e.fase, 'noar')
  assert.equal(e.endereco, 'https://ponto.vercel.app')
  assert.deepEqual(chamadas.vercel, []) // o computador não publicou nada
  assert.equal(JSON.parse(fs.readFileSync(path.join(raiz, 'ponto', '.atlas', 'no-ar.json'), 'utf8')).endereco, 'https://ponto.vercel.app')
})

test('nuvem por padrão: a nuvem parou → "Tentar de novo" vai pelo computador', async () => {
  const { raiz } = obra()
  const { d, chamadas } = deps()
  const pedidos = []
  const n = criarNoAr({ raiz, ...d, nuvem: { pode: async () => ({ ok: true }), iniciar: async (p) => { pedidos.push(p) }, andamento: async () => ({ fase: 'erro', erro: 'parou' }) } })
  await n.iniciar('ponto', 'ponto')
  await n._esperar('ponto')
  assert.deepEqual(n.estado('ponto').erro, { passo: 'vistoria', motivo: 'nuvem-parou' })
  const e = await n.iniciar('ponto', 'ponto')
  assert.equal(e.porQueNoComputador, 'nuvem-recusou')
  assert.equal(pedidos.length, 1)
  await n._esperar('ponto')
  assert.ok(chamadas.vercel.some((v) => v.args[0] === 'deploy'))
})

test('nuvem por padrão: não pode (ou o servidor recusou) → o computador publica, como antes, e diz o motivo', async () => {
  const { raiz } = obra()
  const { d, chamadas } = deps()
  const n = criarNoAr({ raiz, ...d, nuvem: { pode: async () => ({ ok: false, motivo: 'nuvem-sem-noar' }), iniciar: async () => { throw new Error('x') }, andamento: async () => null } })
  const e0 = await n.iniciar('ponto', 'ponto')
  assert.notEqual(e0.nuvem, true)
  assert.equal(e0.porQueNoComputador, 'nuvem-sem-noar')
  await n._esperar('ponto')
  assert.equal(n.estado('ponto').fase, 'noar')
  assert.ok(chamadas.vercel.some((v) => v.args[0] === 'deploy'))
  const { raiz: r2 } = obra()
  const { d: d2, chamadas: c2 } = deps()
  const n2 = criarNoAr({ raiz: r2, ...d2, nuvem: { pode: async () => ({ ok: true }), iniciar: async () => { throw new Error('servidor-indisponivel') }, andamento: async () => null } })
  assert.equal((await n2.iniciar('ponto', 'ponto')).porQueNoComputador, 'nuvem-recusou')
  await n2._esperar('ponto')
  assert.ok(c2.vercel.some((v) => v.args[0] === 'deploy'))
})

// Luiz (21/12/2026 14h10): conta do Supabase sem organização não para mais o "colocar no ar": o Atlas cria uma e segue.
test('colocar no ar numa conta do Supabase sem organização: cria a organização Atlas e o banco nasce nela', async () => {
  const { raiz } = obra()
  const { d, chamadas } = deps()
  const base = d.apiSupabase
  d.apiSupabase = async (m, c, corpo, t) => {
    if (c === '/v1/organizations') { chamadas.api.push({ m, c, corpo }); return m === 'POST' ? { slug: 'atlas-novo' } : [] }
    return base(m, c, corpo, t)
  }
  const n = criarNoAr({ raiz, ...d })
  await n.iniciar('ponto', 'ponto')
  await n._esperar('ponto')
  assert.equal(n.estado('ponto').fase, 'noar', JSON.stringify(n.estado('ponto')))
  assert.deepEqual(chamadas.api.find((a) => a.m === 'POST' && a.c === '/v1/organizations').corpo, { name: 'Atlas' })
  assert.equal(chamadas.api.find((a) => a.m === 'POST' && a.c === '/v1/projects').corpo.organization_slug, 'atlas-novo')
})

test('publicar só as escolhidas: vai pelo computador (a nuvem publica tudo), guarda quais ficaram de fora e a completa limpa', async () => {
  const { raiz, cwd } = obra(); const { d } = deps()
  const n = criarNoAr({ raiz, ...d, nuvem: { pode: async () => ({ ok: true }), iniciar: async () => { throw new Error('não era para ir pela nuvem') }, andamento: async () => null } })
  await n.iniciar('ponto', 'ponto', { fora: ['p002'] }); await n._esperar('ponto')
  const reg = () => JSON.parse(fs.readFileSync(path.join(cwd, '.atlas', 'no-ar.json'), 'utf8'))
  assert.equal(n.estado('ponto').fase, 'noar'); assert.deepEqual(reg().fora, ['p002'])
  const { d: d2 } = deps(); const n2 = criarNoAr({ raiz, ...d2 })
  await n2.iniciar('ponto', 'ponto', { fora: [] }); await n2._esperar('ponto')
  assert.deepEqual(reg().fora, [])
})
test('as escolhidas não passaram na vistoria: para sem consertar sozinho, e "tentar de novo" não publica todas', async () => {
  const { raiz } = obra(); let corrigiu = 0
  const { d, chamadas } = deps({ perguntar: async () => '{"laudo":"reprovado","bloqueia":["Falta a tranca da tabela x."]}', corrigir: async () => { corrigiu++ } })
  const n = criarNoAr({ raiz, ...d, corrigirSozinho: true })
  await n.iniciar('ponto', 'ponto', { fora: ['p002'] }); await n._esperar('ponto')
  const e = n.estado('ponto')
  assert.equal(e.fase, 'erro'); assert.equal(e.erro.motivo, 'escolha-reprovada'); assert.match(e.erro.detalhe, /tranca/); assert.equal(corrigiu, 0)
  assert.equal(chamadas.vercel.some((v) => v.args[0] === 'deploy'), false)
  await assert.rejects(n.iniciar('ponto', 'ponto'), /escolha-de-novo/)
  await assert.rejects(n.corrigir('ponto'), /escolha-de-novo/)
  await n.iniciar('ponto', 'ponto', { fora: [] })
})
test('publicada pela nuvem: o computador guarda a hora, a versão e que nada ficou de fora', async () => {
  const { raiz, cwd } = obra(); const sha = 'a'.repeat(40)
  const { d } = deps({ git: async (a) => ({ codigo: 0, saida: a.includes('--abbrev-ref') ? 'main' : a[0] === 'rev-parse' ? sha : '' }) })
  const n = criarNoAr({ raiz, ...d, nuvem: { pode: async () => ({ ok: true }), iniciar: async () => {}, andamento: async () => ({ est: { fase: 'noar', passos: [], endereco: 'https://ponto.vercel.app' } }) } })
  await n.iniciar('ponto', 'ponto'); await n._esperar('ponto')
  const reg = JSON.parse(fs.readFileSync(path.join(cwd, '.atlas', 'no-ar.json'), 'utf8'))
  assert.equal(reg.commit, sha); assert.ok(Date.parse(reg.quando)); assert.deepEqual(reg.fora, [])
})

// Igor, 27/12/2026 19h27: a nuvem achou a obra ocupada, foi embora, e a tela ficou 15 minutos dizendo "pode fechar".
test('a nuvem não começou em 5 minutos: o Atlas retira o pedido de lá e publica pelo computador sozinho', async () => {
  const { raiz } = obra(); const { d, chamadas } = deps()
  let desistiu = 0
  const n = criarNoAr({ raiz, ...d, nuvemDesisteMs: -1, nuvem: { pode: async () => ({ ok: true }), iniciar: async () => {}, andamento: async () => null, desistir: async () => { desistiu++; return { tirado: true } } } })
  const e0 = await n.iniciar('ponto', 'ponto')
  assert.equal(e0.nuvem, true)
  assert.notEqual(e0.nuvemComecou, true, 'ainda não pode dizer "pode fechar"')
  await n._esperar('ponto')
  const e = n.estado('ponto')
  assert.equal(e.fase, 'noar'); assert.notEqual(e.nuvem, true); assert.equal(e.porQueNoComputador, 'nuvem-nao-comecou')
  assert.equal(desistiu, 1)
  assert.ok(chamadas.vercel.some((v) => v.args[0] === 'deploy'))
})
test('a nuvem pegou o pedido na última hora: o computador não publica junto; segue acompanhando e diz que ela começou', async () => {
  const { raiz } = obra(); const { d, chamadas } = deps()
  const vistos = []
  const respostas = [null, { est: { fase: 'rodando', passos: [], achados: [], endereco: null, erro: null } }, { est: { fase: 'noar', passos: [], achados: [], endereco: 'https://ponto.vercel.app', erro: null } }]
  const n = criarNoAr({ raiz, ...d, nuvemDesisteMs: -1, nuvem: { pode: async () => ({ ok: true }), iniciar: async () => {}, andamento: async () => { vistos.push(n.estado('ponto')?.nuvemComecou === true); return respostas.shift() ?? null }, desistir: async () => ({ tirado: false }) } })
  await n.iniciar('ponto', 'ponto'); await n._esperar('ponto')
  assert.equal(n.estado('ponto').fase, 'noar')
  assert.deepEqual(vistos, [false, false, true])
  assert.deepEqual(chamadas.vercel, [])
})

// Luiz, 27/12/2026 21h27 (FIO): o Atlas se atualizou no meio da publicação e ela morreu calada, com o celular mostrando "Publicando agora".
const marcaDe = (raiz) => { fs.mkdirSync(path.join(raiz, 'ponto', '.atlas'), { recursive: true }); return path.join(raiz, 'ponto', '.atlas', 'publicando.json') }
test('o Atlas fechou no meio da publicação: ao abrir, ela recomeça sozinha; terminada, a marca some', async () => {
  const { raiz } = obra(); const { d, chamadas } = deps()
  const trava = criarNoAr({ raiz, ...d, perguntar: () => new Promise(() => {}) })
  await trava.iniciar('ponto', 'ponto')
  assert.equal(trava.publicando(), true)
  for (let i = 0; i < 50 && !fs.existsSync(marcaDe(raiz)); i++) await new Promise((r) => setTimeout(r, 5))
  assert.ok(fs.existsSync(marcaDe(raiz)))
  const n = criarNoAr({ raiz, ...d }) // o Atlas reabriu
  assert.deepEqual(n.estado('ponto').erro, { passo: 'vistoria', motivo: 'atlas-fechou' })
  assert.equal(await n.retomar('ponto'), 'recomecou')
  await n._esperar('ponto')
  assert.equal(n.estado('ponto').fase, 'noar'); assert.equal(n.publicando(), false)
  assert.ok(!fs.existsSync(marcaDe(raiz)))
  assert.ok(chamadas.vercel.some((v) => v.args[0] === 'deploy'))
  assert.equal(await n.retomar('ponto'), null)
})
test('só as escolhidas, ou parada há muito tempo: não publica sem o clique; a tela diz o que houve', async () => {
  const { raiz } = obra(); const { d, chamadas } = deps(); const n = criarNoAr({ raiz, ...d })
  fs.writeFileSync(marcaDe(raiz), JSON.stringify({ nome: 'ponto', em: d.agora ? d.agora().toISOString() : new Date().toISOString(), escolhidas: true }))
  assert.equal(await n.retomar('ponto'), null); assert.equal(n.estado('ponto').erro.motivo, 'atlas-fechou')
  fs.writeFileSync(marcaDe(raiz), JSON.stringify({ nome: 'ponto', em: '2020-01-01T00:00:00Z' }))
  assert.equal(await n.retomar('ponto'), null)
  assert.deepEqual(chamadas.vercel, [])
})
test('estava na nuvem: ao abrir, o computador volta a acompanhar, sem publicar junto', async () => {
  const { raiz } = obra(); const { d, chamadas } = deps()
  const n = criarNoAr({ raiz, ...d, nuvem: { pode: async () => ({ ok: true }), iniciar: async () => { throw new Error('não pede de novo') }, andamento: async () => ({ est: { fase: 'noar', passos: [], achados: [], endereco: 'https://ponto.vercel.app', erro: null } }) } })
  fs.writeFileSync(marcaDe(raiz), JSON.stringify({ nome: 'ponto', em: d.agora ? d.agora().toISOString() : new Date().toISOString(), nuvem: true }))
  assert.equal(await n.retomar('ponto'), 'acompanha'); await n._esperar('ponto')
  assert.equal(n.estado('ponto').fase, 'noar'); assert.deepEqual(chamadas.vercel, [])
})

// Luiz (28/12/2026 19h38, FIO): o conserto da vistoria aparecia como "Antes de abrir ao público, falta corrigir: A…".
test('vistoria: o nome curto do que ela achou vai junto com o conserto, sozinho ou pelo botão', async () => {
  const REPROVADO = '{"laudo":"reprovado","titulo":"Corrigir a página de privacidade","bloqueia":["A página de privacidade diz que nada vai a terceiros."]}'
  assert.equal(laudoDoTexto(REPROVADO).titulo, 'Corrigir a página de privacidade')
  assert.equal('titulo' in laudoDoTexto('{"laudo":"reprovado","titulo":7,"bloqueia":["x"]}'), false)
  for (const sozinho of [true, false]) {
    const { raiz } = obra()
    const foi = []
    let rodando = 2
    const { d } = deps({ perguntar: async () => (foi.length ? APROVADO : REPROVADO), corrigir: async (p, a, titulo) => { foi.push(titulo) }, linhaRodando: () => rodando-- > 0 })
    const n = criarNoAr({ raiz, ...d, corrigirSozinho: sozinho })
    await n.iniciar('ponto', 'ponto')
    await n._esperar('ponto')
    if (!sozinho) { await n.corrigir('ponto'); await n._esperar('ponto') }
    assert.deepEqual(foi, ['Corrigir a página de privacidade'])
  }
})
