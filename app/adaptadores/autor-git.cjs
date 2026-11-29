// Autor dos commits que o Atlas faz na obra do cliente (Guilherme, 29/11/2026).
//
// POR QUE: a Vercel do plano grátis (Hobby) BLOQUEIA o deploy quando o e-mail do commit não é de uma conta do GitHub ("Deployment
// Blocked: the commit email obra@atlas-ia.app.br could not be matched to a GitHub account"). O Atlas assinava tudo como
// "Atlas <obra@atlas-ia.app.br>", então nenhuma obra de cliente no plano grátis ia ao ar pelo GitHub.
// O QUE FAZ: os commits saem com o login do GitHub do PRÓPRIO cliente (o mesmo que o gh já usa para o push) e o e-mail
// "sem resposta" que o GitHub dá a toda conta (<id>+<login>@users.noreply.github.com). Esse e-mail é sempre reconhecido pelo GitHub
// e pela Vercel e não expõe o e-mail pessoal do cliente. O código da obra continua sendo do cliente, com o nome dele.
// Sem o gh logado, cai no autor antigo (a obra anda; o deploy pela Vercel é que pode travar até o GitHub ser ligado).
'use strict'
const fs = require('node:fs')
const path = require('node:path')
const { execFile, execFileSync } = require('node:child_process')

const PADRAO = Object.freeze({ nome: 'Atlas', email: 'obra@atlas-ia.app.br' })
const ARQUIVO = 'autor-git.json'
const ARGS = ['api', 'user', '--jq', '[.id, .login] | @tsv']
const OPC = { timeout: 15_000, windowsHide: true, encoding: 'utf8' }
const LOGIN = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/
const EMAIL = /^\d{1,12}\+[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})@users\.noreply\.github\.com$/

/** Saída do `gh api user` ("123\tlogin") -> { nome, email } ou null. */
function autorDaSaida(saida) {
  const m = /^(\d{1,12})\s+(\S+)\s*$/.exec(String(saida ?? '').trim())
  if (!m || !LOGIN.test(m[2])) return null
  return { nome: m[2], email: `${m[1]}+${m[2]}@users.noreply.github.com` }
}
const valido = (a) => (a && typeof a === 'object' && LOGIN.test(String(a.nome)) && EMAIL.test(String(a.email)) ? { nome: a.nome, email: a.email } : null)

/** O autor guardado (lido na hora, sem rede); sem nada guardado, o autor antigo do Atlas. */
function autorSalvo(dir) {
  try { return valido(JSON.parse(fs.readFileSync(path.join(dir, ARQUIVO), 'utf8'))) || PADRAO } catch { return PADRAO }
}
function guardar(dir, a) {
  try { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, ARQUIVO), JSON.stringify(a)) } catch { /* sem disco: fica o padrão */ }
}
const semAspas = (gh) => String(gh || 'gh').replace(/^"|"$/g, '')

/** Pergunta ao gh quem está logado e guarda (em segundo plano). Devolve o autor ou null. */
function atualizarAutor(dir, gh = 'gh', exec = execFile) {
  return new Promise((ok) => {
    try {
      exec(semAspas(gh), ARGS, OPC, (erro, saida) => {
        const a = erro ? null : autorDaSaida(saida)
        if (a) guardar(dir, a)
        ok(a)
      })
    } catch { ok(null) }
  })
}

/** Antes de a linha commitar: se ainda não há autor guardado, pergunta ao gh na hora (uma vez só). */
function garantirAutor(dir, gh = 'gh', execSync = execFileSync) {
  const atual = autorSalvo(dir)
  if (atual !== PADRAO) return atual
  try { const a = autorDaSaida(execSync(semAspas(gh), ARGS, OPC)); if (a) { guardar(dir, a); return a } } catch { /* gh sem login */ }
  return PADRAO
}

module.exports = { PADRAO, autorDaSaida, autorSalvo, atualizarAutor, garantirAutor }
