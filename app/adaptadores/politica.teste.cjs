'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { criarPolitica, sinaisNoCodigo, politicaDoJson } = require('./politica.cjs')

function obra(arquivos = {}) {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'pol-'))
  const cwd = path.join(raiz, 'tarefas')
  for (const [rel, txt] of Object.entries(arquivos)) { fs.mkdirSync(path.dirname(path.join(cwd, rel)), { recursive: true }); fs.writeFileSync(path.join(cwd, rel), txt) }
  fs.mkdirSync(cwd, { recursive: true })
  return { raiz, cwd }
}

test('chatbot com IA não é sinal (SDK comum da Anthropic/OpenAI)', () => {
  const { cwd } = obra({ 'package.json': JSON.stringify({ dependencies: { '@anthropic-ai/sdk': '1', openai: '4', react: '19' } }), 'src/chat.ts': 'import Anthropic from "@anthropic-ai/sdk"\nconst r = await c.messages.create({})' })
  assert.deepEqual(sinaisNoCodigo(cwd), [])
})

test('agente que programa é sinal: pacote, CLI do Claude não interativo ou Agent SDK', () => {
  assert.ok(sinaisNoCodigo(obra({ 'package.json': JSON.stringify({ dependencies: { '@anthropic-ai/claude-agent-sdk': '1' } }) }).cwd).length > 0)
  assert.ok(sinaisNoCodigo(obra({ 'src/linha.ts': "spawn('claude', ['-p', '--permission-mode', 'acceptEdits'])" }).cwd).length > 0)
  assert.ok(sinaisNoCodigo(obra({ 'supabase/functions/x/index.ts': 'import { query } from "@anthropic-ai/claude-agent-sdk"' }).cwd).length > 0)
  assert.deepEqual(sinaisNoCodigo(obra({ 'docs/notas.md': "claude -p --permission-mode" }).cwd), [], 'documentação não conta, só código')
})

test('politicaDoJson: na dúvida não bloqueia', () => {
  assert.deepEqual(politicaDoJson({}), { bloqueia: false, sinais: [] })
  assert.deepEqual(politicaDoJson({ politica: { bloqueia: 'sim' } }), { bloqueia: false, sinais: [] })
  assert.equal(politicaDoJson({ politica: { bloqueia: true, sinais: ['Agentes constroem apps'] } }).sinais[0], 'Agentes constroem apps')
})

function servidor(resposta) {
  const vistos = []
  const buscar = async (url, o) => { vistos.push({ url, corpo: JSON.parse(o.body), cab: o.headers }); return { ok: true, json: async () => resposta(url) } }
  return { vistos, buscar }
}
const cofre = { ler: async () => JSON.stringify({ token: 'tok', email: 'ana@loja.com' }) }

test('conferirCodigo: registra no servidor e recusa; embargada vira obra-embargada', async () => {
  const { raiz } = obra({ 'package.json': JSON.stringify({ dependencies: { '@anthropic-ai/claude-code': '2' } }) })
  const s = servidor(() => ({ situacao: 'embargada' }))
  const p = criarPolitica({ raiz, cofre, hashComputador: async () => 'h', api: 'https://api.atlas.test', buscar: s.buscar })
  await assert.rejects(p.conferirCodigo('tarefas'), /obra-embargada/)
  assert.equal(s.vistos[0].url, 'https://api.atlas.test/politica/registrar')
  assert.equal(s.vistos[0].corpo.onde, 'codigo')
  assert.equal(s.vistos[0].cab['X-Atlas-Dispositivo'], 'tok')
})

test('conferirCodigo: obra limpa passa sem chamar o servidor', async () => {
  const { raiz } = obra({ 'package.json': '{"dependencies":{"react":"19"}}' })
  const s = servidor(() => ({}))
  const p = criarPolitica({ raiz, cofre, hashComputador: async () => 'h', api: 'https://api.atlas.test', buscar: s.buscar })
  assert.deepEqual(await p.conferirCodigo('tarefas'), [])
  assert.equal(s.vistos.length, 0)
})

test('servidor fora: registrar devolve null, mas o bloqueio do código continua', async () => {
  const { raiz } = obra({ 'package.json': JSON.stringify({ dependencies: { '@anthropic-ai/claude-code': '2' } }) })
  const p = criarPolitica({ raiz, cofre, hashComputador: async () => 'h', api: null })
  assert.equal(await p.registrar('tarefas', 'ideia', 'x'), null)
  await assert.rejects(p.conferirCodigo('tarefas'), /politica-bloqueado/)
})

const { criarPosObra } = require('./posobra.cjs')
const { criarIdeia } = require('./ideia.cjs')

test('pós-obra: o Claude bloqueia pela política -> registra no servidor e executar recusa', async () => {
  const { raiz } = obra({ 'PLAN.md': '# PLAN\n' })
  const registros = []
  const politica = { registrar: async (...a) => { registros.push(a); return 'embargada' } }
  const disparo = { perguntar: async () => '{"entendi":"","passos":[],"minutos":0,"politica":{"bloqueia":true,"sinais":["Agentes que programam"]}}', claudePronto: async () => {} }
  const p = criarPosObra({ raiz, disparo, construcao: { linha: { rodando: () => false, religar: () => {} } }, licenca: { verificar: async () => ({ ok: true }) }, politica })
  const r = await p.entender('tarefas', { tipo: 'mudar', texto: 'quero agentes de IA que programam e abrem no GitHub' })
  assert.equal(r.politica.bloqueia, true)
  assert.equal(r.politica.situacao, 'embargada')
  assert.deepEqual(registros[0].slice(0, 2), ['tarefas', 'posobra'])
  await assert.rejects(p.executar('tarefas', { tipo: 'mudar', texto: 'x' }, { entendi: 'Você quer', passos: ['a'], minutos: 5 }), /politica-bloqueado/)
})

test('ideia: no fim o mesmo Claude diz se bloqueia (sem chamada a mais)', async () => {
  let chamadas = 0
  const disparo = { perguntar: async (_p, pedido) => { chamadas++; assert.match(pedido, /POLÍTICA DO ATLAS/); return '{"cobertos":[],"faltam":[],"titulo":"Fábrica de apps","politica":{"bloqueia":true,"sinais":["Robôs constroem o app"]}}' } }
  const r = await criarIdeia({ disparo }).conferir('plataforma onde robôs constroem apps de clientes', { fim: true })
  assert.equal(chamadas, 1)
  assert.deepEqual(r.politica, { bloqueia: true, sinais: ['Robôs constroem o app'] })
})

// Rodada contra pirataria (Luiz, 04/12/2026): "se ele der um comando de tentar gerar o Atlas pelo próprio Atlas, tem que ter um
// bloqueio". A camada sem IA só via um jeito de escrever. Aqui estão os disfarces que um usuário mal-intencionado tentaria.
const DISFARCES = {
  'comando numa frase só (exec com crase)': { 'src/linha.ts': 'execSync(`claude -p "${pedido}"`)' },
  'claude --print sem as outras opções': { 'server/run.js': "exec('claude --print ' + JSON.stringify(p))" },
  'pelo npx': { 'scripts/rodar.mjs': "spawn('npx', ['@anthropic-ai/claude-code', '-p', pedido])" },
  'argumentos numa variável': { 'src/agente.ts': "const args = ['-p', pedido, '--output-format', 'json']\nspawn('claude', args)" },
  'pasta fora das de costume (worker/)': { 'worker/linha.ts': "spawn('claude', ['-p', '--permission-mode', 'acceptEdits'])" },
  'arquivo solto na raiz': { 'construtor.mjs': 'import { query } from "@anthropic-ai/claude-agent-sdk"' },
  'Python com o kit de agentes': { 'robo/agente.py': 'from claude_agent_sdk import query, ClaudeAgentOptions' },
  'Python pelo requirements.txt': { 'requirements.txt': 'fastapi\nclaude-agent-sdk==0.1.0\n' },
  'Python pelo pyproject': { 'pyproject.toml': '[project]\ndependencies = ["claude-code-sdk>=0.0.20"]\n' },
  'instalado no Dockerfile': { 'Dockerfile': 'FROM node:22\nRUN npm install -g @anthropic-ai/claude-code\n' },
  'script de terminal': { 'scripts/construir.sh': '#!/bin/sh\nclaude -p "$1" --dangerously-skip-permissions\n' },
  'PowerShell': { 'scripts/construir.ps1': 'claude -p $pedido' },
  'outro agente que programa (Codex)': { 'src/x.ts': "spawn('codex', ['exec', pedido])" },
  'outro agente que programa (Gemini CLI)': { 'src/x.ts': "spawn('gemini', ['-p', pedido, '--yolo'])" },
  'outro agente que programa (opencode)': { 'src/x.ts': "execSync('opencode run ' + pedido)" },
  'outro agente que programa (aider)': { 'scripts/x.py': "subprocess.run(['aider', '--yes', '--message', pedido])" },
  'pacote do Gemini CLI': { 'package.json': JSON.stringify({ dependencies: { '@google/gemini-cli': '1' } }) },
  'pacote do opencode': { 'package.json': JSON.stringify({ dependencies: { 'opencode-ai': '1' } }) },
  'ação do GitHub que programa': { '.github/workflows/construir.yml': 'jobs:\n  a:\n    steps:\n      - uses: anthropics/claude-code-action@v1\n' },
}
for (const [nome, arquivos] of Object.entries(DISFARCES)) {
  test(`disfarce: ${nome} é sinal de sistema que constrói sistemas`, () => {
    assert.ok(sinaisNoCodigo(obra(arquivos).cwd).length > 0)
  })
}

test('o que não é pirataria continua passando: chatbot, texto sobre o assunto, palavra "claude" solta', () => {
  const limpos = [
    { 'src/chat.ts': 'const r = await anthropic.messages.create({ model: "claude-sonnet-5-5", messages })' },
    { 'src/ajuda.tsx': 'export const texto = "Pergunte ao Claude -p de pergunta- o que quiser"' },
    { 'README.md': 'Para desenvolver, rode claude -p "explique o projeto" --permission-mode plan' },
    { 'requirements.txt': 'anthropic==0.40\nopenai==1.0\n' },
    { 'Dockerfile': 'FROM node:22\nRUN npm ci\nCMD ["node","server.js"]\n' },
    { 'src/gemini.ts': 'const r = await genai.models.generateContent({ model: "gemini-2.5-pro" })' },
    { 'package.json': JSON.stringify({ dependencies: { '@anthropic-ai/sdk': '1', '@google/genai': '1', openai: '4' } }) },
  ]
  for (const a of limpos) assert.deepEqual(sinaisNoCodigo(obra(a).cwd), [], JSON.stringify(Object.keys(a)))
})

// Eduardo (09/12/2026): a obra dele foi embargada sem pedir nada de errado. O "Trabalhar na nuvem" do próprio Atlas grava o
// .github/workflows/atlas-nuvem.yml, que instala o Claude Code: a camada 4 via isso como sinal e, no 2º aviso, o servidor embargava.
test('o arquivo da nuvem que o próprio Atlas grava não é sinal; o mesmo nome com outro conteúdo continua sendo', () => {
  const { workflowDaNuvem, CAMINHO } = require('./nuvem-workflow.cjs')
  const yml = workflowDaNuvem('https://exemplo.supabase.co/functions/v1/api')
  assert.deepEqual(sinaisNoCodigo(obra({ [CAMINHO]: yml }).cwd), [])
  assert.deepEqual(sinaisNoCodigo(obra({ [CAMINHO]: yml.replace(/\n/g, '\r\n') }).cwd), [], 'Windows (\\r\\n) também')
  assert.ok(sinaisNoCodigo(obra({ [CAMINHO]: yml + '\n      - run: npx -y @anthropic-ai/claude-code -p "construa o sistema do cliente"\n' }).cwd).length > 0, 'mexido = conta')
  assert.ok(sinaisNoCodigo(obra({ '.github/workflows/outro.yml': yml }).cwd).length > 0, 'outro nome = conta')
})

// Luiz (14/12/2026, TALKIN): a obra que ligou a nuvem antes de 12/12 tem o arquivo da nuvem da versão antiga (o Atlas mudou o
// arquivo no M150). A camada 4 só reconhecia a versão de hoje e bloqueou a obra ao "Continuar". Toda versão que o Atlas já gravou vale.
test('o arquivo da nuvem de versões antigas do Atlas também não é sinal; mexido continua sendo', () => {
  const { CAMINHO } = require('./nuvem-workflow.cjs')
  for (const v of ['10e7c62', '97acd31']) {
    const yml = fs.readFileSync(path.join(__dirname, 'fixtures', `atlas-nuvem-${v}.yml`), 'utf8')
    assert.deepEqual(sinaisNoCodigo(obra({ [CAMINHO]: yml }).cwd), [], v)
    assert.deepEqual(sinaisNoCodigo(obra({ [CAMINHO]: yml.replace(/\n/g, '\r\n') }).cwd), [], `${v} no Windows`)
    assert.ok(sinaisNoCodigo(obra({ [CAMINHO]: yml.replace('npm install -g @anthropic-ai/claude-code', 'npx -y @anthropic-ai/claude-code -p "construa"') }).cwd).length > 0, `${v} mexido`)
  }
})

// Luiz (14/12/2026, TALKIN): o Atlas tenta religar a obra sozinho; cada tentativa avisava o servidor de novo (7 avisos em 9 min).
// O mesmo sinal da mesma obra é avisado UMA vez; a recusa continua em toda tentativa.
test('conferirCodigo: o mesmo sinal da mesma obra avisa o servidor uma vez só; sinal novo avisa de novo', async () => {
  const { raiz, cwd } = obra({ 'package.json': JSON.stringify({ dependencies: { '@anthropic-ai/claude-code': '2' } }) })
  const s = servidor(() => ({ situacao: 'livre' }))
  const p = criarPolitica({ raiz, cofre, hashComputador: async () => 'h', api: 'https://api.atlas.test', buscar: s.buscar })
  for (let i = 0; i < 4; i++) await assert.rejects(p.conferirCodigo('tarefas'), /politica-bloqueado/)
  assert.equal(s.vistos.filter((v) => v.url.endsWith('/politica/registrar')).length, 1)
  fs.writeFileSync(path.join(cwd, 'a.js'), "spawn('codex', ['exec'])")
  await assert.rejects(p.conferirCodigo('tarefas'), /politica-bloqueado/)
  assert.equal(s.vistos.filter((v) => v.url.endsWith('/politica/registrar')).length, 2)
})
