// node --test app/main-requires.teste.cjs — tudo o que o main.cjs pega de um módulo do app existe nele.
// Bug de 02/12/2026 (print do Matheus): um arquivo novo substituiu app/adaptadores/navegador.cjs, o main.cjs pedia
// criarNavegador de lá e o Atlas nem abria ("criarNavegador is not a function"). Este teste reprova isso antes de publicar.
'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

test('main.cjs: cada nome pedido com const { … } = require(\'./…\') existe no módulo', () => {
  const fonte = fs.readFileSync(path.join(__dirname, 'main.cjs'), 'utf8')
  const faltam = []
  let vistos = 0
  for (const m of fonte.matchAll(/const\s*\{([^}]+)\}\s*=\s*require\(\s*'(\.[^']+)'\s*\)/g)) {
    const arq = path.join(__dirname, m[2])
    let mod
    try { mod = require(arq) } catch (e) { if (/electron/i.test(String(e && e.message))) continue; throw e }
    for (const parte of m[1].split(',')) {
      const nome = parte.split(':')[0].trim()
      if (!nome) continue
      vistos++
      if (!(nome in mod)) faltam.push(`${m[2]} → ${nome}`)
    }
  }
  assert.ok(vistos > 20, `só ${vistos} nomes conferidos: a busca no main.cjs quebrou`)
  assert.deepEqual(faltam, [])
})

// Caso do Matheus (02/12/2026): a atualização automática e o socorro ligam ANTES de qualquer outro módulo do app, para que até
// uma versão que quebra ao abrir consiga baixar a correção sozinha. E o socorro se desliga no fim (o Atlas abriu).
test('main.cjs: atualização e socorro vêm antes de todo o resto, e o socorro termina no fim do arquivo', () => {
  const fonte = fs.readFileSync(path.join(__dirname, 'main.cjs'), 'utf8')
  const socorro = fonte.indexOf("process.on('uncaughtException', erroAoAbrir)")
  assert.ok(socorro > 0, 'o socorro não está ligado')
  const requires = [...fonte.matchAll(/require\('\.\/adaptadores\/([^']+)'\)/g)].map((m) => ({ nome: m[1], i: m.index }))
  const antes = requires.filter((r) => r.i < socorro).map((r) => r.nome)
  // servidor-endereco.cjs (04/12/2026) vem antes porque a atualização precisa do endereço do servidor; ele entra dentro de um
  // try: se faltar, o Atlas abre do mesmo jeito e o socorro continua valendo.
  assert.deepEqual(antes, ['atualizador.cjs', 'socorro-inicio.cjs', 'servidor-endereco.cjs'])
  assert.match(fonte, /try \{ const regra = require\('\.\/adaptadores\/servidor-endereco\.cjs'\)/)
  const fim = fonte.trimEnd().split('\n').slice(-3).join('\n')
  assert.match(fim, /socorro\.inicioOk\(\)/)
  assert.match(fim, /process\.removeListener\('uncaughtException', erroAoAbrir\)/)
})
