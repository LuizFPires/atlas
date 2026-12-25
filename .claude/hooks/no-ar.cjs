#!/usr/bin/env node
// O sistema no ar está na versão de agora? (Luiz, 25/12/2026 17h04, FIO.) A obra pediu ao dono "toque em Colocar no ar" com o
// sistema JÁ publicado na versão de agora. Antes de pedir isso (ou de dizer que um teste espera a publicação), rode:
//
//   node .claude/hooks/no-ar.cjs
//
// Saída (uma frase) e código:
//   0  = já está no ar com a versão de agora (a main): NÃO peça "Colocar no ar"; siga para o próximo passo de verdade.
//   10 = a main tem versão nova que ainda não está no ar: aí sim, o dono toca em "Colocar no ar" (ou "Publicar a versão nova").
//   20 = o sistema ainda não está no ar.
// Lê só .atlas/no-ar.json (o registro do Colocar no ar) e o git da obra. Não muda nada.
'use strict'
const fs = require('node:fs')
const path = require('node:path')
const { execFileSync } = require('node:child_process')

const RAIZ = process.env.CLAUDE_PROJECT_DIR || process.cwd()

function lerRegistro() {
  try { const j = JSON.parse(fs.readFileSync(path.join(RAIZ, '.atlas', 'no-ar.json'), 'utf8')); return j && typeof j === 'object' ? j : null } catch { return null }
}
function commitDa(ref) {
  try { return execFileSync('git', ['rev-parse', '--verify', '--quiet', `${ref}^{commit}`], { cwd: RAIZ, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim() || null } catch { return null }
}
function hora(iso) {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return ` (publicado em ${d.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}, horário de Brasília)`
}

const reg = lerRegistro()
const endereco = reg && typeof reg.endereco === 'string' && /^https:\/\/[\w.-]+/.test(reg.endereco) ? reg.endereco : null
if (!endereco) {
  console.log('O sistema ainda não está no ar: o dono coloca no ar pelo botão "Colocar no ar" do Atlas.')
  process.exit(20)
}
const noAr = typeof reg.commit === 'string' && /^[0-9a-f]{7,40}$/.test(reg.commit) ? reg.commit : null
// A main de verdade é a do GitHub (a linha faz o merge lá); sem ela, a local.
const main = commitDa('origin/main') || commitDa('main') || commitDa('HEAD')
if (noAr && main && (main === noAr || main.startsWith(noAr) || noAr.startsWith(main))) {
  console.log(`O sistema já está no ar com a versão de agora em ${endereco}${hora(reg.quando)}. Não peça "Colocar no ar": siga para o próximo passo de verdade (por exemplo, o teste de ponta a ponta no endereço no ar).`)
  process.exit(0)
}
// FIO (25/12/2026 18h41): commit só de documentos (docs/, PLAN e outros .md, prototipo/) não muda o sistema no ar.
const SO_DOCUMENTO = (f) => f.startsWith('docs/') || f.startsWith('.atlas/') || f.startsWith('prototipo/') || f.startsWith('posobra/') || /\.md$/i.test(f)
if (noAr && main) {
  try {
    const mudou = execFileSync('git', ['diff', '--name-only', noAr, main], { cwd: RAIZ, stdio: ['ignore', 'pipe', 'ignore'] }).toString().split('\n').map((x) => x.trim()).filter(Boolean)
    if (mudou.length > 0 && mudou.every(SO_DOCUMENTO)) {
      console.log(`O sistema já está no ar com a versão de agora em ${endereco}${hora(reg.quando)} (depois disso só mudaram documentos da obra, que não vão ao ar). Não peça "Colocar no ar" nem "Publicar a versão nova": siga para o próximo passo de verdade.`)
      process.exit(0)
    }
  } catch { /* sem o diff, segue a conferência de sempre */ }
}
if (noAr && main) {
  let nova = true
  try { execFileSync('git', ['merge-base', '--is-ancestor', main, noAr], { cwd: RAIZ, stdio: 'ignore' }); nova = false } catch { nova = true }
  if (!nova) {
    console.log(`O sistema já está no ar em ${endereco} com uma versão que inclui a main de agora${hora(reg.quando)}. Não peça "Colocar no ar".`)
    process.exit(0)
  }
}
console.log(`O sistema está no ar em ${endereco}${hora(reg.quando)}, e a main tem versão nova que ainda não está no ar: o dono toca em "Publicar a versão nova" no Atlas.`)
process.exit(10)
