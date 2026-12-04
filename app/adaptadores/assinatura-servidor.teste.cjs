// node --test app/adaptadores/assinatura-servidor.teste.cjs
// Contra pirataria (Luiz, 04/12/2026, "quero que faça as 3"): o Atlas só aceita "licença em dia" com a assinatura do servidor de verdade.
'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const crypto = require('node:crypto')
const { confere, chaveValida, payload } = require('./assinatura-servidor.cjs')
const { criarLicenca } = require('./licenca.cjs')
const { criarKit } = require('./kit.cjs')

const par = crypto.generateKeyPairSync('ed25519')
const CHAVE = Buffer.from(par.publicKey.export({ format: 'jwk' }).x, 'base64url').toString('base64')
const HASH = 'a'.repeat(64)
const AGORA = new Date('2026-12-04T12:00:00Z')
const assinar = (r, hash = HASH, chave = par.privateKey) => ({ ...r, assinatura: crypto.sign(null, Buffer.from(payload(r, hash)), chave).toString('base64url') })
const OK = () => assinar({ pode_construir: true, motivo: 'ok', licenca_id: 'l1', valido_ate: '2026-12-04T12:30:00.000Z' })

test('resposta assinada pelo servidor de verdade confere', () => {
  assert.equal(chaveValida(CHAVE), true)
  assert.equal(confere({ chave: CHAVE, resposta: OK(), hash: HASH, agora: AGORA }), true)
})

test('servidor falso: sem assinatura, assinatura inventada ou feita com outra chave não confere', () => {
  const outra = crypto.generateKeyPairSync('ed25519').privateKey
  const r = { pode_construir: true, motivo: 'ok', licenca_id: 'l1', valido_ate: '2026-12-04T12:30:00.000Z' }
  for (const resposta of [r, { ...r, assinatura: '' }, { ...r, assinatura: 'AAAA' }, { ...r, assinatura: 'x'.repeat(86) }, assinar(r, HASH, outra), null, 'ok']) {
    assert.equal(confere({ chave: CHAVE, resposta, hash: HASH, agora: AGORA }), false)
  }
})

test('resposta de verdade adulterada ou reaproveitada não confere', () => {
  const boa = OK()
  // "negado" virado em "ok", outro computador, prazo esticado
  const negada = assinar({ pode_construir: false, motivo: 'licenca_cancelada', licenca_id: 'l1', valido_ate: '2026-12-04T12:30:00.000Z' })
  assert.equal(confere({ chave: CHAVE, resposta: { ...negada, pode_construir: true, motivo: 'ok' }, hash: HASH, agora: AGORA }), false)
  assert.equal(confere({ chave: CHAVE, resposta: boa, hash: 'b'.repeat(64), agora: AGORA }), false)
  assert.equal(confere({ chave: CHAVE, resposta: { ...boa, valido_ate: '2099-01-01T00:00:00.000Z' }, hash: HASH, agora: AGORA }), false)
  // resposta boa guardada e usada dias depois (licença já cancelada)
  assert.equal(confere({ chave: CHAVE, resposta: boa, hash: HASH, agora: new Date('2026-12-08T12:00:00Z') }), false)
  // relógio do computador errado em algumas horas não derruba cliente em dia
  assert.equal(confere({ chave: CHAVE, resposta: boa, hash: HASH, agora: new Date('2026-12-04T20:00:00Z') }), true)
})

test('chave estragada nunca confere (e não derruba o Atlas)', () => {
  for (const chave of [null, '', 'abc', 'A'.repeat(43), 42]) {
    assert.equal(chaveValida(chave), false)
    assert.equal(confere({ chave, resposta: OK(), hash: HASH, agora: AGORA }), false)
  }
})

const cofre = { ler: async () => JSON.stringify({ token: 'tok', email: 'a@b.com' }) }
const servidor = (resposta) => async () => ({ ok: true, status: 200, text: async () => JSON.stringify(resposta) })

test('licença: com a chave embutida, só libera resposta assinada', async () => {
  const base = { cofre, hashComputador: async () => HASH, api: 'https://api.atlas.test', agora: () => AGORA, esperar: async () => {} }
  assert.deepEqual(await criarLicenca({ ...base, chave: CHAVE, buscar: servidor(OK()) }).verificar(), { ok: true })
  const falsa = { pode_construir: true, motivo: 'ok', licenca_id: 'l1', valido_ate: '2026-12-04T12:30:00.000Z', assinatura: 'AAAA' }
  assert.deepEqual(await criarLicenca({ ...base, chave: CHAVE, buscar: servidor(falsa) }).verificar(), { ok: false, motivo: 'negado' })
})

test('licença: Atlas instalado sem chave embutida nega (falha fechada); no desenvolvimento, segue como antes', async () => {
  const base = { cofre, hashComputador: async () => HASH, api: 'https://api.atlas.test', agora: () => AGORA, esperar: async () => {}, buscar: servidor({ pode_construir: true, motivo: 'ok' }) }
  assert.deepEqual(await criarLicenca({ ...base, chave: null, exigirAssinatura: true }).verificar(), { ok: false, motivo: 'negado' })
  assert.deepEqual(await criarLicenca({ ...base, chave: null, exigirAssinatura: false }).verificar(), { ok: true })
})

test('kit: quando há conferência de licença, licença negada não chega nem a pedir o kit', async () => {
  const pedidos = []
  const kit = criarKit({ dadosApp: require('node:os').tmpdir(), cofre, hashComputador: async () => HASH, api: 'https://api.atlas.test', buscar: async (u) => { pedidos.push(u); return { ok: false, status: 403, text: async () => '{}' } }, esperar: async () => {}, licencaEmDia: async () => false })
  const r = await kit.entregar('obra-1')
  assert.equal(r.ok, false)
  assert.match(r.mensagem, /licença/)
  assert.deepEqual(pedidos, [])
})
