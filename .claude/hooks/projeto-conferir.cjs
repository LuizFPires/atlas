#!/usr/bin/env node
// Conferência do projeto da obra (projeto.md) por regra fixa, SEM IA (Luiz, 05/12/2026, revisão do agente revisor).
// O escritor escreve o projeto uma vez e todas as etapas seguem os nomes e as regras dele: projeto com buraco espalha o erro pela
// obra inteira. Aqui a máquina confere o que é mecânico; o que exige leitura fica com o revisor.
// Uso na obra: node .claude/hooks/projeto-conferir.cjs   → JSON {bloqueia, ressalvas, suposicoes}; sai com 1 se bloqueia.
'use strict'
const fs = require('node:fs')
const path = require('node:path')

const PARTES = ['O que o sistema guarda', 'Quem pode ver e mudar', 'Regras', 'O que cada tela usa']
const RE_PEDE_EXEMPLO = /\d|%|R\$|\bnunca\b|\babaixo\b|\bacima\b|no máximo|no mínimo|pelo menos|menos de|mais de/i

/** projeto.md → as linhas de lista de cada uma das quatro partes. */
function partesDe(md) {
  const partes = Object.fromEntries(PARTES.map((p) => [p, null]))
  let atual = null
  for (const l of String(md || '').split(/\r?\n/)) {
    const t = /^##\s+(.+?)\s*$/.exec(l)
    if (t) { atual = PARTES.find((p) => t[1].toLowerCase().startsWith(p.toLowerCase())) || null; if (atual && partes[atual] === null) partes[atual] = []; continue }
    const item = /^\s*[-*]\s+(.+)$/.exec(l)
    if (atual && item) partes[atual].push(item[1].trim())
  }
  return partes
}

/** (texto do projeto.md, caminhos das telas aprovadas) → { bloqueia, ressalvas, suposicoes }. */
function conferirProjeto(md, telas) {
  const texto = String(md || '')
  const bloqueia = []
  const ressalvas = []
  const p = partesDe(texto)
  for (const nome of PARTES) if (!p[nome] || p[nome].length === 0) bloqueia.push(`Falta a parte "${nome}" (ou ela está vazia).`)

  const quem = p[PARTES[1]] || []
  if (quem.length > 0) {
    if (quem.length < 2) bloqueia.push('Em "Quem pode ver e mudar" só há um papel: diga também o que as outras pessoas podem e não podem.')
    else if (!quem.some((l) => /não entrou|sem entrar|de fora|visitante|qualquer pessoa/i.test(l))) bloqueia.push('Em "Quem pode ver e mudar" falta dizer o que vê quem não entrou no sistema.')
  }

  const regras = p[PARTES[2]] || []
  const numeros = []
  for (const r of regras) {
    const m = /^\*\*R(\d+)\.\*\*\s*(.*)$/.exec(r)
    if (!m) { bloqueia.push(`Regra sem número (toda regra começa com **R1.**, **R2.**…): "${r.slice(0, 60)}"`); continue }
    numeros.push(Number(m[1]))
    if (RE_PEDE_EXEMPLO.test(m[2]) && !/exemplo\s*:/i.test(m[2])) ressalvas.push(`A regra R${m[1]} tem conta ou limite e está sem exemplo com valores.`)
  }
  if (new Set(numeros).size !== numeros.length) bloqueia.push('Há número de regra repetido: cada regra tem o seu (R1, R2, R3…).')

  const usa = (p[PARTES[3]] || []).join('\n')
  for (const t of Array.isArray(telas) ? telas : []) {
    if (typeof t !== 'string' || !t) continue
    if (!usa.includes(t) && !usa.includes(path.posix.basename(t))) bloqueia.push(`A tela aprovada ${t} não aparece em "O que cada tela usa".`)
  }
  for (const n of new Set([...usa.matchAll(/\bR(\d+)\b/g)].map((m) => Number(m[1])))) {
    if (!numeros.includes(n)) bloqueia.push(`Uma tela cita a regra R${n}, que não existe em "Regras".`)
  }

  if (texto.split(/\r?\n/).length > 120) ressalvas.push('O projeto passou de 120 linhas: quem constrói lê o arquivo inteiro a cada etapa. Encurte.')
  return { bloqueia: bloqueia.slice(0, 20), ressalvas: ressalvas.slice(0, 20), suposicoes: (texto.match(/\(suposição do Atlas\)/gi) || []).length }
}

/** As telas da versão aprovada do protótipo (o mesmo que o Atlas usa para montar o plano). */
function telasAprovadas(cwd) {
  try {
    const atual = JSON.parse(fs.readFileSync(path.join(cwd, 'prototipo', 'atual.json'), 'utf8'))
    const versao = `v${String(Number(atual && atual.atual) || 1).padStart(3, '0')}`
    const meta = JSON.parse(fs.readFileSync(path.join(cwd, 'prototipo', 'versoes', versao, 'versao.json'), 'utf8'))
    return (Array.isArray(meta.telas) ? meta.telas : []).filter((t) => t && typeof t.id === 'string' && /^[a-z0-9][a-z0-9-]*$/.test(t.id)).map((t) => `prototipo/versoes/${versao}/telas/${t.id}.html`)
  } catch { return [] }
}

function conferirPasta(cwd) {
  let md = null
  try { md = fs.readFileSync(path.join(cwd, 'projeto.md'), 'utf8').slice(0, 400_000) } catch { md = null }
  if (md === null) return { bloqueia: ['O arquivo projeto.md não existe na pasta da obra.'], ressalvas: [], suposicoes: 0 }
  return conferirProjeto(md, telasAprovadas(cwd))
}

if (require.main === module) {
  const r = conferirPasta(process.env.CLAUDE_PROJECT_DIR || process.cwd())
  console.log(JSON.stringify(r, null, 2))
  process.exit(r.bloqueia.length ? 1 : 0)
}

module.exports = { conferirProjeto, conferirPasta, PARTES }
