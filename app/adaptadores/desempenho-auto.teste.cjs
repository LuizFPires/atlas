'use strict'
// Conferência de desempenho por máquina, sem IA (Luiz, 06/12/2026, revisão do agente desempenho: "Aprovo e concordo", 09h05).
// O engenheiro "media quando possível" e quase nunca era possível. A máquina mede o que dá para medir e aponta, com arquivo e
// linha, o que é busca por regra fixa. A régua é a do pequeno negócio.
const test = require('node:test')
const assert = require('node:assert/strict')
const { suspeitasDeDesempenho, ligacoesSemIndice, imagensPesadas, mexeEmDados, resumo, avaliarPacote } = require('../../.claude/hooks/desempenho-auto.cjs')

const diffDe = (arquivo, linhas, inicio = 5) => [`diff --git a/${arquivo} b/${arquivo}`, `--- a/${arquivo}`, `+++ b/${arquivo}`, `@@ -1,0 +${inicio},${linhas.length} @@`, ...linhas].join('\n')

test('consulta que traz tudo, lista sem limite e consulta dentro de repetição aparecem com arquivo, linha e tipo', () => {
  const d = diffDe('src/telas/Agenda.tsx', [
    "+const { data } = await supabase.from('horarios').select('*')",
    "+const r = await supabase.from('clientes').select('id, nome').order('nome')",
    '+for (const c of clientes) {',
    "+  const p = await supabase.from('pedidos').select('id, valor').eq('cliente', c.id).limit(5)",
    '+}',
    "+const um = await supabase.from('clientes').select('id, nome').eq('id', id).single()",
    "+const pag = await supabase.from('clientes').select('id, nome').range(0, 49)",
  ])
  assert.deepEqual(suspeitasDeDesempenho(d).map((a) => `${a.linha}:${a.tipo}`), ['5:traz-tudo', '5:lista-sem-limite', '6:lista-sem-limite', '8:consulta-em-repeticao'])
})

test('limite ou página na linha de baixo (consulta quebrada em linhas) conta; teste, documento e protótipo ficam de fora', () => {
  assert.deepEqual(suspeitasDeDesempenho(diffDe('src/lib/dados.ts', ["+const r = await supabase.from('clientes')", "+  .select('id, nome')", "+  .order('nome')", '+  .limit(50)'])), [])
  for (const arq of ['src/a.test.ts', 'docs/a.md', 'prototipo/versoes/v001/telas/a.html']) assert.deepEqual(suspeitasDeDesempenho(diffDe(arq, ["+await supabase.from('x').select('*')"])), [], arq)
})

test('.map(async …) e forEach com chamada ao servidor também são repetição; Promise.all com uma chamada só por item continua sendo apontado para o engenheiro julgar', () => {
  const d = diffDe('src/lib/dados.ts', ['+await Promise.all(ids.map(async (id) => {', "+  return fetch('/api/item/' + id)", '+}))'])
  assert.deepEqual(suspeitasDeDesempenho(d).map((a) => a.tipo), ['consulta-em-repeticao'])
})

test('ligação entre tabelas sem índice: aparece a coluna; com índice, chave ou "unique", não', () => {
  const sqls = [{ arquivo: '001.sql', sql: `
    create table public.clientes (id uuid primary key default gen_random_uuid(), dono uuid not null references auth.users(id), nome text);
    create table public.pedidos (
      id uuid primary key default gen_random_uuid(),
      cliente_id uuid not null references public.clientes(id) on delete cascade,
      loja_id uuid references public.lojas(id),
      codigo text unique references public.codigos(codigo),
      valor numeric
    );
    create index pedidos_loja on public.pedidos (loja_id);
    alter table public.itens add constraint fk_p foreign key (pedido_id) references public.pedidos(id);` },
  { arquivo: '002.sql', sql: 'create index if not exists clientes_dono_idx on public.clientes using btree (dono, nome);' }]
  assert.deepEqual(ligacoesSemIndice(sqls), ['pedidos.cliente_id', 'itens.pedido_id'])
})

test('imagem pesada (mais de 300 KB) aparece com o tamanho; leve e outros arquivos, não', () => {
  const r = imagensPesadas([{ arquivo: 'public/fundo.png', bytes: 900_000 }, { arquivo: 'public/logo.png', bytes: 40_000 }, { arquivo: 'dist/app.js', bytes: 900_000 }, { arquivo: 'public/video.mp4', bytes: 9_000_000 }])
  assert.deepEqual(r, [{ arquivo: 'public/fundo.png', kb: 879 }, { arquivo: 'public/video.mp4', kb: 8789 }])
})

test('pacote que o navegador baixa: dentro do limite passa; acima, avisa; crescimento grande na etapa também', () => {
  assert.deepEqual(avaliarPacote({ kb: 120 }, null), { kb: 120, antes: null, achado: null })
  assert.match(avaliarPacote({ kb: 420 }, null).achado, /420 KB/)
  assert.match(avaliarPacote({ kb: 200 }, { kb: 100 }).achado, /cresceu 100 KB/)
  assert.equal(avaliarPacote({ kb: 130 }, { kb: 100 }).achado, null)
})

test('o engenheiro entra pelo que a etapa FAZ: consulta banco, chama servidor, traz imagem, pacote ou banco novo', () => {
  assert.equal(mexeEmDados(diffDe('src/telas/Agenda.tsx', ["+const r = await supabase.from('horarios').select('id').limit(10)"]), ['src/telas/Agenda.tsx']), true)
  assert.equal(mexeEmDados(diffDe('src/telas/Sobre.tsx', ['+<h1>Lista de serviços</h1>']), ['src/telas/Sobre.tsx']), false)
  assert.equal(mexeEmDados(diffDe('src/lib/lista-de-cores.ts', ["+export const CORES = ['a']"]), ['src/lib/lista-de-cores.ts']), false)
  assert.equal(mexeEmDados('', ['supabase/migrations/001.sql']), true)
  assert.equal(mexeEmDados('', ['public/foto.jpg']), true)
  assert.equal(mexeEmDados(diffDe('package.json', ['+    "date-fns": "4.1.0",']), ['package.json']), true)
  assert.equal(mexeEmDados(diffDe('src/lib/api.ts', ["+const r = await fetch('/api/x')"]), ['src/lib/api.ts']), true)
})

test('o resumo é curto, com a marca [máquina] no que ela sabe reconferir, e diz se o engenheiro precisa entrar', () => {
  assert.equal(resumo({ suspeitas: [], semIndice: [], imagens: [], pacote: null, mexe: false }), 'desempenho-auto: limpo. engenheiro: não precisa')
  const t = resumo({ suspeitas: [{ arquivo: 'src/a.ts', linha: 3, tipo: 'traz-tudo', oQueE: 'x', trecho: "select('*')" }], semIndice: ['pedidos.cliente_id'], imagens: [{ arquivo: 'public/f.png', kb: 900 }], pacote: { kb: 420, antes: null, achado: 'O pacote principal tem 420 KB' }, mexe: true })
  assert.match(t, /^desempenho-auto: 4 pontos\. engenheiro: precisa/)
  assert.match(t, /\[máquina\] pedidos\.cliente_id — ligação entre tabelas sem índice/)
  assert.match(t, /\[máquina\] public\/f\.png — imagem de 900 KB/)
  assert.match(t, /\[máquina\] O pacote principal tem 420 KB/)
  assert.match(t, /\[suspeita\] src\/a\.ts:3 — traz-tudo/)
})

test('coluna de ligação criada depois, com "alter table … add column … references", também conta', () => {
  assert.deepEqual(ligacoesSemIndice([{ arquivo: '1.sql', sql: 'alter table public.licencas\n  add column conta_id uuid references contas(id),\n  add column nota text;\ncreate index on outra (x);' }]), ['licencas.conta_id'])
})

// Revisão geral (Luiz, 07/12/2026): o sistema inteiro, sem base. "--tudo" compara com a obra vazia: todo o código conta.
test('--tudo: confere o sistema inteiro (todo o código entra, não só a última mudança)', () => {
  const fs = require('node:fs'); const os = require('node:os'); const path = require('node:path'); const { execFileSync } = require('node:child_process')
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dz-tudo-'))
  const g = (...a) => execFileSync('git', ['-c', 'user.email=a@a', '-c', 'user.name=a', ...a], { cwd: dir })
  g('init', '-q')
  fs.mkdirSync(path.join(dir, 'src'))
  fs.writeFileSync(path.join(dir, 'src', 'Lista.tsx'), "const { data } = await supabase.from('produtos').select('*')\n")
  g('add', '.'); g('commit', '-qm', 'antigo')
  fs.writeFileSync(path.join(dir, 'README.md'), 'oi\n')
  g('add', '.'); g('commit', '-qm', 'novo')
  const out = execFileSync(process.execPath, [path.join(__dirname, '..', '..', '.claude', 'hooks', 'desempenho-auto.cjs'), '--tudo'], { cwd: dir, encoding: 'utf8', env: { ...process.env, CLAUDE_PROJECT_DIR: dir } })
  assert.match(out, /src\/Lista\.tsx/)
})
