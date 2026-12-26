'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const cp = require('node:child_process')
const { criarEstadoDaObra, arquivosDoEstado, RAMO } = require('./estado-obra.cjs')

const git = (cwd, ...a) => cp.execFileSync('git', a, { cwd, encoding: 'utf8', env: { ...process.env, GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t' } })
const rodarGit = async (args, { cwd, entrada } = {}) => {
  const r = cp.spawnSync('git', args, { cwd, input: entrada, encoding: 'utf8', env: { ...process.env, GIT_AUTHOR_NAME: 'Atlas', GIT_AUTHOR_EMAIL: 'atlas@x', GIT_COMMITTER_NAME: 'Atlas', GIT_COMMITTER_EMAIL: 'atlas@x' } })
  return { codigo: r.status, saida: r.stdout || '', erro: r.stderr || '' }
}
const escrever = (d, rel, txt) => { fs.mkdirSync(path.dirname(path.join(d, rel)), { recursive: true }); fs.writeFileSync(path.join(d, rel), txt) }

/** Um "GitHub" (repositório nu) e duas cópias: o computador e a nuvem. */
function montar() {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-estado-'))
  const remoto = path.join(base, 'remoto.git')
  git(base, 'init', '-q', '--bare', '-b', 'main', remoto)
  const pc = path.join(base, 'pc')
  git(base, 'init', '-q', '-b', 'main', pc)
  escrever(pc, 'README.md', 'oi\n'); escrever(pc, '.gitignore', '.atlas/\nposobra/prints/\n')
  git(pc, 'add', '-A'); git(pc, '-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qm', 'inicio'); git(pc, 'remote', 'add', 'origin', remoto); git(pc, 'push', '-q', 'origin', 'main')
  const nuvem = path.join(base, 'nuvem')
  git(base, 'clone', '-q', remoto, nuvem)
  return { pc, nuvem, remoto }
}

test('arquivosDoEstado: só a lista combinada (nada de prints, segredos ou pastas de trabalho), com limite de tamanho', () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-estado-l-'))
  for (const rel of ['.atlas/roteiro.json', '.atlas/modo.json', '.atlas/linha.json', '.atlas/revisao-geral/resultado.json', '.atlas/diario.jsonl', 'posobra/historico.json', 'posobra/fila.json', 'posobra/pedidos/p001.md', '.atlas/ao-vivo/montagem.json', '.atlas/lojas.json', 'posobra/prints/a.png', '.env', '.atlas/qualquer.json']) escrever(d, rel, '{}')
  escrever(d, '.atlas/consumo.jsonl', 'x'.repeat(3_000_000))
  assert.deepEqual(arquivosDoEstado(d).sort(), ['.atlas/diario.jsonl', '.atlas/linha.json', '.atlas/modo.json', '.atlas/revisao-geral/resultado.json', '.atlas/roteiro.json', 'posobra/fila.json', 'posobra/historico.json', 'posobra/pedidos/p001.md'])
})

test('guardar no computador e trazer na nuvem: o estado viaja pelo ramo atlas-estado sem mexer na main nem nos arquivos de trabalho', async () => {
  const { pc, nuvem, remoto } = montar()
  escrever(pc, '.atlas/roteiro.json', '{"milestone":3}')
  escrever(pc, 'posobra/fila.json', '[{"id":"p004"}]')
  escrever(pc, 'posobra/pedidos/p004.md', 'Trocar a cor do botão\n')
  escrever(pc, 'trabalho.txt', 'não commitado\n')
  const a = criarEstadoDaObra({ rodarGit, agora: () => new Date('2026-12-07T12:00:00Z') })
  assert.equal((await a.guardar(pc, 'computador')).ok, true)
  assert.equal(git(pc, 'status', '--porcelain').trim(), '?? posobra/\n?? trabalho.txt'.trim())
  assert.equal(git(pc, 'rev-parse', '--abbrev-ref', 'HEAD').trim(), 'main')
  assert.match(git(remoto, 'log', '--oneline', RAMO), /estado da obra \(computador\)/)
  const b = criarEstadoDaObra({ rodarGit, agora: () => new Date('2026-12-07T12:05:00Z') })
  const r = await b.trazer(nuvem)
  assert.deepEqual(r, { ok: true, trouxe: 3, de: 'computador', em: '2026-12-07T12:00:00.000Z' })
  assert.equal(fs.readFileSync(path.join(nuvem, '.atlas', 'roteiro.json'), 'utf8'), '{"milestone":3}')
  assert.equal(fs.readFileSync(path.join(nuvem, 'posobra', 'pedidos', 'p004.md'), 'utf8'), 'Trocar a cor do botão\n')
})

test('trazer de novo o mesmo estado não reescreve; um estado mais novo do outro lado substitui, e o que sumiu lá some aqui', async () => {
  const { pc, nuvem } = montar()
  let t = Date.parse('2026-12-07T12:00:00Z')
  const e = criarEstadoDaObra({ rodarGit, agora: () => new Date(t) })
  escrever(pc, '.atlas/roteiro.json', '{"milestone":3}'); escrever(pc, 'posobra/fila.json', '[1]')
  await e.guardar(pc, 'computador')
  await e.trazer(nuvem)
  assert.equal((await e.trazer(nuvem)).trouxe, 0)
  t += 60_000
  escrever(nuvem, '.atlas/roteiro.json', '{"milestone":4}'); fs.rmSync(path.join(nuvem, 'posobra', 'fila.json'))
  await e.guardar(nuvem, 'nuvem')
  const r = await e.trazer(pc)
  assert.equal(r.de, 'nuvem')
  assert.equal(fs.readFileSync(path.join(pc, '.atlas', 'roteiro.json'), 'utf8'), '{"milestone":4}')
  assert.equal(fs.existsSync(path.join(pc, 'posobra', 'fila.json')), false)
})

test('guardar sem mudança não cria versão nova; sem o ramo lá ainda, trazer não faz nada', async () => {
  const { pc, nuvem, remoto } = montar()
  const e = criarEstadoDaObra({ rodarGit })
  assert.deepEqual(await e.trazer(nuvem), { ok: true, trouxe: 0 })
  escrever(pc, '.atlas/modo.json', '{"modo":"auto"}')
  await e.guardar(pc, 'computador')
  const n1 = git(remoto, 'rev-list', '--count', RAMO).trim()
  assert.equal((await e.guardar(pc, 'computador')).mudou, false)
  assert.equal(git(remoto, 'rev-list', '--count', RAMO).trim(), n1)
})

test('um caminho perigoso vindo do ramo (fora da lista) é ignorado ao trazer', async () => {
  const { pc, nuvem, remoto } = montar()
  const e = criarEstadoDaObra({ rodarGit })
  escrever(pc, '.atlas/modo.json', '{}')
  await e.guardar(pc, 'computador')
  // Alguém põe à mão um arquivo fora da lista no ramo: package.json (viraria código rodando) não pode descer.
  const tmp = path.join(path.dirname(remoto), 'mao'); git(path.dirname(remoto), 'clone', '-q', '-b', RAMO, remoto, tmp)
  escrever(tmp, 'package.json', '{"scripts":{"postinstall":"x"}}'); git(tmp, 'add', '-A'); git(tmp, '-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qm', 'mao'); git(tmp, 'push', '-q', 'origin', RAMO)
  await e.trazer(nuvem)
  assert.equal(fs.existsSync(path.join(nuvem, 'package.json')), false)
  assert.equal(fs.existsSync(path.join(nuvem, '.atlas', 'modo.json')), true)
})

test('puxar: a main do computador anda até a da nuvem quando dá (sem mexer em trabalho local nem em outro ramo)', async () => {
  const { pc, nuvem } = montar()
  escrever(nuvem, 'tela.html', '<p>nova</p>\n'); git(nuvem, 'add', '-A'); git(nuvem, '-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qm', 'nuvem fez'); git(nuvem, 'push', '-q', 'origin', 'main')
  const e = criarEstadoDaObra({ rodarGit })
  assert.deepEqual(await e.puxar(pc), { ok: true, andou: true })
  assert.equal(fs.readFileSync(path.join(pc, 'tela.html'), 'utf8'), '<p>nova</p>\n')
  assert.deepEqual(await e.puxar(pc), { ok: true, andou: false })
  // Arquivo do git mexido aqui: guarda num ramo e fica em dia (Luiz, 26/12/2026).
  escrever(nuvem, 'tela.html', '<p>outra</p>\n'); git(nuvem, '-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qam', 'de novo'); git(nuvem, 'push', '-q', 'origin', 'main')
  escrever(pc, 'README.md', 'mexido\n')
  const r = await e.puxar(pc)
  assert.equal(r.ok, true); assert.equal(git(pc, 'show', `${r.guardou}:README.md`), 'mexido\n')
})

// TALKIN (15/12/2026): a nuvem fez os andares 6 a 10, mas a main do computador ficou no 5 e a linha refez o andar 6. O "puxar"
// juntava com o FETCH_HEAD, um arquivo único do git que outra busca (a do estado da obra) troca no meio do caminho.
test('puxar: outra busca no meio (estado da obra) não faz a main ficar para trás', async () => {
  const { pc, nuvem } = montar()
  const e0 = criarEstadoDaObra({ rodarGit })
  escrever(nuvem, '.atlas/roteiro.json', '{"a":1}\n'); await e0.guardar(nuvem, 'nuvem')
  escrever(nuvem, 'tela.html', '<p>andar 6</p>\n'); git(nuvem, 'add', '-A'); git(nuvem, '-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qm', 'nuvem fez o andar 6'); git(nuvem, 'push', '-q', 'origin', 'main')
  const intrometido = async (args, o) => {
    const r = await rodarGit(args, o)
    if (args[0] === 'fetch' && args.includes('main')) await rodarGit(['fetch', '-q', 'origin', `+refs/heads/${RAMO}:refs/atlas/estado`], o) // troca o FETCH_HEAD
    return r
  }
  const e = criarEstadoDaObra({ rodarGit: intrometido })
  assert.deepEqual(await e.puxar(pc), { ok: true, andou: true })
  assert.equal(fs.readFileSync(path.join(pc, 'tela.html'), 'utf8'), '<p>andar 6</p>\n')
})

test('puxar: em outro ramo, a main daqui anda sozinha; quando não dá para andar, avisa que ficou para trás', async () => {
  const { pc, nuvem } = montar()
  const e = criarEstadoDaObra({ rodarGit })
  escrever(nuvem, 'tela.html', '<p>andar 6</p>\n'); git(nuvem, 'add', '-A'); git(nuvem, '-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qm', 'nuvem'); git(nuvem, 'push', '-q', 'origin', 'main')
  git(pc, 'checkout', '-q', '-b', 'feat/m5')
  const r = await e.puxar(pc)
  assert.equal(r.ok, true, 'ramo sem nada novo e a nuvem andou: volta para a main em dia')
  assert.equal(git(pc, 'rev-parse', 'main').trim(), git(nuvem, 'rev-parse', 'HEAD').trim())
  // Na main, com arquivo mexido e a nuvem à frente: guarda o mexido e fica em dia (Luiz, 26/12/2026).
  git(pc, 'checkout', '-q', 'main')
  escrever(nuvem, 'tela.html', '<p>andar 7</p>\n'); git(nuvem, '-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qam', 'andar 7'); git(nuvem, 'push', '-q', 'origin', 'main')
  escrever(pc, 'README.md', 'mexido\n')
  const r2 = await e.puxar(pc)
  assert.equal(r2.ok, true)
  assert.equal(git(pc, 'show', `${r2.guardou}:README.md`), 'mexido\n')
})

// Auditoria (15/12/2026), mesma família do TALKIN: o computador parou no meio de um andar (num ramo feat/…, sem mandar), a nuvem
// pegou e terminou esse andar na main. Ao voltar, a linha seguia no ramo velho e refazia o andar por cima do que a nuvem fez.
test('puxar: ramo velho (a main do GitHub andou e ele não tem isso) é guardado de lado e o computador volta para a main em dia', async () => {
  const { pc, nuvem } = montar()
  const e = criarEstadoDaObra({ rodarGit })
  git(pc, 'checkout', '-q', '-b', 'feat/m6')
  escrever(pc, 'm6.txt', 'meio do andar 6\n'); git(pc, 'add', '-A'); git(pc, '-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qm', 'm6 pela metade')
  escrever(nuvem, 'm6.txt', 'andar 6 pronto\n'); git(nuvem, 'add', '-A'); git(nuvem, '-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qm', 'nuvem fez o andar 6'); git(nuvem, 'push', '-q', 'origin', 'main')
  const r = await e.puxar(pc)
  assert.equal(r.ok, true)
  assert.match(r.guardou, /^atlas-guardado\/feat\/m6-\d{12}$/)
  assert.equal(git(pc, 'rev-parse', '--abbrev-ref', 'HEAD').trim(), 'main')
  assert.equal(fs.readFileSync(path.join(pc, 'm6.txt'), 'utf8'), 'andar 6 pronto\n')
  // Nada se perde: o trabalho do ramo velho continua guardado.
  assert.equal(git(pc, 'log', '-1', '--format=%s', r.guardou).trim(), 'm6 pela metade')
})

// CARTA VIVA (Luiz, 18/12/2026 21h54: "não está abrindo"): o computador desligou no meio do andar 7, a nuvem terminou e juntou o
// andar no GitHub, e o ramo velho daqui ficou com arquivos mexidos (a versão pela metade do que a nuvem fez). O Atlas ficava preso em
// "Religando a obra..." para sempre. Agora o que estava mexido vai para um ramo guardado (nada se perde) e a obra volta à main em dia.
test('puxar: ramo em dia (a nuvem não andou) segue como está; ramo velho com arquivo mexido é guardado num ramo e a obra volta à main', async () => {
  const { pc, nuvem } = montar()
  const e = criarEstadoDaObra({ rodarGit })
  git(pc, 'checkout', '-q', '-b', 'feat/m6')
  escrever(pc, 'm6.txt', 'meio\n'); git(pc, 'add', '-A'); git(pc, '-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qm', 'meio')
  assert.deepEqual(await e.puxar(pc), { ok: false, andou: false, motivo: 'outro-ramo', atrasada: false })
  escrever(nuvem, 'outro.txt', 'x\n'); git(nuvem, 'add', '-A'); git(nuvem, '-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qm', 'nuvem'); git(nuvem, 'push', '-q', 'origin', 'main')
  escrever(pc, 'm6.txt', 'mexido sem commit\n')
  const r = await e.puxar(pc)
  assert.deepEqual([r.ok, r.andou], [true, true])
  assert.equal(git(pc, 'rev-parse', '--abbrev-ref', 'HEAD').trim(), 'main')
  assert.equal(git(pc, 'status', '--porcelain', '--untracked-files=no').trim(), '')
  assert.match(r.guardou, /^atlas-guardado\/feat\/m6-\d{12}-mexido$/)
  assert.equal(git(pc, 'show', `${r.guardou}:m6.txt`), 'mexido sem commit\n') // nada se perde
  assert.equal(fs.readFileSync(path.join(pc, 'outro.txt'), 'utf8'), 'x\n')
})

test('puxar: ramo velho já juntado na main, só com prototipo/ mexido pelo Atlas: volta à main levando o protótipo como está', async () => {
  const { pc, nuvem } = montar()
  const e = criarEstadoDaObra({ rodarGit })
  escrever(pc, 'prototipo/atual.json', '{"atual":2}\n'); git(pc, 'add', '-A'); git(pc, '-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qm', 'proto'); git(pc, 'push', '-q', 'origin', 'main')
  git(pc, 'checkout', '-q', '-b', 'feat/m7')
  escrever(pc, 'm7.txt', 'm7\n'); git(pc, 'add', '-A'); git(pc, '-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qm', 'm7'); git(pc, 'push', '-q', 'origin', 'feat/m7')
  git(nuvem, 'pull', '-q', 'origin', 'main'); git(nuvem, 'fetch', '-q', 'origin', 'feat/m7'); git(nuvem, 'merge', '-q', '--ff-only', 'FETCH_HEAD')
  escrever(nuvem, 'fix.txt', 'fix\n'); git(nuvem, 'add', '-A'); git(nuvem, '-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qm', 'review'); git(nuvem, 'push', '-q', 'origin', 'main')
  escrever(pc, 'prototipo/atual.json', '{"atual":3}\n')
  const r = await e.puxar(pc)
  assert.deepEqual([r.ok, r.andou], [true, true])
  assert.equal(git(pc, 'rev-parse', '--abbrev-ref', 'HEAD').trim(), 'main')
  assert.equal(fs.readFileSync(path.join(pc, 'prototipo/atual.json'), 'utf8'), '{"atual":3}\n') // a versão do protótipo que o cliente escolheu fica
  assert.equal(fs.readFileSync(path.join(pc, 'fix.txt'), 'utf8'), 'fix\n')
})

// Luiz, 11/12/2026 18h57: o Testar a ideia também roda na nuvem; os testes viajam com o estado (o notebook vê o que a nuvem fez).
test('os testes da ideia vão no estado: só .atlas/testes/<número>/<arquivo>.json', () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-estado-t-'))
  for (const rel of ['.atlas/testes/3/teste.json', '.atlas/testes/3/relatorio.json', '.atlas/testes/12/agentes.json', '.atlas/testes/x/teste.json', '.atlas/testes/3/a.txt', '.atlas/testes/3/sub/b.json']) escrever(d, rel, '{}')
  assert.deepEqual(arquivosDoEstado(d).sort(), ['.atlas/testes/12/agentes.json', '.atlas/testes/3/relatorio.json', '.atlas/testes/3/teste.json'])
})

test('trazer nunca apaga um teste da ideia daqui (o notebook tem testes antigos que a nuvem nunca viu)', async () => {
  const { pc, nuvem } = montar()
  let t = Date.parse('2026-12-11T21:00:00Z')
  const e = criarEstadoDaObra({ rodarGit, agora: () => new Date(t) })
  escrever(pc, '.atlas/testes/1/teste.json', '{"n":1}')
  escrever(nuvem, '.atlas/testes/2/teste.json', '{"n":2}')
  t += 60_000
  await e.guardar(nuvem, 'nuvem')
  await e.trazer(pc)
  assert.equal(fs.readFileSync(path.join(pc, '.atlas', 'testes', '1', 'teste.json'), 'utf8'), '{"n":1}')
  assert.equal(fs.readFileSync(path.join(pc, '.atlas', 'testes', '2', 'teste.json'), 'utf8'), '{"n":2}')
})

// ZOE CLINIC (Luiz, 18/12/2026): a main do computador tinha 2 commits que nunca subiram (a fundação e o projeto); a nuvem começou do
// commit anterior, refez os dela e construiu os andares 1 a 8. O "puxar" não conseguia andar (separou) e o Atlas ficava parado.
test('puxar: main do computador separada da do GitHub é guardada de lado e a main volta a ser a do GitHub', async () => {
  const { pc, nuvem } = montar()
  const e = criarEstadoDaObra({ rodarGit })
  escrever(pc, 'projeto.md', 'versão do computador\n'); git(pc, 'add', '-A'); git(pc, '-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qm', 'docs: projeto da obra')
  escrever(nuvem, 'projeto.md', 'versão da nuvem\n'); git(nuvem, 'add', '-A'); git(nuvem, '-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qm', 'docs: projeto da obra (nuvem)')
  escrever(nuvem, 'm1.txt', 'andar 1\n'); git(nuvem, 'add', '-A'); git(nuvem, '-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qm', 'm1'); git(nuvem, 'push', '-q', 'origin', 'main')
  const r = await e.puxar(pc)
  assert.equal(r.ok, true)
  assert.equal(r.andou, true)
  assert.match(r.guardou, /^atlas-guardado\/main-\d{12}$/)
  assert.equal(git(pc, 'rev-parse', 'main').trim(), git(nuvem, 'rev-parse', 'HEAD').trim())
  assert.equal(fs.readFileSync(path.join(pc, 'm1.txt'), 'utf8'), 'andar 1\n')
  // Nada se perde: os commits que só existiam aqui ficam no ramo guardado.
  assert.equal(git(pc, 'log', '-1', '--format=%s', r.guardou).trim(), 'docs: projeto da obra')
})

// Luiz (26/12/2026 07h45): o usuário nunca pode precisar do PowerShell. O que travava o "trazer" para sempre agora se resolve
// sozinho, e o que era daqui fica guardado num ramo (nada se perde).
const AGORA = () => new Date('2026-12-26T12:00:00Z')
const nuvemAnda = (nuvem, arq = 'README.md', txt = 'da nuvem\n') => { escrever(nuvem, arq, txt); git(nuvem, 'add', '-A'); git(nuvem, '-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qm', 'nuvem'); git(nuvem, 'push', '-q', 'origin', 'main') }
const guardados = (pc) => git(pc, 'branch', '--list', 'atlas-guardado/*', '--format=%(refname:short)').trim().split('\n').filter(Boolean)
const emDia = (pc) => assert.equal(git(pc, 'rev-parse', 'HEAD').trim(), git(pc, 'rev-parse', 'refs/remotes/origin/main').trim())

test('puxar: main atrasada com arquivo mexido aqui: guarda o mexido num ramo e fica em dia', async () => {
  const { pc, nuvem } = montar(); nuvemAnda(nuvem); escrever(pc, 'README.md', 'mexido aqui\n')
  const r = await criarEstadoDaObra({ rodarGit, agora: AGORA }).puxar(pc)
  assert.equal(r.ok, true); assert.ok(!r.atrasada); emDia(pc)
  assert.equal(git(pc, 'rev-parse', '--abbrev-ref', 'HEAD').trim(), 'main')
  assert.equal(fs.readFileSync(path.join(pc, 'README.md'), 'utf8'), 'da nuvem\n')
  assert.ok(guardados(pc).some((b) => git(pc, 'show', `${b}:README.md`) === 'mexido aqui\n'))
})

test('puxar: main separada, com commit daqui e arquivo mexido: guarda os dois', async () => {
  const { pc, nuvem } = montar(); nuvemAnda(nuvem)
  escrever(pc, 'daqui.txt', 'commit daqui\n'); git(pc, 'add', '-A'); git(pc, '-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qm', 'daqui'); escrever(pc, 'README.md', 'mexido\n')
  const r = await criarEstadoDaObra({ rodarGit, agora: AGORA }).puxar(pc)
  assert.equal(r.ok, true); emDia(pc)
  assert.ok(guardados(pc).some((b) => git(pc, 'show', `${b}:README.md`) === 'mexido\n'))
  assert.ok(guardados(pc).some((b) => git(pc, 'ls-tree', '--name-only', b).includes('daqui.txt')))
})

test('puxar: arquivo solto daqui no lugar de um que a nuvem criou: guarda uma cópia e fica em dia', async () => {
  const { pc, nuvem } = montar(); nuvemAnda(nuvem, 'src/novo.ts', 'da nuvem\n'); escrever(pc, 'src/novo.ts', 'solto daqui\n')
  const r = await criarEstadoDaObra({ rodarGit, agora: AGORA }).puxar(pc)
  assert.equal(r.ok, true); emDia(pc)
  assert.equal(fs.readFileSync(path.join(pc, 'src', 'novo.ts'), 'utf8'), 'da nuvem\n')
  const base = path.join(pc, '.atlas', 'guardado'); const [pasta] = fs.readdirSync(base)
  assert.equal(fs.readFileSync(path.join(base, pasta, 'src', 'novo.ts'), 'utf8'), 'solto daqui\n')
})

test('puxar: trava antiga do git (o computador desligou no meio) sai sozinha; trava de agora é respeitada', async () => {
  const { pc, nuvem } = montar(); nuvemAnda(nuvem)
  const trava = path.join(pc, '.git', 'index.lock'); fs.writeFileSync(trava, '')
  const e = criarEstadoDaObra({ rodarGit, agora: () => new Date() })
  const r1 = await e.puxar(pc)
  assert.equal(r1.atrasada, true); assert.ok(fs.existsSync(trava))
  const velha = new Date(Date.now() - 11 * 60_000); fs.utimesSync(trava, velha, velha)
  const r2 = await e.puxar(pc)
  assert.equal(r2.ok, true); assert.ok(!fs.existsSync(trava)); emDia(pc)
})

test('puxar: o protótipo escolhido aqui continua como está quando a nuvem não mexeu nele', async () => {
  const { pc, nuvem } = montar()
  escrever(pc, 'prototipo/tela.html', 'v1\n'); git(pc, 'add', '-A'); git(pc, '-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qm', 'proto'); git(pc, 'push', '-q', 'origin', 'main'); git(nuvem, 'pull', '-q')
  nuvemAnda(nuvem); escrever(pc, 'prototipo/tela.html', 'escolhida\n'); escrever(pc, 'README.md', 'mexido\n')
  assert.equal((await criarEstadoDaObra({ rodarGit, agora: AGORA }).puxar(pc)).ok, true)
  emDia(pc); assert.equal(fs.readFileSync(path.join(pc, 'prototipo', 'tela.html'), 'utf8'), 'escolhida\n')
})

test('buscar a obra no GitHub junta o histórico: o teste feito aqui não some, e o pedido só daqui não é apagado (Luiz, FIO, 26/12/2026)', async () => {
  const { pc, nuvem } = montar()
  const e = criarEstadoDaObra({ rodarGit, agora: () => new Date('2026-12-26T14:00:00Z') })
  const h = (x) => JSON.stringify({ versao: 1, pedidos: [{ id: 'p010', status: 'para-conferir', ...x }] })
  escrever(nuvem, 'posobra/historico.json', h({})); escrever(nuvem, '.atlas/diario.jsonl', '{"em":"1"}\n')
  await e.guardar(nuvem, 'nuvem')
  escrever(pc, 'posobra/historico.json', h({ conferencia: { em: '2026-12-26T14:22:00.000Z', abriu: 'abriu', turno: null } }))
  escrever(pc, '.atlas/diario.jsonl', '{"em":"2"}\n'); escrever(pc, 'posobra/pedidos/p011.md', 'x')
  await e.trazer(pc)
  assert.equal(JSON.parse(fs.readFileSync(path.join(pc, 'posobra', 'historico.json'), 'utf8')).pedidos[0].conferencia.abriu, 'abriu')
  assert.equal(fs.readFileSync(path.join(pc, '.atlas', 'diario.jsonl'), 'utf8'), '{"em":"1"}\n{"em":"2"}\n')
  assert.ok(fs.existsSync(path.join(pc, 'posobra', 'pedidos', 'p011.md')))
})

// Luiz (26/12/2026 19h44, FIO): cancelou um pedido, mandou construir outro e atualizou o Atlas. Ao abrir, a cópia do GitHub (das
// 19h39) passou por cima da fila: o cancelado voltou e o pedido novo sumiu.
const item = (n) => ({ pedido: { tipo: 'mudar', texto: n }, criadoEm: `2026-12-26T0${n.length}:00:00.000Z` })
const fila = (...n) => JSON.stringify(n.map(item)) + '\n'
const textos = (dir) => JSON.parse(fs.readFileSync(path.join(dir, 'posobra', 'fila.json'), 'utf8')).map((x) => x.pedido.texto)
for (const marca of ['perdida', 'de antes']) test(`reabrir o Atlas com a cópia do GitHub mais velha que a fila daqui (marca ${marca}): a fila daqui fica`, async () => {
  const { pc } = montar()
  let t = Date.now() - 600_000
  const e = criarEstadoDaObra({ rodarGit, agora: () => new Date(t) })
  escrever(pc, 'posobra/fila.json', fila('cancelado')); escrever(pc, '.atlas/pausa-publicar.json', '{}')
  await e.guardar(pc, 'computador')
  const antes = fs.readFileSync(path.join(pc, '.atlas', 'estado-visto.json'), 'utf8')
  t += 60_000; escrever(pc, '.atlas/modo.json', '{"a":1}'); await e.guardar(pc, 'computador')
  escrever(pc, 'posobra/fila.json', fila('novo')); escrever(pc, '.atlas/publicar.json', '{"x":1}')
  if (marca === 'perdida') fs.rmSync(path.join(pc, '.atlas', 'estado-visto.json'))
  else { fs.writeFileSync(path.join(pc, '.atlas', 'estado-visto.json'), antes); fs.rmSync(path.join(pc, '.atlas', 'pausa-publicar.json')) }
  await e.trazer(pc, 'computador')
  assert.deepEqual(textos(pc), ['novo'])
  assert.ok(fs.existsSync(path.join(pc, '.atlas', 'publicar.json')), 'o que nasceu aqui depois da cópia não é apagado')
  if (marca === 'de antes') assert.equal(fs.existsSync(path.join(pc, '.atlas', 'pausa-publicar.json')), false, 'o que saiu daqui não volta')
})

test('a nuvem tirou um pedido da fila e aqui entrou outro: ficam as duas mudanças', async () => {
  const { pc, nuvem } = montar()
  const e = criarEstadoDaObra({ rodarGit })
  escrever(pc, 'posobra/fila.json', fila('feito', 'espera')); await e.guardar(pc, 'computador')
  await e.trazer(nuvem); escrever(nuvem, 'posobra/fila.json', fila('espera')); await e.guardar(nuvem, 'nuvem')
  escrever(pc, 'posobra/fila.json', fila('feito', 'espera', 'novo'))
  await e.trazer(pc, 'computador')
  assert.deepEqual(textos(pc), ['espera', 'novo'])
})

test('outro computador guardou depois: a fila velha daqui dá lugar à dele', async () => {
  const { pc, nuvem: outro } = montar()
  const e = criarEstadoDaObra({ rodarGit, agora: () => new Date(Date.now() + 60_000) })
  escrever(pc, 'posobra/fila.json', fila('velho')); await e.guardar(pc, 'computador')
  await e.trazer(outro, 'computador'); escrever(outro, 'posobra/fila.json', fila('novo')); await e.guardar(outro, 'computador')
  await e.trazer(pc, 'computador')
  assert.deepEqual(textos(pc), ['novo'])
})
