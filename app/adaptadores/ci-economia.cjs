// Minutos grátis do GitHub Actions com economia GARANTIDA (Luiz, 29/11/2026). Em repositório privado o plano grátis dá um tanto de
// minutos por mês. O CI que a linha cria costuma rodar em `push` (qualquer ramo) E em `pull_request`: cada mudança num PR roda
// DUAS vezes, e uma execução nova não cancela a anterior. Aqui o Atlas acerta isso sozinho, antes de cada rodada da linha:
//  - `push` só na main/master (os ramos de trabalho já rodam pelo PR);
//  - `concurrency` com cancel-in-progress: uma execução nova do mesmo ramo cancela a velha.
// Só mexe nas formas simples e conhecidas (texto exato); qualquer outra forma fica como está (o cliente pode ter escolhido assim).
'use strict'
const fs = require('node:fs')
const path = require('node:path')

const CONCORRENCIA = 'concurrency:\n  group: ${{ github.workflow }}-${{ github.ref }}\n  cancel-in-progress: true\n'
const ON_LISTA = /^on:\s*\[\s*(push\s*,\s*pull_request|pull_request\s*,\s*push)\s*\]\s*$/m
const ON_BLOCO = /^on:\s*\n((?:[ \t]+.*\n|\s*\n)*)/m

/** Ajusta o texto de um workflow. Devolve o texto novo (ou o mesmo, se não for uma forma conhecida). */
function economizarWorkflow(texto) {
  let t = String(texto).replace(/\r\n/g, '\n')
  let mudou = false
  if (ON_LISTA.test(t)) {
    t = t.replace(ON_LISTA, 'on:\n  push:\n    branches: [main, master]\n  pull_request:')
    mudou = true
  } else {
    const m = ON_BLOCO.exec(t)
    if (m) {
      const bloco = m[1]
      // `  push:` sem nada por baixo (ou só `pull_request` depois): acrescenta o filtro de ramos.
      const novo = bloco.replace(/^( {2})push:[ \t]*\n(?!\1[ \t]+\S)/m, '$1push:\n$1  branches: [main, master]\n')
      if (novo !== bloco && /pull_request/.test(bloco)) { t = t.replace(bloco, novo); mudou = true }
    }
  }
  if ((mudou || /pull_request/.test(t)) && !/^concurrency:/m.test(t) && /^on:/m.test(t) && /^jobs:/m.test(t)) {
    t = t.replace(/^jobs:/m, `${CONCORRENCIA}\njobs:`)
    mudou = true
  }
  return mudou ? t : String(texto)
}

/** Passa por .github/workflows/*.yml|yaml da obra. Devolve os nomes ajustados. Nunca segue link. */
function economizarCi(cwd) {
  const dir = path.join(cwd, '.github', 'workflows')
  let nomes = []
  try { nomes = fs.readdirSync(dir).filter((n) => /\.ya?ml$/.test(n)) } catch { return [] }
  const ajustados = []
  for (const n of nomes) {
    const f = path.join(dir, n)
    try {
      const st = fs.lstatSync(f)
      if (!st.isFile() || st.isSymbolicLink() || st.size > 200_000) continue
      const antes = fs.readFileSync(f, 'utf8')
      const depois = economizarWorkflow(antes)
      if (depois !== antes) { fs.writeFileSync(f, depois); ajustados.push(n) }
    } catch { /* arquivo estranho: fica como está */ }
  }
  return ajustados
}

module.exports = { economizarWorkflow, economizarCi }
