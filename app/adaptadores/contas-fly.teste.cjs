// Fly.io, o funcionário dos fundos (aprovado pelo Luiz em 29/11/2026): a chave é conferida pela API do próprio Fly.io e só então
// vai ao cofre; o flyctl é baixado com versão e soma (SHA-256) fixas. node --test app/adaptadores/contas-fly.teste.cjs
'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const crypto = require('node:crypto')
const { criarContasCli, chaveFlyValida, CHAVE_FLY, FLYCTL } = require('./contas-cli.cjs')
const { criarCofreMemoria } = require('../cofre.cjs')

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-fly-'))
const BOA = 'FlyV1 fm2_' + 'lJPECAAAAAAAAMxyxBBc'.repeat(6)

function montar({ apiFly = async () => [], cofre = criarCofreMemoria(), baixar, rodar = async () => ({ codigo: 0, saida: '' }), plataforma = 'win32', arch = 'x64', existe } = {}) {
  const dados = tmp()
  const api = []
  const chamadas = []
  const contas = criarContasCli({
    dadosApp: dados, cofre, plataforma, arch, env: { PATH: 'C:\\Windows' }, existe: existe || fs.existsSync,
    rodar: async (cmd, args, o) => { chamadas.push({ cmd, args, env: o && o.env, cwd: o && o.cwd }); return rodar(cmd, args, o) },
    apiFly: async (m, c, token) => { api.push({ m, c, token }); return apiFly(m, c, token) },
    baixar,
  })
  return { contas, cofre, dados, api, chamadas }
}

test('chaveFlyValida: aceita a chave do Fly.io (FlyV1 fm2_… ou fo1_…) e recusa o resto', () => {
  assert.equal(chaveFlyValida(BOA), true)
  assert.equal(chaveFlyValida('fo1_' + 'a'.repeat(40)), true)
  assert.equal(chaveFlyValida('fm2_' + 'a'.repeat(40)), true)
  assert.equal(chaveFlyValida('senha123'), false)
  assert.equal(chaveFlyValida(BOA + ' && rm -rf /'), false)
  assert.equal(chaveFlyValida(''), false)
})

test('Fly.io: confere a chave no próprio Fly.io e só então guarda no cofre (nunca em arquivo)', async () => {
  const { contas, cofre, api, dados } = montar({ apiFly: async (m, c, token) => { if (token !== BOA) throw new Error('fly-401'); return { apps: [] } } })
  assert.deepEqual(await contas.guardarChaveFly('senha'), { ok: false, motivo: 'formato' })
  assert.equal(api.length, 0)
  assert.deepEqual(await contas.guardarChaveFly('fo1_' + 'z'.repeat(40)), { ok: false, motivo: 'recusada' })
  assert.equal(await cofre.ler(CHAVE_FLY), null)
  assert.deepEqual(await contas.guardarChaveFly(`  ${BOA}\n`), { ok: true })
  assert.equal(await cofre.ler(CHAVE_FLY), BOA)
  assert.deepEqual(api.at(-1), { m: 'GET', c: '/v1/apps?org_slug=personal', token: BOA })
  const tudo = fs.readdirSync(dados, { recursive: true }).map((f) => { try { return fs.readFileSync(path.join(dados, String(f)), 'utf8') } catch { return '' } }).join('')
  assert.ok(!tudo.includes('fm2_'))
  assert.equal(contas.estado('fly'), 'ligado')
  assert.equal(contas.envDaLinha().FLY_API_TOKEN, BOA)
})

test('Fly.io: sem internet não diz que a chave foi recusada', async () => {
  const { contas, cofre } = montar({ apiFly: async () => { throw new Error('ETIMEDOUT') } })
  assert.deepEqual(await contas.guardarChaveFly(BOA), { ok: false, motivo: 'sem-internet' })
  assert.equal(await cofre.ler(CHAVE_FLY), null)
})

test('situacao: o Fly.io aparece ligado só com chave válida no cofre; a linha recebe a chave pelo ambiente', async () => {
  const cofre = criarCofreMemoria()
  const { contas } = montar({ cofre })
  assert.deepEqual((await contas.situacao()).fly, { ligado: false, usuario: null })
  assert.equal(contas.envDaLinha().FLY_API_TOKEN, undefined)
  await cofre.guardar(CHAVE_FLY, BOA)
  assert.deepEqual((await contas.situacao()).fly, { ligado: true, usuario: null })
  assert.equal(contas.envDaLinha().FLY_API_TOKEN, BOA)
  assert.equal(await contas.flyLigado(), true)
})

test('flyctl: baixa a versão fixa do site oficial, confere a soma e recusa arquivo adulterado', async () => {
  const conteudo = Buffer.from('zip falso do flyctl')
  const soma = crypto.createHash('sha256').update(conteudo).digest('hex')
  const pedidos = []
  const { contas, dados, chamadas } = montar({
    baixar: async (url, destino) => { pedidos.push(url); fs.writeFileSync(destino, conteudo) },
    rodar: async (cmd, args, o) => { if (cmd === 'tar') fs.writeFileSync(path.join(o.cwd, 'flyctl.exe'), 'bin'); return { codigo: 0, saida: '' } },
  })
  // soma diferente da fixa: não instala
  assert.equal(await contas.instalarFlyctl(), false)
  assert.equal(pedidos[0], `https://github.com/superfly/flyctl/releases/download/v${FLYCTL.versao}/flyctl_${FLYCTL.versao}_Windows_x86_64.zip`)
  assert.equal(chamadas.length, 0, 'arquivo com soma errada nunca é aberto')
  assert.equal(contas.ferramentasProntas(['fly']), false)
  // com a soma certa (só no teste), extrai e fica pronto
  const original = FLYCTL.somas['Windows_x86_64.zip']
  FLYCTL.somas['Windows_x86_64.zip'] = soma
  try {
    assert.equal(await contas.instalarFlyctl(), true)
    assert.equal(chamadas[0].cmd, 'tar')
    assert.ok(fs.existsSync(path.join(dados, 'ferramentas', 'flyctl', 'flyctl.exe')))
    assert.equal(contas.ferramentasProntas(['fly']), true)
  } finally { FLYCTL.somas['Windows_x86_64.zip'] = original }
})

test('flyctl: as somas fixas são as da versão 0.5.0 publicada pelo Fly.io', () => {
  assert.equal(FLYCTL.versao, '0.5.0')
  assert.equal(FLYCTL.somas['Windows_x86_64.zip'], 'e31154bf480392ac376660096201bebcdfa61091cf5334f2d36eb8e863cd5ce1')
  assert.equal(FLYCTL.somas['macOS_arm64.tar.gz'], '61274cbda662b34971e7ad4ab35af8754fe544f622866bc54a8e3134ae675a24')
  assert.equal(FLYCTL.somas['macOS_x86_64.tar.gz'], '8c8b2d49de3c4b3a320693697b388c53f4422c3773e0b916340c7522ae53bb9f')
})

test('rodarFerramenta fly: só com a chave pelo ambiente, nunca nos argumentos', async () => {
  const cofre = criarCofreMemoria()
  await cofre.guardar(CHAVE_FLY, BOA)
  const { contas, chamadas, dados } = montar({ cofre })
  await contas.recarregar()
  fs.mkdirSync(path.join(dados, 'ferramentas', 'flyctl'), { recursive: true })
  fs.writeFileSync(path.join(dados, 'ferramentas', 'flyctl', 'flyctl.exe'), 'bin')
  const r = await contas.rodarFerramenta('fly', ['deploy', '--remote-only', '--yes'], { cwd: dados })
  assert.equal(r.codigo, 0)
  const c = chamadas.at(-1)
  assert.equal(c.cmd, path.join(dados, 'ferramentas', 'flyctl', 'flyctl.exe'))
  assert.deepEqual(c.args, ['deploy', '--remote-only', '--yes'])
  assert.equal(c.env.FLY_API_TOKEN, BOA)
  assert.ok(!c.args.join(' ').includes('fm2_'))
})

test('guardarChaveFly: colou só o pedaço fm2_… ou com quebra de linha no meio: guarda a chave inteira, do jeito que o Fly.io espera', async () => {
  const guardadas = []
  const cofre = { ler: async () => null, guardar: async (k, v) => { guardadas.push(v) }, apagar: async () => {} }
  const { criarContasCli } = require('./contas-cli.cjs')
  const contas = criarContasCli({ dadosApp: require('node:os').tmpdir(), cofre, apiFly: async () => ({ apps: [] }) })
  assert.deepEqual(await contas.guardarChaveFly('fm2_' + 'a'.repeat(40)), { ok: true })
  assert.equal(guardadas[0], 'FlyV1 fm2_' + 'a'.repeat(40))
  assert.deepEqual(await contas.guardarChaveFly(`FlyV1  fm2_${'a'.repeat(40)},\n fm2_${'b'.repeat(40)}`), { ok: true })
  assert.equal(guardadas[1], `FlyV1 fm2_${'a'.repeat(40)},fm2_${'b'.repeat(40)}`)
})

// Revisão das contas (Luiz, 21/12/2026 14h24): chave certa mas sem cartão no Fly.io = o robô não sobe no "colocar no ar".
test('Fly.io: chave certa sem cartão cadastrado fica guardada e avisa que falta o cartão; sem resposta sobre o cartão, liga normal', async () => {
  const { criarContasCli } = require('./contas-cli.cjs')
  const { criarCofreMemoria } = require('../cofre.cjs')
  const os = require('node:os'); const fs = require('node:fs'); const path = require('node:path')
  const montar = (cartao) => criarContasCli({ dadosApp: fs.mkdtempSync(path.join(os.tmpdir(), 'fly-')), cofre: criarCofreMemoria(), apiFly: async () => ({ apps: [] }), cartaoFly: async () => cartao, plataforma: 'linux', env: {} })
  const chave = 'FlyV1 fm2_' + 'a'.repeat(60)
  assert.deepEqual(await montar(false).guardarChaveFly(chave), { ok: true, semCartao: true })
  assert.deepEqual(await montar(true).guardarChaveFly(chave), { ok: true })
  assert.deepEqual(await montar(null).guardarChaveFly(chave), { ok: true })
})
