// Serviços de fora, etapa 1 (Luiz, 26/12/2026 20h21): perceber e avisar ANTES de construir.
// node --test app/adaptadores/servicos.teste.cjs (sem rede: tudo simulado)
'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { CATALOGO, servicosDoPlano, servicosNoCodigo, custoDe, criarServicos } = require('./servicos.cjs')

const ids = (l) => l.map((x) => x.id)

test('catálogo: cada serviço tem o que a tela e a construção precisam, e nenhum valor de segredo', () => {
  assert.deepEqual(CATALOGO.servicos.map((s) => s.id), ['anthropic', 'openai', 'zapi', 'fly'])
  for (const s of CATALOGO.servicos) {
    for (const k of ['nome', 'curto', 'reconhecer', 'para', 'aParte', 'site', 'precos']) assert.ok(s[k], `${s.id}.${k}`)
    assert.match(s.site, /^https:\/\//); new RegExp(s.nomes, 'iu'); s.segredos.forEach((x) => { assert.match(x.nome, new RegExp(x.aceita)) })
  }
  assert.doesNotMatch(JSON.stringify(CATALOGO), /sk-ant-[a-z0-9]{8}|sk-proj-/i)
})

test('o que o Claude reconheceu no pedido vale; id desconhecido é ignorado; uso do mês tem limite', () => {
  const l = servicosDoPlano({ servicos: [{ id: 'anthropic', para: 'entender as mensagens do WhatsApp', usoMes: 3300 }, { id: 'inventado' }, { id: 'anthropic' }, { id: 'openai', usoMes: 1e12 }] }, { entendi: 'x', passos: [] })
  assert.deepEqual(ids(l), ['anthropic', 'openai'])
  assert.equal(l[0].para, 'entender as mensagens do WhatsApp'); assert.equal(l[0].usoMes, 3300)
  assert.ok(l[1].usoMes <= 1_000_000)
})

test('segunda rede: o plano cita o serviço pelo nome e a lista veio vazia', () => {
  assert.deepEqual(ids(servicosDoPlano({ servicos: [] }, { entendi: 'Você quer que o Claude leia as mensagens. Vou:', passos: ['Guardar a TRANSCRICAO no banco', 'Usar OPENAI_API_KEY'] })), ['anthropic', 'openai'])
  assert.deepEqual(servicosDoPlano({}, { entendi: 'Você quer um botão verde. Vou:', passos: ['Pintar o botão'] }), [])
  assert.deepEqual(ids(servicosDoPlano({ contasNovas: ['fly'] }, { entendi: 'x', passos: [] })), ['fly'])
})

test('custo: pelo uso, fixo no mês, sempre em reais redondos e com a premissa', () => {
  assert.deepEqual(custoDe('anthropic', 3300), { reais: 15, premissa: '3.300 mensagens por mês' })
  assert.deepEqual(custoDe('fly'), { reais: 20, premissa: 'por um robô pequeno, ligado o mês inteiro' })
  assert.equal(custoDe('anthropic', 10).reais, 5)
})

test('no código: acha pelo nome do segredo e pelo endereço; ignora node_modules, testes e exemplos', () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-serv-'))
  const w = (r, t) => { fs.mkdirSync(path.dirname(path.join(d, r)), { recursive: true }); fs.writeFileSync(path.join(d, r), t) }
  w('supabase/functions/_shared/claude.ts', "Deno.env.get('ANTHROPIC_API_KEY')"); w('src/x.ts', "fetch('https://api.omni.z-api.io/v1')")
  w('node_modules/a/i.js', 'OPENAI_API_KEY'); w('src/y.test.ts', 'OPENAI_API_KEY'); w('robo/fly.toml', 'app = "x"')
  assert.deepEqual(ids(servicosNoCodigo(d)).sort(), ['anthropic', 'fly', 'zapi'])
})

function montar({ segredos = [], fly = false, ref = 'abcdefghijklmnopqrst', falha = false } = {}) {
  const ev = { chamadas: [] }
  const s = criarServicos({ refDe: () => ref, token: async () => 'tk', flyLigado: async () => fly, agora: () => ev.t ?? 0,
    apiSupabase: async (m, c) => { ev.chamadas.push([m, c]); if (falha) throw new Error('rede'); return segredos.map((name) => ({ name, value: 'digest-secreto' })) } })
  return { s, ev }
}

test('situação: só pergunta os NOMES ao Supabase da própria obra; o que já está lá não incomoda', async () => {
  const { s, ev } = montar({ segredos: ['CLAUDE_API_KEY', 'ZAPI_SECRET_KEY'], fly: true })
  const l = await s.situacao('obra', [{ id: 'anthropic' }, { id: 'openai' }, { id: 'zapi' }, { id: 'fly' }])
  assert.deepEqual(l.map((x) => [x.id, x.situacao]), [['anthropic', 'tem'], ['openai', 'falta'], ['zapi', 'tem'], ['fly', 'tem']])
  assert.deepEqual(ev.chamadas, [['GET', '/v1/projects/abcdefghijklmnopqrst/secrets']])
  assert.doesNotMatch(JSON.stringify(l), /digest-secreto/)
  await s.situacao('obra', [{ id: 'openai' }]); assert.equal(ev.chamadas.length, 1, 'guarda a resposta por alguns minutos')
  s.esquecer('obra'); await s.situacao('obra', [{ id: 'openai' }]); assert.equal(ev.chamadas.length, 2)
})

test('situação: sem banco ainda = falta; sem internet = não sei (e a tela não afirma que falta)', async () => {
  assert.equal((await montar({ ref: null }).s.situacao('obra', [{ id: 'anthropic' }]))[0].situacao, 'falta')
  assert.equal((await montar({ falha: true }).s.situacao('obra', [{ id: 'anthropic' }]))[0].situacao, 'nao-sei')
})

// Etapa 2: colar, guardar no lugar certo e testar.
const ANT = 'sk-ant-api03-' + 'a'.repeat(80)
const { lerChave, resultadoDoTeste, testarChave } = require('./servicos.cjs')

test('chave: tira espaços e aspas; recusa pedaço e chave de outro serviço dizendo de quem é', () => {
  assert.deepEqual(lerChave('anthropic', `  "${ANT}"\n`), { chave: ANT })
  assert.deepEqual(lerChave('anthropic', ANT.slice(0, 30)), { erro: 'chave-incompleta' })
  assert.deepEqual(lerChave('anthropic', 'sk-proj-' + 'b'.repeat(60)), { erro: 'chave-de-outro', outro: 'openai' })
  assert.deepEqual(lerChave('openai', ANT), { erro: 'chave-de-outro', outro: 'anthropic' })
  assert.deepEqual(lerChave('anthropic', ''), { erro: 'chave-vazia' })
  assert.deepEqual(lerChave('fly', 'x'), { erro: 'sem-chave-aqui' })
})

test('cada falha do serviço vira um motivo próprio', () => {
  const r = (st, m, id = 'anthropic') => resultadoDoTeste(id, { status: st, corpo: JSON.stringify({ error: { message: m, type: m } }) })
  assert.equal(r(200, ''), 'ok')
  assert.equal(r(400, 'Your credit balance is too low to access the Anthropic API'), 'sem-saldo')
  assert.equal(r(400, 'You have reached your specified API usage limits'), 'teto')
  assert.equal(r(401, 'invalid x-api-key'), 'recusada')
  assert.equal(r(403, 'x'), 'sem-permissao')
  assert.equal(r(429, 'insufficient_quota', 'openai'), 'sem-saldo')
  assert.equal(r(429, 'rate limit'), 'ok', 'muita gente usando agora não é problema da chave')
  assert.equal(r(529, 'overloaded'), 'fora-do-ar'); assert.equal(r(404, 'x'), 'nao-sei')
})

test('teste da chave: a menor chamada, só no endereço do serviço; sem internet = fora do ar; Z-API ainda não tem teste daqui', async () => {
  const c = []
  assert.equal(await testarChave('anthropic', ANT, async (o) => { c.push(o); return { status: 200, corpo: '{}' } }), 'ok')
  assert.equal(c[0].host, 'api.anthropic.com'); assert.equal(c[0].corpo.max_tokens, 1); assert.equal(c[0].cabecalhos['x-api-key'], ANT)
  assert.equal(await testarChave('openai', 'sk-x', async () => { throw new Error('rede') }), 'fora-do-ar')
  assert.equal(await testarChave('zapi', 'x', async () => assert.fail('não chama')), 'sem-teste')
})

function montarGuardar({ ref = 'abcdefghijklmnopqrst', teste = 'ok', falha = false, codigo = '' } = {}) {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-serv-')); fs.mkdirSync(path.join(raiz, 'obra', 'src'), { recursive: true })
  if (codigo) fs.writeFileSync(path.join(raiz, 'obra', 'src', 'a.ts'), codigo)
  const ev = { posts: [], cofre: new Map() }
  let r = ref
  const s = criarServicos({ raiz, refDe: () => r, token: async () => 'tk', testar: async () => teste,
    cofre: { guardar: async (k, v) => { ev.cofre.set(k, v) }, ler: async (k) => ev.cofre.get(k) ?? null, apagar: async (k) => { ev.cofre.delete(k) } },
    apiSupabase: async (m, c, corpo) => { if (falha) throw new Error('rede'); if (m === 'POST') { ev.posts.push([c, corpo]); return null } return [] } })
  const tudo = () => { let t = ''; const a = (d) => fs.readdirSync(d, { withFileTypes: true }).forEach((e) => (e.isDirectory() ? a(path.join(d, e.name)) : (t += fs.readFileSync(path.join(d, e.name), 'utf8')))); a(raiz); return t }
  return { s, ev, tudo, publicar: (x) => { r = x } }
}

test('guardar: testa, grava no Supabase DA OBRA com o nome que o código usa, e só os 4 últimos ficam aqui', async () => {
  const { s, ev, tudo } = montarGuardar({ codigo: "env('CLAUDE_API_KEY')" })
  assert.deepEqual(await s.guardar('obra', 'anthropic', ` ${ANT} `), { resultado: 'ok', guardada: true, fim: 'aaaa' })
  assert.deepEqual(ev.posts, [['/v1/projects/abcdefghijklmnopqrst/secrets', [{ name: 'CLAUDE_API_KEY', value: ANT }]]])
  assert.doesNotMatch(tudo(), new RegExp(ANT)); assert.equal(ev.cofre.size, 0)
  const [x] = await s.situacao('obra', [{ id: 'anthropic' }])
  assert.equal(x.teste.resultado, 'ok'); assert.equal(x.teste.fim, 'aaaa')
})

test('guardar: sem saldo guarda (a chave está certa) e o serviço ainda falta; recusada não guarda', async () => {
  const a = montarGuardar({ teste: 'sem-saldo' })
  assert.deepEqual(await a.s.guardar('obra', 'anthropic', ANT), { resultado: 'sem-saldo', guardada: true, fim: 'aaaa' })
  assert.equal(a.ev.posts.length, 1); assert.equal((await a.s.situacao('obra', [{ id: 'anthropic' }]))[0].situacao, 'falta')
  const b = montarGuardar({ teste: 'recusada' })
  assert.deepEqual(await b.s.guardar('obra', 'anthropic', ANT), { resultado: 'recusada', guardada: false })
  assert.equal(b.ev.posts.length, 0)
})

test('guardar: nunca no projeto do próprio Atlas', async () => {
  const { s, ev } = montarGuardar({ ref: 'jwnrzcyudurdrxhjfdua' })
  await assert.rejects(s.guardar('obra', 'anthropic', ANT), /projeto-errado/)
  assert.equal(ev.posts.length, 0)
})

test('obra ainda sem banco: a chave espera no cofre do computador e entra no "Colocar no ar"', async () => {
  const { s, ev, tudo, publicar } = montarGuardar({ ref: null })
  assert.equal((await s.guardar('obra', 'anthropic', ANT)).guardada, true)
  assert.equal(ev.posts.length, 0); assert.equal(ev.cofre.size, 1); assert.doesNotMatch(tudo(), new RegExp(ANT))
  assert.equal((await s.situacao('obra', [{ id: 'anthropic' }]))[0].situacao, 'tem')
  publicar('abcdefghijklmnopqrst')
  assert.equal(await s.preparar('obra', 'abcdefghijklmnopqrst', 'tk'), 1)
  assert.equal(ev.posts[0][1][0].name, 'ANTHROPIC_API_KEY'); assert.equal(ev.cofre.size, 0)
})

test('testar de novo, com o saldo posto: usa a chave que está no cofre; o resultado novo vale', async () => {
  const m = montarGuardar({ teste: 'sem-saldo' })
  await m.s.guardar('obra', 'anthropic', ANT)
  await assert.rejects(montarGuardar().s.retestar('obra', 'anthropic'), /sem-chave/)
  assert.equal((await m.s.retestar('obra', 'anthropic')).resultado, 'sem-saldo')
})

test('publicou pela nuvem (o computador não passou pelo "Colocar no ar"): a chave que esperava entra sozinha', async () => {
  const { s, ev, publicar } = montarGuardar({ ref: null })
  await s.guardar('obra', 'anthropic', ANT)
  publicar('abcdefghijklmnopqrst')
  await s.situacao('obra', [{ id: 'anthropic' }])
  assert.equal(ev.posts.length, 1); assert.equal(ev.cofre.size, 0)
})
