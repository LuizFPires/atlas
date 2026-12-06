#!/usr/bin/env node
// Conferência do acabamento por máquina, sem IA (Luiz, 06/12/2026, revisão do agente qa).
// O que uma busca acha não gasta o inspetor: valor de aparência solto no código (cor, tamanho de letra) e regra do projeto
// (R1, R2…) que a etapa construiu sem um teste com o número dela. Também diz se a etapa mexeu em tela.
// Uso: node .claude/hooks/qa-auto.cjs <base> [--milestone N]     (ex.: main --milestone 2)
//   qa-auto: limpo. tela: não mexeu
//   qa-auto: 2 achados … [aparência] arquivo:linha — valor solto: …   [média] regra R4 sem teste …
'use strict'
const fs = require('node:fs')
const path = require('node:path')
const cp = require('node:child_process')

const RE_TESTE = /\.(test|spec|teste)\.[cm]?[jt]sx?$|(^|\/)(tests?|__tests__|e2e)\//i
const RE_FORA = /(^|\/)(prototipo|docs|node_modules|dist|\.atlas|\.github)\/|(^|\/)(tokens|design-system[^/]*)\.[a-z]+$|\.(md|txt|json|svg|png|jpe?g|webp|gif|ico|lock|ya?ml)$/i
const RE_ESTILO = /\.(css|scss|sass|less)$/i
const RE_TELA_EM_CODIGO = /\.([jt]sx|vue|svelte|html)$/i
const RE_VALOR = /#[0-9a-fA-F]{3,8}\b|\b(?:rgb|hsl)a?\(|font-size\s*:\s*\d|fontSize\s*:\s*['"]?\d/
const RE_FALA_DE_APARENCIA = /color|background|border|fill|stroke|shadow|font-?size/i
const MAXIMO = 30

/** Linhas ACRESCENTADAS com cor ou tamanho de letra escritos direto, fora do arquivo das variáveis. [{ arquivo, linha, trecho }] */
function aparenciaSolta(diff) {
  const achados = []
  let arquivo = null
  let linha = 0
  for (const l of String(diff || '').split(/\r?\n/)) {
    if (l.startsWith('+++ ')) { arquivo = l.slice(4).replace(/^b\//, '').trim(); continue }
    if (l.startsWith('--- ') || l.startsWith('diff --git')) continue
    const h = /^@@ -\d+(?:,\d+)? \+(\d+)/.exec(l)
    if (h) { linha = Number(h[1]); continue }
    if (!arquivo || arquivo === '/dev/null') continue
    if (l.startsWith('-')) continue
    const n = linha++
    if (!l.startsWith('+')) continue
    if (RE_FORA.test(arquivo) || RE_TESTE.test(arquivo)) continue
    const texto = l.slice(1).replace(/--[\w-]+\s*:[^;{}]*;?/g, ' ') // definir uma variável não é usar valor solto
    const estilo = RE_ESTILO.test(arquivo)
    if (!estilo && !RE_TELA_EM_CODIGO.test(arquivo)) continue
    if (!RE_VALOR.test(texto)) continue
    if (!estilo && !RE_FALA_DE_APARENCIA.test(texto)) continue
    if (achados.length < MAXIMO) achados.push({ arquivo, linha: n, trecho: l.slice(1).trim().slice(0, 90) })
  }
  return achados
}

const numerosDeRegra = (t) => [...String(t || '').matchAll(/\bR(\d{1,3})\b/g)].map((m) => Number(m[1]))

/** Regras citadas nas tarefas da etapa ou no código acrescentado, sem nenhum teste que traga o número delas. ['R4', 'R12'] */
function regrasSemTeste({ diff = '', tarefas = '', testes = [] } = {}) {
  const citadas = new Set(numerosDeRegra(tarefas))
  let arquivo = null
  for (const l of String(diff).split(/\r?\n/)) {
    if (l.startsWith('+++ ')) { arquivo = l.slice(4).replace(/^b\//, '').trim(); continue }
    if (!l.startsWith('+') || !arquivo || RE_TESTE.test(arquivo) || /\.(md|txt)$/i.test(arquivo)) continue
    for (const n of numerosDeRegra(l)) citadas.add(n)
  }
  const testadas = new Set(testes.flatMap((t) => numerosDeRegra(t)))
  return [...citadas].filter((n) => !testadas.has(n)).sort((a, b) => a - b).map((n) => `R${n}`)
}

/** Os arquivos de tela que a etapa mudou (é o que manda abrir o sistema de verdade). */
function telasDoDiff(arquivos) {
  return (arquivos || []).map((a) => String(a).trim().split(path.sep).join('/')).filter((a) => a && !RE_TESTE.test(a) && !/(^|\/)(prototipo|docs)\//i.test(a) && (RE_ESTILO.test(a) || RE_TELA_EM_CODIGO.test(a)))
}

/**
 * A tarefa "Capacidades: seguir as skills …" desta etapa foi feita de verdade? Hoje confere a privacidade (LGPD), que é a que a
 * vistoria final reprova: página de privacidade e, quando o sistema tem cadastro ou login, o jeito de a pessoa apagar a própria conta.
 * É busca nos arquivos (sem IA): acha o que falta cedo, na etapa, e não só na hora de colocar no ar.
 */
function capacidadesSemProva({ tarefas = '', arquivos = [] } = {}) {
  const linha = /^\s*- \[[ x]\]\s*Capacidades:[^\n]*/im.exec(String(tarefas))
  if (!linha || !/\blgpd-basico\b/.test(linha[0])) return []
  const telas = (arquivos || []).filter((a) => a && /^src\//.test(a.arquivo) && !RE_TESTE.test(a.arquivo))
  const tudo = telas.map((a) => `${a.arquivo}\n${a.texto}`).join('\n')
  const faltas = []
  if (!/privacidade/i.test(tudo)) faltas.push('Privacidade (LGPD): falta a página de privacidade (rota /privacidade, com link na tela de entrada ou no rodapé). Siga a skill lgpd-basico.')
  const temCadastro = /auth\s*\.\s*(signUp|signInWith[A-Za-z]+|admin)\b/.test(tudo)
  if (temCadastro && !/(apagar|excluir|deletar|remover)[^\n]{0,40}\bconta\b/i.test(tudo)) faltas.push('Privacidade (LGPD): falta o jeito de a pessoa apagar a própria conta e os dados dela (botão dentro do sistema, com confirmação). Siga a skill lgpd-basico.')
  return faltas
}

/**
 * Banco de amostra: quais tabelas do banco (migrations) ainda não têm registro de exemplo em src/amostra/dados.ts.
 * Sem exemplo, a tela dessa tabela abre vazia no teste e ninguém vê como ela fica. Obra sem amostra (dados = null) não é cobrada.
 */
function amostraSemRegistros({ migrations = [], dados = null } = {}) {
  if (typeof dados !== 'string') return []
  const tabelas = new Set()
  for (const sql of migrations) {
    const limpo = String(sql || '').replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/--[^\n]*/g, ' ')
    for (const m of limpo.matchAll(/create\s+(?:unlogged\s+)?table\s+(?:if\s+not\s+exists\s+)?(?:"?([a-z_][a-z0-9_]*)"?\.)?"?([a-z_][a-z0-9_]*)"?/gi)) if (!m[1] || m[1].toLowerCase() === 'public') tabelas.add(m[2].toLowerCase())
    for (const m of limpo.matchAll(/drop\s+table\s+(?:if\s+exists\s+)?(?:"?public"?\.)?"?([a-z_][a-z0-9_]*)"?/gi)) tabelas.delete(m[1].toLowerCase())
  }
  const comLinhas = new Set()
  for (const m of dados.matchAll(/^\s*["']?([a-z_][a-z0-9_]*)["']?\s*:\s*\[\s*([^\]\s])/gim)) comLinhas.add(m[1].toLowerCase())
  return [...tabelas].filter((t) => !comLinhas.has(t)).sort()
}

function resumo({ aparencia = [], regras = [], telas = [], capacidades = [], amostra = [] }) {
  const tela = `tela: ${telas.length ? 'mexeu (abra o sistema de verdade)' : 'não mexeu'}`
  const n = aparencia.length + regras.length + capacidades.length + amostra.length
  if (!n) return `qa-auto: limpo. ${tela}`
  return [
    `qa-auto: ${n} achado${n > 1 ? 's' : ''}. ${tela}`,
    ...aparencia.map((a) => `- [aparência] ${a.arquivo}:${a.linha} — valor solto: ${a.trecho}. Conserto: usar a variável do design system (var(--…)).`),
    ...regras.map((r) => `- [média] regra ${r} sem teste. Conserto: um teste com o exemplo da regra e "${r}" no nome.`),
    ...capacidades.map((c) => `- [média] capacidade sem prova — ${c}`),
    ...amostra.map((t) => `- [média] amostra sem registros — tabela ${t}: acrescente de 3 a 6 linhas de exemplo em src/amostra/dados.ts (dados inventados, com os mesmos nomes de campo), para a tela dela abrir preenchida no teste.`),
  ].join('\n')
}

function tarefasDoMilestone(cwd, n) {
  if (!n) return ''
  try {
    const plan = fs.readFileSync(path.join(cwd, 'PLAN.md'), 'utf8')
    const m = new RegExp(`^## Milestone ${Number(n)}\\b[^\\n]*\\n([\\s\\S]*?)(?=^## |\\Z)`, 'm').exec(plan + '\n## ')
    return m ? m[1] : ''
  } catch { return '' }
}

function conferirPasta(cwd, base, milestone) {
  const git = (args) => cp.execFileSync('git', args, { cwd, encoding: 'utf8', timeout: 30000, maxBuffer: 30_000_000 })
  const diff = git(['diff', '-U0', `${base}...HEAD`])
  const arquivos = git(['diff', '--name-only', `${base}...HEAD`]).split(/\r?\n/).filter(Boolean)
  const testes = []
  for (const a of git(['ls-files']).split(/\r?\n/).filter((x) => RE_TESTE.test(x)).slice(0, 400)) {
    try { const p = path.join(cwd, a); if (fs.statSync(p).size <= 300_000) testes.push(fs.readFileSync(p, 'utf8')) } catch { /* arquivo que saiu */ }
  }
  // Só cobra as variáveis de quem tem design system (obra antiga ou adotada sem ele segue o que já usa).
  const temDesign = ['design-system.md', path.join('docs', 'design-system.md'), path.join('src', 'styles', 'tokens.css')].some((f) => fs.existsSync(path.join(cwd, f)))
  const tarefas = tarefasDoMilestone(cwd, milestone)
  const doSistema = []
  if (/Capacidades:/i.test(tarefas)) {
    for (const a of git(['ls-files', 'src']).split(/\r?\n/).filter((x) => /\.(tsx?|jsx?)$/.test(x)).slice(0, 800)) {
      try { const p = path.join(cwd, a); if (fs.statSync(p).size <= 300_000) doSistema.push({ arquivo: a.split(path.sep).join('/'), texto: fs.readFileSync(p, 'utf8') }) } catch { /* arquivo que saiu */ }
    }
  }
  let dados = null
  // Depois que a obra vai ao ar, o teste usa o banco de verdade: a amostra deixa de ser cobrada.
  try { dados = fs.existsSync(path.join(cwd, '.atlas', 'no-ar.json')) ? null : fs.readFileSync(path.join(cwd, 'src', 'amostra', 'dados.ts'), 'utf8') } catch { dados = null }
  const migrations = []
  if (dados !== null) {
    for (const a of git(['ls-files', 'supabase/migrations']).split(/\r?\n/).filter((x) => /\.sql$/i.test(x)).sort().slice(0, 300)) {
      try { const p = path.join(cwd, a); if (fs.statSync(p).size <= 500_000) migrations.push(fs.readFileSync(p, 'utf8')) } catch { /* arquivo que saiu */ }
    }
  }
  return { aparencia: temDesign ? aparenciaSolta(diff) : [], regras: regrasSemTeste({ diff, tarefas, testes }), telas: telasDoDiff(arquivos), capacidades: capacidadesSemProva({ tarefas, arquivos: doSistema }), amostra: amostraSemRegistros({ migrations, dados }) }
}

if (require.main === module) {
  const args = process.argv.slice(2)
  const iM = args.indexOf('--milestone')
  const base = args.find((a, i) => !a.startsWith('--') && !(iM > -1 && i === iM + 1))
  if (!base || !/^[\w./-]+$/.test(base)) { console.log('qa-auto: diga a base (ex.: node .claude/hooks/qa-auto.cjs main --milestone 2)'); process.exitCode = 2 } else {
    try { console.log(resumo(conferirPasta(process.env.CLAUDE_PROJECT_DIR || process.cwd(), base, iM > -1 ? args[iM + 1] : null))) } catch (e) {
      console.log(`qa-auto: não consegui conferir (${String((e && e.message) || e).split('\n')[0].slice(0, 160)}). Siga com a revisão normal.`); process.exitCode = 1
    }
  }
}

module.exports = { aparenciaSolta, regrasSemTeste, telasDoDiff, capacidadesSemProva, amostraSemRegistros, resumo, conferirPasta }
