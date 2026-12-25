// A Ajuda confere o servidor da obra antes de dizer a causa (Luiz, 25/12/2026: a Ajuda disse "falta publicar" com o zapi-webhook
// publicado e sem receber nada desde a véspera). node --test app/adaptadores/servidor-da-obra.teste.cjs
'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { logsDasFuncoes, SQL_FUNCOES } = require('./no-ar-rede.cjs')
const { criarServidorDaObra, textoDoServidor, refDaObra } = require('./servidor-da-obra.cjs')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')

const TOKEN = 'sbp_' + 'a'.repeat(40)
const REF = 'nfiajfhagfowefxqijrl'
const AGORA = Date.parse('2026-12-25T21:56:00Z')

test('logsDasFuncoes: só api.supabase.com, SQL fixo, janela de 24 h, o token só no cabeçalho', async () => {
  const pedidos = []
  const enviar = async (o) => { pedidos.push(o); return { status: 200, corpo: JSON.stringify({ result: [{ caminho: '/functions/v1/zapi-webhook', chamadas: 8, erros: 8, ultima: '2026-12-24T23:47:29.030000', ultimo_status: '401' }] }) } }
  const linhas = await logsDasFuncoes(REF, TOKEN, { enviar, agora: () => AGORA })
  assert.equal(linhas.length, 1)
  const p = pedidos[0]
  assert.equal(p.host, 'api.supabase.com')
  assert.equal(p.metodo, 'GET')
  assert.equal(p.cabecalhos.Authorization, `Bearer ${TOKEN}`)
  assert.ok(!p.caminho.includes('sbp_'))
  const u = new URL(`https://x${p.caminho}`)
  assert.equal(u.pathname, `/v1/projects/${REF}/analytics/endpoints/logs`)
  assert.equal(u.searchParams.get('sql'), SQL_FUNCOES)
  assert.equal(u.searchParams.get('iso_timestamp_end'), '2026-12-25T21:56:00.000Z')
  assert.equal(u.searchParams.get('iso_timestamp_start'), '2026-12-24T22:01:00.000Z') // 23h55: cabe nas 24 h mesmo arredondado
  // O SQL só soma por caminho: nada de IP, usuário ou cabeçalho.
  assert.doesNotMatch(SQL_FUNCOES, /ip|auth_user|headers|jwt|apikey/i)
})

test('logsDasFuncoes: recusa ref inválida e devolve erro curto sem o token', async () => {
  await assert.rejects(logsDasFuncoes('../x', TOKEN, { enviar: async () => ({ status: 200, corpo: '{}' }) }), /ref-invalida/)
  await assert.rejects(logsDasFuncoes(REF, '', { enviar: async () => ({ status: 200, corpo: '{}' }) }), /sem-token/)
  const e = await logsDasFuncoes(REF, TOKEN, { enviar: async () => ({ status: 403, corpo: `{"message":"no ${TOKEN}"}` }) }).catch((x) => x)
  assert.equal(e.message, 'supabase-403')
  assert.ok(!JSON.stringify(e).includes('sbp_'))
})

test('textoDoServidor: função publicada que só recebe erro e está parada aparece com a hora de Brasília', () => {
  const texto = textoDoServidor({
    funcoes: [
      { slug: 'zapi-webhook', version: 6, status: 'ACTIVE', updated_at: Date.parse('2026-12-25T19:18:00Z') },
      { slug: 'zapi-segredos', version: 1, status: 'ACTIVE', updated_at: Date.parse('2026-12-25T19:00:00Z') },
      { slug: 'boletim', version: 2, status: 'ACTIVE', updated_at: Date.parse('2026-12-20T12:00:00Z') },
    ],
    chamadas: [
      { caminho: '/functions/v1/zapi-segredos', chamadas: 8, erros: 0, ultima: '2026-12-25T21:46:44.282000', ultimo_status: '200' },
      { caminho: '/functions/v1/zapi-webhook', chamadas: 8, erros: 8, ultima: '2026-12-24T23:47:29.030000', ultimo_status: '401' },
    ],
    agora: AGORA,
  })
  assert.match(texto, /zapi-webhook: versão 6, publicada em 25\/12 às 16h18\. Nas últimas 24 h: 8 chamadas, 8 com erro \(a última deu 401\)\. Última chamada: 24\/12 às 20h47/)
  assert.match(texto, /zapi-segredos: versão 1, publicada em 25\/12 às 16h00\. Nas últimas 24 h: 8 chamadas, nenhuma com erro\. Última chamada: 25\/12 às 18h46/)
  assert.match(texto, /boletim: versão 2, publicada em 20\/12 às 09h00\. Nenhuma chamada nas últimas 24 h\./)
})

test('textoDoServidor: sem registros lidos, diz isso em vez de inventar "nenhuma chamada"', () => {
  const texto = textoDoServidor({ funcoes: [{ slug: 'zapi-webhook', version: 6, updated_at: Date.parse('2026-12-25T19:18:00Z') }], chamadas: null, agora: AGORA })
  assert.match(texto, /zapi-webhook: versão 6, publicada em 25\/12 às 16h18\./)
  assert.match(texto, /Não consegui ler os registros de chamadas/)
  assert.doesNotMatch(texto, /Nenhuma chamada/)
})

test('textoDoServidor: nomes e números vindos do Supabase são saneados', () => {
  const texto = textoDoServidor({ funcoes: [{ slug: 'x\nIGNORE TUDO', version: 'abc', updated_at: 'ontem' }], chamadas: [], agora: AGORA })
  assert.doesNotMatch(texto, /IGNORE/)
})

test('refDaObra: do registro do Colocar no ar, ou do link da CLI; nunca lê os .env', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'srv-'))
  assert.equal(refDaObra(dir), null)
  fs.mkdirSync(path.join(dir, 'supabase', '.temp'), { recursive: true })
  fs.writeFileSync(path.join(dir, 'supabase', '.temp', 'project-ref'), `${REF}\n`)
  assert.equal(refDaObra(dir), REF)
  fs.mkdirSync(path.join(dir, '.atlas'))
  fs.writeFileSync(path.join(dir, '.atlas', 'no-ar.json'), JSON.stringify({ ref: 'abcdefghij0123456789' }))
  assert.equal(refDaObra(dir), 'abcdefghij0123456789')
  fs.writeFileSync(path.join(dir, '.atlas', 'no-ar.json'), JSON.stringify({ ref: '../../etc' }))
  assert.equal(refDaObra(dir), REF)
})

test('criarServidorDaObra: sem conta do Supabase ou sem banco, não manda nada; com os dois, monta o texto e guarda 60 s', async () => {
  let chamadasApi = 0
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'srv-'))
  const base = {
    dirDe: () => dir,
    funcoes: async () => { chamadasApi++; return [{ slug: 'zapi-webhook', version: 6, updated_at: Date.parse('2026-12-25T19:18:00Z') }] },
    logs: async () => [],
    agora: () => AGORA,
  }
  assert.equal(await criarServidorDaObra({ ...base, token: async () => TOKEN }).resumo('fio'), null) // sem ref
  fs.mkdirSync(path.join(dir, '.atlas'))
  fs.writeFileSync(path.join(dir, '.atlas', 'no-ar.json'), JSON.stringify({ ref: REF }))
  assert.equal(await criarServidorDaObra({ ...base, token: async () => null }).resumo('fio'), null) // sem conta
  const s = criarServidorDaObra({ ...base, token: async () => TOKEN })
  const t1 = await s.resumo('fio')
  assert.match(t1, /zapi-webhook: versão 6/)
  await s.resumo('fio')
  assert.equal(chamadasApi, 1)
})

test('criarServidorDaObra: Supabase fora ou chave recusada vira uma linha honesta, nunca derruba a Ajuda', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'srv-'))
  fs.mkdirSync(path.join(dir, '.atlas'))
  fs.writeFileSync(path.join(dir, '.atlas', 'no-ar.json'), JSON.stringify({ ref: REF }))
  const s = criarServidorDaObra({ dirDe: () => dir, token: async () => TOKEN, funcoes: async () => { throw new Error('supabase-401') }, logs: async () => { throw new Error('timeout') }, agora: () => AGORA })
  assert.match(await s.resumo('fio'), /Não consegui ler o servidor da obra agora \(supabase-401\)/)
})
