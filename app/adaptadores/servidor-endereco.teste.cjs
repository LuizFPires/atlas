'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { enderecoDoServidor } = require('./servidor-endereco.cjs')

const OFICIAL = { api: 'https://servidor-do-atlas.example/functions/v1/api' }

test('Atlas instalado: variável de ambiente NÃO troca o servidor de licenças nem aponta um kit do disco', () => {
  const tentativas = ['https://pirata.example', 'https://pirata.example/functions/v1/api', 'http://localhost:9999', 'https://127.0.0.1', 'https://servidor-do-atlas.example.pirata.example']
  for (const falso of tentativas) {
    assert.deepEqual(enderecoDoServidor({ empacotado: true, ambiente: { ATLAS_API_URL: falso, ATLAS_KIT_PLUGIN: 'C:\\kit-copiado' }, config: OFICIAL }), { api: OFICIAL.api, kitLocal: null })
  }
})

test('Atlas instalado sem endereço gravado (arquivo apagado ou estragado): fica sem servidor, mesmo com as variáveis', () => {
  for (const config of [null, {}, { api: '' }, { api: 'http://sem-cadeado.example' }, { api: 'https://usuario:senha@x.example' }, 'texto']) {
    assert.deepEqual(enderecoDoServidor({ empacotado: true, ambiente: { ATLAS_API_URL: 'https://pirata.example', ATLAS_KIT_PLUGIN: '/kit' }, config }), { api: null, kitLocal: null })
  }
})

test('desenvolvimento: as variáveis continuam valendo', () => {
  assert.deepEqual(enderecoDoServidor({ empacotado: false, ambiente: { ATLAS_API_URL: 'https://teste.example/', ATLAS_KIT_PLUGIN: '/kit' }, config: OFICIAL }), { api: 'https://teste.example', kitLocal: '/kit' })
  assert.deepEqual(enderecoDoServidor({ empacotado: false, ambiente: {}, config: OFICIAL }), { api: OFICIAL.api, kitLocal: null })
})

test('o app usa esta regra antes de qualquer outra coisa ler o endereço', () => {
  const main = fs.readFileSync(path.join(__dirname, '..', 'main.cjs'), 'utf8')
  const regra = main.indexOf("require('./adaptadores/servidor-endereco.cjs')")
  assert.ok(regra > 0, 'main.cjs usa enderecoDoServidor')
  const primeiroUso = main.search(/api: process\.env\.ATLAS_API_URL|criarLicenca\(|criarKit\(/)
  assert.ok(regra < primeiroUso, 'a regra vem antes de quem usa o endereço')
  assert.doesNotMatch(main, /if \(!process\.env\.ATLAS_API_URL\) \{/, 'a regra antiga (a variável ganha) saiu')
})
