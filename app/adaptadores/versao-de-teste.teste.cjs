// "Ver como ficou" (Luiz, 26/12/2026 06h36, FIO): abriu "O sistema ainda não está ligado ao banco." A obra monta o dist sem as
// configurações públicas do banco. Agora o Atlas monta a versão de teste com elas antes de abrir. node --test app/adaptadores/versao-de-teste.teste.cjs
'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { criarVersaoDeTeste } = require('./versao-de-teste.cjs')

const REF = 'nfiajfhagfowefxqijrl'
const PUBLICA = 'sb_publishable_' + 'x'.repeat(24)

function montar({ ref = REF, token = 'sbp_t', amostra = false, build = true, saida = 0, configurar, pecas = true } = {}) {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'vteste-'))
  const dir = path.join(raiz, 'fio')
  fs.mkdirSync(path.join(dir, 'src', 'lib'), { recursive: true })
  fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ scripts: build ? { build: 'vite build' } : {} }))
  fs.writeFileSync(path.join(dir, 'src', 'App.tsx'), 'v1')
  if (pecas) fs.mkdirSync(path.join(dir, 'node_modules'))
  if (amostra) { fs.writeFileSync(path.join(dir, 'src', 'lib', 'amostra.ts'), ''); fs.writeFileSync(path.join(dir, 'src', 'lib', 'supabase.ts'), "import.meta.env.VITE_ATLAS_AMOSTRA === '1'") }
  const ev = { montagens: [], abertas: 0, tokens: [] }
  const v = criarVersaoDeTeste({
    raiz, token: async () => token,
    servir: { abrir: async () => { ev.abertas++; return 'http://127.0.0.1:5000/' } },
    configurar: configurar || (async (_d, o) => { ev.tokens.push(o.token); return !ref ? { env: {}, motivo: 'sem-banco' } : !o.token ? { env: {}, motivo: 'sem-conta' } : { env: { VITE_SUPABASE_URL: `https://${ref}.supabase.co`, VITE_SUPABASE_ANON_KEY: PUBLICA }, motivo: null } }),
    impressao: () => fs.readFileSync(path.join(dir, 'src', 'App.tsx'), 'utf8'),
    rodarBuild: async (d, env) => { ev.montagens.push(env); if (saida !== 0) return saida; fs.mkdirSync(path.join(d, 'dist'), { recursive: true }); fs.writeFileSync(path.join(d, 'dist', 'index.html'), `<html>${ev.montagens.length}</html>`); return 0 },
  })
  return { v, ev, dir }
}

test('obra com banco: monta com o endereço e a chave PÚBLICA do banco e só então abre', async () => {
  const { v, ev } = montar()
  assert.equal(await v.abrir('fio'), 'http://127.0.0.1:5000/')
  assert.deepEqual(ev.montagens, [{ VITE_SUPABASE_URL: `https://${REF}.supabase.co`, VITE_SUPABASE_ANON_KEY: PUBLICA }])
})

test('nada mudou: não monta de novo; o código mudou, ou a obra remontou o dist sem o banco: monta', async () => {
  const { v, ev, dir } = montar()
  await v.abrir('fio'); await v.abrir('fio')
  assert.equal(ev.montagens.length, 1)
  fs.writeFileSync(path.join(dir, 'src', 'App.tsx'), 'v2')
  await v.abrir('fio')
  assert.equal(ev.montagens.length, 2)
  fs.writeFileSync(path.join(dir, 'dist', 'index.html'), '<html>montado pela linha, sem o banco</html>')
  await v.abrir('fio')
  assert.equal(ev.montagens.length, 3)
})

test('dois toques ao mesmo tempo: uma montagem só', async () => {
  const { v, ev } = montar()
  await Promise.all([v.abrir('fio'), v.abrir('fio')])
  assert.equal(ev.montagens.length, 1)
})

test('obra que ainda não foi ao ar: com os registros de exemplo, abre com eles; sem eles, monta sem banco', async () => {
  const a = montar({ ref: null, amostra: true })
  await a.v.abrir('fio')
  assert.deepEqual(a.ev.montagens, [{ VITE_ATLAS_AMOSTRA: '1' }])
  const b = montar({ ref: null })
  await b.v.abrir('fio')
  assert.deepEqual(b.ev.montagens, [{}])
})

test('banco existe mas não deu para ler a configuração: diz o motivo e não abre a tela quebrada', async () => {
  const semConta = montar({ token: null })
  await assert.rejects(semConta.v.abrir('fio'), /^Error: teste-sem-conta$/)
  assert.equal(semConta.ev.abertas, 0)
  const semChave = montar({ configurar: async () => ({ env: {}, motivo: 'sem-chave' }) })
  await assert.rejects(semChave.v.abrir('fio'), /^Error: teste-sem-banco$/)
  assert.equal(semChave.ev.montagens.length, 0)
})

test('a montagem falhou: erro claro, sem abrir versão velha', async () => {
  const { v, ev } = montar({ saida: 1 })
  await assert.rejects(v.abrir('fio'), /^Error: teste-nao-montou$/)
  assert.equal(ev.abertas, 0)
})

test('sistema sem comando de montar (página pronta): só abre', async () => {
  const { v, ev } = montar({ build: false })
  await v.abrir('fio')
  assert.equal(ev.montagens.length, 0)
  assert.equal(ev.abertas, 1)
})

test('obra que ainda não montou nada: não monta (quem responde "sem-teste" é o servidor local)', async () => {
  const { v, ev } = montar({ pecas: false })
  await v.abrir('fio')
  assert.equal(ev.montagens.length, 0)
})

test('de ponta a ponta: o kit de verdade lê o banco da obra, o "npm run build" roda e a página servida sai ligada ao banco', async () => {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'vteste-'))
  const dir = path.join(raiz, 'fio')
  fs.mkdirSync(path.join(dir, '.atlas'), { recursive: true }); fs.mkdirSync(path.join(dir, 'node_modules'))
  fs.writeFileSync(path.join(dir, '.atlas', 'no-ar.json'), JSON.stringify({ ref: REF }))
  fs.writeFileSync(path.join(dir, '.env.example'), 'VITE_SUPABASE_URL=\nVITE_SUPABASE_ANON_KEY=\nZAPI_TOKEN=\n')
  fs.writeFileSync(path.join(dir, 'montar.cjs'), "const f=require('fs');f.mkdirSync('dist',{recursive:true});f.writeFileSync('dist/index.html','banco='+process.env.VITE_SUPABASE_URL+' chave='+process.env.VITE_SUPABASE_ANON_KEY)")
  fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ scripts: { build: 'node montar.cjs' } }))
  const servir = require('./servir-dist.cjs').criarServirDist({ raiz })
  const real = globalThis.fetch
  globalThis.fetch = async (u, o) => (String(u).includes('api.supabase.com') ? { ok: true, json: async () => [{ type: 'secret', name: 'x', api_key: 'sb_secret_' + 'y'.repeat(24) }, { type: 'publishable', api_key: PUBLICA }] } : real(u, o))
  try {
    const url = await criarVersaoDeTeste({ raiz, kitDir: path.join(__dirname, '..', '..', '.claude'), token: async () => 'sbp_t', servir }).abrir('fio')
    const html = await (await real(url)).text()
    assert.equal(html, `banco=https://${REF}.supabase.co chave=${PUBLICA}`)
  } finally { globalThis.fetch = real; servir.encerrar() }
})
