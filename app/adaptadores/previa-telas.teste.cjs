// Aprovar tela por tela, com a foto de hoje de verdade (Luiz, 26/12/2026 09h00). node --test app/adaptadores/previa-telas.teste.cjs
'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { garantirSemConfigDeProjeto } = require('./obra-fs.cjs')
const { criarPosObra } = require('./posobra.cjs')
const { montarPlanMd } = require('./plan-md.cjs')

const PLANO = { titulo: 'Apelidos', entendi: 'Você quer apelidos nas obras. Vou:', passos: ['Pôr os apelidos'], minutos: 20, mexeNaTela: true }
const TELAS = { telas: [
  { nome: 'Cadastro', tipo: 'existe', caminho: '/', papel: 'administrador', passos: [{ clicar: 'Cadastro' }] },
  { nome: 'Editar obra', tipo: 'nova', caminho: '/', papel: 'administrador', passos: [{ clicar: 'Cadastro' }] },
  { nome: 'Conversa no WhatsApp', tipo: 'conversa', caminho: '/', passos: [] },
] }
const trocas = (r) => ({ resumo: r, trocas: [{ seletor: 'main', modo: 'dentro', html: `<p>${r}</p>` }] })

/** Um sistema de mentira: a foto é o texto da tela; as trocas mudam a foto. */
function montar({ responder, cru = () => null, demora = null, ritmoMs, navegador = null, abrir = null, prototipo = null } = {}) {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-telas-'))
  fs.mkdirSync(path.join(raiz, 'obra')); fs.writeFileSync(path.join(raiz, 'obra', 'PLAN.md'), montarPlanMd('Fio', [{ nome: 'Base', desc: 'x' }]))
  const ev = { perguntas: [], fotos: [], abriu: 0, fechou: 0 }
  fs.mkdirSync(path.join(raiz, 'obra', '.git')) // toda obra pronta tem .git; o disparo de verdade recusa quem não avisa (FIO, 26/12/2026)
  const disparo = { claudePronto: async () => {}, perguntar: async (_p, t, op) => { garantirSemConfigDeProjeto(path.join(raiz, 'obra'), op); ev.perguntas.push(t); if (demora) await demora(t); return cru(t) ?? JSON.stringify(responder(t, ev)) } }
  const nav = navegador || { capturarTela: async (o) => { ev.fotos.push(o); const d = o.trocas.length ? `DEPOIS ${o.trocas[0].html}` : 'HOJE'; return { png: Buffer.from(d), html: '<main>Tela de hoje do sistema</main>', endereco: o.url, passos: o.passos.map(() => true), trocasFeitas: o.trocas.length } } }
  let porta = 5000
  const telasDeHoje = { abrir: abrir || (async () => { ev.abriu++; return { url: `http://127.0.0.1:${++porta}/`, amostra: true, fechar: () => ev.fechou++ } }) }
  let roda = false
  const construcao = { linha: { rodando: () => roda, religar: () => { roda = true }, ultimoFim: () => null } }
  let t = Date.parse('2026-12-26T12:00:00Z')
  const p = criarPosObra({ raiz, disparo, construcao, licenca: { verificar: async () => ({ ok: true }) }, prototipo, navegador: nav, telasDeHoje, ...(ritmoMs ? { ritmoMs } : {}), agora: () => new Date(t += 1000) })
  return { raiz, p, ev }
}
const padrao = (t) => (/diga quais telas a mudança mexe/.test(t) ? TELAS : /aprovar tela por tela|Devolva/.test(t) ? trocas(/Ajuste que o dono/.test(t) ? 'ajustada' : 'nova') : PLANO)
async function pronto(o) { const it = await o.p.adicionarPedido('obra', { tipo: 'mudar', texto: 'apelidos nas obras' }, { semDesenhar: true }); await o.p.desenharLista('obra'); return it.id }
const texto = (img) => Buffer.from(img.split(',')[1], 'base64').toString()

test('cada tela da mudança tem a sua foto de hoje, tirada já dentro do sistema; tela nova e conversa não fingem uma foto', async () => {
  const o = montar({ responder: padrao })
  const v = await o.p.verPedido('obra', await pronto(o))
  assert.deepEqual(v.previa.real.telas.map((t) => [t.nome, t.tipo, t.antes && texto(t.antes)]), [['Cadastro', 'existe', 'HOJE'], ['Editar obra', 'nova', null], ['Conversa no WhatsApp', 'conversa', null]])
  assert.equal(v.previa.real.amostra, true)
  assert.ok(Date.parse(v.previa.real.telas[0].tiradaEm))
  assert.equal(JSON.parse(o.ev.fotos[0].guardar['atlas-amostra-sessao']).user.email, 'administrador@amostra.test')
  assert.equal(o.ev.abriu, 1); assert.equal(o.ev.fechou, 1)
  assert.deepEqual(v.decisoes, {})
})

test('aprovar e pedir diferente por tela: o Atlas só redesenha a que ele não aprovou, e a aprovada fica idêntica', async () => {
  const o = montar({ responder: padrao })
  const id = await pronto(o)
  const antes = await o.p.verPedido('obra', id)
  await o.p.decidirTela('obra', id, 't1', 'aprovada')
  await assert.rejects(o.p.decidirTela('obra', id, 't2', 'ajustar', ' '), /pedido-vazio/)
  await o.p.decidirTela('obra', id, 't2', 'ajustar', 'o botão maior')
  const d = await o.p.decidirTela('obra', id, 't3', 'aprovada')
  assert.deepEqual(d.decisoes, { t1: { d: 'aprovada' }, t2: { d: 'ajustar', quer: 'o botão maior' }, t3: { d: 'aprovada' } })
  await assert.rejects(o.p.aprovarPedido('obra', id), /falta-decidir/)
  const n = o.ev.perguntas.length
  await o.p.ajustarPedido('obra', id, '', { semDesenhar: true })
  await o.p.desenharLista('obra')
  assert.equal(o.ev.perguntas.length, n + 1, 'uma pergunta só: a tela que ele pediu diferente')
  assert.ok(o.ev.perguntas[n].includes('o botão maior'))
  const v = await o.p.verPedido('obra', id)
  assert.deepEqual(v.decisoes, { t1: { d: 'aprovada' }, t3: { d: 'aprovada' } })
  assert.equal(v.previa.real.telas[0].depois, antes.previa.real.telas[0].depois)
  assert.match(texto(v.previa.real.telas[1].depois), /ajustada/)
  await o.p.decidirTela('obra', id, 't2', 'aprovada')
  assert.equal((await o.p.aprovarPedido('obra', id)).estado, 'aprovado')
  await o.p.implementarAprovados('obra')
  const pedido = fs.readFileSync(path.join(o.raiz, 'obra', 'posobra', 'pedidos', 'p001.md'), 'utf8')
  assert.match(pedido, /t1-antes\.png → tem que ficar: .*t1-depois\.png/)
  assert.match(pedido, /tela NOVA → tem que ficar: .*t2-depois\.png/)
  assert.match(pedido, /conversa \(exemplo/)
})

test('caminho errado: pergunta uma vez de novo; se não chega na tela, ela entra em "faltaram" e nunca vira foto de outra tela', async () => {
  let vez = 0
  const navegador = { capturarTela: async (o) => { vez++; const errou = o.passos.some((x) => x.clicar === 'Errado'); return { png: Buffer.from(o.trocas.length ? 'D' : 'H'), html: '<main>oi, tudo certo aqui</main>', endereco: o.url, passos: o.passos.map(() => !errou), trocasFeitas: o.trocas.length } } }
  const duas = { telas: [{ nome: 'Pendências', tipo: 'existe', caminho: '/', passos: [] }, { nome: 'Sumida', tipo: 'existe', caminho: '/', passos: [{ clicar: 'Errado' }] }] }
  const o = montar({ navegador, responder: (t) => (/diga quais telas/.test(t) ? duas : /não deu certo/.test(t) ? { caminho: '/', passos: [{ clicar: 'Errado' }] } : padrao(t)) })
  const v = await o.p.verPedido('obra', await pronto(o))
  assert.deepEqual(v.previa.real.telas.map((t) => t.nome), ['Pendências'])
  assert.deepEqual(v.previa.real.faltaram, ['Sumida'])
  assert.equal(o.ev.perguntas.filter((t) => /não deu certo/.test(t)).length, 1)
  assert.equal(vez, 4)
})

test('mudança que não aparece em tela nenhuma: nenhuma foto, nenhum desenho inventado', async () => {
  const o = montar({ responder: (t) => (/diga quais telas/.test(t) ? { telas: [] } : padrao(t)) })
  const v = await o.p.verPedido('obra', await pronto(o))
  assert.deepEqual(v.previa.real.telas, [])
  assert.equal((await o.p.aprovarPedido('obra', v.id)).estado, 'aprovado')
})

function protoFalso() {
  const tela = (id, html) => ({ id, nome: id, aparelho: 'celular', html })
  const st = { versoes: [{ numero: 1, telas: [tela('entrar', '<h1>Entrar</h1>'), tela('vendas', '<p>v</p>')] }], atual: 1 }
  return { st, textos: [], estado: async () => JSON.parse(JSON.stringify(st)), voltar: async (_p, n) => { st.atual = n },
    async ajustar(_p, t) { this.textos.push(t); const a = st.versoes.find((v) => v.numero === st.atual); const n = st.versoes.length + 1; st.versoes.push({ numero: n, telas: a.telas.map((x) => (x.id === 'entrar' || (x.id === 'vendas' && n === 2) ? { ...x, html: x.html + n } : x)) }); st.atual = n } }
}
test('sem foto: cai no desenho, diz o motivo, e a decisão por tela vale do mesmo jeito', async () => {
  const prototipo = protoFalso()
  const o = montar({ responder: padrao, abrir: async () => null, prototipo })
  const id = await pronto(o)
  const v = await o.p.verPedido('obra', id)
  assert.equal(v.previa.real, undefined); assert.equal(v.previa.semFoto, 'sem-sistema')
  await o.p.decidirTela('obra', id, 'vendas', 'aprovada'); await o.p.decidirTela('obra', id, 'entrar', 'ajustar', 'mais claro')
  await o.p.ajustarPedido('obra', id, '', { semDesenhar: true }); await o.p.desenharLista('obra')
  assert.match(prototipo.textos[1], /Tela "entrar": mais claro/)
  assert.deepEqual((await o.p.verPedido('obra', id)).decisoes, { vendas: { d: 'aprovada' } })
})

test('pedido desenhado antes, sobre o protótipo: o Atlas fotografa e desenha de novo sozinho, uma vez só', async () => {
  const o = montar({ responder: padrao, prototipo: protoFalso() })
  const it = await o.p.adicionarPedido('obra', { tipo: 'mudar', texto: 'x y z' }, { semDesenhar: true })
  const arq = path.join(o.raiz, 'obra', 'posobra', 'lista.json')
  const l = JSON.parse(fs.readFileSync(arq, 'utf8')); Object.assign(l[0], { estado: 'pronto', plano: PLANO, previa: { base: 1, versao: 1, telas: ['entrar'] } }); fs.writeFileSync(arq, JSON.stringify(l))
  await o.p.listaPedidos('obra')
  for (let i = 0; i < 200 && (await o.p.listaPedidos('obra'))[0].estado !== 'pronto'; i++) await new Promise((r) => setTimeout(r, 10))
  assert.equal((await o.p.verPedido('obra', it.id)).previa.real.telas.length, 3)
  await o.p.listaPedidos('obra'); await new Promise((r) => setTimeout(r, 30))
  assert.equal(o.ev.abriu, 1)
})

test('enquanto desenha, o pedido diz o que está fazendo e o % de verdade', async () => {
  const vistos = []
  const o = montar({ responder: (t) => padrao(t) })
  const orig = o.p.listaPedidos
  const it = await o.p.adicionarPedido('obra', { tipo: 'mudar', texto: 'apelidos' }, { semDesenhar: true })
  const arq = path.join(o.raiz, 'obra', 'posobra', 'lista.json')
  const w = setInterval(() => {}, 1000)
  const push = o.ev.perguntas.push.bind(o.ev.perguntas)
  o.ev.perguntas.push = (t) => { const x = JSON.parse(fs.readFileSync(arq, 'utf8'))[0]; if (x.andamento) vistos.push(x.andamento); return push(t) }
  await o.p.desenharLista('obra'); clearInterval(w)
  assert.ok(vistos.some((x) => x.txt === 'Desenhando 2 de 3: Editar obra'))
  assert.ok(vistos.every((x, i) => i === 0 || x.pct >= vistos[i - 1].pct))
  assert.equal((await orig('obra')).find((x) => x.id === it.id).andamento, undefined)
})

// FIO (26/12/2026 11h21): uma resposta torta do Claude jogou fora todas as fotos e o Atlas caiu, calado, no desenho do protótipo.
test('uma resposta que não é JSON: o Atlas pergunta de novo, em vez de desistir das fotos', async () => {
  let primeira = true
  const o = montar({ responder: padrao, cru: (t) => { if (/diga quais telas a mudança mexe/.test(t) && primeira) { primeira = false; return 'Li o código e as telas são o Cadastro.' } return null } })
  const v = await o.p.verPedido('obra', await pronto(o))
  assert.equal(v.previa.real.telas.length, 3)
})
test('uma tela que não deu para desenhar não derruba as outras: entra em "faltaram"', async () => {
  const o = montar({ responder: padrao, cru: (t) => (/tela "Cadastro" COMO ESTÁ HOJE/.test(t) ? 'não consegui' : null) })
  const v = await o.p.verPedido('obra', await pronto(o))
  assert.deepEqual(v.previa.real.telas.map((t) => t.nome), ['Editar obra', 'Conversa no WhatsApp'])
  assert.deepEqual(v.previa.real.faltaram, ['Cadastro'])
})
test('não deu para fotografar: o motivo de verdade fica guardado', async () => {
  const o = montar({ responder: padrao, prototipo: protoFalso(), navegador: { capturarTela: async () => { throw new Error('foto-demorou') } } })
  await pronto(o)
  const [it] = JSON.parse(fs.readFileSync(path.join(o.raiz, 'obra', 'posobra', 'lista.json'), 'utf8'))
  assert.equal(it.previa.semFoto, 'nao-fotografou'); assert.match(it.previa.porque, /foto-demorou/); assert.equal(it.previa.regra, 3)
})
test('desenho feito sobre o protótipo pela regra antiga é refeito uma vez, sozinho; o da regra nova não', async () => {
  const o = montar({ responder: padrao, prototipo: protoFalso() })
  await pronto(o)
  const arq = path.join(o.raiz, 'obra', 'posobra', 'lista.json')
  const l = JSON.parse(fs.readFileSync(arq, 'utf8'))
  const com = (previa) => fs.writeFileSync(arq, JSON.stringify([{ ...l[0], estado: 'pronto', previa }]))
  com({ base: 1, versao: 2, telas: [], semFoto: 'nao-fotografou', regra: 3 })
  assert.equal((await o.p.listaPedidos('obra'))[0].estado, 'pronto')
  com({ base: 1, versao: 2, telas: [], semFoto: 'nao-fotografou' })
  assert.notEqual((await o.p.listaPedidos('obra'))[0].estado, 'pronto')
})

// Luiz (26/12/2026 13h12): "Esse processo de desenhar a tela está bem lento, está 40%, já tem um bom tempo."
test('desenha até 3 telas ao mesmo tempo, e a ordem das telas continua a do pedido', async () => {
  let juntas = 0; let max = 0
  const o = montar({ responder: padrao, demora: async (t) => { if (!/Devolva/.test(t)) return; juntas++; max = Math.max(max, juntas); await new Promise((r) => setTimeout(r, /"Cadastro"/.test(t) ? 40 : 10)); juntas-- } })
  const v = await o.p.verPedido('obra', await pronto(o))
  assert.equal(max, 3)
  assert.deepEqual(v.previa.real.telas.map((t) => t.nome), ['Cadastro', 'Editar obra', 'Conversa no WhatsApp'])
})
test('no desenho sobre o protótipo o número anda (antes parava em 40%)', async () => {
  const proto = protoFalso(); const original = proto.ajustar
  const visto = []
  const o = montar({ responder: padrao, abrir: async () => null, prototipo: proto, ritmoMs: 5 })
  proto.ajustar = async (...a) => { for (let i = 0; i < 12; i++) { await new Promise((r) => setTimeout(r, 5)); visto.push(JSON.parse(fs.readFileSync(path.join(o.raiz, 'obra', 'posobra', 'lista.json'), 'utf8'))[0].andamento.pct) } return original(...a) }
  await pronto(o)
  assert.ok(Math.max(...visto) > 40); assert.ok(Math.max(...visto) <= 95)
  assert.deepEqual([...visto].sort((a, b) => a - b), visto, 'nunca volta para trás')
})

test('pedido grande no desenho sobre o protótipo: diz quantas telas já ficaram prontas, sem prometer minutos', async () => {
  const proto = protoFalso(); const original = proto.ajustar; const visto = []
  const o = montar({ responder: padrao, abrir: async () => null, prototipo: proto })
  proto.ajustar = async (pasta, t, op) => { for (const feitas of [0, 10, 42]) { op.aoAndar({ feitas, total: 42 }); visto.push(JSON.parse(fs.readFileSync(path.join(o.raiz, 'obra', 'posobra', 'lista.json'), 'utf8'))[0].andamento) } return original.call(proto, pasta, t) }
  await pronto(o)
  assert.deepEqual(visto.map((x) => x.txt), ['Desenhando como vai ficar: 0 de 42 telas prontas', 'Desenhando como vai ficar: 10 de 42 telas prontas', 'Desenhando como vai ficar: 42 de 42 telas prontas'])
  assert.ok(visto[0].pct >= 40 && visto[1].pct > visto[0].pct && visto[2].pct === 95)
})
