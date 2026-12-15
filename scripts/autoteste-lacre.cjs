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
// Espera o Atlas sumir de verdade (até 15 s): um processo que ainda segura a trava de "uma janela só" faz o novo sair com 0
// em seguida, e o teste lia isso como "não abre" (falhou assim 2 vezes em 15/12/2026, sem relação com a mudança testada).
const aindaRodando = () => {
  if (process.platform !== 'win32') return spawnSync('pgrep', ['-x', nomeProc]).status === 0
  const r = spawnSync('tasklist', ['/FI', `IMAGENAME eq ${nomeProc}.exe`, '/NH'], { encoding: 'utf8' })
  return String(r.stdout || '').toLowerCase().includes(`${nomeProc.toLowerCase()}.exe`)
}
async function matarEEsperar() {
  matarTodos()
  for (let i = 0; i < 30 && aindaRodando(); i++) { await dormir(500); if (i % 6 === 5) matarTodos() }
  await dormir(1500)
}

/** Abre o Atlas e diz se ele continua aberto depois da espera. */
async function ficaAberto() {
  await matarEEsperar()
  let saiu = null
  const p = spawn(exe, [], { stdio: 'ignore', env: { ...process.env, ELECTRON_RUN_AS_NODE: undefined } })
  p.on('exit', (c, s) => { saiu = c ?? s ?? 'saiu' })
  p.on('error', (e) => { saiu = String(e && e.message) })
  await dormir(ESPERA_MS)
  const aberto = saiu === null
  await matarEEsperar()
  return { aberto, saiu }
}

async function main() {
  const pacotes = fs.readdirSync(recursos).filter((n) => /\.asar$/.test(n)).map((n) => path.join(recursos, n))
  if (!pacotes.length) throw new Error('não achei o pacote (.asar) em ' + recursos)
  const alvo = pacotes.map((arq) => ({ arq, dados: fs.readFileSync(arq) })).map((x) => ({ ...x, i: x.dados.indexOf(MARCA) })).find((x) => x.i >= 0)
  if (!alvo) throw new Error('não achei o trecho de teste dentro do pacote: o autoteste precisa ser atualizado')

  // Abrir intacto e reabrir no fim: uma segunda chance se sair com 0 (a trava de uma janela só), nunca no teste do pacote mexido.
  const abrirComChance = async () => { const r = await ficaAberto(); return r.aberto || r.saiu !== 0 ? r : ficaAberto() }
  const a = await abrirComChance()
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

  const c = await abrirComChance()
  console.log(`3. Pacote devolvido, Atlas abre de novo: ${c.aberto ? 'sim' : 'NÃO'}`)
  if (!c.aberto) throw new Error('depois de devolver o pacote, o Atlas não abriu')
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, '\n## Lacre do pacote\n- Atlas intacto abre: **sim**\n- Com uma letra trocada no pacote: **não abre**\n- Pacote devolvido: **abre**\n')
}
main().then(() => process.exit(0), (e) => { matarTodos(); console.error('LACRE: ' + (e && e.message)); process.exit(1) })
