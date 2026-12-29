// Teste do painel (node --test app/adaptadores/*.teste.cjs). Sem Claude real: a linha de produção é simulada.
'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const http = require('node:http')
const os = require('node:os')
const path = require('node:path')
const { criarPainel, lerPlanoDoTexto, paradaDeOcorrencias } = require('./painel.cjs')
const { criarConstrucao } = require('./construcao.cjs')
const { criarModo } = require('./modo.cjs')
const { lerPlano } = require('../../.claude/hooks/plano.cjs')

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-painel-'))
const ETAPAS = [{ n: 'M1', nome: 'Base', desc: 'a' }, { n: 'M2', nome: 'Agenda', desc: 'b' }, { n: 'M3', nome: 'Pagamento', desc: 'c' }]

function montar(extra = {}) {
  const raiz = tmp(); const home = tmp()
  fs.mkdirSync(path.join(raiz, 'obra'))
  const chamadas = []
  const modos = criarModo({ raiz })
  const c = criarConstrucao({
    raiz, home, modos, claudeEstado: async () => ({ conectado: true }), resolver: () => ({ cmd: 'x' }),
    iniciarFluxo: () => { let t; chamadas.push('religar'); return { parar: () => { chamadas.push('parar'); t({ codigo: null, parado: true }) }, fim: new Promise((r) => { t = r }) } },
  })
  const abertos = []
  const painel = criarPainel({ raiz, home, modos, construcao: c, shell: { openExternal: async (u) => abertos.push(u), openPath: async (u) => { abertos.push(u); return '' } }, kitDir: path.join(__dirname, '..', '..', '.claude'), subir: async () => {}, porta: 1, ...extra })
  return { raiz, home, c, painel, chamadas, abertos, modos }
}
const marcar = (raiz, ate) => {
  const arq = path.join(raiz, 'obra', 'PLAN.md')
  let md = fs.readFileSync(arq, 'utf8'); let ms = 0
  md = md.split('\n').map((l) => { if (/^## Milestone/.test(l)) ms++; return ms && ms <= ate && /^- \[ \]/.test(l) ? l.replace('[ ]', '[x]') : l }).join('\n')
  fs.writeFileSync(arq, md)
}

test('% ponderado igual ao plano.cjs do kit (e à porta local)', async () => {
  const { raiz, c, painel } = montar()
  await c.iniciar('obra', 'Barbearia', 'automatico', ETAPAS)
  marcar(raiz, 1)
  const e = await painel.ler('obra')
  const k = lerPlano(path.join(raiz, 'obra'))
  assert.ok(Math.abs(e.pct - k.pct) < 0.05) // o painel mostra 2 casas; o kit, 1
  assert.equal(lerPlanoDoTexto(fs.readFileSync(path.join(raiz, 'obra', 'PLAN.md'), 'utf8')).pct, k.pct)
  assert.deepEqual(e.etapa, { n: 2, nome: 'Agenda' })
  assert.equal(e.agora.length, 1) // linha rodando
  assert.equal(e.parada, null)
})

test('pausar derruba a linha; continuar religa e reafirma o recomendado do modo', async () => {
  const { home, c, painel, chamadas } = montar()
  await c.iniciar('obra', 'B', 'passo-a-passo', ETAPAS)
  await painel.pausar('obra')
  assert.ok(chamadas.includes('parar'))
  assert.equal((await painel.ler('obra')).pausadaPorVoce, true)
  fs.writeFileSync(path.join(home, '.claude', 'recomendado.json'), JSON.stringify({ ativo: true }))
  await painel.continuar('obra')
  assert.equal((await painel.ler('obra')).pausadaPorVoce, false)
  assert.equal(chamadas.filter((x) => x === 'religar').length, 2)
  assert.equal(JSON.parse(fs.readFileSync(path.join(home, '.claude', 'recomendado.json'), 'utf8')).ativo, false)
})

// Luiz, 11/12/2026 05h25: o Continuar ao abrir o Atlas pergunta a vez da obra na hora (antes era barrado no 1º toque).
test('continuar pergunta a vez da obra antes de religar: com a vez, liga no mesmo toque', async () => {
  const { c, painel, chamadas } = montar()
  await c.iniciar('obra', 'B', 'automatico', ETAPAS)
  await painel.pausar('obra')
  const ordem = []
  const original = c.linha.religar
  c.linha.garantirVez = async (p) => { ordem.push(`vez:${p}`); return { pega: true, com: 'computador' } }
  c.linha.religar = (...a) => { ordem.push('religar'); return original(...a) }
  await painel.continuar('obra')
  assert.deepEqual(ordem, ['vez:obra', 'religar'])
  assert.equal(chamadas.filter((x) => x === 'religar').length, 2)
})

test('passo a passo: etapa pronta espera o OK; aprovarEtapa libera', async () => {
  const { raiz, c, painel } = montar()
  await c.iniciar('obra', 'B', 'passo-a-passo', ETAPAS)
  marcar(raiz, 1)
  assert.deepEqual((await painel.ler('obra')).etapaPronta, { n: 1, nome: 'Base' })
  await painel.aprovarEtapa('obra')
  assert.equal((await painel.ler('obra')).etapaPronta, null)
})

test('aplicarModo regrava modo.json e recomendado.json; modo inválido é recusado', async () => {
  const { home, c, painel, modos } = montar()
  await c.iniciar('obra', 'B', 'automatico', ETAPAS)
  await painel.aplicarModo('obra', 'passo-a-passo')
  assert.equal(await modos.ler('obra'), 'passo-a-passo')
  assert.equal(JSON.parse(fs.readFileSync(path.join(home, '.claude', 'recomendado.json'), 'utf8')).ativo, false)
  await assert.rejects(painel.aplicarModo('obra', 'x'), /modo-invalido/)
})

test('parada por cota: linha.json e ocorrências abertas', async () => {
  const { raiz, c, painel, chamadas } = montar()
  await c.iniciar('obra', 'B', 'automatico', ETAPAS)
  await painel.pausar('obra')
  fs.writeFileSync(path.join(raiz, 'obra', '.atlas', 'linha.json'), JSON.stringify({ estado: 'parou', motivo: 'cota' }))
  assert.equal((await painel.ler('obra')).parada, 'cota')
  assert.equal(paradaDeOcorrencias({ ocorrencias: [{ status: 'aberta', servico: 'Stripe', motivo: 'cobrança recusada' }] }), 'billing')
  assert.equal(paradaDeOcorrencias({ ocorrencias: [{ status: 'resolvida', servico: 'x', motivo: 'cota' }] }), null)
  assert.ok(chamadas.length)
})

test('endereço do canteiro só loopback; abrirTeste só por allowlist', async () => {
  const srv = http.createServer((_q, r) => { r.statusCode = 200; r.end('{}') })
  await new Promise((r) => srv.listen(0, '127.0.0.1', r))
  const porta = srv.address().port
  const { raiz, c, painel, abertos } = montar()
  const p2 = criarPainel({ raiz, modos: criarModo({ raiz }), construcao: c, shell: { openExternal: async (u) => abertos.push(u), openPath: async () => '' }, subir: async () => {}, porta })
  await c.iniciar('obra', 'B', 'automatico', ETAPAS)
  assert.equal(p2.enderecoCanteiro('obra'), null)
  await p2.ler('obra')
  await new Promise((r) => setTimeout(r, 300))
  assert.match(p2.enderecoCanteiro('obra'), new RegExp(`^http://127\\.0\\.0\\.1:${porta}/\\?obra=[0-9a-f]{10}$`))
  assert.equal(p2.enderecoCanteiro('../x'), null)
  await assert.rejects(painel.abrirTeste('obra'), /sem-teste/)
  fs.writeFileSync(path.join(raiz, 'obra', '.atlas', 'teste.json'), JSON.stringify({ url: 'https://evil.example/x' }))
  await assert.rejects(painel.abrirTeste('obra'), /sem-teste/)
  fs.writeFileSync(path.join(raiz, 'obra', '.atlas', 'teste.json'), JSON.stringify({ url: `http://127.0.0.1:${porta}` }))
  await painel.abrirTeste('obra')
  assert.deepEqual(abertos, [`http://127.0.0.1:${porta}`])
  srv.close()
})

test('canteiro real: porta aleatória + nonce; impostor na porta não passa', async () => {
  const { spawn } = require('node:child_process')
  const crypto = require('node:crypto')
  const { portaLivre, responde } = require('./painel.cjs')
  const porta = await portaLivre()
  const nonce = crypto.randomBytes(8).toString('hex')
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-cant-'))
  const f = spawn(process.execPath, [path.join(__dirname, '..', '..', '.claude', 'canteiro', 'server.cjs'), String(porta)], { cwd: dir, stdio: 'ignore', env: { ...process.env, CANTEIRO_NONCE: nonce, CLAUDE_PROJECT_DIR: dir, HOME: dir, USERPROFILE: dir } })
  try {
    let ok = false
    for (let i = 0; i < 20 && !ok; i++) { ok = await responde(porta, nonce); if (!ok) await new Promise((r) => setTimeout(r, 200)) }
    assert.ok(ok)
    assert.equal(await responde(porta, 'nonce-errado'), false)
  } finally { f.kill() }
  const imp = http.createServer((_q, r) => { r.setHeader('content-type', 'application/json'); r.end(JSON.stringify({ obras: [], prova: 'x' })) })
  await new Promise((r) => imp.listen(0, '127.0.0.1', r))
  assert.equal(await responde(imp.address().port, nonce), false)
  imp.close()
})

test('kit do painel: instalado, vem de resources/kit (fora do asar); em desenvolvimento, do .claude do repositório', () => {
  const { kitDirDoApp } = require('./painel.cjs')
  assert.equal(kitDirDoApp({ empacotado: true, recursos: 'C:\\Atlas\\resources' }), path.join('C:\\Atlas\\resources', 'kit'))
  assert.equal(kitDirDoApp({ empacotado: false, recursos: 'x' }), path.join(__dirname, '..', '..', '.claude'))
})

test('trava conhecida de uma conta: o painel devolve a trava (só dados limpos) e a obra NÃO fica parada', async () => {
  const { raiz, c, painel } = montar()
  await c.iniciar('obra', 'Barbearia', 'automatico', ETAPAS)
  fs.mkdirSync(path.join(raiz, 'obra', 'docs'), { recursive: true })
  fs.writeFileSync(path.join(raiz, 'obra', 'docs', 'ocorrencias.json'), JSON.stringify({ proximo_id: 2, ocorrencias: [
    { id: 1, status: 'aberta', servico: 'GitHub', motivo: 'minutos do GitHub Actions acabaram (billing) <script>', acao: 'x', liberar_em: '2026-12-01T03:00:00.000Z', bloqueia: [], tentativas: [] },
  ] }))
  const e = await painel.ler('obra')
  assert.equal(e.parada, null)
  assert.deepEqual(e.trava, { id: 1, tipo: 'github-minutos', servico: 'GitHub', liberaEm: '2026-12-01T03:00:00.000Z' })
  // Luiz (26/12/2026 06h56): deixou o GitHub público e o aviso continuou. O painel conta que está público.
  fs.mkdirSync(path.join(raiz, 'obra', '.atlas'), { recursive: true })
  fs.writeFileSync(path.join(raiz, 'obra', '.atlas', 'visibilidade.json'), JSON.stringify({ versao: 1, publico: true, desde: '2026-11-26T09:55:53.024Z' }))
  assert.equal((await painel.ler('obra')).trava.publico, true)
})

const roteiro = (raiz, r) => { fs.mkdirSync(path.join(raiz, 'obra', '.claude'), { recursive: true }); fs.writeFileSync(path.join(raiz, 'obra', '.claude', 'roteiro.json'), JSON.stringify(r)) }

test('avanço fino (Luiz, 24/11): o trabalho da etapa em andamento já conta, em 2 casas, sem passar do que a etapa vale', async () => {
  let commits = 0
  const { raiz, c, painel } = montar({ contarCommits: () => commits })
  await c.iniciar('obra', 'B', 'automatico', ETAPAS)
  assert.equal((await painel.ler('obra')).pct, 0) // nada começou: 0 de verdade
  roteiro(raiz, { milestone: 'M1', etapa_concluida: 0, branch: 'feat/m1-base' })
  const comecou = (await painel.ler('obra')).pct
  assert.ok(comecou > 0, `começou mostra algo: ${comecou}`)
  roteiro(raiz, { milestone: 'M1', etapa_concluida: 1, branch: 'feat/m1-base' })
  const planejado = (await painel.ler('obra')).pct
  commits = 1
  const umCommit = (await painel.ler('obra')).pct
  roteiro(raiz, { milestone: 'M1', etapa_concluida: 3, branch: 'feat/m1-base' })
  const revisado = (await painel.ler('obra')).pct
  assert.ok(comecou < planejado && planejado < umCommit && umCommit < revisado, [comecou, planejado, umCommit, revisado].join(' < '))
  const k = lerPlano(path.join(raiz, 'obra'))
  const fatiaM1 = 100 * k.milestones[0].peso / k.milestones.reduce((a, m) => a + m.peso, 0)
  assert.ok(revisado < fatiaM1, 'antes da medição, nunca chega ao valor da etapa inteira')
  for (const v of [comecou, planejado, umCommit, revisado]) assert.equal(Math.round(v * 100) / 100, v) // 2 casas
  const e = await painel.ler('obra')
  assert.equal(e.feitas, 0) // "0 de N tarefas" continua honesto
})

test('avanço fino: roteiro de outro milestone (já medido) ou quebrado não conta nada a mais', async () => {
  const { raiz, c, painel } = montar({ contarCommits: () => 5 })
  await c.iniciar('obra', 'B', 'automatico', ETAPAS)
  marcar(raiz, 1)
  const base = (await painel.ler('obra')).pct
  roteiro(raiz, { milestone: 'M1', etapa_concluida: 3 })
  assert.equal((await painel.ler('obra')).pct, base)
  fs.writeFileSync(path.join(raiz, 'obra', '.claude', 'roteiro.json'), '{quebrado')
  assert.equal((await painel.ler('obra')).pct, base)
})

test('vigia (24/11): o painel conta o que o vigia está fazendo (tentando de novo ou precisando de você)', async () => {
  const estados = { obra: { situacao: 'tentando', tentativa: 1, de: 3, motivo: 'A linha parou.', proximaEm: '2026-11-24T10:05:00.000Z' } }
  const { c, painel } = montar({ vigia: { estado: (p) => estados[p] ?? null } })
  await c.iniciar('obra', 'B', 'automatico', ETAPAS)
  assert.deepEqual((await painel.ler('obra')).vigia, estados.obra)
})

// M41: o painel traz as últimas linhas do diário, o último sinal da linha e a hora de volta da cota; e o diário completo.
test('painel: diário (últimas e completo), último sinal e hora de volta da cota', async () => {
  const { criarDiario } = require('./diario.cjs')
  const diario = criarDiario()
  const { raiz, c, painel } = montar({ diario })
  await c.iniciar('obra', 'Barbearia', 'automatico', ETAPAS)
  for (let i = 0; i < 12; i++) diario.registrar(path.join(raiz, 'obra'), { tipo: 'info', texto: `evento ${i}` })
  const e = await painel.ler('obra')
  assert.equal(e.diario.length, 12) // até 40: o diário ocupa a altura toda do canteiro (29/12/2026)
  assert.equal(e.diario.at(-1).texto, 'evento 11')
  assert.ok('sinal' in e)
  assert.equal(e.voltaEm, null)
  const todo = await painel.diario('obra')
  assert.ok(todo.length >= 12)
  c.linha.parar('obra')
  await new Promise((r) => setTimeout(r, 20))
  fs.writeFileSync(path.join(raiz, 'obra', '.atlas', 'linha.json'), JSON.stringify({ versao: 1, estado: 'parou', motivo: 'cota', voltaEm: '2026-11-24T18:40:00.000Z' }))
  assert.equal((await painel.ler('obra')).voltaEm, '2026-11-24T18:40:00.000Z')
})

// M41: aba Cronograma. Previsto guardado no início, real por etapa, término esperado e pausas de cota (do diário).
test('painel: cronograma da obra com previsto, real, esperado e as pausas de cota do diário', async () => {
  const { criarDiario } = require('./diario.cjs')
  const diario = criarDiario()
  const { raiz, c, painel } = montar({ diario })
  await c.iniciar('obra', 'Barbearia', 'automatico', ETAPAS)
  const dir = path.join(raiz, 'obra')
  diario.registrar(dir, { tipo: 'parada', texto: 'Parou: a cota do seu plano do Claude acabou. Volta sozinha às 15:40.' })
  diario.registrar(dir, { tipo: 'info', texto: 'O Atlas começou a trabalhar na obra' })
  const v = await painel.cronograma('obra')
  assert.equal(v.etapas.length, ETAPAS.length)
  assert.ok(Date.parse(v.previstoFim) > Date.parse(v.inicio))
  assert.equal(v.etapas[0].status, 'andamento')
  assert.equal(v.pausas.length, 1)
  assert.ok(v.pausas[0].fim)
})

// Aba Desempenho (Luiz, 26/11/2026): curva S do consumo, ritmo de gasto, pausas previstas pela cota e o plano.
test('painel: desempenho lê o consumo da obra, as pausas de cota do diário e o plano, e guarda o orçamento na 1ª entrega', async () => {
  const { criarDiario } = require('./diario.cjs')
  const { registrarConsumo } = require('./retrato-obra.cjs')
  const diario = criarDiario()
  const { raiz, c, painel } = montar({ diario, plano: () => 'pro' })
  await c.iniciar('obra', 'Barbearia', 'automatico', ETAPAS)
  const dir = path.join(raiz, 'obra')
  await painel.cronograma('obra')
  registrarConsumo(dir, { inicio: new Date().toISOString(), fim: new Date(Date.now() + 1000).toISOString(), custoUsd: 2, duracaoMs: 60_000 })
  const d = await painel.desempenho('obra')
  assert.equal(d.plano, 'pro')
  assert.equal(d.estimativaInicial, true)
  assert.ok(d.realizadoPct > 0)
  assert.ok(Date.parse(d.terminoProjetado) > Date.now())
  assert.ok(Array.isArray(d.serie.previsto) && d.serie.previsto.length > 2)
  assert.equal(fs.existsSync(path.join(dir, '.atlas', 'desempenho.json')), false) // nada entregue ainda: orçamento não fixado
})

test('painel: desempenho sem plano de construção avisa (sem-plano)', async () => {
  const { painel } = montar({ plano: () => 'pro' })
  await assert.rejects(painel.desempenho('obra'), /sem-plano/)
})

// Guilherme (24/11): escolher como seguir. Só vale uma das opções que a linha deu; a escolha vai para a linha e para o diário.
test('decidir: religa a linha com a opção escolhida (só uma das opções oferecidas)', async () => {
  const { criarDiario } = require('./diario.cjs')
  const diario = criarDiario()
  const religadas = []
  const zeradas = []
  const vigia = { estado: () => ({ situacao: 'precisa-voce', tentativa: 0, de: 3, motivo: 'x', opcoes: [{ rotulo: 'Corrigir e revisar de novo', explica: '', recomendada: true }] }), zerar: (p) => zeradas.push(p) }
  const { raiz, c, painel } = montar({ diario, vigia })
  await c.iniciar('obra', 'Barbearia', 'automatico', ETAPAS)
  c.linha.parar('obra'); await new Promise((r) => setTimeout(r, 20))
  const religar = c.linha.religar
  c.linha.religar = (p, o) => { religadas.push([p, o]); return religar(p, o) }
  await assert.rejects(painel.decidir('obra', 'rm -rf'), /opcao-invalida/)
  await painel.decidir('obra', 'Corrigir e revisar de novo')
  assert.deepEqual(religadas, [['obra', { decisao: 'Corrigir e revisar de novo' }]])
  assert.deepEqual(zeradas, ['obra'])
  assert.ok(diario.ler(path.join(raiz, 'obra')).some((e) => /Você escolheu: Corrigir e revisar de novo/.test(e.texto)))
})

test('decidir "Ainda não" (OK para publicar): pausa a obra em vez de religar (não pergunta de novo)', async () => {
  const vigia = { estado: () => ({ situacao: 'precisa-voce', tentativa: 0, de: 3, motivo: 'x', opcoes: [{ rotulo: 'Pode publicar', explica: '', recomendada: true }, { rotulo: 'Ainda não', explica: '', recomendada: false, pausa: true }] }), zerar: () => {} }
  const { raiz, c, painel } = montar({ vigia })
  await c.iniciar('obra', 'Ponto', 'automatico', ETAPAS)
  c.linha.parar('obra'); await new Promise((r) => setTimeout(r, 20))
  const religadas = []
  c.linha.religar = (p, o) => { religadas.push([p, o]) }
  await painel.decidir('obra', 'Ainda não')
  assert.deepEqual(religadas, [])
  assert.equal(JSON.parse(fs.readFileSync(path.join(raiz, 'obra', '.atlas', 'estado.json'), 'utf8')).pausada, true)
})

test('Continuar obra com uma escolha guardada: religa com a escolha', async () => {
  const { raiz, c, painel } = montar()
  await c.iniciar('obra', 'Ponto', 'automatico', ETAPAS)
  c.linha.parar('obra'); await new Promise((r) => setTimeout(r, 20))
  fs.writeFileSync(path.join(raiz, 'obra', '.atlas', 'decisao-pendente.json'), JSON.stringify({ decisao: 'Corrigir e revisar de novo' }))
  const religadas = []
  c.linha.religar = (p, o) => { religadas.push([p, o]) }
  await painel.continuar('obra')
  assert.deepEqual(religadas, [['obra', { decisao: 'Corrigir e revisar de novo' }]])
  assert.equal(fs.existsSync(path.join(raiz, 'obra', '.atlas', 'decisao-pendente.json')), false)
})

// Talkin do Luiz (11/12/2026 00h06): a escolha chegou com um turno ainda rodando e se perdeu; o turno perguntou de novo.
test('decidir com a linha rodando: a escolha fica guardada para o próximo turno (não se perde)', async () => {
  const vigia = { estado: () => ({ situacao: 'precisa-voce', tentativa: 0, de: 3, motivo: 'x', opcoes: [{ rotulo: 'Chamar de talkin-app', explica: '', recomendada: false }] }), zerar: () => {} }
  const { raiz, c, painel } = montar({ vigia })
  await c.iniciar('obra', 'Talkin', 'automatico', ETAPAS)
  assert.equal(c.linha.rodando('obra'), true)
  await painel.decidir('obra', 'Chamar de talkin-app')
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(raiz, 'obra', '.atlas', 'decisao-pendente.json'), 'utf8')).decisao, 'Chamar de talkin-app')
  c.linha.parar('obra')
})

// Luiz (10/12/2026 21h07, obra Talkin): a escolha do nome do cofre tem que valer na hora, sem depender de a linha lembrar.
test('decidir "Chamar de talkin-app": grava a escolha do cofre na obra (a papelada usa sem perguntar de novo)', async () => {
  const vigia = { estado: () => ({ situacao: 'precisa-voce', tentativa: 0, de: 3, motivo: 'x', opcoes: [{ rotulo: 'Chamar de talkin-app', explica: '', recomendada: false }] }), zerar: () => {} }
  const { raiz, c, painel } = montar({ vigia })
  await c.iniciar('obra', 'Talkin', 'automatico', ETAPAS)
  c.linha.parar('obra'); await new Promise((r) => setTimeout(r, 20))
  await painel.decidir('obra', 'Chamar de talkin-app')
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(raiz, 'obra', '.atlas', 'nome-do-cofre.json'), 'utf8')), { nome: 'talkin-app' })
  c.linha.parar('obra')
})

test('painel: desempenho fixa o orçamento quando a 1ª etapa é entregue e depois usa o guardado', async () => {
  const { registrarConsumo } = require('./retrato-obra.cjs')
  const { raiz, c, painel } = montar({ plano: () => 'max' })
  await c.iniciar('obra', 'Barbearia', 'automatico', ETAPAS)
  const dir = path.join(raiz, 'obra')
  await painel.cronograma('obra')
  registrarConsumo(dir, { fim: new Date(Date.now() + 1000).toISOString(), custoUsd: 3, duracaoMs: 60_000 })
  marcar(raiz, 1)
  const d = await painel.desempenho('obra')
  assert.equal(d.estimativaInicial, false)
  const guardado = JSON.parse(fs.readFileSync(path.join(dir, '.atlas', 'desempenho.json'), 'utf8'))
  assert.ok(guardado.orcamento > 0)
  registrarConsumo(dir, { fim: new Date(Date.now() + 2000).toISOString(), custoUsd: 30, duracaoMs: 60_000 })
  const depois = await painel.desempenho('obra')
  assert.equal(depois.orcamento, guardado.orcamento) // não muda mais
  assert.equal(depois.plano, 'max')
})

test('painel: etapa que já estava pronta quando a construção começou não fixa um orçamento minúsculo (caso do Eduardo)', async () => {
  const { registrarConsumo } = require('./retrato-obra.cjs')
  const { raiz, c, painel } = montar({ plano: () => 'pro' })
  await c.iniciar('obra', 'Barbearia', 'automatico', ETAPAS)
  const dir = path.join(raiz, 'obra')
  marcar(raiz, 1) // já veio pronta
  await painel.cronograma('obra') // o cronograma nasce com ela entregue
  registrarConsumo(dir, { fim: new Date(Date.now() + 1000).toISOString(), custoUsd: 40, duracaoMs: 60 * 60_000 })
  const d = await painel.desempenho('obra')
  assert.equal(d.estimativaInicial, true)
  assert.equal(d.ritmo, null)
  assert.ok(d.realizadoPct <= 80, String(d.realizadoPct))
  assert.equal(fs.existsSync(path.join(dir, '.atlas', 'desempenho.json')), false)
})

test('histórico da obra: começo pelo diário/modo/consumo (o mais cedo) e entregas pelo git (merge MN ou medição)', () => {
  const { historicoDaObra } = require('./painel.cjs')
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-hist-'))
  fs.mkdirSync(path.join(dir, '.atlas'))
  fs.writeFileSync(path.join(dir, '.atlas', 'modo.json'), JSON.stringify({ versao: 1, modo: 'automatico', escolhidoEm: '2026-11-26T12:00:00.000Z' }))
  const diario = [{ tipo: 'info', texto: 'O Atlas começou a trabalhar na obra', em: '2026-11-26T12:01:00.000Z' }]
  const git = () => ({ status: 0, stdout: [
    '2026-11-26T20:00:00-03:00\tMerge pull request #3: M2 — Site e cadastro',
    '2026-11-26T15:30:00-03:00\tdocs(m2): medição',
    '2026-11-26T14:00:00-03:00\tMerge pull request #2: M1 — Base com empresas separadas',
    '2026-11-26T09:00:00-03:00\tprimeiro commit',
  ].join('\n') })
  const h = historicoDaObra(dir, diario, git)
  assert.equal(h.inicio, '2026-11-26T12:00:00.000Z')
  assert.equal(h.entregas[1], '2026-11-26T17:00:00.000Z')
  assert.equal(h.entregas[2], '2026-11-26T18:30:00.000Z', 'a 1ª entrega (medição) vale')
  assert.deepEqual(historicoDaObra(dir, [], () => { throw new Error('sem git') }).entregas, {})
})

// Guilherme (27/11): religou o Supabase e a obra continuou parada, com a pergunta velha na tela.
test('retomarAposConta: a obra parada pela conta continua sozinha, a pergunta velha some e o diário conta; pausada pelo cliente fica pausada', async () => {
  const { criarDiario } = require('./diario.cjs')
  const diario = criarDiario()
  const zeradas = []
  const vigia = { estado: () => null, zerar: (p) => zeradas.push(p) }
  const { raiz, c, painel } = montar({ diario, vigia })
  await c.iniciar('obra', 'Barbearia', 'automatico', ETAPAS)
  c.linha.parar('obra'); await new Promise((r) => setTimeout(r, 20))
  const religadas = []
  const religar = c.linha.religar
  c.linha.religar = (p, o) => { religadas.push(p); return religar(p, o) }
  assert.equal(await painel.retomarAposConta('obra', ['Supabase']), true)
  assert.deepEqual(religadas, ['obra'])
  assert.deepEqual(zeradas, ['obra'])
  assert.ok(diario.ler(path.join(raiz, 'obra')).some((e) => e.texto === 'Supabase ligado de novo. Continuando de onde parou.'))
  c.linha.parar('obra'); await new Promise((r) => setTimeout(r, 20))
  await painel.pausar('obra')
  assert.equal(await painel.retomarAposConta('obra', ['Supabase']), false)
  assert.equal(religadas.length, 1)
})

// Consumo no admin (Luiz, 01/12/2026): o painel entrega só os números de cada rodada (nunca texto), com o tipo de trabalho.
test('painel: consumo da obra só com números e o tipo (rodada da linha vira "linha")', async () => {
  const { raiz, painel } = montar()
  fs.mkdirSync(path.join(raiz, 'obra', '.atlas'), { recursive: true })
  fs.writeFileSync(path.join(raiz, 'obra', '.atlas', 'consumo.jsonl'), [
    { inicio: '2026-12-01T10:00:00Z', fim: '2026-12-01T10:30:00Z', motivo: 'concluiu', passos: 40, duracaoMs: 1800000, custoUsd: 1.5, entrada: 10, saida: 20, cacheLido: 300, cacheCriado: 40, modelos: ['claude-sonnet-5-5'], segredo: 'x' },
    { inicio: '2026-12-01T11:00:00Z', fim: '2026-12-01T11:01:00Z', tipo: 'ajuda', passos: 3, duracaoMs: 60000, custoUsd: 0.2, entrada: 1, saida: 2, cacheLido: 3, cacheCriado: 4 },
    'linha quebrada',
  ].map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join('\n') + '\n')
  const c = await painel.consumo('obra')
  assert.deepEqual(c, [
    { fim: '2026-12-01T10:30:00.000Z', tipo: 'linha', motivo: 'concluiu', custo: 1.5, passos: 40, entrada: 10, saida: 20, cache_lido: 300, cache_criado: 40, duracao_ms: 1800000 },
    { fim: '2026-12-01T11:01:00.000Z', tipo: 'ajuda', motivo: null, custo: 0.2, passos: 3, entrada: 1, saida: 2, cache_lido: 3, cache_criado: 4, duracao_ms: 60000 },
  ])
})

test('painel: consumo leva o gasto de cada agente (só nomes conhecidos e números)', async () => {
  const { raiz, painel } = montar()
  fs.mkdirSync(path.join(raiz, 'obra', '.atlas'), { recursive: true })
  fs.writeFileSync(path.join(raiz, 'obra', '.atlas', 'consumo.jsonl'), JSON.stringify({ inicio: '2026-12-01T10:00:00Z', fim: '2026-12-01T10:30:00Z', motivo: 'concluiu', passos: 4, duracaoMs: 1, custoUsd: 2, entrada: 1, saida: 1, cacheLido: 1, cacheCriado: 1,
    agentes: { coordenador: { entrada: 1, saida: 2, cacheLido: 3, cacheCriado: 4, custo: 0.5, chamadas: 0 }, implementador: { entrada: 1, saida: 2, cacheLido: 3, cacheCriado: 4, custo: 1.5, chamadas: 1 }, 'Nome Estranho!': { custo: 9 } } }) + '\n')
  const [c] = await painel.consumo('obra')
  assert.deepEqual(c.agentes, { coordenador: { custo: 0.5, saida: 2, cache_lido: 3, chamadas: 0 }, implementador: { custo: 1.5, saida: 2, cache_lido: 3, chamadas: 1 } })
})

// Luiz (02/12/2026, performance): a tela da obra pedia o git a cada 5 s e o Atlas inteiro esperava ele responder (spawnSync).
// Agora a conta roda em segundo plano: devolve o último valor na hora e atualiza sozinha, no máximo a cada 15 s.
test('contador de commits: nunca prende o Atlas (responde do cache e conta em segundo plano)', async () => {
  const { criarContadorDeCommits } = require('./painel.cjs')
  let t = 0
  const chamadas = []
  let responder
  const c = criarContadorDeCommits({ agora: () => t, contar: (cwd, branch) => { chamadas.push(branch); return new Promise((r) => { responder = r }) } })
  assert.equal(c('obra', 'feat/m1-base'), 0) // primeira vez: 0 na hora, conta em segundo plano
  assert.equal(chamadas.length, 1)
  assert.equal(c('obra', 'feat/m1-base'), 0) // ainda contando: não dispara outra
  assert.equal(chamadas.length, 1)
  responder(3); await new Promise((r) => setTimeout(r, 5))
  assert.equal(c('obra', 'feat/m1-base'), 3)
  t += 10_000; c('obra', 'feat/m1-base')
  assert.equal(chamadas.length, 1) // menos de 15 s: usa o que tem
  t += 6_000; assert.equal(c('obra', 'feat/m1-base'), 3)
  assert.equal(chamadas.length, 2) // passou de 15 s: conta de novo (em segundo plano)
  responder(Promise.reject(new Error('git fora'))); await new Promise((r) => setTimeout(r, 5))
  assert.equal(c('obra', 'feat/m1-base'), 3) // falhou: fica com o último valor
})

// ───── Projeto da obra no painel (protótipo aprovado pelo Luiz em 05/12/2026, 18h43) ─────
const { lerProjetoMd } = require('./painel.cjs')
const PROJETO_MD = ['# Projeto da obra — Loja da Ju', '', '## O que o sistema guarda', '- **Produtos** (`produtos`): nome, tamanho, cor', '- **Vendas** (`vendas`): quem vendeu, quando', '(um item por tipo de dado)', '', '## Quem pode ver e mudar', '- **Dono**: vê e muda tudo', '- **Quem não entrou**: não vê nada', '', '## Regras', '- **R1.** O estoque nunca fica abaixo de zero. Exemplo: tem 2, vender 3 → não deixa.', '- **R2.** Avisa com 3 peças ou menos. <script>alert(1)</script>', '', '## O que cada tela usa', '- **Vendas** (`prototipo/x.html`): usa Produtos; regras R1', '', '## Seção inventada', '- não entra'].join('\n')

test('projeto.md vira as quatro partes em texto limpo, sem os nomes técnicos e sem HTML', () => {
  const p = lerProjetoMd(PROJETO_MD)
  assert.deepEqual(p.partes.map((x) => x.titulo), ['O que o sistema guarda', 'Quem pode ver e mudar', 'Regras', 'O que cada tela usa'])
  assert.deepEqual(p.partes[0].linhas, [{ forte: 'Produtos', texto: 'nome, tamanho, cor' }, { forte: 'Vendas', texto: 'quem vendeu, quando' }])
  assert.deepEqual(p.partes[1].linhas[1], { forte: 'Quem não entrou', texto: 'não vê nada' })
  assert.equal(p.partes[2].linhas[0].forte, 'R1.')
  assert.match(p.partes[2].linhas[0].texto, /^O estoque nunca fica abaixo de zero\. Exemplo: tem 2, vender 3 → não deixa\.$/)
  assert.ok(!/[<>`]/.test(JSON.stringify(p)))
  assert.equal(p.partes[3].linhas[0].texto, 'usa Produtos; regras R1')
  assert.deepEqual({ dados: p.dados, papeis: p.papeis, regras: p.regras }, { dados: 2, papeis: 2, regras: 2 })
})

test('projeto.md vazio, torto ou enorme não quebra: sem as partes, não há projeto para mostrar', () => {
  assert.equal(lerProjetoMd(''), null)
  assert.equal(lerProjetoMd('# só um título\ntexto solto'), null)
  const grande = lerProjetoMd('## Regras\n' + Array.from({ length: 500 }, (_, i) => `- **R${i}.** regra ${'x'.repeat(500)}`).join('\n'))
  assert.equal(grande.partes[0].linhas.length, 60)
  assert.ok(grande.partes[0].linhas[0].texto.length <= 300)
})

test('painel.projeto: escrito, escrevendo (o plano cita e o arquivo ainda não existe) ou nada (obra antiga)', async () => {
  const { painel, raiz } = montar()
  const cwd = path.join(raiz, 'obra')
  fs.writeFileSync(path.join(cwd, 'PLAN.md'), '# PLAN — X\nFonte da verdade: prototipo/\n\n## Milestone 1 — A\npeso: 2\nspec: regras.md, telas.md\ntela: \n- [ ] a\nNotas:\n')
  assert.equal(await painel.projeto('obra'), null)
  fs.writeFileSync(path.join(cwd, 'PLAN.md'), '# PLAN — X\nFonte da verdade: prototipo/\n\n## Milestone 1 — A\npeso: 2\nspec: projeto.md, regras.md, telas.md\ntela: \n- [ ] a\nNotas:\n')
  assert.deepEqual(await painel.projeto('obra'), { estado: 'escrevendo' })
  fs.writeFileSync(path.join(cwd, 'projeto.md'), PROJETO_MD)
  const p = await painel.projeto('obra')
  assert.equal(p.estado, 'escrito')
  assert.equal(p.regras, 2)
  await assert.rejects(painel.projeto('../fora'), /obra-invalida/)
})

test('projeto: o que o Atlas supôs vem marcado (sem a marca no texto) e contado', () => {
  const p = lerProjetoMd('## Quem pode ver e mudar\n- **Dono**: vê e muda tudo\n- **Vendedora**: vê só as vendas dela (suposição do Atlas)\n## Regras\n- **R1.** Desconto até 10% (Suposição do Atlas). Exemplo: R$ 100 → R$ 90.')
  assert.equal(p.suposicoes, 2)
  assert.deepEqual(p.partes[0].linhas[1], { forte: 'Vendedora', texto: 'vê só as vendas dela', suposicao: true })
  assert.equal(p.partes[0].linhas[0].suposicao, undefined)
  assert.equal(p.partes[1].linhas[0].suposicao, true)
  assert.ok(!/suposição do Atlas/i.test(JSON.stringify(p.partes)))
})

// 08/12/2026 (Luiz): o previsto da curva S nasce em horas de trabalho pelo plano, ou pelo ritmo das obras já feitas aqui.
test('painel: previsto do cronograma sai do plano (Max 45 min por etapa) e, com obras medidas, do ritmo delas', async () => {
  const { c, painel } = montar({ plano: () => 'max' })
  await c.iniciar('obra', 'Barbearia', 'automatico', ETAPAS)
  const v = await painel.cronograma('obra')
  assert.equal(Date.parse(v.previstoFim) - Date.parse(v.inicio), ETAPAS.length * 45 * 60_000)
  // Outra obra já feita, com 3 etapas medidas de 20 min: a próxima obra nasce com 20 min por etapa.
  const m2 = montar({ plano: () => 'max' })
  const feita = path.join(m2.raiz, 'feita', '.atlas')
  fs.mkdirSync(feita, { recursive: true })
  const ini = Date.UTC(2026, 11, 1, 12)
  const real = Object.fromEntries([1, 2, 3].map((n) => [n, { inicio: new Date(ini + (n - 1) * 20 * 60_000).toISOString(), fim: new Date(ini + n * 20 * 60_000).toISOString() }]))
  fs.writeFileSync(path.join(feita, 'cronograma.json'), JSON.stringify({ versao: 1, inicio: new Date(ini).toISOString(), previsto: [], real, historico: true, regra: 2 }))
  await m2.c.iniciar('obra', 'Padaria', 'automatico', ETAPAS)
  const v2 = await m2.painel.cronograma('obra')
  assert.equal(Date.parse(v2.previstoFim) - Date.parse(v2.inicio), ETAPAS.length * 20 * 60_000)
})

// Luiz (10/12/2026 19h52): "Ver como ficou" abria dist/index.html como arquivo e a tela ficava branca.
test('abrirTeste: com o endereço de teste desligado, serve a pasta dist num endereço local (nunca file://)', async () => {
  const { raiz, painel, abertos } = montar()
  fs.mkdirSync(path.join(raiz, 'obra', 'dist', 'assets'), { recursive: true })
  fs.writeFileSync(path.join(raiz, 'obra', 'dist', 'index.html'), '<script src="/assets/a.js"></script>')
  fs.mkdirSync(path.join(raiz, 'obra', '.atlas'), { recursive: true })
  fs.writeFileSync(path.join(raiz, 'obra', '.atlas', 'teste.json'), JSON.stringify({ url: 'http://127.0.0.1:9' })) // ninguém escuta na 9
  await painel.abrirTeste('obra')
  assert.equal(abertos.length, 1)
  assert.match(abertos[0], /^http:\/\/127\.0\.0\.1:\d+\/$/)
  assert.notEqual(abertos[0], 'http://127.0.0.1:9')
  assert.match(await (await fetch(abertos[0])).text(), /assets\/a\.js/)
  painel.encerrar()
})

test('atividade: as últimas ações da obra para o celular (vazio sem ninguém trabalhando; pasta conferida)', async () => {
  const { c, painel } = montar()
  await c.iniciar('obra', 'B', 'automatico', ETAPAS)
  assert.deepEqual(await painel.atividade('obra'), [])
  await assert.rejects(painel.atividade('../fora'))
})

// Luiz (24/12/2026 19h30, FIO): "Hoje, ~20h" com "faltam ≈ 3 min" às 19h30. Perto do fim, a previsão mostra os minutos.
test('previsão perto do fim mostra hora e minuto, coerente com o que falta', () => {
  const { textoPrevisao } = require('./painel.cjs')
  const agora = new Date(2026, 11, 24, 19, 30)
  assert.equal(textoPrevisao(agora, 3), 'Hoje, ~19h33')
  assert.equal(textoPrevisao(agora, 45), 'Hoje, ~20h15')
  assert.equal(textoPrevisao(new Date(2026, 11, 24, 9, 0), 5 * 60), 'Hoje, ~14h')
})

// Luiz (29/12/2026 15h24, FIO): escolheu "Rodar a prova pelo servidor" com a obra na nuvem. A escolha se perdeu, a obra voltou sem ela
// e o segundo clique deu "opcao-invalida".
const comPergunta = () => {
  let ops = [{ rotulo: 'Rodar a prova pelo servidor', explica: '', recomendada: true }]
  return { estado: () => (ops ? { situacao: 'precisa-voce', tentativa: 0, de: 3, motivo: 'x', opcoes: ops } : null), zerar: () => { ops = null } }
}
const guardada = (raiz) => { try { return JSON.parse(fs.readFileSync(path.join(raiz, 'obra', '.atlas', 'decisao-pendente.json'), 'utf8')).decisao } catch { return null } }
test('decidir com a obra na nuvem: a escolha fica guardada, não dá erro, e clicar de novo também não', async () => {
  const { raiz, c, painel } = montar({ vigia: comPergunta() })
  await c.iniciar('obra', 'Ponto', 'automatico', ETAPAS)
  c.linha.parar('obra'); await new Promise((r) => setTimeout(r, 20))
  c.linha.religar = () => { throw new Error('obra-na-nuvem') }
  await painel.decidir('obra', 'Rodar a prova pelo servidor')
  assert.equal(guardada(raiz), 'Rodar a prova pelo servidor')
  await painel.decidir('obra', 'Rodar a prova pelo servidor')
  await assert.rejects(painel.decidir('obra', 'Outra coisa'), /opcao-invalida/)
})
test('decidir: pede a vez da obra antes de religar; religou, a escolha guardada sai', async () => {
  const { raiz, c, painel } = montar({ vigia: comPergunta() })
  await c.iniciar('obra', 'Ponto', 'automatico', ETAPAS)
  c.linha.parar('obra'); await new Promise((r) => setTimeout(r, 20))
  const ordem = []
  c.linha.garantirVez = async () => { ordem.push('vez') }
  c.linha.religar = (_p, o) => { ordem.push(o.decisao) }
  await painel.decidir('obra', 'Rodar a prova pelo servidor')
  assert.deepEqual(ordem, ['vez', 'Rodar a prova pelo servidor'])
  assert.equal(guardada(raiz), null)
})
test('decidir com um erro de verdade: mostra o erro e a escolha não fica presa', async () => {
  const { raiz, c, painel } = montar({ vigia: comPergunta() })
  await c.iniciar('obra', 'Ponto', 'automatico', ETAPAS)
  c.linha.parar('obra'); await new Promise((r) => setTimeout(r, 20))
  c.linha.religar = () => { throw new Error('kit-faltando') }
  await assert.rejects(painel.decidir('obra', 'Rodar a prova pelo servidor'), /kit-faltando/)
  assert.equal(guardada(raiz), null)
})

// Luiz (29/12/2026 16h24, FIO): abriu a obra pelo Canteiro com uma pergunta na tela e ela recomeçou sem a resposta.
test('continuar com uma pergunta aberta não religa por cima dela; com a escolha guardada, religa', async () => {
  const { raiz, c, painel } = montar({ vigia: comPergunta() })
  await c.iniciar('obra', 'Ponto', 'automatico', ETAPAS)
  c.linha.parar('obra'); await new Promise((r) => setTimeout(r, 20))
  const religadas = []
  c.linha.religar = (_p, o) => { religadas.push(o) }
  const dir = path.join(raiz, 'obra', '.atlas')
  fs.writeFileSync(path.join(dir, 'linha.json'), JSON.stringify({ versao: 1, estado: 'parou', motivo: 'precisa-voce', opcoes: [{ rotulo: 'A' }, { rotulo: 'B' }] }))
  await painel.continuar('obra')
  assert.deepEqual(religadas, [])
  fs.writeFileSync(path.join(dir, 'decisao-pendente.json'), JSON.stringify({ decisao: 'A' }))
  await painel.continuar('obra')
  assert.deepEqual(religadas, [{ decisao: 'A' }])
  fs.writeFileSync(path.join(dir, 'linha.json'), JSON.stringify({ versao: 1, estado: 'parou', motivo: 'precisa-voce' })) // pedido sem opções: continuar vale
  await painel.continuar('obra')
  assert.equal(religadas.length, 2)
})
test('o botão Continuar não apaga a pergunta aberta', () => {
  assert.match(fs.readFileSync(path.join(__dirname, '..', 'main.cjs'), 'utf8'), /painel:continuar'[^\n]*!perguntaAberta\([^\n]*vigia\.zerar/)
})
