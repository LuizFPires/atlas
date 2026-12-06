#!/usr/bin/env node
// Conferência da fundação da obra, por código, sem IA (Luiz, 06/12/2026).
// O Atlas grava a base do sistema ao começar a obra (app/adaptadores/fundacao.cjs) e deixa .atlas/fundacao.json com
// "conferida": false. Este script instala as peças, monta e testa UMA vez, e responde em uma linha.
// Uso (a /construir roda antes da primeira etapa):  node .claude/hooks/fundacao.cjs
//   fundacao: nada a fazer            → obra sem fundação nova, ou já conferida
//   fundacao: pronta. …git add …      → guarde no git o que a linha mostra
//   fundacao: falhou ao <passo>. …    → a obra segue; a primeira etapa acerta a base
'use strict'
const fs = require('node:fs')
const path = require('node:path')
const cp = require('node:child_process')

const PASSOS = [['instalar', ['install', '--no-audit', '--no-fund'], 420000], ['montar', ['run', 'build'], 180000], ['testar', ['test'], 180000]]

function rodarDeVerdade(cmd, args, cwd, limite) {
  const win = process.platform === 'win32'
  const r = cp.spawnSync(win ? `${cmd}.cmd` : cmd, args, { cwd, encoding: 'utf8', timeout: limite, maxBuffer: 20_000_000, shell: win, env: { ...process.env, CI: '1' } })
  return { ok: r.status === 0, saida: `${r.stdout || ''}\n${r.stderr || ''}${r.error ? `\n${r.error.message}` : ''}` }
}

function lerRegistro(cwd) {
  try {
    const arq = path.join(cwd, '.atlas', 'fundacao.json')
    for (const p of [path.join(cwd, '.atlas'), arq]) if (fs.lstatSync(p).isSymbolicLink()) return null
    const r = JSON.parse(fs.readFileSync(arq, 'utf8'))
    return r && typeof r === 'object' && Array.isArray(r.arquivos) ? { arq, r } : null
  } catch { return null }
}

/** { estado: 'nada' } | { estado: 'pronta', arquivos } | { estado: 'falhou', passo, saida }. Roda no máximo uma vez por obra. */
function conferir(cwd, { rodar = rodarDeVerdade } = {}) {
  const reg = lerRegistro(cwd)
  if (!reg || reg.r.conferida !== false) return { estado: 'nada' }
  const marcar = (conferida) => { try { fs.writeFileSync(reg.arq, JSON.stringify({ ...reg.r, conferida }, null, 2) + '\n') } catch { /* sem disco: a linha segue */ } }
  for (const [passo, args, limite] of PASSOS) {
    let r
    try { r = rodar('npm', args, cwd, limite) } catch (e) { r = { ok: false, saida: String((e && e.message) || e) } }
    if (!r || !r.ok) {
      marcar('falhou')
      return { estado: 'falhou', passo, saida: String((r && r.saida) || '').trim().slice(-1500) }
    }
  }
  marcar(true)
  const arquivos = reg.r.arquivos.filter((a) => typeof a === 'string' && /^[\w.@/-]+$/.test(a) && !a.includes('..') && !a.startsWith('.atlas'))
  if (fs.existsSync(path.join(cwd, 'package-lock.json'))) arquivos.push('package-lock.json')
  return { estado: 'pronta', arquivos }
}

function linhaDoResultado(r) {
  if (r.estado === 'pronta') return `fundacao: pronta. O sistema já abre e os testes passam. Guarde no git: git add ${r.arquivos.join(' ')}`
  if (r.estado === 'falhou') return `fundacao: falhou ao ${r.passo}. A obra segue: a primeira etapa acerta a base. Fim da saída:\n${r.saida}`
  return 'fundacao: nada a fazer'
}

if (require.main === module) {
  process.stdout.write(linhaDoResultado(conferir(process.env.CLAUDE_PROJECT_DIR || process.cwd())) + '\n')
}

module.exports = { conferir, linhaDoResultado }
