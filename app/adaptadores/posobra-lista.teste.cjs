// Lista de pedidos de mudança (Luiz, 10/12/2026 20h45): a pessoa vai pedindo, o Atlas desenha a prévia de um pedido por vez,
// a pessoa aprova ou pede ajuste em cada um e manda implementar os aprovados quando quiser.
// node --test app/adaptadores/posobra-lista.teste.cjs (sem Claude, sem rede: tudo simulado)
'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { criarPosObra } = require('./posobra.cjs')
const { montarPlanMd } = require('./plan-md.cjs')

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-lista-'))
const PLANO = { titulo: 'Logo no Entrar', entendi: 'Você quer o logo no Entrar. Vou:', passos: ['Pôr o logo', 'Aumentar o título'], minutos: 20, mexeNaTela: true }

function protoFalso() {
  const tela = (id, html) => ({ id, nome: id, aparelho: 'celular', html })
  const st = { versoes: [{ numero: 1, resumo: 'base', telas: [tela('entrar', '<h1>Entrar</h1>'), tela('vendas', '<div>vendas</div>')] }], atual: 1 }
  const ev = { ajustar: [], voltar: [] }
  return {
    ev, st,
    estado: async () => JSON.parse(JSON.stringify(st)),
    ajustar: async (_p, texto) => {
      ev.ajustar.push({ texto, de: st.atual })
      const atual = st.versoes.find((v) => v.numero === st.atual)
      const n = Math.max(...st.versoes.map((v) => v.numero)) + 1
      st.versoes.push({ numero: n, resumo: 'ajuste', telas: atual.telas.map((t) => (t.id === 'entrar' ? { ...t, html: `${t.html}<p>mudança ${n}</p>` } : t)) })
      st.atual = n
      return { estado: JSON.parse(JSON.stringify(st)), resposta: 'ok' }
    },
    voltar: async (_p, n) => { ev.voltar.push(n); st.atual = n; return JSON.parse(JSON.stringify(st)) },
  }
}

function montar({ resposta = PLANO, perguntar = null, licenca = { ok: true }, servicos = null } = {}) {
  const raiz = tmp()
  fs.mkdirSync(path.join(raiz, 'obra'))
  fs.writeFileSync(path.join(raiz, 'obra', 'PLAN.md'), montarPlanMd('Estoque', [{ nome: 'Base', desc: 'x' }]))
  const ev = { perguntas: 0, religar: 0 }
  const disparo = { claudePronto: async () => {}, perguntar: perguntar || (async () => { ev.perguntas++; return JSON.stringify(resposta) }) }
  let roda = false
  const construcao = { linha: { rodando: () => roda, religar: () => { ev.religar++; roda = true }, ultimoFim: () => null } }
  const proto = protoFalso()
  let t = Date.parse('2026-12-10T23:00:00Z')
  const p = criarPosObra({ raiz, disparo, construcao, licenca: { verificar: async () => licenca }, prototipo: proto, servicos, agora: () => new Date(t += 1000) })
  return { raiz, p, proto, ev, parar: () => { roda = false } }
}
const plan = (raiz) => fs.readFileSync(path.join(raiz, 'obra', 'PLAN.md'), 'utf8')

test('mandar 3 pedidos: entram na lista na hora (nada na obra muda) e o Atlas desenha um por vez, cada um sobre a planta de antes', async () => {
  const { p, raiz, proto } = montar()
  const antes = plan(raiz)
  for (const texto of ['Logo no Entrar', 'Erro some ao digitar', 'Botão verde']) await p.adicionarPedido('obra', { tipo: 'mudar', texto }, { semDesenhar: true })
  let l = await p.listaPedidos('obra')
  assert.deepEqual(l.map((x) => x.estado), ['fila', 'fila', 'fila'])
  assert.equal(plan(raiz), antes)
  await p.desenharLista('obra')
  l = await p.listaPedidos('obra')
  assert.deepEqual(l.map((x) => x.estado), ['pronto', 'pronto', 'pronto'])
  assert.deepEqual(proto.ev.ajustar.map((a) => a.de), [1, 1, 1], 'cada desenho parte da planta de antes, não do desenho do outro pedido')
  assert.equal(proto.st.atual, 1, 'a planta volta para como estava')
  assert.ok(!fs.existsSync(path.join(raiz, 'obra', 'posobra', 'previa.json')), 'a prévia de cada pedido fica no próprio pedido')
  assert.equal(l[0].titulo, 'Logo no Entrar')
  const v = await p.verPedido('obra', l[1].id)
  assert.deepEqual(v.previa.telas.map((t) => t.id), ['entrar'])
  assert.equal(v.previa.telas[0].antes, '<h1>Entrar</h1>')
  assert.match(v.previa.telas[0].depois, /mudança 3/)
  assert.equal(plan(raiz), antes)
})

test('pedir ajuste: volta para a fila e o novo desenho parte do desenho daquele pedido, com o ajuste junto', async () => {
  const { p, proto } = montar()
  const { id } = await p.adicionarPedido('obra', { tipo: 'mudar', texto: 'Logo no Entrar' }, { semDesenhar: true })
  await p.desenharLista('obra')
  const v1 = (await p.verPedido('obra', id)).previa.versao
  await p.ajustarPedido('obra', id, 'Logo menor, à esquerda', { semDesenhar: true })
  assert.equal((await p.listaPedidos('obra'))[0].estado, 'fila')
  await p.desenharLista('obra')
  const ult = proto.ev.ajustar.at(-1)
  assert.equal(ult.de, v1)
  assert.match(ult.texto, /Logo menor, à esquerda/)
  const it = (await p.listaPedidos('obra'))[0]
  assert.equal(it.estado, 'pronto')
  assert.deepEqual(it.ajustes, ['Logo menor, à esquerda'])
  assert.equal(proto.st.atual, 1)
})

test('aprovar e implementar: só os aprovados vão para a obra, cada um com o seu desenho; o 2º espera a vez na fila', async () => {
  const { p, raiz, ev } = montar()
  const a = await p.adicionarPedido('obra', { tipo: 'mudar', texto: 'Logo no Entrar' }, { semDesenhar: true })
  const b = await p.adicionarPedido('obra', { tipo: 'mudar', texto: 'Erro some ao digitar' }, { semDesenhar: true })
  const c = await p.adicionarPedido('obra', { tipo: 'mudar', texto: 'Botão verde' }, { semDesenhar: true })
  await p.desenharLista('obra')
  await assert.rejects(p.implementarAprovados('obra'), /nada-aprovado/)
  await p.aprovarPedido('obra', a.id); await p.aprovarPedido('obra', c.id)
  const r = await p.implementarAprovados('obra')
  assert.equal(r.implementados, 2)
  assert.equal(ev.religar, 1)
  assert.ok(fs.readdirSync(path.join(raiz, 'obra', 'posobra', 'pedidos')).length === 1)
  assert.match(plan(raiz), /prototipo\/versoes\/v002\/telas\/entrar\.html/)
  assert.equal(p.temFila('obra'), true, 'o segundo aprovado espera a obra parar')
  const l = await p.listaPedidos('obra')
  assert.deepEqual(l.map((x) => x.id), [b.id], 'sai da lista o que foi para a obra; o não aprovado fica')
})

test('implementar sem licença em dia: nada sai da lista e a obra não liga', async () => {
  const { p, ev } = montar({ licenca: { ok: false, motivo: 'atrasada' } })
  const a = await p.adicionarPedido('obra', { tipo: 'mudar', texto: 'Logo' }, { semDesenhar: true })
  await p.desenharLista('obra')
  await p.aprovarPedido('obra', a.id)
  await assert.rejects(p.implementarAprovados('obra'), /sem-licenca/)
  assert.equal(ev.religar, 0)
  assert.equal((await p.listaPedidos('obra'))[0].estado, 'aprovado')
})

test('aprovar só o que está pronto; tirar da lista; pedido vazio não entra', async () => {
  const { p } = montar()
  const a = await p.adicionarPedido('obra', { tipo: 'mudar', texto: 'Logo' }, { semDesenhar: true })
  await assert.rejects(p.aprovarPedido('obra', a.id), /nao-esta-pronto/)
  await p.tirarPedido('obra', a.id)
  assert.deepEqual(await p.listaPedidos('obra'), [])
  await assert.rejects(p.adicionarPedido('obra', { tipo: 'mudar', texto: '  ' }), /pedido-vazio/)
})

test('pedido que a política bloqueia fica marcado na lista e não é desenhado', async () => {
  const { p, proto } = montar({ resposta: { ...PLANO, politica: { bloqueia: true, sinais: ['x'] } } })
  await p.adicionarPedido('obra', { tipo: 'mudar', texto: 'algo proibido' }, { semDesenhar: true })
  await p.desenharLista('obra')
  assert.equal((await p.listaPedidos('obra'))[0].estado, 'bloqueado')
  assert.equal(proto.ev.ajustar.length, 0)
})

test('Claude fora do ar ou sem cota: o pedido volta para a fila e o Atlas tenta de novo depois (não vira erro)', async () => {
  const { p } = montar({ perguntar: async () => { throw new Error('claude-cota') } })
  await p.adicionarPedido('obra', { tipo: 'mudar', texto: 'Logo' }, { semDesenhar: true })
  await p.desenharLista('obra')
  assert.equal((await p.listaPedidos('obra'))[0].estado, 'fila')
})

test('Atlas fechado no meio de um desenho: ao abrir, o pedido volta para a fila', async () => {
  const { p, raiz } = montar()
  await p.adicionarPedido('obra', { tipo: 'mudar', texto: 'Logo' }, { semDesenhar: true })
  const arq = path.join(raiz, 'obra', 'posobra', 'lista.json')
  const j = JSON.parse(fs.readFileSync(arq, 'utf8')); j[0].estado = 'desenhando'; fs.writeFileSync(arq, JSON.stringify(j))
  assert.equal((await p.listaPedidos('obra'))[0].estado, 'fila')
})

// Luiz (25/12/2026 22h01, FIO): colou pelo celular um documento .md inteiro (11 mil letras) como pedido. O texto era cortado em 2000
// letras em silêncio. Agora o pedido longo vira arquivo na pasta da obra (arquivos-do-cliente/pedido-....md), inteiro, e vai junto.
test('pedido longo: o texto inteiro vira arquivo do cliente e vai junto ao pedido, nada se perde', async () => {
  const { p, raiz } = montar()
  const longo = Array.from({ length: 300 }, (_, i) => `- Item ${i + 1}: o botão principal fica azul-marinho e cheio.`).join('\n')
  assert.ok(longo.length > 9000)
  const { id } = await p.adicionarPedido('obra', { tipo: 'mudar', texto: `# Revisão de UX\n${longo}\nFIM-DO-DOCUMENTO` }, { semDesenhar: true })
  const it = JSON.parse(fs.readFileSync(path.join(raiz, 'obra', 'posobra', 'lista.json'), 'utf8')).find((x) => x.id === id)
  assert.equal(it.pedido.arquivos.length, 1)
  assert.match(it.pedido.arquivos[0], /^pedido-[0-9a-f]{8}\.md$/)
  const inteiro = fs.readFileSync(path.join(raiz, 'obra', 'arquivos-do-cliente', it.pedido.arquivos[0]), 'utf8')
  assert.match(inteiro, /FIM-DO-DOCUMENTO/)
  assert.ok(inteiro.includes('Item 300'))
  assert.match(it.pedido.texto, /O pedido completo está no arquivo/)
  assert.ok(it.pedido.texto.length <= 2300)
})

test('pedido curto: não cria arquivo', async () => {
  const { p, raiz } = montar()
  const { id } = await p.adicionarPedido('obra', { tipo: 'mudar', texto: 'Logo no Entrar' }, { semDesenhar: true })
  const it = JSON.parse(fs.readFileSync(path.join(raiz, 'obra', 'posobra', 'lista.json'), 'utf8')).find((x) => x.id === id)
  assert.equal(it.pedido.arquivos, undefined)
  assert.equal(fs.existsSync(path.join(raiz, 'obra', 'arquivos-do-cliente')), false)
})

// Luiz (26/12/2026 06h23, FIO): "Desenhando" desde a véspera e sem como tirar. Agora dá para tirar o pedido mesmo enquanto o Atlas
// desenha: ele sai da lista na hora e, quando o desenho acaba, nada volta.
test('tirar um pedido que está sendo desenhado: sai na hora e não volta quando o desenho termina', async () => {
  let soltar = () => {}
  const segurar = new Promise((r) => { soltar = r })
  const { p, raiz } = montar({ perguntar: async () => { await segurar; return JSON.stringify(PLANO) } })
  const { id } = await p.adicionarPedido('obra', { tipo: 'mudar', texto: 'Logo no Entrar' })
  await new Promise((r) => setTimeout(r, 30))
  assert.equal((await p.listaPedidos('obra')).find((x) => x.id === id).estado, 'desenhando')
  await p.tirarPedido('obra', id)
  assert.equal((await p.listaPedidos('obra')).length, 0)
  soltar()
  await new Promise((r) => setTimeout(r, 80))
  assert.equal(JSON.parse(fs.readFileSync(path.join(raiz, 'obra', 'posobra', 'lista.json'), 'utf8')).length, 0)
})

// Luiz (26/12/2026, FIO): dois pedidos só com arquivo apareciam os dois como "Mudança".
test('pedido só com arquivo: o título é o nome do arquivo, e a tela recebe o nome dele', async () => {
  const { p, raiz } = montar()
  fs.mkdirSync(path.join(raiz, 'obra', 'arquivos-do-cliente'), { recursive: true })
  fs.writeFileSync(path.join(raiz, 'obra', 'arquivos-do-cliente', 'fio-correcoes-conversa.md'), '# x')
  const it = await p.adicionarPedido('obra', { tipo: 'mudar', texto: '', arquivos: ['fio-correcoes-conversa.md'] }, { semDesenhar: true })
  assert.equal(it.titulo, 'Fio correcoes conversa')
  assert.deepEqual(it.arquivos, ['fio-correcoes-conversa.md'])
})

// Luiz (26/12/2026 12h44): "Quero ter opção de disparar a mudança pelo celular mesmo sem ver e aprovar tela a tela."
test('construir sem ver as telas: só aquele pedido vai para a obra, pelo que foi combinado, e o desenho que ele não viu não vira ordem', async () => {
  const { p, raiz } = montar()
  for (const texto of ['Logo no Entrar', 'Botão verde']) await p.adicionarPedido('obra', { tipo: 'mudar', texto }, { semDesenhar: true })
  await p.desenharLista('obra')
  const [a, b] = await p.listaPedidos('obra')
  // dois cliques juntos (28/12/2026 15h48): um pedido só
  assert.deepEqual(await Promise.all([p.construirSemVer('obra', a.id), p.construirSemVer('obra', a.id)]), [{ construindo: true }, { construindo: true }])
  assert.deepEqual((await p.listaPedidos('obra')).map((x) => [x.id, x.estado]), [[b.id, 'pronto']])
  const pedido = fs.readFileSync(path.join(raiz, 'obra', 'posobra', 'pedidos', 'p001.md'), 'utf8')
  assert.match(pedido, /Logo no Entrar/); assert.doesNotMatch(pedido, /prototipo\/versoes|APROVADO/)
  assert.match(plan(raiz), /Pós-obra p001/)
})
test('construir sem ver um pedido que ainda está na fila do desenho: o Atlas só entende e já manda para a obra, sem desenhar', async () => {
  const { p, proto, raiz } = montar()
  const it = await p.adicionarPedido('obra', { tipo: 'mudar', texto: 'Botão verde' }, { semDesenhar: true })
  assert.deepEqual(await p.construirSemVer('obra', it.id), { construindo: false })
  await p.desenharLista('obra')
  for (let i = 0; i < 200 && (await p.listaPedidos('obra')).length; i++) await new Promise((r) => setTimeout(r, 5))
  assert.deepEqual(await p.listaPedidos('obra'), [])
  assert.equal(proto.ev.ajustar.length, 0)
  assert.match(plan(raiz), /Pós-obra p001/)
})
test('construir sem ver: sem licença fica na lista; pedido que o Atlas não faz é recusado', async () => {
  const { p } = montar({ licenca: { ok: false, motivo: 'atrasada' } })
  const it = await p.adicionarPedido('obra', { tipo: 'mudar', texto: 'x y z' }, { semDesenhar: true })
  await p.desenharLista('obra')
  await assert.rejects(p.construirSemVer('obra', it.id), /sem-licenca/)
  assert.equal((await p.listaPedidos('obra')).length, 1)
  await assert.rejects(p.construirSemVer('obra', 'l-0000000000'), /pedido-inexistente/)
})

// Luiz (26/12/2026 12h49): mandou a versão nova do arquivo e ficaram 2 pedidos na lista, sem o Atlas perceber.
test('versão nova do mesmo arquivo: o Atlas aponta o pedido antigo; e o pedido só com arquivo tem o nome dele', async () => {
  const { p, raiz } = montar()
  const dir = path.join(raiz, 'obra', 'arquivos-do-cliente'); fs.mkdirSync(dir)
  for (const n of ['fio-correcoes-conversa.md', 'fio-correcoes-conversa-3.md', 'fio-revisao-ux.md']) fs.writeFileSync(path.join(dir, n), 'x')
  const mandar = (n) => p.adicionarPedido('obra', { tipo: 'mudar', texto: `Siga o que está no arquivo que mandei: ${n}.`, arquivos: [n] }, { semDesenhar: true })
  const a = await mandar('fio-correcoes-conversa.md'); await mandar('fio-correcoes-conversa-3.md'); await mandar('fio-revisao-ux.md')
  const l = await p.listaPedidos('obra')
  assert.deepEqual(l.map((x) => x.versaoNovaDe && x.versaoNovaDe.id), [undefined, a.id, undefined])
  assert.equal(l[2].titulo, 'Fio revisao ux')
})

// Luiz (26/12/2026 19h42, FIO): "FIO volta a entender as mensagens" conserta por dentro, sem mudar tela. O desenho não tinha o que
// mostrar e o pedido ficava como "Não deu para desenhar", como se fosse erro.
const POR_DENTRO = { titulo: 'FIO volta a entender', entendi: 'Você quer que o FIO entenda. Vou:', passos: ['Trocar o modelo'], minutos: 20 }
for (const erro of ['telas-invalidas', 'sem-mudanca']) test(`pedido só por dentro (${erro}): fica pronto para aprovar, sem tela, e vai para a obra`, async () => {
  const { p, proto, raiz } = montar({ resposta: POR_DENTRO })
  proto.ajustar = async () => { throw new Error(erro) }
  const { id } = await p.adicionarPedido('obra', { tipo: 'mudar', texto: 'O FIO não entende' }, { semDesenhar: true })
  await p.desenharLista('obra')
  const [it] = await p.listaPedidos('obra')
  assert.equal(it.estado, 'pronto')
  assert.equal(it.erro, undefined)
  assert.equal(it.semTela, true)
  assert.deepEqual((await p.verPedido('obra', id)).previa, { base: 0, versao: 0, telas: [] })
  await p.aprovarPedido('obra', id)
  assert.equal((await p.implementarAprovados('obra')).implementados, 1)
  assert.match(fs.readFileSync(path.join(raiz, 'obra', 'posobra', 'pedidos', 'p001.md'), 'utf8'), /Trocar o modelo/)
})

test('pedido só por dentro: o ajuste que a pessoa escreve entra no pedido que vai para a obra', async () => {
  const { p, proto } = montar({ resposta: POR_DENTRO })
  proto.ajustar = async () => { throw new Error('telas-invalidas') }
  const { id } = await p.adicionarPedido('obra', { tipo: 'mudar', texto: 'O FIO não entende' }, { semDesenhar: true })
  await p.desenharLista('obra')
  await p.ajustarPedido('obra', id, 'Avisar quando falhar', { semDesenhar: true })
  await p.desenharLista('obra')
  const [it] = await p.listaPedidos('obra')
  assert.equal(it.estado, 'pronto')
  assert.deepEqual(it.ajustes, ['Avisar quando falhar'])
  assert.match(it.texto, /O FIO não entende.*Avisar quando falhar/s)
})

test('pedido só por dentro que o ajuste transformou em tela: mostra o desenho de verdade', async () => {
  const { p, proto } = montar({ resposta: POR_DENTRO })
  const desenha = proto.ajustar
  proto.ajustar = async () => { throw new Error('telas-invalidas') }
  const { id } = await p.adicionarPedido('obra', { tipo: 'mudar', texto: 'O FIO não entende' }, { semDesenhar: true })
  await p.desenharLista('obra')
  proto.ajustar = desenha
  await p.ajustarPedido('obra', id, 'Mostrar um aviso na tela', { semDesenhar: true })
  await p.desenharLista('obra')
  assert.equal((await p.listaPedidos('obra'))[0].semTela, undefined)
  assert.deepEqual((await p.verPedido('obra', id)).previa.telas.map((t) => t.id), ['entrar'])
})

test('pedido que muda tela e o desenho falhou: continua dizendo que não deu', async () => {
  const { p, proto } = montar()
  proto.ajustar = async () => { throw new Error('telas-invalidas') }
  await p.adicionarPedido('obra', { tipo: 'mudar', texto: 'Logo' }, { semDesenhar: true })
  await p.desenharLista('obra')
  assert.equal((await p.listaPedidos('obra'))[0].estado, 'erro')
})

test('pedido por dentro que ficou como erro num Atlas antigo: vira pronto sozinho', async () => {
  const { p, proto, raiz } = montar({ resposta: POR_DENTRO })
  proto.ajustar = async () => { throw new Error('telas-invalidas') }
  await p.adicionarPedido('obra', { tipo: 'mudar', texto: 'O FIO não entende' }, { semDesenhar: true })
  await p.desenharLista('obra')
  const arq = path.join(raiz, 'obra', 'posobra', 'lista.json')
  const l = JSON.parse(fs.readFileSync(arq, 'utf8')); delete l[0].previa; l[0].estado = 'erro'; l[0].erro = 'telas-invalidas'
  fs.writeFileSync(arq, JSON.stringify(l))
  const [it] = await p.listaPedidos('obra')
  assert.equal(it.estado, 'pronto'); assert.equal(it.semTela, true); assert.equal(it.erro, undefined)
})

// Serviços de fora, etapa 1 (Luiz, 26/12/2026 20h21): o FIO passou a depender da Anthropic e ninguém avisou. Antes de construir, avisa.
const COM_CLAUDE = { ...PLANO, titulo: 'FIO entende com o Claude', servicos: [{ id: 'anthropic', para: 'entender as mensagens', usoMes: 3300 }] }
const servicosFalsos = (sit) => ({ situacao: async (_p, l) => l.map((x) => ({ ...x, nome: 'Anthropic (Claude)', curto: 'o Claude, da Anthropic', custo: { reais: 15, premissa: 'x' }, aParte: 'y', site: 'https://platform.claude.com', situacao: sit.agora })), esquecer() {} })
async function aprovado(sit) {
  const m = montar({ resposta: COM_CLAUDE, servicos: servicosFalsos(sit) })
  const { id } = await m.p.adicionarPedido('obra', { tipo: 'mudar', texto: 'Use o Claude' }, { semDesenhar: true })
  await m.p.desenharLista('obra')
  return { ...m, id }
}

test('falta o serviço: aprovar e implementar não constrói; o pedido espera a pessoa, com o serviço na tela', async () => {
  const { p, raiz, id, ev } = await aprovado({ agora: 'falta' })
  assert.equal((await p.listaPedidos('obra'))[0].servicos[0].situacao, 'falta', 'já aparece junto do desenho')
  await p.aprovarPedido('obra', id)
  const antes = plan(raiz)
  assert.deepEqual(await p.implementarAprovados('obra'), { implementados: 0, esperando: 1 })
  assert.equal(plan(raiz), antes); assert.equal(ev.religar, 0)
  const [it] = await p.listaPedidos('obra')
  assert.equal(it.estado, 'servico'); assert.equal(it.servicos[0].custo.reais, 15)
})

test('"Construir e configurar depois": vai para a obra com o desenho aprovado e a tarefa da chave no PLAN', async () => {
  const { p, raiz, id } = await aprovado({ agora: 'falta' })
  await p.aprovarPedido('obra', id); await p.implementarAprovados('obra')
  assert.deepEqual(await p.servicoDepois('obra', id), { construindo: true })
  assert.match(plan(raiz), /ANTHROPIC_API_KEY/); assert.match(plan(raiz), /prototipo\/versoes\/v002\/telas\/entrar\.html/)
})

test('"Construir sem ver as telas" também espera o serviço; quando a chave chega, segue sozinho', async () => {
  const sit = { agora: 'falta' }
  const { p, raiz, id } = await aprovado(sit)
  assert.deepEqual(await p.construirSemVer('obra', id), { construindo: false, servico: true })
  assert.equal((await p.listaPedidos('obra'))[0].estado, 'servico')
  sit.agora = 'tem'
  await p.listaPedidos('obra')
  assert.match(plan(raiz), /Pós-obra p001/)
  assert.deepEqual(await p.listaPedidos('obra'), [])
})

for (const s of ['tem', 'nao-sei']) test(`serviço "${s}": não trava a construção`, async () => {
  const { p, id } = await aprovado({ agora: s })
  await p.aprovarPedido('obra', id)
  assert.equal((await p.implementarAprovados('obra')).implementados, 1)
})

test('o pedido ao Claude leva a lista dos serviços e o plano guarda só os que existem no catálogo', async () => {
  let entrada = ''
  const m = montar({ servicos: servicosFalsos({ agora: 'tem' }), perguntar: async (...o) => { entrada = JSON.stringify(o); return JSON.stringify({ ...COM_CLAUDE, servicos: [{ id: 'anthropic' }, { id: 'xyz' }] }) } })
  await m.p.adicionarPedido('obra', { tipo: 'mudar', texto: 'x' }, { semDesenhar: true }); await m.p.desenharLista('obra')
  assert.match(entrada, /servicos/); assert.match(entrada, /zapi/)
  assert.deepEqual((await m.p.listaPedidos('obra'))[0].servicos.map((x) => x.id), ['anthropic'])
})

test('configurar depois: o lembrete da chave fica em "Com você" (sem duplicar) até o serviço funcionar', async () => {
  const sit = { agora: 'falta' }
  const { p, id } = await aprovado(sit)
  await p.construirSemVer('obra', id); await p.servicoDepois('obra', id)
  let l = await p.listaPedidos('obra')
  assert.deepEqual(l.map((x) => [x.estado, x.lembrete, x.servicos[0].id]), [['servico', true, 'anthropic']])
  assert.match(l[0].id, /^l-[0-9a-f]{10}$/)
  await assert.rejects(p.servicoDepois('obra', l[0].id), /pedido-inexistente/)
  sit.agora = 'tem'; l = await p.listaPedidos('obra')
  assert.deepEqual(l, [])
  sit.agora = 'falta'; assert.deepEqual(await p.listaPedidos('obra'), [], 'ligou uma vez: não volta a pedir por aqui')
})
