// node --test app/adaptadores/sessao.teste.cjs
// Proteção 3 (04/12/2026): o Atlas sorteia um número de sessão a cada abertura (só na memória) e manda junto nas conferências
// de licença. O servidor usa para perceber a mesma licença aberta em dois lugares. Não identifica a pessoa nem o computador.
'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { criarServidor } = require('./servidor.cjs')
const { criarLicenca } = require('./licenca.cjs')

const S = 'a1b2c3d4e5f60718'
const cofre = { ler: async () => JSON.stringify({ token: 'tok', email: 'a@b.com' }) }

test('as chamadas da tela ao servidor levam a sessão; a tela não escolhe esse número', async () => {
  const vistos = []
  const servidor = criarServidor({ api: 'https://api.atlas.test', sessao: S, buscar: async (u, init) => { vistos.push(init.headers); return { status: 200, text: async () => '{}' } } })
  await servidor.postar('/licenca/resumo', { email: 'a@b.com' }, { 'X-Atlas-Dispositivo': 'tok', 'X-Atlas-Sessao': 'f'.repeat(16) })
  assert.equal(vistos[0]['X-Atlas-Sessao'], S)
})

test('sessão estranha não vai (e nada quebra)', async () => {
  for (const sessao of [undefined, null, '', 'xyz', 'A'.repeat(16), 42]) {
    const vistos = []
    const servidor = criarServidor({ api: 'https://api.atlas.test', sessao, buscar: async (u, init) => { vistos.push(init.headers); return { status: 200, text: async () => '{}' } } })
    await servidor.postar('/verificar', { email: 'a@b.com' }, {})
    assert.equal('X-Atlas-Sessao' in vistos[0], false)
  }
})

test('a conferência de licença do processo principal também leva a sessão', async () => {
  const vistos = []
  const licenca = criarLicenca({ cofre, hashComputador: async () => 'a'.repeat(64), api: 'https://api.atlas.test', sessao: S, esperar: async () => {}, buscar: async (u, init) => { vistos.push(init.headers); return { ok: true, status: 200, text: async () => JSON.stringify({ pode_construir: true, motivo: 'ok' }) } } })
  await licenca.verificar()
  assert.equal(vistos[0]['X-Atlas-Sessao'], S)
})

test('main.cjs: sorteia a sessão uma vez por abertura, na memória, e entrega aos dois', () => {
  const main = fs.readFileSync(path.join(__dirname, '..', 'main.cjs'), 'utf8')
  assert.match(main, /const sessaoAtlas = crypto\.randomBytes\(8\)\.toString\('hex'\)/)
  assert.match(main, /criarServidor\(\{ sessao: sessaoAtlas \}\)/)
  assert.match(main, /criarLicenca\(\{[^}]*sessao: sessaoAtlas/)
  assert.doesNotMatch(main, /sessaoAtlas[^\n]*(writeFile|cofre\.gravar)/)
  // a sessão nasce ANTES de quem usa (senão o Atlas nem abre: "Cannot access 'sessaoAtlas' before initialization")
  const nasce = main.indexOf('const sessaoAtlas = ')
  for (const m of main.matchAll(/sessaoAtlas/g)) assert.ok(m.index >= nasce, 'sessaoAtlas usada antes de nascer')
})
