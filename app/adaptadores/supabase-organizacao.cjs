'use strict'
// O banco do Supabase nasce dentro de uma "organização". Conta nova do Supabase pode não ter nenhuma: o Atlas cria uma grátis
// ("Atlas") na conta do próprio cliente, pela chave que ele ligou, em vez de mandar a pessoa ao site (Luiz, 21/12/2026 14h10).
// Sem permissão para criar: trava supabase-sem-organizacao (a explicação diz o passo a passo).

/** Primeira organização da conta, ou uma criada agora. Devolve { slug, criada }. */
async function garantirOrganizacao(apiSupabase, token) {
  const orgs = await apiSupabase('GET', '/v1/organizations', null, token)
  const org = Array.isArray(orgs) ? orgs.find((o) => o && typeof o.slug === 'string') || orgs.find((o) => o && typeof o.id === 'string') : null
  if (org) return { slug: org.slug || org.id, criada: false }
  let nova = null
  try { nova = await apiSupabase('POST', '/v1/organizations', { name: 'Atlas' }, token) } catch { nova = null }
  const slug = nova && (typeof nova.slug === 'string' ? nova.slug : typeof nova.id === 'string' ? nova.id : null)
  if (!slug || !/^[\w-]+$/.test(slug)) throw new Error('supabase-sem-organizacao')
  return { slug, criada: true }
}

module.exports = { garantirOrganizacao }
