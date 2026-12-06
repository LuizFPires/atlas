'use strict'
// Conferência do acabamento por máquina, sem IA (Luiz, 06/12/2026, revisão do agente qa: aprovado às 05h39).
// O inspetor deixa de procurar no olho o que uma busca acha: valor de aparência solto no código e regra construída sem teste.
const test = require('node:test')
const assert = require('node:assert/strict')
const { aparenciaSolta, regrasSemTeste, telasDoDiff, resumo } = require('../../.claude/hooks/qa-auto.cjs')

const diff = (arquivo, linhas, inicio = 10) => [`diff --git a/${arquivo} b/${arquivo}`, `--- a/${arquivo}`, `+++ b/${arquivo}`, `@@ -1,0 +${inicio},${linhas.length} @@`, ...linhas].join('\n')

test('cor, tamanho de letra e rgb escritos direto numa tela aparecem com arquivo e linha', () => {
  const r = aparenciaSolta(diff('src/telas/Agenda.css', ['+.botao { background: #A35A18; }', '+.titulo { font-size: 18px; }', ' .ok { color: var(--cor-texto); }', '+.x { color: rgb(10, 20, 30); }']))
  assert.deepEqual(r.map((a) => [a.arquivo, a.linha]), [['src/telas/Agenda.css', 10], ['src/telas/Agenda.css', 11], ['src/telas/Agenda.css', 13]])
  assert.match(r[0].trecho, /#A35A18/)
})

test('quem usa as variáveis do visual passa limpo; linha apagada e linha que não mudou não contam', () => {
  assert.deepEqual(aparenciaSolta(diff('src/App.css', ['+.a { color: var(--cor-destaque); padding: var(--espaco-4); font-size: var(--letra-3); }', '-.velho { color: #000; }', ' .igual { color: #111; }'])), [])
})

test('o arquivo das variáveis, o design system, o protótipo, testes, imagens e documentos ficam de fora', () => {
  for (const arq of ['src/styles/tokens.css', 'design-system.md', 'docs/design-system.md', 'prototipo/versoes/v001/telas/a.html', 'src/App.test.tsx', 'public/logo.svg', 'README.md', 'vercel.json']) {
    assert.deepEqual(aparenciaSolta(diff(arq, ['+  color: #A35A18; font-size: 20px;'])), [], arq)
  }
})

test('em tela escrita em código, só conta quando a linha fala de aparência (um link "#agenda" não é cor)', () => {
  const r = aparenciaSolta(diff('src/telas/Inicio.tsx', ['+<a href="#fade">ir</a>', "+<div style={{ color: '#ff0000' }} />", '+const id = "#abc"', '+<p style={{ fontSize: 14 }}>x</p>']))
  assert.deepEqual(r.map((a) => a.linha), [11, 13])
})

test('no máximo 30 achados, para a resposta continuar curta', () => {
  const r = aparenciaSolta(diff('src/a.css', Array.from({ length: 80 }, (_, i) => `+.c${i} { color: #00${String(i).padStart(2, '0')}00; }`)))
  assert.equal(r.length, 30)
})

test('regra citada no que a etapa fez e sem teste que traga o número dela aparece; com teste, não', () => {
  const d = [diff('src/regras/desconto.ts', ['+// R3: desconto de 10% acima de R$ 100', '+export const desconto = (v) => v', '+// R12 também']), diff('src/regras/desconto.test.ts', ["+test('R3: 150 vira 135', () => {})"])].join('\n')
  assert.deepEqual(regrasSemTeste({ diff: d, tarefas: 'Aplicar o desconto (R3) e o frete grátis (R4)', testes: ["test('R3: 150 vira 135', () => {})"] }), ['R4', 'R12'])
  assert.deepEqual(regrasSemTeste({ diff: '', tarefas: 'Sem regra nenhuma', testes: [] }), [])
  assert.deepEqual(regrasSemTeste({ diff: '', tarefas: 'R1 e R10', testes: ['it("R10: ok")'] }), ['R1'])
})

test('diz se a etapa mexeu em tela (é o que manda o inspetor abrir o sistema de verdade)', () => {
  assert.deepEqual(telasDoDiff(['src/telas/Agenda.tsx', 'src/telas/Agenda.test.tsx', 'src/lib/data.ts', 'index.html', 'src/styles/tokens.css', 'README.md']), ['src/telas/Agenda.tsx', 'index.html', 'src/styles/tokens.css'])
  assert.deepEqual(telasDoDiff(['supabase/migrations/001.sql', 'src/lib/data.ts']), [])
})

test('o resumo é curto e diz o que fazer; limpo cabe numa linha', () => {
  assert.equal(resumo({ aparencia: [], regras: [], telas: [] }), 'qa-auto: limpo. tela: não mexeu')
  const t = resumo({ aparencia: [{ arquivo: 'src/a.css', linha: 3, trecho: 'color: #fff' }], regras: ['R4'], telas: ['src/a.css'] })
  assert.match(t, /^qa-auto: 2 achados/)
  assert.match(t, /\[aparência\] src\/a\.css:3 — valor solto/)
  assert.match(t, /\[média\] regra R4 sem teste/)
  assert.match(t, /tela: mexeu \(abra o sistema de verdade\)/)
})

// Achado ao rodar de verdade na Barbearia do Zé (06/12/2026): a linha que DEFINE uma variável foi apontada como valor solto.
test('linha que define variável (--nome: valor) não é valor solto; o resto da mesma linha continua valendo', () => {
  assert.deepEqual(aparenciaSolta(diff('src/app.css', ['+:root { --fundo: #111; --texto: #f2f2f2; }', '+  --destaque: #b8f400;'])), [])
  assert.equal(aparenciaSolta(diff('src/app.css', ['+.a { --local: #111; color: #222; }'])).length, 1)
})

test('obra sem design system (antiga ou adotada) não é cobrada pelas variáveis', () => {
  const fs = require('node:fs'); const os = require('node:os'); const path = require('node:path'); const cp = require('node:child_process')
  const { conferirPasta } = require('../../.claude/hooks/qa-auto.cjs')
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'qa-auto-'))
  const git = (...a) => cp.execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', ...a], { cwd: d, encoding: 'utf8' })
  git('init', '-q', '-b', 'main'); fs.writeFileSync(path.join(d, 'a.txt'), 'x'); git('add', '-A'); git('commit', '-q', '-m', 'base')
  git('checkout', '-q', '-b', 'feat'); fs.writeFileSync(path.join(d, 'style.css'), '.a { color: #123456; }\n'); git('add', '-A'); git('commit', '-q', '-m', 'tela')
  assert.deepEqual(conferirPasta(d, 'main', null).aparencia, [])
  fs.writeFileSync(path.join(d, 'design-system.md'), '# ds\n'); git('add', '-A'); git('commit', '-q', '-m', 'ds')
  assert.equal(conferirPasta(d, 'main', null).aparencia.length, 1)
  assert.deepEqual(conferirPasta(d, 'main', null).telas, ['style.css'])
})

// Pente-fino de 06/12/2026: no teste pago das 12h44 a etapa marcou "Capacidades: seguir as skills … lgpd-basico" como feita sem
// página de privacidade nem jeito de apagar a conta; só a vistoria final viu, e o "Colocar no ar" levou 22 minutos em vez de 1.
const { capacidadesSemProva } = require('../../.claude/hooks/qa-auto.cjs')
const TAREFA = '- [ ] Entrada do dono\n- [ ] Capacidades: seguir as skills login-usuarios, lgpd-basico (o que o dono escolheu antes de começar)\nNotas:'
const LOGIN = { arquivo: 'src/Entrar.tsx', texto: 'await supabase.auth.signInWithPassword({ email, password })' }

test('privacidade prometida na etapa e não feita: falta a página e, com cadastro, o jeito de apagar a conta', () => {
  const r = capacidadesSemProva({ tarefas: TAREFA, arquivos: [LOGIN, { arquivo: 'src/App.tsx', texto: 'export function App() {}' }] })
  assert.equal(r.length, 2)
  assert.match(r[0], /página de privacidade/)
  assert.match(r[1], /apagar a própria conta/)
})

test('privacidade feita: página de privacidade e botão de apagar a conta passam limpo', () => {
  const arquivos = [LOGIN, { arquivo: 'src/telas/Privacidade.tsx', texto: '<h1>Política de privacidade</h1>' }, { arquivo: 'src/telas/Conta.tsx', texto: '<button>Apagar a minha conta</button>' }]
  assert.deepEqual(capacidadesSemProva({ tarefas: TAREFA, arquivos }), [])
})

test('sistema sem cadastro nem login (cardápio): só a página de privacidade é cobrada', () => {
  assert.deepEqual(capacidadesSemProva({ tarefas: TAREFA, arquivos: [{ arquivo: 'src/rotas.tsx', texto: "{ path: '/privacidade' }" }] }), [])
  assert.equal(capacidadesSemProva({ tarefas: TAREFA, arquivos: [{ arquivo: 'src/App.tsx', texto: 'x' }] }).length, 1)
})

test('etapa que não traz a tarefa das capacidades (ou obra sem a privacidade na lista) não é cobrada', () => {
  assert.deepEqual(capacidadesSemProva({ tarefas: '- [ ] Agenda do dia\nNotas:', arquivos: [LOGIN] }), [])
  assert.deepEqual(capacidadesSemProva({ tarefas: '- [ ] Capacidades: seguir as skills notificacoes (o que o dono escolheu)', arquivos: [LOGIN] }), [])
})

test('o resumo mostra a capacidade sem prova como achado médio, com o conserto', () => {
  const t = resumo({ capacidades: ['Privacidade (LGPD): falta a página de privacidade.'] })
  assert.match(t, /^qa-auto: 1 achado\./)
  assert.match(t, /- \[média\] capacidade sem prova — Privacidade \(LGPD\): falta a página de privacidade\./)
})

// Banco de amostra (06/12/2026): tabela nova sem registro de exemplo deixa a tela vazia no teste; a máquina avisa na etapa.
const { amostraSemRegistros } = require('../../.claude/hooks/qa-auto.cjs')
const DADOS_TS = "export const TABELAS: Record<string, Linha[]> = {\n  clientes: [{ id: 'c1', nome: 'João' }],\n  \"horarios\": [\n    { id: 'h1' },\n  ],\n  servicos: [],\n}\nexport const FUNCOES = {}\n"
const MIG = ['create table public.clientes (id uuid primary key);\ncreate table if not exists horarios (id uuid primary key);', 'create table public.servicos (id uuid primary key);\ncreate table public.avisos (id uuid primary key);\ncreate table auth_copia.x (id int);']

test('tabela do banco sem registro de exemplo (ou com a lista vazia) é apontada pelo nome', () => {
  assert.deepEqual(amostraSemRegistros({ migrations: MIG, dados: DADOS_TS }), ['avisos', 'servicos'])
})

test('obra sem banco de amostra (fundação antiga) ou sem tabela nenhuma não é cobrada', () => {
  assert.deepEqual(amostraSemRegistros({ migrations: MIG, dados: null }), [])
  assert.deepEqual(amostraSemRegistros({ migrations: [], dados: DADOS_TS }), [])
})

test('o resumo diz qual tabela ficou sem exemplo e o que fazer', () => {
  const t = resumo({ amostra: ['avisos'] })
  assert.match(t, /^qa-auto: 1 achado\./)
  assert.match(t, /- \[média\] amostra sem registros — tabela avisos: acrescente de 3 a 6 linhas de exemplo em src\/amostra\/dados\.ts/)
})
