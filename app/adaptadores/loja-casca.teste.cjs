'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { variaveisDoSistema, entradaDoSistema, usaEnderecoDoNavegador, arquivosDaCasca, gravarCasca } = require('./loja-casca.cjs')
const { conferirApp } = require('./loja-conferir.cjs')
const { pngDeTeste } = require('./loja-exemplo.util.cjs')

function obra(arquivos = {}) {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'casca-'))
  const base = {
    'src/main.tsx': "import './styles/tokens.css'\nimport './styles/base.css'\nimport { App } from './App'\n",
    'src/App.tsx': 'export function App() { return null }\n',
    'src/styles/tokens.css': ':root{}', 'src/styles/base.css': 'body{}',
    'src/lib/supabase.ts': 'const url = import.meta.env.VITE_SUPABASE_URL\nconst k = import.meta.env.VITE_SUPABASE_ANON_KEY\n',
  }
  for (const [rel, t] of Object.entries({ ...base, ...arquivos })) {
    if (t === null) continue
    fs.mkdirSync(path.dirname(path.join(raiz, rel)), { recursive: true }); fs.writeFileSync(path.join(raiz, rel), t)
  }
  return raiz
}
const PACOTE = 'br.com.barbeariadoze.app'

test('variáveis: acha os nomes VITE_ que o sistema lê, sem repetir e em ordem', () => {
  const raiz = obra({ 'src/x.tsx': 'const a = import.meta.env.VITE_ATLAS_API; const b = import.meta.env.VITE_SUPABASE_URL; import.meta.env.MODE' })
  assert.deepEqual(variaveisDoSistema(raiz), ['VITE_ATLAS_API', 'VITE_SUPABASE_ANON_KEY', 'VITE_SUPABASE_URL'])
})

test('entrada: lê do main.tsx a tela principal e os estilos; export default também serve', () => {
  assert.deepEqual(entradaDoSistema(obra()), { app: 'src/App', nomeado: 'App', estilos: ['src/styles/tokens.css', 'src/styles/base.css'] })
  const padrao = obra({ 'src/main.tsx': "import App from './App'\nimport './index.css'\n", 'src/App.tsx': 'export default function App() { return null }\n', 'src/index.css': 'a{}' })
  assert.deepEqual(entradaDoSistema(padrao), { app: 'src/App', nomeado: null, estilos: ['src/index.css'] })
})

test('entrada: sistema sem src/main ou sem a tela principal não dá para embutir', () => {
  assert.equal(entradaDoSistema(obra({ 'src/main.tsx': null })), null)
  assert.equal(entradaDoSistema(obra({ 'src/main.tsx': "import { Tela } from './Outra'\n" })), null)
})

test('endereço do navegador: avisa quando o sistema usa o roteador que só funciona em site', () => {
  assert.equal(usaEnderecoDoNavegador(obra()), false)
  assert.equal(usaEnderecoDoNavegador(obra({ 'src/rotas.tsx': "import { BrowserRouter } from 'react-router-dom'" })), true)
  assert.equal(usaEnderecoDoNavegador(obra({ 'src/rotas.tsx': 'const r = createBrowserRouter([])' })), true)
})

test('casca: versões travadas, tela embutida aponta para o MESMO código do sistema e as variáveis entram antes dele', () => {
  const a = arquivosDaCasca({ nome: 'Barbearia do Zé', pacote: PACOTE, entrada: entradaDoSistema(obra()), variaveis: ['VITE_SUPABASE_URL'] })
  const pkg = JSON.parse(a['package.json'])
  for (const v of Object.values({ ...pkg.dependencies, ...pkg.devDependencies })) assert.match(v, /^\d+\.\d+\.\d+$/)
  assert.ok(pkg.dependencies.expo && pkg.dependencies['react-dom'] && pkg.dependencies['react-native-web'])
  const tela = a['telas/Sistema.tsx'].split('\n')
  assert.equal(tela[0], "'use dom'")
  assert.equal(tela[1], "import './ambiente'")
  assert.ok(tela.includes("import '../../../src/styles/tokens.css'"))
  assert.ok(tela.includes("import { App as Sistema } from '../../../src/App'"))
  assert.match(a['telas/ambiente.ts'], /VITE_SUPABASE_URL: process\.env\.EXPO_PUBLIC_VITE_SUPABASE_URL/)
  assert.match(a['metro.config.js'], /watchFolders/)
})

test('casca: o nome longo é cortado em 30 letras e nenhum arquivo leva chave', () => {
  const a = arquivosDaCasca({ nome: 'Barbearia do Zé e Filhos Sociedade Limitada', pacote: PACOTE, entrada: entradaDoSistema(obra()), variaveis: [] })
  assert.ok(JSON.parse(a['app.json']).expo.name.length <= 30)
  assert.doesNotMatch(Object.values(a).join('\n'), /eyJ|sk_live|service_role/)
})

test('gravar: com ícone, textos e privacidade da linha, a casca passa na conferência antes da montagem', () => {
  const raiz = obra({ 'src/paginas/Privacidade.tsx': 'export const rota = "/privacidade"' })
  const r = gravarCasca(raiz, { nome: 'Barbearia do Zé', pacote: PACOTE })
  assert.equal(r.gravada, true)
  const app = path.join(raiz, 'apps', 'mobile')
  fs.mkdirSync(path.join(app, 'assets'), { recursive: true }); fs.mkdirSync(path.join(app, 'store'), { recursive: true })
  fs.writeFileSync(path.join(app, 'assets', 'icon.png'), pngDeTeste(1024, 1024))
  fs.writeFileSync(path.join(app, 'store', 'textos.md'), '# Textos\n')
  assert.deepEqual(conferirApp(app, { pacote: PACOTE, raizObra: raiz }).bloqueia, [])
})

test('gravar: de novo, atualiza só o que é do Atlas e preserva o que a linha mexeu (versão, ícone)', () => {
  const raiz = obra()
  gravarCasca(raiz, { nome: 'Zé', pacote: PACOTE })
  const app = path.join(raiz, 'apps', 'mobile')
  const j = JSON.parse(fs.readFileSync(path.join(app, 'app.json'), 'utf8')); j.expo.version = '1.2.0'
  fs.writeFileSync(path.join(app, 'app.json'), JSON.stringify(j))
  fs.writeFileSync(path.join(raiz, 'src', 'novo.ts'), 'import.meta.env.VITE_NOVA')
  assert.equal(gravarCasca(raiz, { nome: 'Zé', pacote: PACOTE }).gravada, true)
  assert.equal(JSON.parse(fs.readFileSync(path.join(app, 'app.json'), 'utf8')).expo.version, '1.2.0')
  assert.match(fs.readFileSync(path.join(app, 'telas', 'ambiente.ts'), 'utf8'), /VITE_NOVA/)
})

test('gravar: obra que já tem um app feito de outro jeito não é tocada', () => {
  const raiz = obra({ 'apps/mobile/app.json': '{"expo":{"name":"antigo"}}' })
  assert.deepEqual(gravarCasca(raiz, { nome: 'Zé', pacote: PACOTE }), { gravada: false, motivo: 'ja-tem-app' })
  assert.equal(fs.existsSync(path.join(raiz, 'apps', 'mobile', 'telas')), false)
})

test('gravar: sistema que não dá para embutir devolve o motivo e não grava nada', () => {
  const raiz = obra({ 'src/main.tsx': null })
  assert.deepEqual(gravarCasca(raiz, { nome: 'Zé', pacote: PACOTE }), { gravada: false, motivo: 'sem-entrada' })
  assert.equal(fs.existsSync(path.join(raiz, 'apps')), false)
})

test('gravar: link simbólico no caminho do app não é seguido', () => {
  const raiz = obra(); const fora = fs.mkdtempSync(path.join(os.tmpdir(), 'fora-'))
  fs.symlinkSync(fora, path.join(raiz, 'apps'))
  assert.equal(gravarCasca(raiz, { nome: 'Zé', pacote: PACOTE }).gravada, false)
  assert.deepEqual(fs.readdirSync(fora), [])
})
