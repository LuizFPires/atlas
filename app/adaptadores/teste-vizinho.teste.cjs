'use strict'
// Teste do vizinho (Luiz, 06/12/2026, revisão do agente seguranca: "Vamos fazer todos os itens, inclusive o 4").
// O furo mais grave de um sistema com vários usuários é um cliente ver ou mudar o dado do outro, e isso só se prova tentando.
// O Atlas cria contas de teste no banco de verdade e TENTA. Banco sem ninguém usando ainda: grava um dado com a conta A e tenta
// ler, mudar e apagar com a conta B. Banco com gente de verdade: só tenta LER com uma conta nova, sem gravar nada.
const test = require('node:test')
const assert = require('node:assert/strict')
const { testeDoVizinho, CONSULTA_COLUNAS, linhaDeTeste } = require('./teste-vizinho.cjs')
const { lerDeclaracao } = require('./seguranca-auto.cjs')

const SEM = lerDeclaracao(null)
const col = (tabela, coluna, tipo, o = {}) => ({ tabela, coluna, tipo, obrigatoria: !!o.obrigatoria, tem_padrao: !!o.padrao, aponta_para: o.aponta || null, chave: !!o.chave })
const COLUNAS_PEDIDOS = [col('pedidos', 'id', 'uuid', { obrigatoria: true, padrao: true, chave: true }), col('pedidos', 'dono', 'uuid', { obrigatoria: true, aponta: 'auth.users' }), col('pedidos', 'descricao', 'text', { obrigatoria: true }), col('pedidos', 'valor', 'numeric', { obrigatoria: true }), col('pedidos', 'obs', 'text')]

/** Banco de mentira: `regra(acao, quem, linha)` diz se a tranca deixa. quem = id da conta, ou 'servidor'. */
function banco({ regra, dados = {}, contasDeGente = [] } = {}) {
  const linhas = JSON.parse(JSON.stringify(dados))
  const contas = new Map(contasDeGente.map((e, i) => [`gente-${i}`, e]))
  const log = []
  let n = 0
  const rede = {
    listarContas: async () => [...contas.values()],
    criarConta: async (email) => { const id = `0000000${++n}-0000-4000-8000-000000000000`; contas.set(id, email); log.push(`criar ${email}`); return id },
    apagarConta: async (id) => { contas.delete(id); log.push(`apagar-conta ${id}`) },
    entrar: async (email) => { const id = [...contas].find(([, e]) => e === email)[0]; return `jwt:${id}` },
    rest: async (metodo, tabela, filtro, corpo, jwt) => {
      const quem = jwt ? jwt.slice(4) : 'servidor'
      log.push(`${metodo} ${tabela} ${filtro || ''} como ${jwt ? 'conta' : 'servidor'}`)
      const pode = (acao, l) => quem === 'servidor' || regra(acao, quem, l)
      linhas[tabela] = linhas[tabela] || []
      const alvo = (l) => { const m = /^id=eq\.(.+)$/.exec(filtro || ''); return m ? String(l.id) === m[1] : true }
      if (metodo === 'GET') return { status: 200, linhas: linhas[tabela].filter((l) => alvo(l) && pode('ler', l)).slice(0, 1) }
      if (metodo === 'POST') { const l = { id: `11111111-1111-4111-8111-00000000000${linhas[tabela].length}`, ...corpo }; if (!pode('criar', l)) return { status: 403, linhas: [] }; linhas[tabela].push(l); return { status: 201, linhas: pode('ler', l) ? [l] : [] } }
      if (metodo === 'PATCH') { const ls = linhas[tabela].filter((l) => alvo(l) && pode('mudar', l)); ls.forEach((l) => Object.assign(l, corpo)); return { status: 200, linhas: ls } }
      if (metodo === 'DELETE') { const ls = linhas[tabela].filter((l) => alvo(l) && pode('apagar', l)); linhas[tabela] = linhas[tabela].filter((l) => !ls.includes(l)); return { status: 200, linhas: ls } }
      return { status: 405, linhas: [] }
    },
  }
  return { rede, linhas, contas, log }
}
const soDoDono = (acao, quem, l) => l.dono === quem
const rodar = (b, o = {}) => testeDoVizinho({ tabelas: [{ nome: 'pedidos' }], colunas: COLUNAS_PEDIDOS, declaracao: SEM, rede: b.rede, gerarSenha: () => 'senha-de-teste', sufixo: () => 'abc123', ...o })

test('banco sem ninguém usando e tranca certa: grava com A, B não lê, não muda e não apaga; passa limpo e não sobra nada', async () => {
  const b = banco({ regra: soDoDono })
  const r = await rodar(b)
  assert.equal(r.modo, 'completo')
  assert.deepEqual(r.pontos, [])
  assert.deepEqual(r.gravou, ['pedidos'])
  assert.deepEqual(b.linhas.pedidos, [])
  assert.equal(b.contas.size, 0)
  assert.ok(b.log.some((l) => /^GET pedidos id=eq\..+ como conta$/.test(l)) && b.log.some((l) => l.startsWith('PATCH pedidos')) && b.log.some((l) => /^DELETE pedidos .* como conta$/.test(l)))
})

test('tranca que deixa qualquer conta ler: B lê o dado de A e o achado diz isso em português simples, com o conserto', async () => {
  const b = banco({ regra: (acao, quem, l) => (acao === 'ler' ? true : l.dono === quem) })
  const r = await rodar(b)
  assert.equal(r.pontos.length, 1)
  assert.match(r.pontos[0], /"pedidos"/)
  assert.match(r.pontos[0], /uma conta conseguiu ler o que outra conta gravou/)
  assert.match(r.pontos[0], /Conserto: /)
  assert.deepEqual(b.linhas.pedidos, [])
  assert.equal(b.contas.size, 0)
})

test('B consegue mudar e apagar o dado de A: os dois aparecem no mesmo achado', async () => {
  const b = banco({ regra: (acao, quem, l) => (acao === 'ler' || acao === 'criar' ? l.dono === quem : true) })
  const r = await rodar(b)
  assert.equal(r.pontos.length, 1)
  assert.match(r.pontos[0], /mudar e apagar/)
})

test('tabela declarada para todos os que entram (docs/seguranca.json) não é furo de leitura; mudar o dado do outro continua sendo', async () => {
  const decl = lerDeclaracao(JSON.stringify({ publico: [{ tabela: 'pedidos', quem: 'logados', pode: ['ler'], motivo: 'todos da equipe veem os pedidos' }] }))
  assert.deepEqual((await rodar(banco({ regra: (acao, quem, l) => (acao === 'ler' ? true : l.dono === quem) }), { declaracao: decl })).pontos, [])
  assert.equal((await rodar(banco({ regra: () => true }), { declaracao: decl })).pontos.length, 1)
})

test('banco com gente de verdade: NÃO grava nada; só tenta ler com uma conta nova, e ler dado dos outros é achado', async () => {
  const dados = { pedidos: [{ id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', dono: 'cliente-de-verdade', descricao: 'corte' }] }
  const b = banco({ regra: () => true, dados, contasDeGente: ['dono@barbearia.com.br'] })
  const r = await rodar(b)
  assert.equal(r.modo, 'so-leitura')
  assert.equal(r.pontos.length, 1)
  assert.match(r.pontos[0], /uma conta nova, criada agora, conseguiu ler dados de "pedidos" que são de outras pessoas/)
  assert.ok(!b.log.some((l) => /^(POST|PATCH|DELETE) /.test(l)), b.log.join(' | '))
  assert.equal(b.linhas.pedidos.length, 1)
  assert.deepEqual([...b.contas.values()], ['dono@barbearia.com.br'])
})

test('só leitura com a tranca certa passa limpo; a linha da própria conta nova (criada por gatilho) não conta como dado dos outros', async () => {
  assert.deepEqual((await rodar(banco({ regra: soDoDono, dados: { pedidos: [{ id: 'x', dono: 'outro' }] }, contasDeGente: ['a@b.com'] }))).pontos, [])
  const b = banco({ regra: () => true, contasDeGente: ['a@b.com'] })
  b.linhas.pedidos = [{ id: 'p1', dono: '00000001-0000-4000-8000-000000000000' }] // a conta de teste será a nº 1
  assert.deepEqual((await rodar(b)).pontos, [])
})

test('contas de teste que sobraram de outra vez não contam como gente de verdade', async () => {
  assert.equal((await rodar(banco({ regra: soDoDono, contasDeGente: ['teste-atlas-gestor-a1b2c3@example.com'] }))).modo, 'completo')
})

test('tabela que não dá para preencher sozinho (aponta para outra tabela, tipo desconhecido, sem chave) fica de fora e é dita', async () => {
  const colunas = [col('itens', 'id', 'uuid', { obrigatoria: true, padrao: true, chave: true }), col('itens', 'pedido_id', 'uuid', { obrigatoria: true, aponta: 'public.pedidos' }), col('fotos', 'id', 'uuid', { chave: true, padrao: true, obrigatoria: true }), col('fotos', 'forma', 'geometry', { obrigatoria: true }), col('logs', 'texto', 'text')]
  const r = await testeDoVizinho({ tabelas: [{ nome: 'itens' }, { nome: 'fotos' }, { nome: 'logs' }], colunas, declaracao: SEM, rede: banco({ regra: soDoDono }).rede, gerarSenha: () => 's', sufixo: () => 'abc123' })
  assert.deepEqual(r.gravou, [])
  assert.deepEqual(r.naoGravou.sort(), ['fotos', 'itens', 'logs'])
  assert.deepEqual(r.pontos, [])
})

test('linha de teste: preenche só o obrigatório sem padrão; a coluna que aponta para a conta leva a conta A', () => {
  assert.deepEqual(linhaDeTeste(COLUNAS_PEDIDOS, 'ID-A'), { dono: 'ID-A', descricao: 'teste-atlas', valor: 1 })
  assert.equal(linhaDeTeste([col('t', 'id', 'uuid', { chave: true, padrao: true, obrigatoria: true }), col('t', 'quando', 'timestamp with time zone', { obrigatoria: true }), col('t', 'ok', 'boolean', { obrigatoria: true }), col('t', 'extra', 'jsonb', { obrigatoria: true }), col('t', 'user_id', 'uuid', { obrigatoria: true })], 'ID-A').user_id, 'ID-A')
  assert.equal(linhaDeTeste([col('t', 'id', 'bigint', { obrigatoria: true, chave: true })], 'ID-A'), null) // chave sem padrão: não invento
})

test('rede que falha no meio: as contas de teste são apagadas mesmo assim e o resultado diz que não conferiu', async () => {
  const b = banco({ regra: soDoDono })
  b.rede.entrar = async () => { throw new Error('sem resposta') }
  const r = await rodar(b)
  assert.equal(r.feito, false)
  assert.equal(b.contas.size, 0)
  assert.deepEqual(r.pontos, [])
})

test('a consulta das colunas lê só o esquema public e nunca dado de ninguém', () => {
  assert.match(CONSULTA_COLUNAS, /nspname = 'public'/)
  assert.ok(!/\b(insert|update|delete|drop|alter)\b/i.test(CONSULTA_COLUNAS))
})
