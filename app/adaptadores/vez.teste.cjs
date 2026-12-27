'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { criarVez, idDaObra, repoDoRemoto } = require('./vez.cjs')

const cofre = { ler: async () => JSON.stringify({ token: 'tok', email: 'ana@loja.com' }) }
function servidorFalso(respostas) {
  const chamadas = []
  const buscar = async (url, op) => {
    const rota = new URL(url).pathname.replace(/^.*\/nuvem\/vez\//, '')
    const corpo = JSON.parse(op.body)
    chamadas.push({ rota, corpo, dispositivo: op.headers['X-Atlas-Dispositivo'] })
    const r = typeof respostas[rota] === 'function' ? respostas[rota](corpo) : respostas[rota]
    if (r instanceof Error) throw r
    return { ok: true, status: 200, json: async () => r }
  }
  return { buscar, chamadas }
}
const base = (extra = {}) => ({ cofre, hashComputador: async () => 'a'.repeat(64), api: 'https://api.test/functions/v1/api', ligada: () => true, repoDe: () => 'Ana/Agenda-Barbearia', ...extra })

test('repoDoRemoto: endereços do GitHub viram dono/repositório; o resto não', () => {
  assert.equal(repoDoRemoto('https://github.com/ana/agenda.git'), 'ana/agenda')
  assert.equal(repoDoRemoto('git@github.com:ana/agenda.git'), 'ana/agenda')
  assert.equal(repoDoRemoto('https://github.com/ana/agenda'), 'ana/agenda')
  assert.equal(repoDoRemoto('https://gitlab.com/ana/agenda.git'), null)
  assert.equal(repoDoRemoto('https://github.com/ana/../x'), null)
  assert.equal(repoDoRemoto(''), null)
})

test('idDaObra: o mesmo número no computador e na nuvem, sem diferença de maiúsculas', () => {
  const id = idDaObra('Ana/Agenda-Barbearia')
  assert.match(id, /^g[0-9a-f]{32}$/)
  assert.equal(id, idDaObra('ana/agenda-barbearia'))
  assert.notEqual(id, idDaObra('ana/outra'))
})

test('nuvem desligada nesta licença: o computador sempre pode ligar e nem pergunta ao servidor', async () => {
  const s = servidorFalso({})
  const v = criarVez(base({ ligada: () => false, buscar: s.buscar }))
  assert.equal(v.podeLigar('agenda'), true)
  assert.deepEqual(await v.pedir('agenda'), { pega: true, com: 'computador', devolver: false })
  assert.equal(s.chamadas.length, 0)
})

test('obra sem repositório no GitHub ainda: não há nuvem possível, então pode ligar', async () => {
  const v = criarVez(base({ repoDe: () => null, buscar: servidorFalso({}).buscar }))
  assert.equal(v.podeLigar('agenda'), true)
})

test('com a nuvem ligada, só liga depois de pegar a vez; com a nuvem trabalhando, espera', async () => {
  let resposta = { pega: false, com: 'nuvem', devolver: true }
  const s = servidorFalso({ pegar: () => resposta })
  const v = criarVez(base({ buscar: s.buscar }))
  assert.equal(v.podeLigar('agenda'), false)
  assert.deepEqual(await v.pedir('agenda'), resposta)
  assert.equal(v.podeLigar('agenda'), false)
  assert.equal(v.estado('agenda').com, 'nuvem')
  resposta = { pega: true, com: 'computador', devolver: false }
  await v.pedir('agenda')
  assert.equal(v.podeLigar('agenda'), true)
  assert.deepEqual(s.chamadas[0].corpo, { email: 'ana@loja.com', computador_hash: 'a'.repeat(64), obra_id: idDaObra('ana/agenda-barbearia'), lugar: 'computador' })
  assert.equal(s.chamadas[0].dispositivo, 'tok')
})

test('a vez pega vale por pouco tempo sem batida (o computador pode ter dormido)', async () => {
  let t = Date.parse('2026-12-07T12:00:00Z')
  const v = criarVez(base({ buscar: servidorFalso({ pegar: { pega: true, com: 'computador', devolver: false } }).buscar, agora: () => new Date(t) }))
  await v.pedir('agenda')
  assert.equal(v.podeLigar('agenda'), true)
  t += 2 * 60_000 + 31_000
  assert.equal(v.podeLigar('agenda'), false)
})

test('sem internet ou servidor fora: o computador segue (a nuvem nunca pega a obra sem o servidor)', async () => {
  const v = criarVez(base({ buscar: servidorFalso({ pegar: new Error('rede') }).buscar }))
  assert.deepEqual(await v.pedir('agenda'), { pega: true, com: 'computador', devolver: false, semServidor: true })
  assert.equal(v.podeLigar('agenda'), true)
})

test('acompanhar: bate o ponto das obras rodando e para a que perdeu a vez', async () => {
  const s = servidorFalso({ bater: (c) => ({ com_a_obra: c.obra_id !== idDaObra('ana/perdida'), devolver: false }) })
  const paradas = []
  const v = criarVez(base({ buscar: s.buscar, repoDe: (p) => `ana/${p}` }))
  await v.bater(['agenda', 'perdida'], (p) => paradas.push(p))
  assert.deepEqual(paradas, ['perdida'])
  assert.equal(v.podeLigar('agenda'), true)
  assert.equal(v.podeLigar('perdida'), false)
})

test('batida sem servidor não para a obra', async () => {
  const paradas = []
  const v = criarVez(base({ buscar: servidorFalso({ bater: new Error('rede') }).buscar }))
  await v.bater(['agenda'], (p) => paradas.push(p))
  assert.deepEqual(paradas, [])
})

test('soltar avisa o servidor e esquece a vez guardada', async () => {
  const s = servidorFalso({ pegar: { pega: true, com: 'computador', devolver: false }, soltar: { ok: true } })
  const v = criarVez(base({ buscar: s.buscar }))
  await v.pedir('agenda')
  await v.soltar('agenda')
  assert.equal(s.chamadas.at(-1).rota, 'soltar')
  assert.equal(v.podeLigar('agenda'), false)
})

test('repoDaPasta: lê o origin do .git/config da obra (sem rodar git); sem .git ou sem GitHub: null', () => {
  const fs = require('node:fs'); const os = require('node:os'); const path = require('node:path')
  const { repoDaPasta } = require('./vez.cjs')
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-vez-git-'))
  assert.equal(repoDaPasta(d), null)
  fs.mkdirSync(path.join(d, '.git'))
  fs.writeFileSync(path.join(d, '.git', 'config'), '[core]\n\tbare = false\n[remote "upstream"]\n\turl = https://github.com/outro/x.git\n[remote "origin"]\n\turl = https://github.com/Ana/agenda.git\n\tfetch = +refs/heads/*:refs/remotes/origin/*\n')
  assert.equal(repoDaPasta(d), 'Ana/agenda')
  fs.writeFileSync(path.join(d, '.git', 'config'), '[remote "origin"]\n\turl = https://gitlab.com/ana/agenda.git\n')
  assert.equal(repoDaPasta(d), null)
})

test('ao pegar a vez, traz o estado da obra do GitHub antes de liberar; falhou ao trazer: ainda não libera', async () => {
  const ordem = []
  let falha = true
  const estado = { trazer: async (d) => { ordem.push(`trazer:${d}`); if (falha) throw new Error('git') ; return { ok: true } }, guardar: async (d, l) => { ordem.push(`guardar:${d}:${l}`) }, puxar: async (d) => { ordem.push(`puxar:${d}`) } }
  const v = criarVez(base({ buscar: servidorFalso({ pegar: { pega: true, com: 'computador', devolver: false }, soltar: { ok: true } }).buscar, estado, dirDe: (p) => `/obras/${p}` }))
  await v.pedir('agenda')
  assert.equal(v.podeLigar('agenda'), false)
  falha = false
  await v.pedir('agenda')
  assert.equal(v.podeLigar('agenda'), true)
  assert.deepEqual(ordem, ['trazer:/obras/agenda', 'trazer:/obras/agenda', 'puxar:/obras/agenda'])
  await v.soltar('agenda')
  assert.equal(ordem.at(-1), 'guardar:/obras/agenda:computador')
})

test('guardar fora da linha (fechar o Atlas, computador dormindo): só quando a nuvem não está com a obra', async () => {
  const guardados = []
  let com = null
  const estado = { trazer: async () => ({ ok: true }), guardar: async (d) => { guardados.push(d) }, puxar: async () => {} }
  const s = servidorFalso({ ver: () => ({ com }) })
  const v = criarVez(base({ buscar: s.buscar, estado, dirDe: (p) => `/obras/${p}` }))
  await v.guardar(['agenda'])
  com = 'nuvem'
  await v.guardar(['agenda'])
  com = 'computador'
  await v.guardar(['agenda'])
  assert.deepEqual(guardados, ['/obras/agenda', '/obras/agenda'])
})

test('guardar sem servidor: não guarda (não dá para saber se a nuvem está trabalhando)', async () => {
  const guardados = []
  const estado = { trazer: async () => ({ ok: true }), guardar: async (d) => { guardados.push(d) }, puxar: async () => {} }
  const v = criarVez(base({ buscar: servidorFalso({ ver: new Error('rede') }).buscar, estado }))
  await v.guardar(['agenda'])
  assert.deepEqual(guardados, [])
})

test('TALKIN (15/12/2026): a main daqui ficou para trás da nuvem e não deu para trazer: NÃO libera a linha (ela refaria o que a nuvem já fez)', async () => {
  let atrasada = true
  const estado = { trazer: async () => ({ ok: true }), guardar: async () => {}, puxar: async () => (atrasada ? { ok: false, andou: false, motivo: 'mexido', atrasada: true } : { ok: true, andou: true }) }
  const v = criarVez(base({ buscar: servidorFalso({ pegar: { pega: true, com: 'computador', devolver: false } }).buscar, estado }))
  const r = await v.pedir('agenda')
  assert.equal(r.pega, false)
  assert.equal(r.motivo, 'main-atrasada')
  assert.equal(v.podeLigar('agenda'), false)
  atrasada = false
  await v.pedir('agenda')
  assert.equal(v.podeLigar('agenda'), true)
  // Outro ramo sem atraso (a linha parou no meio de um andar e a nuvem não andou): libera como sempre.
  estado.puxar = async () => ({ ok: false, andou: false, motivo: 'outro-ramo', atrasada: false })
  assert.equal((await v.pedir('agenda')).pega, true)
})

test('situacao: devolve o que a última conversa com o servidor disse (a tela sabe se está trazendo do GitHub)', async () => {
  const estado = { trazer: async () => ({ ok: true }), guardar: async () => {}, puxar: async () => ({ ok: false, andou: false, motivo: 'separou', atrasada: true }) }
  const v = criarVez(base({ buscar: servidorFalso({ pegar: { pega: true, com: 'computador', devolver: false } }).buscar, estado, dirDe: (p) => `/obras/${p}` }))
  assert.equal(v.situacao('agenda'), null)
  await v.pedir('agenda')
  assert.deepEqual({ trazendo: v.situacao('agenda').trazendo, motivo: v.situacao('agenda').motivo }, { trazendo: true, motivo: 'main-atrasada' })
})

// Luiz, 18/12/2026 19h15 (opção A): ao abrir o Atlas, saber se a nuvem está com a obra AGORA, sem pedir a vez de volta.
test('ver: diz quem está com a obra agora sem pegar a vez; sem servidor ou sem nuvem, null', async () => {
  const s = servidorFalso({ ver: { com: 'nuvem', devolvendo: false } })
  const v = criarVez(base({ buscar: s.buscar }))
  assert.deepEqual(await v.ver('agenda'), { com: 'nuvem', devolvendo: false })
  assert.deepEqual(s.chamadas.map((c) => c.rota), ['ver'])
  assert.equal(await criarVez(base({ buscar: servidorFalso({ ver: new Error('rede') }).buscar })).ver('agenda'), null)
  assert.equal(await criarVez(base({ ligada: () => false, buscar: s.buscar })).ver('agenda'), null)
})

// Igor (25/12/2026 11h38, Amicci Partners): "main-atrasada" com a main daqui e a do GitHub no mesmo commit. Qualquer erro ao
// buscar o que a nuvem fez (git que falha, rede, permissão da pasta) virava "main atrasada". Agora o motivo é o de verdade e o
// erro do git fica guardado para a tela e a Ajuda.
test('erro ao buscar do GitHub não é "main atrasada": motivo trazer-falhou com o erro do git', async () => {
  const estado = { trazer: async () => { throw new Error("fatal: detected dubious ownership in repository at 'C:/Users/igor/Atlas/Obras/x'") }, guardar: async () => {}, puxar: async () => ({ ok: true, andou: false }) }
  const v = criarVez(base({ buscar: servidorFalso({ pegar: { pega: true, com: 'computador', devolver: false } }).buscar, estado, dirDe: (p) => `/obras/${p}` }))
  const r = await v.pedir('agenda')
  assert.equal(r.pega, false)
  assert.equal(r.motivo, 'trazer-falhou')
  assert.match(v.situacao('agenda').erro, /dubious ownership/)
})

// Igor (26/12/2026 07h23): "Continuar obra" falhava sempre e a tela mandava fechar programas; o GitHub tinha saído do computador.
test('falha ao buscar do GitHub: diz a causa certa (GitHub desligado, sem internet, pasta em uso, outra) e guarda o erro de verdade do git', async () => {
  const casos = [
    ["fatal: could not read Username for 'https://github.com': terminal prompts disabled", 'trazer-sem-github'],
    ["remote: Repository not found.\nfatal: repository 'https://github.com/a/b/' not found", 'trazer-sem-github'],
    ["fatal: Authentication failed for 'https://github.com/a/b/'", 'trazer-sem-github'],
    ["fatal: unable to access 'https://github.com/a/b/': Could not resolve host: github.com", 'trazer-sem-internet'],
    ["fatal: Unable to create 'C:/x/.git/index.lock': File exists.", 'main-atrasada'],
    ["error: unable to unlink old 'src/a.ts': Permission denied", 'main-atrasada'],
    ['fatal: detected dubious ownership in repository', 'trazer-falhou'],
  ]
  for (const [detalhe, causa] of casos) {
    const estado = { trazer: async () => {}, guardar: async () => {}, puxar: async () => { const e = new Error('estado-git'); e.detalhe = detalhe; throw e } }
    const v = criarVez(base({ buscar: servidorFalso({ pegar: { pega: true, com: 'computador', devolver: false } }).buscar, estado, dirDe: (p) => `/obras/${p}` }))
    const r = await v.pedir('agenda')
    assert.equal(r.causa, causa, detalhe)
    assert.equal(r.erro.slice(0, 12), detalhe.slice(0, 12))
  }
})

test('conta do GitHub da obra: o dono do repositório; endereço estranho não vira nome', () => {
  const { contaDoRepo } = require('./vez.cjs')
  assert.equal(contaDoRepo('igor-exemplo/gestao'), 'igor-exemplo')
  for (const x of [null, '', 'a b/c', '<x>/y', '-']) assert.equal(contaDoRepo(x), null)
})

// FIO (Luiz, 27/12/2026 04h16): a mudança de aparência terminou e o conserto começou em seguida. O computador pegou a vez às
// 04:16:39.1 e o "soltar" da linha antiga, que ainda guardava o estado no GitHub, chegou às 04:16:39.7. Na batida seguinte a obra
// não era mais dele e a linha foi derrubada ("Você pausou a obra").
test('uma linha terminou e outra começou em seguida: o soltar atrasado da antiga não tira a vez da nova', async () => {
  let soltarGuardar; const guardando = new Promise((ok) => { soltarGuardar = ok })
  const estado = { trazer: async () => ({ ok: true }), puxar: async () => ({}), guardar: () => guardando }
  const s = servidorFalso({ pegar: { pega: true, com: 'computador', devolver: false }, soltar: { ok: true } })
  const v = criarVez(base({ buscar: s.buscar, estado }))
  await v.pedir('agenda')
  const antiga = v.soltar('agenda')
  const nova = v.pedir('agenda')
  soltarGuardar(); await antiga; await nova
  assert.deepEqual(s.chamadas.map((c) => c.rota), ['pegar', 'pegar'], 'a vez continua com o computador: nada a soltar')
  assert.equal(v.podeLigar('agenda'), true)
  await v.soltar('agenda'); assert.equal(s.chamadas.at(-1).rota, 'soltar', 'sem ninguém depois, solta')
})
test('a batida diz que a obra não é mais daqui, mas ninguém está com ela: pega de volta e a linha segue', async () => {
  const paradas = []
  const s = servidorFalso({ pegar: { pega: true, com: 'computador', devolver: false }, bater: { com_a_obra: false, devolver: false } })
  const v = criarVez(base({ buscar: s.buscar }))
  await v.pedir('agenda'); await v.bater(['agenda'], (p) => paradas.push(p))
  assert.deepEqual(paradas, []); assert.equal(v.podeLigar('agenda'), true)
})
test('a batida diz que a obra é da nuvem, ou o computador dormiu e a nuvem pode ter andado: para a linha', async () => {
  let t = Date.parse('2026-12-27T07:00:00Z'); let pegar = { pega: false, com: 'nuvem', devolver: true }; const paradas = []
  const s = servidorFalso({ pegar: () => pegar, bater: { com_a_obra: false, devolver: false } })
  const v = criarVez(base({ buscar: s.buscar, agora: () => new Date(t) }))
  pegar = { pega: true, com: 'computador', devolver: false }; await v.pedir('agenda')
  pegar = { pega: false, com: 'nuvem', devolver: true }; await v.bater(['agenda'], (p) => paradas.push(p)); assert.deepEqual(paradas, ['agenda'])
  pegar = { pega: true, com: 'computador', devolver: false }; await v.pedir('agenda'); t += 10 * 60_000
  await v.bater(['agenda'], (p) => paradas.push(p)); assert.deepEqual(paradas, ['agenda', 'agenda'])
})
