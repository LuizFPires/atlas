// Só a versão principal vai para a Vercel pelo GitHub (Guilherme, 29/11/2026: a obra bateu as 100 publicações por dia do plano
// grátis; cada envio de qualquer ramo de trabalho virava uma publicação de prévia, e prévias contam no limite).
// O QUE FAZ: garante o framework da obra (garantirFramework, abaixo) e, no vercel.json, da obra `git.deploymentEnabled` = { "**": false, "main": true, "master": true }.
// Pela regra da Vercel, se algum padrão que casa com o ramo é true, publica: então main/master publicam e os outros ramos não
// criam publicação nenhuma (nem cancelada). O "Colocar no ar" do Atlas (vercel deploy --prod) não depende disso.
// Antes era só uma instrução no kit (o agente podia esquecer). Nunca apaga o resto do vercel.json; JSON quebrado não é tocado;
// se o cliente já escolheu outra regra de ramos, vale a dele.
'use strict'
const fs = require('node:fs')
const path = require('node:path')

const REGRA = Object.freeze({ '**': false, main: true, master: true })

/** Garante a regra na pasta da obra. `criar`: cria o vercel.json se não houver. Devolve 'criado' | 'ajustado' | 'ja-tinha' | 'sem-arquivo' | 'invalido'. */
function garantirSoMain(cwd, { criar = false } = {}) {
  const arq = path.join(cwd, 'vercel.json')
  let atual = null
  try {
    const st = fs.lstatSync(arq)
    if (!st.isFile() || st.isSymbolicLink()) return 'invalido'
    atual = JSON.parse(fs.readFileSync(arq, 'utf8'))
  } catch (e) {
    if (e && e.code === 'ENOENT') {
      if (!criar) return 'sem-arquivo'
      fs.writeFileSync(arq, JSON.stringify({ $schema: 'https://openapi.vercel.sh/vercel.json', git: { deploymentEnabled: { ...REGRA } } }, null, 2) + '\n')
      return 'criado'
    }
    return 'invalido'
  }
  if (!atual || typeof atual !== 'object' || Array.isArray(atual)) return 'invalido'
  const git = atual.git && typeof atual.git === 'object' && !Array.isArray(atual.git) ? atual.git : {}
  if (git.deploymentEnabled !== undefined) return 'ja-tinha'
  atual.git = { ...git, deploymentEnabled: { ...REGRA } }
  fs.writeFileSync(arq, JSON.stringify(atual, null, 2) + '\n')
  return 'ajustado'
}

// Framework (Eduardo, 01/12/2026): projeto da Vercel criado sem framework ("Other") procura a pasta public e a obra Vite grava
// em dist: a publicação pelo GitHub falha com 'No Output Directory named "public"'. O `framework` no vercel.json vale para toda
// publicação, pelo Atlas e pelo GitHub, qualquer que seja o ajuste do projeto. Só Vite e Next; o que a obra já escolheu vale.
const FRAMEWORKS = [['next', 'nextjs'], ['vite', 'vite']]

/** Garante o framework no vercel.json da obra. Devolve 'definido' | 'ja-tinha' | 'sem-framework' | 'sem-arquivo' | 'invalido'. */
function garantirFramework(cwd) {
  const arq = path.join(cwd, 'vercel.json')
  let atual
  try {
    const st = fs.lstatSync(arq)
    if (!st.isFile() || st.isSymbolicLink()) return 'invalido'
    atual = JSON.parse(fs.readFileSync(arq, 'utf8'))
  } catch (e) { return e && e.code === 'ENOENT' ? 'sem-arquivo' : 'invalido' }
  if (!atual || typeof atual !== 'object' || Array.isArray(atual)) return 'invalido'
  if ('framework' in atual || 'outputDirectory' in atual || 'builds' in atual) return 'ja-tinha'
  let deps
  try {
    const pk = JSON.parse(fs.readFileSync(path.join(cwd, 'package.json'), 'utf8'))
    deps = { ...(pk && pk.dependencies), ...(pk && pk.devDependencies) }
  } catch { return 'sem-framework' }
  const achado = FRAMEWORKS.find(([pacote]) => Object.prototype.hasOwnProperty.call(deps, pacote))
  if (!achado) return 'sem-framework'
  atual.framework = achado[1]
  fs.writeFileSync(arq, JSON.stringify(atual, null, 2) + '\n')
  return 'definido'
}

/** A obra usa a Vercel? (já foi ligada pelo "Colocar no ar" ou já tem vercel.json) */
const usaVercel = (cwd) => fs.existsSync(path.join(cwd, 'vercel.json')) || fs.existsSync(path.join(cwd, '.vercel', 'project.json'))

module.exports = { garantirSoMain, garantirFramework, usaVercel, REGRA }
