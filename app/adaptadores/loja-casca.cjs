// A CASCA DO APP (06/12/2026, Luiz: "vamos trazer o melhor para a aplicação do usuário"). O jeito novo de colocar o sistema nas lojas:
// um app de verdade (Expo) que mostra as MESMAS telas do sistema, embutidas e empacotadas dentro do app (componente 'use dom'), em vez
// de a linha reescrever tudo em outra tecnologia. Um código só: mudou o sistema, mudou o app. Tudo aqui é regra fixa, gravada por
// código; para a linha sobram o ícone, os textos da loja, a página de privacidade e o que só julgamento resolve.
// NÃO CONFERIDO num aparelho nem na revisão da Apple: por isso só entra com a chave ligada (ver lojas.cjs, telasEmbutidas).
'use strict'
const fs = require('node:fs')
const path = require('node:path')

const VERSAO_DA_CASCA = 1
// Versões travadas (as que empacotaram a fundação para iPhone e Android na prova de 06/12/2026). Sem ^ nem ~: instala igual sempre.
const PECAS = { expo: '58.1.1', 'expo-status-bar': '58.0.5', '@expo/metro-runtime': '58.0.18', react: '19.3.0', 'react-dom': '19.3.0', 'react-native': '0.88.1', 'react-native-web': '0.21.4' }
const PECAS_DEV = { '@types/react': '19.3.3', typescript: '6.0.3' }
// Arquivos que são do Atlas (regravados a cada vez) e os que a linha pode mexer depois (gravados só se faltarem).
const DO_ATLAS = ['package.json', 'metro.config.js', 'index.ts', 'App.tsx', 'tsconfig.json', 'telas/Sistema.tsx', 'telas/ambiente.ts']
const MARCA = '.atlas-casca.json'

const ehArquivo = (p) => { try { const s = fs.lstatSync(p); return s.isFile() && !s.isSymbolicLink() } catch { return false } }
const ehPasta = (p) => { try { const s = fs.lstatSync(p); return s.isDirectory() && !s.isSymbolicLink() } catch { return false } }

/** Todo o código do sistema (src/), sem seguir link simbólico e com teto, para as leituras abaixo. */
function codigoDoSistema(raizObra) {
  const saida = []
  const andar = (dir, nivel) => {
    if (nivel > 8 || saida.length >= 3000) return
    let itens = []
    try { itens = fs.readdirSync(dir, { withFileTypes: true }) } catch { return }
    for (const d of itens) {
      const p = path.join(dir, d.name)
      if (d.isSymbolicLink()) continue
      if (d.isDirectory()) { if (d.name !== 'node_modules') andar(p, nivel + 1); continue }
      if (!/\.(tsx?|jsx?)$/.test(d.name) || /\.(test|spec)\./.test(d.name)) continue
      try { if (fs.statSync(p).size <= 400_000) saida.push(fs.readFileSync(p, 'utf8')) } catch { /* ilegível: pula */ }
    }
  }
  andar(path.join(raizObra, 'src'), 0)
  return saida
}

/** Os nomes VITE_ que o sistema lê. Dentro do app eles não existem sozinhos: a casca entrega (telas/ambiente.ts). */
function variaveisDoSistema(raizObra) {
  const nomes = new Set()
  for (const t of codigoDoSistema(raizObra)) for (const m of t.matchAll(/import\.meta\.env\.(VITE_[A-Z0-9_]{1,60})\b/g)) nomes.add(m[1])
  return [...nomes].sort()
}

/** O sistema usa o roteador que depende do endereço do navegador? Dentro do app não há endereço: a linha troca (ver PEDIDO em lojas). */
function usaEnderecoDoNavegador(raizObra) {
  return codigoDoSistema(raizObra).some((t) => /\bBrowserRouter\b|\bcreateBrowserRouter\b/.test(t))
}

/** Por onde o sistema começa: a tela principal e os estilos que o src/main importa. null = não dá para embutir por regra fixa. */
function entradaDoSistema(raizObra) {
  const main = ['main.tsx', 'main.jsx', 'main.ts', 'main.js'].map((n) => path.join(raizObra, 'src', n)).find(ehArquivo)
  if (!main) return null
  let texto = ''
  try { texto = fs.readFileSync(main, 'utf8') } catch { return null }
  const m = /import\s+(?:\{\s*(App)\s*\}|(App))\s+from\s+['"]\.\/App(?:\.[jt]sx?)?['"]/.exec(texto)
  if (!m || !['App.tsx', 'App.jsx', 'App.ts', 'App.js'].some((n) => ehArquivo(path.join(raizObra, 'src', n)))) return null
  const estilos = []
  for (const e of texto.matchAll(/^\s*import\s+['"]\.\/([A-Za-z0-9_./-]{1,120}\.css)['"]/gm)) {
    if (!e[1].includes('..') && ehArquivo(path.join(raizObra, 'src', ...e[1].split('/')))) estilos.push(`src/${e[1]}`)
  }
  return { app: 'src/App', nomeado: m[1] ? 'App' : null, estilos }
}

const nomeDaLoja = (nome) => (String(nome || '').replace(/[\r\n"\\]/g, ' ').trim().slice(0, 30).trim() || 'Meu app')
const slugDe = (pacote) => (String(pacote).split('.')[2] || 'app').replace(/[^a-z0-9]/g, '').slice(0, 40) || 'app'

/** Os arquivos da casca (caminho dentro de apps/mobile → texto). Sem chave nenhuma: os valores entram só na montagem. */
function arquivosDaCasca({ nome, pacote, entrada, variaveis = [] }) {
  const sobe = '../../../'
  const j = (o) => JSON.stringify(o, null, 2) + '\n'
  return {
    'package.json': j({ name: 'mobile', version: '1.0.0', private: true, main: 'index.ts', scripts: { start: 'expo start', 'eas-build-post-install': 'cd ../.. && npm ci --omit=dev' }, dependencies: PECAS, devDependencies: PECAS_DEV }),
    'app.json': j({ expo: { name: nomeDaLoja(nome), slug: slugDe(pacote), version: '1.0.0', orientation: 'portrait', icon: './assets/icon.png', userInterfaceStyle: 'automatic', ios: { bundleIdentifier: pacote, supportsTablet: false, config: { usesNonExemptEncryption: false } }, android: { package: pacote } } }),
    'eas.json': j({ cli: { appVersionSource: 'remote' }, build: { preview: { distribution: 'internal' }, production: { autoIncrement: true } }, submit: { production: {} } }),
    'tsconfig.json': j({ extends: 'expo/tsconfig.base', compilerOptions: { strict: true } }),
    'metro.config.js': [
      '// Gravado pelo Atlas. Deixa o app enxergar o código do sistema (a pasta da obra), que é o MESMO das telas do site.',
      "const { getDefaultConfig } = require('expo/metro-config')",
      "const path = require('path')",
      "const raiz = path.resolve(__dirname, '../..')",
      'const config = getDefaultConfig(__dirname)',
      'config.watchFolders = [raiz]',
      "config.resolver.nodeModulesPaths = [path.resolve(__dirname, 'node_modules'), path.resolve(raiz, 'node_modules')]",
      '// Uma cópia só do React: o sistema e o app precisam usar a MESMA, senão a tela abre em branco.',
      "const UNICOS = ['react', 'react-dom']",
      "const daqui = path.join(__dirname, 'index.ts')",
      'config.resolver.resolveRequest = (contexto, nome, plataforma) => {',
      "  const unico = UNICOS.some((u) => nome === u || nome.startsWith(u + '/'))",
      '  return contexto.resolveRequest(unico ? { ...contexto, originModulePath: daqui } : contexto, nome, plataforma)',
      '}',
      'module.exports = config', '',
    ].join('\n'),
    'index.ts': ["import { registerRootComponent } from 'expo'", "import App from './App'", '', 'registerRootComponent(App)', ''].join('\n'),
    'App.tsx': [
      '// Gravado pelo Atlas. O app é uma moldura: dentro dele rodam as mesmas telas do sistema (telas/Sistema.tsx).',
      "import { SafeAreaView } from 'react-native'",
      "import { StatusBar } from 'expo-status-bar'",
      "import Sistema from './telas/Sistema'",
      '',
      'export default function App() {',
      '  return (',
      '    <SafeAreaView style={{ flex: 1 }}>',
      '      <StatusBar style="auto" />',
      '      <Sistema dom={{ style: { flex: 1 } }} />',
      '    </SafeAreaView>',
      '  )',
      '}', '',
    ].join('\n'),
    'telas/Sistema.tsx': [
      "'use dom'",
      "import './ambiente'",
      ...entrada.estilos.map((e) => `import '${sobe}${e}'`),
      entrada.nomeado ? `import { ${entrada.nomeado} as Sistema } from '${sobe}${entrada.app}'` : `import Sistema from '${sobe}${entrada.app}'`,
      '',
      '// Gravado pelo Atlas. As telas do sistema, as mesmas do site, empacotadas dentro do app (nada é baixado da internet para abrir).',
      "export default function Telas(_: { dom?: import('expo/dom').DOMProps }) {",
      '  return <Sistema />',
      '}', '',
    ].join('\n'),
    'telas/ambiente.ts': [
      '// Gravado pelo Atlas. O sistema lê import.meta.env.VITE_*; dentro do app isso não existe sozinho, então é entregue aqui,',
      '// ANTES de o sistema carregar. Os valores entram só na montagem (EXPO_PUBLIC_*), nunca escritos neste arquivo.',
      'const registro = ((globalThis as any).__ExpoImportMetaRegistry ??= {}) as { env?: Record<string, unknown> }',
      'try {',
      '  registro.env = {',
      "    MODE: 'production', PROD: true, DEV: false, SSR: false, BASE_URL: '/',",
      ...variaveis.map((v) => `    ${v}: process.env.EXPO_PUBLIC_${v},`),
      '  }',
      '} catch { /* registro fechado: o sistema segue sem as variáveis */ }',
      'export {}', '',
    ].join('\n'),
  }
}

/**
 * Grava a casca em <obra>/apps/mobile. { gravada: true, variaveis, enderecoDoNavegador } ou { gravada: false, motivo }.
 * Obra que já tem um app feito de outro jeito (sem a marca do Atlas) não é tocada. De novo: regrava só o que é do Atlas.
 */
function gravarCasca(raizObra, { nome, pacote } = {}) {
  const entrada = entradaDoSistema(raizObra)
  if (!entrada) return { gravada: false, motivo: 'sem-entrada' }
  const apps = path.join(raizObra, 'apps')
  const app = path.join(apps, 'mobile')
  for (const p of [apps, app, path.join(app, 'telas')]) if (fs.existsSync(p) && !ehPasta(p)) return { gravada: false, motivo: 'nao-gravou' }
  const marca = path.join(app, MARCA)
  if (fs.existsSync(path.join(app, 'app.json')) && !ehArquivo(marca)) return { gravada: false, motivo: 'ja-tem-app' }
  const variaveis = variaveisDoSistema(raizObra)
  try {
    fs.mkdirSync(path.join(app, 'telas'), { recursive: true })
    for (const [rel, texto] of Object.entries(arquivosDaCasca({ nome, pacote, entrada, variaveis }))) {
      const alvo = path.join(app, ...rel.split('/'))
      if (fs.existsSync(alvo) && (!ehArquivo(alvo) || !DO_ATLAS.includes(rel))) continue
      fs.writeFileSync(alvo, texto)
    }
    fs.writeFileSync(marca, JSON.stringify({ versao: VERSAO_DA_CASCA }) + '\n')
  } catch { return { gravada: false, motivo: 'nao-gravou' } }
  return { gravada: true, variaveis, enderecoDoNavegador: usaEnderecoDoNavegador(raizObra) }
}

module.exports = { VERSAO_DA_CASCA, variaveisDoSistema, entradaDoSistema, usaEnderecoDoNavegador, arquivosDaCasca, gravarCasca }
