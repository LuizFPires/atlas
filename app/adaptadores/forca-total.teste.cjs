// Força total: o recurso máximo. Git de verdade numa obra de mentira; o link, o painel e o Claude são simulados.
'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const cp = require('node:child_process')
const { criarForcaTotal, montarMensagem, MAX_LINK } = require('./forca-total.cjs')
const { criarPrototipo } = require('./prototipo.cjs')
const { repoDaPasta } = require('./vez.cjs')

const g = (dir, ...args) => cp.execFileSync('git', ['-c', 'user.name=Ana', '-c', 'user.email=ana@exemplo.com', ...args], { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
function cena(o = {}) {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'forca-'))
  const raiz = path.join(base, 'Obras'), dir = path.join(raiz, 'ponto')
  fs.mkdirSync(dir, { recursive: true })
  if (o.plano !== false) {
    cp.execFileSync('git', ['init', '-q', '--bare', '-b', 'main', path.join(base, 'remoto.git')])
    g(dir, 'init', '-q', '-b', 'main'); fs.writeFileSync(path.join(dir, 'PLAN.md'), '# Plano\n'); fs.writeFileSync(path.join(dir, '.gitignore'), '.atlas/\n.env\n'); fs.writeFileSync(path.join(dir, 'app.js'), 'velho\n')
    g(dir, 'add', '-A'); g(dir, 'commit', '-q', '-m', 'inicio'); g(dir, 'remote', 'add', 'origin', path.join(base, 'remoto.git')); g(dir, 'push', '-q', '-u', 'origin', 'main')
  }
  const links = [], painel = [], diario = []
  let hora = Date.now() - 60_000
  const prototipo = criarPrototipo({ raiz, disparo: {} })
  const f = criarForcaTotal({
    raiz, prototipo, repoDaPasta, abrirLink: async (u) => { if (o.linkFalha) throw new Error('x'); links.push(u) }, temApp: () => o.temApp !== false, idioma: () => o.idioma ?? 'pt', nomeDaObra: () => 'Ponto da Ana',
    git: async (args, { cwd }) => { const r = cp.spawnSync('git', ['-c', 'user.name=Ana', '-c', 'user.email=ana@exemplo.com', ...args], { cwd, encoding: 'utf8' }); return { codigo: r.status, saida: r.stdout } },
    painel: { pausar: async () => painel.push('pausar'), soltar: async () => painel.push('soltar'), continuar: async () => painel.push('continuar') },
    linhaRodando: () => !!o.rodava, publicando: () => !!o.publicando, naNuvem: () => !!o.naNuvem, diario: async (_p, t) => diario.push(t), agora: () => new Date(hora += 1000),
  })
  const pedidos = (l) => { fs.mkdirSync(path.join(dir, 'posobra'), { recursive: true }); fs.writeFileSync(path.join(dir, 'posobra', 'historico.json'), JSON.stringify({ versao: 1, pedidos: l })) }
  const texto = (i = 0) => new URL(links[i]).searchParams.get('q')
  return { base, raiz, dir, f, links, painel, diario, pedidos, texto, prototipo }
}
const conserto = (id, status = 'para-conferir') => ({ id, nome: `Conserto ${id}`, correcao: true, origem: 'ajuda', status })

test('tentativa é conserto que terminou e não resolveu: conta uma vez cada; na terceira fica em destaque; resolveu, zera', async () => {
  const c = cena()
  assert.equal((await c.f.naoDeu('ponto')).tentativas, 0) // só conversa: não conta
  c.pedidos([conserto('p001', 'em-andamento')]); assert.equal((await c.f.naoDeu('ponto')).tentativas, 0)
  c.pedidos([conserto('p001')]); assert.equal((await c.f.naoDeu('ponto')).tentativas, 1)
  assert.equal((await c.f.naoDeu('ponto')).tentativas, 1) // o mesmo conserto não conta de novo
  c.pedidos([conserto('p001'), { ...conserto('p002'), correcao: undefined, origem: 'mudar' }]); assert.equal((await c.f.naoDeu('ponto')).tentativas, 1) // pedido de mudança não é tentativa
  c.pedidos([conserto('p001'), conserto('p003', 'no-ar')]); assert.deepEqual((({ tentativas, destaque }) => ({ tentativas, destaque }))(await c.f.naoDeu('ponto')), { tentativas: 2, destaque: false })
  c.pedidos([conserto('p001'), conserto('p003'), conserto('p004')]); assert.equal((await c.f.naoDeu('ponto')).destaque, true)
  assert.equal((await c.f.resolvido('ponto')).tentativas, 0); assert.equal((await c.f.naoDeu('ponto')).tentativas, 0)
})

test('em construção: pausa a obra e abre o Claude na pasta dela, com a conversa, sem chave; a obra fica marcada', async () => {
  const c = cena({ rodava: true })
  await c.f.abrir('ponto', { tela: 'o painel da obra', historico: [{ de: 'cliente', texto: 'a tela de login fica branca. minha senha: abc12345' }, { de: 'atlas', texto: 'Já corrigi o login.' }] })
  const u = new URL(c.links[0])
  assert.equal(u.protocol, 'claude:'); assert.equal(u.host, 'code'); assert.equal(u.pathname, '/new'); assert.equal(u.searchParams.get('folder'), c.dir)
  assert.match(c.texto(), /Ponto da Ana/); assert.match(c.texto(), /Eu: a tela de login fica branca/); assert.match(c.texto(), /Onde estou no Atlas: o painel da obra/); assert.doesNotMatch(c.texto(), /abc12345/); assert.match(c.texto(), /Não publique/)
  assert.deepEqual(c.painel, ['pausar']); assert.equal(c.f.aberta('ponto'), true)
  await c.f.abrir('ponto', {}); assert.deepEqual(c.painel, ['pausar']); assert.equal(c.links.length, 2) // abrir de novo não pausa outra vez
})

test('vale em qualquer momento: sem obra e antes das telas abre uma conversa, sem pausar nada; criando conta, diz onde a pessoa está', async () => {
  const c = cena({ plano: false })
  await c.f.abrir(null, { tela: 'criar a conta do Supabase', historico: [{ de: 'cliente', texto: 'o botão não aparece' }] })
  await c.f.abrir('ponto', { tela: 'escolher o estilo' })
  for (const i of [0, 1]) { const u = new URL(c.links[i]); assert.equal(u.host + u.pathname, 'claude.ai/new') }
  assert.match(c.texto(0), /criar a conta do Supabase/); assert.match(c.texto(0), /Nunca peça senha/); assert.match(c.texto(1), /Ponto da Ana/)
  assert.deepEqual(c.painel, []); assert.equal(c.f.aberta('ponto'), false); assert.equal((await c.f.estado(null)).fase, 'conversa')
})

test('no protótipo: o Claude mexe numa cópia; na volta vira versão nova, a antiga fica intacta e tela nova entra', async () => {
  const c = cena({ plano: false })
  const v = path.join(c.dir, 'prototipo', 'versoes', 'v001'); fs.mkdirSync(path.join(v, 'telas'), { recursive: true })
  for (const t of ['inicio', 'agenda']) fs.writeFileSync(path.join(v, 'telas', `${t}.html`), `<h1>${t}</h1>`)
  fs.writeFileSync(path.join(v, 'versao.json'), JSON.stringify({ versao: 1, numero: 1, resumo: 'Primeiras telas', em: '2027-01-01T10:00:00Z', telas: [{ id: 'inicio', nome: 'Início', aparelho: 'celular' }, { id: 'agenda', nome: 'Agenda', aparelho: 'celular' }] }))
  await c.f.abrir('ponto', { historico: [{ de: 'cliente', texto: 'achei feio' }] })
  const copia = path.join(c.dir, 'prototipo', 'forca-total')
  assert.deepEqual(fs.readdirSync(copia).sort(), ['agenda.html', 'inicio.html']); assert.match(c.texto(), /prototipo\/forca-total/); assert.deepEqual(c.painel, [])
  fs.writeFileSync(path.join(copia, 'inicio.html'), '<h1>oi</h1><script>x</script>')
  await assert.rejects(c.f.voltou('ponto', true), /tela-recusada/); assert.equal(c.f.aberta('ponto'), true) // recusou: nada mudou e dá para acertar
  fs.writeFileSync(path.join(copia, 'inicio.html'), '<h1>bonito</h1>'); fs.writeFileSync(path.join(copia, 'perfil.html'), '<title>Meu perfil</title><p>x</p>'); fs.rmSync(path.join(copia, 'agenda.html'))
  const r = await c.f.voltou('ponto', true)
  assert.deepEqual({ mudou: r.mudou, versao: r.versao, fase: r.fase }, { mudou: true, versao: 2, fase: 'prototipo' })
  assert.equal(fs.readFileSync(path.join(v, 'telas', 'inicio.html'), 'utf8'), '<h1>inicio</h1>')
  const e = await c.prototipo.estado('ponto'); const atual = e.versoes.find((x) => x.numero === e.atual)
  assert.deepEqual(atual.telas.map((t) => t.nome), ['Início', 'Agenda', 'Meu perfil']); assert.equal(fs.existsSync(copia), false)
})

test('voltou com tudo junto na main: a obra sai da pausa, zera a contagem e a conferência sabe de onde olhar', async () => {
  const c = cena(); c.pedidos([conserto('p001')]); await c.f.naoDeu('ponto')
  const antes = g(c.dir, 'rev-parse', 'HEAD'); await c.f.abrir('ponto', {})
  assert.match(c.texto(), /já tentou consertar 1 vez/); assert.match(c.texto(), /Conserto p001/)
  fs.writeFileSync(path.join(c.dir, 'app.js'), 'novo\n'); g(c.dir, 'add', 'app.js'); g(c.dir, 'commit', '-q', '-m', 'conserta'); g(c.dir, 'push', '-q', 'origin', 'main')
  const r = await c.f.voltou('ponto', true)
  assert.deepEqual(r, { mudou: true, ramos: [], commit: antes, fase: 'construcao' }); assert.deepEqual(c.painel, ['pausar', 'soltar']); assert.equal((await c.f.estado('ponto')).tentativas, 0); assert.equal(c.f.aberta('ponto'), false)
})

test('o Claude deixou arquivo sem guardar: vira um ramo (nada se perde) e a pasta volta para a main', async () => {
  const c = cena(); await c.f.abrir('ponto', {})
  fs.writeFileSync(path.join(c.dir, 'app.js'), 'conserto\n'); fs.writeFileSync(path.join(c.dir, '.env'), 'X=1')
  const r = await c.f.voltou('ponto', true)
  assert.equal(r.mudou, true); assert.equal(r.ramos.length, 1); assert.match(r.ramos[0], /^forca-total\//)
  assert.equal(g(c.dir, 'rev-parse', '--abbrev-ref', 'HEAD'), 'main'); assert.equal(g(c.dir, 'show', `${r.ramos[0]}:app.js`), 'conserto'); assert.equal(fs.readFileSync(path.join(c.dir, 'app.js'), 'utf8'), 'velho\n')
  assert.ok(!g(c.dir, 'ls-tree', '--name-only', r.ramos[0]).includes('.env'))
})

test('nada mudou, ou não resolveu: a obra que trabalhava volta a trabalhar e a contagem fica', async () => {
  const c = cena({ rodava: true }); c.pedidos([conserto('p001')]); await c.f.naoDeu('ponto'); await c.f.abrir('ponto', {})
  assert.equal((await c.f.voltou('ponto', true)).mudou, false); assert.deepEqual(c.painel, ['pausar', 'soltar', 'continuar']); assert.equal((await c.f.estado('ponto')).tentativas, 1)
  assert.equal((await c.f.voltou('ponto', true)).mudou, false) // tocou duas vezes: nada acontece
})

test('não abre quando não pode: sem o aplicativo, publicando, ou com a obra na nuvem; a obra não fica em pausa à toa', async () => {
  for (const [o, erro] of [[{ temApp: false }, /claude-app-falta/], [{ publicando: true }, /publicando-a-obra/], [{ naNuvem: true }, /obra-na-nuvem/]]) {
    const c = cena(o); await assert.rejects(c.f.abrir('ponto', {}), erro); assert.deepEqual(c.painel, []); assert.equal(c.f.aberta('ponto'), false)
  }
})

test('pelo celular: pausa e marca, sem abrir nada no computador', async () => {
  const c = cena({ temApp: false }); const e = await c.f.abrir('ponto', { onde: 'celular' })
  assert.equal(e.aberta.onde, 'celular'); assert.deepEqual(c.links, []); assert.deepEqual(c.painel, ['pausar'])
})

test('o texto cabe no link e existe em inglês', () => {
  const longa = Array.from({ length: 14 }, (_, i) => ({ de: 'cliente', texto: `${i} ${'ção '.repeat(170)}` }))
  for (const fase of ['conversa', 'prototipo', 'construcao']) {
    const pt = montarMensagem({ nome: 'Ponto', historico: longa, fase }); assert.ok(encodeURIComponent(pt).length <= MAX_LINK); assert.match(pt, /13 ção/)
    assert.doesNotMatch(montarMensagem({ nome: 'Ponto', fase, tela: '', idioma: 'en' }), /[ãçé]/)
  }
})
