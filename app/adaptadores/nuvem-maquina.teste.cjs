'use strict'
// M96: a máquina da nuvem (.claude/hooks/nuvem-maquina.cjs) e as cópias do kit que precisam ficar iguais às do app.
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const RAIZ = path.resolve(__dirname, '..', '..')
const { rodar, montarPlugin, argsDaLinha } = require('../../.claude/hooks/nuvem-maquina.cjs')

test('as cópias do kit estão em dia: estado da obra igual ao do app e as ferramentas iguais às da linha do computador', () => {
  assert.equal(fs.readFileSync(path.join(RAIZ, '.claude/hooks/estado-obra.cjs'), 'utf8'), fs.readFileSync(path.join(RAIZ, 'app/adaptadores/estado-obra.cjs'), 'utf8'), 'rode: node scripts/gerar-kit-embutido.mjs')
  assert.equal(fs.readFileSync(path.join(RAIZ, '.claude/hooks/atividade-obra.cjs'), 'utf8'), fs.readFileSync(path.join(RAIZ, 'app/adaptadores/atividade-obra.cjs'), 'utf8'), 'rode: node scripts/gerar-kit-embutido.mjs')
  const f = JSON.parse(fs.readFileSync(path.join(RAIZ, '.claude/hooks/nuvem-ferramentas.json'), 'utf8'))
  const c = require('./construcao.cjs')
  assert.equal(f.linha, c.FERRAMENTAS_LINHA, 'rode: node scripts/gerar-kit-embutido.mjs')
  assert.equal(f.negadas, c.FERRAMENTAS_NEGADAS)
  assert.deepEqual(f.semConfig, c.ARGS_SEM_CONFIG_DE_PROJETO)
})

test('montarPlugin: o kit vira plugin com os caminhos dos scripts apontando para ele e o hooks.json do canteiro', () => {
  const kit = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-kit-'))
  fs.mkdirSync(path.join(kit, '.claude', 'skills', 'construir'), { recursive: true })
  fs.mkdirSync(path.join(kit, '.claude', 'hooks'), { recursive: true })
  fs.writeFileSync(path.join(kit, '.claude', 'skills', 'construir', 'SKILL.md'), 'Rode `node .claude/hooks/etapa.cjs` e leia .claude/skills/x.\n')
  fs.writeFileSync(path.join(kit, '.claude', 'hooks', 'evento.cjs'), 'x')
  const destino = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-pl-')), 'plugin')
  montarPlugin(kit, destino)
  const raiz = destino.split(path.sep).join('/')
  assert.match(fs.readFileSync(path.join(destino, 'skills', 'construir', 'SKILL.md'), 'utf8'), new RegExp(`node "${raiz}/hooks/etapa.cjs"`))
  assert.ok(fs.existsSync(path.join(destino, '.claude-plugin', 'plugin.json')))
  assert.ok(JSON.parse(fs.readFileSync(path.join(destino, 'hooks', 'hooks.json'), 'utf8')).hooks.Stop)
})

test('argsDaLinha: mesmas regras do computador, com os scripts do kit pelo caminho exato e o plugin', () => {
  const a = argsDaLinha('/tmp/p', { linha: 'Read,Bash(git status)', negadas: 'Bash(env)', semConfig: ['--setting-sources', 'user'] })
  assert.deepEqual(a.slice(0, 6), ['-p', '--output-format', 'stream-json', '--verbose', '--permission-mode', 'acceptEdits'])
  assert.ok(a.includes('--setting-sources'))
  assert.match(a[a.indexOf('--allowedTools') + 1], /^Read,Bash\(git status\),Bash\(node "\/tmp\/p\/hooks\/etapa\.cjs":\*\)/)
  assert.equal(a[a.indexOf('--disallowedTools') + 1], 'Bash(env)')
  assert.equal(a.at(-1), '/tmp/p')
})

/** Um servidor do Atlas falso, uma linha de produção falsa e um relógio que anda quando a máquina espera. */
function montar({ falas = [], pegar = { pega: true }, bater = () => ({ com_a_obra: true, devolver: false }), codigoLinha = 0, saidaLinha = '', terminaSozinha = true, envios = ['a'], dir = '/repo', tarefa = { tipo: null } } = {}) {
  const kit = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-kit-'))
  fs.mkdirSync(path.join(kit, '.claude', 'hooks'), { recursive: true })
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-tmp-'))
  const rotas = []; const comandos = []; const estado = []; const atividades = []
  let t = 0; let parada = false; let terminar
  let ienvio = 0
  const d = {
    api: 'https://api.test', chave: 'an_x', dir, kitRaiz: kit, tmp, envBase: { PATH: '/bin' },
    ferramentas: { linha: 'Read', negadas: 'Bash(env)', semConfig: [] },
    buscar: async (url, init) => {
      const rota = new URL(url).pathname
      rotas.push(rota)
      if (rota.endsWith('/atividade')) atividades.push(JSON.parse(init.body).linhas)
      if (rota.endsWith('/status')) atividades.push({ status: JSON.parse(init.body) })
      if (rota.endsWith('/teste')) atividades.push({ teste: JSON.parse(init.body).teste })
      const r = rota.endsWith('/pegar') ? pegar : rota.endsWith('/bater') ? bater(t) : rota.endsWith('/token') ? { token: 'ghs_curta' } : rota.endsWith('/tarefa') ? (Array.isArray(tarefa) ? tarefa.shift() || { tipo: null } : tarefa) : { ok: true }
      return { ok: true, status: 200, json: async () => r }
    },
    estado: { trazer: async (dir) => { estado.push(`trazer:${dir}`) }, guardar: async (dir, l) => { estado.push(`guardar:${dir}:${l}`) } },
    rodar: async (cmd, args) => { comandos.push([cmd, ...args].join(' ')); if (args[0] === 'ls-remote') return { codigo: 0, saida: envios[Math.min(ienvio++, envios.length - 1)] }; return { codigo: 0, saida: '' } },
    iniciarClaude: (args, op) => {
      comandos.push(`claude ${op.entrada}`)
      if (falas.length && op.onLinha) setImmediate(() => { for (const f of falas) op.onLinha(JSON.stringify(f)) })
      const fimLinha = new Promise((r) => { terminar = r })
      if (terminaSozinha) setImmediate(() => terminar({ codigo: codigoLinha, saida: saidaLinha }))
      return { parar: () => { parada = true; terminar({ codigo: null, saida: '' }) }, fim: fimLinha }
    },
    esperar: async (ms) => { t += ms; await new Promise((r) => setImmediate(r)) },
    agora: () => new Date(t), log: () => {},
  }
  return { d, rotas, comandos, estado, atividades, foiParada: () => parada, tmp }
}

test('com o computador trabalhando, a nuvem sai sem gastar nada', async () => {
  const m = montar({ pegar: { pega: false, com: 'computador' } })
  assert.deepEqual(await rodar(m.d), { motivo: 'computador' })
  assert.deepEqual(m.rotas, ['/nuvem/maquina/vez/pegar'])
  assert.equal(m.comandos.length, 0)
})

test('o caminho todo: pega a vez, liga o gh com a chave curta, traz o estado, roda /construir, guarda o estado e solta a vez', async () => {
  const m = montar()
  assert.deepEqual(await rodar(m.d), { motivo: 'concluiu' })
  assert.deepEqual(m.rotas, ['/nuvem/maquina/vez/pegar', '/nuvem/maquina/token', '/nuvem/maquina/tarefa', '/nuvem/maquina/vez/soltar'])
  assert.deepEqual(m.comandos.slice(0, 3), ['gh auth setup-git', 'git checkout -q main', 'git pull -q --ff-only origin main'])
  assert.ok(m.comandos.includes('claude /construir'))
  assert.deepEqual(m.estado, ['trazer:/repo', 'guardar:/repo:nuvem'])
  assert.match(fs.readFileSync(path.join(m.tmp, 'gh', 'hosts.yml'), 'utf8'), /oauth_token: ghs_curta/)
})

// Luiz, 11/12/2026 12h43: a nuvem fez as correções do andar 4 e encerrou ("concluiu") sem seguir para o andar 5.
// Igual ao computador: enquanto cada rodada deixa trabalho novo no GitHub, roda /construir de novo (do main atualizado).
test('a rodada deixou trabalho novo no GitHub: roda /construir de novo; rodada sem nada novo: termina', async () => {
  const m = montar({ envios: ['a', 'b', 'b', 'b'] })
  assert.deepEqual(await rodar(m.d), { motivo: 'concluiu' })
  assert.equal(m.comandos.filter((c) => c === 'claude /construir').length, 2)
  // uma por rodada + uma no fim, para a etapa e a porcentagem que vão para o celular saírem do main mais novo
  assert.equal(m.comandos.filter((c) => c === 'git pull -q --ff-only origin main').length, 3)
  assert.deepEqual(m.estado, ['trazer:/repo', 'guardar:/repo:nuvem'])
  assert.equal(m.rotas.at(-1), '/nuvem/maquina/vez/soltar')
})

test('as rodadas param num limite (nunca gasta minutos sem fim)', async () => {
  let n = 0
  const m = montar({ envios: Array.from({ length: 200 }, () => String(n++)) })
  assert.deepEqual(await rodar(m.d), { motivo: 'concluiu' })
  assert.equal(m.comandos.filter((c) => c === 'claude /construir').length, 20)
})

// Luiz, 11/12/2026 13h56: na nuvem o celular também vê cada ação ao vivo (mesmas frases do computador).
test('na nuvem, as ações do Claude vão para o celular (frase simples e o arquivo da obra, nunca o comando)', async () => {
  const uso = (name, input) => ({ type: 'assistant', message: { content: [{ type: 'tool_use', name, input } ] } })
  const m = montar({ terminaSozinha: false, bater: (t) => ({ com_a_obra: t < 60_000, devolver: false }), falas: [uso('Write', { file_path: '/home/runner/work/talkin-app/talkin-app/src/telas/Reuniao.tsx' }), uso('Bash', { command: 'TOKEN=x npm test' })] })
  m.d.dir = '/home/runner/work/talkin-app/talkin-app'
  await rodar(m.d)
  const ultima = m.atividades.at(-1)
  assert.ok(ultima, 'mandou a atividade')
  assert.deepEqual(ultima.map((l) => ({ ic: l.ic, txt: l.txt, ...(l.arq ? { arq: l.arq } : {}) })), [
    { ic: 'escrever', txt: 'Escrevendo o código', arq: 'src/telas/Reuniao.tsx' },
    { ic: 'trabalhar', txt: 'Trabalhando na obra' },
  ])
  assert.ok(!JSON.stringify(m.atividades).includes('TOKEN'))
})

test('a cota do Claude acabou: o motivo é cota (o servidor dá a partida de novo quando renovar)', async () => {
  const m = montar({ codigoLinha: 1, saidaLinha: 'Claude AI usage limit reached|1765220400' })
  assert.deepEqual(await rodar(m.d), { motivo: 'cota' })
  assert.equal(m.estado.at(-1), 'guardar:/repo:nuvem')
})

test('o computador pediu a obra de volta: espera o próximo envio ao GitHub (fim do passo), para, guarda e solta', async () => {
  const m = montar({ terminaSozinha: false, bater: (t) => ({ com_a_obra: true, devolver: t >= 120_000 }), envios: ['a', 'a', 'a', 'b'] })
  assert.deepEqual(await rodar(m.d), { motivo: 'devolveu' })
  assert.equal(m.foiParada(), true)
  assert.deepEqual(m.estado, ['trazer:/repo', 'guardar:/repo:nuvem'])
  assert.equal(m.rotas.at(-1), '/nuvem/maquina/vez/soltar')
})

test('devolvendo sem nenhum envio: para no máximo em 10 minutos', async () => {
  const m = montar({ terminaSozinha: false, bater: () => ({ com_a_obra: true, devolver: true }), envios: ['a'] })
  assert.deepEqual(await rodar(m.d), { motivo: 'devolveu' })
  assert.ok(m.rotas.filter((r) => r.endsWith('/bater')).length >= 10)
})

test('perdeu a vez (o servidor deu a obra ao computador): para na hora', async () => {
  const m = montar({ terminaSozinha: false, bater: () => ({ com_a_obra: false }) })
  assert.deepEqual(await rodar(m.d), { motivo: 'perdeu-a-vez' })
  assert.equal(m.foiParada(), true)
})

// ── Parte 8: código aberto por um tempo. A própria máquina confere as senhas antes (tudo o que já foi guardado no GitHub). ──
const { conferirParaAbrir, abrirSeLimpo } = require('../../.claude/hooks/nuvem-maquina.cjs')
const gitFalso = (respostas) => async (cmd, args) => {
  const k = args.join(' ')
  for (const [p, v] of Object.entries(respostas)) if (k.startsWith(p)) return v
  return { codigo: 1, saida: '' }
}
test('conferirParaAbrir: histórico limpo', async () => {
  const r = await conferirParaAbrir({ dir: '/x', rodar: gitFalso({ 'log --all --name-only': { codigo: 0, saida: 'src/App.tsx\n.env.example\nREADME.md\n' }, 'log --all -p': { codigo: 0, saida: '+const a = 1\n+VITE_SUPABASE_URL=https://x.supabase.co\n' } }) })
  assert.deepEqual(r, { limpo: true, achados: [] })
})
test('conferirParaAbrir: .env guardado um dia (mesmo apagado depois) ou chave no histórico: não abre', async () => {
  const comEnv = await conferirParaAbrir({ dir: '/x', rodar: gitFalso({ 'log --all --name-only': { codigo: 0, saida: 'src/App.tsx\n.env\n' }, 'log --all -p': { codigo: 0, saida: '+x\n' } }) })
  assert.equal(comEnv.limpo, false)
  const comChave = await conferirParaAbrir({ dir: '/x', rodar: gitFalso({ 'log --all --name-only': { codigo: 0, saida: 'src/pagar.ts\n' }, 'log --all -p': { codigo: 0, saida: `+const k = "sk_live_${'a'.repeat(24)}"\n` } }) })
  assert.equal(comChave.limpo, false)
  const planilha = await conferirParaAbrir({ dir: '/x', rodar: gitFalso({ 'log --all --name-only': { codigo: 0, saida: 'planilha/clientes.xlsx\n' }, 'log --all -p': { codigo: 0, saida: '' } }) })
  assert.equal(planilha.limpo, false)
})
test('conferirParaAbrir: git falhou = não abre (na dúvida, fechado)', async () => {
  assert.equal((await conferirParaAbrir({ dir: '/x', rodar: gitFalso({}) })).limpo, false)
})
test('abrirSeLimpo: manda o resultado ao servidor (quem abre é o servidor, pelo app do Atlas)', async () => {
  const chamadas = []
  const buscar = async (url, op) => { chamadas.push({ url, corpo: JSON.parse(op.body), chave: op.headers['X-Atlas-Nuvem'] }); return new Response(JSON.stringify({ aberto_ate: '2027-01-01T03:00:00.000Z' }), { status: 200 }) }
  const r = await abrirSeLimpo({ api: 'https://api.test', chave: 'an_x', dir: '/x', buscar, log: () => {}, rodar: gitFalso({ 'log --all --name-only': { codigo: 0, saida: 'a.ts\n' }, 'log --all -p': { codigo: 0, saida: '+a\n' } }) })
  assert.deepEqual(chamadas, [{ url: 'https://api.test/nuvem/maquina/abrir', corpo: { limpo: true }, chave: 'an_x' }])
  assert.equal(r.limpo, true)
})

// Luiz, 11/12/2026 16h46: com o notebook desligado o celular mostrava "Etapa 6 · 50%" e a nuvem já estava no andar 9.
// A nuvem também conta ao celular a etapa e a porcentagem, lidas do PLAN.md (a mesma conta do painel).
test('a nuvem manda a etapa e a porcentagem da obra para o celular depois de cada rodada', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-obra-'))
  fs.writeFileSync(path.join(dir, 'PLAN.md'), '## Milestone 1 — Base\npeso: 1\n- [x] a\n\n## Milestone 2 — Relatório\npeso: 1\n- [x] b\n- [ ] c\n\n## Milestone 3 — Voz\npeso: 2\n- [ ] d\n')
  const m = montar({ dir })
  assert.deepEqual(await rodar(m.d), { motivo: 'concluiu' })
  const st = m.atividades.filter((x) => x && x.status).map((x) => x.status)
  assert.ok(st.length >= 1)
  assert.deepEqual(st.at(-1), { percentual: 37.5, etapa_numero: 2, etapa_rotulo: 'Relatório', total_etapas: 3 })
  assert.ok(m.rotas.indexOf('/nuvem/maquina/status') < m.rotas.lastIndexOf('/nuvem/maquina/vez/soltar'))
})

// Luiz, 11/12/2026 18h57: "Só fazer funcionar mesmo com o computador desligado". Com um "Testar a ideia" esperando, a nuvem roda o
// teste (o mesmo motor do notebook) em vez do /construir, publica o resumo para o celular e guarda o estado no GitHub.
test('tarefa "testar": roda o teste com o Claude da nuvem (modelo rápido, sem ferramentas), publica e guarda; não roda /construir', async () => {
  const m = montar({ tarefa: { tipo: 'testar', quantidade: 100, mesmos: false, proximo: 2 } })
  const vistos = []
  m.d.testarNuvem = async ({ tarefa, disparo, publicar, bater }) => {
    vistos.push(tarefa)
    assert.equal(await disparo.perguntar(null, 'oi'), 'resposta')
    await publicar({ testes: [{ n: 2, estado: 'pronto' }] })
    await bater()
    return { n: 2, estado: 'pronto' }
  }
  m.d.iniciarClaude = (args, op) => { m.comandos.push(`claude ${args.join(' ')} <${op.entrada}>`); return { parar: () => {}, fim: Promise.resolve({ codigo: 0, saida: JSON.stringify({ type: 'result', is_error: false, result: 'resposta' }) }) } }
  assert.deepEqual(await rodar(m.d), { motivo: 'concluiu' })
  assert.deepEqual(vistos, [{ tipo: 'testar', quantidade: 100, mesmos: false, proximo: 2 }])
  const c = m.comandos.find((x) => x.startsWith('claude -p'))
  assert.match(c, /--output-format json/)
  assert.match(c, /--model claude-haiku-5-5/)
  assert.match(c, /--disallowedTools \S*Bash/)
  assert.match(c, /<oi>$/)
  assert.ok(!m.comandos.includes('claude /construir'))
  assert.deepEqual(m.atividades.find((x) => x.teste).teste, { testes: [{ n: 2, estado: 'pronto' }] })
  assert.deepEqual(m.estado, ['trazer:/repo', 'guardar:/repo:nuvem'])
  assert.equal(m.rotas.at(-1), '/nuvem/maquina/vez/soltar')
})

test('tarefa "testar" com a cota do Claude acabando: o disparo avisa "claude-cota" e a nuvem termina como cota', async () => {
  const m = montar({ tarefa: { tipo: 'testar', quantidade: 100, mesmos: false, proximo: 1 } })
  m.d.iniciarClaude = () => ({ parar: () => {}, fim: Promise.resolve({ codigo: 1, saida: 'Claude AI usage limit reached' }) })
  m.d.testarNuvem = async ({ disparo }) => { await assert.rejects(disparo.perguntar(null, 'oi'), /claude-cota/); return { n: 1, estado: 'pausado-cota' } }
  assert.deepEqual(await rodar(m.d), { motivo: 'cota' })
})

// Luiz, 11/12/2026 21h26: "A entrevista com o agente não está funcionando ... Ficou ali pensando, sem resposta" (notebook desligado).
// A nuvem responde as perguntas na ordem e fica uns minutos esperando a próxima (a conversa segue sem esperar outra partida).
test('tarefa "entrevistar": responde as perguntas na ordem, espera a próxima um tempo, guarda e solta; não roda /construir', async () => {
  const fila = [
    { tipo: 'entrevistar', teste: 1, agente: 'a0012', pergunta: 'Por que não usaria?' },
    { tipo: null }, { tipo: null },
    { tipo: 'entrevistar', teste: 1, agente: 'a0012', pergunta: 'Quanto pagaria?' },
  ]
  const m = montar({ tarefa: fila })
  const vistos = []
  m.d.entrevistarNuvem = async ({ tarefa, disparo, publicar }) => {
    vistos.push(tarefa.pergunta)
    assert.equal(await disparo.perguntar(null, 'oi'), 'resposta')
    await publicar({ testes: [], entrevistas: { 1: {} } })
    return { ok: true, resposta: 'r' }
  }
  m.d.iniciarClaude = (args, op) => { m.comandos.push(`claude ${args.join(' ')} <${op.entrada}>`); return { parar: () => {}, fim: Promise.resolve({ codigo: 0, saida: JSON.stringify({ type: 'result', is_error: false, result: 'resposta' }) }) } }
  assert.deepEqual(await rodar(m.d), { motivo: 'concluiu' })
  assert.deepEqual(vistos, ['Por que não usaria?', 'Quanto pagaria?'])
  assert.ok(!m.comandos.some((c) => c.includes('/construir')))
  assert.ok(m.rotas.filter((r) => r === '/nuvem/maquina/teste').length >= 2)
  assert.deepEqual(m.estado, ['trazer:/repo', 'guardar:/repo:nuvem'])
  assert.equal(m.rotas.at(-1), '/nuvem/maquina/vez/soltar')
})

test('tarefa "entrevistar" que não deu certo (agente sumido): a nuvem não trava e termina como erro', async () => {
  const m = montar({ tarefa: [{ tipo: 'entrevistar', teste: 1, agente: 'a9999', pergunta: 'Oi?' }] })
  m.d.entrevistarNuvem = async () => ({ ok: false, motivo: 'agente-invalido' })
  assert.deepEqual(await rodar(m.d), { motivo: 'erro' })
  assert.equal(m.rotas.at(-1), '/nuvem/maquina/vez/soltar')
})

// Luiz, 11/12/2026 20h08: "Vamos fazer o colocar no ar na nuvem". Com um "Colocar no ar" esperando, a nuvem roda o mesmo motor
// do notebook com as chaves liberadas (só para as ferramentas, nunca para o Claude), conta o andamento ao celular e guarda o estado.
test('tarefa "publicar": roda o colocar no ar com as chaves só nas ferramentas, manda o andamento e guarda; não roda /construir', async () => {
  const m = montar({ tarefa: { tipo: 'publicar', acao: 'colocar', nome: 'agenda-da-ana', email_dono: 'ana@loja.com' } })
  m.d.chavesNoAr = { ATLAS_VERCEL_TOKEN: 'v'.repeat(24), ATLAS_SUPABASE_TOKEN: 'sbp_' + 'a'.repeat(40) }
  const corpos = []
  const buscar = m.d.buscar
  m.d.buscar = async (url, init) => { corpos.push({ rota: new URL(url).pathname, corpo: init && init.body }); return buscar(url, init) }
  let visto = null
  m.d.noArNuvem = async (o) => {
    visto = o
    assert.equal(o.env.ATLAS_VERCEL_TOKEN, 'v'.repeat(24))
    await o.publicar({ fase: 'rodando', passos: [] })
    await o.avisar('O sistema está no ar', 'Pronto.')
    assert.equal(await o.registrar(), null)
    await o.perguntar('agenda', 'confira')
    return { fase: 'noar' }
  }
  m.d.iniciarClaude = (args, op) => { m.comandos.push({ args, env: op.env }); return { parar: () => {}, fim: Promise.resolve({ codigo: 0, saida: JSON.stringify({ type: 'result', is_error: false, result: '{}' }) }) } }
  assert.deepEqual(await rodar(m.d), { motivo: 'concluiu' })
  assert.equal(visto.tarefa.nome, 'agenda-da-ana')
  const claude = m.comandos.find((c) => c && c.env)
  assert.ok(!JSON.stringify(claude.env).includes('v'.repeat(24))) // o Claude da vistoria não vê as chaves
  assert.ok(!m.comandos.some((c) => typeof c === 'string' && c.includes('/construir')))
  assert.ok(corpos.some((c) => c.rota === '/nuvem/maquina/noar' && JSON.parse(c.corpo).noar.fase === 'rodando'))
  assert.ok(corpos.some((c) => c.rota === '/nuvem/maquina/avisar'))
  assert.deepEqual(m.estado, ['trazer:/repo', 'guardar:/repo:nuvem'])
  assert.equal(m.rotas.at(-1), '/nuvem/maquina/vez/soltar')
})

test('há um "Colocar no ar" esperando e o computador ainda está com a obra: a nuvem espera a vez em vez de ir embora (Igor, 27/12/2026)', async () => {
  const m = montar({ pegar: { pega: false, com: 'computador', esperando_publicar: true } })
  assert.deepEqual(await rodar(m.d), { motivo: 'computador' })
  assert.equal(m.d.agora().getTime(), 4 * 60_000, 'espera até 4 minutos; depois o computador publica')
  assert.ok(m.rotas.every((x) => x === '/nuvem/maquina/vez/pegar'))
  const respostas = [{ pega: false, com: 'computador', esperando_publicar: true }, { pega: true }]
  const n = montar({ tarefa: { tipo: 'publicar', acao: 'colocar' } })
  const buscar = n.d.buscar
  n.d.buscar = async (url, init) => url.endsWith('/vez/pegar') ? { ok: true, status: 200, json: async () => respostas.shift() } : buscar(url, init)
  n.d.noArNuvem = async () => ({ fase: 'noar' })
  assert.deepEqual(await rodar(n.d), { motivo: 'concluiu' })
})

// FIO (28/12/2026, 12h56): a nuvem pegou o "Publicar agora" de um sistema com robô, não podia publicar e o pedido se perdeu.
test('sistema com robô ou cobrança: a máquina avisa o servidor, para o pedido de publicar ficar com o computador', async () => {
  const pedir = async (arquivo) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-robo-'))
    if (arquivo) { fs.mkdirSync(path.dirname(path.join(dir, arquivo)), { recursive: true }); fs.writeFileSync(path.join(dir, arquivo), 'app = "x"') }
    const m = montar({ dir })
    let corpo = null
    const buscar = m.d.buscar
    m.d.buscar = async (url, init) => { if (url.endsWith('/tarefa')) corpo = JSON.parse(init.body); return buscar(url, init) }
    await rodar(m.d)
    return corpo
  }
  assert.deepEqual(await pedir('robo/fly.toml'), { so_computador: true })
  assert.deepEqual(await pedir('supabase/functions/pagamento-webhook/index.ts'), { so_computador: true })
  assert.deepEqual(await pedir(null), {})
})
