'use strict'
// Conferência automática de segurança das obras (Luiz, 05/12/2026: "o máximo de segurança contra ataques e vazamentos").
// Sem IA: regras fixas sobre o banco de verdade, as migrations, os arquivos guardados no GitHub e os cabeçalhos do site.
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { avaliarBanco, analisarSql, procurarSegredos, avaliarCabecalhos, lerDeclaracao, CONSULTAS } = require('./seguranca-auto.cjs')

const tabela = (nome, rls = true, extra = {}) => ({ nome, tipo: 'r', rls, opcoes: '', ...extra })
const politica = (tabela, cmd, papeis, usando = '', conferindo = '') => ({ tabela, nome: `p_${tabela}_${cmd}`, cmd, papeis, usando, conferindo })
const SEM = lerDeclaracao(null)

test('tabela sem tranca (RLS desligado) bloqueia, em português simples e com o nome da tabela', () => {
  const r = avaliarBanco({ tabelas: [tabela('clientes', false), tabela('pedidos', true)], politicas: [], baldes: [] }, SEM)
  assert.equal(r.bloqueia.length, 1)
  assert.match(r.bloqueia[0], /"clientes"/)
  assert.match(r.bloqueia[0], /sem tranca/)
  assert.doesNotMatch(r.bloqueia.join(' '), /pedidos/)
})

test('tabela trancada com regras de dono passa limpa', () => {
  const r = avaliarBanco({ tabelas: [tabela('pedidos')], politicas: [politica('pedidos', 'SELECT', 'authenticated', '(auth.uid() = dono_id)')], baldes: [] }, SEM)
  assert.deepEqual(r.bloqueia, [])
})

test('regra "vale para todo mundo" (using true) bloqueia quando ninguém declarou que a tabela é pública', () => {
  const r = avaliarBanco({ tabelas: [tabela('produtos')], politicas: [politica('produtos', 'SELECT', 'public', 'true')], baldes: [] }, SEM)
  assert.equal(r.bloqueia.length, 1)
  assert.match(r.bloqueia[0], /"produtos"/)
  assert.match(r.bloqueia[0], /qualquer pessoa/)
})

test('a mesma regra passa quando docs/seguranca.json declara a tabela pública para LER, com o motivo', () => {
  const d = lerDeclaracao(JSON.stringify({ publico: [{ tabela: 'produtos', quem: 'todos', pode: ['ler'], motivo: 'vitrine do site' }] }))
  const r = avaliarBanco({ tabelas: [tabela('produtos')], politicas: [politica('produtos', 'SELECT', 'public', 'true')], baldes: [] }, d)
  assert.deepEqual(r.bloqueia, [])
})

test('declaração sem motivo não vale (ninguém abre tabela sem dizer por quê)', () => {
  const d = lerDeclaracao(JSON.stringify({ publico: [{ tabela: 'produtos', quem: 'todos', pode: ['ler'] }] }))
  const r = avaliarBanco({ tabelas: [tabela('produtos')], politicas: [politica('produtos', 'SELECT', 'public', 'true')], baldes: [] }, d)
  assert.equal(r.bloqueia.length, 1)
})

test('declarar "ler" não libera mudar nem apagar; "logados" não libera quem está de fora', () => {
  const d = lerDeclaracao(JSON.stringify({ publico: [{ tabela: 'produtos', quem: 'logados', pode: ['ler'], motivo: 'a equipe toda consulta' }] }))
  const banco = (p) => ({ tabelas: [tabela('produtos')], politicas: [p], baldes: [] })
  assert.deepEqual(avaliarBanco(banco(politica('produtos', 'SELECT', 'authenticated', 'true')), d).bloqueia, [])
  assert.equal(avaliarBanco(banco(politica('produtos', 'SELECT', 'anon,authenticated', 'true')), d).bloqueia.length, 1)
  assert.equal(avaliarBanco(banco(politica('produtos', 'UPDATE', 'authenticated', 'true', 'true')), d).bloqueia.length, 1)
  assert.equal(avaliarBanco(banco(politica('produtos', 'ALL', 'authenticated', 'true')), d).bloqueia.length, 1)
})

test('formulário público: "criar" declarado libera o insert com check true', () => {
  const d = lerDeclaracao(JSON.stringify({ publico: [{ tabela: 'contatos_site', quem: 'todos', pode: ['criar'], motivo: 'formulário de contato' }] }))
  const r = avaliarBanco({ tabelas: [tabela('contatos_site')], politicas: [politica('contatos_site', 'INSERT', 'anon', '', 'true')], baldes: [] }, d)
  assert.deepEqual(r.bloqueia, [])
})

test('regra só do servidor (service_role) com true não é achado', () => {
  const r = avaliarBanco({ tabelas: [tabela('pagamentos')], politicas: [politica('pagamentos', 'ALL', 'service_role', 'true', 'true')], baldes: [] }, SEM)
  assert.deepEqual(r.bloqueia, [])
})

test('visão (view) que fura a tranca bloqueia; com security_invoker passa', () => {
  const fura = avaliarBanco({ tabelas: [{ nome: 'v_clientes', tipo: 'v', rls: false, opcoes: '' }], politicas: [], baldes: [] }, SEM)
  assert.equal(fura.bloqueia.length, 1)
  assert.match(fura.bloqueia[0], /"v_clientes"/)
  const ok = avaliarBanco({ tabelas: [{ nome: 'v_clientes', tipo: 'v', rls: false, opcoes: 'security_invoker=true' }], politicas: [], baldes: [] }, SEM)
  assert.deepEqual(ok.bloqueia, [])
})

test('pasta de arquivos pública (bucket) bloqueia se não foi declarada', () => {
  const b = { tabelas: [], politicas: [], baldes: [{ id: 'documentos', publico: true }, { id: 'privado', publico: false }] }
  assert.equal(avaliarBanco(b, SEM).bloqueia.length, 1)
  const d = lerDeclaracao(JSON.stringify({ arquivos_publicos: [{ pasta: 'documentos', motivo: 'fotos dos produtos da vitrine' }] }))
  assert.deepEqual(avaliarBanco(b, d).bloqueia, [])
})

test('resposta estranha do banco não vira "aprovado": fica como não conferido', () => {
  const r = avaliarBanco({ tabelas: null, politicas: 'x', baldes: undefined }, SEM)
  assert.deepEqual(r.bloqueia, [])
  assert.equal(r.naoConferido.length > 0, true)
})

test('as consultas são só de leitura', () => {
  for (const q of Object.values(CONSULTAS)) { assert.match(q, /^select\b/i); assert.doesNotMatch(q, /\b(insert|update|delete|drop|alter|create|grant|truncate)\b/i) }
})

test('migrations: acha tabela criada sem "enable row level security" e respeita as outras', () => {
  const r = analisarSql([
    { arquivo: '001.sql', sql: 'create table public.clientes (id uuid primary key);\n-- alter table clientes enable row level security;\ncreate table if not exists "pedidos" (id int);\nalter table public.pedidos enable row level security;\ncreate policy "dono" on pedidos for select to authenticated using (auth.uid() = dono);' },
    { arquivo: '002.sql', sql: 'create table auth_copia.x (id int); create table velha (id int); drop table velha;' },
  ])
  assert.deepEqual(r.tabelas.filter((t) => !t.rls).map((t) => t.nome), ['clientes'])
  assert.equal(r.politicas.length, 1)
  assert.equal(r.politicas[0].usando.includes('auth.uid()'), true)
})

test('migrations: política aberta e view sem security_invoker aparecem para a mesma avaliação', () => {
  const r = analisarSql([{ arquivo: '1.sql', sql: 'create table t (id int); alter table t enable row level security; create policy p on public.t for select using ( true ); create view v_t as select * from t; create view v_ok with (security_invoker = true) as select * from t;' }])
  const a = avaliarBanco({ ...r, baldes: [] }, SEM)
  assert.equal(a.bloqueia.length, 2)
  assert.match(a.bloqueia.join(' '), /"t"/)
  assert.match(a.bloqueia.join(' '), /"v_t"/)
})

test('segredos: acha chave de verdade, diz o arquivo e a linha e NUNCA repete a chave', () => {
  const viva = 'sk_' + 'live_' + 'a1B2c3D4e5F6g7H8i9J0k1L2'
  const servico = ['eyJhbGciOiJIUzI1NiJ9', Buffer.from(JSON.stringify({ role: 'service_role', iss: 'supabase' })).toString('base64url'), 'assinaturaQualquer123'].join('.')
  const r = procurarSegredos([
    { arquivo: 'src/pagar.ts', conteudo: `const a = 1\nconst chave = "${viva}"\n` },
    { arquivo: 'src/banco.ts', conteudo: `export const k = '${servico}'` },
    { arquivo: '.env', conteudo: 'X=1' },
    { arquivo: '.env.example', conteudo: 'VITE_SUPABASE_URL=\nVITE_SERVICE_ROLE_KEY=\n' },
    { arquivo: 'src/ok.ts', conteudo: 'const anon = import.meta.env.VITE_SUPABASE_ANON_KEY' },
  ])
  const tudo = r.join('\n')
  assert.match(tudo, /src\/pagar\.ts.*linha 2/)
  assert.match(tudo, /src\/banco\.ts/)
  assert.match(tudo, /"\.env"/)
  assert.match(tudo, /VITE_SERVICE_ROLE_KEY/)
  assert.equal(r.length, 4)
  assert.equal(tudo.includes(viva), false)
  assert.equal(tudo.includes(servico), false)
})

test('segredos: chave pública (anon) e exemplos vazios não são achado', () => {
  const anon = ['eyJhbGciOiJIUzI1NiJ9', Buffer.from(JSON.stringify({ role: 'anon' })).toString('base64url'), 'assinatura'].join('.')
  assert.deepEqual(procurarSegredos([{ arquivo: 'src/a.ts', conteudo: `const k='${anon}'; const s = process.env.STRIPE_SECRET_KEY` }, { arquivo: '.env.example', conteudo: 'STRIPE_SECRET_KEY=\n' }]), [])
})

test('cabeçalhos do site: diz quais proteções faltam, sem bloquear', () => {
  const falta = avaliarCabecalhos({ 'strict-transport-security': 'max-age=63072000' })
  assert.equal(falta.length >= 3, true)
  const ok = avaliarCabecalhos({ 'Strict-Transport-Security': 'max-age=63072000', 'Content-Security-Policy': "default-src 'self'; frame-ancestors 'none'", 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin' })
  assert.deepEqual(ok, [])
})

test('a cópia do kit (.claude/hooks) é igual à do app', () => {
  const app = fs.readFileSync(path.join(__dirname, 'seguranca-auto.cjs'), 'utf8')
  const kit = fs.readFileSync(path.join(__dirname, '..', '..', '.claude', 'hooks', 'seguranca-auto.cjs'), 'utf8')
  assert.equal(kit, app)
})

test('pacotes: falha crítica bloqueia, grave vira ressalva, e conferência que não rodou aparece como não conferida', () => {
  const { conferirPasta } = require('./seguranca-auto.cjs')
  const os = require('node:os')
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'seg-'))
  const base = { listar: () => [] }
  assert.match(conferirPasta(cwd, { ...base, pacotes: { criticas: 1, altas: 2 } }).bloqueia.join(' '), /falha crítica/)
  assert.equal(conferirPasta(cwd, { ...base, pacotes: { criticas: 0, altas: 2 } }).ressalvas.length, 1)
  assert.deepEqual(conferirPasta(cwd, { ...base, pacotes: null }).naoConferido, [])
  assert.match(conferirPasta(cwd, { ...base, pacotes: undefined }).naoConferido.join(' '), /pacotes/i)
  assert.deepEqual(conferirPasta(cwd, base).naoConferido, [])
})
