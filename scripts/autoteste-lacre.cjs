// Prova o LACRE do Atlas instalado (contra pirataria, 04/12/2026). Roda nos dois instaladores, antes de publicar.
//   node scripts/autoteste-lacre.cjs <Atlas executável> <pasta resources>
//
// 1. O Atlas instalado, sem mexer em nada, ABRE e fica aberto. (Se o lacre estragasse a abertura, pararia aqui e nada é publicado.)
// 2. Troca UMA letra de um comentário dentro do pacote (o programa continuaria funcionando igual): o Atlas NÃO pode abrir.
// 3. Devolve o pacote como estava e confere que abre de novo.
'use strict'
const fs = require('node:fs')
const path = require('node:path')
const { spawn, spawnSync } = require('node:child_process')

const [exe, recursos] = process.argv.slice(2)
if (!exe || !recursos || !fs.existsSync(exe) || !fs.existsSync(recursos)) { console.error('uso: autoteste-lacre.cjs <executável> <pasta resources>'); process.exit(2) }
const ESPERA_MS = Number(process.env.LACRE_ESPERA_MS || 20000)
const MARCA = Buffer.from('enquanto o Atlas abre') // comentário do app/main.cjs: trocar uma letra não muda o programa
const nomeProc = path.basename(exe).replace(/\.exe$/i, '')

const matarTodos = () => {
  if (process.platform === 'win32') spawnSync('taskkill', ['/F', '/T', '/IM', `${nomeProc}.exe`], { stdio: 'ignore' })
  else spawnSync('pkill', ['-x', nomeProc], { stdio: 'ignore' })
}
const dormir = (ms) => new Promise((r) => setTimeout(r, ms))

/** Abre o Atlas e diz se ele continua aberto depois da espera. */
async function ficaAberto() {
  matarTodos(); await dormir(1500)
  let saiu = null
  const p = spawn(exe, [], { stdio: 'ignore', env: { ...process.env, ELECTRON_RUN_AS_NODE: undefined } })
  p.on('exit', (c, s) => { saiu = c ?? s ?? 'saiu' })
  p.on('error', (e) => { saiu = String(e && e.message) })
  await dormir(ESPERA_MS)
  const aberto = saiu === null
  matarTodos(); await dormir(1500)
  return { aberto, saiu }
}

async function main() {
  const pacotes = fs.readdirSync(recursos).filter((n) => /\.asar$/.test(n)).map((n) => path.join(recursos, n))
  if (!pacotes.length) throw new Error('não achei o pacote (.asar) em ' + recursos)
  const alvo = pacotes.map((arq) => ({ arq, dados: fs.readFileSync(arq) })).map((x) => ({ ...x, i: x.dados.indexOf(MARCA) })).find((x) => x.i >= 0)
  if (!alvo) throw new Error('não achei o trecho de teste dentro do pacote: o autoteste precisa ser atualizado')

  const a = await ficaAberto()
  console.log(`1. Atlas intacto abre: ${a.aberto ? 'sim' : 'NÃO (saiu: ' + a.saiu + ')'}`)
  if (!a.aberto) throw new Error('o Atlas instalado não abre (antes de qualquer alteração)')

  const mexido = Buffer.from(alvo.dados)
  mexido[alvo.i] = mexido[alvo.i] === 0x65 ? 0x45 : 0x65 // "e" <-> "E"
  let b
  try {
    fs.writeFileSync(alvo.arq, mexido)
    b = await ficaAberto()
  } finally { fs.writeFileSync(alvo.arq, alvo.dados) }
  console.log(`2. Atlas com UMA letra trocada em ${path.basename(alvo.arq)} abre: ${b.aberto ? 'SIM (lacre não funcionou)' : 'não (saiu: ' + b.saiu + ')'}`)
  if (b.aberto) throw new Error('o lacre não funcionou: o Atlas abriu com o pacote alterado')

  const c = await ficaAberto()
  console.log(`3. Pacote devolvido, Atlas abre de novo: ${c.aberto ? 'sim' : 'NÃO'}`)
  if (!c.aberto) throw new Error('depois de devolver o pacote, o Atlas não abriu')
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, '\n## Lacre do pacote\n- Atlas intacto abre: **sim**\n- Com uma letra trocada no pacote: **não abre**\n- Pacote devolvido: **abre**\n')
}
main().then(() => process.exit(0), (e) => { matarTodos(); console.error('LACRE: ' + (e && e.message)); process.exit(1) })
