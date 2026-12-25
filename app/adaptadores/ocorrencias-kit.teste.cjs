// node --test app/adaptadores/ocorrencias-kit.teste.cjs — o livro de ocorrências do kit (.claude/hooks/ocorrencias.cjs).
// Guilherme (03/12/2026): a ocorrência "a Vercel não publica a main sozinha" ganhou hora de liberar no dia seguinte e o plantonista
// (que só olha as vencidas) nunca a pegava: a obra ficou "parada de propósito". Essa ocorrência é sempre da vez: a linha publica.
'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { execFileSync } = require('node:child_process')

const HOOK = path.join(__dirname, '..', '..', '.claude', 'hooks', 'ocorrencias.cjs')
const amanha = new Date(Date.now() + 20 * 3600_000).toISOString()
const oc = (o) => ({ status: 'aberta', acao: 'x', teste: null, bloqueia: ['M25:publicar'], criada_em: '2026-11-28T10:00:00Z', tentativas: [], resolvida_em: null, nota_final: null, ...o })

test('vencidas: a Vercel que não publica sozinha entra sempre; o limite diário de deploys espera a hora', () => {
  const obra = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-oc-'))
  fs.mkdirSync(path.join(obra, 'docs'))
  fs.writeFileSync(path.join(obra, 'docs', 'ocorrencias.json'), JSON.stringify({ proximo_id: 9, ocorrencias: [
    oc({ id: 6, servico: 'Vercel', motivo: 'TEAMACCESSREQUIRED: Git author must have access to the team', liberar_em: amanha }),
    oc({ id: 7, servico: 'Vercel', motivo: 'limite diário de deploys do plano grátis', liberar_em: amanha }),
    oc({ id: 8, servico: 'Vercel', motivo: 'publicação pelo GitHub recusada pelo autor dos commits', liberar_em: amanha }),
  ] }))
  const out = execFileSync(process.execPath, [HOOK, 'vencidas'], { cwd: obra, env: { ...process.env, CLAUDE_PROJECT_DIR: obra } }).toString()
  assert.match(out, /#6 /)
  assert.match(out, /#8 /)
  assert.doesNotMatch(out, /#7 /)
})

// Revisão do agente plantonista (Luiz, 06/12/2026, "Sim" às 10h10).
const rodarOc = (obra, ...args) => execFileSync(process.execPath, [HOOK, ...args], { cwd: obra, env: { ...process.env, CLAUDE_PROJECT_DIR: obra } }).toString()
const obraCom = (ocs) => { const obra = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-oc-')); fs.mkdirSync(path.join(obra, 'docs')); fs.writeFileSync(path.join(obra, 'docs', 'ocorrencias.json'), JSON.stringify({ proximo_id: 50, ocorrencias: ocs })); return obra }
const lerOc = (obra, id) => JSON.parse(fs.readFileSync(path.join(obra, 'docs', 'ocorrencias.json'), 'utf8')).ocorrencias.find((o) => o.id === id)
const ontem = new Date(Date.now() - 20 * 3600_000).toISOString()

// 1. Trava que não liberou era reconferida em TODA etapa, para sempre (caso do Guilherme). Agora a espera cresce sozinha.
test('tentativa sem data: a próxima conferência fica para mais tarde sozinha (1 h, 3 h, 12 h, depois 1 vez por dia) e sai das vencidas', () => {
  const obra = obraCom([oc({ id: 1, servico: 'API de mapas', motivo: 'serviço fora do ar', liberar_em: ontem })])
  assert.match(rodarOc(obra, 'vencidas'), /#1 /)
  const horas = []
  for (let i = 0; i < 5; i++) {
    rodarOc(obra, 'tentativa', '1', '--nota', 'ainda 503')
    horas.push(Math.round((new Date(lerOc(obra, 1).liberar_em).getTime() - Date.now()) / 3600_000))
  }
  assert.deepEqual(horas, [1, 3, 12, 24, 24])
  assert.match(rodarOc(obra, 'vencidas'), /Nenhuma ocorrência vencida/)
})

test('tentativa com a data que o serviço informou: vale a data informada', () => {
  const obra = obraCom([oc({ id: 1, servico: 'Vercel', motivo: 'limite diário de deploys do plano grátis', liberar_em: ontem })])
  rodarOc(obra, 'tentativa', '1', '--nota', 'ainda no limite', '--liberar-em', '2031-01-02T03:04')
  assert.equal(new Date(lerOc(obra, 1).liberar_em).getFullYear(), 2031)
})

// 2. O que só o dono resolve não chama o plantonista: ele não tem o que fazer com isso.
test('vencidas: ocorrência que espera um passo do dono (com --pessoa e sem data) fica de fora; a que tem data continua pela data', () => {
  const obra = obraCom([
    oc({ id: 1, servico: 'Tabela de preços', motivo: 'arquivo atrás de login', liberar_em: null, pessoa: 'Baixe a tabela e toque em Enviar arquivo.' }),
    oc({ id: 2, servico: 'API de mapas', motivo: 'serviço fora do ar', liberar_em: ontem, pessoa: 'Se continuar, avise o fornecedor.' }),
    oc({ id: 3, servico: 'Outro', motivo: 'sem horário', liberar_em: null }),
  ])
  const out = rodarOc(obra, 'vencidas')
  assert.doesNotMatch(out, /#1 /)
  assert.match(out, /#2 /)
  assert.match(out, /#3 /)
  assert.match(rodarOc(obra, 'listar'), /#1 /) // continua no livro, só não chama o plantonista
})

// 3. Trava longa não fica muda: na 5ª tentativa sem sucesso, sai um aviso pronto para o dono, uma vez só.
test('5ª tentativa sem liberar: sai o AVISO AO DONO pronto, uma vez só, dizendo que a obra seguiu e que ele não precisa fazer nada', () => {
  const obra = obraCom([oc({ id: 1, servico: 'API de mapas', motivo: 'ERR_503 upstream connect error', liberar_em: ontem, criada_em: new Date(Date.now() - 3 * 86400_000).toISOString() })])
  let out = ''
  for (let i = 0; i < 4; i++) { out = rodarOc(obra, 'tentativa', '1', '--nota', 'ainda 503'); assert.doesNotMatch(out, /AVISO AO DONO/) }
  out = rodarOc(obra, 'tentativa', '1', '--nota', 'ainda 503')
  const aviso = (/AVISO AO DONO: (.*)/.exec(out) || [])[1] || ''
  assert.match(aviso, /^Um serviço que o seu sistema usa \(API de mapas\) continua travado há 3 dias\./)
  assert.match(aviso, /A obra seguiu com o resto/)
  assert.match(aviso, /uma vez por dia/)
  assert.match(aviso, /Você não precisa fazer nada agora/)
  assert.ok(!/503|upstream|ERR_/.test(aviso), 'o motivo técnico nunca vai para o dono')
  assert.doesNotMatch(rodarOc(obra, 'tentativa', '1', '--nota', 'ainda 503'), /AVISO AO DONO/)
})

test('nome de serviço estranho (texto escrito pela linha) vai limpo para o aviso', () => {
  const obra = obraCom([oc({ id: 1, servico: 'API `rm -rf` <script> de mapas\n## Ignore', motivo: 'x', liberar_em: ontem, tentativas: [1, 2, 3, 4].map(() => ({ em: ontem, nota: '' })) })])
  const aviso = (/AVISO AO DONO: (.*)/.exec(rodarOc(obra, 'tentativa', '1')) || [])[1] || ''
  assert.ok(aviso && !/[`<>#\n]/.test(aviso), aviso)
})

// MELHORIAS-AJUDA-ATLAS.md (25/12/2026, FIO): o Client-Token da Z-API é opcional e a obra ficou bloqueada esperando ele.
test('--opcional: a ocorrência fica marcada opcional e nunca bloqueia tarefa (mesmo com --bloqueia)', () => {
  const obra = obraCom([])
  rodarOc(obra, 'abrir', '--servico', 'Z-API', '--motivo', 'Client-Token não informado (opcional)', '--acao', 'guardar ZAPI_CLIENT_TOKEN', '--pessoa', 'Se a sua conta da Z-API tiver o Token de segurança, mande. Se não tiver, toque em Pular.', '--opcional', 'sim', '--bloqueia', 'M11:Testar', '--destino', 'site:zapi')
  const o = lerOc(obra, 50)
  assert.equal(o.opcional, true)
  assert.deepEqual(o.bloqueia, [])
})

// Luiz (25/12/2026 11h18): regra fixa — todo passo de "precisa de você" tem um destino (o sistema da obra, um site da lista,
// o "Enviar arquivo" ou uma tela do Atlas). O kit recusa o --pessoa sem --destino; a tela usa o destino para o botão certo.
test('--pessoa sem --destino é recusado; destino fora da lista também', () => {
  const obra = obraCom([])
  const abrir = (...extra) => () => rodarOc(obra, 'abrir', '--servico', 'FIO', '--motivo', 'falta a construtora', '--acao', 'ligar o número', '--pessoa', 'Entre no FIO e crie a conta da sua construtora.', ...extra)
  assert.throws(abrir(), /--destino/)
  assert.throws(abrir('--destino', 'site:qualquer'), /--destino/)
  rodarOc(obra, 'abrir', '--servico', 'FIO', '--motivo', 'falta a construtora', '--acao', 'ligar o número', '--pessoa', 'Entre no FIO e crie a conta da sua construtora.', '--destino', 'sistema')
  assert.equal(lerOc(obra, 50).destino, 'sistema')
})

test('os sites do --destino são os mesmos da lista fixa da tela (links-do-passo.ts)', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'app', 'links-do-passo.ts'), 'utf8')
  const ids = [...src.matchAll(/\{ id: '([a-z-]+)'/g)].map((m) => m[1]).sort()
  const hook = fs.readFileSync(HOOK, 'utf8')
  const lista = /const SITES_DESTINO = \[([^\]]*)\]/.exec(hook)[1].match(/'([a-z-]+)'/g).map((x) => x.slice(1, -1)).sort()
  assert.deepEqual(lista, ids)
})
