#!/usr/bin/env node
'use strict'
// Contas de teste da obra (Guilherme, 03/12/2026): para testar telas com login, o fiscal NÃO pede login ao cliente. Este módulo cria
// uma conta temporária por papel (master, gestor, funcionário...) no banco da obra, com o papel no app_metadata (só o servidor grava),
// e apaga tudo no fim. A senha só existe na memória do ao-vivo.cjs: nunca vai para arquivo, tela ou relatório.
// A chave secreta do banco é lida na hora (conta do Supabase ligada no Atlas) e só vai para https://<ref>.supabase.co.
const fs = require('node:fs')
const path = require('node:path')
const crypto = require('node:crypto')

const RE_REF = /^[a-z0-9]{10,40}$/
const RE_PAPEL = /^[a-z0-9_-]{1,20}$/i
const RE_EMAIL_TESTE = /^teste-atlas-[a-z0-9_-]{1,20}-[a-f0-9]{6}@example\.com$/i
const MAX_PAPEIS = 5

function refDaObra(raiz) {
  try {
    const j = JSON.parse(fs.readFileSync(path.join(raiz, '.atlas', 'no-ar.json'), 'utf8'))
    return j && typeof j.ref === 'string' && RE_REF.test(j.ref) ? j.ref : null
  } catch { return null }
}

function chaveSecreta(lista) {
  if (!Array.isArray(lista)) return null
  const ok = (x) => x && typeof x.api_key === 'string' && x.api_key.length > 10
  const k = lista.find((x) => ok(x) && x.type === 'secret') || lista.find((x) => ok(x) && x.name === 'service_role')
  return k ? k.api_key : null
}

// Sobra = conta de teste de um teste que CAIU. Conta nova é de um teste que está rodando agora (o qa e o fiscal rodam juntos, e o
// computador e o celular abrem juntos desde 07/12/2026): só apaga o que tem mais de 15 minutos (ou não tem data).
const IDADE_DA_SOBRA_MS = 15 * 60 * 1000
async function criarContasDeTeste(papeis, { ref, token, fetch = globalThis.fetch, agora = () => Date.now() } = {}) {
  const lista = [...new Set((papeis || []).map(String))]
  if (!lista.length || lista.some((p) => !RE_PAPEL.test(p))) throw new Error('Papel de conta de teste inválido: use só letras, números, - e _ (ex.: gestor).')
  if (lista.length > MAX_PAPEIS) throw new Error(`No máximo ${MAX_PAPEIS} papéis por teste.`)
  if (typeof ref !== 'string' || !RE_REF.test(ref)) throw new Error('A obra ainda não tem banco publicado (faça o Colocar no ar): sem banco, não há onde criar a conta de teste.')
  if (!token) throw new Error('A conta do Supabase não está ligada neste Atlas: não dá para criar a conta de teste agora.')

  const k = await fetch(`https://api.supabase.com/v1/projects/${ref}/api-keys?reveal=true`, { headers: { Authorization: `Bearer ${token}` } })
  const secreta = k.ok ? chaveSecreta(await k.json()) : null
  if (!secreta) throw new Error('Não consegui ler a chave do banco da obra no Supabase.')
  const auth = (metodo, rota, corpo) => fetch(`https://${ref}.supabase.co/auth/v1/admin/users${rota}`, {
    method: metodo,
    headers: { apikey: secreta, Authorization: `Bearer ${secreta}`, 'content-type': 'application/json' },
    body: corpo ? JSON.stringify(corpo) : undefined,
  })

  const avisos = []
  const apagarUm = async (id, email) => {
    try { const r = await auth('DELETE', `/${id}`); if (!r.ok) avisos.push(`Não consegui apagar a conta de teste ${email}.`) } catch { avisos.push(`Não consegui apagar a conta de teste ${email}.`) }
  }
  // Sobras de um teste que caiu no meio: só as que têm o e-mail E a marca do Atlas.
  try {
    const r = await auth('GET', '?page=1&per_page=200')
    const j = r.ok ? await r.json() : null
    const us = Array.isArray(j) ? j : (j && Array.isArray(j.users) ? j.users : [])
    const velha = (u) => { const t = Date.parse(u.created_at || ''); return !Number.isFinite(t) || agora() - t > IDADE_DA_SOBRA_MS }
    for (const u of us) if (u && RE_EMAIL_TESTE.test(u.email || '') && u.app_metadata && u.app_metadata.atlas_teste === true && velha(u)) await apagarUm(u.id, u.email)
  } catch { /* sem lista: segue */ }

  const contas = {}
  const criadas = []
  const apagar = async () => { for (const c of criadas.splice(0)) await apagarUm(c.id, c.email); return avisos.splice(0) }
  try {
    for (const papel of lista) {
      const email = `teste-atlas-${papel.toLowerCase()}-${crypto.randomBytes(3).toString('hex')}@example.com`
      const senha = `${crypto.randomBytes(18).toString('base64url')}Aa1!`
      const r = await auth('POST', '', {
        email, password: senha, email_confirm: true,
        app_metadata: { papel, role: papel, atlas_teste: true },
        user_metadata: { nome: `Teste Atlas (${papel})`, name: `Teste Atlas (${papel})` },
      })
      const u = r.ok ? await r.json() : null
      if (!u || typeof u.id !== 'string') throw new Error(`O banco da obra recusou criar a conta de teste "${papel}" (${r.status}).`)
      criadas.push({ id: u.id, email })
      contas[papel] = { email, senha }
    }
  } catch (e) { await apagar(); throw e }
  return { contas, apagar }
}

/**
 * As configurações PÚBLICAS do banco da obra (endereço e chave pública), nos nomes que a obra usa no .env.example, para MONTAR o
 * sistema neste computador e testar com o banco de verdade (ao-vivo --local). Só nome de tela (VITE_, NEXT_PUBLIC_, PUBLIC_,
 * EXPO_PUBLIC_); a chave secreta nunca entra aqui. Nada é gravado em arquivo: os valores vão só para o ambiente da montagem.
 * { env, motivo }: motivo = null | 'sem-banco' (a obra ainda não foi ao ar) | 'sem-conta' | 'sem-chave'.
 */
async function configuracoesPublicas(raiz, { token, fetch = globalThis.fetch } = {}) {
  const ref = refDaObra(raiz)
  if (!ref) return { env: {}, motivo: 'sem-banco' }
  let nomes = []
  try {
    nomes = fs.readFileSync(path.join(raiz, '.env.example'), 'utf8').split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith('#')).map((l) => l.split('=')[0].trim())
      .filter((n) => /^(VITE_|NEXT_PUBLIC_|PUBLIC_|EXPO_PUBLIC_)[A-Z0-9_]{1,70}$/.test(n))
  } catch { nomes = [] }
  const env = {}
  for (const n of nomes.filter((x) => /SUPABASE_URL$/.test(x))) env[n] = `https://${ref}.supabase.co`
  const daChave = nomes.filter((x) => /SUPABASE_(ANON|PUBLISHABLE)(_KEY)?$/.test(x))
  if (!token) return { env, motivo: 'sem-conta' }
  let publica = null
  try {
    const k = await fetch(`https://api.supabase.com/v1/projects/${ref}/api-keys`, { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(15000) })
    const lista = k && k.ok ? await k.json() : null
    const ok = (x) => x && typeof x.api_key === 'string' && x.api_key.length > 20
    const achada = Array.isArray(lista) ? (lista.find((x) => ok(x) && x.type === 'publishable') || lista.find((x) => ok(x) && x.name === 'anon')) : null
    publica = achada ? achada.api_key : null
  } catch { publica = null }
  if (!publica) return { env, motivo: 'sem-chave' }
  for (const n of daChave) env[n] = publica
  return { env, motivo: null }
}

module.exports = { criarContasDeTeste, refDaObra, configuracoesPublicas, RE_EMAIL_TESTE }
