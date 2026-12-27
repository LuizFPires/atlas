// Serviços de fora (Luiz, 26/12/2026 20h21, caso do FIO): a mudança passou a depender da Anthropic e o Atlas não avisou.
//  - CATÁLOGO (servicos-catalogo.json): dado versionado, editável sem mexer em código. Preços em dólar, mostrados como estimativa.
//  - RECONHECER: o Claude diz quais serviços o pedido usa (só ids do catálogo valem). Segunda rede, por regra fixa: nome do serviço
//    ou do segredo no plano, e depois no código da obra.
//  - CHAVE: conferida pelo formato, testada com a menor chamada possível e gravada nos segredos do Supabase da própria obra (o projeto
//    do Atlas é recusado aqui). Em arquivo ficam só o resultado e os 4 últimos. No cofre do computador, só enquanto a obra não tem
//    banco ou o teste ainda não passou (para testar de novo sem colar outra vez); passou, sai de lá.
//  - SITUAÇÃO: pergunta só os NOMES dos segredos ao Supabase da PRÓPRIA obra (o ref vem do registro dela, nunca da tela).
// COMO TESTAR: node --test app/adaptadores/servicos.teste.cjs
'use strict'
const fs = require('node:fs')
const path = require('node:path')
const crypto = require('node:crypto')
const { caminhoSeguro } = require('../seguro.cjs')
const { pastaDaObra, pastaAtlas, gravarAtomico, lerJson } = require('./obra-fs.cjs')
const CATALOGO = require('./servicos-catalogo.json')

const VALE_MS = 5 * 60_000
const REF = /^[a-z]{20}$/
const achar = (id) => CATALOGO.servicos.find((s) => s.id === id) || null
const linha = (v, max) => (typeof v === 'string' ? v.replace(/[\u0000-\u001F\u007F]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max) : '')
const uso = (v) => { const n = Math.round(Number(v)); return Number.isFinite(n) && n > 0 ? Math.min(1_000_000, n) : undefined }
/** Nomes de segredo citados num texto (ANTHROPIC_API_KEY...). */
const segredosNoTexto = (t) => new Set(String(t).match(/\b[A-Z][A-Z0-9_]{4,60}\b/g) || [])
const citado = (s, t, nomes) => new RegExp(s.nomes, 'iu').test(t) || s.segredos.some((x) => [...nomes].some((n) => new RegExp(x.aceita).test(n)))

/** Os serviços que a mudança vai usar: [{ id, para, usoMes? }]. `o` é o JSON do Claude (dado de fora); `plano` já limpo. */
function servicosDoPlano(o, plano) {
  const l = []
  const por = (id, extra = {}) => { if (achar(id) && !l.some((x) => x.id === id)) l.push({ id, para: linha(extra.para, 120) || achar(id).para, ...(uso(extra.usoMes) ? { usoMes: uso(extra.usoMes) } : {}) }) }
  for (const x of Array.isArray(o && o.servicos) ? o.servicos.slice(0, 10) : []) { if (x && typeof x === 'object') por(String(x.id), x) }
  if (Array.isArray(o && o.contasNovas) && o.contasNovas.includes('fly')) por('fly')
  const t = [plano && plano.entendi, ...((plano && plano.passos) || [])].filter(Boolean).join('\n')
  const nomes = segredosNoTexto(t)
  for (const s of CATALOGO.servicos) if (s.id !== 'fly' && citado(s, t, nomes)) por(s.id)
  return l
}

const PULAR = new Set(['node_modules', '.git', '.atlas', '.claude', '.vercel', 'dist', 'coverage', 'posobra', 'prototipo', 'arquivos-do-cliente', 'docs'])
const CODIGO = /\.(ts|tsx|js|jsx|mjs|cjs|sql|toml)$/
const DE_TESTE = /\.(test|spec|teste)\.|__tests__/
/** Passa por cada arquivo de código da obra (sem testes, dependências e pastas do Atlas). */
function cadaArquivo(dir, ver, { maxArquivos = 4000 } = {}) {
  let vistos = 0
  const andar = (d) => {
    let ents
    try { ents = fs.readdirSync(d, { withFileTypes: true }) } catch { return }
    for (const e of ents) {
      if (vistos >= maxArquivos) return
      if (e.isSymbolicLink()) continue
      if (e.isDirectory()) { if (!PULAR.has(e.name)) andar(path.join(d, e.name)); continue }
      if (e.name === 'fly.toml') { ver(e.name, ''); continue }
      if (!CODIGO.test(e.name) || DE_TESTE.test(e.name)) continue
      vistos++
      let t
      try { if (fs.statSync(path.join(d, e.name)).size > 500_000) continue; t = fs.readFileSync(path.join(d, e.name), 'utf8') } catch { continue }
      ver(e.name, t)
    }
  }
  andar(dir)
}
const nomesNoCodigo = (dir) => { const nomes = new Set(); cadaArquivo(dir, (_n, t) => segredosNoTexto(t).forEach((x) => nomes.add(x))); return nomes }
/** Os serviços que o código da obra já usa (nome do segredo ou endereço). */
function servicosNoCodigo(dir) {
  const achados = new Set()
  cadaArquivo(dir, (nome, t) => {
    if (nome === 'fly.toml') { achados.add('fly'); return }
    const nomes = segredosNoTexto(t)
    for (const s of CATALOGO.servicos) if (s.id !== 'fly' && (s.dominios.some((x) => t.includes(x)) || s.segredos.some((x) => [...nomes].some((n) => new RegExp(x.aceita).test(n))))) achados.add(s.id)
  })
  return CATALOGO.servicos.filter((s) => achados.has(s.id)).map((s) => ({ id: s.id, para: s.para }))
}

/** Estimativa em reais, arredondada para cima de 5 em 5, com a premissa. */
function custoDe(id, usoMes) {
  const c = (achar(id) || {}).custo
  if (!c) return null
  const n = uso(usoMes) || c.usoMes
  const usd = c.usdMes ?? (c.usdPorMil * n) / 1000
  return { reais: Math.max(5, Math.ceil((usd * CATALOGO.cambio) / 5) * 5), premissa: c.usdMes ? c.por : `${n.toLocaleString('pt-BR')} ${c.unidade} por mês` }
}

/** A chave colada: { chave } ou { erro, outro? }. Tira espaço, quebra de linha e aspas que vêm na cópia. */
function lerChave(id, bruto) {
  const s = achar(id)
  if (!s || !s.chave) return { erro: 'sem-chave-aqui' }
  const chave = String(bruto ?? '').replace(/[\s"'`\u200B-\u200F\u2060\uFEFF]/g, '')
  if (!chave) return { erro: 'chave-vazia' }
  if (new RegExp(s.chave.formato).test(chave)) return { chave }
  const outro = CATALOGO.servicos.find((x) => x.id !== id && x.chave && x.id !== 'zapi' && new RegExp(x.chave.formato).test(chave))
  return outro ? { erro: 'chave-de-outro', outro: outro.id } : { erro: 'chave-incompleta' }
}

/** O que o serviço respondeu ao teste, num motivo só nosso (o texto dele nunca vai para a tela). */
function resultadoDoTeste(id, r) {
  const st = Number(r && r.status) || 0
  const t = String((r && r.corpo) || '').slice(0, 4000)
  if (st >= 200 && st < 300) return 'ok'
  if (/credit balance is too low|insufficient_quota|billing_error|exceeded your current quota/i.test(t) || st === 402) return 'sem-saldo'
  if (/usage limits?|spend limit/i.test(t) && st !== 429) return 'teto'
  if (st === 401) return 'recusada'
  if (st === 403) return 'sem-permissao'
  if (st === 429) return 'ok'
  if (st >= 500) return 'fora-do-ar'
  return 'nao-sei'
}
const CHAMADAS = {
  anthropic: (chave) => ({ host: 'api.anthropic.com', metodo: 'POST', caminho: '/v1/messages', cabecalhos: { 'x-api-key': chave, 'anthropic-version': '2023-06-01', Accept: 'application/json' }, corpo: { model: 'claude-haiku-5-5', max_tokens: 1, messages: [{ role: 'user', content: 'oi' }] } }),
  openai: (chave) => ({ host: 'api.openai.com', metodo: 'POST', caminho: '/v1/embeddings', cabecalhos: { Authorization: `Bearer ${chave}`, Accept: 'application/json' }, corpo: { model: 'text-embedding-3-small', input: 'oi' } }),
}
async function testarChave(id, chave, enviar) {
  if (!Object.prototype.hasOwnProperty.call(CHAMADAS, id)) return 'sem-teste'
  try { return resultadoDoTeste(id, await enviar(CHAMADAS[id](chave))) } catch { return 'fora-do-ar' }
}
/** Não guarda: a chave em si não serve. */
const NAO_SERVE = ['recusada', 'sem-permissao']
/** A chave está certa, mas o serviço ainda não atende: continua faltando. */
const AINDA_FALTA = ['sem-saldo', 'teto']

/** deps: refDe(pasta) -> ref do Supabase da obra | null; token() da conta do cliente; apiSupabase(metodo, caminho, corpo, token); flyLigado(). */
function criarServicos({ raiz = null, refDe, token, apiSupabase, flyLigado = async () => false, agora = () => Date.now(), cofre = null, testar = async () => 'sem-teste' }) {
  const arqReg = (pasta) => caminhoSeguro(raiz, pasta, '.atlas', 'servicos.json')
  const lerReg = (pasta) => { if (!raiz) return {}; try { const j = lerJson(arqReg(pasta)); return j && j.servicos && typeof j.servicos === 'object' ? j.servicos : {} } catch { return {} } }
  const gravarReg = (pasta, id, v) => { pastaAtlas(raiz, pasta); gravarAtomico(arqReg(pasta), JSON.stringify({ versao: 1, servicos: { ...lerReg(pasta), [id]: v } }) + '\n') }
  const chaveCofre = (pasta, id) => `servico/${crypto.createHash('sha256').update(String(pasta)).digest('hex').slice(0, 16)}/${id}`
  /** O nome do segredo que o código da obra lê; se ainda não há código, o do catálogo. */
  function nomeDoSegredo(pasta, s) {
    const g = s.segredos[0]
    const nomes = [...nomesNoCodigo(pastaDaObra(raiz, pasta))].filter((n) => new RegExp(g.aceita).test(n))
    return nomes.includes(g.nome) ? g.nome : nomes[0] || g.nome
  }
  const gravarNoProjeto = async (ref, nome, chave, tk) => {
    if (!REF.test(String(ref)) || CATALOGO.projetosDoAtlas.includes(ref)) throw new Error('projeto-errado')
    await apiSupabase('POST', `/v1/projects/${ref}/secrets`, [{ name: nome, value: chave }], tk)
  }
  async function guardarTestada(pasta, s, chave, resultado) {
    const ref = refDe(pasta)
    let noCofre = !ref
    if (ref) { const tk = await token(); if (!tk) throw new Error('sem-conta-supabase'); await gravarNoProjeto(ref, nomeDoSegredo(pasta, s), chave, tk) }
    if (resultado !== 'ok' && resultado !== 'sem-teste') noCofre = true // para "Testar de novo" sem colar outra vez
    if (noCofre) await cofre.guardar(chaveCofre(pasta, s.id), chave)
    else await cofre.apagar(chaveCofre(pasta, s.id)).catch(() => {})
    const fim = chave.slice(-4)
    gravarReg(pasta, s.id, { resultado, fim, testadoEm: new Date(agora()).toISOString(), ...(ref ? {} : { esperaBanco: true }) })
    guardado.delete(pasta)
    return { resultado, guardada: true, fim }
  }
  const guardado = new Map() // pasta -> { em, nomes } (só nomes, nunca valores)
  async function nomesDaObra(pasta) {
    const g = guardado.get(pasta)
    if (g && agora() - g.em < VALE_MS) return g.nomes
    let nomes = null
    const ref = refDe(pasta)
    if (!ref) nomes = []
    else if (REF.test(String(ref))) {
      try {
        const tk = await token()
        const r = tk ? await apiSupabase('GET', `/v1/projects/${ref}/secrets`, null, tk) : null
        nomes = Array.isArray(r) ? r.map((x) => String((x && x.name) || '')).filter(Boolean) : null
      } catch { nomes = null }
    }
    guardado.set(pasta, { em: agora(), nomes })
    return nomes
  }
  return {
    /** A chave colada: confere, testa e guarda. { resultado, guardada, fim? } ou { erro, outro? } (nada guardado). */
    async guardar(pasta, id, bruto) {
      pasta = String(pasta)
      pastaDaObra(raiz, pasta)
      const s = achar(String(id))
      const l = lerChave(String(id), bruto)
      if (l.erro) return { ...l, ...(l.outro ? { outroNome: achar(l.outro).nome } : {}) }
      const ref = refDe(pasta)
      if (ref && CATALOGO.projetosDoAtlas.includes(ref)) throw new Error('projeto-errado')
      const resultado = await testar(s.id, l.chave)
      if (NAO_SERVE.includes(resultado)) return { resultado, guardada: false }
      return guardarTestada(pasta, s, l.chave, resultado)
    },
    /** "Testar de novo": com a chave que ficou no cofre porque o teste ainda não tinha passado. */
    async retestar(pasta, id) {
      pasta = String(pasta)
      pastaDaObra(raiz, pasta)
      const s = achar(String(id))
      const chave = s && s.chave ? await cofre.ler(chaveCofre(pasta, s.id)) : null
      if (!chave) throw new Error('sem-chave')
      const resultado = await testar(s.id, chave)
      if (NAO_SERVE.includes(resultado)) return { resultado, guardada: false }
      return guardarTestada(pasta, s, chave, resultado)
    },
    /** No "Colocar no ar": as chaves que esperavam a obra ter banco. Devolve quantas entraram. */
    async preparar(pasta, ref, tk) {
      pasta = String(pasta)
      let n = 0
      for (const [id, v] of Object.entries(lerReg(pasta))) {
        const s = achar(id)
        if (!s || !v || !v.esperaBanco) continue
        const chave = await cofre.ler(chaveCofre(pasta, id))
        if (!chave) continue
        await gravarNoProjeto(ref, nomeDoSegredo(pasta, s), chave, tk)
        const { esperaBanco: _e, ...resto } = v
        gravarReg(pasta, id, resto)
        if (v.resultado === 'ok' || v.resultado === 'sem-teste') await cofre.apagar(chaveCofre(pasta, id)).catch(() => {})
        n++
      }
      if (n) guardado.delete(pasta)
      return n
    },
    esquecer(pasta) { guardado.delete(String(pasta)) },
    /** [{ id, nome, curto, para, custo, aParte, site, situacao: 'tem' | 'falta' | 'nao-sei' }] */
    async situacao(pasta, lista) {
      pasta = String(pasta)
      const vale = (Array.isArray(lista) ? lista : []).filter((x) => x && achar(x.id))
      if (Object.values(lerReg(pasta)).some((v) => v && v.esperaBanco) && refDe(pasta)) {
        try { const tk = await token(); if (tk) await this.preparar(pasta, refDe(pasta), tk) } catch { /* tenta na próxima */ }
      }
      const nomes = vale.some((x) => x.id !== 'fly') ? await nomesDaObra(pasta) : []
      const out = []
      const reg = lerReg(pasta)
      for (const x of vale) {
        const s = achar(x.id)
        const v = reg[s.id]
        let situacao
        if (x.id === 'fly') { try { situacao = (await flyLigado()) ? 'tem' : 'falta' } catch { situacao = 'nao-sei' } }
        else situacao = nomes === null ? 'nao-sei' : s.segredos.filter((g) => g.obrigatorio).every((g) => nomes.some((n) => new RegExp(g.aceita).test(n))) ? 'tem' : 'falta'
        if (v && v.esperaBanco) situacao = 'tem'
        if (v && AINDA_FALTA.includes(v.resultado) && situacao !== 'nao-sei') situacao = 'falta'
        out.push({ id: s.id, nome: s.nome, curto: s.curto, para: linha(x.para, 120) || s.para, custo: custoDe(s.id, x.usoMes), aParte: s.aParte, site: s.site, ...(s.chave ? { comeca: s.chave.comeca, saldo: s.chave.saldo, criar: s.chave.criar } : {}), situacao, ...(v ? { teste: { resultado: String(v.resultado), fim: String(v.fim || '').slice(0, 4), em: String(v.testadoEm || '') } } : {}) })
      }
      return out
    },
  }
}

/** Para o pedido ao Claude: o que cada id quer dizer. */
const instrucaoServicos = () => `Serviço de fora: diga quais destes a mudança passa a USAR (mesmo que o cliente não cite o nome): ${CATALOGO.servicos.map((s) => `"${s.id}" = ${s.reconhecer}`).join('; ')}. Responda "servicos":[{"id":"anthropic","para":"entender as mensagens do WhatsApp","usoMes":1000}], com "para" em até 100 letras, para leigo, e "usoMes" sendo quantas vezes por mês você estima pelo tamanho do negócio. Nenhum: "servicos":[].`
/** Tarefa FIXA no milestone (nada do cliente entra aqui): o nome exato do segredo e o que fazer sem ele. */
function tarefaServicos(lista) {
  const l = (Array.isArray(lista) ? lista : []).map((x) => x && achar(x.id)).filter((s) => s && s.segredos.length)
  return l.length ? [`- [ ] Serviços de fora: ler a chave só no servidor, nos segredos do Supabase, com este nome (ou o que a obra já usa): ${l.map((s) => `${s.segredos[0].nome} (${s.nome})`).join(', ')}; sem a chave, o sistema avisa com calma e não quebra; a chave nunca aparece em tela, log ou arquivo`] : []
}

module.exports = { CATALOGO, servicosDoPlano, servicosNoCodigo, custoDe, criarServicos, instrucaoServicos, tarefaServicos, lerChave, resultadoDoTeste, testarChave }
