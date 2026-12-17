'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { criarIdeia, TOPICOS, ASSUNTOS } = require('./ideia.cjs')
const { criarDisparo } = require('./projeto-comum.cjs')

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-ideia-'))
function montar(resposta) {
  const chamadas = []
  const executar = async (args, o) => { chamadas.push({ args, o }); return { codigo: 0, saida: JSON.stringify({ result: typeof resposta === 'string' ? resposta : JSON.stringify(resposta) }), erro: '' } }
  const disparo = criarDisparo({ raiz: tmp(), dadosApp: tmp(), claudeEstado: async () => ({ conectado: true }), executar, resolver: () => ({ cmd: 'x' }), modelo: () => ['--model', 'claude-haiku-5-5'] })
  return { chamadas, ideia: criarIdeia({ disparo }) }
}

// Caminho novo (Luiz, 23/11/2026): o roteiro à esquerda fica verde conforme a pessoa fala; no fim, o Atlas pergunta só o que faltou.
test('o roteiro tem 7 tópicos, na ordem combinada', () => {
  assert.deepEqual(TOPICOS.map((t) => t.id), ['problema', 'quem', 'primeiro', 'essencial', 'informacoes', 'dinheiro', 'hoje'])
})

// Luiz (14/12/2026): o roteiro puxa, na fala, o que muda a construção (o que cada um vê, regras, dinheiro, avisos, arquivos).
test('o roteiro novo pergunta o que muda a construção', () => {
  const t = Object.fromEntries(TOPICOS.map((x) => [x.id, x.pergunta]))
  assert.equal(t.quem, 'Quem vai usar, e o que cada um pode ver?')
  assert.equal(t.essencial, 'O que não pode faltar, e quais são as regras da casa?')
  assert.equal(t.dinheiro, 'Tem dinheiro ou avisos?')
})

// Luiz (14/12/2026, protótipo docs/prototipos/perguntas-ideia): depois da fala, só perguntas que mudam a construção, tiradas de
// 10 assuntos fixos, cada uma com respostas prontas e uma recomendada.
test('são 10 assuntos fixos; dois deles o Atlas decide sozinho, sem perguntar', () => {
  assert.equal(ASSUNTOS.length, 10)
  assert.deepEqual(ASSUNTOS.filter((a) => !a.pergunta).map((a) => a.id), ['quantas', 'sensiveis'])
})

test('no fim, o pedido lista os assuntos e pede respostas prontas com uma recomendada', async () => {
  const { chamadas, ideia } = montar({ cobertos: [], faltam: [] })
  await ideia.conferir('x', { fim: true })
  const pedido = String(chamadas[0].o.entrada)
  for (const a of ASSUNTOS.filter((x) => x.pergunta)) assert.ok(pedido.includes(`- ${a.id}:`), a.id)
  assert.match(pedido, /"opcoes"/)
  assert.match(pedido, /"recomendada"/)
  assert.match(pedido, /NÃO pergunte o que o relato já respondeu/)
})

test('pergunta com respostas prontas: assunto, 2 a 4 opções limpas, recomendada válida e se aceita várias', async () => {
  const { ideia } = montar({ cobertos: [], faltam: [
    { assunto: 'ver', pergunta: 'Os barbeiros veem a agenda de todo mundo?', porque: 'Define quem vê o quê.', opcoes: [{ titulo: 'Cada um vê a sua', detalhe: 'Você vê tudo' }, { titulo: 'Todo mundo vê tudo' }, 'Só você', { titulo: 'D' }, { titulo: 'E' }], recomendada: 0 },
    { assunto: 'avisos', pergunta: 'Como o cliente fica sabendo?', porque: 'p', opcoes: [{ titulo: 'WhatsApp' }, { titulo: 'E-mail' }], recomendada: 9, varias: true },
  ] })
  const r = await ideia.conferir('x', { fim: true })
  assert.deepEqual(r.faltam[0], { assunto: 'ver', pergunta: 'Os barbeiros veem a agenda de todo mundo?', porque: 'Define quem vê o quê.', opcoes: [{ titulo: 'Cada um vê a sua', detalhe: 'Você vê tudo' }, { titulo: 'Todo mundo vê tudo' }, { titulo: 'Só você' }, { titulo: 'D' }], recomendada: 0, varias: false })
  assert.equal(r.faltam[1].recomendada, 0, 'recomendada fora da lista vira a primeira')
  assert.equal(r.faltam[1].varias, true)
})

test('no máximo 7 perguntas, uma por assunto; assunto que o Atlas decide sozinho ou desconhecido não vira pergunta', async () => {
  const op = [{ titulo: 'a' }, { titulo: 'b' }]
  const ids = ASSUNTOS.filter((a) => a.pergunta).map((a) => a.id)
  const faltam = [{ assunto: 'sensiveis', pergunta: 'S?', porque: 'p', opcoes: op }, { assunto: 'inventado', pergunta: 'I?', porque: 'p', opcoes: op }, { assunto: ids[0], pergunta: 'A?', porque: 'p', opcoes: op }, { assunto: ids[0], pergunta: 'A de novo?', porque: 'p', opcoes: op }, ...ids.slice(1).map((id) => ({ assunto: id, pergunta: `${id}?`, porque: 'p', opcoes: op }))]
  const { ideia } = montar({ cobertos: [], faltam })
  const r = await ideia.conferir('x', { fim: true })
  assert.equal(r.faltam.length, 7)
  assert.deepEqual(r.faltam.map((f) => f.assunto), ids.slice(0, 7))
})

test('pergunta sem respostas prontas (ou com uma só) continua valendo, como pergunta aberta', async () => {
  const { ideia } = montar({ cobertos: [], faltam: [{ assunto: 'regras', pergunta: 'Qual é a regra de cancelamento?', porque: 'p', opcoes: [{ titulo: 'só uma' }] }] })
  assert.deepEqual((await ideia.conferir('x', { fim: true })).faltam, [{ assunto: 'regras', pergunta: 'Qual é a regra de cancelamento?', porque: 'p' }])
})

test('conferir devolve os tópicos já respondidos e um resumo curto de cada um, sem pasta e com o modelo rápido', async () => {
  const { chamadas, ideia } = montar({ cobertos: [{ id: 'problema', resumo: 'Ponto da equipe no papel.' }, { id: 'quem', resumo: 'Pedreiros pelo celular.' }], faltam: [] })
  const r = await ideia.conferir('hoje o ponto é no papel, os pedreiros vão usar pelo celular')
  assert.deepEqual(r.cobertos, [{ id: 'problema', resumo: 'Ponto da equipe no papel.' }, { id: 'quem', resumo: 'Pedreiros pelo celular.' }])
  assert.ok(chamadas[0].args.includes('claude-haiku-5-5'))
  assert.match(String(chamadas[0].o.entrada), /ponto é no papel/)
  assert.ok(!chamadas[0].args.includes('--allowedTools'), 'sem pasta: o Claude não lê arquivo nenhum')
})

test('pergunta sem assunto (resposta antiga) ainda vale, até 7, cada uma com o porquê', async () => {
  const faltam = Array.from({ length: 9 }, (_, i) => ({ pergunta: `P${i}?`, porque: `porque ${i}` }))
  const { ideia } = montar({ cobertos: [], faltam })
  const r = await ideia.conferir('x', { fim: true })
  assert.equal(r.faltam.length, 7)
  assert.deepEqual(r.faltam[0], { pergunta: 'P0?', porque: 'porque 0' })
})

test('resposta estranha é limpa: tópico desconhecido some, texto comprido é cortado, repetido conta uma vez', async () => {
  const { ideia } = montar({ cobertos: [{ id: 'inventado', resumo: 'x' }, { id: 'quem', resumo: 'y'.repeat(500) }, { id: 'quem', resumo: 'de novo' }], faltam: 'nada' })
  const r = await ideia.conferir('x')
  assert.deepEqual(r.cobertos.map((c) => c.id), ['quem'])
  assert.ok(r.cobertos[0].resumo.length <= 120)
  assert.deepEqual(r.faltam, [])
})

test('relato vazio não chama o Claude', async () => {
  const { chamadas, ideia } = montar({ cobertos: [], faltam: [] })
  assert.deepEqual(await ideia.conferir('   '), { cobertos: [], faltam: [] })
  assert.equal(chamadas.length, 0)
})

test('no fim, sugere um título curto para a obra (vira o nome da pasta; o nome de verdade vem depois)', async () => {
  const { ideia } = montar({ cobertos: [], faltam: [], titulo: 'Controle de ponto das obras e mais um monte de palavras que sobram' })
  const r = await ideia.conferir('x', { fim: true })
  assert.ok(r.titulo.length <= 40)
  assert.match(r.titulo, /^Controle de ponto/)
  const { ideia: i2 } = montar({ cobertos: [], faltam: [] })
  assert.equal((await i2.conferir('x', { fim: true })).titulo, '')
  assert.equal((await i2.conferir('x')).titulo, undefined, 'só no fim')
})

// M64 (Luiz, 25/11/2026): o Atlas deduz pela ideia se é para vender e confirma numa linha.
test('no fim, diz se o sistema parece para vender a outras empresas (com o porquê); sem resposta = não sabe', async () => {
  let r = await montar({ cobertos: [], faltam: [], titulo: 'Ponto', venda: { paraVender: true, motivo: 'Falou em empresas que vão assinar.' } }).ideia.conferir('x', { fim: true })
  assert.deepEqual(r.venda, { paraVender: true, motivo: 'Falou em empresas que vão assinar.' })
  r = await montar({ cobertos: [], faltam: [], titulo: 'Ponto' }).ideia.conferir('x', { fim: true })
  assert.equal(r.venda, null)
  const { chamadas, ideia } = montar({ cobertos: [], faltam: [] })
  await ideia.conferir('x', { fim: true })
  assert.match(String(chamadas[0].o.entrada), /"venda"/)
})

// "O que o Atlas entendeu" (Luiz, 03/12/2026, protótipo aprovado): no fim, uma frase do sistema e, em cada parte, o trecho que o
// Atlas ouviu (para a pessoa ver de onde ele tirou aquilo).
test('no fim, devolve a frase do sistema e o trecho ouvido de cada parte, limpos', async () => {
  const { chamadas, ideia } = montar({
    cobertos: [{ id: 'problema', resumo: 'Os pedidos chegam pelo WhatsApp e se perdem.', trecho: 'os pedidos chegam pelo WhatsApp e se perdem' }, { id: 'quem', resumo: 'Clientes pelo celular.' }],
    faltam: [], titulo: 'Orçamentos de drinks', frase: 'Um sistema de orçamentos de drinks: o cliente pede pelo link e a equipe responde com a proposta em PDF.',
  })
  const r = await ideia.conferir('os pedidos chegam pelo WhatsApp e se perdem, o cliente pede pelo celular', { fim: true })
  assert.equal(r.frase, 'Um sistema de orçamentos de drinks: o cliente pede pelo link e a equipe responde com a proposta em PDF.')
  assert.deepEqual(r.cobertos[0], { id: 'problema', resumo: 'Os pedidos chegam pelo WhatsApp e se perdem.', trecho: 'os pedidos chegam pelo WhatsApp e se perdem' })
  assert.deepEqual(r.cobertos[1], { id: 'quem', resumo: 'Clientes pelo celular.' })
  assert.match(String(chamadas[0].o.entrada), /"frase"/)
  assert.match(String(chamadas[0].o.entrada), /"trecho"/)
})

test('durante a fala (pausas), não pede frase nem trecho', async () => {
  const { chamadas, ideia } = montar({ cobertos: [{ id: 'problema', resumo: 'x', trecho: 'y' }], faltam: [], frase: 'z' })
  const r = await ideia.conferir('algo')
  assert.equal(r.frase, undefined)
  assert.equal(r.cobertos[0].trecho, undefined)
  assert.doesNotMatch(String(chamadas[0].o.entrada), /"frase"/)
})

// Luiz (17/12/2026): como no Claude direto, o Atlas sugere, pergunta e extrapola — funcionalidades, boas práticas e ideias do
// mercado — depois das perguntas da ideia. Nada entra sem o cliente tocar em Incluir.
test('sugerir: modelo mais caprichado (Sonnet), sem pasta; até 6 sugestões limpas, só dos 3 tipos', async () => {
  const muitas = Array.from({ length: 8 }, (_, i) => ({ tipo: i === 7 ? 'invasao' : ['funcionalidade', 'boa-pratica', 'mercado'][i % 3], titulo: `Ideia ${i}\nquebrada`, porque: 'Porque sim.', pedido: `Faça a ideia ${i}` }))
  const { chamadas, ideia } = montar({ sugestoes: muitas })
  const r = await ideia.sugerir('clínica com agenda e prontuário')
  assert.equal(chamadas[0].args[chamadas[0].args.indexOf('--model') + 1], 'claude-sonnet-5-5')
  assert.match(String(chamadas[0].o.entrada), /clínica com agenda e prontuário/)
  assert.equal(r.sugestoes.length, 6)
  assert.ok(r.sugestoes.every((s) => ['funcionalidade', 'boa-pratica', 'mercado'].includes(s.tipo) && !s.titulo.includes('\n') && s.pedido))
})
test('sugerir: relato vazio não chama o Claude', async () => {
  const { chamadas, ideia } = montar({ sugestoes: [] })
  assert.deepEqual(await ideia.sugerir('  '), { sugestoes: [] })
  assert.equal(chamadas.length, 0)
})
test('conversar: responde em linguagem simples e, quando faz sentido, devolve uma sugestão para incluir', async () => {
  const { chamadas, ideia } = montar({ resposta: 'Dá sim. Sugiro um link de agendamento.', sugestao: { titulo: 'Agendamento online pelo paciente', porque: 'Menos ligações.', pedido: 'Crie o agendamento online.' } })
  const r = await ideia.conversar('clínica', [{ quem: 'eu', texto: 'oi' }], 'E dá para o paciente agendar sozinho?')
  assert.equal(r.resposta, 'Dá sim. Sugiro um link de agendamento.')
  assert.deepEqual(r.sugestao, { tipo: 'pedido', titulo: 'Agendamento online pelo paciente', porque: 'Menos ligações.', pedido: 'Crie o agendamento online.' })
  assert.match(String(chamadas[0].o.entrada), /E dá para o paciente agendar sozinho\?/)
})
test('conversar: sem sugestão, só a resposta', async () => {
  const { ideia } = montar({ resposta: 'Isso já está no que você contou.' })
  const r = await ideia.conversar('clínica', [], 'tem agenda?')
  assert.equal(r.sugestao, undefined)
})
