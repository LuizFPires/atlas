// node --test app/adaptadores/sinais-aparelho.teste.cjs
// Teste grátis repetido (Luiz, 04/12/2026): além do "número da máquina" (que se troca numa linha do registro do Windows), o Atlas
// manda outros sinais do aparelho, JÁ EMBARALHADOS (sha256). O valor de verdade nunca sai do computador.
'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { sinaisDe, lerSinais, valorServe } = require('./sinais-aparelho.cjs')
const { criarServidor } = require('./servidor.cjs')

test('sinais: um por peça do aparelho, embaralhado, estável e sem o valor de verdade', () => {
  const pecas = { uuid: '4C4C4544-0044-3510-8052-B7C04F4A5832', placa: 'CN0X7R5V1234567', disco: 'S4EWNX0M123456', bios: 'BJ5XJ52' }
  const s = sinaisDe(pecas)
  assert.equal(s.length, 4)
  for (const x of s) assert.match(x, /^[0-9a-f]{64}$/)
  assert.equal(new Set(s).size, 4)
  assert.deepEqual(sinaisDe({ ...pecas, uuid: ' 4c4c4544-0044-3510-8052-b7c04f4a5832 ' }), s) // maiúscula e espaço não mudam
  assert.ok(!JSON.stringify(s).toLowerCase().includes('bj5xj52'))
})

test('valor genérico de fábrica não vira sinal (senão dois clientes diferentes pareceriam o mesmo computador)', () => {
  for (const v of ['', '  ', '0', '00000000', 'To be filled by O.E.M.', 'Default string', 'None', 'N/A', 'Not Specified', 'System Serial Number', '123456789', '1234567890', 'FFFFFFFF-FFFF-FFFF-FFFF-FFFFFFFFFFFF', '00000000-0000-0000-0000-000000000000', '03000200-0400-0500-0006-000700080009', 'Unknown', 'OEM', 'aaaaaaaa', 'abc', null, undefined, 42])
    assert.equal(valorServe(v), false, String(v))
  assert.equal(valorServe('BJ5XJ52'), true)
  assert.deepEqual(sinaisDe({ uuid: 'Default string', placa: 'To be filled by O.E.M.', disco: '', bios: null }), [])
})

test('lerSinais no Windows: uma chamada só ao PowerShell, sem perfil; falhou ou demorou = lista vazia (a ativação segue igual)', async () => {
  const vistos = []
  const rodar = async (cmd, args) => { vistos.push({ cmd, args }); return { codigo: 0, saida: JSON.stringify({ uuid: '4C4C4544-0044-3510-8052-B7C04F4A5832', placa: 'CN0X7R5V1234567', disco: 'S4EWNX0M123456', bios: 'Default string' }) } }
  const s = await lerSinais({ plataforma: 'win32', rodar })
  assert.equal(s.length, 3)
  assert.equal(vistos.length, 1)
  assert.match(vistos[0].cmd, /powershell/i)
  assert.ok(vistos[0].args.includes('-NoProfile') && vistos[0].args.includes('-NonInteractive'))
  assert.deepEqual(await lerSinais({ plataforma: 'win32', rodar: async () => { throw new Error('demorou') } }), [])
  assert.deepEqual(await lerSinais({ plataforma: 'win32', rodar: async () => ({ codigo: 1, saida: 'erro' }) }), [])
  assert.deepEqual(await lerSinais({ plataforma: 'linux', rodar }), [])
})

test('lerSinais no Mac: o número de série', async () => {
  const rodar = async () => ({ codigo: 0, saida: '    "IOPlatformSerialNumber" = "C02ZK1ABMD6T"\n    "IOPlatformUUID" = "ABCDEF01-2345-6789-ABCD-EF0123456789"\n' })
  const s = await lerSinais({ plataforma: 'darwin', rodar })
  assert.equal(s.length, 1)
  assert.match(s[0], /^[0-9a-f]{64}$/)
})

test('a ativação leva os sinais; as outras chamadas não; a tela não consegue escolher os sinais', async () => {
  const corpos = []
  const servidor = criarServidor({ api: 'https://api.atlas.test', sinais: async () => ['a'.repeat(64), 'b'.repeat(64)], buscar: async (u, init) => { corpos.push({ u, corpo: JSON.parse(init.body) }); return { status: 200, text: async () => '{}' } } })
  await servidor.postar('/ativar/confirmar', { email: 'a@b.com', codigo: '123456', token: 't', computador_hash: 'c'.repeat(64), sinais: ['f'.repeat(64)] }, {})
  await servidor.postar('/verificar', { email: 'a@b.com' }, {})
  assert.deepEqual(corpos[0].corpo.sinais, ['a'.repeat(64), 'b'.repeat(64)])
  assert.equal('sinais' in corpos[1].corpo, false)
  // ler os sinais falhou: a ativação segue sem eles
  const semSinais = criarServidor({ api: 'https://api.atlas.test', sinais: async () => { throw new Error('x') }, buscar: async (u, init) => { corpos.push({ u, corpo: JSON.parse(init.body) }); return { status: 200, text: async () => '{}' } } })
  await semSinais.postar('/ativar/confirmar', { email: 'a@b.com', codigo: '123456', token: 't', computador_hash: 'c'.repeat(64) }, {})
  assert.deepEqual(corpos[2].corpo.sinais, [])
})

test('main.cjs entrega os sinais do aparelho ao servidor de chamadas', () => {
  const main = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'main.cjs'), 'utf8')
  assert.match(main, /criarServidor\(\{ sessao: sessaoAtlas, sinais: \(\) => sinaisDoAparelho\(\) \}\)/)
})
