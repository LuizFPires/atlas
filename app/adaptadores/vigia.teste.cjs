// Teste do vigia da obra (node --test app/adaptadores/*.teste.cjs). Bug de 24/11/2026: a linha parou sem avançar e ninguém soube.
'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { criarVigia, BACKOFF_MIN, MAX_TENTATIVAS } = require('./vigia.cjs')

const MIN = 60_000
function montar({ kitFalha = null, diario = null, diagnosticar = null, preCondicoes = null } = {}) {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-vigia-'))
  fs.mkdirSync(path.join(raiz, 'obra', '.atlas'), { recursive: true })
  fs.writeFileSync(path.join(raiz, 'obra', 'PLAN.md'), '## Milestone 1 — Base\npeso: 1\n- [ ] a\n')
  let t = Date.UTC(2026, 10, 24, 9, 0)
  const religadas = []
  let rodando = false
  const linha = (o) => fs.writeFileSync(path.join(raiz, 'obra', '.atlas', 'linha.json'), JSON.stringify({ versao: 1, ...o }))
  const construcao = { linha: { rodando: () => rodando, religar: (p) => { religadas.push(p); rodando = true; linha({ estado: 'rodando', desde: new Date(t).toISOString() }) } } }
  const garantirKit = async () => { if (kitFalha) throw new Error(kitFalha) }
  const vigia = criarVigia({ raiz, construcao, garantirKit, listar: async () => ['obra'], agora: () => new Date(t), ...(diario ? { diario } : {}), ...(diagnosticar ? { diagnosticar } : {}), ...(preCondicoes ? { preCondicoes } : {}) })
  const parou = (motivo = 'sem-avanco', fala) => { rodando = false; linha({ estado: 'parou', motivo, codigo: 0, fimEm: new Date(t).toISOString(), ...(fala ? { fala } : {}) }) }
  return { raiz, vigia, construcao, religadas, parou, passar: (ms) => { t += ms }, ler: () => vigia.estado('obra') }
}

test('escolha guardada durante um turno: quando a linha para, religa na hora com a escolha e apaga o guardado', async () => {
  const m = montar()
  const religadas = []
  m.construcao.linha.religar = (p, o) => { religadas.push([p, o]) }
  fs.writeFileSync(path.join(m.raiz, 'obra', '.atlas', 'decisao-pendente.json'), JSON.stringify({ decisao: 'Chamar de talkin-app', em: '2026-11-24T09:00:00Z' }))
  m.parou('precisa-voce', 'Qual nome eu dou? OPÇÃO 1: Chamar de talkin-app | ...')
  await m.vigia.rodada()
  assert.deepEqual(religadas, [['obra', { decisao: 'Chamar de talkin-app' }]])
  assert.equal(fs.existsSync(path.join(m.raiz, 'obra', '.atlas', 'decisao-pendente.json')), false)
})

test('escolha guardada: obra pausada pelo cliente não religa; obra na nuvem não perde a escolha', async () => {
  const m = montar()
  const arq = path.join(m.raiz, 'obra', '.atlas', 'decisao-pendente.json')
  fs.writeFileSync(arq, JSON.stringify({ decisao: 'Corrigir e revisar de novo', em: '2026-11-24T09:00:00Z' }))
  fs.writeFileSync(path.join(m.raiz, 'obra', '.atlas', 'estado.json'), JSON.stringify({ versao: 1, pausada: true }))
  const religadas = []
  m.construcao.linha.religar = (p, o) => { religadas.push([p, o]) }
  m.parou('precisa-voce', 'Escolha')
  await m.vigia.rodada()
  assert.deepEqual(religadas, [])
  assert.equal(fs.existsSync(arq), true, 'a escolha continua guardada para o Continuar')
  fs.writeFileSync(path.join(m.raiz, 'obra', '.atlas', 'estado.json'), JSON.stringify({ versao: 1, pausada: false }))
  m.construcao.linha.religar = () => { throw new Error('obra-na-nuvem') }
  await m.vigia.rodada()
  assert.equal(fs.existsSync(arq), true, 'a nuvem devolve depois: a escolha não se perde')
})

test('parou sem avançar: tenta de novo sozinho em 2, 5 e 15 minutos, com o kit garantido antes', async () => {
  const m = montar()
  assert.deepEqual(BACKOFF_MIN, [2, 5, 15])
  m.parou()
  await m.vigia.rodada()
  assert.equal(m.religadas.length, 0) // espera o primeiro intervalo
  assert.equal(m.ler().situacao, 'tentando')
  m.passar(2 * MIN); await m.vigia.rodada()
  assert.equal(m.religadas.length, 1)
  m.passar(20_000); m.parou(); await m.vigia.rodada()
  m.passar(5 * MIN); await m.vigia.rodada()
  assert.equal(m.religadas.length, 2)
  assert.equal(m.ler().tentativa, 2)
})

test('depois de 3 tentativas sem avanço, desiste e pede você (com o motivo)', async () => {
  const m = montar()
  for (let i = 0; i < MAX_TENTATIVAS; i++) { m.parou(); m.passar(20 * MIN); await m.vigia.rodada() }
  m.parou(); m.passar(20 * MIN); await m.vigia.rodada()
  assert.equal(m.religadas.length, MAX_TENTATIVAS)
  const e = m.ler()
  assert.equal(e.situacao, 'precisa-voce')
  assert.match(e.motivo, /não conseguiu trabalhar/)
})

test('trabalhou de verdade depois de religar: zera as tentativas', async () => {
  const m = montar()
  m.parou(); m.passar(2 * MIN); await m.vigia.rodada()
  m.passar(10 * MIN); await m.vigia.rodada() // rodando há 10 min
  assert.equal(m.ler(), null)
})

test('kit fora do ar: conta como tentativa e o motivo diz o que faltou', async () => {
  const m = montar({ kitFalha: 'kit-indisponivel' })
  m.parou(); m.passar(2 * MIN); await m.vigia.rodada()
  assert.equal(m.religadas.length, 0)
  assert.equal(m.ler().tentativa, 1)
  assert.match(m.ler().motivo, /instruções da obra/)
})

test('pausa do cliente, cota ou obra pronta: o vigia não mexe', async () => {
  for (const motivo of ['pausada', 'cota', 'concluiu']) {
    const m = montar()
    m.parou(motivo); m.passar(30 * MIN); await m.vigia.rodada()
    assert.equal(m.religadas.length, 0, motivo)
    assert.equal(m.ler(), null, motivo)
  }
  const m = montar()
  fs.writeFileSync(path.join(m.raiz, 'obra', 'PLAN.md'), '## Milestone 1 — Base\npeso: 1\n- [x] a\n')
  m.parou(); m.passar(30 * MIN); await m.vigia.rodada()
  assert.equal(m.religadas.length, 0)
})

test('"Tentar agora" do cliente zera e religa na hora', async () => {
  const m = montar()
  for (let i = 0; i < MAX_TENTATIVAS + 1; i++) { m.parou(); m.passar(20 * MIN); await m.vigia.rodada() }
  assert.equal(m.ler().situacao, 'precisa-voce')
  m.vigia.zerar('obra')
  assert.equal(m.ler(), null)
})

test('quando desiste, avisa o computador UMA vez (notificação do Windows), com o motivo', async () => {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-vigia-'))
  fs.mkdirSync(path.join(raiz, 'obra', '.atlas'), { recursive: true })
  fs.writeFileSync(path.join(raiz, 'obra', 'PLAN.md'), '## Milestone 1 — Base\npeso: 1\n- [ ] a\n')
  let t = Date.UTC(2026, 10, 24, 9, 0)
  const avisos = []
  const linha = (o) => fs.writeFileSync(path.join(raiz, 'obra', '.atlas', 'linha.json'), JSON.stringify(o))
  const vigia = criarVigia({ raiz, construcao: { linha: { rodando: () => false, religar: () => {} } }, garantirKit: async () => { throw new Error('claude-nao-logado') }, listar: async () => ['obra'], agora: () => new Date(t), aoPrecisar: (p, m) => avisos.push([p, m]) })
  linha({ estado: 'parou', motivo: 'sem-avanco', fimEm: new Date(t).toISOString() })
  for (let i = 0; i < 6; i++) { t += 20 * 60_000; await vigia.rodada() }
  assert.equal(avisos.length, 1)
  assert.equal(avisos[0][0], 'obra')
  assert.match(avisos[0][1], /saiu da conta/)
})

test('linha esperando a pessoa: pede NA HORA (sem gastar 3 tentativas), com a fala da linha e a conta certa', async () => {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-vigia-'))
  fs.mkdirSync(path.join(raiz, 'obra', '.atlas'), { recursive: true })
  fs.writeFileSync(path.join(raiz, 'obra', 'PLAN.md'), '## Milestone 1 — Base\npeso: 1\n- [ ] a\n')
  const t = Date.UTC(2026, 10, 24, 9, 0)
  const avisos = []; const religadas = []
  fs.writeFileSync(path.join(raiz, 'obra', '.atlas', 'linha.json'), JSON.stringify({ estado: 'parou', motivo: 'precisa-voce', fala: 'USUÁRIO: Ligue o GitHub na tela As contas do Atlas (botão Ligar).', fimEm: new Date(t).toISOString() }))
  const vigia = criarVigia({ raiz, construcao: { linha: { rodando: () => false, religar: (p) => religadas.push(p) } }, garantirKit: async () => {}, listar: async () => ['obra'], agora: () => new Date(t), aoPrecisar: (p, m) => avisos.push(m) })
  await vigia.rodada()
  const e = vigia.estado('obra')
  assert.equal(e.situacao, 'precisa-voce')
  assert.equal(e.conta, 'GitHub')
  assert.match(e.fala, /Ligue o GitHub/)
  assert.equal(religadas.length, 0)
  assert.equal(avisos.length, 1)
})

// Obra do Guilherme (24/11, 11:35): a linha trabalhou, abriu o pedido de revisão da M1 e encerrou o turno ("concluiu"). Ninguém
// religava: "Ninguém trabalhando agora" em 5,00%. No automático a obra segue sozinha até o fim.
function montarSeguir({ modo = 'automatico', plan = '## Milestone 1 — Base\npeso: 1\n- [ ] a\n- [ ] b\n\n## Milestone 2 — Ponto\npeso: 1\n- [ ] c\n', estado = {}, preCondicoes, correcoes, conferencia } = {}) {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-vigia-'))
  fs.mkdirSync(path.join(raiz, 'obra', '.atlas'), { recursive: true })
  fs.writeFileSync(path.join(raiz, 'obra', 'PLAN.md'), plan)
  fs.writeFileSync(path.join(raiz, 'obra', '.atlas', 'modo.json'), JSON.stringify({ versao: 1, modo }))
  fs.writeFileSync(path.join(raiz, 'obra', '.atlas', 'estado.json'), JSON.stringify({ versao: 1, ...estado }))
  let t = Date.UTC(2026, 10, 24, 14, 0)
  const religadas = []
  const linhasDiario = []
  fs.writeFileSync(path.join(raiz, 'obra', '.atlas', 'linha.json'), JSON.stringify({ estado: 'parou', motivo: 'concluiu', desde: new Date(t - 40 * 60_000).toISOString(), fimEm: new Date(t).toISOString() }))
  const vigia = criarVigia({ raiz, construcao: { linha: { rodando: () => false, religar: (p) => religadas.push(p) } }, garantirKit: async () => {}, listar: async () => ['obra'], agora: () => new Date(t), ...(preCondicoes ? { preCondicoes } : {}), ...(correcoes ? { correcoes } : {}), ...(conferencia ? { conferencia } : {}), diario: { registrar: (_dir, l) => linhasDiario.push(l) } })
  const concluiu = () => fs.writeFileSync(path.join(raiz, 'obra', '.atlas', 'linha.json'), JSON.stringify({ estado: 'parou', motivo: 'concluiu', desde: new Date(t - 40 * 60_000).toISOString(), fimEm: new Date(t).toISOString() }))
  const avancar = () => fs.writeFileSync(path.join(raiz, 'obra', 'PLAN.md'), fs.readFileSync(path.join(raiz, 'obra', 'PLAN.md'), 'utf8').replace('- [ ]', '- [x]'))
  return { vigia, religadas, diario: linhasDiario, passar: (ms) => { t += ms }, concluiu, avancar }
}

test('economia: turno que terminou sem avançar nada não é religado na hora; no segundo seguido, pede você', async () => {
  const m = montarSeguir()
  m.passar(60_000); await m.vigia.rodada()
  assert.equal(m.religadas.length, 1)
  // a linha religada terminou o turno sem tarefa, commit nem etapa nova
  m.passar(10 * 60_000); m.concluiu()
  m.passar(60_000); await m.vigia.rodada()
  assert.equal(m.religadas.length, 1) // não religa de imediato
  m.passar(5 * 60_000); await m.vigia.rodada()
  assert.equal(m.religadas.length, 2) // uma segunda chance depois de esperar
  m.passar(10 * 60_000); m.concluiu()
  m.passar(30 * 60_000); await m.vigia.rodada()
  assert.equal(m.religadas.length, 2)
  assert.equal(m.vigia.estado('obra').situacao, 'precisa-voce')
  assert.match(m.vigia.estado('obra').motivo, /sem avançar/)
})

test('economia: turno que avançou segue normalmente (sem esperar)', async () => {
  const m = montarSeguir()
  m.passar(60_000); await m.vigia.rodada()
  m.passar(10 * 60_000); m.avancar(); m.concluiu()
  m.passar(60_000); await m.vigia.rodada()
  assert.equal(m.religadas.length, 2)
  assert.equal(m.vigia.estado('obra'), null)
})

test('economia: sem internet ou sem Claude, o vigia não religa (nem gasta tentativa) até voltar', async () => {
  let ok = { ok: false, motivo: 'Sem internet agora.' }
  const m = montarSeguir({ preCondicoes: async () => ok })
  m.passar(60_000); await m.vigia.rodada()
  assert.equal(m.religadas.length, 0)
  m.passar(10 * 60_000); await m.vigia.rodada()
  assert.equal(m.religadas.length, 0)
  ok = { ok: true }
  m.passar(60_000); await m.vigia.rodada()
  assert.equal(m.religadas.length, 1)
})

test('economia: nas tentativas depois de erro, também espera a internet e o Claude antes de gastar uma', async () => {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-vigia-'))
  fs.mkdirSync(path.join(raiz, 'obra', '.atlas'), { recursive: true })
  fs.writeFileSync(path.join(raiz, 'obra', 'PLAN.md'), '## Milestone 1 — Base\npeso: 1\n- [ ] a\n')
  let t = Date.UTC(2026, 10, 24, 9, 0)
  fs.writeFileSync(path.join(raiz, 'obra', '.atlas', 'linha.json'), JSON.stringify({ estado: 'parou', motivo: 'erro', fimEm: new Date(t).toISOString() }))
  const religadas = []
  let ok = { ok: false, motivo: 'O Claude deste computador saiu da conta.' }
  const vigia = criarVigia({ raiz, construcao: { linha: { rodando: () => false, religar: (p) => religadas.push(p) } }, garantirKit: async () => {}, listar: async () => ['obra'], agora: () => new Date(t), preCondicoes: async () => ok })
  await vigia.rodada(); t += 30 * MIN; await vigia.rodada()
  assert.equal(religadas.length, 0)
  assert.equal(vigia.estado('obra').tentativa, 0)
  assert.match(vigia.estado('obra').motivo, /saiu da conta/)
  ok = { ok: true }
  t += MIN; await vigia.rodada()
  assert.equal(religadas.length, 1)
})

test('automático: a linha encerrou o turno com a obra por terminar → segue sozinha em 1 minuto, sem alerta', async () => {
  const m = montarSeguir()
  await m.vigia.rodada()
  assert.equal(m.religadas.length, 0)
  m.passar(60_000); await m.vigia.rodada()
  assert.equal(m.religadas.length, 1)
  assert.equal(m.vigia.estado('obra'), null)
  m.passar(60_000); await m.vigia.rodada()
  assert.equal(m.religadas.length, 1) // uma vez por fim
})

test('passo a passo: segue no meio da etapa, mas espera o OK quando a etapa acabou', async () => {
  const meio = montarSeguir({ modo: 'passo-a-passo' })
  meio.passar(60_000); await meio.vigia.rodada()
  assert.equal(meio.religadas.length, 1)
  const fimDaEtapa = montarSeguir({ modo: 'passo-a-passo', plan: '## Milestone 1 — Base\npeso: 1\n- [x] a\n- [x] b\n\n## Milestone 2 — Ponto\npeso: 1\n- [ ] c\n', estado: { aprovadaAte: 0 } })
  fimDaEtapa.passar(60_000); await fimDaEtapa.vigia.rodada()
  assert.equal(fimDaEtapa.religadas.length, 0)
  const aprovada = montarSeguir({ modo: 'passo-a-passo', plan: '## Milestone 1 — Base\npeso: 1\n- [x] a\n- [x] b\n\n## Milestone 2 — Ponto\npeso: 1\n- [ ] c\n', estado: { aprovadaAte: 1 } })
  aprovada.passar(60_000); await aprovada.vigia.rodada()
  assert.equal(aprovada.religadas.length, 1)
})

test('pausada pelo cliente: não segue', async () => {
  const m = montarSeguir({ estado: { pausada: true } })
  m.passar(5 * 60_000); await m.vigia.rodada()
  assert.equal(m.religadas.length, 0)
})

// Obra do Guilherme (24/11): a fala chegava ao painel com "**", blocos de código e cortada no meio da palavra ("Quali…").
test('a fala mostrada ao cliente vem limpa: sem marcação, sem código e cortada no fim de uma frase', () => {
  const { limparFala } = require('./vigia.cjs')
  const f = limparFala("Parei no M1 porque duas coisas precisam de você.\nOnde estamos:** Milestone 1, na branch 'feat/m1'.\n'''\ngh auth setup-git\n'''\n" + 'Mais um texto longo. '.repeat(30))
  assert.ok(!/\*\*|'''|```/.test(f), f)
  assert.ok(!/gh auth setup-git/.test(f), f)
  assert.ok(f.length <= 300)
  assert.match(f, /[.!?]$/)
})

// M41: o vigia conta no diário cada religada e a desistência (a pessoa vê o que o Atlas fez sozinho).
test('diário: cada religada sozinha e a desistência depois de 3 tentativas', async () => {
  const { criarDiario } = require('./diario.cjs')
  const diario = criarDiario()
  const m = montar({ diario })
  for (const espera of BACKOFF_MIN) { m.parou(); await m.vigia.rodada(); m.passar(espera * MIN); await m.vigia.rodada(); m.passar(20_000) }
  m.parou(); await m.vigia.rodada()
  const tx = diario.ler(path.join(m.raiz, 'obra')).map((e) => `${e.tipo}: ${e.texto}`)
  assert.deepEqual(tx.filter((x) => x.startsWith('retomada: ')), ['retomada: O Atlas religou a obra sozinho (tentativa 1 de 3)', 'retomada: O Atlas religou a obra sozinho (tentativa 2 de 3)', 'retomada: O Atlas religou a obra sozinho (tentativa 3 de 3)'])
  assert.match(tx.at(-1), /^defeito: O Atlas tentou 3 vezes e não conseguiu continuar sozinho/)
})

// M41 (O4): ao desistir, o vigia faz as 10 conferências e o painel mostra a lista (✓ / ✗ com a dica).
test('ao desistir, as conferências do diagnóstico vão junto para o painel', async () => {
  const lista = [{ nome: 'Internet', ok: true }, { nome: 'Trabalho da etapa', ok: false, dica: 'O teste falhou.' }]
  const m = montar({ diagnosticar: async () => lista })
  for (const espera of BACKOFF_MIN) { m.parou(); await m.vigia.rodada(); m.passar(espera * MIN); await m.vigia.rodada(); m.passar(20_000) }
  m.parou(); await m.vigia.rodada()
  await new Promise((r) => setTimeout(r, 20))
  assert.equal(m.ler().situacao, 'precisa-voce')
  assert.deepEqual(m.ler().checagens, lista)
})

// Guilherme (24/11): a linha parou perguntando e o painel não mostrava as opções. O vigia leva as opções para o painel.
test('pedido com opções: o painel recebe as opções para o cliente escolher', async () => {
  const m = montar()
  fs.writeFileSync(path.join(m.raiz, 'obra', '.atlas', 'linha.json'), JSON.stringify({ versao: 1, estado: 'parou', motivo: 'precisa-voce', codigo: 0, fimEm: new Date().toISOString(), fala: 'Escolha como seguir.', opcoes: [{ rotulo: 'Corrigir e revisar de novo', explica: 'x', recomendada: true }, { rotulo: 'Seguir', explica: 'y', recomendada: false }] }))
  await m.vigia.rodada()
  assert.deepEqual(m.ler().opcoes.map((o) => o.rotulo), ['Corrigir e revisar de novo', 'Seguir'])
  assert.equal(m.ler().opcoes[0].recomendada, true)
})

test('opções de escolha levam o tempo e o consumo estimados até a tela', async () => {
  const m = montar()
  fs.writeFileSync(path.join(m.raiz, 'obra', '.atlas', 'linha.json'), JSON.stringify({ versao: 1, estado: 'parou', motivo: 'precisa-voce', codigo: 0, fimEm: new Date().toISOString(), fala: 'Escolha como seguir.', opcoes: [{ rotulo: 'Corrigir', explica: 'x', tempo: '≈ 25 min', consumo: '≈ 120 mil tokens', recomendada: true }, { rotulo: 'Seguir', explica: 'y', tempo: 'x'.repeat(200), recomendada: false }] }))
  await m.vigia.rodada()
  const o = m.ler().opcoes
  assert.equal(o[0].tempo, '≈ 25 min'); assert.equal(o[0].consumo, '≈ 120 mil tokens')
  assert.ok(!o[1].tempo || o[1].tempo.length <= 40)
})

// Eduardo (01/12/2026): 4 horas religando a obra (98,7%) quando só faltava uma coisa que só ele podia fazer (testar logado no site).
// Cada religada gastava cota. Com tudo o que falta preso em ocorrência aberta, o vigia não religa: pede a pessoa uma vez, com o passo.
function ocorrencias(raiz, lista) {
  fs.mkdirSync(path.join(raiz, 'obra', 'docs'), { recursive: true })
  fs.writeFileSync(path.join(raiz, 'obra', 'docs', 'ocorrencias.json'), JSON.stringify({ proximo_id: 9, ocorrencias: lista }))
}
const OC = (o) => ({ id: 1, status: 'aberta', servico: 'Vercel', motivo: 'falta testar o envio logado', acao: 'testar o envio de uma planta no site publicado', teste: null, liberar_em: null, bloqueia: ['M1:publicação'], criada_em: '2026-11-24T08:00:00Z', tentativas: [], resolvida_em: null, nota_final: null, ...o })

test('tudo o que falta preso em ocorrência que precisa da pessoa: não religa e pede uma vez, com o passo a passo e "Pronto, já fiz"', async () => {
  const m = montar()
  ocorrencias(m.raiz, [OC({ pessoa: 'Entre no site publicado com o seu e-mail e envie uma planta em PDF. Se aparecer "Lendo a planta", funcionou.' })])
  m.parou()
  await m.vigia.rodada()
  m.passar(30 * MIN); await m.vigia.rodada()
  assert.equal(m.religadas.length, 0, 'religar só gastaria cota')
  const e = m.ler()
  assert.equal(e.situacao, 'precisa-voce')
  assert.match(e.motivo, /só você pode fazer/)
  assert.match(e.fala, /Entre no site publicado/)
  assert.deepEqual(e.opcoes.map((o) => o.rotulo), ['Pronto, já fiz e funcionou', 'Fiz, mas deu erro'])
})

test('ocorrência de serviço com hora para liberar: espera a hora sem religar nem gastar tentativa', async () => {
  const m = montar()
  ocorrencias(m.raiz, [OC({ servico: 'Vercel', motivo: 'limite de publicações do dia', liberar_em: '2026-11-24T12:00:00Z' })])
  m.parou()
  await m.vigia.rodada()
  m.passar(60 * MIN); await m.vigia.rodada()
  assert.equal(m.religadas.length, 0)
  const e = m.ler()
  assert.equal(e.situacao, 'tentando')
  assert.equal(e.tentativa, 0)
  assert.equal(e.proximaEm, '2026-11-24T12:00:00.000Z')
  m.passar(3 * 60 * MIN); await m.vigia.rodada()
  assert.equal(m.religadas.length, 1, 'na hora de liberar, tenta')
})

// Guilherme (03/12/2026, 17:23): a ocorrência velha #6 ("Vercel, TEAMACCESSREQUIRED", liberar 04/12 09:00) deixava a obra parada até
// o dia seguinte. A Vercel que não publica a main sozinha não se resolve esperando: a própria linha publica (kit). Não se espera por ela.
test('ocorrência "a Vercel não publica sozinha" (autor/TEAM_ACCESS) não segura a obra: religa em vez de esperar a hora', async () => {
  const m = montar()
  ocorrencias(m.raiz, [OC({ id: 6, servico: 'Vercel', motivo: "publicação pelo GitHub recusada pelo autor dos commits (TEAMACCESSREQUIRED)", liberar_em: '2026-12-04T12:00:00Z' })])
  m.parou()
  m.passar(2 * MIN); await m.vigia.rodada()
  m.passar(2 * MIN); await m.vigia.rodada()
  assert.equal(m.religadas.length, 1)
  assert.notEqual(m.ler().proximaEm, '2026-12-04T12:00:00.000Z')
})

// FIO do Luiz (09/12/2026): a ocorrência #1 prendia só o M8, mas o M9 também dependia dela. O vigia religou 3 vezes, cada turno
// parou em segundos sem avançar e a obra terminou em "não conseguiu continuar sozinho". Depois de UM religar sem avanço com
// ocorrência aberta esperando a hora, a obra espera a hora (sem gastar tentativa nem cota) em vez de insistir.
test('ocorrência com hora aberta e o religar não avançou: espera a hora em vez de gastar as tentativas', async () => {
  const m = montar()
  fs.writeFileSync(path.join(m.raiz, 'obra', 'PLAN.md'), '## Milestone 1 — Base\npeso: 1\n- [ ] a\n## Milestone 2 — Mais\npeso: 1\n- [ ] b\n')
  ocorrencias(m.raiz, [OC({ servico: 'Supabase', motivo: 'entrega em produção travada', liberar_em: '2026-11-24T12:00:00Z' })])
  m.parou()
  m.passar(2 * MIN); await m.vigia.rodada()
  assert.equal(m.religadas.length, 1, 'tenta uma vez: talvez o resto ande')
  m.passar(30_000); m.parou() // o turno parou em segundos, sem avançar
  for (let i = 0; i < 6; i++) { m.passar(10 * MIN); await m.vigia.rodada() } // 1 hora
  assert.equal(m.religadas.length, 1, 'não insiste: o resto também depende da ocorrência')
  const e = m.ler()
  assert.equal(e.situacao, 'tentando')
  assert.equal(e.proximaEm, '2026-11-24T12:00:00.000Z')
  assert.match(e.motivo, /Esperando Supabase liberar/)
  m.passar(3 * 60 * MIN); await m.vigia.rodada()
  assert.equal(m.religadas.length, 2, 'na hora de liberar, tenta de novo')
})

test('ocorrência que precisa da pessoa aberta e o religar não avançou: pede a pessoa uma vez em vez de insistir', async () => {
  const m = montar()
  fs.writeFileSync(path.join(m.raiz, 'obra', 'PLAN.md'), '## Milestone 1 — Base\npeso: 1\n- [ ] a\n## Milestone 2 — Mais\npeso: 1\n- [ ] b\n')
  ocorrencias(m.raiz, [OC({ pessoa: 'Entre no site e envie uma planta.' })])
  m.parou()
  m.passar(2 * MIN); await m.vigia.rodada()
  m.passar(30_000); m.parou()
  for (let i = 0; i < 4; i++) { m.passar(10 * MIN); await m.vigia.rodada() }
  assert.equal(m.religadas.length, 1)
  assert.equal(m.ler().situacao, 'precisa-voce')
  assert.match(m.ler().fala, /envie uma planta/)
})

test('ocorrência aberta que não prende tudo o que falta: a obra segue normal', async () => {
  const m = montar()
  fs.writeFileSync(path.join(m.raiz, 'obra', 'PLAN.md'), '## Milestone 1 — Base\npeso: 1\n- [ ] a\n## Milestone 2 — Mais\npeso: 1\n- [ ] b\n')
  ocorrencias(m.raiz, [OC({ pessoa: 'algo' })])
  m.parou()
  m.passar(2 * MIN); await m.vigia.rodada()
  m.passar(2 * MIN); await m.vigia.rodada()
  assert.equal(m.religadas.length, 1)
  const resolvida = montar()
  ocorrencias(resolvida.raiz, [OC({ status: 'resolvida', pessoa: 'algo' })])
  resolvida.parou(); resolvida.passar(2 * MIN); await resolvida.vigia.rodada(); resolvida.passar(2 * MIN); await resolvida.vigia.rodada()
  assert.equal(resolvida.religadas.length, 1)
})

// Luiz (01/12/2026): correção pedida na Ajuda com a obra trabalhando espera na fila; quando a linha para, ela entra antes de tudo,
// mesmo com a obra pronta, pausada ou esperando você.
test('correção da Ajuda na fila: com a linha parada, o vigia aplica a correção (ela mesma religa a linha)', async () => {
  const aplicadas = []
  let tem = true
  const m = montarSeguir({ estado: { pausada: true }, correcoes: { pendente: () => tem, aplicar: async (p) => { aplicadas.push(p); tem = false; return true } } })
  m.passar(60_000); await m.vigia.rodada()
  assert.deepEqual(aplicadas, ['obra'])
  assert.equal(m.religadas.length, 0) // quem religa é a própria correção
  m.passar(60_000); await m.vigia.rodada()
  assert.deepEqual(aplicadas, ['obra'])
})

// Conferência automática (Luiz, 04/12/2026): mudança pronta sem a prova do fiscal. Com a linha parada, o vigia manda conferir.
test('conferência automática: com a linha parada e mudança sem conferir, o vigia manda conferir uma vez e conta no diário', async () => {
  const feitas = []
  let tem = true
  const m = montarSeguir({ plan: '## Milestone 1 — Base\npeso: 1\n- [x] a\n', conferencia: { pendente: () => tem, fazer: async (p) => { feitas.push(p); tem = false; return true } } })
  m.passar(60_000); await m.vigia.rodada()
  assert.deepEqual(feitas, ['obra'])
  m.passar(60_000); await m.vigia.rodada()
  assert.deepEqual(feitas, ['obra'])
})
test('conferência automática: obra pausada pelo cliente não é conferida (o turno extra gastaria o Claude dele sem ele querer)', async () => {
  const feitas = []
  const m = montarSeguir({ estado: { pausada: true }, conferencia: { pendente: () => true, fazer: async (p) => { feitas.push(p); return true } } })
  m.passar(60_000); await m.vigia.rodada()
  assert.deepEqual(feitas, [])
})

test('correção da Ajuda que não entrou: o diário conta, em palavras simples', async () => {
  const m = montarSeguir({ correcoes: { pendente: () => true, aplicar: async () => { throw new Error('correcao-nao-entrou') } } })
  m.passar(60_000); await m.vigia.rodada()
  assert.ok(m.diario.some((l) => l.tipo === 'defeito' && /correção que você pediu na Ajuda/.test(l.texto)))
})

// Luiz (02/12/2026, performance): entre uma etapa e a próxima a obra esperava 1 min + a volta do vigia. Agora segue em segundos.
test('etapa que avançou: a próxima começa uns 15 s depois do fim do turno (não espera 1 minuto)', async () => {
  const m = montarSeguir()
  m.passar(15_000); await m.vigia.rodada()
  assert.equal(m.religadas.length, 1)
  m.passar(10 * 60_000); m.avancar(); m.concluiu()
  m.passar(5_000); await m.vigia.rodada()
  assert.equal(m.religadas.length, 1) // logo no fim, ainda não (dá tempo de o git e o PLAN assentarem)
  m.passar(10_000); await m.vigia.rodada()
  assert.equal(m.religadas.length, 2)
})

// Luiz (03/12/2026, obra do Guilherme): "quando uma obra parar, o Atlas precisa ser explícito com o usuário da causa". Mesmo
// tentando de novo sozinho, o painel recebe o que a linha disse (a causa), limpo; e continua lá depois de desistir.
test('tentando de novo: o painel recebe o que a linha disse; ao desistir, também', async () => {
  const m = montar()
  const fala = 'Não consegui avançar porque os testes da etapa M25 falharam três vezes no mesmo ponto: a tela de entrar não abre.'
  const parouCom = () => { m.parou(); const a = path.join(m.raiz, 'obra', '.atlas', 'linha.json'); fs.writeFileSync(a, JSON.stringify({ ...JSON.parse(fs.readFileSync(a, 'utf8')), fala })) }
  parouCom()
  await m.vigia.rodada()
  assert.equal(m.ler().situacao, 'tentando')
  assert.equal(m.ler().fala, fala)
  for (let i = 0; i < MAX_TENTATIVAS; i++) { parouCom(); m.passar(20 * MIN); await m.vigia.rodada() }
  parouCom(); m.passar(20 * MIN); await m.vigia.rodada()
  assert.equal(m.ler().situacao, 'precisa-voce')
  assert.equal(m.ler().fala, fala)
})

// Luiz, 11/12/2026 06h14: o Claude saiu da conta ("OAuth session expired"), ele entrou de novo e a obra ficou esperando o horário
// da próxima tentativa. Saiu da conta não é defeito da obra: com o Claude conectado, religa na hora, sem gastar tentativa.
const SAIU = 'Failed to authenticate: OAuth session expired and could not be refreshed'
test('Claude saiu da conta e já está conectado: religa na hora, sem esperar o intervalo nem gastar tentativa', async () => {
  const m = montar({ preCondicoes: async () => ({ ok: true }) })
  m.parou('erro', SAIU); await m.vigia.rodada()
  assert.equal(m.religadas.length, 1)
  assert.equal(m.ler().tentativa, 0)
})

test('Claude saiu da conta e ainda não entrou: espera sem gastar tentativa e diz o que fazer; entrou, religa na rodada seguinte', async () => {
  let conectado = false
  const m = montar({ preCondicoes: async () => (conectado ? { ok: true } : { ok: false, motivo: 'O Claude deste computador saiu da conta.' }) })
  m.parou('erro', SAIU); await m.vigia.rodada()
  m.passar(30 * MIN); await m.vigia.rodada()
  assert.equal(m.religadas.length, 0)
  const e = m.ler()
  assert.equal(e.situacao, 'tentando'); assert.equal(e.tentativa, 0); assert.equal(e.codigo, 'claude-nao-logado')
  assert.match(e.motivo, /saiu da conta/)
  conectado = true
  m.passar(MIN); await m.vigia.rodada()
  assert.equal(m.religadas.length, 1)
})

test('Claude saiu da conta de novo logo depois de religar: na 3ª vez volta ao ritmo normal (não fica num laço)', async () => {
  const m = montar({ preCondicoes: async () => ({ ok: true }) })
  for (let i = 0; i < 3; i++) { m.parou('erro', SAIU); m.passar(10_000); await m.vigia.rodada() }
  assert.equal(m.religadas.length, 2)
  assert.equal(m.ler().codigo, 'claude-nao-logado')
})

// Luiz, 11/12/2026 08h45: a obra esperando a nuvem entregar volta sozinha no computador, sem gastar tentativa.
test('obra esperando a vez da nuvem: sem a vez espera sem gastar tentativa; a vez veio, religa na hora', async () => {
  const m = montar()
  let esperando = true; let pega = false; const pedidos = []
  const c = m.construcao
  c.linha.esperandoVez = () => esperando
  c.linha.garantirVez = async (p) => { pedidos.push(p); return pega ? { pega: true, com: 'computador' } : { pega: false, com: 'nuvem' } }
  const religar = c.linha.religar
  c.linha.religar = (p) => { esperando = false; return religar(p) }
  m.parou('erro')
  await m.vigia.rodada()
  assert.equal(m.religadas.length, 0)
  const e = m.ler()
  assert.equal(e.situacao, 'tentando'); assert.equal(e.tentativa, 0)
  assert.match(e.motivo, /nuvem do seu GitHub está terminando um passo/)
  pega = true
  m.passar(60_000); await m.vigia.rodada()
  assert.equal(m.religadas.length, 1)
  assert.deepEqual(pedidos, ['obra', 'obra'])
})

test('TALKIN (15/12/2026): a vez não veio porque a main daqui ficou para trás: diz que está TRAZENDO do GitHub, não que a nuvem está trabalhando', async () => {
  const m = montar()
  const c = m.construcao
  c.linha.esperandoVez = () => true
  c.linha.garantirVez = async () => ({ pega: false, com: 'computador', trazendo: true, motivo: 'main-atrasada' })
  m.parou('erro')
  await m.vigia.rodada()
  assert.equal(m.religadas.length, 0)
  const e = m.vigia.estado('obra')
  assert.equal(e.codigo, 'main-atrasada')
  assert.match(e.motivo, /trazendo do GitHub o que a nuvem já fez/)
  assert.doesNotMatch(e.motivo, /terminando um passo/)
})

// Igor (25/12/2026): o git falhou ao buscar do GitHub (não era main atrasada). A tela diz que está trazendo do GitHub e o diário
// guarda o erro exato uma vez, para a Ajuda ver.
test('git falhou ao buscar do GitHub: trazendo do GitHub, e o erro vai uma vez para o diário', async () => {
  const linhas = []
  const m = montar({ diario: { registrar: (_dir, l) => linhas.push(l) } })
  const c = m.construcao
  c.linha.esperandoVez = () => true
  c.linha.garantirVez = async () => ({ pega: false, com: 'computador', trazendo: true, motivo: 'trazer-falhou', erro: 'fatal: detected dubious ownership in repository' })
  m.parou('erro')
  await m.vigia.rodada()
  m.passar(60_000); await m.vigia.rodada()
  const e = m.vigia.estado('obra')
  assert.equal(e.codigo, 'main-atrasada')
  const diario = linhas.filter((l) => /dubious ownership/.test(l.texto))
  assert.equal(diario.length, 1)
})

// Luiz, 18/12/2026 17h40 ("o Claude já não está ligado para resolver isso sozinho?"): a internet do computador caiu
// (ENOTFOUND). Não é problema da obra nem do Claude: espera a internet voltar sem gastar tentativa e religa na hora.
const SEM_REDE = "API Error: Can't reach the API server — check your internet or DNS (ENOTFOUND)"
test('internet caiu: espera sem gastar tentativa e diz que é a internet; voltou, religa na rodada seguinte', async () => {
  let online = false
  const m = montar({ preCondicoes: async () => (online ? { ok: true } : { ok: false, motivo: 'Este computador está sem internet.' }) })
  m.parou('erro', SEM_REDE); await m.vigia.rodada()
  m.passar(30 * MIN); await m.vigia.rodada()
  assert.equal(m.religadas.length, 0)
  const e = m.ler()
  assert.equal(e.situacao, 'tentando'); assert.equal(e.tentativa, 0); assert.equal(e.codigo, 'sem-internet')
  assert.match(e.motivo, /internet/)
  online = true
  m.passar(MIN); await m.vigia.rodada()
  assert.equal(m.religadas.length, 1)
  assert.equal(m.ler().tentativa, 0)
})

test('internet caindo de novo logo depois de religar: na 4ª vez volta ao ritmo normal (não fica num laço)', async () => {
  const m = montar({ preCondicoes: async () => ({ ok: true }) })
  for (let i = 0; i < 4; i++) { m.parou('erro', SEM_REDE); m.passar(10_000); await m.vigia.rodada() }
  assert.equal(m.religadas.length, 3)
})

test('GitHub saiu do computador com a obra esperando a nuvem: o painel recebe a causa e o motivo certos', async () => {
  const m = montar()
  m.construcao.linha.esperandoVez = () => true
  m.construcao.linha.garantirVez = async () => ({ pega: false, com: 'computador', trazendo: true, motivo: 'trazer-falhou', causa: 'trazer-sem-github', erro: 'fatal: could not read Username' })
  m.parou('erro')
  await m.vigia.rodada()
  const e = m.vigia.estado('obra')
  assert.equal(e.codigo, 'trazer-sem-github')
  assert.match(e.motivo, /GitHub saiu deste computador/)
})

test('obra rodando com o Claude mudo: o vigia encerra (e o ritmo normal religa); acabou de acordar o computador: espera', async () => {
  const linhas = []
  const m = montar({ diario: { registrar: (_d, l) => linhas.push(l) } })
  const encerradas = []; const desde = []
  m.construcao.linha.rodando = () => true
  m.construcao.linha.muda = (_p, d) => { desde.push(d); return 9 }
  m.construcao.linha.encerrarMuda = (p, min) => encerradas.push([p, min])
  fs.writeFileSync(path.join(m.raiz, 'obra', '.atlas', 'linha.json'), JSON.stringify({ estado: 'rodando', desde: '2026-11-24T08:00:00Z' }))
  await m.vigia.rodada()
  assert.deepEqual(encerradas, [['obra', 9]])
  assert.ok(linhas.some((l) => /9 minutos sem responder/.test(l.texto)))
  m.passar(60_000); await m.vigia.rodada(); const antes = desde.at(-1)
  m.passar(60 * 60_000); await m.vigia.rodada()
  assert.ok(desde.at(-1) - antes >= 60 * 60_000, 'depois de dormir 1 hora, a conta do silêncio recomeça')
})

test('pergunta longa: o cartão recebe o começo e a pergunta inteira, sem as linhas OPÇÃO, e a explicação não é cortada', async () => {
  const m = montar()
  const fala = `${'Contexto do que foi feito. '.repeat(20)}\nA senha entre a Omni e o FIO precisa ser trocada.\nOPÇÃO 1: Autorizar | x`
  m.parou('precisa-voce', fala)
  const arq = path.join(m.raiz, 'obra', '.atlas', 'linha.json'); const l = JSON.parse(fs.readFileSync(arq, 'utf8'))
  fs.writeFileSync(arq, JSON.stringify({ ...l, opcoes: [{ rotulo: 'Autorizar', explica: 'e'.repeat(380), recomendada: true }] }))
  await m.vigia.rodada()
  const e = m.ler()
  assert.ok(e.fala.length <= 301)
  assert.match(e.falaToda, /A senha entre a Omni e o FIO precisa ser trocada\.$/)
  assert.equal(e.opcoes[0].explica.length, 380)
})

test('o aviso recebe também o que a obra pede (não só "falta uma coisa")', async () => {
  const m = montar(); const avisos = []
  const v = criarVigia({ raiz: m.raiz, construcao: m.construcao, garantirKit: async () => {}, listar: async () => ['obra'], agora: () => new Date(Date.UTC(2026, 10, 24, 9, 0)), aoPrecisar: (...a) => avisos.push(a) })
  m.parou('precisa-voce', 'Ligue o GitHub na tela de contas.')
  await v.rodada()
  assert.equal(avisos[0][0], 'obra'); assert.match(avisos[0][2], /Ligue o GitHub/)
})

// Luiz (FIO, 26/12/2026 14h46): o M16 esperava uma mensagem de WhatsApp dele e segurou o pedido novo (M17), que não dependia disso.
function esperandoVoce({ bloqueia = ['M1:Testar'], fala = 'Falta uma mensagem real de WhatsApp. Só você pode enviar.', modo = 'automatico' } = {}) {
  const m = montar()
  const pedidos = []
  m.construcao.linha.religar = (p, o) => { pedidos.push([p, o]) }
  fs.writeFileSync(path.join(m.raiz, 'obra', 'PLAN.md'), '## Milestone 1 — Base\npeso: 1\n- [x] a\n- [ ] Testar\n\n## Milestone 2 — Pedido novo\npeso: 1\n- [ ] Construir\n')
  fs.writeFileSync(path.join(m.raiz, 'obra', '.atlas', 'modo.json'), JSON.stringify({ modo }))
  ocorrencias(m.raiz, [OC({ bloqueia, pessoa: 'Mande uma mensagem no WhatsApp.' })])
  m.parou('precisa-voce', fala)
  return { ...m, pedidos }
}
test('uma etapa espera você, mas outra não depende dela: a obra segue com a outra, uma vez só', async () => {
  const m = esperandoVoce()
  await m.vigia.rodada()
  assert.deepEqual(m.pedidos, [['obra', { seguir: 2 }]])
  m.passar(MIN); m.parou('precisa-voce', 'Só você pode enviar.'); await m.vigia.rodada()
  assert.equal(m.pedidos.length, 1, 'não insiste gastando cota')
  assert.equal(m.ler().situacao, 'precisa-voce')
})
test('obra que já estava parada esperando você (versão antiga) também destrava', async () => {
  const m = esperandoVoce()
  fs.writeFileSync(path.join(m.raiz, 'obra', '.atlas', 'vigia.json'), JSON.stringify({ situacao: 'precisa-voce', tentativa: 0, de: 3, motivo: 'x', fimVisto: 'y' }))
  await m.vigia.rodada()
  assert.deepEqual(m.pedidos, [['obra', { seguir: 2 }]])
})
test('não segue sozinha: tudo depende de você, é uma pergunta, passo a passo ou obra pausada', async () => {
  for (const o of [{ bloqueia: ['M1:Testar', 'M2:Construir'] }, { fala: 'Qual cor você prefere?' }, { modo: 'passo-a-passo' }]) {
    const m = esperandoVoce(o); await m.vigia.rodada()
    assert.equal(m.pedidos.length, 0, JSON.stringify(o)); assert.equal(m.ler().situacao, 'precisa-voce')
  }
  const p = esperandoVoce(); fs.writeFileSync(path.join(p.raiz, 'obra', '.atlas', 'estado.json'), JSON.stringify({ pausada: true })); await p.vigia.rodada()
  assert.equal(p.pedidos.length, 0)
})

test('obra presa depois de publicar: o vigia devolve sozinho, antes de qualquer outra coisa', async () => {
  const m = montar()
  const devolvidas = []
  const vigia = criarVigia({ raiz: m.raiz, construcao: m.construcao, garantirKit: async () => {}, listar: async () => ['obra'], devolver: async (p) => { devolvidas.push(p); return { ok: true, continuou: true } } })
  m.parou('pausada')
  await vigia.rodada()
  assert.deepEqual(devolvidas, [], 'sem nada preso, não chama')
  fs.writeFileSync(path.join(m.raiz, 'obra', '.atlas', 'pausa-publicar.json'), '{}')
  await vigia.rodada()
  assert.deepEqual(devolvidas, ['obra'])
})

test('não conseguiu devolver a obra: o vigia continua cuidando dela (não fica preso)', async () => {
  const m = montar()
  const religadas = []
  const construcao = { linha: { rodando: () => false, religar: (p) => religadas.push(p) } }
  const vigia = criarVigia({ raiz: m.raiz, construcao, garantirKit: async () => {}, listar: async () => ['obra'], devolver: async () => { throw new Error('git-falhou') } })
  fs.writeFileSync(path.join(m.raiz, 'obra', '.atlas', 'pausa-publicar.json'), '{}')
  fs.writeFileSync(path.join(m.raiz, 'obra', '.atlas', 'decisao-pendente.json'), JSON.stringify({ decisao: 'sim' }))
  m.parou('precisa-voce', 'x')
  await vigia.rodada()
  assert.deepEqual(religadas, ['obra'])
})

// FIO (28/12/2026, 12h34): o Atlas fechou no meio do trabalho. O linha.json ficou "rodando" para sempre e ninguém religava.
function fechouNoMeio(op = {}, { estado = { pausada: false }, modo = 'automatico', trabalhouMin = 40, paradaHaMin = 60, arquivo } = {}) {
  const linhas = []
  const m = montar({ ...op, diario: { registrar: (_d, l) => linhas.push(l) } })
  const agora = Date.UTC(2026, 10, 24, 9, 0)
  const at = (n) => path.join(m.raiz, 'obra', '.atlas', n)
  const fim = agora - paradaHaMin * MIN
  const desde = new Date(fim - trabalhouMin * MIN).toISOString()
  fs.writeFileSync(at('estado.json'), JSON.stringify(estado))
  if (modo) fs.writeFileSync(at('modo.json'), JSON.stringify({ modo }))
  fs.writeFileSync(at('linha.json'), JSON.stringify(arquivo ? arquivo(desde, new Date(fim).toISOString()) : { versao: 1, estado: 'rodando', desde }))
  fs.mkdirSync(path.join(m.raiz, 'obra', '.canteiro'), { recursive: true })
  const ev = path.join(m.raiz, 'obra', '.canteiro', 'eventos.jsonl')
  fs.writeFileSync(ev, '{}\n'); fs.utimesSync(ev, fim / 1000, fim / 1000)
  return { ...m, linhas }
}

test('o Atlas fechou no meio (linha.json ficou "rodando" e ninguém roda): ao abrir, a obra religa sozinha, uma vez', async () => {
  const m = fechouNoMeio()
  await m.vigia.rodada()
  assert.deepEqual(m.religadas, ['obra'])
  assert.ok(m.linhas.some((l) => l.tipo === 'retomada' && /Atlas foi fechado/.test(l.texto)))
  m.passar(MIN); await m.vigia.rodada()
  assert.equal(m.religadas.length, 1)
})

test('fechou com o fim anotado ("fechou"): também religa ao abrir', async () => {
  const m = fechouNoMeio({}, { arquivo: (desde, fimEm) => ({ versao: 1, estado: 'parou', motivo: 'fechou', desde, fimEm }) })
  await m.vigia.rodada()
  assert.deepEqual(m.religadas, ['obra'])
})

test('fechou no meio, mas pausada por você, sem modo escolhido, pronta ou parada há mais de um dia: não religa', async () => {
  for (const o of [{ estado: { pausada: true } }, { modo: null }, { paradaHaMin: 25 * 60 }]) {
    const m = fechouNoMeio({}, o)
    await m.vigia.rodada()
    assert.equal(m.religadas.length, 0, JSON.stringify(o))
  }
  const m = fechouNoMeio()
  fs.writeFileSync(path.join(m.raiz, 'obra', 'PLAN.md'), '## Milestone 1 — Base\npeso: 1\n- [x] a\n')
  await m.vigia.rodada()
  assert.equal(m.religadas.length, 0)
})

test('fechou no meio e o computador ainda sem internet: espera e religa quando ela voltar', async () => {
  let ok = false
  const m = fechouNoMeio({ preCondicoes: async () => ({ ok, motivo: 'sem internet' }) })
  await m.vigia.rodada()
  assert.equal(m.religadas.length, 0)
  ok = true; m.passar(MIN); await m.vigia.rodada()
  assert.deepEqual(m.religadas, ['obra'])
})

test('caiu poucos minutos depois de ligar, ou não conseguiu religar: segue o ritmo de 2, 5 e 15 min, sem laço', async () => {
  const curto = fechouNoMeio({}, { trabalhouMin: 1, paradaHaMin: 0 })
  await curto.vigia.rodada()
  assert.equal(curto.religadas.length, 0)
  assert.equal(curto.ler().situacao, 'tentando')
  curto.passar(3 * MIN); await curto.vigia.rodada()
  assert.equal(curto.religadas.length, 1)
  const semKit = fechouNoMeio({ kitFalha: 'kit-indisponivel' })
  for (let i = 0; i < 6; i++) { await semKit.vigia.rodada(); semKit.passar(20 * MIN) }
  assert.equal(semKit.ler().situacao, 'precisa-voce')
})

// Luiz (29/12/2026 15h23, FIO): a obra parou com uma pergunta e, por 45 s, a tela disse "nada espera você agora".
test('parouAgora: a pergunta aparece na hora, mesmo com o vigia no meio de uma volta', async () => {
  const m = montar()
  m.parou('concluiu')
  const volta = m.vigia.rodada()
  m.parou('precisa-voce', 'Como você quer seguir?')
  let esperou = 0
  await m.vigia.parouAgora({ esperar: async () => { esperou++; await volta } })
  assert.equal(esperou, 1)
  assert.equal(m.ler().situacao, 'precisa-voce')
})
test('o Atlas chama o vigia assim que a obra para esperando a pessoa', () => {
  assert.match(fs.readFileSync(path.join(__dirname, '..', 'main.cjs'), 'utf8'), /aoFimDaLinha = [^\n]*'precisa-voce'[^\n]*vigia\.parouAgora\(\)/)
})

// Luiz (29/12/2026 15h24 e 15h44, FIO): com a nuvem ligada, a obra voltava SEM a escolha e perguntava tudo de novo.
test('a nuvem entrega a obra: ela volta com a escolha do cliente, uma vez só', async () => {
  const m = montar()
  const arq = path.join(m.raiz, 'obra', '.atlas', 'decisao-pendente.json')
  const religadas = []
  let temVez = false
  m.construcao.linha.esperandoVez = () => true
  m.construcao.linha.garantirVez = async () => { temVez = true; return { pega: true, com: 'computador' } }
  m.construcao.linha.religar = (p, o) => { if (!temVez) throw new Error('obra-na-nuvem'); religadas.push([p, o]) }
  m.parou('precisa-voce', 'Escolha')
  fs.writeFileSync(arq, JSON.stringify({ decisao: 'Rodar a prova pelo servidor' }))
  await m.vigia.rodada()
  assert.deepEqual(religadas, [['obra', { decisao: 'Rodar a prova pelo servidor' }]])
  assert.equal(fs.existsSync(arq), false)
})

// FIO (29/12/2026 16h25): a obra fez uma pergunta nova e a tela seguiu mostrando a de antes.
test('pergunta nova: a tela troca a de antes pela de agora', async () => {
  const m = montar()
  m.parou('precisa-voce', 'Primeira pergunta?'); await m.vigia.rodada()
  assert.match(m.ler().fala, /Primeira/)
  m.passar(40_000); m.parou('precisa-voce', 'Segunda pergunta?'); await m.vigia.rodada()
  assert.match(m.ler().fala, /Segunda/)
})
