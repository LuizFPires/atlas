#!/usr/bin/env node
// Conferência de desempenho por máquina, sem IA (Luiz, 06/12/2026, revisão do agente desempenho).
// Mede o que dá para medir sem banco (o pacote que o navegador baixa, o peso das imagens) e aponta, com arquivo e linha, o que
// é busca por regra fixa: ligação entre tabelas sem índice, consulta que traz tudo, lista sem limite, consulta dentro de repetição.
// Também diz se o engenheiro de desempenho precisa entrar nesta etapa, pelo que ela FAZ (e não pelo nome do arquivo).
// Uso: node .claude/hooks/desempenho-auto.cjs <base>      (ex.: main)
//      node .claude/hooks/desempenho-auto.cjs --tudo     (revisão geral: o sistema inteiro)
//   desempenho-auto: limpo. engenheiro: não precisa
//   desempenho-auto: 3 pontos. engenheiro: precisa
//   - [máquina] …   → a máquina sabe reconferir sozinha depois do conserto
//   - [suspeita] …  → o engenheiro julga (pode ser de propósito)
'use strict'
const fs = require('node:fs')
const path = require('node:path')
const cp = require('node:child_process')
const zlib = require('node:zlib')

const RE_FORA = /\.(test|spec|teste)\.[cm]?[jt]sx?$|(^|\/)(tests?|__tests__|e2e|docs|prototipo|node_modules|dist)\/|\.(md|txt)$/i
const RE_CHAMADA = /\bsupabase\s*\.\s*(?:from|rpc|storage)\b|\bfetch\s*\(|\baxios\b/
const RE_REPETICAO = /\bfor\s*\(|\bwhile\s*\(|\.forEach\s*\(|\.map\s*\(\s*async\b/
const RE_FECHA_LISTA = /\.limit\s*\(|\.range\s*\(|\.single\s*\(|\.maybeSingle\s*\(|head\s*:\s*true|\.eq\s*\(\s*['"`]id['"`]/
const RE_GRAVA = /\.(?:insert|update|upsert|delete)\s*\(/
const O_QUE_E = {
  'traz-tudo': 'consulta que traz todas as colunas; peça só as que a tela usa',
  'lista-sem-limite': 'lista sem limite nem página; com o uso, traz a tabela inteira',
  'consulta-em-repeticao': 'chamada ao banco ou ao servidor dentro de repetição; uma por item fica lenta (busque tudo de uma vez)',
}

/** Suspeitas nas linhas que a etapa ACRESCENTOU. [{ arquivo, linha, tipo, oQueE, trecho }], no máximo 20. */
function suspeitasDeDesempenho(diff) {
  // 1. junta as linhas acrescentadas de cada trecho, com o número delas
  const trechos = []
  let arquivo = null; let linha = 0; let atual = null
  for (const l of String(diff || '').split(/\r?\n/)) {
    if (l.startsWith('+++ ')) { arquivo = l.slice(4).replace(/^b\//, '').trim(); atual = null; continue }
    if (l.startsWith('--- ') || l.startsWith('diff --git')) continue
    const h = /^@@ -\d+(?:,\d+)? \+(\d+)/.exec(l)
    if (h) { linha = Number(h[1]); atual = { arquivo, linhas: [] }; if (arquivo && arquivo !== '/dev/null' && !RE_FORA.test(arquivo) && /\.([cm]?[jt]sx?|vue|svelte)$/i.test(arquivo)) trechos.push(atual); continue }
    if (!atual || l.startsWith('-')) continue
    const n = linha++
    if (l.startsWith('+')) atual.linhas.push({ n, t: l.slice(1) })
    else atual.linhas.push({ n, t: null }) // linha que já existia: quebra a sequência
  }
  // 2. olha cada trecho
  const achados = []
  const por = (a, x, tipo) => { if (achados.length < 20) achados.push({ arquivo: a, linha: x.n, tipo, oQueE: O_QUE_E[tipo], trecho: x.t.trim().slice(0, 90) }) }
  const recuo = (t) => /^\s*/.exec(t)[0].length
  for (const tr of trechos) {
    let laco = null // { recuo } enquanto estamos dentro de uma repetição
    tr.linhas.forEach((x, i) => {
      if (x.t === null) { laco = null; return }
      // a consulta inteira: esta linha e as de baixo que continuam o encadeamento (começam com ".")
      let consulta = x.t
      for (let j = i + 1; j < tr.linhas.length && j <= i + 8 && tr.linhas[j].t !== null && /^\s*\./.test(tr.linhas[j].t); j++) consulta += `\n${tr.linhas[j].t}`
      if (/\.select\s*\(/.test(x.t) || (/\.from\s*\(/.test(x.t) && /\.select\s*\(/.test(consulta) && !/\.select\s*\(/.test(x.t))) {
        const naLinha = /\.select\s*\(/.test(x.t)
        if (naLinha && /\.select\s*\(\s*(?:['"`]\s*\*\s*['"`])?\s*\)/.test(x.t) && !RE_GRAVA.test(consulta)) por(tr.arquivo, x, 'traz-tudo')
        // só conta na linha onde a consulta COMEÇA (a que tem o .from, ou a do .select quando o .from não está no trecho)
        const comeca = /\.from\s*\(/.test(x.t) || (naLinha && !(i > 0 && tr.linhas[i - 1].t !== null && /\.from\s*\(/.test(tr.linhas.slice(Math.max(0, i - 8), i).map((y) => y.t || '').join('\n')) && /^\s*\./.test(x.t)))
        if (comeca && !RE_FECHA_LISTA.test(consulta) && !RE_GRAVA.test(consulta)) por(tr.arquivo, x, 'lista-sem-limite')
      }
      if (laco && /^\s*[})\]]/.test(x.t) && recuo(x.t) <= laco.recuo) { laco = null; return }
      const abre = RE_REPETICAO.exec(x.t)
      if (laco && RE_CHAMADA.test(x.t)) por(tr.arquivo, x, 'consulta-em-repeticao')
      else if (abre && RE_CHAMADA.test(x.t.slice(abre.index + abre[0].length))) por(tr.arquivo, x, 'consulta-em-repeticao')
      if (abre && !laco && /[{(]\s*$/.test(x.t)) laco = { recuo: recuo(x.t) }
    })
  }
  return achados
}

const nomeSql = (t) => String(t || '').replace(/["`]/g, '').replace(/^public\./i, '').toLowerCase()
function partesNoNivelZero(corpo) {
  const partes = []; let nivel = 0; let ini = 0
  for (let i = 0; i < corpo.length; i++) { const c = corpo[i]; if (c === '(') nivel++; else if (c === ')') nivel--; else if (c === ',' && nivel === 0) { partes.push(corpo.slice(ini, i)); ini = i + 1 } }
  partes.push(corpo.slice(ini))
  return partes.map((p) => p.trim()).filter(Boolean)
}
/** Colunas que ligam uma tabela a outra (chave estrangeira) e não têm índice. O Postgres não cria esse índice sozinho. */
function ligacoesSemIndice(sqls) {
  const ligacoes = []; const comIndice = new Set()
  const texto = (sqls || []).map((s) => String((s && s.sql) || '').replace(/--[^\n]*/g, ' ')).join(';\n')
  for (const cmd of texto.split(';')) {
    const c = cmd.trim()
    let m = /^create\s+table\s+(?:if\s+not\s+exists\s+)?([\w."]+)\s*\(([\s\S]*)\)\s*$/i.exec(c)
    if (m) {
      const t = nomeSql(m[1])
      for (const p of partesNoNivelZero(m[2])) {
        const fk = /^(?:constraint\s+[\w"]+\s+)?foreign\s+key\s*\(\s*([\w"]+)/i.exec(p)
        const chave = /^(?:constraint\s+[\w"]+\s+)?(?:primary\s+key|unique)\s*\(\s*([\w"]+)/i.exec(p)
        if (fk) ligacoes.push(`${t}.${nomeSql(fk[1])}`)
        else if (chave) comIndice.add(`${t}.${nomeSql(chave[1])}`)
        else {
          const col = /^([\w"]+)\s+/.exec(p)
          if (!col || /^(constraint|check|exclude|like)$/i.test(col[1])) continue
          if (/\b(primary\s+key|unique)\b/i.test(p)) comIndice.add(`${t}.${nomeSql(col[1])}`)
          if (/\breferences\b/i.test(p)) ligacoes.push(`${t}.${nomeSql(col[1])}`)
        }
      }
      continue
    }
    m = /^alter\s+table\s+(?:if\s+exists\s+)?(?:only\s+)?([\w."]+)\s+add\s+(?:constraint\s+[\w"]+\s+)?foreign\s+key\s*\(\s*([\w"]+)/i.exec(c)
    if (m) { ligacoes.push(`${nomeSql(m[1])}.${nomeSql(m[2])}`); continue }
    m = /^alter\s+table\s+(?:if\s+exists\s+)?(?:only\s+)?([\w."]+)\s+([\s\S]*)$/i.exec(c)
    if (m && /\badd\s+column\b/i.test(m[2])) {
      for (const p of partesNoNivelZero(m[2])) {
        const col = /^add\s+column\s+(?:if\s+not\s+exists\s+)?([\w"]+)\s+/i.exec(p)
        if (!col) continue
        if (/\b(primary\s+key|unique)\b/i.test(p)) comIndice.add(`${nomeSql(m[1])}.${nomeSql(col[1])}`)
        if (/\breferences\b/i.test(p)) ligacoes.push(`${nomeSql(m[1])}.${nomeSql(col[1])}`)
      }
      continue
    }
    m = /^create\s+(?:unique\s+)?index\s+(?:concurrently\s+)?(?:if\s+not\s+exists\s+)?(?:[\w"]+\s+)?on\s+(?:only\s+)?([\w."]+)\s*(?:using\s+\w+\s*)?\(\s*([\w"]+)/i.exec(c)
    if (m) comIndice.add(`${nomeSql(m[1])}.${nomeSql(m[2])}`)
  }
  return [...new Set(ligacoes)].filter((l) => !comIndice.has(l))
}

const RE_MIDIA = /\.(png|jpe?g|gif|webp|avif|svg|mp4|webm|mov|woff2?|ttf|otf)$/i
const LIMITE_IMAGEM = 300 * 1024
function imagensPesadas(arquivos) {
  return (arquivos || []).filter((a) => a && RE_MIDIA.test(a.arquivo) && !/(^|\/)(dist|node_modules)\//.test(a.arquivo) && a.bytes > LIMITE_IMAGEM).map((a) => ({ arquivo: a.arquivo, kb: Math.round(a.bytes / 1024) }))
}

const LIMITE_PACOTE_KB = 300 // já comprimido, que é como chega ao celular
const CRESCEU_KB = 80
function avaliarPacote(agora, antes) {
  if (!agora) return null
  let achado = null
  if (antes && agora.kb - antes.kb >= CRESCEU_KB) achado = `O pacote que o navegador baixa cresceu ${agora.kb - antes.kb} KB nesta etapa (de ${antes.kb} para ${agora.kb} KB). Conserto: trocar a peça pesada por uma mais leve, importar só o que usa, ou carregar a tela pesada só quando abrir.`
  else if (agora.kb > LIMITE_PACOTE_KB) achado = `O pacote principal tem ${agora.kb} KB (o limite da casa é ${LIMITE_PACOTE_KB} KB): o sistema demora para abrir no celular. Conserto: carregar as telas pesadas só quando abrirem e tirar peça que não é usada.`
  return { kb: agora.kb, antes: antes ? antes.kb : null, achado }
}

/** A etapa consulta banco, chama servidor, traz imagem, pacote ou banco novo? É o que chama o engenheiro. */
function mexeEmDados(diff, arquivos) {
  const lista = (arquivos || []).map((a) => String(a).split(path.sep).join('/')).filter((a) => a && !RE_FORA.test(a))
  if (lista.some((a) => /(^|\/)(supabase|migrations?)\//i.test(a) || /\.sql$/i.test(a) || RE_MIDIA.test(a) || /(^|\/)package\.json$/.test(a))) return true
  let arquivo = null
  for (const l of String(diff || '').split(/\r?\n/)) {
    if (l.startsWith('+++ ')) { arquivo = l.slice(4).replace(/^b\//, '').trim(); continue }
    if (l.startsWith('+') && arquivo && !RE_FORA.test(arquivo) && (RE_CHAMADA.test(l) || /\.select\s*\(|\buse(?:Query|SWR|InfiniteQuery)\s*\(/.test(l))) return true
  }
  return false
}

function resumo({ suspeitas = [], semIndice = [], imagens = [], pacote = null, mexe = false }) {
  const linhas = [
    ...semIndice.map((l) => `- [máquina] ${l} — ligação entre tabelas sem índice. Conserto: uma migration nova com "create index" nessa coluna.`),
    ...imagens.map((i) => `- [máquina] ${i.arquivo} — imagem de ${i.kb} KB. Conserto: reduzir e comprimir (WebP), até 300 KB.`),
    ...(pacote && pacote.achado ? [`- [máquina] ${pacote.achado}`] : []),
    ...suspeitas.map((s) => `- [suspeita] ${s.arquivo}:${s.linha} — ${s.tipo}: ${s.oQueE}. Trecho: ${s.trecho}`),
  ]
  const precisa = mexe || linhas.length > 0
  const cabeca = `desempenho-auto: ${linhas.length ? `${linhas.length} ponto${linhas.length > 1 ? 's' : ''}` : 'limpo'}. engenheiro: ${precisa ? 'precisa' : 'não precisa'}${pacote && !pacote.achado ? ` · pacote: ${pacote.kb} KB` : ''}`
  return [cabeca, ...linhas].join('\n')
}

/** O pacote que o navegador baixa, já comprimido: soma dos .js de dist/assets. null se não houver. */
function medirPacote(cwd) {
  try {
    const dir = path.join(cwd, 'dist', 'assets')
    const js = fs.readdirSync(dir).filter((f) => /\.js$/.test(f))
    if (!js.length) return null
    return { kb: Math.round(js.reduce((s, f) => s + zlib.gzipSync(fs.readFileSync(path.join(dir, f))).length, 0) / 1024) }
  } catch { return null }
}

function conferirPasta(cwd, base) {
  const git = (args) => cp.execFileSync('git', args, { cwd, encoding: 'utf8', timeout: 30000, maxBuffer: 30_000_000 })
  // Revisão geral (07/12/2026): "--tudo" compara com a árvore vazia do git, então o sistema inteiro entra.
  const faixa = base === '--tudo' ? ['4b825dc642cb6eb9a060e54bf8d69288fbee4904', 'HEAD'] : [`${base}...HEAD`]
  const diff = git(['diff', '-U0', ...faixa])
  const arquivos = git(['diff', '--name-only', ...faixa]).split(/\r?\n/).filter(Boolean)
  let sqls = []
  try { const dir = path.join(cwd, 'supabase', 'migrations'); sqls = fs.readdirSync(dir).filter((f) => /^[\w.-]+\.sql$/.test(f)).sort().map((f) => ({ arquivo: f, sql: fs.readFileSync(path.join(dir, f), 'utf8').slice(0, 1_000_000) })) } catch { sqls = [] }
  const tamanhos = arquivos.map((a) => { try { return { arquivo: a, bytes: fs.statSync(path.join(cwd, a)).size } } catch { return null } }).filter(Boolean)
  // O pacote só é medido quando a etapa mexeu nas peças (package.json) e a obra sabe montar: é o único passo que demora.
  let pacote = null
  if (arquivos.some((a) => /(^|\/)package\.json$/.test(a))) {
    try {
      const temBuild = !!JSON.parse(fs.readFileSync(path.join(cwd, 'package.json'), 'utf8')).scripts.build
      if (temBuild) {
        const win = process.platform === 'win32'
        cp.spawnSync(win ? 'npm.cmd' : 'npm', ['run', 'build'], { cwd, encoding: 'utf8', timeout: 240000, maxBuffer: 20_000_000, shell: win })
        const arq = path.join(cwd, '.atlas', 'pacote.json')
        let antes = null
        try { const j = JSON.parse(fs.readFileSync(arq, 'utf8')); if (j && Number.isFinite(j.kb)) antes = { kb: j.kb } } catch { antes = null }
        const agora = medirPacote(cwd)
        pacote = avaliarPacote(agora, antes)
        if (agora) { try { fs.mkdirSync(path.join(cwd, '.atlas'), { recursive: true }); fs.writeFileSync(arq, JSON.stringify(agora) + '\n') } catch { /* sem disco: só não compara da próxima vez */ } }
      }
    } catch { pacote = null }
  }
  return { suspeitas: suspeitasDeDesempenho(diff), semIndice: ligacoesSemIndice(sqls), imagens: imagensPesadas(tamanhos), pacote, mexe: mexeEmDados(diff, arquivos) }
}

if (require.main === module) {
  const base = process.argv[2]
  if (!base || (base !== '--tudo' && (!/^[\w./-]{1,100}$/.test(base) || base.includes('..')))) { console.log('desempenho-auto: diga a base (ex.: node .claude/hooks/desempenho-auto.cjs main)'); process.exitCode = 2 } else {
    try { console.log(resumo(conferirPasta(process.env.CLAUDE_PROJECT_DIR || process.cwd(), base))) } catch (e) {
      console.log(`desempenho-auto: não consegui conferir (${String((e && e.message) || e).split('\n')[0].slice(0, 160)}). engenheiro: precisa`); process.exitCode = 1
    }
  }
}

module.exports = { suspeitasDeDesempenho, ligacoesSemIndice, imagensPesadas, avaliarPacote, mexeEmDados, resumo, medirPacote, conferirPasta }
