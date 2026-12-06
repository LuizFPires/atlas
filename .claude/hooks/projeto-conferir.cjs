#!/usr/bin/env node
// Conferência do projeto da obra (projeto.md) por regra fixa, SEM IA (Luiz, 05/12/2026, revisão do agente revisor).
// O escritor escreve o projeto e todas as etapas seguem os nomes e as regras dele: projeto com buraco espalha o erro pela obra.
// Aqui a máquina confere o que é mecânico; o que reprovar vai para o revisor corrigir uma vez. A obra nunca para por causa disso.
// Uso: node .claude/hooks/projeto-conferir.cjs   → JSON { ok, faltas: [...], suposicoes: [...] }; sai com 1 se há faltas.
'use strict'
const fs = require('node:fs')
const path = require('node:path')

const PARTES = ['O que o sistema guarda', 'Quem pode ver e mudar', 'Regras', 'O que cada tela usa']
const MARCA = /\s*\(suposi[çc][ãa]o do Atlas\)\s*/i
const semMarcacao = (t) => String(t).replace(/\(\s*`[^`]*`\s*\)/g, '').replace(/[`*]/g, '').replace(/\s+/g, ' ').trim()
const comparavel = (t) => String(t).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')

/** telas.md gerado pelo Atlas ("1. Nome (celular): caminho …") → [{ nome, caminho }]. */
function telasDoTelasMd(md) {
  const telas = []
  for (const l of String(md || '').split(/\r?\n/)) {
    const m = /^\s*\d+\.\s+(.+?)\s+\((?:celular|computador)\):\s+(\S+)/.exec(l)
    if (m) telas.push({ nome: m[1].trim(), caminho: m[2] })
  }
  return telas
}

/** projeto.md + as telas aprovadas → { ok, faltas, suposicoes }. As faltas são frases prontas para mandar a quem corrige. */
function conferirProjeto(md, telas) {
  const linhasDoArquivo = String(md || '').split(/\r?\n/)
  const partes = new Map()
  let atual = null
  for (const l of linhasDoArquivo) {
    const t = /^##\s+(.+?)\s*$/.exec(l)
    if (t) { const nome = PARTES.find((p) => comparavel(t[1]).startsWith(comparavel(p))); atual = nome || null; if (nome && !partes.has(nome)) partes.set(nome, []); continue }
    const item = /^\s*[-*]\s+(.*)$/.exec(l)
    if (atual && item) partes.get(atual).push(item[1])
  }
  const faltas = []
  for (const p of PARTES) if (!partes.has(p) || partes.get(p).length === 0) faltas.push(`Falta a parte "${p}" (ou ela está vazia).`)

  const papeis = partes.get(PARTES[1]) || []
  if (papeis.length && !papeis.some((l) => /n[ãa]o entrou|sem entrar|visitante|de fora|n[ãa]o est[áa] logad/i.test(l))) faltas.push('"Quem pode ver e mudar" não diz o que vê quem ainda não entrou no sistema.')

  const vistos = new Set()
  for (const l of partes.get(PARTES[2]) || []) {
    const m = /^\*\*R(\d+)\.\*\*/.exec(l.trim())
    if (!m) { faltas.push(`Há regra sem número: "${semMarcacao(l).slice(0, 60)}". Toda regra começa com **R1.**, **R2.**…`); continue }
    if (vistos.has(m[1])) faltas.push(`A regra R${m[1]} aparece mais de uma vez.`)
    vistos.add(m[1])
    const corpo = l.replace(/^\*\*R\d+\.\*\*/, '')
    const deLimite = /\d|%|R\$|\b(nunca|m[áa]ximo|m[íi]nimo|acima|abaixo|pelo menos|no m[áa]ximo|at[ée] \w+ (dias|horas|vezes))\b/i.test(corpo.split(/exemplo:/i)[0])
    if (deLimite && !/exemplo:/i.test(corpo)) faltas.push(`A regra R${m[1]} fala de limite ou de número e não tem exemplo.`)
  }

  const usa = comparavel((partes.get(PARTES[3]) || []).join('\n'))
  for (const t of Array.isArray(telas) ? telas : []) {
    if (!t || typeof t.nome !== 'string') continue
    if (!usa.includes(comparavel(t.nome)) && !(t.caminho && usa.includes(comparavel(t.caminho)))) faltas.push(`A tela "${t.nome}" não aparece em "O que cada tela usa".`)
  }
  if (linhasDoArquivo.length > 150) faltas.push(`O projeto tem ${linhasDoArquivo.length} linhas; o limite é 120. Corte o que repete.`)

  const suposicoes = []
  for (const lista of partes.values()) for (const l of lista) if (MARCA.test(l)) suposicoes.push(semMarcacao(l.replace(MARCA, ' ')).slice(0, 160))
  return { ok: faltas.length === 0, faltas: faltas.slice(0, 12), suposicoes: suposicoes.slice(0, 30) }
}

if (require.main === module) {
  const cwd = process.env.CLAUDE_PROJECT_DIR || process.cwd()
  const ler = (n) => { try { return fs.readFileSync(path.join(cwd, n), 'utf8').slice(0, 400_000) } catch { return '' } }
  const r = conferirProjeto(ler('projeto.md'), telasDoTelasMd(ler('telas.md')))
  console.log(JSON.stringify(r, null, 2))
  process.exit(r.ok ? 0 : 1)
}

module.exports = { conferirProjeto, telasDoTelasMd, PARTES }
