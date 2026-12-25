// O servidor da obra, visto pela Ajuda (Luiz, 25/12/2026: "a AJUDA é o centro de informação do ATLAS com o usuário. Não pode
// falhar tanto assim"). No FIO a Ajuda disse "falta publicar" duas vezes, com o zapi-webhook publicado às 16h18 e sem receber
// nenhuma mensagem desde 20h47 da véspera. Ela não via nada disso e chutava.
//
// REGRA FIXA (código, não IA): antes de cada conversa sobre uma obra com banco no Supabase, o Atlas lê — com a chave do cofre,
// SÓ leitura, só api.supabase.com — as funções publicadas (versão e hora) e as chamadas das últimas 24 h (quantas, quantas com
// erro, último status, última hora). Vira um bloco de DADO no pedido da Ajuda. A chave nunca vai ao Claude da Ajuda.
//  - Sem conta do Supabase ligada ou sem banco conhecido: não manda nada.
//  - Falhou (Supabase fora, chave recusada): manda uma linha honesta ("não consegui ler"), para a Ajuda não tratar silêncio como
//    "nenhuma chamada".
//  - Guarda 60 s por obra: a conversa não refaz a pergunta a cada mensagem.
//
// COMO TESTAR: node --test app/adaptadores/servidor-da-obra.teste.cjs
'use strict'
const fs = require('node:fs')
const path = require('node:path')

const REF = /^[a-z0-9]{10,40}$/
const NOME = /^[a-z0-9][a-z0-9_-]{0,62}$/i

/** A ref do banco da obra: o registro do Colocar no ar (.atlas/no-ar.json) ou o link da CLI. Nunca lê .env. */
function refDaObra(dir) {
  try {
    const j = JSON.parse(fs.readFileSync(path.join(dir, '.atlas', 'no-ar.json'), 'utf8').slice(0, 200_000))
    if (j && typeof j.ref === 'string' && REF.test(j.ref)) return j.ref
  } catch { /* sem registro */ }
  try {
    const r = fs.readFileSync(path.join(dir, 'supabase', '.temp', 'project-ref'), 'utf8').trim()
    if (REF.test(r)) return r
  } catch { /* sem link da CLI */ }
  return null
}

const doisDig = (n) => String(n).padStart(2, '0')
/** "25/12 às 16h18", no horário de Brasília. */
function quando(ms) {
  if (!Number.isFinite(ms)) return null
  const p = Object.fromEntries(new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(ms)).map((x) => [x.type, x.value]))
  return `${p.day}/${p.month} às ${doisDig(p.hour)}h${p.minute}`
}
/** Hora do registro: texto UTC sem fuso ("2026-12-24T23:47:29.030000") ou microssegundos. */
function msDoRegistro(v) {
  if (typeof v === 'number' && Number.isFinite(v)) return v > 1e14 ? Math.round(v / 1000) : v > 1e11 ? v : v * 1000
  if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/.test(v)) {
    const iso = v.replace(' ', 'T').replace(/(\.\d{3})\d+/, '$1')
    const ms = Date.parse(/Z|[+-]\d{2}:?\d{2}$/.test(iso) ? iso : `${iso}Z`)
    return Number.isFinite(ms) ? ms : null
  }
  return null
}
const inteiro = (v) => { const n = Number(v); return Number.isInteger(n) && n >= 0 && n < 1e9 ? n : null }
const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`

/** O bloco de dado para a Ajuda. `chamadas` null = não deu para ler os registros (diferente de "nenhuma chamada"). */
function textoDoServidor({ funcoes, chamadas }) {
  const porNome = new Map()
  for (const c of Array.isArray(chamadas) ? chamadas : []) {
    const m = c && typeof c.caminho === 'string' ? /^\/functions\/v1\/([a-z0-9][a-z0-9_-]{0,62})/i.exec(c.caminho) : null
    if (m) porNome.set(m[1], c)
  }
  const linhas = ['Funções do servidor (Supabase da obra), conferidas agora:']
  const lista = (Array.isArray(funcoes) ? funcoes : []).filter((f) => f && NOME.test(String(f.slug || ''))).slice(0, 30)
  if (!lista.length) linhas.push('- Nenhuma função publicada no Supabase da obra.')
  for (const f of lista) {
    const v = inteiro(f.version)
    const pub = quando(Number(f.updated_at))
    let l = `- ${f.slug}:${v !== null ? ` versão ${v}` : ''}${pub ? `${v !== null ? ',' : ''} publicada em ${pub}` : ''}.`
    if (chamadas) {
      const c = porNome.get(f.slug)
      const n = c ? inteiro(c.chamadas) : 0
      if (!n) l += ' Nenhuma chamada nas últimas 24 h.'
      else {
        const e = inteiro(c.erros) ?? 0
        const st = /^\d{3}$/.test(String(c.ultimo_status)) ? String(c.ultimo_status) : null
        const ult = quando(msDoRegistro(c.ultima))
        l += ` Nas últimas 24 h: ${plural(n, 'chamada', 'chamadas')}, ${e ? `${e} com erro${st ? ` (a última deu ${st})` : ''}` : 'nenhuma com erro'}.${ult ? ` Última chamada: ${ult}.` : ''}`
      }
    }
    linhas.push(l)
  }
  if (!chamadas) linhas.push('Não consegui ler os registros de chamadas agora: não diga que uma função recebeu ou não recebeu chamadas.')
  return linhas.join('\n')
}

function criarServidorDaObra({ dirDe, token, funcoes, logs, agora = () => Date.now(), cacheMs = 60_000 }) {
  const cache = new Map() // pasta -> { ate, texto }
  return {
    /** Texto para a Ajuda, ou null quando a obra não tem banco no Supabase ou a conta não está ligada. Nunca lança. */
    async resumo(pasta) {
      let dir = null
      try { dir = dirDe(pasta) } catch { return null }
      const ref = dir ? refDaObra(dir) : null
      if (!ref) return null
      let chave = null
      try { chave = await token() } catch { chave = null }
      if (!chave) return null
      const c = cache.get(pasta)
      if (c && c.ref === ref && c.ate > agora()) return c.texto
      let texto
      try {
        const [fs_, lg] = await Promise.allSettled([funcoes(ref, chave), logs(ref, chave)])
        if (fs_.status === 'rejected') throw fs_.reason
        texto = textoDoServidor({ funcoes: fs_.value, chamadas: lg.status === 'fulfilled' ? lg.value : null })
      } catch (e) {
        const motivo = String((e && e.message) || 'falhou').replace(/[^a-z0-9-]/gi, '').slice(0, 40)
        texto = `Não consegui ler o servidor da obra agora (${motivo}). Não afirme se as funções estão publicadas ou recebendo chamadas.`
      }
      cache.set(pasta, { ref, ate: agora() + cacheMs, texto })
      if (cache.size > 50) cache.delete(cache.keys().next().value)
      return texto
    },
  }
}

module.exports = { criarServidorDaObra, textoDoServidor, refDaObra, quando, msDoRegistro }
