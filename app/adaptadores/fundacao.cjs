// Fundação pronta da obra (Luiz, 06/12/2026, revisão do agente implementador).
// Antes: em toda obra a turma da primeira etapa (IA) montava a base do zero, cada vez de um jeito, gastando a cota do cliente.
// Agora: o Atlas grava a base por código, sem IA, igual em toda obra: o sistema já abre, já liga no banco só com a chave pública,
// já tem as cores do estilo escolhido, as proteções do navegador, os testes e a conferência automática.
// Só para obra NOVA de sistema na internet com banco (o que o Atlas publica). Nunca escreve por cima de arquivo que existe.
// Instalar as peças e conferir (monta? testa?) é o primeiro passo da linha (skill construir, "Fundação da obra").
// Os textos ficam AQUI (e não numa pasta de arquivos) para irem junto com o app em qualquer empacotamento.
'use strict'
const fs = require('node:fs')
const path = require('node:path')
const designSystem = require('./design-system.cjs')

/** Muda quando as peças ou os arquivos da fundação mudam (fica no registro da obra). */
const VERSAO_DA_FUNDACAO = 2 // 2 (06/12/2026): banco de amostra para conferir as telas antes de existir o banco de verdade

// Versões fixas: as mesmas que o próprio Atlas usa e testa todo dia (mais a ligação com o Supabase).
const PECAS = {
  dependencies: { '@supabase/supabase-js': '2.120.0', react: '19.3.1', 'react-dom': '19.3.1' },
  devDependencies: {
    '@testing-library/jest-dom': '7.0.1', '@testing-library/react': '16.3.3', '@testing-library/user-event': '14.6.12',
    '@types/react': '19.3.0', '@types/react-dom': '19.3.0', '@vitejs/plugin-react': '6.3.0', jsdom: '31.0.1', typescript: '6.0.3', vite: '8.3.8', vitest: '5.1.2',
  },
}

/** Nome da obra → nome de pacote válido (letras minúsculas, números e hífen). */
function nomeDePacote(nome) {
  const n = String(nome ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60).replace(/-+$/g, '')
  return n || 'obra'
}
const html = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))

const NEUTRO = { fundo: '#FFFFFF', topo: '#1A1A1A', topoTxt: '#FFFFFF', destaque: '#1F5FBF', destTxt: '#FFFFFF', linha: '#D9D9D9', raio: '10px', fonte: 'system-ui, sans-serif' }
/** As variáveis CSS da obra: as do design-system.md (só linhas `--nome: valor;` bem formadas) ou, sem ele, as neutras. */
function tokensCss(md) {
  const bloco = /```css\s*\n:root \{\n([\s\S]*?)\n\}\s*\n```/.exec(String(md || ''))
  const linhas = bloco ? bloco[1].split('\n').map((l) => /^\s*(--[a-z0-9-]{1,40}):\s*([#0-9A-Za-z ,.'"()%-]{1,120});\s*$/.exec(l)).filter((m) => m && !/url\s*\(|expression|javascript/i.test(m[2])) : []
  const pares = linhas.length >= 10 ? linhas.map((m) => [m[1], m[2].trim()]) : Object.entries(designSystem.variaveisCss(NEUTRO))
  return ['/* Variáveis do visual da obra (vêm do design-system.md). Use sempre var(--nome); nunca cor, letra ou espaço solto. */', ':root {', ...pares.map(([k, v]) => `  ${k}: ${v};`), '}', ''].join('\n')
}

const CSP = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; font-src 'self' data:; connect-src 'self' https://*.supabase.co wss://*.supabase.co; frame-ancestors 'none'; base-uri 'self'; form-action 'self'"

/** Os arquivos da fundação: { caminho: texto }. Nada aqui é do negócio do cliente. */
function arquivosDaFundacao({ nome, designSystem: md } = {}) {
  const titulo = html(String(nome ?? '').replace(/\s+/g, ' ').trim().slice(0, 80) || 'Sistema')
  const json = (o) => JSON.stringify(o, null, 2) + '\n'
  return {
    'package.json': json({
      name: nomeDePacote(nome), private: true, version: '0.1.0', type: 'module',
      scripts: { dev: 'vite', build: 'tsc --noEmit && vite build', preview: 'vite preview', test: 'vitest run', typecheck: 'tsc --noEmit' },
      dependencies: PECAS.dependencies, devDependencies: PECAS.devDependencies,
    }),
    'tsconfig.json': json({
      compilerOptions: { target: 'ES2022', lib: ['ES2022', 'DOM', 'DOM.Iterable'], module: 'ESNext', moduleResolution: 'bundler', jsx: 'react-jsx', strict: true, noUnusedLocals: true, noUnusedParameters: true, noEmit: true, skipLibCheck: true, isolatedModules: true, allowImportingTsExtensions: true, types: ['vite/client', 'vitest/globals', '@testing-library/jest-dom'] },
      include: ['src', 'vite.config.ts'],
    }),
    'vite.config.ts': [
      "/// <reference types=\"vitest/config\" />",
      "import { defineConfig } from 'vite'",
      "import react from '@vitejs/plugin-react'",
      '',
      'export default defineConfig({',
      '  plugins: [react()],',
      "  test: { environment: 'jsdom', globals: true, setupFiles: ['./src/teste-preparo.ts'] },",
      '})',
      '',
    ].join('\n'),
    'index.html': ['<!doctype html>', '<html lang="pt-BR">', '  <head>', '    <meta charset="UTF-8" />', '    <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />', `    <title>${titulo}</title>`, '  </head>', '  <body>', '    <div id="root"></div>', '    <script type="module" src="/src/main.tsx"></script>', '  </body>', '</html>', ''].join('\n'),
    'vercel.json': json({
      $schema: 'https://openapi.vercel.sh/vercel.json', framework: 'vite',
      rewrites: [{ source: '/((?!assets/).*)', destination: '/index.html' }],
      headers: [{ source: '/(.*)', headers: [
        { key: 'Content-Security-Policy', value: CSP },
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' },
        { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
      ] }],
    }),
    '.env.example': ['# Configurações do sistema: só os NOMES, sem valor. O "Colocar no ar" do Atlas grava os valores na hospedagem.', 'VITE_SUPABASE_URL=', 'VITE_SUPABASE_ANON_KEY=', ''].join('\n'),
    '.gitignore': ['node_modules/', 'dist/', 'coverage/', '.env', '.env.*', '!.env.example', 'planilha/', '.atlas/', '.vercel/', '*.log', '.DS_Store', ''].join('\n'),
    '.github/workflows/ci.yml': [
      'name: CI',
      'on:',
      '  push:',
      '    branches: [main, master]',
      '  pull_request:',
      'concurrency:',
      '  group: ${{ github.workflow }}-${{ github.ref }}',
      '  cancel-in-progress: true',
      'permissions:',
      '  contents: read',
      'jobs:',
      '  conferir:',
      '    runs-on: ubuntu-latest',
      '    timeout-minutes: 10',
      '    steps:',
      '      - uses: actions/checkout@v4',
      '      - uses: actions/setup-node@v4',
      '        with:',
      '          node-version: 22',
      '          cache: npm',
      '      - run: npm ci',
      '      - run: npm run typecheck',
      '      - run: npm test',
      '      - run: npm run build',
      '',
    ].join('\n'),
    'src/vite-env.d.ts': ['/// <reference types="vite/client" />', '', 'interface ImportMetaEnv {', '  readonly VITE_SUPABASE_URL?: string', '  readonly VITE_SUPABASE_ANON_KEY?: string', '  readonly VITE_ATLAS_AMOSTRA?: string', '}', ''].join('\n'),
    'src/teste-preparo.ts': ["import '@testing-library/jest-dom/vitest'", ''].join('\n'),
    'src/main.tsx': ["import { StrictMode } from 'react'", "import { createRoot } from 'react-dom/client'", "import './styles/tokens.css'", "import './styles/base.css'", "import { App } from './App'", '', "createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)", ''].join('\n'),
    'src/App.tsx': [
      '// Ponto de partida da obra (fundação do Atlas). A primeira etapa troca este conteúdo pelas telas do protótipo aprovado.',
      'export function App() {',
      '  return (',
      '    <main className="base">',
      `      <h1>${titulo}</h1>`,
      '      <p>A fundação está pronta. As telas chegam na primeira etapa da obra.</p>',
      '    </main>',
      '  )',
      '}',
      '',
    ].join('\n'),
    'src/App.test.tsx': [
      "import { render, screen } from '@testing-library/react'",
      "import { App } from './App'",
      '',
      '// Teste de exemplo da fundação: mostra que os testes estão ligados. A primeira etapa troca por testes das telas de verdade.',
      "test('o sistema abre', () => {",
      '  render(<App />)',
      "  expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument()",
      '})',
      '',
    ].join('\n'),
    'src/lib/supabase.ts': [
      "import { createClient, type SupabaseClient } from '@supabase/supabase-js'",
      "import { criarBancoDeAmostra } from './amostra'",
      "import { FUNCOES, TABELAS } from '../amostra/dados'",
      '',
      '// Ligação com o banco, só com a chave PÚBLICA. Chave secreta nunca entra em código que roda no navegador.',
      '// Sem as configurações (ex.: nos testes), `supabase` fica null: quem usa confere antes.',
      'const url = import.meta.env.VITE_SUPABASE_URL',
      'const chave = import.meta.env.VITE_SUPABASE_ANON_KEY',
      '',
      '// Banco de amostra: só quando o Atlas monta o sistema para conferir as telas antes de existir o banco de verdade',
      '// (VITE_ATLAS_AMOSTRA=1). No sistema de verdade essa configuração não existe e a amostra nem entra no pacote.',
      '// Use sempre `supabase` daqui; nunca importe a amostra em outro arquivo do sistema.',
      "const amostra = import.meta.env.VITE_ATLAS_AMOSTRA === '1'",
      '',
      'export const supabase: SupabaseClient | null = amostra',
      '  ? (criarBancoDeAmostra({ tabelas: TABELAS, funcoes: FUNCOES }) as unknown as SupabaseClient)',
      '  : url && chave ? createClient(url, chave) : null',
      '',
    ].join('\n'),
    'src/lib/amostra.ts': fs.readFileSync(path.join(__dirname, 'fundacao-pecas', 'amostra.ts'), 'utf8'),
    'src/amostra/dados.ts': [
      '// REGISTROS DE EXEMPLO (amostra). Servem só para o Atlas abrir e conferir as telas antes de existir o banco de verdade.',
      '// Nunca vão para o sistema no ar e nunca são dados de gente de verdade: invente nomes, telefones e valores.',
      '//',
      '// TABELAS: para cada tabela do projeto da obra, de 3 a 6 linhas, com os MESMOS nomes de tabela e de campo do projeto.md e das',
      '// migrations (inclua casos que a tela mostra diferente: um feito e um pendente, um atrasado, um vazio).',
      '// Quem entra pela amostra tem o id "amostra-<papel>" (ex.: "amostra-dono"): use esse id nas linhas que são "da pessoa".',
      '// FUNCOES: versão simples de cada função do servidor que a tela chama (rpc ou functions.invoke), devolvendo o mesmo formato.',
      'type Linha = Record<string, unknown>',
      '',
      'export const TABELAS: Record<string, Linha[]> = {}',
      '',
      'export const FUNCOES: Record<string, (args: any, quem: { id: string; papel: string; email: string } | null) => unknown> = {}',
      '',
    ].join('\n'),
    'src/styles/tokens.css': tokensCss(md),
    'src/styles/base.css': [
      '/* Base do visual: tudo sai das variáveis de tokens.css. */',
      '*, *::before, *::after { box-sizing: border-box; }',
      'html, body, #root { height: 100%; }',
      'body { margin: 0; background: var(--cor-fundo); color: var(--cor-texto); font-family: var(--fonte); font-size: var(--letra-3); line-height: 1.5; -webkit-text-size-adjust: 100%; }',
      'h1, h2, h3 { line-height: 1.2; margin: 0 0 var(--espaco-3); }',
      'button, input, select, textarea { font: inherit; }',
      'button, [role="button"], input, select { min-height: var(--toque-minimo); }',
      ':focus-visible { outline: 2px solid var(--cor-destaque); outline-offset: 2px; }',
      '.base { max-width: 720px; margin: 0 auto; padding: var(--espaco-5) var(--espaco-4); padding-bottom: calc(var(--espaco-5) + env(safe-area-inset-bottom)); }',
      '',
    ].join('\n'),
  }
}

// Sinal interno (nunca sai deste arquivo): há link simbólico ou arquivo onde devia haver pasta.
const SUSPEITO = Symbol('caminho-suspeito')
const ehPastaDeVerdade = (p) => { try { const s = fs.lstatSync(p); return s.isDirectory() && !s.isSymbolicLink() } catch { return false } }

/**
 * Grava a fundação na pasta da obra. { gravada, motivo?, arquivos }.
 * Não grava (e não mexe em nada) se a obra já tem sistema: package.json, index.html, src/ ou apps/. Arquivo que já existe fica como
 * está. Falhou no meio (disco, link simbólico no caminho): desfaz o que gravou e a obra segue do jeito de antes.
 */
function gravarFundacao(cwd, { nome } = {}) {
  if (fs.existsSync(path.join(cwd, 'package.json')) || fs.existsSync(path.join(cwd, 'index.html')) || ehPastaDeVerdade(path.join(cwd, 'src')) || ehPastaDeVerdade(path.join(cwd, 'apps'))) return { gravada: false, motivo: 'ja-tem-sistema', arquivos: [] }
  let md = ''
  for (const rel of ['design-system.md', path.join('docs', 'design-system.md')]) {
    try { const a = path.join(cwd, rel); const s = fs.lstatSync(a); if (s.isFile() && !s.isSymbolicLink() && s.size <= 200_000) { md = fs.readFileSync(a, 'utf8'); break } } catch { /* sem esse arquivo */ }
  }
  const feitos = []
  const pastas = []
  const registro = path.join(cwd, '.atlas', 'fundacao.json')
  try {
    for (const [rel, texto] of Object.entries(arquivosDaFundacao({ nome, designSystem: md }))) {
      const partes = rel.split('/')
      let dir = cwd
      for (const p of partes.slice(0, -1)) {
        dir = path.join(dir, p)
        let s = null
        try { s = fs.lstatSync(dir) } catch { s = null }
        if (s && (!s.isDirectory() || s.isSymbolicLink())) throw SUSPEITO
        if (!s) { fs.mkdirSync(dir); pastas.push(dir) }
      }
      try { fs.writeFileSync(path.join(cwd, ...partes), texto, { flag: 'wx' }); feitos.push(rel) } catch (e) { if (!e || e.code !== 'EEXIST') throw e }
    }
    const atlas = path.join(cwd, '.atlas')
    if (!ehPastaDeVerdade(atlas)) { if (fs.existsSync(atlas)) throw SUSPEITO; fs.mkdirSync(atlas); pastas.push(atlas) }
    fs.writeFileSync(registro, JSON.stringify({ versao: VERSAO_DA_FUNDACAO, conferida: false, arquivos: feitos }, null, 2) + '\n', { flag: 'wx' })
    return { gravada: true, arquivos: feitos }
  } catch {
    try { fs.unlinkSync(registro) } catch { /* não chegou a gravar */ }
    for (const rel of feitos.reverse()) { try { fs.unlinkSync(path.join(cwd, ...rel.split('/'))) } catch { /* melhor esforço */ } }
    for (const d of pastas.reverse()) { try { fs.rmdirSync(d) } catch { /* não vazia ou já saiu */ } }
    return { gravada: false, motivo: 'nao-gravou', arquivos: [] }
  }
}

module.exports = { VERSAO_DA_FUNDACAO, arquivosDaFundacao, gravarFundacao, nomeDePacote, tokensCss }
