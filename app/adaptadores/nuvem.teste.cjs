'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { criarNuvem, tokenDaSaida } = require('./nuvem.cjs')
const { criarCofreMemoria } = require('../cofre.cjs')

const TOKEN = 'sk-ant-oat01-' + 'A'.repeat(40) + '_b-c'
function montar({ saidaSetup = `Abra o navegador...\nSeu token: ${TOKEN}\nGuarde com cuidado.`, codigoSetup = 0, ghFalha = null, ligar = { chave: 'an_' + '1'.repeat(64), obra_id: 'g' + '0'.repeat(32), instalar_url: 'https://github.com/apps/atlas-ia/installations/new' } } = {}) {
  const dados = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-nuvem-'))
  const obra = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-nuvem-o-'))
  const gh = []; const claude = []; const servidor = []
  const cofre = criarCofreMemoria()
  const n = criarNuvem({
    dados, cofre,
    rodarClaude: async (args) => { claude.push(args); return { codigo: codigoSetup, saida: saidaSetup } },
    rodarGh: async (args, o) => { gh.push({ args, entrada: o.entrada }); if (ghFalha && args.includes(ghFalha)) return { codigo: 1, saida: 'HTTP 403' }; if (args[0] === 'api' && !args.includes('PUT')) return { codigo: 1, saida: 'Not Found' }; return { codigo: 0, saida: '' } },
    api: 'https://api.atlas.test/functions/v1/api',
    chamar: async (rota, corpo) => { servidor.push({ rota, corpo }); return rota === '/nuvem/ligar' ? ligar : { app_instalado: true } },
    agora: () => new Date('2026-12-07T12:00:00Z'),
  })
  return { n, dados, obra, gh, claude, servidor, cofre }
}

test('tokenDaSaida: acha o token do Claude no meio do texto; sem token, null', () => {
  assert.equal(tokenDaSaida(`bla\n${TOKEN}\nfim`), TOKEN)
  assert.equal(tokenDaSaida('sem nada aqui'), null)
  assert.equal(tokenDaSaida(null), null)
})

test('escolha do jeito de trabalhar: começa sem escolha; "nuvem" liga, "computador" desliga; lixo é recusado', () => {
  const { n, dados } = montar()
  assert.deepEqual(n.config(), { escolha: null, ligada: false })
  n.escolher('nuvem')
  assert.deepEqual(n.config(), { escolha: 'nuvem', ligada: true })
  assert.equal(JSON.parse(fs.readFileSync(path.join(dados, 'config.json'), 'utf8')).ligada, true)
  n.escolher('computador')
  assert.equal(n.config().ligada, false)
  assert.throws(() => n.escolher('marte'), /escolha-invalida/)
})

test('autorizar o Claude uma vez: o próprio Claude Code gera a chave e ela fica só no cofre do computador', async () => {
  const { n, claude, cofre } = montar()
  assert.equal(await n.claudeAutorizado(), false)
  assert.equal(await n.autorizarClaude(), true)
  assert.deepEqual(claude, [['setup-token']])
  assert.equal(await cofre.ler('atlas/claude-nuvem'), TOKEN)
  assert.equal(await n.claudeAutorizado(), true)
  await n.esquecerClaude()
  assert.equal(await n.claudeAutorizado(), false)
})

test('o cliente não autorizou o Claude (ou fechou a janela): nada vai para o cofre', async () => {
  const { n, cofre } = montar({ saidaSetup: 'cancelado', codigoSetup: 1 })
  await assert.rejects(n.autorizarClaude(), /nuvem-claude-nao-autorizou/)
  assert.equal(await cofre.ler('atlas/claude-nuvem'), null)
})

test('ligar a obra: guarda as duas chaves no cofre do GitHub do repositório (sem mais cliques) e marca a obra', async () => {
  const { n, obra, gh, claude, servidor } = montar()
  await n.autorizarClaude()
  const r = await n.ligarObra(obra, 'ana/agenda', 'agenda-da-barbearia')
  assert.deepEqual(r, { ok: true, instalar_url: 'https://github.com/apps/atlas-ia/installations/new' })
  assert.equal(claude.length, 1)
  assert.deepEqual(gh.slice(0, 2).map((g) => g.args), [
    ['secret', 'set', 'CLAUDE_CODE_OAUTH_TOKEN', '--repo', 'ana/agenda'],
    ['secret', 'set', 'ATLAS_NUVEM_CHAVE', '--repo', 'ana/agenda'],
  ])
  // A partida (o arquivo do GitHub Actions) vai pelo próprio GitHub, sem mexer na pasta da obra; nenhum segredo dentro dele.
  const put = gh.find((g) => g.args.includes('PUT'))
  assert.deepEqual(put.args.slice(0, 4), ['api', '-X', 'PUT', 'repos/ana/agenda/contents/.github/workflows/atlas-nuvem.yml'])
  const yml = Buffer.from(put.args[put.args.indexOf('-f', 5) + 1].replace(/^content=/, ''), 'base64').toString()
  assert.match(yml, /secrets\.CLAUDE_CODE_OAUTH_TOKEN/)
  assert.ok(!yml.includes(TOKEN) && !yml.includes('an_' + '1'.repeat(64)))
  // Os segredos vão SÓ pela entrada do gh, nunca nos argumentos nem em arquivo.
  assert.equal(gh[0].entrada, TOKEN)
  assert.equal(gh[1].entrada, 'an_' + '1'.repeat(64))
  assert.deepEqual(servidor[0], { rota: '/nuvem/ligar', corpo: { repo: 'ana/agenda', obra_celular: 'agenda-da-barbearia' } })
  const marca = JSON.parse(fs.readFileSync(path.join(obra, '.atlas', 'nuvem.json'), 'utf8'))
  assert.deepEqual(marca, { versao: 1, repo: 'ana/agenda', obra_id: 'g' + '0'.repeat(32), ligadaEm: '2026-12-07T12:00:00.000Z' })
  const tudo = fs.readdirSync(obra, { recursive: true }).map((f) => { try { return fs.readFileSync(path.join(obra, f), 'utf8') } catch { return '' } }).join('\n')
  assert.ok(!tudo.includes(TOKEN) && !tudo.includes('an_' + '1'.repeat(64)))
  assert.equal(n.obraLigada(obra), true)
})

test('ligar a obra sem o Claude autorizado: para antes de mexer no GitHub', async () => {
  const { n, obra, gh } = montar()
  await assert.rejects(n.ligarObra(obra, 'ana/agenda'), /nuvem-claude-nao-autorizou/)
  assert.equal(gh.length, 0)
  assert.equal(n.obraLigada(obra), false)
})

test('o GitHub recusou guardar a chave: avisa e não marca a obra como ligada', async () => {
  const { n, obra } = montar({ ghFalha: 'ATLAS_NUVEM_CHAVE' })
  await n.autorizarClaude()
  await assert.rejects(n.ligarObra(obra, 'ana/agenda'), /nuvem-github-recusou/)
  assert.equal(n.obraLigada(obra), false)
})

test('repositório estranho: recusa sem chamar ninguém', async () => {
  const { n, obra, claude } = montar()
  await assert.rejects(n.ligarObra(obra, 'ana/../x'), /nuvem-repo-invalido/)
  assert.equal(claude.length, 0)
})

test('appInstalado: pergunta ao gh quem é o dono e ao servidor se o app do Atlas está na conta dele', async () => {
  const dados = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-nuvem-'))
  const servidor = []
  const n = criarNuvem({ dados, cofre: criarCofreMemoria(), rodarClaude: async () => ({ codigo: 1 }),
    rodarGh: async (args) => (args[0] === 'api' && args[1] === 'user' ? { codigo: 0, saida: 'Ana\n' } : { codigo: 1, saida: '' }),
    chamar: async (rota, corpo) => { servidor.push({ rota, corpo }); return { app_instalado: true, instalar_url: 'https://github.com/apps/atlas-ia/installations/new' } } })
  assert.deepEqual(await n.appInstalado(), { app_instalado: true, instalar_url: 'https://github.com/apps/atlas-ia/installations/new' })
  assert.deepEqual(servidor, [{ rota: '/nuvem/situacao', corpo: { dono: 'Ana' } }])
})

test('appInstalado sem o GitHub ligado no computador: não sabe (null), sem chamar o servidor', async () => {
  const dados = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-nuvem-'))
  let chamou = false
  const n = criarNuvem({ dados, cofre: criarCofreMemoria(), rodarClaude: async () => ({ codigo: 1 }), rodarGh: async () => ({ codigo: 1, saida: 'not logged' }), chamar: async () => { chamou = true } })
  assert.equal(await n.appInstalado(), null)
  assert.equal(chamou, false)
})
