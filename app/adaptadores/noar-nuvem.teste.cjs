'use strict'
// Luiz, 11/12/2026 20h08: "Vamos fazer o colocar no ar na nuvem". O pacote do kit (.claude/hooks/noar-nuvem.cjs) roda o MESMO motor
// do notebook (no-ar.cjs) com as chaves que o dono liberou no cofre do GitHub. Testado pelo pacote, que é o que vai para a nuvem.
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { rodarNoArNaNuvem, cofreDaMaquina } = require('../../.claude/hooks/noar-nuvem.cjs')

const VERCEL = 'v'.repeat(24)
const SUPA = 'sbp_' + 'a'.repeat(40)
function obra(extra = {}) {
  const dir = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'nn-')), 'agenda')
  fs.mkdirSync(path.join(dir, 'src'), { recursive: true })
  fs.writeFileSync(path.join(dir, 'package.json'), '{"name":"agenda"}')
  for (const [f, c] of Object.entries(extra)) { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), c) }
  return dir
}
/** Um motor falso que anda: rodando → noar, e guarda o que recebeu. */
function motorFalso(vistos) {
  return (o) => {
    vistos.opcoes = o
    let n = 0
    return {
      async iniciar(pasta, nome) { vistos.iniciou = { pasta, nome } },
      async estado() { n++; return n < 3 ? { fase: 'rodando', nome: 'agenda-da-ana', passos: [{ id: 'vistoria', estado: 'feito' }], achados: [], endereco: null, erro: null, avisos: [] } : { fase: 'noar', nome: 'agenda-da-ana', passos: [{ id: 'vistoria', estado: 'feito' }], achados: [], endereco: 'https://agenda-da-ana.vercel.app', erro: null, avisos: [] } },
    }
  }
}
const base = (dir, extra = {}) => ({ dir, tarefa: { acao: 'colocar', nome: 'agenda-da-ana', email_dono: 'ana@loja.com' }, env: { PATH: '/bin', ATLAS_VERCEL_TOKEN: VERCEL, ATLAS_SUPABASE_TOKEN: SUPA }, rodar: async () => ({ codigo: 0, saida: '' }), perguntar: async () => '{}', esperar: async () => {}, ...extra })

test('roda o motor do notebook com as chaves liberadas (só na memória), publica o andamento no celular e termina no ar', async () => {
  const vistos = {}
  const publicados = []
  const comandos = []
  const r = await rodarNoArNaNuvem({ ...base(obra()), rodar: async (cmd, args, o) => { comandos.push({ cmd, args, env: o.env }); return { codigo: 0, saida: '' } }, publicar: async (x) => { publicados.push(x) }, deps: { criarNoAr: motorFalso(vistos) } })
  assert.deepEqual(r, { fase: 'noar' })
  assert.deepEqual(vistos.iniciou, { pasta: 'agenda', nome: 'agenda-da-ana' })
  assert.equal(await vistos.opcoes.cofre.ler('contas/vercel'), VERCEL)
  assert.equal(await vistos.opcoes.cofre.ler('contas/supabase'), SUPA)
  assert.equal(await vistos.opcoes.emailDoDono(), 'ana@loja.com')
  await vistos.opcoes.vercel(['deploy', '--prod'], { cwd: '/x' })
  const v = comandos.at(-1)
  assert.deepEqual([v.cmd, ...v.args], ['npx', '--yes', 'vercel@66', 'deploy', '--prod'])
  assert.equal(v.env.VERCEL_TOKEN, VERCEL) // a chave vai pelo ambiente, nunca na linha de comando
  assert.ok(!v.args.some((a) => a.includes(VERCEL)))
  assert.equal(publicados.at(-1).fase, 'noar')
  assert.equal(publicados.at(-1).endereco, 'https://agenda-da-ana.vercel.app')
  // Luiz, 19/12/2026: o computador também acompanha (o colocar no ar vai para a nuvem por padrão): vai o estado com os ids dos passos.
  assert.equal(publicados.at(-1).est.fase, 'noar')
  assert.equal(publicados.at(-1).est.endereco, 'https://agenda-da-ana.vercel.app')
  assert.ok(Array.isArray(publicados.at(-1).est.passos) && publicados.at(-1).est.passos.every((q) => typeof q.id === 'string'))
})

test('obra com robô ou com cobrança espera o computador (nada roda na nuvem)', async () => {
  for (const extra of [{ 'fly.toml': 'app = "x"' }, { '.atlas/capacidades.json': '{"tem":["pagamento-cliente"]}' }]) {
    const publicados = []
    const vistos = {}
    const dir = obra(extra)
    const r = await rodarNoArNaNuvem({ ...base(dir), publicar: async (x) => { publicados.push(x) }, deps: { criarNoAr: motorFalso(vistos) } })
    assert.deepEqual(r, { fase: 'espera-computador' })
    assert.equal(vistos.iniciou, undefined)
    assert.match(publicados[0].erro, /computador ligado/)
  }
})

test('sem as chaves liberadas, ou pedindo para corrigir: explica no celular e não roda', async () => {
  const publicados = []
  const vistos = {}
  assert.deepEqual(await rodarNoArNaNuvem({ ...base(obra()), env: { PATH: '/bin' }, publicar: async (x) => { publicados.push(x) }, deps: { criarNoAr: motorFalso(vistos) } }), { fase: 'espera-computador' })
  assert.match(publicados[0].erro, /Liberar/)
  assert.deepEqual(await rodarNoArNaNuvem({ ...base(obra()), tarefa: { acao: 'corrigir' }, publicar: async (x) => { publicados.push(x) }, deps: { criarNoAr: motorFalso(vistos) } }), { fase: 'espera-computador' })
  assert.match(publicados.at(-1).erro, /computador ligado/)
  assert.equal(vistos.iniciou, undefined)
})

test('o cofre da máquina fica só na memória e ignora chave vazia', async () => {
  const c = cofreDaMaquina({ a: 'x', b: '' })
  assert.equal(await c.ler('a'), 'x')
  assert.equal(await c.ler('b'), null)
})
