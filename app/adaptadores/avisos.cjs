// Avisos no celular para os clientes do cliente (aprovado pelo Luiz em 29/11/2026, quadros AvisosPedir, AvisosCliente e
// AvisosUsar): grátis e sem conta nova. A obra (feita pela linha, skill notificacoes) traz a função supabase/functions/
// avisos-enviar e as tabelas avisos_*; o Atlas cuida do que a linha não pode ver:
//  - CHAVES (VAPID, padrão Web Push): geradas aqui uma vez por obra e guardadas no COFRE deste computador, nunca em arquivo.
//    A pública vai para o sistema (VITE_VAPID_PUBLIC_KEY, pela entrada da Vercel); a privada só para os segredos da função no
//    Supabase do cliente. Sempre as mesmas: trocar a chave apagaria as inscrições de quem já aceitou.
//  - RELÓGIO: pg_cron do próprio Supabase chama a função de 15 em 15 minutos com um token só dela (AVISOS_CRON_TOKEN), que
//    só serve para disparar os avisos. O horário calmo (21h às 8h) e o "só quem aceitou" ficam na função (regras da skill).
//  - PAINEL DO DONO: resumo, ligar/desligar cada aviso e "mandar um teste para o meu celular", pela API de gestão (HTTPS).
// COMO TESTAR: node --test app/adaptadores/avisos.teste.cjs
'use strict'
const fs = require('node:fs')
const path = require('node:path')
const crypto = require('node:crypto')
const { caminhoSeguro } = require('../seguro.cjs')
const { pastaDaObra, lerJson } = require('./obra-fs.cjs')

const CHAVE_SUPABASE = 'contas/supabase'
const FUNCAO = 'avisos-enviar'
const ID_AVISO = /^[a-z0-9][a-z0-9_-]{0,40}$/
const REF = /^[a-z0-9]{10,40}$/
const hashDe = (pasta) => crypto.createHash('sha256').update(String(pasta)).digest('hex').slice(0, 16)
const chaveVapid = (pasta) => `avisos/${hashDe(pasta)}/vapid`

/** Par de chaves Web Push (P-256): pública crua de 65 bytes e privada de 32, em base64url. */
function gerarChavesVapid() {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' })
  const jwk = privateKey.export({ format: 'jwk' })
  const publica = Buffer.concat([Buffer.from([4]), Buffer.from(jwk.x, 'base64url'), Buffer.from(jwk.y, 'base64url')]).toString('base64url')
  void publicKey
  return { publica, privada: jwk.d }
}
const vapidValido = (v) => v && typeof v.publica === 'string' && Buffer.from(v.publica, 'base64url').length === 65 && typeof v.privada === 'string' && Buffer.from(v.privada, 'base64url').length === 32 && typeof v.cron === 'string' && /^[A-Za-z0-9_-]{40,}$/.test(v.cron)

/** A obra tem avisos no celular? (a linha criou a função dos avisos). */
const obraTemAvisos = (cwd) => fs.existsSync(path.join(cwd, 'supabase', 'functions', FUNCAO, 'index.ts'))

// Só números e textos que o Atlas mostra; o fuso é o de Brasília (o "hoje" do dono).
const SQL_RESUMO = `select json_build_object(
  'tipos', (select coalesce(json_agg(json_build_object('id', id, 'nome', nome, 'quando', quando, 'ligado', ligado) order by id), '[]'::json) from public.avisos_tipos),
  'aceitaram', (select count(*) from public.avisos_inscricoes where ativo),
  'pararam', (select count(*) from public.avisos_inscricoes where not ativo),
  'iphone', (select count(*) from public.avisos_iphone),
  'hoje', (select count(*) from public.avisos_envios where ok and enviado_em >= (date_trunc('day', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo')),
  'falhas', (select count(*) from public.avisos_envios where not ok and enviado_em >= (date_trunc('day', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo'))
) as r`

const inteiro = (v) => (Number.isFinite(Number(v)) && Number(v) >= 0 ? Math.min(1e7, Math.floor(Number(v))) : 0)
const texto = (v, n) => String(v ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n)

/** deps: { raiz, cofre, apiSupabase(m, caminho, corpo, token), chamarFuncao(ref, nome, corpo, token) → JSON } */
function criarAvisos({ raiz, cofre, apiSupabase, chamarFuncao, emailDoDono = async () => null }) {
  const cwdDe = (pasta) => pastaDaObra(raiz, String(pasta))
  const refDe = (pasta) => {
    let j = null
    try { j = lerJson(caminhoSeguro(raiz, String(pasta), '.atlas', 'no-ar.json')) } catch { j = null }
    return j && typeof j.ref === 'string' && REF.test(j.ref) ? j.ref : null
  }
  const token = async () => { try { return await cofre.ler(CHAVE_SUPABASE) } catch { return null } }
  async function chaves(pasta) {
    let v = null
    try { v = JSON.parse((await cofre.ler(chaveVapid(pasta))) || 'null') } catch { v = null }
    if (vapidValido(v)) return v
    v = { ...gerarChavesVapid(), cron: crypto.randomBytes(32).toString('base64url') }
    await cofre.guardar(chaveVapid(pasta), JSON.stringify(v))
    return v
  }
  const sql = (ref, query, tk) => apiSupabase('POST', `/v1/projects/${ref}/database/query`, { query }, tk)
  async function abrir(pasta) {
    const cwd = cwdDe(pasta)
    if (!obraTemAvisos(cwd)) return { erro: 'sem-avisos' }
    const ref = refDe(pasta)
    if (!ref) return { erro: 'nao-publicada' }
    const tk = await token()
    if (!tk) return { erro: 'sem-conta-supabase' }
    return { ref, tk }
  }

  return {
    /** No "Colocar no ar": segredos da função e o relógio. Devolve a chave pública (vai para o sistema pela Vercel). */
    async preparar(pasta, ref, tk) {
      if (!REF.test(String(ref))) throw new Error('caminho-invalido')
      const v = await chaves(pasta)
      let email = null
      try { email = await emailDoDono() } catch { email = null }
      const contato = typeof email === 'string' && /^[^\s@<>"']+@[^\s@<>"']+\.[a-z]{2,}$/i.test(email) ? email : 'avisos@atlas-ia.app.br'
      await apiSupabase('POST', `/v1/projects/${ref}/secrets`, [
        { name: 'VAPID_PUBLIC_KEY', value: v.publica },
        { name: 'VAPID_PRIVATE_KEY', value: v.privada },
        { name: 'VAPID_SUBJECT', value: `mailto:${contato}` },
        { name: 'AVISOS_CRON_TOKEN', value: v.cron },
      ], tk)
      // O relógio: o token só dispara a função dos avisos (o horário calmo e o "só quem aceitou" ficam nela).
      await sql(ref, 'create extension if not exists pg_cron; create extension if not exists pg_net;', tk)
      await sql(ref, [
        "select cron.unschedule('atlas-avisos') where exists (select 1 from cron.job where jobname = 'atlas-avisos');",
        `select cron.schedule('atlas-avisos', '*/15 * * * *', $$ select net.http_post(url := 'https://${ref}.supabase.co/functions/v1/${FUNCAO}', headers := '{"Content-Type":"application/json","x-atlas-cron":"${v.cron}"}'::jsonb, body := '{}'::jsonb) $$);`,
      ].join('\n'), tk)
      return { publica: v.publica }
    },

    async resumo(pasta) {
      const a = await abrir(pasta)
      if (a.erro) return { ativo: false, motivo: a.erro }
      const linhas = await sql(a.ref, SQL_RESUMO, a.tk)
      const r = (Array.isArray(linhas) && linhas[0] && linhas[0].r) || {}
      const tipos = (Array.isArray(r.tipos) ? r.tipos : []).filter((t) => t && ID_AVISO.test(String(t.id))).slice(0, 20)
        .map((t) => ({ id: String(t.id), nome: texto(t.nome, 80), quando: texto(t.quando, 120), ligado: t.ligado === true }))
      return { ativo: true, tipos, aceitaram: inteiro(r.aceitaram), pararam: inteiro(r.pararam), iphone: inteiro(r.iphone), hoje: inteiro(r.hoje), falhas: inteiro(r.falhas) }
    },

    async ligar(pasta, id, sim) {
      if (!ID_AVISO.test(String(id))) throw new Error('aviso-invalido')
      const a = await abrir(pasta)
      if (a.erro) throw new Error(a.erro)
      await sql(a.ref, `update public.avisos_tipos set ligado = ${sim === true ? 'true' : 'false'} where id = '${id}'`, a.tk)
      return { ok: true }
    },

    /** "Mandar um teste para o meu celular": a função manda só para o celular do dono que aceitou os avisos. */
    async teste(pasta) {
      const a = await abrir(pasta)
      if (a.erro) throw new Error(a.erro)
      const v = await chaves(pasta)
      const r = await chamarFuncao(a.ref, FUNCAO, { teste: true }, v.cron)
      return { enviados: inteiro(r && r.enviados) }
    },
  }
}

module.exports = { criarAvisos, gerarChavesVapid, obraTemAvisos, SQL_RESUMO, chaveVapid, FUNCAO }
