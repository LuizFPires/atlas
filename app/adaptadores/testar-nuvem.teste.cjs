'use strict'
// Luiz, 11/12/2026 18h57: "Só fazer funcionar mesmo com o computador desligado". O MESMO motor do Testar a ideia roda na nuvem
// do GitHub do cliente: entrada própria, sem Electron, que publica o mesmo resumo que o notebook publica para o celular.
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { rodarTesteNaNuvem: direto, entrevistarNaNuvem: entrevistarDireto } = require('./testar-nuvem.cjs')
// O pacote que vai no kit (gerado por scripts/gerar-kit-embutido.mjs) roda os mesmos casos.
const { rodarTesteNaNuvem: doKit, entrevistarNaNuvem: entrevistarDoKit } = require('../../.claude/hooks/testar-nuvem.cjs')

const ENTENDER = JSON.stringify({ produto: { nome: 'Talkin', oQueE: 'Reuniões', paraQuem: 'equipes', preco: 29, telas: ['Reunião'] }, eixos: { 'Profissão': ['Gerente', 'Dono'], Cidade: ['Capital', 'Interior'] } })
function disparo() {
  return {
    async perguntar(pasta, pedido) {
      assert.equal(pasta, null)
      if (pedido.includes('"eixos"')) return ENTENDER
      if (pedido.includes('PESSOAS:')) return JSON.stringify([...pedido.matchAll(/- (a\d{4}):/g)].map((m, i) => ({ id: m[1], r: i % 3 ? 'usaria' : 'nao', pagaria: 29, motivo: 'm', fala: 'f', forte: 'rápido', fraco: 'caro' })))
      if (pedido.includes('TEMAS')) return JSON.stringify({ fortes: [{ tema: 'Rápido', ids: [] }], fracos: [{ tema: 'Caro', ids: [] }], ideias: [] })
      return '[]'
    },
  }
}
function obra() {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'tn-'))
  const dir = path.join(raiz, 'talkin-app')
  fs.mkdirSync(path.join(dir, 'docs'), { recursive: true }); fs.mkdirSync(path.join(dir, 'prototipo'))
  fs.writeFileSync(path.join(dir, 'docs', 'briefing.md'), '# Talkin\nReuniões com respostas no chat.')
  fs.writeFileSync(path.join(dir, 'prototipo', '01Reuniao.dc.html'), '<h1>Reunião</h1>')
  return dir
}

for (const [qual, rodarTesteNaNuvem, entrevistarNaNuvem] of [['direto', direto, entrevistarDireto], ['do kit', doKit, entrevistarDoKit]]) {
test(`${qual}: roda o teste inteiro na nuvem com o número que o servidor deu, publica o andamento e termina pronto`, async () => {
  const dir = obra()
  const publicados = []
  let batidas = 0
  const r = await rodarTesteNaNuvem({ dir, tarefa: { quantidade: 100, mesmos: false, proximo: 3 }, disparo: disparo(), publicar: async (x) => { publicados.push(x) }, bater: async () => { batidas++ }, esperar: async () => {} })
  assert.equal(r.estado, 'pronto')
  assert.equal(r.n, 3)
  const ultimo = publicados.at(-1)
  assert.equal(ultimo.testes[0].n, 3)
  assert.equal(ultimo.testes[0].estado, 'pronto')
  assert.ok(ultimo.relatorios['3'])
  assert.ok(fs.existsSync(path.join(dir, '.atlas', 'testes', '3', 'relatorio.json')))
  assert.ok(batidas >= 1)
})

test(`${qual}: a cota do Claude acabou no meio: o teste fica pausado (o notebook ou a próxima nuvem continua)`, async () => {
  const dir = obra()
  const d = disparo()
  let n = 0
  const r = await rodarTesteNaNuvem({ dir, tarefa: { quantidade: 100, mesmos: false, proximo: 1 }, disparo: { perguntar: async (p, q) => { if (++n === 2) throw new Error('claude-cota'); return d.perguntar(p, q) } }, publicar: async () => {}, bater: async () => {}, esperar: async () => {} })
  assert.equal(r.estado, 'pausado-cota')
})

// Luiz, 11/12/2026 21h26: a entrevista com um agente ficava "pensando" com o notebook desligado. A nuvem responde também.
test(`${qual}: entrevista na nuvem: o agente do teste responde, a conversa fica salva no teste e vai para o celular`, async () => {
  const dir = obra()
  await rodarTesteNaNuvem({ dir, tarefa: { quantidade: 100, mesmos: false, proximo: 1 }, disparo: disparo(), publicar: async () => {}, bater: async () => {}, esperar: async () => {} })
  const agente = JSON.parse(fs.readFileSync(path.join(dir, '.atlas', 'testes', '1', 'agentes.json'), 'utf8'))[0].id
  const publicados = []
  const perguntar = async (pasta, pedido) => { assert.equal(pasta, null); assert.match(pedido, /Por que você não usaria\?/); return JSON.stringify({ resposta: 'Achei caro para o que entrega.' }) }
  const r = await entrevistarNaNuvem({ dir, tarefa: { teste: 1, agente, pergunta: 'Por que você não usaria?' }, disparo: { perguntar }, publicar: async (x) => { publicados.push(x) } })
  assert.deepEqual(r, { ok: true, resposta: 'Achei caro para o que entrega.' })
  const conversa = publicados.at(-1).entrevistas['1'][agente]
  assert.deepEqual(conversa.map((m) => [m.de, m.texto]), [['voce', 'Por que você não usaria?'], ['agente', 'Achei caro para o que entrega.']])
})

test(`${qual}: entrevista na nuvem com agente que não existe: não trava, devolve o motivo`, async () => {
  const dir = obra()
  await rodarTesteNaNuvem({ dir, tarefa: { quantidade: 100, mesmos: false, proximo: 1 }, disparo: disparo(), publicar: async () => {}, bater: async () => {}, esperar: async () => {} })
  const r = await entrevistarNaNuvem({ dir, tarefa: { teste: 1, agente: 'a9999', pergunta: 'Oi?' }, disparo: disparo(), publicar: async () => {} })
  assert.deepEqual(r, { ok: false, motivo: 'agente-invalido' })
})
}
