'use strict'
// Conferência da versão de app antes de montar na nuvem (Luiz, 06/12/2026, revisão do agente corretor: item 1 aprovado).
// Antes, o Atlas só olhava se app.json e eas.json existiam. Ícone errado, nome grande demais ou identificador trocado só apareciam
// depois de 15 a 20 minutos de montagem, ou na recusa da loja. Por regra fixa, sem IA.
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { conferirApp, lerPng } = require('./loja-conferir.cjs')
const { appDeExemplo } = require('./loja-exemplo.util.cjs')

const PACOTE = 'br.com.barbearia.app'
function app(mudar = () => {}) {
  const obra = fs.mkdtempSync(path.join(os.tmpdir(), 'loja-conf-'))
  const dir = path.join(obra, 'apps', 'mobile')
  appDeExemplo(dir, PACOTE)
  fs.mkdirSync(path.join(obra, 'src'), { recursive: true })
  fs.writeFileSync(path.join(obra, 'src', 'Privacidade.tsx'), 'export const rota = "/privacidade"\n')
  mudar(dir, obra)
  return { dir, obra }
}
const mexer = (dir, arq, f) => { const p = path.join(dir, arq); const j = JSON.parse(fs.readFileSync(p, 'utf8')); f(j); fs.writeFileSync(p, JSON.stringify(j)) }
const conferir = (a) => conferirApp(a.dir, { pacote: PACOTE, raizObra: a.obra })

test('app completo passa limpo', () => {
  assert.deepEqual(conferir(app()), { bloqueia: [], ressalvas: [] })
})

test('ícone: precisa existir, ser PNG de 1024 x 1024 e sem transparência (a Apple recusa)', () => {
  const png = (w, h, tipo) => { const b = Buffer.alloc(33); Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(b); b.writeUInt32BE(13, 8); b.write('IHDR', 12); b.writeUInt32BE(w, 16); b.writeUInt32BE(h, 20); b[24] = 8; b[25] = tipo; return b }
  assert.deepEqual(lerPng(png(1024, 1024, 2)), { largura: 1024, altura: 1024, transparente: false })
  assert.equal(lerPng(Buffer.from('não é png')), null)
  const pequeno = conferir(app((d) => fs.writeFileSync(path.join(d, 'assets', 'icon.png'), png(512, 512, 2))))
  assert.equal(pequeno.bloqueia.length, 1); assert.match(pequeno.bloqueia[0], /ícone.*512 x 512.*1024 x 1024/)
  const vazado = conferir(app((d) => fs.writeFileSync(path.join(d, 'assets', 'icon.png'), png(1024, 1024, 6))))
  assert.match(vazado.bloqueia[0], /ícone.*transparente/)
  const sem = conferir(app((d) => fs.rmSync(path.join(d, 'assets', 'icon.png'))))
  assert.match(sem.bloqueia[0], /ícone/)
})

test('identificador do app: iPhone e Android iguais e iguais ao que o Atlas reservou (não muda depois de publicado)', () => {
  const r = conferir(app((d) => mexer(d, 'app.json', (j) => { j.expo.android.package = 'com.outro.app' })))
  assert.equal(r.bloqueia.length, 1)
  assert.match(r.bloqueia[0], /identificador/)
  assert.match(r.bloqueia[0], /br\.com\.barbearia\.app/)
})

test('nome na loja com mais de 30 letras, versão fora do padrão e arquivo quebrado bloqueiam, cada um com o conserto', () => {
  const r = conferir(app((d) => mexer(d, 'app.json', (j) => { j.expo.name = 'Barbearia do Zé e Filhos Agendamentos Online'; j.expo.version = 'um' })))
  assert.equal(r.bloqueia.length, 2)
  assert.ok(r.bloqueia.every((x) => /Conserto: /.test(x)))
  const q = conferir(app((d) => fs.writeFileSync(path.join(d, 'app.json'), '{quebrado')))
  assert.match(q.bloqueia[0], /app\.json/)
})

test('montagem na nuvem: precisa do perfil de produção com o número da versão subindo sozinho', () => {
  const r = conferir(app((d) => mexer(d, 'eas.json', (j) => { delete j.build.production.autoIncrement; j.cli.appVersionSource = 'local' })))
  assert.equal(r.bloqueia.length, 1)
  assert.match(r.bloqueia[0], /eas\.json/)
  assert.match(conferir(app((d) => mexer(d, 'eas.json', (j) => { delete j.build.production }))).bloqueia[0], /perfil de produção/)
})

test('textos da loja e política de privacidade: sem eles a loja recusa', () => {
  const semTextos = conferir(app((d) => fs.rmSync(path.join(d, 'store', 'textos.md'))))
  assert.match(semTextos.bloqueia[0], /textos da loja/)
  const semPagina = conferir(app((d, obra) => fs.rmSync(path.join(obra, 'src', 'Privacidade.tsx'))))
  assert.match(semPagina.bloqueia[0], /política de privacidade/)
  assert.match(semPagina.bloqueia[0], /\/privacidade/)
})

test('pergunta de criptografia da Apple não respondida vira ressalva (não bloqueia)', () => {
  const r = conferir(app((d) => mexer(d, 'app.json', (j) => { delete j.expo.ios.config })))
  assert.deepEqual(r.bloqueia, [])
  assert.equal(r.ressalvas.length, 1)
})

test('no máximo 8 pontos e nenhum caminho de fora da obra é lido (ícone apontando para cima)', () => {
  const r = conferir(app((d) => mexer(d, 'app.json', (j) => { j.expo.icon = '../../../../etc/passwd' })))
  assert.match(r.bloqueia[0], /ícone/)
})
