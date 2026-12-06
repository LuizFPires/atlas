'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { variasEmpresas, precosDaPagina, conferirVenda } = require('./venda-conferir.cjs')
const { sistemaDeVendaDeExemplo } = require('./venda-exemplo.util.cjs')

function pasta(arquivos) {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'venda-'))
  for (const [rel, t] of Object.entries(arquivos)) { fs.mkdirSync(path.dirname(path.join(raiz, rel)), { recursive: true }); fs.writeFileSync(path.join(raiz, rel), t) }
  return raiz
}
const PAGINA = '<!doctype html><html><body><h1>Ponto</h1><p>Grátis R$ 0</p><p>Mensal R$ 49/mês</p><p>Anual R$ 470,00/ano</p></body></html>'

test('várias empresas: acha a coluna da empresa e diz quais tabelas têm e quais não', () => {
  const raiz = pasta({
    'supabase/migrations/001.sql': 'create table public.empresas (id uuid primary key, nome text);\ncreate table public.funcionarios (id uuid primary key, empresa_id uuid not null references public.empresas(id), nome text);\ncreate table registros (id uuid primary key, nome text);',
    'supabase/migrations/002.sql': 'alter table public.registros add column empresa_id uuid references public.empresas(id);\ncreate table public.avisos (id uuid primary key, texto text);',
  })
  assert.deepEqual(variasEmpresas(raiz), { tabelas: 4, coluna: 'empresa_id', com: ['funcionarios', 'registros'], sem: ['avisos'] })
})

test('várias empresas: sistema de uma empresa só não tem coluna da empresa em lugar nenhum', () => {
  const raiz = pasta({ 'supabase/migrations/001.sql': 'create table public.clientes (id uuid primary key, user_id uuid, nome text);' })
  assert.deepEqual(variasEmpresas(raiz), { tabelas: 1, coluna: null, com: [], sem: ['clientes'] })
})

test('várias empresas: outros nomes comuns da coluna também valem (organizacao_id, tenant_id, workspace_id)', () => {
  for (const col of ['organizacao_id', 'tenant_id', 'workspace_id', 'company_id', 'loja_id']) {
    const raiz = pasta({ 'supabase/migrations/001.sql': `create table public.itens (id uuid primary key, ${col} uuid not null);` })
    assert.equal(variasEmpresas(raiz).coluna, col)
  }
})

test('preços da página: lê os valores em reais (com e sem centavos, com ponto de milhar) e ignora o grátis', () => {
  assert.deepEqual(precosDaPagina(PAGINA), [4900, 47000])
  assert.deepEqual(precosDaPagina('<p>R$ 1.290,50 por ano</p><p>R$&nbsp;49</p><p>R$ 49</p>'), [4900, 129050])
})

test('sistema pronto para vender: nada a corrigir', () => {
  const raiz = pasta(sistemaDeVendaDeExemplo('asaas'))
  assert.deepEqual(conferirVenda(raiz, { html: PAGINA, gateway: 'asaas' }).bloqueia, [])
})

test('sistema de uma empresa só: bloqueia com a frase clara (vender assim misturaria os dados dos clientes)', () => {
  const a = sistemaDeVendaDeExemplo('asaas')
  a['supabase/migrations/001.sql'] = "create table public.funcionarios (id uuid primary key, nome text);\ncreate table public.planos (id text primary key, preco_centavos int);\ninsert into public.planos values ('mensal', 4900), ('anual', 47000);"
  const r = conferirVenda(pasta(a), { html: PAGINA, gateway: 'asaas' })
  assert.equal(r.bloqueia.length, 1)
  assert.match(r.bloqueia[0], /não separa os dados por empresa/)
})

test('tabela sem a coluna da empresa vira ressalva (pode ser de propósito), não bloqueio', () => {
  const a = sistemaDeVendaDeExemplo('asaas')
  a['supabase/migrations/002.sql'] = 'create table public.feriados (id uuid primary key, dia date);'
  const r = conferirVenda(pasta(a), { html: PAGINA, gateway: 'asaas' })
  assert.deepEqual(r.bloqueia, [])
  assert.match(r.ressalvas.join(' '), /feriados/)
})

test('faltam termos, privacidade, a rota /vendas ou a compra de teste: cada um vira um ponto', () => {
  const a = sistemaDeVendaDeExemplo('asaas')
  a['src/App.tsx'] = 'export function App() { return null }'
  delete a['api/vendas/compra-teste.ts']
  const r = conferirVenda(pasta(a), { html: PAGINA, gateway: 'asaas' })
  const t = r.bloqueia.join('\n')
  assert.match(t, /termos de uso/); assert.match(t, /privacidade/); assert.match(t, /\/vendas/); assert.match(t, /compra de teste/)
})

test('preço da página que não existe no sistema: bloqueia dizendo qual', () => {
  const a = sistemaDeVendaDeExemplo('asaas')
  const r = conferirVenda(pasta(a), { html: PAGINA.replace('R$ 49/mês', 'R$ 59/mês'), gateway: 'asaas' })
  assert.equal(r.bloqueia.length, 1)
  assert.match(r.bloqueia[0], /R\$ 59,00/)
})

test('aviso de pagamento sem conferir a assinatura do gateway escolhido: bloqueia', () => {
  const a = sistemaDeVendaDeExemplo('asaas')
  const r = conferirVenda(pasta(a), { html: PAGINA, gateway: 'stripe' })
  assert.match(r.bloqueia.join('\n'), /aviso de pagamento.*Stripe/)
})

test('pasta com link simbólico ou sem nada: não quebra', () => {
  const raiz = pasta({ 'x.txt': '' })
  fs.symlinkSync(os.tmpdir(), path.join(raiz, 'src'))
  assert.ok(conferirVenda(raiz, { html: PAGINA, gateway: 'asaas' }).bloqueia.length >= 3)
})

// Nome próprio do negócio (barbearia_id, academia_id): não pode virar bloqueio falso (achado na revisão, 06/12/2026, 13h).
test('várias empresas: coluna com o nome do negócio (barbearia_id) é reconhecida quando está na maioria das tabelas', () => {
  const raiz = pasta({ 'supabase/migrations/001.sql': 'create table public.barbearias (id uuid primary key, nome text);\ncreate table public.clientes (id uuid primary key, barbearia_id uuid not null references public.barbearias(id), user_id uuid);\ncreate table public.horarios (id uuid primary key, barbearia_id uuid not null, cliente_id uuid, user_id uuid);\ncreate table public.servicos (id uuid primary key, barbearia_id uuid not null);' })
  assert.deepEqual(variasEmpresas(raiz), { tabelas: 4, coluna: 'barbearia_id', com: ['clientes', 'horarios', 'servicos'], sem: [] })
})

test('várias empresas: coluna de pessoa (user_id, criado_por) ou ligação comum (cliente_id em poucas tabelas) não é confundida com a da empresa', () => {
  const raiz = pasta({ 'supabase/migrations/001.sql': 'create table public.clientes (id uuid primary key, user_id uuid);\ncreate table public.pedidos (id uuid primary key, user_id uuid, cliente_id uuid);\ncreate table public.itens (id uuid primary key, user_id uuid, pedido_id uuid);\ncreate table public.notas (id uuid primary key, user_id uuid, criado_por uuid);' })
  assert.equal(variasEmpresas(raiz).coluna, null)
})

test('várias empresas: a linha pode declarar a coluna em docs/venda.json; só vale se a coluna existir de verdade', () => {
  const sql = 'create table public.unidades_de_negocio (id uuid primary key);\ncreate table public.a (id uuid primary key, un_id uuid);\ncreate table public.b (id uuid primary key, x int);\ncreate table public.c (id uuid primary key, y int);'
  assert.equal(variasEmpresas(pasta({ 'supabase/migrations/001.sql': sql })).coluna, null)
  assert.equal(variasEmpresas(pasta({ 'supabase/migrations/001.sql': sql, 'docs/venda.json': '{"coluna_da_empresa":"un_id"}' })).coluna, 'un_id')
  assert.equal(variasEmpresas(pasta({ 'supabase/migrations/001.sql': sql, 'docs/venda.json': '{"coluna_da_empresa":"nao_existe_id"}' })).coluna, null)
})

test('o bloqueio de "não separa por empresa" ensina a declarar a coluna quando ela tem outro nome', () => {
  const a = sistemaDeVendaDeExemplo('asaas')
  a['supabase/migrations/001.sql'] = "create table public.funcionarios (id uuid primary key, nome text);\ncreate table public.planos (id text primary key, preco_centavos int);\ninsert into public.planos values ('mensal', 4900), ('anual', 47000);"
  assert.match(conferirVenda(pasta(a), { html: PAGINA, gateway: 'asaas' }).bloqueia[0], /docs\/venda\.json/)
})
