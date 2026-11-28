// Mac (Luiz, 28/11/2026): "Não consegui montar os estilos (claude-falhou)". O `claude auth status` rodava com o ambiente
// inteiro (conectado), mas os pedidos rodavam com o ambiente mínimo SEM USER: no Mac o Claude procura o login no Chaveiro
// pela conta $USER e, sem ela, responde "Not logged in". Estes testes travam a correção.
'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { envMinimo } = require('../seguro.cjs')
const { criarDisparo, motivoDaFalha } = require('./projeto-comum.cjs')

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-mac-'))

test('envMinimo leva o que o Claude do Mac precisa para achar o login (USER, LOGNAME, TMPDIR, SHELL) e nada de segredo', () => {
  const env = envMinimo({}, { USER: 'ze', LOGNAME: 'ze', TMPDIR: '/var/folders/x/', SHELL: '/bin/zsh', HOME: '/Users/ze', PATH: '/usr/bin', ANTHROPIC_API_KEY: 'sk-ant-x', GITHUB_TOKEN: 'ghp_x' })
  assert.equal(env.USER, 'ze'); assert.equal(env.LOGNAME, 'ze'); assert.equal(env.TMPDIR, '/var/folders/x/'); assert.equal(env.SHELL, '/bin/zsh')
  assert.equal(env.ANTHROPIC_API_KEY, undefined); assert.equal(env.GITHUB_TOKEN, undefined)
})

test('motivoDaFalha: login, cota, temporário e o resto', () => {
  assert.equal(motivoDaFalha('Not logged in · Please run /login'), 'claude-nao-logado')
  assert.equal(motivoDaFalha('Invalid API key · Please run /login'), 'claude-nao-logado')
  assert.equal(motivoDaFalha('OAuth token has expired. Please obtain a new token'), 'claude-nao-logado')
  assert.equal(motivoDaFalha('Claude AI usage limit reached|1764360000'), 'claude-cota')
  assert.equal(motivoDaFalha('API Error: 529 {"type":"overloaded_error"}'), 'temporario')
  assert.equal(motivoDaFalha('API Error: Connection error.'), 'temporario')
  assert.equal(motivoDaFalha('algo estranho'), 'claude-falhou')
})

function montar(respostas) {
  const chamadas = []
  const executar = async (args, o) => { chamadas.push(o); const r = respostas.shift(); return typeof r === 'function' ? r() : r }
  const dados = tmp()
  const disparo = criarDisparo({ raiz: tmp(), dadosApp: dados, claudeEstado: async () => ({ conectado: true }), executar, resolver: () => ({ cmd: 'x' }), esperar: async () => {} })
  return { disparo, chamadas, dados }
}
const erro = (texto) => ({ codigo: 1, saida: JSON.stringify({ is_error: true, result: texto }), erro: '' })
const ok = (texto) => ({ codigo: 0, saida: JSON.stringify({ result: texto }), erro: '' })

test('falha passageira (Claude sobrecarregado) tenta de novo sozinho uma vez', async () => {
  const { disparo, chamadas } = montar([erro('API Error: 529 overloaded'), ok('pronto')])
  assert.equal(await disparo.perguntar(null, 'oi'), 'pronto')
  assert.equal(chamadas.length, 2)
})

test('"Not logged in" vira claude-nao-logado (a tela leva para conectar), sem repetir', async () => {
  const { disparo, chamadas } = montar([erro('Not logged in · Please run /login')])
  await assert.rejects(disparo.perguntar(null, 'oi'), /claude-nao-logado/)
  assert.equal(chamadas.length, 1)
})

test('falha sem explicação: tenta de novo uma vez e guarda o motivo (sem segredo) para a Ajuda', async () => {
  const { disparo, chamadas, dados } = montar([{ codigo: 1, saida: '', erro: 'boom sk-ant-oat01-abcdefghijklmnop' }, { codigo: 1, saida: '', erro: 'boom de novo' }])
  await assert.rejects(disparo.perguntar(null, 'oi'), /claude-falhou/)
  assert.equal(chamadas.length, 2)
  const log = fs.readFileSync(path.join(dados, 'ultima-falha-claude.txt'), 'utf8')
  assert.match(log, /boom de novo/)
  assert.doesNotMatch(log, /sk-ant-/)
})
