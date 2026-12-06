'use strict'
// O banco de amostra que a fundação leva para toda obra (fundacao-pecas/amostra.ts): um banco de mentira, só na memória do navegador,
// para o Atlas abrir e conferir as telas ANTES de existir o banco de verdade. Aqui ele é convertido e testado como o sistema usaria.
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const ts = require('typescript')

let criar, SENHA
test.before(async () => {
  const fonte = fs.readFileSync(path.join(__dirname, 'fundacao-pecas', 'amostra.ts'), 'utf8')
  const saida = ts.transpileModule(fonte, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 }, reportDiagnostics: true })
  assert.deepEqual((saida.diagnostics || []).map((d) => d.messageText), [])
  const arq = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'amostra-')), 'amostra.mjs')
  fs.writeFileSync(arq, saida.outputText)
  const m = await import(require('node:url').pathToFileURL(arq).href)
  criar = m.criarBancoDeAmostra; SENHA = m.SENHA_DA_AMOSTRA
})

const guardaDeMentira = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, String(v)) }, removeItem: (k) => { m.delete(k) }, _m: m } }
const DADOS = () => ({
  clientes: [{ id: 'c1', nome: 'João', fone: '31 9000-0001' }, { id: 'c2', nome: 'Maria', fone: '31 9000-0002' }],
  horarios: [
    { id: 'h1', cliente_id: 'c1', dia: '2026-12-07', hora: '09:00', servico: 'Corte', valor: 45, feito: false },
    { id: 'h2', cliente_id: 'c2', dia: '2026-12-07', hora: '10:30', servico: 'Barba', valor: 30, feito: true },
    { id: 'h3', cliente_id: 'c1', dia: '2026-12-08', hora: '14:00', servico: 'Corte e barba', valor: 70, feito: false },
  ],
})
const banco = (extra = {}) => criar({ tabelas: DADOS(), guarda: null, ...extra })

test('entrar com a conta de amostra do papel: a sessão traz o papel e o id fixo; senha errada ou e-mail de fora não entram', async () => {
  const b = banco()
  assert.equal((await b.auth.getSession()).data.session, null)
  const errado = await b.auth.signInWithPassword({ email: 'dono@amostra.test', password: 'outra' })
  assert.equal(errado.data.session, null); assert.match(errado.error.message, /Invalid login credentials/)
  assert.ok((await b.auth.signInWithPassword({ email: 'alguem@gmail.com', password: SENHA })).error)
  const r = await b.auth.signInWithPassword({ email: 'dono@amostra.test', password: SENHA })
  assert.equal(r.error, null)
  assert.equal(r.data.user.id, 'amostra-dono')
  assert.equal(r.data.user.app_metadata.papel, 'dono')
  assert.equal((await b.auth.getUser()).data.user.email, 'dono@amostra.test')
  await b.auth.signOut()
  assert.equal((await b.auth.getSession()).data.session, null)
})

test('quem escuta a sessão fica sabendo de entrar e sair (é assim que a tela troca do "Entrar" para o sistema)', async () => {
  const b = banco(); const eventos = []
  const { data } = b.auth.onAuthStateChange((e, s) => eventos.push([e, s ? s.user.app_metadata.papel : null]))
  await Promise.resolve()
  await b.auth.signInWithPassword({ email: 'equipe@amostra.test', password: SENHA })
  await b.auth.signOut()
  data.subscription.unsubscribe()
  await b.auth.signInWithPassword({ email: 'dono@amostra.test', password: SENHA })
  assert.deepEqual(eventos, [['INITIAL_SESSION', null], ['SIGNED_IN', 'equipe'], ['SIGNED_OUT', null]])
})

test('ler com filtro, ordem e limite, como a agenda do dia faz', async () => {
  const b = banco()
  const r = await b.from('horarios').select('id, hora, servico').eq('dia', '2026-12-07').order('hora', { ascending: false }).limit(5)
  assert.equal(r.error, null)
  assert.deepEqual(r.data, [{ id: 'h2', hora: '10:30', servico: 'Barba' }, { id: 'h1', hora: '09:00', servico: 'Corte' }])
  assert.deepEqual((await b.from('horarios').select('id').gte('valor', 45).eq('feito', false)).data.map((x) => x.id), ['h1', 'h3'])
  assert.deepEqual((await b.from('horarios').select('id').ilike('servico', '%barba%')).data.map((x) => x.id), ['h2', 'h3'])
  assert.deepEqual((await b.from('horarios').select('id').in('id', ['h1', 'h9'])).data, [{ id: 'h1' }])
  assert.deepEqual((await b.from('horarios').select('id').or('hora.eq.09:00,servico.eq.Barba')).data.map((x) => x.id), ['h1', 'h2'])
  assert.deepEqual((await b.from('horarios').select('id').order('hora').range(1, 2)).data.map((x) => x.id), ['h2', 'h3'])
})

test('tabela ligada no select: o horário traz o cliente, e o cliente traz os horários dele', async () => {
  const b = banco()
  const h = await b.from('horarios').select('id, cliente:clientes(nome)').eq('id', 'h1').single()
  assert.deepEqual(h.data, { id: 'h1', cliente: { nome: 'João' } })
  const c = await b.from('clientes').select('nome, horarios(hora)').eq('id', 'c1').single()
  assert.deepEqual(c.data, { nome: 'João', horarios: [{ hora: '09:00' }, { hora: '14:00' }] })
})

test('uma linha só: single reclama quando não acha, maybeSingle devolve vazio', async () => {
  const b = banco()
  const s = await b.from('clientes').select('*').eq('id', 'nao-existe').single()
  assert.equal(s.data, null); assert.equal(s.error.code, 'PGRST116')
  assert.deepEqual(await b.from('clientes').select('*').eq('id', 'nao-existe').maybeSingle().then((r) => [r.data, r.error]), [null, null])
})

test('contar sem trazer as linhas (o número do topo de um painel)', async () => {
  const b = banco()
  const r = await b.from('horarios').select('*', { count: 'exact', head: true }).eq('feito', false)
  assert.equal(r.data, null); assert.equal(r.count, 2)
})

test('gravar, mudar e apagar: a tela vê a mudança na leitura seguinte; insert só devolve a linha se pedir com select', async () => {
  const b = banco()
  const semVolta = await b.from('horarios').insert({ cliente_id: 'c2', dia: '2026-12-09', hora: '11:00', servico: 'Corte', valor: 45, feito: false })
  assert.equal(semVolta.data, null); assert.equal(semVolta.error, null)
  const novo = await b.from('horarios').insert({ cliente_id: 'c2', dia: '2026-12-09', hora: '12:00', servico: 'Barba', valor: 30, feito: false }).select().single()
  assert.ok(novo.data.id && novo.data.hora === '12:00')
  assert.equal((await b.from('horarios').select('id')).data.length, 5)
  const mudou = await b.from('horarios').update({ feito: true }).eq('id', 'h1').select('id, feito')
  assert.deepEqual(mudou.data, [{ id: 'h1', feito: true }])
  await b.from('horarios').delete().eq('cliente_id', 'c2')
  assert.deepEqual((await b.from('horarios').select('id').order('id')).data.map((x) => x.id), ['h1', 'h3'])
  const up = await b.from('clientes').upsert({ id: 'c1', nome: 'João Silva' }).select().single()
  assert.equal(up.data.nome, 'João Silva'); assert.equal(up.data.fone, '31 9000-0001')
  assert.equal((await b.from('clientes').select('id')).data.length, 2)
})

test('os registros de exemplo do arquivo nunca são mexidos (cada abertura começa do mesmo ponto)', async () => {
  const dados = DADOS()
  const b = criar({ tabelas: dados, guarda: null })
  await b.from('clientes').delete().eq('id', 'c1')
  await b.from('clientes').update({ nome: 'X' }).eq('id', 'c2')
  assert.deepEqual(dados.clientes, DADOS().clientes)
})

test('trocar de tela recarrega a página: a sessão e o que foi gravado continuam (guardados no navegador, só nesta aba)', async () => {
  const guarda = guardaDeMentira()
  const a = criar({ tabelas: DADOS(), guarda })
  await a.auth.signInWithPassword({ email: 'dono@amostra.test', password: SENHA })
  await a.from('clientes').insert({ id: 'c3', nome: 'Ana' })
  const depois = criar({ tabelas: DADOS(), guarda })
  assert.equal((await depois.auth.getSession()).data.session.user.id, 'amostra-dono')
  assert.deepEqual((await depois.from('clientes').select('id').order('id')).data.map((x) => x.id), ['c1', 'c2', 'c3'])
})

test('função do servidor: usa a versão de amostra e sabe quem entrou; sem versão de amostra, erro claro que começa com AMOSTRA', async () => {
  const b = banco({ funcoes: { horas_livres: (args, quem) => ({ dia: args.dia, de: quem ? quem.papel : null, livres: ['13:00'] }) } })
  await b.auth.signInWithPassword({ email: 'dono@amostra.test', password: SENHA })
  assert.deepEqual((await b.rpc('horas_livres', { dia: '2026-12-07' })).data, { dia: '2026-12-07', de: 'dono', livres: ['13:00'] })
  assert.deepEqual((await b.functions.invoke('horas_livres', { body: { dia: 'x' } })).data.livres, ['13:00'])
  const sem = await b.rpc('nao_tem')
  assert.equal(sem.data, null); assert.match(sem.error.message, /^AMOSTRA: a função "nao_tem" não tem versão de amostra/)
})

test('arquivos e avisos ao vivo não quebram a tela (respondem vazio)', async () => {
  const b = banco()
  assert.equal((await b.storage.from('fotos').upload('a.png', {})).error, null)
  assert.match(b.storage.from('fotos').getPublicUrl('a.png').data.publicUrl, /amostra\/fotos\/a\.png/)
  assert.deepEqual((await b.storage.from('fotos').list()).data, [])
  assert.equal(b.channel('x').on('postgres_changes', {}, () => {}).subscribe(), b.channel('y'))
  assert.equal(b.amostra, true)
})

test('tabela que ainda não tem registro de exemplo: lê vazio e aceita gravar (não é erro)', async () => {
  const b = banco()
  assert.deepEqual((await b.from('servicos').select('*')).data, [])
  await b.from('servicos').insert({ nome: 'Corte' })
  assert.equal((await b.from('servicos').select('nome')).data[0].nome, 'Corte')
})
