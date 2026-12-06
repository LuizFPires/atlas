'use strict'
// Fundação pronta da obra (Luiz, 06/12/2026, revisão do agente implementador: aprovou os 4 itens às 04h56).
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { arquivosDaFundacao, gravarFundacao, VERSAO_DA_FUNDACAO } = require('./fundacao.cjs')
const { avaliarCabecalhos, procurarSegredos } = require('./seguranca-auto.cjs')
const { economizarWorkflow } = require('./ci-economia.cjs')
const { montarDesignSystem, variaveisCss } = require('./design-system.cjs')

const ESTILO = { nome: 'Couro', de: 'Quente', fundo: '#FBF7F2', topo: '#2B211B', topoTxt: '#FBF7F2', destaque: '#A35A18', destTxt: '#FFFFFF', linha: '#D9CFC4', raio: '10px', fonte: "'Fraunces', Georgia, serif" }
const DS = montarDesignSystem(ESTILO)
const arqs = () => arquivosDaFundacao({ nome: 'Loja da Ju', designSystem: DS })

test('a fundação traz o que toda obra precisa antes da primeira tela, e nada do negócio do cliente', () => {
  const a = arqs()
  assert.deepEqual(Object.keys(a).sort(), ['.env.example', '.github/workflows/ci.yml', '.gitignore', 'index.html', 'package.json', 'src/App.test.tsx', 'src/App.tsx', 'src/amostra/dados.ts', 'src/lib/amostra.ts', 'src/lib/supabase.ts', 'src/main.tsx', 'src/styles/base.css', 'src/styles/tokens.css', 'src/teste-preparo.ts', 'src/vite-env.d.ts', 'tsconfig.json', 'vercel.json', 'vite.config.ts'].sort())
  for (const [nome, texto] of Object.entries(a)) { assert.equal(typeof texto, 'string', nome); assert.ok(texto.length > 0 && texto.endsWith('\n'), nome) }
  assert.ok(!Object.keys(a).some((n) => n.startsWith('supabase/') || n.includes('migrations')), 'tabela é do projeto da obra')
})

test('package.json: scripts que a linha e o Colocar no ar usam, e versões fixas (sem ^, ~, * nem latest)', () => {
  const p = JSON.parse(arqs()['package.json'])
  assert.equal(p.private, true)
  assert.equal(p.type, 'module')
  for (const s of ['dev', 'build', 'test', 'typecheck']) assert.equal(typeof p.scripts[s], 'string', s)
  assert.match(p.scripts.build, /vite build/)
  assert.match(p.scripts.test, /vitest run/)
  const todas = { ...p.dependencies, ...p.devDependencies }
  for (const k of ['react', 'react-dom', '@supabase/supabase-js', 'vite', 'typescript', 'vitest', '@vitejs/plugin-react', 'jsdom', '@testing-library/react']) assert.ok(todas[k], k)
  for (const [k, v] of Object.entries(todas)) assert.match(v, /^\d+\.\d+\.\d+$/, `${k}: ${v}`)
  assert.equal(p.name, 'loja-da-ju')
})

test('nome da obra esquisito vira um nome de pacote válido (sem quebrar o package.json)', () => {
  for (const [nome, esperado] of [['Açaí & Cia — "nº 1"', 'acai-cia-n-1'], ['   ', 'obra'], ['../..//etc', 'etc'], ['x'.repeat(300), 'x'.repeat(60)]]) {
    assert.equal(JSON.parse(arquivosDaFundacao({ nome, designSystem: DS })['package.json']).name, esperado)
  }
})

test('as proteções do navegador já vêm no vercel.json (as mesmas que a conferência de segurança cobra)', () => {
  const v = JSON.parse(arqs()['vercel.json'])
  const regra = v.headers.find((h) => h.source === '/(.*)')
  const cab = Object.fromEntries(regra.headers.map((h) => [h.key, h.value]))
  assert.deepEqual(avaliarCabecalhos(cab), [])
  assert.match(cab['Content-Security-Policy'], /connect-src 'self' https:\/\/\*\.supabase\.co wss:\/\/\*\.supabase\.co/)
  assert.match(cab['Content-Security-Policy'], /frame-ancestors 'none'/)
  assert.equal(v.framework, 'vite')
  assert.ok(v.rewrites.some((r) => r.destination === '/index.html'), 'endereços do sistema abrem a mesma página')
})

test('as cores do estilo escolhido já estão nas variáveis; sem design system, entram variáveis neutras que dão para ler', () => {
  const css = arqs()['src/styles/tokens.css']
  for (const [k, v] of Object.entries(variaveisCss(ESTILO))) assert.ok(css.includes(`${k}: ${v};`), k)
  const neutro = arquivosDaFundacao({ nome: 'x', designSystem: '' })['src/styles/tokens.css']
  assert.match(neutro, /--cor-fundo: #[0-9A-F]{6};/)
  assert.match(neutro, /--toque-minimo: 44px;/)
  const hostil = arquivosDaFundacao({ nome: 'x', designSystem: '```css\n:root {\n  --cor-fundo: red; } body { background: url(http://mal) }\n  --x: 1;\n}\n```' })['src/styles/tokens.css']
  assert.ok(!hostil.includes('http://mal'), 'só entram linhas de variável bem formadas')
  assert.match(arqs()['src/styles/base.css'], /var\(--cor-fundo\)/)
})

test('a ligação com o banco usa só a chave pública, pelas variáveis que o Colocar no ar grava', () => {
  const a = arqs()
  assert.match(a['src/lib/supabase.ts'], /import\.meta\.env\.VITE_SUPABASE_URL/)
  assert.match(a['src/lib/supabase.ts'], /import\.meta\.env\.VITE_SUPABASE_ANON_KEY/)
  assert.ok(!/service_role|SERVICE_ROLE/.test(Object.values(a).join('\n')))
  assert.deepEqual(a['.env.example'].split('\n').filter((l) => l && !l.startsWith('#')), ['VITE_SUPABASE_URL=', 'VITE_SUPABASE_ANON_KEY='])
  assert.deepEqual(procurarSegredos(Object.entries(a).map(([arquivo, conteudo]) => ({ arquivo, conteudo }))), [])
})

test('o que nunca vai para o GitHub: segredos, a planilha do cliente e as pastas do Atlas', () => {
  const g = arqs()['.gitignore'].split('\n')
  for (const l of ['node_modules/', 'dist/', '.env', '.env.*', '!.env.example', 'planilha/', '.atlas/', '.vercel/']) assert.ok(g.includes(l), l)
})

test('a conferência automática já vem na forma econômica (o ajuste de minutos do Atlas não precisa mexer)', () => {
  const ci = arqs()['.github/workflows/ci.yml']
  assert.equal(economizarWorkflow(ci), ci)
  for (const re of [/pull_request:/, /branches: \[main, master\]/, /cancel-in-progress: true/, /npm ci/, /npm run typecheck/, /npm test/, /npm run build/, /permissions:\n  contents: read/]) assert.match(ci, re)
  assert.ok(!/secrets\./.test(ci), 'a conferência não usa segredo nenhum')
})

test('gravar: só em obra nova (sem package.json), nunca por cima de arquivo que já existe, e deixa o registro', () => {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'fund-'))
  fs.writeFileSync(path.join(cwd, 'design-system.md'), DS)
  fs.writeFileSync(path.join(cwd, '.gitignore'), 'meu\n')
  const r = gravarFundacao(cwd, { nome: 'Loja da Ju' })
  assert.equal(r.gravada, true)
  assert.equal(fs.readFileSync(path.join(cwd, '.gitignore'), 'utf8'), 'meu\n')
  assert.ok(!r.arquivos.includes('.gitignore'))
  assert.ok(fs.existsSync(path.join(cwd, 'src', 'main.tsx')))
  assert.ok(fs.readFileSync(path.join(cwd, 'src', 'styles', 'tokens.css'), 'utf8').includes('--cor-destaque: #A35A18;'))
  const reg = JSON.parse(fs.readFileSync(path.join(cwd, '.atlas', 'fundacao.json'), 'utf8'))
  assert.deepEqual({ versao: reg.versao, conferida: reg.conferida }, { versao: VERSAO_DA_FUNDACAO, conferida: false })
  assert.deepEqual(reg.arquivos, r.arquivos)
  // segunda vez, ou obra que já tem sistema: não mexe em nada
  assert.deepEqual(gravarFundacao(cwd, { nome: 'Loja da Ju' }), { gravada: false, motivo: 'ja-tem-sistema', arquivos: [] })
  const outra = fs.mkdtempSync(path.join(os.tmpdir(), 'fund-'))
  fs.mkdirSync(path.join(outra, 'apps', 'mobile'), { recursive: true })
  assert.equal(gravarFundacao(outra, { nome: 'x' }).motivo, 'ja-tem-sistema')
})

test('gravar: link simbólico no caminho ou falha no meio desfaz o que gravou (a obra segue do jeito de antes)', () => {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'fund-'))
  const fora = fs.mkdtempSync(path.join(os.tmpdir(), 'fora-'))
  fs.symlinkSync(fora, path.join(cwd, 'src'))
  const r = gravarFundacao(cwd, { nome: 'x' })
  assert.equal(r.gravada, false)
  assert.equal(r.motivo, 'nao-gravou')
  assert.deepEqual(fs.readdirSync(fora), [], 'nada foi escrito fora da obra')
  assert.ok(!fs.existsSync(path.join(cwd, 'package.json')), 'o que tinha sido gravado foi desfeito')
  assert.ok(!fs.existsSync(path.join(cwd, '.atlas', 'fundacao.json')))
})

// Banco de amostra (Luiz, 06/12/2026, 16h29: "Sim" ao caminho A): as telas com login abrem no teste antes de existir o banco de verdade.
test('a fundação leva o banco de amostra: só liga com VITE_ATLAS_AMOSTRA=1 e começa sem nenhum registro (nada do cliente)', () => {
  const a = arqs()
  assert.match(a['src/lib/supabase.ts'], /import\.meta\.env\.VITE_ATLAS_AMOSTRA === '1'/)
  assert.match(a['src/lib/supabase.ts'], /criarBancoDeAmostra\(\{ tabelas: TABELAS, funcoes: FUNCOES \}\)/)
  assert.match(a['src/lib/amostra.ts'], /export function criarBancoDeAmostra/)
  assert.match(a['src/amostra/dados.ts'], /export const TABELAS: Record<string, Linha\[\]> = \{\}/)
  assert.match(a['src/vite-env.d.ts'], /VITE_ATLAS_AMOSTRA/)
  assert.doesNotMatch(a['.env.example'], /AMOSTRA/, 'a amostra nunca é uma configuração do sistema no ar')
  assert.doesNotMatch(a['vercel.json'] + a['package.json'] + a['.github/workflows/ci.yml'], /AMOSTRA/)
})
