// Conferência automática, parte A (Luiz, 04/12/2026, "os dois"): quando a obra dá uma mudança como pronta sem a conferência ao
// vivo, o próprio Atlas monta o sistema neste computador, liga e abre a tela inicial. Não gasta nada do Claude do cliente.
'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { criarAbrirSistema } = require('./abrir-sistema.cjs')

/** Obra de mentira com "build" e "preview" de verdade (processos reais): o preview é um servidor http mínimo. */
function obra({ build = 'node -e "process.exit(0)"', pagina = '<html><body><h1>Agenda da Barbearia</h1><p>Horários de hoje</p></body></html>', preview = null, scripts = undefined } = {}) {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-abrir-'))
  const dir = path.join(raiz, 'barbearia')
  fs.mkdirSync(dir)
  fs.writeFileSync(path.join(dir, 'servidor.cjs'), `const i = process.argv.indexOf('--port'); require('node:http').createServer((q, r) => { r.setHeader('content-type', 'text/html'); r.end(${JSON.stringify(pagina)}) }).listen(Number(process.argv[i + 1]), '127.0.0.1')\n`)
  fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ name: 'barbearia', scripts: scripts ?? { build, preview: preview ?? 'node servidor.cjs' } }))
  return { raiz, dir }
}
/** Navegador de mentira: busca a página de verdade pelo endereço e devolve o HTML (o de verdade é o print-sistema.cjs). */
const capturar = async ({ url }) => ({ png: Buffer.from('PNG-DE-MENTIRA'), html: await (await fetch(url)).text(), endereco: url, titulo: '' })

test('monta, liga neste computador, abre a tela inicial e desliga: "abriu", com o print', async () => {
  const { raiz } = obra()
  const visto = []
  const abrir = criarAbrirSistema({ raiz, capturar: async (o) => { visto.push(o.url); return capturar(o) } })
  const r = await abrir('barbearia')
  assert.equal(r.estado, 'abriu')
  assert.ok(Buffer.isBuffer(r.print) && r.print.length > 0)
  assert.match(visto[0], /^http:\/\/localhost:\d+\/$/)
  // o servidor foi desligado no fim
  await assert.rejects(fetch(visto[0]), 'o sistema não fica ligado depois da conferência')
})

test('tela inicial em branco: "com-erro" (o sistema abre, mas não mostra nada)', async () => {
  const { raiz } = obra({ pagina: '<html><body><div id="root"></div><script>1</script></body></html>' })
  const r = await criarAbrirSistema({ raiz, capturar })('barbearia')
  assert.deepEqual([r.estado, r.motivo], ['com-erro', 'tela-vazia'])
})

test('não monta (build falha) ou não liga: "nao-abriu" com o motivo, sem travar e sem deixar processo', async () => {
  const a = obra({ build: 'node -e "process.exit(3)"' })
  assert.deepEqual(await criarAbrirSistema({ raiz: a.raiz, capturar })('barbearia'), { estado: 'nao-abriu', motivo: 'nao-montou' })
  const b = obra({ preview: 'node -e "process.exit(1)"' })
  assert.deepEqual(await criarAbrirSistema({ raiz: b.raiz, capturar, limites: { subir: 3000 } })('barbearia'), { estado: 'nao-abriu', motivo: 'nao-ligou' })
  const c = obra({ scripts: { dev: 'x' } })
  assert.deepEqual(await criarAbrirSistema({ raiz: c.raiz, capturar })('barbearia'), { estado: 'nao-abriu', motivo: 'sem-comando' })
})

test('sem navegador no computador ou pasta de fora: "nao-abriu", nunca erro solto', async () => {
  const { raiz } = obra()
  assert.deepEqual(await criarAbrirSistema({ raiz, capturar: async () => { throw new Error('sem-navegador') } })('barbearia'), { estado: 'nao-abriu', motivo: 'sem-navegador' })
  assert.deepEqual(await criarAbrirSistema({ raiz, capturar })('../fora'), { estado: 'nao-abriu', motivo: 'pasta-invalida' })
})

// Luiz (26/12/2026, FIO): a conferência montava sem o banco e o print era a tela "ainda não está ligado ao banco".
test('monta com as configurações públicas do banco; se não der para ler, monta assim mesmo', async () => {
  const { raiz, dir } = obra({ build: `node -e "require('fs').writeFileSync('visto.txt', process.env.VITE_SUPABASE_URL || 'sem')"` })
  await criarAbrirSistema({ raiz, capturar, configurar: async () => ({ VITE_SUPABASE_URL: 'https://banco.supabase.co' }) })('barbearia')
  assert.equal(fs.readFileSync(path.join(dir, 'visto.txt'), 'utf8'), 'https://banco.supabase.co')
  const r = await criarAbrirSistema({ raiz, capturar, configurar: async () => { throw new Error('sem rede') } })('barbearia')
  assert.equal(r.estado, 'abriu')
  assert.equal(fs.readFileSync(path.join(dir, 'visto.txt'), 'utf8'), 'sem')
})
