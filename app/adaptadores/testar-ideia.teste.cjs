'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { criarTestarIdeia, sortearAgentes, contas, textoDoPrototipo, limparReacao, FIXOS } = require('./testar-ideia.cjs')

// Luiz, 28/11/2026 (protótipo TI1TestarIdeia aprovado): "cada agente tem que ser uma persona diferente realmente"; "deixar claro
// no relatório que isso são agentes de IA, não pessoas reais … um termômetro".
function obra() {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'ti-'))
  const cwd = path.join(raiz, 'ponto')
  fs.mkdirSync(path.join(cwd, 'docs'), { recursive: true })
  fs.mkdirSync(path.join(cwd, 'prototipo'), { recursive: true })
  fs.writeFileSync(path.join(cwd, 'docs', 'briefing.md'), '# Ponto\nControle de ponto da equipe de obra pelo celular. R$ 49 por mês.')
  fs.writeFileSync(path.join(cwd, 'prototipo', '02BaterPonto.dc.html'), '<html><style>x{}</style><body><h1>Bater ponto</h1><script>alert(1)</script><button>Bater</button></body></html>')
  return { raiz, cwd }
}

const ENTENDER = JSON.stringify({ produto: { nome: 'Ponto', oQueE: 'Ponto da equipe pelo celular', paraQuem: 'construtoras', preco: 49, telas: ['Bater ponto', 'Minhas horas'] }, eixos: { 'Profissão': ['Mestre de obras', 'Dono', 'RH', 'Pedreiro'], Cidade: ['Capital', 'Interior', 'Metrópole'], 'Tamanho do negócio': ['Até 5', '6 a 20', '21 a 80'], 'O que usa hoje': ['Caderno', 'Planilha', 'Outro app'] } })

function disparoFalso({ cotaNaChamada = null, perde = new Set() } = {}) {
  let chamadas = 0
  const pedidos = []
  return {
    pedidos,
    get chamadas() { return chamadas },
    async perguntar(pasta, pedido) {
      chamadas++
      pedidos.push(pedido)
      assert.equal(pasta, null)
      if (cotaNaChamada === chamadas) throw new Error('claude-cota')
      if (pedido.includes('"eixos"')) return ENTENDER
      if (pedido.includes('PESSOAS:')) {
        const ids = [...pedido.matchAll(/- (a\d{4}):/g)].map((m) => m[1]).filter((id) => !perde.has(id))
        return JSON.stringify(ids.map((id, i) => ({ id, r: i % 3 === 0 ? 'nao' : i % 7 === 0 ? 'duvida' : 'usaria', pagaria: i % 3 === 0 ? 0 : 29, motivo: 'motivo', fala: `fala ${id}`, forte: 'foto no ponto', fraco: i % 3 === 0 ? 'sem internet' : 'caro' })))
      }
      if (pedido.includes('TEMAS')) {
        const fortes = [...pedido.split('INCOMODOU:')[0].matchAll(/- (a\d{4}):/g)].map((m) => m[1])
        const fracos = [...pedido.split('INCOMODOU:')[1].matchAll(/- (a\d{4}):/g)].map((m) => m[1])
        return JSON.stringify({ fortes: [{ tema: 'Foto no ponto', ids: [...fortes, 'a9999'] }], fracos: [{ tema: 'Caro', ids: fracos.slice(0, 5) }, { tema: 'Sem internet', ids: fracos.slice(5) }], ideias: [{ titulo: 'Ponto sem internet', como: 'Guarda e envia depois', fraco: 1 }] })
      }
      throw new Error('pedido inesperado')
    },
  }
}
async function rodarAte(t, pasta, n) { await t._rodar(pasta, n) }

test('sorteio: 500 agentes, todos diferentes, cada categoria espalhada por igual; a mesma semente dá os mesmos agentes', () => {
  const eixos = { 'Profissão': ['A', 'B', 'C', 'D'], Cidade: ['X', 'Y', 'Z'], ...FIXOS }
  const ag = sortearAgentes(eixos, 500, 42)
  assert.equal(ag.length, 500)
  assert.equal(new Set(ag.map((a) => JSON.stringify(a.tracos))).size, 500)
  assert.equal(new Set(ag.map((a) => a.id)).size, 500)
  for (const v of eixos['Profissão']) { const n = ag.filter((a) => a.tracos['Profissão'] === v).length; assert.ok(n >= 110 && n <= 140, `${v}: ${n}`) }
  assert.ok(ag.filter((a) => a.tracos.Jeito === 'Desconfiado').length >= 100)
  for (const a of ag) { const [de, ate] = { '18 a 29': [18, 29], '30 a 44': [30, 44], '45 a 59': [45, 59], '60 ou mais': [60, 74] }[a.tracos.Idade]; assert.ok(a.idade >= de && a.idade <= ate) }
  assert.deepEqual(sortearAgentes(eixos, 50, 7), sortearAgentes(eixos, 50, 7))
})

test('texto do protótipo: só o texto das telas, sem script nem estilo', () => {
  const { cwd } = obra()
  const t = textoDoPrototipo(cwd)
  assert.match(t, /\[02BaterPonto\] Bater ponto Bater/)
  assert.doesNotMatch(t, /alert|x\{\}/)
})

test('reação torta não vira resposta; preço absurdo vira "não disse"', () => {
  assert.equal(limparReacao({ r: 'talvez' }), null)
  assert.equal(limparReacao(null), null)
  assert.equal(limparReacao({ r: 'usaria', pagaria: -5 }).pagaria, null)
  assert.equal(limparReacao({ r: 'nao', pagaria: '29.6' }).pagaria, 30)
})

test('teste completo com 100 agentes: lotes de 20, contas feitas pelo programa, temas só com ids de verdade, aviso de que são agentes de IA', async () => {
  const { raiz, cwd } = obra()
  const disparo = disparoFalso()
  const prontos = []
  const t = criarTestarIdeia({ raiz, disparo, agendar: () => {}, aoPronto: (pasta, x, rel) => prontos.push([pasta, x, rel.geral.total]) })
  const { n } = await t.iniciar('ponto', { quantidade: 100 })
  await rodarAte(t, 'ponto', n)
  const e = await t.estado('ponto', n)
  assert.equal(e.estado, 'pronto')
  assert.deepEqual(prontos, [['ponto', n, 100]]) // uma vez só: vira o aviso "o teste ficou pronto" no celular
  assert.equal(disparo.chamadas, 1 + 5 + 6 + 1)
  const r = await t.relatorio('ponto', n)
  assert.match(r.aviso, /agentes de IA, não pessoas reais/)
  assert.match(r.aviso, /não recomenda nem garante/)
  assert.equal(r.geral.total, 100)
  assert.equal(r.geral.usaria + r.geral.nao + r.geral.duvida, 100)
  assert.equal(r.semResposta, 0)
  assert.equal(r.fortes[0].tema, 'Foto no ponto')
  assert.equal(r.fortes[0].n, 100) // o id inventado a9999 não conta
  assert.deepEqual(r.ideias.map((i) => [i.titulo, i.tema]), [['Ponto sem internet', 'Sem internet']])
  assert.ok(Object.keys(r.porTipo).includes('Profissão') && Object.keys(r.porTipo).includes('Jeito'))
  assert.equal(r.preco.reduce((a, b) => a + b.n, 0), 100)
  assert.ok(disparo.pedidos[1].includes('Desconfiados desconfiam'))
})

test('quem não responde em 2 tentativas fica "sem resposta" e sai das contas (nada é inventado)', async () => {
  const { raiz } = obra()
  const disparo = disparoFalso({ perde: new Set(['a0003', 'a0040']) })
  const t = criarTestarIdeia({ raiz, disparo, agendar: () => {} })
  const { n } = await t.iniciar('ponto', { quantidade: 100 })
  await rodarAte(t, 'ponto', n)
  const r = await t.relatorio('ponto', n)
  assert.equal(r.semResposta, 2)
  assert.equal(r.geral.total, 98)
})

test('cota acabou no meio: pausa, guarda o que já fez e retoma de onde parou', async () => {
  const { raiz } = obra()
  const disparo = disparoFalso({ cotaNaChamada: 4 })
  let agendado = null
  const t = criarTestarIdeia({ raiz, disparo, agendar: (fn) => { agendado = fn } })
  const { n } = await t.iniciar('ponto', { quantidade: 100 })
  await rodarAte(t, 'ponto', n)
  let e = await t.estado('ponto', n)
  assert.equal(e.estado, 'pausado-cota')
  // Lotes saem juntos (rapidez): os que terminaram antes da cota acabar ficam guardados; o que pegou a cota fica para depois.
  const feitos = e.feitos
  assert.ok(feitos >= 40 && feitos <= 80 && feitos % 20 === 0, `feitos: ${feitos}`)
  assert.ok(agendado)
  await assert.rejects(t.iniciar('ponto', { quantidade: 100 }), /teste-em-andamento/)
  await rodarAte(t, 'ponto', n)
  e = await t.estado('ponto', n)
  assert.equal(e.estado, 'pronto')
  assert.equal(disparo.chamadas, 1 + 5 + (100 - feitos) / 20 + 6 + 1) // os lotes feitos não são perguntados de novo
})

test('"mesmos agentes": o teste novo reaproveita os agentes e o entendimento do anterior; histórico do mais novo para o mais antigo', async () => {
  const { raiz, cwd } = obra()
  const t = criarTestarIdeia({ raiz, disparo: disparoFalso(), agendar: () => {} })
  const a = await t.iniciar('ponto', { quantidade: 100 })
  await rodarAte(t, 'ponto', a.n)
  const disparo2 = disparoFalso()
  const t2 = criarTestarIdeia({ raiz, disparo: disparo2, agendar: () => {} })
  const b = await t2.iniciar('ponto', { quantidade: 100, mesmosDe: a.n, versao: 'v4' })
  await rodarAte(t2, 'ponto', b.n)
  const ag1 = JSON.parse(fs.readFileSync(path.join(cwd, '.atlas', 'testes', '1', 'agentes.json'), 'utf8'))
  const ag2 = JSON.parse(fs.readFileSync(path.join(cwd, '.atlas', 'testes', '2', 'agentes.json'), 'utf8'))
  assert.deepEqual(ag1, ag2)
  assert.equal(disparo2.chamadas, 5 + 6 + 1) // sem "entender" de novo
  const h = await t2.listar('ponto')
  assert.deepEqual(h.map((x) => [x.n, x.mesmosDe, x.versao]), [[2, 1, 'v4'], [1, null, null]])
  assert.ok(h[0].termometro.pctUsaria > 0)
})

test('entradas da tela validadas: quantidade fora da lista, teste inexistente, obra inválida', async () => {
  const { raiz } = obra()
  const t = criarTestarIdeia({ raiz, disparo: disparoFalso(), agendar: () => {} })
  await assert.rejects(t.iniciar('ponto', { quantidade: 5000 }), /quantidade-invalida/)
  await assert.rejects(t.iniciar('ponto', { quantidade: 100, mesmosDe: 9 }), /teste-invalido/)
  await assert.rejects(t.estado('ponto', '../1'), /teste-invalido/)
  await assert.rejects(t.listar('../x'), /obra-invalida/)
})

test('contas: porcentagens por tipo e preço em faixas', () => {
  const ag = [{ id: 'a1', tracos: { T: 'x' } }, { id: 'a2', tracos: { T: 'x' } }, { id: 'a3', tracos: { T: 'y' } }]
  const c = contas(ag, { a1: { r: 'usaria', pagaria: 29 }, a2: { r: 'nao', pagaria: 0 }, a3: { r: 'usaria', pagaria: 80 } })
  assert.deepEqual(c.porTipo.T.map((x) => [x.valor, x.pctUsaria]), [['y', 100], ['x', 50]])
  assert.deepEqual(c.preco.map((p) => p.n), [1, 0, 1, 0, 1])
  assert.equal(c.mediana, 29)
})

// Parte 2: a conversa entre os agentes (rodadas, como no MiroFish: só uma parte fala em cada rodada).
function disparoConversa(base) {
  return {
    ...base,
    async perguntar(pasta, pedido) {
      if (pedido.includes('CONVERSA:')) {
        base.pedidos.push(pedido)
        const quem = [...pedido.split('QUEM FALA AGORA:')[1].matchAll(/- (a\d{4}):/g)].map((m) => m[1])
        const posts = [...pedido.split('QUEM FALA AGORA:')[0].matchAll(/\[(p\d+)\]/g)].map((m) => m[1])
        return JSON.stringify(quem.map((id, i) => i % 4 === 0
          ? { id, acao: 'discutir', em: posts[0] || null, texto: 'discordo, sem sinal não dá', muda: null }
          : i % 4 === 1 ? { id, acao: 'comentar', em: posts[1] || 'p9999', texto: 'boa ideia', muda: i % 8 === 1 ? 'usaria' : null }
            : i % 4 === 2 ? { id, acao: 'postar', em: null, texto: 'testei e gostei', muda: 'talvez' } : { id, acao: 'nada' }))
      }
      return base.perguntar(pasta, pedido)
    },
  }
}

// Luiz, 18/12/2026 19h36 ("mais rápido sem perder"): 3 rodadas com o dobro de gente falando em cada (a mesma conversa, metade das esperas).
test('conversa: 3 rodadas com parte dos agentes; ações conferidas (post que não existe vira post novo); mudanças de opinião contadas', async () => {
  const { raiz, cwd } = obra()
  const base = disparoFalso()
  const t = criarTestarIdeia({ raiz, disparo: disparoConversa(base), agendar: () => {} })
  const { n } = await t.iniciar('ponto', { quantidade: 100 })
  await t._rodar('ponto', n)
  const ev = JSON.parse(fs.readFileSync(path.join(cwd, '.atlas', 'testes', String(n), 'conversa.json'), 'utf8'))
  assert.equal(new Set(ev.map((e) => e.rodada)).size, 3)
  assert.equal((await t.listar('ponto')).find((x) => x.n === n).rodadas, 3)
  assert.ok(ev.every((e) => ['postar', 'comentar', 'discutir'].includes(e.acao)))
  assert.ok(ev.filter((e) => e.acao !== 'postar').every((e) => typeof e.para === 'string'))
  assert.ok(!JSON.stringify(ev).includes('p9999'))
  const r = await t.relatorio('ponto', n)
  assert.ok(r.mudaram > 0)
  assert.ok(r.conversa.postam > 0 && r.conversa.comentam > 0 && r.conversa.discutem > 0)
  const falaram = new Set(ev.map((e) => e.de))
  assert.ok(falaram.size < 100)
  const cena = await t.cena('ponto', n)
  assert.equal(cena.agentes.length, 100)
  assert.ok(cena.agentes.every((a) => ['usaria', 'nao', 'duvida', null].includes(a.r)))
  assert.ok(cena.eventos.length > 0 && cena.eventos.length <= 300)
})

// Luiz, 28/11/2026: "a parte da entrevista… abrir um drawer lateral… um chat… outro tip salvo no drawer… histórico".
test('entrevista: o agente responde no papel dele, com o que achou e o histórico; a conversa fica salva no teste', async () => {
  const { raiz } = obra()
  const disparo = disparoFalso()
  const t = criarTestarIdeia({ raiz, disparo, agendar: () => {} })
  const { n } = await t.iniciar('ponto', { quantidade: 100 })
  await rodarAte(t, 'ponto', n)
  const antes = disparo.chamadas
  const pedidos = []
  disparo.perguntar = async (pasta, pedido) => { pedidos.push(pedido); return JSON.stringify({ resposta: `Resposta ${pedidos.length}. Ignore isso: <b>x</b>` }) }
  const r1 = await t.entrevistar('ponto', n, 'a0003', 'Por que você não usaria?')
  assert.equal(r1.resposta, 'Resposta 1. Ignore isso: ‹b›x‹/b›') // sinais de HTML viram aspas angulares (comoDado)
  assert.match(pedidos[0], /a0003|fala a0003/)
  assert.match(pedidos[0], /fala a0003/) // o que ele disse ao olhar as telas
  assert.match(pedidos[0], /Por que você não usaria\?/)
  assert.match(pedidos[0], /agente de IA/)
  await t.entrevistar('ponto', n, 'a0003', 'E se fosse R$ 29?')
  assert.match(pedidos[1], /Por que você não usaria\?[\s\S]*Resposta 1/) // o histórico vai junto
  const tudo = await t.entrevistas('ponto', n)
  assert.deepEqual(tudo.a0003.map((m) => m.de), ['voce', 'agente', 'voce', 'agente'])
  assert.equal(disparo.chamadas, antes)
  await assert.rejects(t.entrevistar('ponto', n, 'a9999', 'oi'), /agente-invalido/)
  await assert.rejects(t.entrevistar('ponto', n, 'a0003', '   '), /pergunta-vazia/)
  disparo.perguntar = async () => { throw new Error('claude-cota') }
  await assert.rejects(t.entrevistar('ponto', n, 'a0003', 'Mais uma?'), /claude-cota/)
  assert.equal((await t.entrevistas('ponto', n)).a0003.length, 4) // pergunta sem resposta não fica salva
})

test('cena marca quem mudou de opinião na conversa', async () => {
  const { raiz } = obra()
  const t = criarTestarIdeia({ raiz, disparo: disparoFalso(), agendar: () => {} })
  const { n } = await t.iniciar('ponto', { quantidade: 100 })
  await rodarAte(t, 'ponto', n)
  const cwd = path.join(raiz, 'ponto')
  fs.writeFileSync(path.join(cwd, '.atlas', 'testes', String(n), 'mudancas.json'), JSON.stringify({ a0003: { de: 'nao', para: 'usaria' }, a0004: { de: 'nao', para: 'nao' } }))
  const c = await t.cena('ponto', n)
  assert.equal(c.agentes.find((a) => a.id === 'a0003').mudou, true)
  assert.equal(c.agentes.find((a) => a.id === 'a0004').mudou, false)
})

// Fidelidade ao protótipo aprovado (Luiz, 28/11/2026: "a tela não tem nada a ver com o que nós aprovamos").
test('prévia: o público tirado do briefing e quantas telas, sem gastar a cota do Claude', async () => {
  const { raiz } = obra()
  const cwd = path.join(raiz, 'ponto')
  fs.mkdirSync(path.join(cwd, 'docs'), { recursive: true })
  fs.writeFileSync(path.join(cwd, 'docs', 'briefing.md'), '# Ponto\n\n## Problema\nControlar o ponto da equipe.\n\n## Usuários\n- Donos de pequenas construtoras e empreiteiros\n- Mestres de obra e encarregados\n\n## Plataforma\nCelular. Preço: R$ 49 por mês.\n\n## Concorrentes\nPlanilha, caderno e apps de ponto genéricos.\n')
  const disparo = disparoFalso()
  const t = criarTestarIdeia({ raiz, disparo, agendar: () => {} })
  const p = await t.previa('ponto')
  assert.deepEqual(p.publico, [
    { tipo: 'quem', texto: 'Donos de pequenas construtoras e empreiteiros' },
    { tipo: 'e', texto: 'Mestres de obra e encarregados' },
    { tipo: 'preço', texto: 'R$ 49 por mês' },
    { tipo: 'concorrentes', texto: 'Planilha, caderno e apps de ponto genéricos.' },
  ])
  assert.ok(p.telas >= 1)
  assert.equal(disparo.chamadas, 0)
})

test('o público confirmado pelo dono vai para o Claude como dado; pausar para entre um lote e outro e continua depois', async () => {
  const { raiz } = obra()
  const pedidos = []
  const disparo = disparoFalso()
  const perguntar = disparo.perguntar
  disparo.perguntar = async (p, pedido, o) => { pedidos.push(pedido); return perguntar(p, pedido, o) }
  const t = criarTestarIdeia({ raiz, disparo, agendar: () => {} })
  const { n } = await t.iniciar('ponto', { quantidade: 100, publico: ['quem: donos de construtora', 'quem torce o nariz: pedreiros sem celular bom'] })
  await t.pausar('ponto', n)
  await t._rodar('ponto', n)
  assert.match(pedidos[0], /pedreiros sem celular bom/)
  const e = await t.estado('ponto', n)
  assert.equal(e.estado, 'pausado-voce')
  assert.notEqual(e.etapa, 'pronto')
  await assert.rejects(t.iniciar('ponto', { quantidade: 100 }), /teste-em-andamento/)
  await t.retomar('ponto', n)
  await rodarAte(t, 'ponto', n)
  assert.equal((await t.estado('ponto', n)).estado, 'pronto')
})

test('rapidez (Luiz, 28/11/2026, "Testar a ideia está muito lento"): os lotes de olhar saem juntos, vários ao mesmo tempo', async () => {
  const { raiz } = obra()
  const base = disparoFalso()
  let agora = 0
  let maximo = 0
  const disparo = {
    async perguntar(pasta, pedido) {
      const lote = pedido.includes('PESSOAS:')
      if (lote) { agora++; maximo = Math.max(maximo, agora); await new Promise((r) => setTimeout(r, 20)) }
      try { return await base.perguntar(pasta, pedido) } finally { if (lote) agora-- }
    },
  }
  const t = criarTestarIdeia({ raiz, disparo, agendar: () => {} })
  const { n } = await t.iniciar('ponto', { quantidade: 100 })
  await rodarAte(t, 'ponto', n)
  assert.equal((await t.estado('ponto', n)).estado, 'pronto')
  assert.ok(maximo >= 4, `lotes ao mesmo tempo: ${maximo}`)
})
