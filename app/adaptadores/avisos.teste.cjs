// Avisos no celular (aprovado pelo Luiz em 29/11/2026, quadros Avisos*): grátis, sem conta nova. node --test app/adaptadores/avisos.teste.cjs
'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const crypto = require('node:crypto')
const { criarAvisos, gerarChavesVapid, obraTemAvisos, SQL_RESUMO, chaveVapid } = require('./avisos.cjs')

const REF = 'abcdefghijklmnopqrst'
function obra({ avisos = true, ref = REF } = {}) {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'avisos-'))
  const cwd = path.join(raiz, 'agenda')
  fs.mkdirSync(path.join(cwd, '.atlas'), { recursive: true })
  if (ref) fs.writeFileSync(path.join(cwd, '.atlas', 'no-ar.json'), JSON.stringify({ versao: 1, nome: 'agenda-ze', ref, endereco: 'https://agenda-ze.vercel.app' }))
  if (avisos) { fs.mkdirSync(path.join(cwd, 'supabase', 'functions', 'avisos-enviar'), { recursive: true }); fs.writeFileSync(path.join(cwd, 'supabase', 'functions', 'avisos-enviar', 'index.ts'), '// robô dos avisos') }
  return { raiz, cwd }
}
const cofreMem = (inicial = {}) => { const m = new Map(Object.entries(inicial)); return { ler: async (k) => m.get(k) ?? null, guardar: async (k, v) => { m.set(k, v) }, _m: m } }

function montar(over = {}) {
  const chamadas = { api: [], funcao: [] }
  const o = obra(over.obra)
  const cofre = over.cofre || cofreMem({ 'contas/supabase': 'sbp_' + 'a'.repeat(40) })
  const av = criarAvisos({
    raiz: o.raiz, cofre,
    apiSupabase: async (m, c, corpo) => { chamadas.api.push({ m, c, corpo }); return over.api ? over.api(m, c, corpo) : [] },
    chamarFuncao: async (ref, nome, corpo, token) => { chamadas.funcao.push({ ref, nome, corpo, token }); return over.funcao ? over.funcao() : { enviados: 1 } },
  })
  return { av, chamadas, cofre, ...o }
}

test('chaves VAPID: par P-256 de verdade (pública de 65 bytes que começa com 4, privada de 32), em base64url', () => {
  const { publica, privada } = gerarChavesVapid()
  const pub = Buffer.from(publica, 'base64url')
  assert.equal(pub.length, 65)
  assert.equal(pub[0], 4)
  assert.equal(Buffer.from(privada, 'base64url').length, 32)
  // a privada assina e a pública confere (o par é o mesmo)
  const jwk = { kty: 'EC', crv: 'P-256', d: privada, x: pub.subarray(1, 33).toString('base64url'), y: pub.subarray(33).toString('base64url') }
  const chave = crypto.createPrivateKey({ key: jwk, format: 'jwk' })
  const ass = crypto.sign('sha256', Buffer.from('oi'), chave)
  assert.ok(crypto.verify('sha256', Buffer.from('oi'), crypto.createPublicKey({ key: { kty: 'EC', crv: 'P-256', x: jwk.x, y: jwk.y }, format: 'jwk' }), ass))
})

test('obraTemAvisos: só a obra com a função avisos-enviar', () => {
  assert.equal(obraTemAvisos(obra().cwd), true)
  assert.equal(obraTemAvisos(obra({ avisos: false }).cwd), false)
})

test('preparar na publicação: chaves no cofre (as mesmas a cada publicação), segredos no Supabase do cliente e o relógio de 15 em 15 min', async () => {
  const { av, chamadas, cofre, raiz } = montar()
  const r1 = await av.preparar('agenda', REF, 'sbp_' + 'a'.repeat(40))
  assert.equal(Buffer.from(r1.publica, 'base64url').length, 65)
  const guardado = JSON.parse(cofre._m.get(chaveVapid('agenda')))
  assert.equal(guardado.publica, r1.publica)
  const seg = chamadas.api.find((c) => c.c === `/v1/projects/${REF}/secrets`)
  assert.equal(seg.m, 'POST')
  assert.deepEqual(seg.corpo.map((s) => s.name).sort(), ['AVISOS_CRON_TOKEN', 'VAPID_PRIVATE_KEY', 'VAPID_PUBLIC_KEY', 'VAPID_SUBJECT'])
  const sql = chamadas.api.filter((c) => c.c.endsWith('/database/query')).map((c) => c.corpo.query).join('\n')
  assert.match(sql, /cron\.schedule\('atlas-avisos', '\*\/15 \* \* \* \*'/)
  assert.match(sql, new RegExp(`https://${REF}\\.supabase\\.co/functions/v1/avisos-enviar`))
  // de novo: as mesmas chaves (inscrições antigas continuam valendo)
  const r2 = await av.preparar('agenda', REF, 'sbp_' + 'a'.repeat(40))
  assert.equal(r2.publica, r1.publica)
  // a chave privada nunca vai para arquivo da obra
  const tudo = fs.readdirSync(raiz, { recursive: true }).map((f) => { try { return fs.readFileSync(path.join(raiz, String(f)), 'utf8') } catch { return '' } }).join('')
  assert.ok(!tudo.includes(guardado.privada))
})

test('resumo: lê do banco do cliente pela API de gestão e devolve limpo', async () => {
  const linha = { r: { tipos: [{ id: 'lembrete', nome: 'Lembrete do horário', quando: 'Às 18h do dia anterior', ligado: true }, { id: 'x;drop', nome: 'mal', quando: '', ligado: true }], aceitaram: 32, pararam: 4, iphone: 5, hoje: 9, falhas: 0 } }
  const { av, chamadas } = montar({ api: () => [linha] })
  const r = await av.resumo('agenda')
  assert.equal(chamadas.api[0].corpo.query, SQL_RESUMO)
  assert.deepEqual(r, { ativo: true, tipos: [{ id: 'lembrete', nome: 'Lembrete do horário', quando: 'Às 18h do dia anterior', ligado: true }], aceitaram: 32, pararam: 4, iphone: 5, hoje: 9, falhas: 0 })
})

test('resumo: obra sem avisos ou ainda não publicada diz isso, sem perguntar ao banco', async () => {
  const a = montar({ obra: { avisos: false } })
  assert.deepEqual(await a.av.resumo('agenda'), { ativo: false, motivo: 'sem-avisos' })
  const b = montar({ obra: { ref: null } })
  assert.deepEqual(await b.av.resumo('agenda'), { ativo: false, motivo: 'nao-publicada' })
  assert.equal(a.chamadas.api.length + b.chamadas.api.length, 0)
})

test('ligar e desligar um aviso: só id válido, valor booleano no SQL', async () => {
  const { av, chamadas } = montar()
  await av.ligar('agenda', 'lembrete', false)
  assert.equal(chamadas.api[0].corpo.query, "update public.avisos_tipos set ligado = false where id = 'lembrete'")
  await assert.rejects(av.ligar('agenda', "x' or '1'='1", true), /aviso-invalido/)
})

test('teste: chama a função do cliente com o token do relógio; sem celular do dono inscrito, diz isso', async () => {
  const { av, chamadas } = montar()
  await av.preparar('agenda', REF, 'sbp_' + 'a'.repeat(40))
  assert.deepEqual(await av.teste('agenda'), { enviados: 1 })
  const f = chamadas.funcao[0]
  assert.equal(f.ref, REF)
  assert.equal(f.nome, 'avisos-enviar')
  assert.deepEqual(f.corpo, { teste: true })
  assert.match(f.token, /^[A-Za-z0-9_-]{40,}$/)
  const sem = montar({ funcao: () => ({ enviados: 0 }) })
  await sem.av.preparar('agenda', REF, 'sbp_' + 'a'.repeat(40))
  assert.deepEqual(await sem.av.teste('agenda'), { enviados: 0 })
})
