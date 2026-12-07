// node --test app/adaptadores/contas-teste.teste.cjs — Guilherme (03/12/2026, obra Ponto): a linha parou pedindo "Dar credenciais
// de teste" (login de master, gestor e funcionário) e não havia onde colocar; ele ia mandar um print com o login dele. Senha não vai
// para arquivo nem para o cliente: o fiscal cria contas de teste sozinho no banco da obra, só na memória, e apaga no fim.
'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')

const HOOK = path.join(__dirname, '..', '..', '.claude', 'hooks', 'contas-teste.cjs')
const { criarContasDeTeste, refDaObra } = require(HOOK)

const REF = 'abcdefghijklmnopqrst'

function supabaseFalso({ sobras = [] } = {}) {
  const chamadas = []
  const usuarios = new Map(sobras.map((u) => [u.id, u]))
  let n = 0
  const fetch = async (url, op = {}) => {
    const metodo = op.method || 'GET'
    const corpo = op.body ? JSON.parse(op.body) : null
    chamadas.push({ url, metodo, headers: op.headers || {}, corpo })
    const json = (status, j) => ({ ok: status < 300, status, json: async () => j, text: async () => JSON.stringify(j) })
    if (url === `https://api.supabase.com/v1/projects/${REF}/api-keys?reveal=true`) return json(200, [{ name: 'anon', type: 'legacy', api_key: 'publica-do-banco' }, { name: 'service_role', type: 'legacy', api_key: 'SECRETA-do-banco-da-obra' }])
    if (url.startsWith(`https://${REF}.supabase.co/auth/v1/admin/users`)) {
      if (metodo === 'GET') return json(200, { users: [...usuarios.values()] })
      if (metodo === 'POST') { const u = { id: `00000000-0000-4000-8000-00000000000${++n}`, created_at: new Date().toISOString(), ...corpo }; usuarios.set(u.id, u); return json(200, u) }
      if (metodo === 'DELETE') { usuarios.delete(url.split('/').pop()); return json(200, {}) }
    }
    return json(404, {})
  }
  return { fetch, chamadas, usuarios }
}

test('cria uma conta por papel, com o papel no app_metadata (só o servidor grava), e apaga todas no fim', async () => {
  const sb = supabaseFalso()
  const r = await criarContasDeTeste(['master', 'gestor', 'funcionario'], { ref: REF, token: 'tok', fetch: sb.fetch })
  assert.deepEqual(Object.keys(r.contas), ['master', 'gestor', 'funcionario'])
  for (const [papel, c] of Object.entries(r.contas)) {
    assert.match(c.email, new RegExp(`^teste-atlas-${papel}-[a-f0-9]{6}@example\\.com$`))
    assert.ok(c.senha.length >= 16)
  }
  assert.notEqual(r.contas.master.senha, r.contas.gestor.senha)
  const criados = [...sb.usuarios.values()]
  assert.equal(criados.length, 3)
  const gestor = criados.find((u) => u.email === r.contas.gestor.email)
  assert.equal(gestor.email_confirm, true)
  assert.equal(gestor.app_metadata.papel, 'gestor')
  assert.equal(gestor.app_metadata.role, 'gestor')
  assert.equal(gestor.app_metadata.atlas_teste, true)
  assert.equal(gestor.user_metadata.papel, undefined, 'papel no user_metadata a própria pessoa poderia trocar')
  // a chave secreta só vai para o banco da obra, nunca para outro endereço
  for (const c of sb.chamadas.filter((x) => x.url.includes('/auth/v1/'))) assert.ok(c.url.startsWith(`https://${REF}.supabase.co/`))
  const avisos = await r.apagar()
  assert.deepEqual(avisos, [])
  assert.equal(sb.usuarios.size, 0)
})

test('antes de criar, apaga sobras de testes antigos (só as marcadas como teste do Atlas)', async () => {
  const sobra = { id: '11111111-1111-4111-8111-111111111111', email: 'teste-atlas-gestor-abc123@example.com', app_metadata: { atlas_teste: true } }
  const cliente = { id: '22222222-2222-4222-8222-222222222222', email: 'teste-atlas-gestor-abc123@example.com', app_metadata: {} }
  const real = { id: '33333333-3333-4333-8333-333333333333', email: 'gui@empresa.com', app_metadata: { papel: 'master' } }
  const sb = supabaseFalso({ sobras: [sobra, cliente, real] })
  const r = await criarContasDeTeste(['gestor'], { ref: REF, token: 'tok', fetch: sb.fetch })
  assert.equal(sb.usuarios.has(sobra.id), false)
  assert.equal(sb.usuarios.has(cliente.id), true, 'sem a marca atlas_teste, não é nosso: não apaga')
  assert.equal(sb.usuarios.has(real.id), true)
  await r.apagar()
  assert.equal(sb.usuarios.has(real.id), true)
})

test('papel estranho, sem banco publicado ou sem conta do Supabase: erro em português, sem chamar nada', async () => {
  const sb = supabaseFalso()
  await assert.rejects(criarContasDeTeste(['ge stor'], { ref: REF, token: 'tok', fetch: sb.fetch }), /papel/i)
  await assert.rejects(criarContasDeTeste(['a', 'b', 'c', 'd', 'e', 'f'], { ref: REF, token: 'tok', fetch: sb.fetch }), /5/)
  await assert.rejects(criarContasDeTeste(['gestor'], { ref: null, token: 'tok', fetch: sb.fetch }), /ainda não tem banco/)
  await assert.rejects(criarContasDeTeste(['gestor'], { ref: 'x/../evil', token: 'tok', fetch: sb.fetch }), /ainda não tem banco/)
  await assert.rejects(criarContasDeTeste(['gestor'], { ref: REF, token: '', fetch: sb.fetch }), /Supabase/)
  assert.equal(sb.chamadas.length, 0)
})

test('o ref vem do registro da publicação (.atlas/no-ar.json), que não guarda segredo', () => {
  const obra = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-contas-'))
  assert.equal(refDaObra(obra), null)
  fs.mkdirSync(path.join(obra, '.atlas'))
  fs.writeFileSync(path.join(obra, '.atlas', 'no-ar.json'), JSON.stringify({ ref: REF, endereco: 'https://ponto.vercel.app' }))
  assert.equal(refDaObra(obra), REF)
  fs.writeFileSync(path.join(obra, '.atlas', 'no-ar.json'), JSON.stringify({ ref: 'evil.com/x' }))
  assert.equal(refDaObra(obra), null)
})

// Pente-fino de 06/12/2026: o "testar deste computador" (--local) montava o sistema SEM o endereço do banco, então a tela com login
// nunca abria e a conferência depois de mexer não valia. Agora a montagem recebe as configurações PÚBLICAS do banco já publicado.
const { configuracoesPublicas } = require('../../.claude/hooks/contas-teste.cjs')
function obraComExemplo(texto, ref = 'abcdefghijklmnopqrst') {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'cfg-'))
  if (texto !== null) fs.writeFileSync(path.join(d, '.env.example'), texto)
  if (ref) { fs.mkdirSync(path.join(d, '.atlas')); fs.writeFileSync(path.join(d, '.atlas', 'no-ar.json'), JSON.stringify({ ref })) }
  return d
}
const chavesFalsas = async (url, init) => ({ ok: true, json: async () => ([{ name: 'anon', api_key: 'eyJ' + 'a'.repeat(40) }, { type: 'publishable', api_key: 'sb_publishable_' + 'b'.repeat(30) }, { type: 'secret', api_key: 'sb_secret_' + 'c'.repeat(30) }, { name: 'service_role', api_key: 'eyJ' + 'd'.repeat(40) }]), _url: url, _init: init })

test('configurações públicas: endereço do banco e chave PÚBLICA nos nomes que a obra usa; a secreta nunca', async () => {
  const d = obraComExemplo('# banco\nVITE_SUPABASE_URL=\nVITE_SUPABASE_ANON_KEY=\nSUPABASE_SERVICE_ROLE_KEY=\nSTRIPE_SECRET_KEY=\n')
  const r = await configuracoesPublicas(d, { token: 't', fetch: chavesFalsas })
  assert.deepEqual(r.env, { VITE_SUPABASE_URL: 'https://abcdefghijklmnopqrst.supabase.co', VITE_SUPABASE_ANON_KEY: 'sb_publishable_' + 'b'.repeat(30) })
  assert.equal(r.motivo, null)
  assert.doesNotMatch(JSON.stringify(r), /sb_secret_|eyJd/)
})

test('configurações públicas: obra que ainda não foi ao ar não tem banco; diz isso em frase pronta e não chama a rede', async () => {
  let chamou = false
  const r = await configuracoesPublicas(obraComExemplo('VITE_SUPABASE_URL=\n', null), { token: 't', fetch: async () => { chamou = true; return { ok: false } } })
  assert.deepEqual(r.env, {})
  assert.equal(r.motivo, 'sem-banco')
  assert.equal(chamou, false)
})

test('configurações públicas: sem a conta do Supabase ligada, ou com a rede fora, monta sem o banco e diz o motivo', async () => {
  const d = obraComExemplo('VITE_SUPABASE_URL=\nVITE_SUPABASE_ANON_KEY=\n')
  assert.equal((await configuracoesPublicas(d, { token: '', fetch: chavesFalsas })).motivo, 'sem-conta')
  const r = await configuracoesPublicas(d, { token: 't', fetch: async () => { throw new Error('rede') } })
  assert.equal(r.motivo, 'sem-chave')
  assert.deepEqual(r.env, { VITE_SUPABASE_URL: 'https://abcdefghijklmnopqrst.supabase.co' })
})

test('configurações públicas: nome de servidor com a palavra ANON não recebe nada se não for nome público de tela', async () => {
  const d = obraComExemplo('SUPABASE_URL=\nSUPABASE_ANON_KEY=\nNEXT_PUBLIC_SUPABASE_URL=\nNEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=\n')
  const r = await configuracoesPublicas(d, { token: 't', fetch: chavesFalsas })
  assert.deepEqual(Object.keys(r.env).sort(), ['NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'NEXT_PUBLIC_SUPABASE_URL'])
})

// 07/12/2026 (Luiz, 05h36: "2"): computador e celular passam a abrir juntos, e o qa e o fiscal já rodavam ao mesmo tempo.
// A limpeza de sobras apagava QUALQUER conta de teste, inclusive a de um teste que estava rodando naquele instante.
test('conta de teste criada há pouco (outro teste rodando agora) NÃO é apagada como sobra', async () => {
  const agora = Date.parse('2026-12-07T08:40:00Z')
  const deAgora = { id: '44444444-4444-4444-8444-444444444444', email: 'teste-atlas-dono-aaa111@example.com', created_at: '2026-12-07T08:39:00Z', app_metadata: { atlas_teste: true } }
  const velha = { id: '55555555-5555-4555-8555-555555555555', email: 'teste-atlas-dono-bbb222@example.com', created_at: '2026-12-07T08:20:00Z', app_metadata: { atlas_teste: true } }
  const sb = supabaseFalso({ sobras: [deAgora, velha] })
  await criarContasDeTeste(['dono'], { ref: REF, token: 'tok', fetch: sb.fetch, agora: () => agora })
  assert.equal(sb.usuarios.has(deAgora.id), true, 'tem 1 minuto: é de um teste que está rodando')
  assert.equal(sb.usuarios.has(velha.id), false, 'tem 20 minutos: é sobra de teste que caiu')
})

test('dois testes ao mesmo tempo no mesmo banco: nenhum apaga a conta do outro, e no fim não sobra nenhuma', async () => {
  const sb = supabaseFalso()
  const [a, b] = await Promise.all([
    criarContasDeTeste(['dono'], { ref: REF, token: 'tok', fetch: sb.fetch }),
    criarContasDeTeste(['dono'], { ref: REF, token: 'tok', fetch: sb.fetch }),
  ])
  const c = await criarContasDeTeste(['dono'], { ref: REF, token: 'tok', fetch: sb.fetch })
  assert.equal(sb.usuarios.size, 3)
  assert.notEqual(a.contas.dono.email, b.contas.dono.email)
  await a.apagar(); await b.apagar(); await c.apagar()
  assert.equal(sb.usuarios.size, 0)
})
