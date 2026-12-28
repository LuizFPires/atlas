#!/usr/bin/env node
// M96 — A obra na nuvem do GitHub do cliente (07/12/2026). Roda numa máquina do GitHub Actions do PRÓPRIO cliente, chamada pelo
// arquivo .github/workflows/atlas-nuvem.yml que o Atlas põe no repositório dele. É o mesmo trabalho que o computador faz:
//
//  1. Pede a VEZ da obra ao servidor do Atlas. Se o computador do dono estiver trabalhando, sai sem gastar.
//  2. Monta o kit (baixado pelo workflow, com a marca do cliente) como plugin do Claude Code, numa pasta temporária da máquina.
//  3. Pega uma chave curta do app do Atlas só para este repositório (o PR dispara o CI da obra) e liga o gh e o git com ela.
//  4. Traz do GitHub o estado da obra (ramo atlas-estado) e a main mais nova.
//  5. Roda a linha de produção: `claude -p /construir`, com as MESMAS ferramentas liberadas e negadas do computador
//     (nuvem-ferramentas.json, gerado de app/adaptadores/construcao.cjs). O login é o do próprio cliente (CLAUDE_CODE_OAUTH_TOKEN,
//     gerado por ele no login oficial do Claude Code e guardado no cofre do GitHub dele).
//  6. Bate o ponto a cada minuto. Se o computador pediu a obra de volta, espera o próximo envio ao GitHub (fim do passo), no
//     máximo 10 minutos, e para. Se perdeu a vez, para na hora.
//  7. No fim: guarda o estado da obra no GitHub e solta a vez.
//
// Nada aqui grava segredo em arquivo do repositório. A chave curta fica só numa pasta temporária da máquina (que o GitHub apaga
// no fim) e é trocada a cada 50 minutos.
'use strict'
const { atividadeDe } = require('./atividade-obra.cjs')
const { lerPlano } = require('./plano.cjs')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')

const LEI = 'Lei 9.609/98'
const FERRAMENTAS_DO_KIT = ['etapa', 'ocorrencias', 'progresso', 'revisores', 'esperar-ci']
const RAIZES = ['agents', 'skills', 'hooks', 'commands']
const RE_COTA = /usage limit|limit reached|rate[_ ]limit|out of (?:extra )?usage|5-hour limit|weekly limit/i

/** As instruções mandam rodar "node .claude/hooks/X.cjs"; no plugin, apontam para a pasta dele (o mesmo que app/adaptadores/kit.cjs). */
function paraOPlugin(texto, raizKit) {
  return texto
    .replace(/node \.claude\/hooks\/([a-z][a-z0-9-]*\.cjs)/g, (_m, arq) => `node "${raizKit}/hooks/${arq}"`)
    .replace(/(^|[^~\w/])\.claude\/skills\//g, (_m, antes) => `${antes}${raizKit}/skills/`)
    .replace(/(^|[^~\w/])\.claude\/roteiro\.json/g, (_m, antes) => `${antes}.atlas/roteiro.json`)
}

/** Monta o plugin a partir da pasta onde o workflow gravou o kit (<kit>/.claude/...). Devolve a pasta do plugin. */
function montarPlugin(kitRaiz, destino) {
  fs.rmSync(destino, { recursive: true, force: true })
  fs.mkdirSync(path.join(destino, '.claude-plugin'), { recursive: true })
  fs.writeFileSync(path.join(destino, '.claude-plugin', 'plugin.json'), JSON.stringify({ name: 'atlas-kit', version: '1.0.0', description: `Kit do Atlas entregue por obra. Software proprietário (${LEI}).` }, null, 2) + '\n')
  const raizKit = destino.split(path.sep).join('/')
  const copiar = (de, para) => {
    for (const e of fs.readdirSync(de, { withFileTypes: true })) {
      if (e.isSymbolicLink()) continue
      const a = path.join(de, e.name); const b = path.join(para, e.name)
      if (e.isDirectory()) { fs.mkdirSync(b, { recursive: true }); copiar(a, b) }
      else if (e.isFile()) { const t = fs.readFileSync(a, 'utf8'); fs.writeFileSync(b, /\.md$/i.test(e.name) ? paraOPlugin(t, raizKit) : t) }
    }
  }
  for (const r of RAIZES) { const de = path.join(kitRaiz, '.claude', r); if (fs.existsSync(de)) { fs.mkdirSync(path.join(destino, r), { recursive: true }); copiar(de, path.join(destino, r)) } }
  if (fs.existsSync(path.join(destino, 'hooks', 'evento.cjs')) && !fs.existsSync(path.join(destino, 'hooks', 'hooks.json'))) {
    const cmd = { type: 'command', command: 'node "${CLAUDE_PLUGIN_ROOT}/hooks/evento.cjs"', timeout: 5 }
    const hooks = {}
    for (const ev of ['PreToolUse', 'PostToolUse', 'SubagentStart', 'SubagentStop', 'Stop', 'UserPromptSubmit']) hooks[ev] = [{ hooks: [cmd] }]
    fs.writeFileSync(path.join(destino, 'hooks', 'hooks.json'), JSON.stringify({ description: 'Atlas: andamento da obra no canteiro', hooks }, null, 2) + '\n')
  }
  return destino
}

/** Os argumentos da linha: os mesmos do computador (construcao.cjs), com os scripts do kit pelo caminho exato do plugin. */
function argsDaLinha(plugin, f) {
  const raiz = plugin.split(path.sep).join('/')
  const doKit = FERRAMENTAS_DO_KIT.map((n) => `Bash(node "${raiz}/hooks/${n}.cjs":*)`)
  return ['-p', '--output-format', 'stream-json', '--verbose', '--permission-mode', 'acceptEdits', ...(f.semConfig || []), '--allowedTools', [f.linha, ...doKit].join(','), '--disallowedTools', f.negadas, '--plugin-dir', plugin]
}

/** O arquivo de login do gh numa pasta temporária: o gh e o git (pelo `gh auth setup-git`) leem a chave curta dali a cada uso,
 *  então trocar a chave no meio da obra não exige reiniciar a linha. */
function gravarLoginGh(dirGh, token) {
  fs.mkdirSync(dirGh, { recursive: true, mode: 0o700 })
  fs.writeFileSync(path.join(dirGh, 'hosts.yml'), `github.com:\n    oauth_token: ${token}\n    git_protocol: https\n`, { mode: 0o600 })
}

/**
 * deps: { api, chave, dir (repositório), kitRaiz, tmp, buscar, estado (estado-obra.cjs), rodar(cmd, args, op) -> {codigo, saida},
 *         iniciarClaude(args, op) -> { parar(), fim: Promise<{ codigo, saida }> }, esperar(ms), agora(), log(texto), ferramentas }
 * Devolve { motivo: 'computador' | 'concluiu' | 'cota' | 'devolveu' | 'perdeu-a-vez' | 'erro' }.
 */
/** Rodadas de /construir por partida (cada uma é um andar ou a revisão dele); o tempo máximo da máquina segue no workflow. */
const MAX_RODADAS = 20

/** A etapa e a porcentagem da obra, pela mesma conta do painel (plano.cjs). null sem PLAN.md. */
function statusDoPlano(dir) {
  const p = lerPlano(dir)
  if (!p || !p.milestones.length) return null
  const i = p.proximo === null ? p.milestones.length - 1 : Math.max(0, p.milestones.findIndex((m) => m.n === p.proximo))
  return { percentual: Math.min(100, Math.max(0, Number(p.pct) || 0)), etapa_numero: i + 1, etapa_rotulo: String(p.milestones[i].titulo).slice(0, 80), total_etapas: p.milestones.length }
}

/** O Testar a ideia na nuvem: o mesmo motor do notebook (testar-nuvem.cjs, empacotado no kit), com o Claude daqui no modelo rápido,
 *  sem pasta e sem ferramentas (igual ao disparo do notebook). O resumo vai ao servidor para o celular ver ao vivo. */
/** O Claude da nuvem para o Testar a ideia e as entrevistas: modelo rápido, sem pasta e sem ferramentas (igual ao disparo do
 *  notebook). */
function disparoDaNuvem(d, env) {
  const vazio = path.join(d.tmp, 'claude-vazio')
  fs.mkdirSync(vazio, { recursive: true })
  const negadas = ['Read', 'Glob', 'Grep', 'Edit', 'Write', 'Bash', 'Task', 'NotebookEdit', 'WebFetch', 'WebSearch'].join(',')
  return {
    async perguntar(_pasta, pedido) {
      for (let tentativa = 1; ; tentativa++) {
        const r = await d.iniciarClaude(['-p', '--output-format', 'json', '--model', 'claude-haiku-5-5', ...((d.ferramentas && d.ferramentas.semConfig) || []), '--disallowedTools', negadas], { cwd: vazio, env, entrada: String(pedido) }).fim
        let j = null
        try { j = JSON.parse(String(r.saida || '').trim().split('\n').pop()) } catch { j = null }
        if (r.codigo === 0 && j && j.is_error !== true && typeof j.result === 'string') return j.result
        if (RE_COTA.test(`${(j && j.result) || ''}\n${r.saida || ''}`)) throw new Error('claude-cota')
        if (tentativa >= 2) throw new Error('claude-falhou')
        await d.esperar(4000)
      }
    },
  }
}
const publicadorDoTeste = (d) => async (resumo) => { await d.buscar(`${d.api}/nuvem/maquina/teste`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Atlas-Nuvem': d.chave }, body: JSON.stringify({ teste: resumo }), redirect: 'error', signal: AbortSignal.timeout(20_000) }) }

/** O Testar a ideia na nuvem: o mesmo motor do notebook (testar-nuvem.cjs, empacotado no kit). O resumo vai ao servidor para o
 *  celular ver ao vivo. */
async function testarNaNuvem(d, tarefa, env, post) {
  const motor = d.testarNuvem || require('./testar-nuvem.cjs').rodarTesteNaNuvem
  let r
  try { r = await motor({ dir: d.dir, tarefa, disparo: disparoDaNuvem(d, env), publicar: publicadorDoTeste(d), bater: () => post('/nuvem/maquina/vez/bater'), esperar: d.esperar, agora: d.agora }) } catch (e) { d.log(`O teste da ideia parou: ${e && e.message}`); return { motivo: 'erro' } }
  d.log(`Teste da ideia ${r.n} na nuvem: ${r.estado}.`)
  return { motivo: r.estado === 'pronto' ? 'concluiu' : r.estado === 'pausado-cota' ? 'cota' : 'erro' }
}

/** Quanto a nuvem espera a próxima pergunta depois de responder uma (a conversa segue sem esperar outra partida). */
const ESPERA_PERGUNTA_MS = 4 * 60_000
/** Luiz, 11/12/2026 21h26: as perguntas aos agentes, com o notebook desligado. Responde a primeira e, enquanto chegarem outras
 *  (até 4 minutos sem nenhuma), responde também. Bate a vez a cada minuto. */
async function entrevistarNaNuvem(d, primeira, env, post, postCom) {
  const motor = d.entrevistarNuvem || require('./testar-nuvem.cjs').entrevistarNaNuvem
  const disparo = disparoDaNuvem(d, env)
  const publicar = publicadorDoTeste(d)
  let tarefa = primeira
  let respondidas = 0
  let desde = d.agora().getTime()
  let ultimaBatida = desde
  for (;;) {
    if (tarefa.tipo === 'entrevistar') {
      let r
      try { r = await motor({ dir: d.dir, tarefa, disparo, publicar, agora: d.agora }) } catch (e) { r = { ok: false, motivo: String((e && e.message) || 'erro') } }
      if (r.ok) respondidas++
      else { d.log(`A entrevista não deu certo: ${r.motivo}.`); if (r.motivo === 'claude-cota') return { motivo: 'cota' } }
      desde = d.agora().getTime()
    } else if (tarefa.tipo === 'testar') return testarNaNuvem(d, tarefa, env, post) // pedido já tomado: roda aqui mesmo
    if (d.agora().getTime() - desde >= ESPERA_PERGUNTA_MS) break
    if (d.agora().getTime() - ultimaBatida >= 60_000) { ultimaBatida = d.agora().getTime(); try { const b = await post('/nuvem/maquina/vez/bater'); if (b && (b.com_a_obra === false || b.devolver)) break } catch { /* a vez vence sozinha */ } }
    await d.esperar(5_000)
    try { tarefa = (await pedirTarefa(d, postCom)) || { tipo: null } } catch { tarefa = { tipo: null } }
  }
  d.log(`Entrevistas na nuvem: ${respondidas} resposta(s).`)
  return { motivo: respondidas ? 'concluiu' : 'erro' }
}

/** Luiz, 11/12/2026 20h08: o "Colocar no ar" na nuvem. O mesmo motor do notebook (noar-nuvem.cjs, empacotado no kit), com as chaves
 *  que o dono liberou (só para as ferramentas da Vercel e do Supabase; o Claude da vistoria não vê nenhuma). */
async function publicarNaNuvem(d, tarefa, env, post, postCom) {
  const motor = d.noArNuvem || require('./noar-nuvem.cjs').rodarNoArNaNuvem
  const negadas = ['Edit', 'Write', 'Bash', 'Task', 'NotebookEdit', 'WebFetch', 'WebSearch'].join(',')
  // A vistoria: o Claude lê a obra (só leitura) e devolve o laudo; sem as chaves no ambiente.
  const perguntar = async (_pasta, pedido) => {
    const r = await d.iniciarClaude(['-p', '--output-format', 'json', ...((d.ferramentas && d.ferramentas.semConfig) || []), '--allowedTools', 'Read,Glob,Grep', '--disallowedTools', negadas], { cwd: d.dir, env, entrada: String(pedido) }).fim
    let j = null
    try { j = JSON.parse(String(r.saida || '').trim().split('\n').pop()) } catch { j = null }
    if (r.codigo === 0 && j && j.is_error !== true && typeof j.result === 'string') return j.result
    if (RE_COTA.test(`${(j && j.result) || ''}\n${r.saida || ''}`)) throw new Error('claude-cota')
    throw new Error('claude-falhou')
  }
  let r
  try {
    r = await motor({
      dir: d.dir, tarefa, env: { ...env, ...(d.chavesNoAr || {}) }, rodar: d.rodar, perguntar, esperar: d.esperar, agora: d.agora, apiAtlas: d.api,
      publicar: (noar) => postCom('/nuvem/maquina/noar', { noar }),
      bater: () => post('/nuvem/maquina/vez/bater'),
      avisar: (titulo, texto) => postCom('/nuvem/maquina/avisar', { titulo, texto }).catch(() => null),
      registrar: async () => { try { const x = await postCom('/nuvem/maquina/obra-registrar', {}); return x && typeof x.chave === 'string' ? x.chave : null } catch { return null } },
    })
  } catch (e) { d.log(`O colocar no ar parou: ${e && e.message}`); return { motivo: 'erro' } }
  d.log(`Colocar no ar pela nuvem: ${r.fase}.`)
  return { motivo: r.fase === 'noar' || r.fase === 'espera-computador' || r.fase === 'vistoria' ? 'concluiu' : 'erro' }
}

/** Pergunta se o celular deixou trabalho. Sistema com robô ou cobrança só é publicado pelo computador (FIO, 28/12/2026): avisa, para o
 *  "Colocar no ar" ficar esperando por ele em vez de a nuvem pegar e devolver um erro. */
function pedirTarefa(d, postCom) {
  let so = false
  try { so = require('./noar-nuvem.cjs').soNoComputador(d.dir) } catch { so = false }
  return postCom('/nuvem/maquina/tarefa', so ? { so_computador: true } : {})
}

async function rodar(d) {
  const postCom = async (rota, corpo) => {
    const r = await d.buscar(`${d.api}${rota}`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Atlas-Nuvem': d.chave }, body: JSON.stringify(corpo), redirect: 'error', signal: AbortSignal.timeout(20_000) })
    if (!r.ok) { const e = new Error(`servidor-${r.status}`); e.status = r.status; throw e }
    return r.json()
  }
  const post = (rota) => postCom(rota, {})
  let vez = await post('/nuvem/maquina/vez/pegar')
  // Igor, 27/12/2026: o dono pediu "Colocar no ar" e o computador ainda terminava um passo. Espera a vez (até 4 minutos) em vez de
  // ir embora; depois disso o computador publica (ele desiste da nuvem em 5).
  for (let esperou = 0; !vez.pega && vez.esperando_publicar === true && esperou < 4 * 60_000; esperou += 20_000) {
    await d.esperar(20_000)
    vez = await post('/nuvem/maquina/vez/pegar')
  }
  if (!vez.pega) { d.log('O computador do dono está com a obra. A nuvem não precisa trabalhar agora.'); return { motivo: 'computador' } }

  let fim = { motivo: 'erro' }
  try {
    const plugin = montarPlugin(d.kitRaiz, path.join(d.tmp, 'plugin'))
    const dirGh = path.join(d.tmp, 'gh')
    const renovar = async () => { const t = await post('/nuvem/maquina/token'); gravarLoginGh(dirGh, t.token) }
    await renovar()
    const env = { ...d.envBase, GH_CONFIG_DIR: dirGh, GH_PROMPT_DISABLED: '1', GIT_TERMINAL_PROMPT: '0', ATLAS_APP: '1', ATLAS_NUVEM: '1', CLAUDE_PROJECT_DIR: d.dir }
    await d.rodar('gh', ['auth', 'setup-git'], { cwd: d.dir, env })
    await d.estado.trazer(d.dir)
    // Luiz, 11/12/2026 13h56: as ações do Claude, em palavras simples, para o celular (as mesmas frases do computador).
    const atividade = []
    let enviada = ''
    const anotarAtividade = (l) => {
      let j
      try { j = JSON.parse(l) } catch { return }
      const c = j && j.type === 'assistant' && j.message && Array.isArray(j.message.content) ? j.message.content.find((x) => x && x.type === 'tool_use' && typeof x.name === 'string') : null
      if (!c) return
      const a = atividadeDe(c.name, c.input && (c.input.file_path || c.input.notebook_path) ? { ...c.input, file_path: relativoDaObra(String(c.input.file_path || c.input.notebook_path)) } : c.input)
      atividade.push({ t: d.agora().toISOString(), ...a })
      if (atividade.length > 8) atividade.shift()
    }
    const relativoDaObra = (f) => { const p = f.replace(/\\/g, '/'); const raiz = String(d.dir).replace(/\\/g, '/').replace(/\/+$/, ''); return p.startsWith(raiz + '/') ? `/x/Obras/obra/${p.slice(raiz.length + 1)}` : p }
    const enviarAtividade = async () => {
      const k = JSON.stringify(atividade)
      if (!atividade.length || k === enviada) return
      enviada = k
      try { await d.buscar(`${d.api}/nuvem/maquina/atividade`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Atlas-Nuvem': d.chave }, body: JSON.stringify({ linhas: atividade }), redirect: 'error', signal: AbortSignal.timeout(10_000) }) } catch { /* extra: tenta na próxima */ }
    }
    // Luiz, 11/12/2026 16h46: com o notebook desligado a nuvem também conta ao celular a etapa e a porcentagem (do PLAN.md).
    let statusEnviado = ''
    const enviarStatus = async () => {
      let s = null
      try { s = statusDoPlano(d.dir) } catch { s = null }
      if (!s || JSON.stringify(s) === statusEnviado) return
      statusEnviado = JSON.stringify(s)
      try { await d.buscar(`${d.api}/nuvem/maquina/status`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Atlas-Nuvem': d.chave }, body: JSON.stringify(s), redirect: 'error', signal: AbortSignal.timeout(10_000) }) } catch { statusEnviado = '' }
    }
    const envios = async () => { const r = await d.rodar('git', ['ls-remote', '--heads', 'origin'], { cwd: d.dir, env }); return r.codigo === 0 ? r.saida : null }
    let ultimaRenovacao = d.agora().getTime()
    // Luiz, 11/12/2026 12h43: igual ao computador, a nuvem segue de andar em andar. Cada rodada é um /construir; se ela deixou
    // trabalho novo no GitHub, roda de novo (do main atualizado). Rodada sem nada novo (obra pronta ou travada) encerra.
    // Luiz, 11/12/2026 18h57: um "Testar a ideia" esperando (o celular pediu com o computador desligado) roda aqui, no lugar do /construir.
    let tarefa = { tipo: null }
    try { tarefa = (await pedirTarefa(d, postCom)) || { tipo: null } } catch { tarefa = { tipo: null } }
    if (tarefa.tipo === 'testar') fim = await testarNaNuvem(d, tarefa, env, post)
    else if (tarefa.tipo === 'entrevistar') fim = await entrevistarNaNuvem(d, tarefa, env, post, postCom)
    else if (tarefa.tipo === 'publicar') fim = await publicarNaNuvem(d, tarefa, env, post, postCom)
    else for (let ciclo = 1; ; ciclo++) {
      await d.rodar('git', ['checkout', '-q', 'main'], { cwd: d.dir, env })
      await d.rodar('git', ['pull', '-q', '--ff-only', 'origin', 'main'], { cwd: d.dir, env })
      await enviarStatus()
      const linha = d.iniciarClaude(argsDaLinha(plugin, d.ferramentas), { cwd: d.dir, env, entrada: '/construir', onLinha: (l) => anotarAtividade(l) })
      let acabou = false
      let saida = ''
      const terminou = linha.fim.then((r) => { acabou = true; saida = String((r && r.saida) || ''); return r })
      let devolvendoDesde = null
      const inicioCiclo = await envios()
      const ultimoEnvio = inicioCiclo
      while (!acabou) {
        // Luiz, 11/12/2026: a cada 5 s manda as ações novas para o celular ver ao vivo; a vez segue batendo a cada minuto.
        for (let k = 0; k < 12 && !acabou; k++) { await Promise.race([terminou, d.esperar(5_000)]); await enviarAtividade() }
        if (acabou) break
        let b
        try { b = await post('/nuvem/maquina/vez/bater') } catch { b = null }
        if (b && b.com_a_obra === false) { d.log('Perdeu a vez da obra: parando agora.'); linha.parar(); fim = { motivo: 'perdeu-a-vez' }; await terminou; break }
        if (b && b.devolver && devolvendoDesde === null) { devolvendoDesde = d.agora().getTime(); d.log('O computador ligou: terminando o passo para devolver a obra.') }
        if (devolvendoDesde !== null) {
          const agora = await envios()
          if ((agora !== null && agora !== ultimoEnvio) || d.agora().getTime() - devolvendoDesde >= 10 * 60_000) { linha.parar(); fim = { motivo: 'devolveu' }; await terminou; break }
        }
        if (d.agora().getTime() - ultimaRenovacao >= 50 * 60_000) { try { await renovar(); ultimaRenovacao = d.agora().getTime() } catch { /* tenta no próximo minuto */ } }
      }
      if (fim.motivo !== 'erro') break
      const r = await terminou
      fim = { motivo: RE_COTA.test(saida) ? 'cota' : r && r.codigo === 0 ? 'concluiu' : 'erro' }
      if (fim.motivo !== 'concluiu') break
      const depois = await envios()
      if (depois === null || depois === inicioCiclo) break
      if (ciclo >= MAX_RODADAS) { d.log(`Fez ${MAX_RODADAS} rodadas: para por aqui; a próxima partida continua.`); break }
      d.log('Rodada concluída com trabalho novo no GitHub: seguindo para a próxima.')
      fim = { motivo: 'erro' }
      try { await renovar(); ultimaRenovacao = d.agora().getTime() } catch { /* a chave curta ainda vale */ }
    }
    await d.rodar('git', ['pull', '-q', '--ff-only', 'origin', 'main'], { cwd: d.dir, env })
    await enviarStatus()
  } finally {
    try { await d.estado.guardar(d.dir, 'nuvem') } catch { d.log('Não deu para guardar o estado da obra no GitHub.') }
    try { await post('/nuvem/maquina/vez/soltar') } catch { /* a vez vence sozinha em 3 minutos */ }
  }
  d.log(`Fim do trabalho na nuvem: ${fim.motivo}.`)
  return fim
}

// ── Parte 8: código aberto por um tempo (o dono pediu no celular, com o "Entendi") ──
// Quem abre é o servidor do Atlas, pelo app do Atlas no GitHub. Aqui só se confere, por regra fixa, que nada do que JÁ FOI guardado
// no GitHub (todas as versões, todos os ramos) tem senha, chave ou dado do cliente: quem copia o código copia o histórico junto.
const RE_NOME_PERIGOSO = /(^|\/)\.env(\.[\w-]+)?$|^(planilha|arquivos-do-cliente)\//i
const RE_NOME_EXEMPLO = /\.(example|exemplo|sample|template)$/i

async function conferirParaAbrir({ dir, rodar: r }) {
  const nomes = await r('git', ['log', '--all', '--name-only', '--pretty=format:'], { cwd: dir })
  const mudancas = await r('git', ['log', '--all', '-p', '--no-color', '--pretty=format:'], { cwd: dir })
  if (!nomes || nomes.codigo !== 0 || !mudancas || mudancas.codigo !== 0) return { limpo: false, achados: ['Não deu para ler o histórico do código.'] }
  const achados = []
  const perigosos = [...new Set(String(nomes.saida).split(/\r?\n/).map((l) => l.trim()).filter((l) => l && RE_NOME_PERIGOSO.test(l) && !RE_NOME_EXEMPLO.test(l)))]
  for (const n of perigosos.slice(0, 5)) achados.push(`O arquivo "${n}" já foi guardado no GitHub (senhas ou dados do cliente).`)
  const acrescentado = String(mudancas.saida).split(/\r?\n/).filter((l) => l.startsWith('+') && !l.startsWith('+++')).map((l) => l.slice(1)).join('\n')
  const { procurarSegredos } = require('./seguranca-auto.cjs')
  achados.push(...procurarSegredos([{ arquivo: 'histórico', conteudo: acrescentado }]))
  return { limpo: achados.length === 0, achados }
}

async function abrirSeLimpo(d) {
  const c = await conferirParaAbrir(d)
  const r = await d.buscar(`${d.api}/nuvem/maquina/abrir`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Atlas-Nuvem': d.chave }, body: JSON.stringify({ limpo: c.limpo }), redirect: 'error', signal: AbortSignal.timeout(30_000) })
  d.log(c.limpo ? (r.ok ? 'Nenhuma senha no código. O Atlas abriu o código até os minutos renovarem.' : `O servidor não abriu (${r.status}).`) : `Achei senha ou dado do cliente no código. O código continua fechado. ${c.achados.length} ponto(s).`)
  return { limpo: c.limpo, ok: r.ok }
}

module.exports = { rodar, montarPlugin, argsDaLinha, paraOPlugin, gravarLoginGh, conferirParaAbrir, abrirSeLimpo }

// ── execução de verdade (no GitHub Actions) ──
if (require.main === module) {
  const cp = require('node:child_process')
  const { criarEstadoDaObra, rodarGitCom } = require('./estado-obra.cjs')
  const api = String(process.env.ATLAS_API_URL || '').replace(/\/+$/, '')
  const chave = String(process.env.ATLAS_NUVEM_CHAVE || '')
  const dir = process.env.GITHUB_WORKSPACE || process.cwd()
  const tmp = fs.mkdtempSync(path.join(process.env.RUNNER_TEMP || os.tmpdir(), 'atlas-'))
  const envBase = { PATH: process.env.PATH, HOME: process.env.HOME, CLAUDE_CODE_OAUTH_TOKEN: process.env.CLAUDE_CODE_OAUTH_TOKEN, GIT_AUTHOR_NAME: 'Atlas', GIT_AUTHOR_EMAIL: 'atlas@users.noreply.github.com', GIT_COMMITTER_NAME: 'Atlas', GIT_COMMITTER_EMAIL: 'atlas@users.noreply.github.com' }
  // O colocar no ar (11/12/2026) manda valores pela entrada (nunca na linha de comando) e precisa de um tempo máximo por comando.
  const rodarProc = (cmd, args, op) => new Promise((res) => {
    const comEntrada = typeof op.entrada === 'string'
    const p = cp.spawn(cmd, args, { cwd: op.cwd, env: op.env, stdio: [comEntrada ? 'pipe' : 'ignore', 'pipe', 'pipe'] })
    if (comEntrada) p.stdin.end(op.entrada)
    let saida = ''
    const t = op.timeoutMs ? setTimeout(() => { try { p.kill('SIGTERM') } catch { /* já saiu */ } }, op.timeoutMs) : null
    p.stdout.on('data', (b) => { saida = (saida + b).slice(-400_000) }); p.stderr.on('data', (b) => { saida = (saida + b).slice(-400_000) })
    p.on('close', (c) => { if (t) clearTimeout(t); res({ codigo: c, saida }) }); p.on('error', () => { if (t) clearTimeout(t); res({ codigo: 1, saida }) })
  })
  // As chaves do colocar no ar (cofre do GitHub, liberadas pelo dono): só para as ferramentas da Vercel e do Supabase.
  const chavesNoAr = { ATLAS_VERCEL_TOKEN: process.env.ATLAS_VERCEL_TOKEN || '', ATLAS_SUPABASE_TOKEN: process.env.ATLAS_SUPABASE_TOKEN || '' }
  const iniciarClaude = (args, op) => {
    const p = cp.spawn('claude', args, { cwd: op.cwd, env: op.env, stdio: ['pipe', 'pipe', 'pipe'] })
    p.stdin.end(op.entrada)
    let saida = ''
    let resto = ''
    const guardar = (b) => { saida = (saida + b).slice(-200_000) }
    p.stdout.on('data', (b) => {
      guardar(b)
      if (!op.onLinha) return
      const partes = (resto + b).split('\n'); resto = partes.pop().slice(-100_000)
      for (const l of partes) { try { op.onLinha(l) } catch { /* extra */ } }
    })
    p.stderr.on('data', guardar)
    return { parar: () => { try { p.kill('SIGTERM') } catch { /* já saiu */ } }, fim: new Promise((res) => { p.on('close', (c) => res({ codigo: c, saida })); p.on('error', () => res({ codigo: 1, saida })) }) }
  }
  if (process.env.ATLAS_NUVEM_ACAO === 'atlas-nuvem-abrir') {
    abrirSeLimpo({ api, chave, dir, buscar: globalThis.fetch, rodar: rodarProc, log: (t) => console.log(`[atlas] ${t}`) })
      .then(() => { process.exitCode = 0 }, (e) => { console.error(`[atlas] parou: ${e && e.message}`); process.exitCode = 1 })
    return
  }
  const ferramentas = JSON.parse(fs.readFileSync(path.join(__dirname, 'nuvem-ferramentas.json'), 'utf8'))
  const envGit = { ...envBase, GH_CONFIG_DIR: path.join(tmp, 'gh'), GIT_TERMINAL_PROMPT: '0' }
  rodar({
    api, chave, dir, tmp, kitRaiz: process.env.ATLAS_KIT_DIR || path.resolve(__dirname, '..', '..'), envBase, ferramentas,
    buscar: globalThis.fetch, estado: criarEstadoDaObra({ rodarGit: rodarGitCom(envGit) }), rodar: rodarProc, iniciarClaude, chavesNoAr,
    esperar: (ms) => new Promise((r) => setTimeout(r, ms)), agora: () => new Date(), log: (t) => console.log(`[atlas] ${t}`),
  }).then((r) => { process.exitCode = r.motivo === 'erro' ? 1 : 0 }, (e) => { console.error(`[atlas] parou: ${e && e.message}`); process.exitCode = 1 })
}
