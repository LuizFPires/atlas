'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { criarNuvem, tokenDaSaida } = require('./nuvem.cjs')
const { criarCofreMemoria } = require('../cofre.cjs')

const TOKEN = 'sk-ant-oat01-' + 'A'.repeat(40) + '_b-c'
function montar({ saidaSetup = `Abra o navegador...\nSeu token: ${TOKEN}\nGuarde com cuidado.`, codigoSetup = 0, ghFalha = null, ligar = { chave: 'an_' + '1'.repeat(64), obra_id: 'g' + '0'.repeat(32), instalar_url: 'https://github.com/apps/atlas-ia/installations/new' } } = {}) {
  const dados = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-nuvem-'))
  const obra = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-nuvem-o-'))
  const gh = []; const claude = []; const servidor = []
  const cofre = criarCofreMemoria()
  const n = criarNuvem({
    dados, cofre,
    rodarClaude: async (args) => { claude.push(args); return { codigo: codigoSetup, saida: saidaSetup } },
    rodarGh: async (args, o) => { gh.push({ args, entrada: o.entrada }); if (ghFalha && args.includes(ghFalha)) return { codigo: 1, saida: 'HTTP 403' }; if (args[0] === 'api' && !args.includes('PUT')) return { codigo: 1, saida: 'Not Found' }; return { codigo: 0, saida: '' } },
    api: 'https://api.atlas.test/functions/v1/api',
    chamar: async (rota, corpo) => { servidor.push({ rota, corpo }); return rota === '/nuvem/ligar' ? ligar : rota === '/nuvem/publicar' ? { ok: true } : { app_instalado: true } },
    agora: () => new Date('2026-12-07T12:00:00Z'),
  })
  return { n, dados, obra, gh, claude, servidor, cofre }
}

test('tokenDaSaida: acha o token do Claude no meio do texto; sem token, null', () => {
  assert.equal(tokenDaSaida(`bla\n${TOKEN}\nfim`), TOKEN)
  assert.equal(tokenDaSaida('sem nada aqui'), null)
  assert.equal(tokenDaSaida(null), null)
})

// 08/12/2026 (15h39, notebook do Luiz): sem terminal o Claude Code desenha a tela com cores e quebra a chave na largura de 80.
test('tokenDaSaida: junta a chave quebrada em linhas e ignora as cores; para na linha em branco', () => {
  const longo = 'sk-ant-oat01-' + 'Ab9_-'.repeat(20) + 'ZZ'
  const quebrado = `\x1b[32m✓ Long-lived authentication token created successfully!\x1b[39m\n\nYour OAuth token (valid for 1 year):\n\n\x1b[33m${longo.slice(0, 80)}\r\n${longo.slice(80)}\x1b[39m\n\nStore this token securely.`
  assert.equal(tokenDaSaida(quebrado), longo)
  assert.equal(tokenDaSaida(`${TOKEN}\n\nStore`), TOKEN)
})

// 08/12/2026: no Windows de verdade (ConPTY) as linhas vêm por posição do cursor (ESC[3;1H), não por quebra de linha.
test('tokenDaSaida: entende a tela do terminal do Windows (linhas por posição do cursor)', () => {
  const longo = 'sk-ant-oat01-' + 'Ab9_-'.repeat(20) + 'ZZ'
  const tela = `\u001b[?25l\u001b[2J\u001b[m\u001b[HTERMINAL-OK\u001b[3;1H${longo}\u001b[5;1HStore this token.\u001b]0;C:\\node.exe\u0007\u001b[?25h`
  assert.equal(tokenDaSaida(tela), longo)
})

test('autorizar: a chave apareceu mas o Claude Code ficou parado esperando tecla: o Atlas pega a chave e encerra', async () => {
  const visto = []
  const { cofre } = montar()
  // rodarClaude de verdade recebe `pronto(saida)`: quando devolve true, o Atlas encerra o programa e segue com o que leu.
  const n2 = require('./nuvem.cjs').criarNuvem({ dados: fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-nuvem-')), cofre,
    rodarClaude: async () => { throw new Error('o setup-token tem que ir pelo terminal invisível') },
    rodarClaudeNoTerminal: async (args, o) => { const saida = `Your OAuth token:\n\n${TOKEN}\n\nStore this token securely. Press Enter`; visto.push(o.pronto(saida.slice(0, 20)), o.pronto(saida)); return { codigo: null, saida, parado: true } },
    rodarGh: async () => ({ codigo: 0, saida: '' }), chamar: async () => ({}) })
  assert.equal(await n2.autorizarClaude(), true)
  assert.deepEqual(visto, [false, true])
  assert.equal(await cofre.ler('atlas/claude-nuvem'), TOKEN)
})

test('escolha do jeito de trabalhar: começa sem escolha; "nuvem" liga, "computador" desliga; lixo é recusado', () => {
  const { n, dados } = montar()
  assert.deepEqual(n.config(), { escolha: null, ligada: false })
  n.escolher('nuvem')
  assert.deepEqual(n.config(), { escolha: 'nuvem', ligada: true })
  assert.equal(JSON.parse(fs.readFileSync(path.join(dados, 'config.json'), 'utf8')).ligada, true)
  n.escolher('computador')
  assert.equal(n.config().ligada, false)
  assert.throws(() => n.escolher('marte'), /escolha-invalida/)
})

test('autorizar o Claude uma vez: o próprio Claude Code gera a chave e ela fica só no cofre do computador', async () => {
  const { n, claude, cofre } = montar()
  assert.equal(await n.claudeAutorizado(), false)
  assert.equal(await n.autorizarClaude(), true)
  assert.deepEqual(claude, [['setup-token']])
  assert.equal(await cofre.ler('atlas/claude-nuvem'), TOKEN)
  assert.equal(await n.claudeAutorizado(), true)
  await n.esquecerClaude()
  assert.equal(await n.claudeAutorizado(), false)
})

test('o cliente não autorizou o Claude (ou fechou a janela): nada vai para o cofre', async () => {
  const { n, cofre } = montar({ saidaSetup: 'cancelado', codigoSetup: 1 })
  await assert.rejects(n.autorizarClaude(), /nuvem-claude-nao-autorizou/)
  assert.equal(await cofre.ler('atlas/claude-nuvem'), null)
})

test('ligar a obra: guarda as duas chaves no cofre do GitHub do repositório (sem mais cliques) e marca a obra', async () => {
  const { n, obra, gh, claude, servidor } = montar()
  await n.autorizarClaude()
  const r = await n.ligarObra(obra, 'ana/agenda', 'agenda-da-barbearia')
  assert.deepEqual(r, { ok: true, instalar_url: 'https://github.com/apps/atlas-ia/installations/new' })
  assert.equal(claude.length, 1)
  assert.deepEqual(gh.slice(0, 2).map((g) => g.args), [
    ['secret', 'set', 'CLAUDE_CODE_OAUTH_TOKEN', '--repo', 'ana/agenda'],
    ['secret', 'set', 'ATLAS_NUVEM_CHAVE', '--repo', 'ana/agenda'],
  ])
  // A partida (o arquivo do GitHub Actions) vai pelo próprio GitHub, sem mexer na pasta da obra; nenhum segredo dentro dele.
  const put = gh.find((g) => g.args.includes('PUT'))
  assert.deepEqual(put.args.slice(0, 4), ['api', '-X', 'PUT', 'repos/ana/agenda/contents/.github/workflows/atlas-nuvem.yml'])
  const yml = Buffer.from(put.args[put.args.indexOf('-f', 5) + 1].replace(/^content=/, ''), 'base64').toString()
  assert.match(yml, /secrets\.CLAUDE_CODE_OAUTH_TOKEN/)
  assert.ok(!yml.includes(TOKEN) && !yml.includes('an_' + '1'.repeat(64)))
  // Os segredos vão SÓ pela entrada do gh, nunca nos argumentos nem em arquivo.
  assert.equal(gh[0].entrada, TOKEN)
  assert.equal(gh[1].entrada, 'an_' + '1'.repeat(64))
  assert.deepEqual(servidor[0], { rota: '/nuvem/ligar', corpo: { repo: 'ana/agenda', obra_celular: 'agenda-da-barbearia' } })
  const marca = JSON.parse(fs.readFileSync(path.join(obra, '.atlas', 'nuvem.json'), 'utf8'))
  assert.deepEqual(marca, { versao: 3, repo: 'ana/agenda', obra_id: 'g' + '0'.repeat(32), ligadaEm: '2026-12-07T12:00:00.000Z' })
  const tudo = fs.readdirSync(obra, { recursive: true }).map((f) => { try { return fs.readFileSync(path.join(obra, f), 'utf8') } catch { return '' } }).join('\n')
  assert.ok(!tudo.includes(TOKEN) && !tudo.includes('an_' + '1'.repeat(64)))
  assert.equal(n.obraLigada(obra), true)
})

test('ligar a obra sem o Claude autorizado: para antes de mexer no GitHub', async () => {
  const { n, obra, gh } = montar()
  await assert.rejects(n.ligarObra(obra, 'ana/agenda'), /nuvem-claude-nao-autorizou/)
  assert.equal(gh.length, 0)
  assert.equal(n.obraLigada(obra), false)
})

test('o GitHub recusou guardar a chave: avisa e não marca a obra como ligada', async () => {
  const { n, obra } = montar({ ghFalha: 'ATLAS_NUVEM_CHAVE' })
  await n.autorizarClaude()
  await assert.rejects(n.ligarObra(obra, 'ana/agenda'), /nuvem-github-recusou/)
  assert.equal(n.obraLigada(obra), false)
})

test('repositório estranho: recusa sem chamar ninguém', async () => {
  const { n, obra, claude } = montar()
  await assert.rejects(n.ligarObra(obra, 'ana/../x'), /nuvem-repo-invalido/)
  assert.equal(claude.length, 0)
})

test('appInstalado: pergunta ao gh quem é o dono e ao servidor se o app do Atlas está na conta dele', async () => {
  const dados = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-nuvem-'))
  const servidor = []
  const n = criarNuvem({ dados, cofre: criarCofreMemoria(), rodarClaude: async () => ({ codigo: 1 }),
    rodarGh: async (args) => (args[0] === 'api' && args[1] === 'user' ? { codigo: 0, saida: 'Ana\n' } : { codigo: 1, saida: '' }),
    chamar: async (rota, corpo) => { servidor.push({ rota, corpo }); return { app_instalado: true, instalar_url: 'https://github.com/apps/atlas-ia/installations/new' } } })
  assert.deepEqual(await n.appInstalado(), { app_instalado: true, instalar_url: 'https://github.com/apps/atlas-ia/installations/new' })
  assert.deepEqual(servidor, [{ rota: '/nuvem/situacao', corpo: { dono: 'Ana' } }])
})

test('appInstalado sem o GitHub ligado no computador: não sabe (null), sem chamar o servidor', async () => {
  const dados = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-nuvem-'))
  let chamou = false
  const n = criarNuvem({ dados, cofre: criarCofreMemoria(), rodarClaude: async () => ({ codigo: 1 }), rodarGh: async () => ({ codigo: 1, saida: 'not logged' }), chamar: async () => { chamou = true } })
  assert.equal(await n.appInstalado(), null)
  assert.equal(chamou, false)
})

// ── M96 partes 6 a 9 ──
test('o jeito "só com o computador ligado" (sem esquecer o Claude): avisa o servidor e fica marcado aqui', async () => {
  const { n, servidor, cofre } = montar()
  n.escolher('nuvem')
  await cofre.guardar('atlas/claude-nuvem', TOKEN)
  await n.jeito('computador')
  assert.deepEqual(servidor.at(-1), { rota: '/nuvem/jeito', corpo: { jeito: 'computador' } })
  assert.deepEqual(n.config(), { escolha: 'nuvem', ligada: true, pausada: true })
  assert.equal(await n.claudeAutorizado(), true)
  await n.jeito('nuvem')
  assert.deepEqual(n.config(), { escolha: 'nuvem', ligada: true })
  await assert.rejects(n.jeito('lixo'), /escolha-invalida/)
})

test('obraDaPasta: lê a marca (repo e id); obra ligada numa versão antiga do arquivo do GitHub conta como não ligada (o Atlas liga de novo)', async () => {
  const { n, obra } = montar()
  assert.equal(n.obraDaPasta(obra), null)
  fs.mkdirSync(path.join(obra, '.atlas'), { recursive: true })
  fs.writeFileSync(path.join(obra, '.atlas', 'nuvem.json'), JSON.stringify({ versao: 1, repo: 'ana/agenda', obra_id: 'g' + '0'.repeat(32) }))
  assert.equal(n.obraLigada(obra), false)
  assert.deepEqual(n.obraDaPasta(obra), { repo: 'ana/agenda', obra_id: 'g' + '0'.repeat(32) })
})

test('mandarMinutos: um número para cada obra ligada; o servidor devolve o jeito de trabalhar trocado pelo celular', async () => {
  const servidor = []
  const dados = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-nuvem-'))
  const obra = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-nuvem-o-'))
  fs.mkdirSync(path.join(obra, '.atlas'), { recursive: true })
  fs.writeFileSync(path.join(obra, '.atlas', 'nuvem.json'), JSON.stringify({ versao: 2, repo: 'ana/agenda', obra_id: 'g' + '0'.repeat(32) }))
  const n = criarNuvem({ dados, cofre: criarCofreMemoria(), rodarClaude: async () => ({}), agora: () => new Date('2026-12-20T12:00:00Z'),
    rodarGh: async (args) => args.join(' ') === 'api user' ? { codigo: 0, saida: JSON.stringify({ login: 'ana', plan: { name: 'free' } }) } : args[1].includes('billing') ? { codigo: 0, saida: JSON.stringify({ usageItems: [{ product: 'actions', unitType: 'minutes', quantity: 580 }] }) } : { codigo: 1, saida: '' },
    chamar: async (rota, corpo) => { servidor.push({ rota, corpo }); return { ok: true, pausada: true } } })
  n.escolher('nuvem')
  const m = await n.mandarMinutos([obra, fs.mkdtempSync(path.join(os.tmpdir(), 'sem-nuvem-'))])
  assert.deepEqual(m, { usados: 580, total: 2000, sobrando: 1420, renova: '2027-01-01', estimado: false })
  assert.deepEqual(servidor, [{ rota: '/nuvem/minutos', corpo: { obra_id: 'g' + '0'.repeat(32), sobrando: 1420, total: 2000, renova: '2027-01-01', estimado: false } }])
  assert.equal(n.config().pausada, true)
})

test('o arquivo do GitHub atende também o pedido de abrir o código (sem instalar o Claude, numa fila separada da obra)', () => {
  const { workflowDaNuvem } = require('./nuvem-workflow.cjs')
  const y = workflowDaNuvem('https://api.atlas.test/functions/v1/api')
  assert.match(y, /types: \[atlas-nuvem, atlas-nuvem-abrir\]/)
  assert.match(y, /ATLAS_NUVEM_ACAO: \$\{\{ github\.event\.action \}\}/)
  assert.match(y, /group: atlas-nuvem-\$\{\{ github\.event\.action == 'atlas-nuvem-abrir' && 'abrir' \|\| 'obra' \}\}/)
  assert.match(y, /name: Claude Code oficial\n\s+if: github\.event\.action != 'atlas-nuvem-abrir'/)
})

// Colocar no ar pela nuvem (Luiz, 11/12/2026 20h08–20h24): com a licença do dono ("Liberar"), as chaves da Vercel e do Supabase
// vão do cofre do computador para o cofre do GitHub de cada obra, só pela entrada do gh. Sem licença, nada sai do computador.
const VERCEL = 'v'.repeat(24)
const SUPA = 'sbp_' + 'a'.repeat(40)
test('chaves do colocar no ar: sem a licença do dono, ligar a obra NÃO copia as chaves da Vercel e do Supabase', async () => {
  const { n, obra, gh, cofre } = montar()
  await cofre.guardar('contas/vercel', VERCEL); await cofre.guardar('contas/supabase', SUPA)
  n.escolher('nuvem'); await n.autorizarClaude()
  await n.ligarObra(obra, 'ana/agenda')
  assert.ok(!gh.some((g) => g.args.includes('ATLAS_VERCEL_TOKEN') || g.args.includes('ATLAS_SUPABASE_TOKEN')))
  assert.equal(n.config().noar, undefined)
})

test('chaves do colocar no ar: com "Liberar", ligar a obra copia as duas chaves (só pela entrada) e marca só os nomes', async () => {
  const { n, obra, gh, cofre } = montar()
  await cofre.guardar('contas/vercel', VERCEL); await cofre.guardar('contas/supabase', SUPA)
  n.escolher('nuvem'); await n.autorizarClaude()
  assert.equal(n.liberarNoAr(true).noar, true)
  await n.ligarObra(obra, 'ana/agenda')
  const v = gh.find((g) => g.args.includes('ATLAS_VERCEL_TOKEN')); const s = gh.find((g) => g.args.includes('ATLAS_SUPABASE_TOKEN'))
  assert.deepEqual(v.args, ['secret', 'set', 'ATLAS_VERCEL_TOKEN', '--repo', 'ana/agenda']); assert.equal(v.entrada, VERCEL)
  assert.deepEqual(s.args, ['secret', 'set', 'ATLAS_SUPABASE_TOKEN', '--repo', 'ana/agenda']); assert.equal(s.entrada, SUPA)
  const marca = JSON.parse(fs.readFileSync(path.join(obra, '.atlas', 'nuvem.json'), 'utf8'))
  assert.deepEqual(marca.noar, ['vercel', 'supabase'])
  const tudo = fs.readdirSync(obra, { recursive: true }).map((f) => { try { return fs.readFileSync(path.join(obra, f), 'utf8') } catch { return '' } }).join('\n')
  assert.ok(!tudo.includes(VERCEL) && !tudo.includes(SUPA))
})

test('chaves do colocar no ar: conta ligada depois (ou chave trocada) é copiada para as obras já ligadas; sem chave, nada', async () => {
  const { n, obra, gh, cofre } = montar()
  n.escolher('nuvem'); await n.autorizarClaude(); n.liberarNoAr(true)
  await n.ligarObra(obra, 'ana/agenda')
  assert.ok(!gh.some((g) => g.args.includes('ATLAS_VERCEL_TOKEN')))
  await cofre.guardar('contas/vercel', VERCEL)
  assert.deepEqual(await n.copiarChavesNoAr([obra]), 1)
  assert.equal(gh.filter((g) => g.args.includes('ATLAS_VERCEL_TOKEN')).length, 1)
  assert.equal(await n.faltaCopiar(obra), false)
  await cofre.guardar('contas/supabase', SUPA)
  assert.equal(await n.faltaCopiar(obra), true)
  // "Agora não" (ou desligar depois): nada mais vai para o GitHub.
  n.liberarNoAr(false)
  assert.equal(await n.copiarChavesNoAr([obra]), 0)
  assert.equal(gh.filter((g) => g.args.includes('ATLAS_VERCEL_TOKEN')).length, 1)
})

test('chaves do colocar no ar: "Liberar" e "Agora não" ficam lembrados; trocar o jeito de trabalhar não esquece', async () => {
  const { n } = montar()
  n.escolher('nuvem')
  assert.equal(n.config().noarPerguntado, undefined)
  n.liberarNoAr(false)
  assert.deepEqual([n.config().noar, n.config().noarPerguntado], [undefined, true])
  n.liberarNoAr(true)
  n.escolher('nuvem')
  assert.equal(n.config().noar, true)
})

// Luiz (18/12/2026 11h06, obra APV do João): a nuvem estava escolhida, mas a obra nunca foi ligada e ninguém ficou sabendo.
// A regra fixa diz em que pé está a ligação de UMA obra e o que falta, para o Atlas avisar com o motivo e o botão certo.
test('situacaoDaLigacao: diz o que falta para a obra trabalhar na nuvem', () => {
  const { situacaoDaLigacao } = require('./nuvem.cjs')
  const base = { nuvemEscolhida: true, temRepo: true, ligada: false, claudeAutorizado: true, appInstalado: true, erro: null }
  assert.deepEqual(situacaoDaLigacao({ ...base, nuvemEscolhida: false }), { situacao: 'so-computador' })
  assert.deepEqual(situacaoDaLigacao({ ...base, ligada: true }), { situacao: 'ligada' })
  assert.deepEqual(situacaoDaLigacao({ ...base, temRepo: false }), { situacao: 'sem-github' })
  assert.deepEqual(situacaoDaLigacao({ ...base, claudeAutorizado: false }), { situacao: 'sem-claude' })
  assert.deepEqual(situacaoDaLigacao({ ...base, appInstalado: false }), { situacao: 'sem-app' })
  assert.deepEqual(situacaoDaLigacao({ ...base, appInstalado: null }), { situacao: 'ligando' })
  assert.deepEqual(situacaoDaLigacao(base), { situacao: 'ligando' })
  assert.deepEqual(situacaoDaLigacao({ ...base, erro: 'servidor-indisponivel' }), { situacao: 'falhou', erro: 'servidor-indisponivel' })
  // Erro estranho não vai para a tela como veio: só códigos conhecidos (o resto vira "desconhecido").
  assert.deepEqual(situacaoDaLigacao({ ...base, erro: 'Error: <script>x' }), { situacao: 'falhou', erro: 'desconhecido' })
})

// Luiz, 19/12/2026 04h24: "Vamos deixar por default o colocar no ar com o computador desligado. Não precisa ter o clique."
test('publicar na nuvem: só com a nuvem ligada, liberada e com as duas chaves no GitHub; senão diz o motivo (o computador publica)', async () => {
  const { n, obra, cofre, servidor } = montar()
  assert.deepEqual(n.podePublicarNaNuvem(obra), { ok: false, motivo: 'nuvem-desligada' })
  n.escolher('nuvem'); await n.autorizarClaude()
  await n.ligarObra(obra, 'ana/agenda')
  assert.deepEqual(n.podePublicarNaNuvem(obra), { ok: false, motivo: 'nuvem-sem-noar' })
  n.liberarNoAr(true)
  await cofre.guardar('contas/vercel', VERCEL)
  await n.copiarChavesNoAr([obra])
  assert.deepEqual(n.podePublicarNaNuvem(obra), { ok: false, motivo: 'nuvem-sem-chaves' })
  await cofre.guardar('contas/supabase', SUPA)
  await n.copiarChavesNoAr([obra])
  assert.deepEqual(n.podePublicarNaNuvem(obra), { ok: true })
  assert.deepEqual(await n.publicarNaNuvem(obra, 'colocar', 'agenda-da-ana'), { ok: true })
  assert.deepEqual(servidor.at(-1), { rota: '/nuvem/publicar', corpo: { obra_id: 'g' + '0'.repeat(32), acao: 'colocar', nome: 'agenda-da-ana' } })
  await n.andamentoNaNuvem(obra)
  assert.deepEqual(servidor.at(-1), { rota: '/nuvem/publicar/andamento', corpo: { obra_id: 'g' + '0'.repeat(32) } })
})
