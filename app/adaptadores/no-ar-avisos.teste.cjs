// Avisos no celular no "Colocar no ar" (29/11/2026). node --test app/adaptadores/no-ar-avisos.teste.cjs
'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { criarNoAr } = require('./no-ar.cjs')

function obra(avisos = true) {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'noar-avisos-'))
  const cwd = path.join(raiz, 'agenda')
  fs.mkdirSync(path.join(cwd, 'supabase', 'migrations'), { recursive: true })
  fs.writeFileSync(path.join(cwd, '.env.example'), 'VITE_SUPABASE_URL=\nVITE_SUPABASE_ANON_KEY=\nVITE_VAPID_PUBLIC_KEY=\n')
  if (avisos) { fs.mkdirSync(path.join(cwd, 'supabase', 'functions', 'avisos-enviar'), { recursive: true }); fs.writeFileSync(path.join(cwd, 'supabase', 'functions', 'avisos-enviar', 'index.ts'), '//') }
  return { raiz, cwd }
}
function deps(over = {}) {
  const chamadas = { vercel: [], preparar: [] }
  const m = new Map([['contas/supabase', 'sbp_' + 'a'.repeat(40)]])
  const d = {
    cofre: { ler: async (k) => m.get(k) ?? null, guardar: async (k, v) => { m.set(k, v) } },
    vercel: async (args, o) => { chamadas.vercel.push({ args, entrada: o.entrada }); return { codigo: 0, saida: '' } },
    supabase: async () => ({ codigo: 0, saida: '' }),
    git: async () => ({ codigo: 0, saida: 'https://github.com/ze/agenda.git\n' }),
    apiSupabase: async (mt, c) => {
      if (c === '/v1/organizations') return [{ id: 'x', slug: 'ze' }]
      if (mt === 'POST' && c === '/v1/projects') return { id: 'abcdefghijklmnopqrst' }
      if (c === '/v1/projects/abcdefghijklmnopqrst') return { status: 'ACTIVE_HEALTHY' }
      if (c.includes('/api-keys')) return [{ name: 'anon', api_key: 'A'.repeat(40) }]
      return []
    },
    sondar: async () => (!chamadas.vercel.some((v) => v.args[0] === 'deploy') ? { status: 404, cabecalhos: { 'x-vercel-error': 'DEPLOYMENT_NOT_FOUND' }, corpo: '' } : { status: 200, cabecalhos: {}, corpo: '<html></html>' }),
    perguntar: async () => '{"laudo":"aprovado","bloqueia":[]}',
    corrigir: async () => {}, esperar: async () => {},
    avisos: { preparar: async (pasta, ref) => { chamadas.preparar.push({ pasta, ref }); return { publica: 'B' + 'p'.repeat(86) } } },
    ...over,
  }
  return { d, chamadas }
}

test('obra com avisos: prepara as chaves e o relógio no Supabase e grava a chave pública no sistema pela entrada', async () => {
  const { raiz } = obra()
  const { d, chamadas } = deps()
  const n = criarNoAr({ raiz, ...d })
  await n.iniciar('agenda', 'agenda-ze')
  await n._esperar('agenda')
  const e = n.estado('agenda')
  assert.equal(e.fase, 'noar', JSON.stringify(e.erro))
  assert.deepEqual(chamadas.preparar, [{ pasta: 'agenda', ref: 'abcdefghijklmnopqrst' }])
  const env = chamadas.vercel.find((v) => v.args[0] === 'env' && v.args[2] === 'VITE_VAPID_PUBLIC_KEY')
  assert.equal(env.entrada, 'B' + 'p'.repeat(86))
  assert.ok(!JSON.stringify(chamadas.vercel.map((v) => v.args)).includes('ppppp'))
})

test('obra sem avisos: nada de chaves', async () => {
  const { raiz } = obra(false)
  const { d, chamadas } = deps()
  const n = criarNoAr({ raiz, ...d })
  await n.iniciar('agenda', 'agenda-ze')
  await n._esperar('agenda')
  assert.equal(chamadas.preparar.length, 0)
  assert.ok(!chamadas.vercel.some((v) => v.args[2] === 'VITE_VAPID_PUBLIC_KEY'))
})

test('os avisos não ficaram prontos: o sistema vai ao ar assim mesmo, com um aviso (nada trava)', async () => {
  const { raiz } = obra()
  const { d } = deps({ avisos: { preparar: async () => { throw new Error('supabase-500') } } })
  const n = criarNoAr({ raiz, ...d })
  await n.iniciar('agenda', 'agenda-ze')
  await n._esperar('agenda')
  const e = n.estado('agenda')
  assert.equal(e.fase, 'noar')
  assert.ok(e.avisos.some((a) => /avisos no celular não ficaram prontos/.test(a)))
})
