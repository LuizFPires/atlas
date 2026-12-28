// Teste do Retomar (node --test app/adaptadores/*.teste.cjs). Linha de produção simulada.
'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { criarRetomar } = require('./retomar.cjs')
const { criarPainel } = require('./painel.cjs')
const { criarConstrucao } = require('./construcao.cjs')
const { criarModo } = require('./modo.cjs')

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-retomar-'))
const ETAPAS = [{ n: 'M1', nome: 'Base', desc: 'a' }, { n: 'M2', nome: 'Agenda', desc: 'b' }]

function montar(cota) {
  const raiz = tmp(); const home = tmp()
  const modos = criarModo({ raiz })
  let religadas = 0
  const construcao = criarConstrucao({
    raiz, home, modos, claudeEstado: async () => ({ conectado: true }), resolver: () => ({ cmd: 'x' }),
    iniciarFluxo: () => { religadas++; let t; return { parar: () => t({ codigo: null, parado: true }), fim: new Promise((r) => { t = r }) } },
  })
  const painel = criarPainel({ raiz, home, modos, construcao, shell: {}, kitDir: path.join(raiz, 'sem-kit') })
  return { raiz, construcao, painel, retomar: criarRetomar({ raiz, painel, cota, construcao }), religadas: () => religadas }
}

test('acha a obra parada pelo PLAN; sem obra => null; obra rodando não é parada', async () => {
  const { raiz, construcao, retomar } = montar()
  assert.equal(await retomar.obraEmAndamento(), null)
  fs.mkdirSync(path.join(raiz, 'barbearia'))
  await construcao.iniciar('barbearia', 'Barbearia do Zé', 'automatico', ETAPAS)
  assert.equal(await retomar.obraEmAndamento(), null) // linha rodando agora
  construcao.encerrar()
  await new Promise((r) => setImmediate(r))
  const o = await retomar.obraEmAndamento()
  assert.equal(o.nome, 'Barbearia do Zé'); assert.equal(o.pasta, 'barbearia'); assert.equal(o.pct, 0)
  assert.deepEqual(o.etapa, { n: 1, nome: 'Base' }); assert.ok(o.paradaEm)
  assert.equal(o.religaSozinha, true) // fechou trabalhando: o vigia religa e a tela avisa
  fs.writeFileSync(path.join(raiz, 'barbearia', '.atlas', 'estado.json'), JSON.stringify({ pausada: true }))
  assert.equal((await retomar.obraEmAndamento()).religaSozinha, undefined)
})

test('obra concluída (100%) não aparece', async () => {
  const { raiz, construcao, retomar } = montar()
  fs.mkdirSync(path.join(raiz, 'o'))
  await construcao.iniciar('o', 'O', 'automatico', ETAPAS)
  construcao.encerrar()
  const arq = path.join(raiz, 'o', 'PLAN.md')
  fs.writeFileSync(arq, fs.readFileSync(arq, 'utf8').replace(/\[ \]/g, '[x]'))
  assert.equal(await retomar.obraEmAndamento(), null)
})

test('continuar religa a linha e retoma pela cota só quando renovada', async () => {
  const chamadas = []
  const cota = { ler: async () => ({ esgotada: true, renovada: true }), retomar: async (p) => chamadas.push(`cota:${p}`) }
  const { raiz, construcao, retomar, religadas } = montar(cota)
  fs.mkdirSync(path.join(raiz, 'o'))
  await construcao.iniciar('o', 'O', 'automatico', ETAPAS)
  construcao.encerrar()
  await new Promise((r) => setImmediate(r))
  fs.writeFileSync(path.join(raiz, 'o', '.atlas', 'linha.json'), JSON.stringify({ estado: 'parou', motivo: 'cota' }))
  await retomar.continuar({ pasta: 'o' })
  assert.deepEqual(chamadas, ['cota:o'])
  assert.equal(religadas(), 2)
  await assert.rejects(retomar.continuar({ pasta: '../fora' }), /obra-invalida/)
})

test('paradas: todas as obras paradas, a mais recente primeiro (obraEmAndamento é a primeira delas)', async () => {
  const { raiz, construcao, retomar } = montar()
  assert.deepEqual(await retomar.paradas(), [])
  for (const p of ['velha', 'nova']) {
    fs.mkdirSync(path.join(raiz, p)); await construcao.iniciar(p, p === 'velha' ? 'Velha' : 'Nova', 'automatico', ETAPAS)
    construcao.encerrar()
    await new Promise((r) => setImmediate(r))
  }
  const antes = new Date(Date.now() - 3600_000)
  fs.utimesSync(path.join(raiz, 'velha', 'PLAN.md'), antes, antes)
  try { fs.utimesSync(path.join(raiz, 'velha', '.atlas', 'linha.json'), antes, antes) } catch { /* sem linha.json */ }
  const l = await retomar.paradas()
  assert.deepEqual(l.map((o) => o.pasta), ['nova', 'velha'])
  assert.equal((await retomar.obraEmAndamento()).pasta, 'nova')
})

// ZOE CLINIC (Luiz, 18/12/2026): a nuvem fez do M1 ao M8 com o computador desligado, e a tela mostrava 0%.
test('obra com a nuvem: mostra o avanço que a nuvem fez (PLAN da main do GitHub) e até onde ela chegou', async () => {
  const { raiz, construcao, painel } = montar()
  fs.mkdirSync(path.join(raiz, 'zoe'))
  await construcao.iniciar('zoe', 'ZOE CLINIC', 'automatico', ETAPAS)
  construcao.encerrar(); await new Promise((r) => setImmediate(r))
  fs.writeFileSync(path.join(raiz, 'zoe', '.atlas', 'nuvem.json'), JSON.stringify({ repo: 'a/zoe' }))
  const local = fs.readFileSync(path.join(raiz, 'zoe', 'PLAN.md'), 'utf8')
  const [antesM2, depois] = local.split(/(?=^## Milestone 2\b)/m)
  const daNuvem = antesM2.replace(/- \[ \]/g, '- [x]') + (depois ?? '')
  const r = criarRetomar({ raiz, painel, construcao, planoDaNuvem: async (p) => (p === 'zoe' ? daNuvem : null) })
  const o = await r.obraEmAndamento()
  assert.equal(o.pct, 0)
  assert.ok(o.nuvem && o.nuvem.pct > 0)
  assert.deepEqual(o.nuvem.etapa, { n: 1, nome: 'Base' })
  const sem = await criarRetomar({ raiz, painel, construcao, planoDaNuvem: async () => local }).obraEmAndamento()
  assert.equal(sem.nuvem, undefined, 'nuvem sem avanço a mais: nada muda')
})

// Luiz, 18/12/2026 19h15 (opção A): a nuvem está com a obra agora? A tela oferece deixar lá em vez de pedir de volta.
test('obra com a nuvem trabalhando agora: vem marcada; sem nuvem.json nem pergunta', async () => {
  const { raiz, construcao, painel } = montar()
  fs.mkdirSync(path.join(raiz, 'carta'))
  await construcao.iniciar('carta', 'Carta Viva', 'automatico', ETAPAS)
  construcao.encerrar(); await new Promise((r) => setImmediate(r))
  const perguntas = []
  const naNuvemAgora = async (p) => { perguntas.push(p); return true }
  assert.equal((await criarRetomar({ raiz, painel, construcao, naNuvemAgora }).obraEmAndamento()).naNuvemAgora, undefined)
  assert.deepEqual(perguntas, [])
  fs.writeFileSync(path.join(raiz, 'carta', '.atlas', 'nuvem.json'), JSON.stringify({ repo: 'a/carta' }))
  assert.equal((await criarRetomar({ raiz, painel, construcao, naNuvemAgora }).obraEmAndamento()).naNuvemAgora, true)
  assert.equal((await criarRetomar({ raiz, painel, construcao, naNuvemAgora: async () => { throw new Error('rede') } }).obraEmAndamento()).naNuvemAgora, undefined)
})

// Luiz (26/12/2026 07h23, Igor): ao abrir de novo, a tela já vem com o aviso do que fazer, não com o botão que vai falhar.
test('obra que não conseguiu trazer o que a nuvem fez: a parada já diz a causa; sem a espera, não diz', async () => {
  const { raiz, construcao, painel } = montar()
  const retomar = criarRetomar({ raiz, painel, construcao, contaGithub: () => 'igor-exemplo' })
  fs.mkdirSync(path.join(raiz, 'o'))
  await construcao.iniciar('o', 'O', 'automatico', ETAPAS)
  construcao.encerrar()
  await new Promise((r) => setImmediate(r))
  const at = path.join(raiz, 'o', '.atlas')
  fs.writeFileSync(path.join(at, 'vigia.json'), JSON.stringify({ codigo: 'trazer-sem-github' }))
  assert.equal((await retomar.obraEmAndamento()).impedida, undefined)
  fs.writeFileSync(path.join(at, 'esperando-vez.json'), '{}')
  assert.equal((await retomar.obraEmAndamento()).impedida, 'trazer-sem-github')
  assert.equal((await retomar.obraEmAndamento()).contaGithub, 'igor-exemplo')
  fs.writeFileSync(path.join(at, 'vigia.json'), JSON.stringify({ codigo: 'obra-na-nuvem' }))
  assert.equal((await retomar.obraEmAndamento()).impedida, undefined)
})
