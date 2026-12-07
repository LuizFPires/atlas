// Revisão geral da obra no app (Luiz, 07/12/2026: protótipo aprovado com a revisão permanente, "pronto para todos").
// O app lê o que a linha gravou, diz se a revisão está em dia e transforma o conserto escolhido num pedido normal.
const test = require('node:test')
const assert = require('node:assert')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { criarRevisaoGeral } = require('./revisao-geral.cjs')

const PLAN_PRONTO = ['# PLAN', '', '## Milestone 1 — Agenda', 'peso: 1', 'spec: regras.md', 'tela: ', '- [x] Construir', 'Notas:', ''].join('\n')
const BLOCO_REVISAO = (marcadas) => ['', '## Milestone 2 — Revisão geral p004', 'peso: 1', 'spec: regras.md, telas.md', 'tela: ',
  ...['Segurança: conferir o sistema inteiro', 'Qualidade: conferir o sistema inteiro', 'Desempenho: conferir o sistema inteiro', 'Telas (fiscal): percorrer os caminhos principais', 'Guardar o resultado: node .claude/hooks/revisao-geral.cjs gravar']
    .map((t, i) => `- [${i < marcadas ? 'x' : ' '}] ${t}`), 'Notas:', ''].join('\n')
const RESULTADO = { versao: 1, commit: 'a'.repeat(40), em: '2026-12-05T10:00:00.000Z', achados: [
  { id: 'r1', classe: 'consertar', quem: 'seguranca', titulo: 'Uma vendedora vê as vendas de outra', explica: 'A regra do banco ficou aberta.', onde: 'tabela vendas' },
  { id: 'r2', classe: 'melhorar', quem: 'qa', titulo: 'O botão Salvar some atrás do teclado', explica: 'Visto no celular pequeno.' },
], certo: ['Entrar e sair', 'Cadastro de produtos'] }

function montar({ plan = PLAN_PRONTO, resultado = null, fundacao = null, mudancas = 0 } = {}) {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'rg-app-'))
  const obra = path.join(raiz, 'obra')
  fs.mkdirSync(path.join(obra, '.atlas', 'revisao-geral'), { recursive: true })
  fs.writeFileSync(path.join(obra, 'PLAN.md'), plan)
  if (resultado) fs.writeFileSync(path.join(obra, '.atlas', 'revisao-geral', 'resultado.json'), JSON.stringify(resultado))
  if (fundacao) fs.writeFileSync(path.join(obra, '.atlas', 'fundacao.json'), JSON.stringify(fundacao))
  const executados = []
  const posobra = { executar: async (pasta, pedido, plano) => { executados.push({ pasta, pedido, plano }); return { id: 'p00' + (4 + executados.length), nome: 'x' } } }
  const contas = { n: mudancas }
  const rg = criarRevisaoGeral({ raiz, posobra, contarMudancas: async () => contas.n })
  return { rg, raiz, obra, executados, contas }
}

test('nunca feita, obra de antes das melhorias (sem a fundação nova): convida, uma vez', async () => {
  const { rg } = montar()
  const e = await rg.estado('obra')
  assert.strictEqual(e.situacao, 'nunca')
  assert.strictEqual(e.convite, true)
})

test('obra que já nasceu com a fundação nova não é convidada (o botão continua lá)', async () => {
  const { rg } = montar({ fundacao: { versao: 2 } })
  assert.strictEqual((await rg.estado('obra')).convite, false)
})

test('"Agora não" guarda a resposta e o convite não volta', async () => {
  const { rg } = montar()
  await rg.dispensar('obra')
  assert.strictEqual((await rg.estado('obra')).convite, false)
})

test('revisando: os passos e o avanço vêm das tarefas do milestone da revisão no PLAN', async () => {
  const { rg } = montar({ plan: PLAN_PRONTO + BLOCO_REVISAO(2) })
  const e = await rg.estado('obra')
  assert.strictEqual(e.situacao, 'revisando')
  assert.deepStrictEqual(e.passos.map((p) => [p.nome, p.feito]), [['Segurança', true], ['Qualidade', true], ['Desempenho', false], ['Telas', false], ['Guardar o resultado', false]])
  assert.strictEqual(e.pct, 40)
  assert.strictEqual(e.convite, false)
})

test('pronta: achados (consertar primeiro), o que está certo, quando foi e quantas mudanças depois', async () => {
  const { rg } = montar({ resultado: RESULTADO, mudancas: 3 })
  const e = await rg.estado('obra')
  assert.strictEqual(e.situacao, 'pronta')
  assert.deepStrictEqual(e.ultima.achados.map((a) => [a.id, a.classe]), [['r1', 'consertar'], ['r2', 'melhorar']])
  assert.deepStrictEqual(e.ultima.certo, ['Entrar e sair', 'Cadastro de produtos'])
  assert.strictEqual(e.ultima.em, '2026-12-05T10:00:00.000Z')
  assert.strictEqual(e.mudancasDesde, 3)
})

test('em dia: nada mudou desde a última revisão (regra fixa: mesmo commit), então não roda de novo', async () => {
  const { rg, executados } = montar({ resultado: RESULTADO, mudancas: 0 })
  assert.strictEqual((await rg.estado('obra')).situacao, 'em-dia')
  await assert.rejects(rg.iniciar('obra'), /revisao-em-dia/)
  assert.strictEqual(executados.length, 0)
})

test('iniciar: vira um pedido de revisão (o milestone que só confere), e não começa duas ao mesmo tempo', async () => {
  const { rg, executados } = montar({ resultado: RESULTADO, mudancas: 2 })
  await rg.iniciar('obra')
  assert.strictEqual(executados.length, 1)
  assert.strictEqual(executados[0].plano.revisao, true)
  assert.strictEqual(executados[0].pedido.tipo, 'mudar')
  const r2 = montar({ plan: PLAN_PRONTO + BLOCO_REVISAO(1) })
  await assert.rejects(r2.rg.iniciar('obra'), /revisao-em-andamento/)
})

test('resultado gravado com lixo: só entra o que passa na régua (classe, id, tamanho), o resto é ignorado', async () => {
  const sujo = { ...RESULTADO, commit: 'nao-e-commit', achados: [...RESULTADO.achados, { id: '../x', classe: 'consertar', quem: 'qa', titulo: 'x' }, { id: 'r9', classe: 'urgente', quem: 'qa', titulo: 'y' }, { id: 'r8', classe: 'melhorar', quem: 'qa', titulo: 'T'.repeat(500) }] }
  const { rg } = montar({ resultado: sujo, mudancas: 1 })
  const e = await rg.estado('obra')
  assert.deepStrictEqual(e.ultima.achados.map((a) => a.id), ['r1', 'r2', 'r8'])
  assert.ok(e.ultima.achados[2].titulo.length <= 90)
  assert.strictEqual(e.mudancasDesde, null, 'sem commit válido não dá para dizer quantas mudanças houve')
})

test('consertar os escolhidos: vira um pedido normal com os achados no texto (como dado), e o conserto fica registrado', async () => {
  const { rg, executados } = montar({ resultado: RESULTADO, mudancas: 0 })
  const r = await rg.consertar('obra', ['r1'])
  assert.strictEqual(executados.length, 1)
  assert.strictEqual(executados[0].pedido.tipo, 'quebrou')
  assert.match(executados[0].pedido.texto, /Uma vendedora vê as vendas de outra/)
  assert.doesNotMatch(executados[0].pedido.texto, /botão Salvar/)
  assert.deepStrictEqual(executados[0].plano.passos, ['Uma vendedora vê as vendas de outra'])
  assert.strictEqual((await rg.estado('obra')).conserto.pedido, r.id)
})

test('consertar só o que é "melhorar" vira pedido de mudança (não há defeito para reproduzir antes)', async () => {
  const { rg, executados } = montar({ resultado: RESULTADO })
  await rg.consertar('obra', ['r2'])
  assert.strictEqual(executados[0].pedido.tipo, 'mudar')
})

test('consertar "todos" leva os achados todos; id que não existe é recusado', async () => {
  const { rg, executados } = montar({ resultado: RESULTADO })
  await rg.consertar('obra', 'todos')
  assert.strictEqual(executados[0].plano.passos.length, 2)
  const r2 = montar({ resultado: RESULTADO })
  await assert.rejects(r2.rg.consertar('obra', ['r7']), /revisao-sem-achado/)
})

test('pasta de obra que tenta sair da raiz é recusada', async () => {
  const { rg } = montar()
  await assert.rejects(rg.estado('../fora'))
})

test('revisão esperando na fila (a obra estava trabalhando): já conta como "revisando" e não deixa pedir de novo', async () => {
  const { rg, obra, executados } = montar({ resultado: RESULTADO, mudancas: 2 })
  fs.mkdirSync(path.join(obra, 'posobra'), { recursive: true })
  fs.writeFileSync(path.join(obra, 'posobra', 'fila.json'), JSON.stringify([{ pedido: { tipo: 'mudar', texto: 'x' }, plano: {}, revisao: true }]))
  const e = await rg.estado('obra')
  assert.strictEqual(e.situacao, 'revisando')
  assert.strictEqual(e.naFila, true)
  assert.strictEqual(e.pct, 0)
  await assert.rejects(rg.iniciar('obra'), /revisao-em-andamento/)
  assert.strictEqual(executados.length, 0)
})
