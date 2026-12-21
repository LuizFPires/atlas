'use strict'
// Luiz (21/12/2026 14h10): o João ligou o Supabase e o "colocar no ar" parou em "sua conta ainda não tem uma organização".
// Ligar a conta tem que resolver tudo: sem organização, o Atlas cria uma grátis na conta do cliente.
const test = require('node:test')
const assert = require('node:assert/strict')
const { garantirOrganizacao } = require('./supabase-organizacao.cjs')

test('com organização, usa a primeira e não cria nada', async () => {
  const vistos = []
  const api = async (m, c, corpo) => { vistos.push([m, c, corpo]); return [{ id: 'x', slug: 'ana-org' }] }
  assert.deepEqual(await garantirOrganizacao(api, 'sbp_t'), { slug: 'ana-org', criada: false })
  assert.deepEqual(vistos.map((v) => v[0]), ['GET'])
})

test('sem organização, cria uma chamada "Atlas" na conta do próprio cliente', async () => {
  const vistos = []
  const api = async (m, c, corpo, token) => { vistos.push([m, c, corpo, token]); return m === 'GET' ? [] : { id: 'y', slug: 'atlas-abc', name: 'Atlas' } }
  assert.deepEqual(await garantirOrganizacao(api, 'sbp_t'), { slug: 'atlas-abc', criada: true })
  assert.deepEqual(vistos[1], ['POST', '/v1/organizations', { name: 'Atlas' }, 'sbp_t'])
})

test('se o Supabase não deixar criar, devolve a trava supabase-sem-organizacao', async () => {
  const api = async (m) => { if (m === 'GET') return []; throw new Error('supabase-403') }
  await assert.rejects(garantirOrganizacao(api, 'sbp_t'), /supabase-sem-organizacao/)
  const semSlug = async (m) => (m === 'GET' ? [] : {})
  await assert.rejects(garantirOrganizacao(semSlug, 'sbp_t'), /supabase-sem-organizacao/)
})
