// Teste da CONSTRUÇÃO de verdade (Luiz, 03/12/2026: "preciso de segurança antes de abrir ao mercado"). Faz o caminho inteiro de
// um cliente, pelos MESMOS adaptadores do app, com contas de teste e o Claude de verdade:
//   1. desenha o protótipo de uma barbearia pequena (agenda + novo horário, horários guardados no banco);
//   2. o Atlas propõe as etapas (planejar) e a linha de produção constrói, com o kit do repositório entregue como o servidor entrega
//      (marca e aviso de licença) — numa etapa só, para gastar pouco;
//   3. "Colocar no ar": vistoria, banco novo no Supabase de teste, publicação na Vercel e o endereço aberto de verdade;
//   4. limpa tudo (repositório, banco e projeto da Vercel), sempre, mesmo quando falha.
// As contas: GitHub de teste (TESTE_GH_TOKEN), Supabase de teste (TESTE_SUPABASE_TOKEN, organização "Atlas Teste") e a Vercel
// PRINCIPAL do Luiz (TESTE_VERCEL_TOKEN; ele escolheu em 03/12/2026). Por isso a regra de ouro: o teste só cria e só apaga nomes
// "atlas-teste-<data>" — nunca uma obra de verdade. Sem algum segredo, só avisa e sai com 0.
// Uso: node scripts/autoteste-construcao.cjs   (sai com 1 se algo falhar)
'use strict'
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { criarDiarioDeAgentes } = require('./diario-agentes.cjs')

const PREFIXO = 'atlas-teste-'
const RE_TESTE = /^atlas-teste-[a-z0-9][a-z0-9-]*$/

/** O nome é de uma obra do teste? (pasta, repositório, projeto da Vercel e do Supabase) */
const ehDoTeste = (n) => typeof n === 'string' && RE_TESTE.test(n)
/** atlas-teste-AAMMDDHHmm (UTC): vale como pasta da obra e como endereço <nome>.vercel.app. */
function nomeDoTeste(d = new Date()) {
  const p = (x) => String(x).padStart(2, '0')
  return `${PREFIXO}${p(d.getUTCFullYear() % 100)}${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}${p(d.getUTCHours())}${p(d.getUTCMinutes())}`
}
/** Projetos da Vercel (conta principal) que o teste pode apagar: só os dele. */
function vercelParaApagar(resp) {
  const lista = resp && Array.isArray(resp.projects) ? resp.projects : []
  return lista.map((p) => p && p.name).filter(ehDoTeste)
}
/** Repositórios do teste, só na conta de teste (login conferido pelo próprio token). Nunca a conta principal. */
function reposParaApagar(repos, login) {
  if (typeof login !== 'string' || !login || /^luizfpires$/i.test(login)) return []
  return (Array.isArray(repos) ? repos : []).filter((r) => r && ehDoTeste(r.name) && r.owner && r.owner.login === login).map((r) => `${login}/${r.name}`)
}
/** Projetos do Supabase de teste: todos os da organização do teste (conta só para isso; sem ela, nada sai). */
function supabaseParaApagar(projetos, orgs, nomeOrg) {
  const org = (Array.isArray(orgs) ? orgs : []).find((o) => o && o.name === nomeOrg)
  if (!org) return []
  return (Array.isArray(projetos) ? projetos : [])
    .filter((p) => p && (p.organization_id === org.id || (org.slug && p.organization_slug === org.slug)))
    .map((p) => p.id || p.ref).filter((r) => typeof r === 'string' && /^[a-z0-9]{10,40}$/.test(r))
}

/** Espelho de aplicarMarca (supabase/functions/_shared/kit.ts): o kit chega ao app como o servidor entrega. */
function kitMarcado(arquivos, marca) {
  const LEI = 'Lei 9.609/98'
  const av = `Software proprietário do Atlas, licenciado a Teste (marca ${marca}). Cópia, redistribuição ou revenda são proibidas (${LEI}).`
  const marcar = (a) => {
    const ext = a.caminho.slice(a.caminho.lastIndexOf('.')).toLowerCase()
    if (ext === '.json') return { ...a, conteudo: JSON.stringify({ _licenca: av, _marca: marca, ...JSON.parse(a.conteudo) }, null, 2) }
    if (['.js', '.cjs', '.mjs', '.ts', '.tsx'].includes(ext)) {
      const sb = a.conteudo.match(/^#![^\n]*\n/)
      const resto = sb ? a.conteudo.slice(sb[0].length) : a.conteudo
      return { ...a, conteudo: `${sb ? sb[0] : ''}// ${av}\nconst ATLAS_LICENCA = '${marca}'\n${resto}` }
    }
    if (ext === '.html') return { ...a, conteudo: `<!-- ${av} -->\n<meta name="atlas-licenca" content="${marca}">\n${a.conteudo}` }
    const abre = ext === '.md' && a.conteudo.match(/^---\r?\n/)
    if (abre) return { ...a, conteudo: `${abre[0]}# ${av} atlas-licenca:${marca}\n${a.conteudo.slice(abre[0].length)}\n<!-- atlas-licenca:${marca} -->\n` }
    return { ...a, conteudo: `<!-- ${av} -->\n${a.conteudo}\n<!-- atlas-licenca:${marca} -->\n` }
  }
  return { marca_dagua: marca, arquivos: arquivos.map(marcar) }
}

/** Uma etapa só (gasta pouco): a obra inteira, pequena, com banco. */
function etapasDoTeste() {
  return [{ n: 'M1', nome: 'Agenda da barbearia funcionando', desc: 'Entrada do dono (e-mail e senha) e as duas telas do protótipo (agenda do dia e novo horário), com os horários guardados no banco (Supabase).', peso: 2, tarefas: ['O dono entra com e-mail e senha', 'A agenda do dia mostra os horários com o nome do cliente', 'Cadastrar um horário novo (nome, serviço e hora)', 'Os horários ficam guardados no banco'] }]
}

const RELATO = 'Tenho uma barbearia pequena. Quero só DUAS telas no celular: a agenda do dia (horários com o nome do cliente) e o cadastro de um horário novo (nome, serviço e hora). Os horários ficam guardados no banco, para eu ver de qualquer celular. Só eu uso: entro com meu e-mail e senha, e ninguém mais vê a agenda. Nada além disso.'
const ESTILO = { id: 'teste', nome: 'Claro', de: 'teste', fundo: '#FFFFFF', topo: '#1F2937', topoTxt: '#FFFFFF', destaque: '#2563EB', destTxt: '#FFFFFF', linha: '#E5E7EB', raio: '10px', fonte: "'Geist', system-ui, sans-serif" }

async function principal() {
  const { executarClaude, iniciarClaudeEmFluxo, envMinimo } = require('../app/seguro.cjs')
  const { criarDisparo } = require('../app/adaptadores/projeto-comum.cjs')
  const { criarPrototipo } = require('../app/adaptadores/prototipo.cjs')
  const { criarConstrucao, caminhoGh } = require('../app/adaptadores/construcao.cjs')
  const { criarKit } = require('../app/adaptadores/kit.cjs')
  const { criarNoAr } = require('../app/adaptadores/no-ar.cjs')
  const { CHAVE_SUPABASE, rodarProcesso } = require('../app/adaptadores/contas-cli.cjs')
  const { pedir, pedirApiSupabase, pedirAuthSupabase, sondarSite, lerDeForaSupabase, entrarSupabase, restDaObra } = require('../app/adaptadores/no-ar-rede.cjs')
  const { lerPlanoDoTexto } = require('../app/adaptadores/painel.cjs')
  const { lerKitDoRepositorio } = await import('./gerar-kit-embutido.mjs')

  const S = { claude: process.env.ANTHROPIC_API_KEY, gh: process.env.TESTE_GH_TOKEN, vercel: process.env.TESTE_VERCEL_TOKEN, supabase: process.env.TESTE_SUPABASE_TOKEN }
  const faltam = Object.entries({ ANTHROPIC_API_KEY: S.claude, TESTE_GH_TOKEN: S.gh, TESTE_VERCEL_TOKEN: S.vercel, TESTE_SUPABASE_TOKEN: S.supabase }).filter(([, v]) => !v).map(([k]) => k)
  if (faltam.length) { console.log(`::warning::Faltam os segredos ${faltam.join(', ')}: o teste da construção não rodou.`); return 0 }
  const ORG_SUPABASE = process.env.TESTE_SUPABASE_ORG || 'Atlas Teste'
  const MODELO_LINHA = ['--model', process.env.MODELO_LINHA || 'claude-sonnet-5-5']
  const MODELO_LEVE = ['--model', process.env.MODELO_TESTE || 'claude-haiku-5-5']
  const LIMITE_LINHA_MS = Number(process.env.LIMITE_LINHA_MIN || 100) * 60_000

  const checks = []
  const linhasResumo = []
  const ok = (nome, cond, detalhe = '') => { checks.push(!!cond); const l = `${cond ? 'OK ' : 'ERRO'} ${nome}${detalhe ? ` — ${detalhe}` : ''}`; console.log(l); linhasResumo.push(`- ${cond ? '✅' : '❌'} ${nome}${detalhe ? ` — ${String(detalhe).slice(0, 300)}` : ''}`) }
  const tempo = async (nome, f) => { const t = Date.now(); try { return await f() } finally { const s = Math.round((Date.now() - t) / 1000); console.log(`   (${nome}: ${s} s)`); linhasResumo.push(`  - tempo de ${nome}: ${Math.floor(s / 60)} min ${s % 60} s`) } }
  const esperar = (ms) => new Promise((r) => setTimeout(r, ms))
  const json = (r) => { try { return JSON.parse(r.corpo || 'null') } catch { return null } }

  // ---- APIs só para conferir e limpar (cada uma com o seu token, cada limpeza presa às regras acima) ----
  const gh = (metodo, caminho, corpo = null) => pedir({ host: 'api.github.com', metodo, caminho, corpo, cabecalhos: { Accept: 'application/vnd.github+json', Authorization: `Bearer ${S.gh}`, 'User-Agent': 'atlas-autoteste', 'X-GitHub-Api-Version': '2022-11-28' } })
  const vc = (metodo, caminho) => pedir({ host: 'api.vercel.com', metodo, caminho, cabecalhos: { Accept: 'application/json', Authorization: `Bearer ${S.vercel}` } })
  const sb = (metodo, caminho) => pedir({ host: 'api.supabase.com', metodo, caminho, cabecalhos: { Accept: 'application/json', Authorization: `Bearer ${S.supabase}` } })

  const eu = json(await gh('GET', '/user'))
  const login = eu && typeof eu.login === 'string' ? eu.login : null
  if (!login) { ok('A conta de teste do GitHub responde', false, 'o TESTE_GH_TOKEN não foi aceito'); return 1 }
  if (/^luizfpires$/i.test(login)) { ok('O TESTE_GH_TOKEN é da conta de teste (não da principal)', false, login); return 1 }
  const orgs = json(await sb('GET', '/v1/organizations'))
  if (!Array.isArray(orgs) || !orgs.some((o) => o && o.name === ORG_SUPABASE)) { ok(`O Supabase de teste tem a organização "${ORG_SUPABASE}"`, false); return 1 }

  async function limpar(quando) {
    const feitos = []
    try {
      for (const n of vercelParaApagar(json(await vc('GET', `/v9/projects?search=${PREFIXO}&limit=100`)))) { const r = await vc('DELETE', `/v9/projects/${n}`); feitos.push(`Vercel ${n}: ${r.status}`) }
    } catch (e) { feitos.push(`Vercel: ${e.message}`) }
    try {
      const repos = json(await gh('GET', '/user/repos?per_page=100&affiliation=owner'))
      for (const r of reposParaApagar(repos, login)) { const x = await gh('DELETE', `/repos/${r}`); feitos.push(`GitHub ${r}: ${x.status}`) }
    } catch (e) { feitos.push(`GitHub: ${e.message}`) }
    try {
      for (const ref of supabaseParaApagar(json(await sb('GET', '/v1/projects')), orgs, ORG_SUPABASE)) { const x = await sb('DELETE', `/v1/projects/${ref}`); feitos.push(`Supabase ${ref}: ${x.status}`) }
    } catch (e) { feitos.push(`Supabase: ${e.message}`) }
    console.log(`Limpeza (${quando}): ${feitos.length ? feitos.join('; ') : 'nada a apagar'}`)
    return feitos
  }
  await limpar('antes') // sobra de um teste que caiu no meio: libera as 2 vagas grátis do Supabase

  // ---- A obra, num "computador" de mentira (pastas temporárias) com as contas de teste ----
  const pasta = nomeDoTeste()
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-construcao-'))
  const raiz = path.join(base, 'Obras'); const dadosApp = path.join(base, 'dados'); const home = path.join(base, 'home')
  for (const d of [path.join(raiz, pasta), dadosApp, path.join(home, '.claude')]) fs.mkdirSync(d, { recursive: true })
  process.env.GH_TOKEN = S.gh // o autor dos commits vem do login do gh (autor-git.cjs), como no computador do cliente
  const comChave = (o = {}) => ({ ...o, env: { ...(o.env || {}), ANTHROPIC_API_KEY: S.claude } })
  const executar = (args, o) => executarClaude(args, comChave(o))
  // O que a linha tentou rodar e foi NEGADO (o relatório do teste mostra; é o que mais trava uma obra de cliente).
  const negados = new Map()
  const verNegados = (l) => {
    let j = null
    try { j = JSON.parse(l) } catch { return }
    const lista = j && j.type === 'result' && Array.isArray(j.permission_denials) ? j.permission_denials : []
    for (const d of lista) {
      const cmd = d && d.tool_input && typeof d.tool_input.command === 'string' ? d.tool_input.command : JSON.stringify((d && d.tool_input) || {}).slice(0, 200)
      const chave = `${(d && d.tool_name) || '?'}: ${String(cmd).replace(/\s+/g, ' ').slice(0, 220)}`
      negados.set(chave, (negados.get(chave) || 0) + 1)
    }
  }
  // Diário do teste ao vivo (06/12/2026: o fiscal não deixou relatório e o registro não dizia por quê). Guarda, de cada turno, os
  // agentes chamados e cada comando do ao-vivo com o começo da resposta. Só nomes de agente e saída do próprio comando: nenhuma chave.
  const diario = { aoVivo: [] }
  const pendentes = new Map()
  // Quanto tempo cada agente levou e em que segundo do turno começou (06/12/2026: a construção foi de 465 s para 1246 s numa
  // rodada e o registro não dizia onde; depois, no pedido de mudança, todos saíram "0 s"). A conta mora em diario-agentes.cjs.
  const agentesDoTurno = criarDiarioDeAgentes()
  const verDiario = (l) => {
    agentesDoTurno.ver(l)
    let j = null
    try { j = JSON.parse(l) } catch { return }
    const partes = j && j.message && Array.isArray(j.message.content) ? j.message.content : []
    for (const c of partes) {
      if (c && c.type === 'tool_use' && c.input) {
        if (typeof c.input.command === 'string' && /ao-vivo\.cjs/.test(c.input.command)) pendentes.set(c.id, c.input.command.replace(/\s+/g, ' ').slice(0, 260))
      } else if (c && c.type === 'tool_result' && pendentes.has(c.tool_use_id)) {
        const saida = Array.isArray(c.content) ? c.content.map((x) => (x && x.text) || '').join(' ') : String(c.content || '')
        diario.aoVivo.push(`${pendentes.get(c.tool_use_id)} → ${saida.replace(/\s+/g, ' ').slice(0, 400)}`)
        pendentes.delete(c.tool_use_id)
      }
    }
  }
  const mostrarDiario = (titulo) => {
    { const ag = agentesDoTurno.linhas(); console.log(`   diário (${titulo}): agentes chamados: ${ag.length ? ag.join(' | ') : 'nenhum'}`) }
    // O que o fiscal respondeu (07/12/2026: foi chamado duas vezes no mesmo pedido e o registro não dizia por quê).
    for (const x of agentesDoTurno.respostas(/^[\w-]*:?fiscal:/, 400)) console.log(`   diário (${titulo}): resposta do fiscal: ${x}`)
    // Onde o tempo some sem agente rodando (06/12/2026: 12 minutos do coordenador sozinho depois do último agente).
    { const lentos = agentesDoTurno.comandosLentos(20); console.log(`   diário (${titulo}): comandos do coordenador com 20 s ou mais: ${lentos.length ? '' : 'nenhum'}`); for (const x of lentos) console.log(`     · ${x}`) }
    console.log(`   diário (${titulo}): teste ao vivo: ${diario.aoVivo.length ? '' : pendentes.size ? `${pendentes.size} comando(s) sem resposta registrada: ${[...pendentes.values()].join(' || ')}` : 'nenhum comando do ao-vivo foi rodado'}`)
    for (const x of diario.aoVivo) console.log(`     · ${x}`)
    const neg = [...negados.keys()].filter((c) => /ao-vivo|passos\.json/.test(c))
    if (neg.length) console.log(`   diário (${titulo}): comandos do teste ao vivo NEGADOS: ${neg.join(' || ')}`)
    agentesDoTurno.limpar(); diario.aoVivo.length = 0; pendentes.clear()
  }
  const iniciarFluxo = (args, o) => iniciarClaudeEmFluxo(args, { ...comChave(o), onLinha: (l) => { verNegados(l); verDiario(l); if (o && o.onLinha) o.onLinha(l) } })
  const claudeEstado = async () => ({ conectado: true })
  const memoria = new Map()
  const cofre = { ler: async (k) => (memoria.has(k) ? memoria.get(k) : null), guardar: async (k, v) => { memoria.set(k, v) }, apagar: async (k) => { memoria.delete(k) } }
  await cofre.guardar(CHAVE_SUPABASE, S.supabase)
  await cofre.guardar('atlas/dispositivo', JSON.stringify({ token: 'teste', email: 'teste@atlas' }))

  // O kit do repositório, entregue como o servidor entrega (marca + aviso) e montado pelo kit.cjs de verdade.
  const marca = `teste${Date.now().toString(16)}`
  const kitResp = kitMarcado(lerKitDoRepositorio(path.resolve(__dirname, '..')), marca)
  const kit = criarKit({ dadosApp, cofre, hashComputador: async () => 'f'.repeat(64), api: 'https://kit.teste.invalid', buscar: async () => ({ ok: true, status: 200, headers: { get: () => null }, text: async () => JSON.stringify(kitResp) }) })

  const disparoLeve = criarDisparo({ raiz, dadosApp, claudeEstado, executar, modelo: () => MODELO_LEVE })
  const disparoVistoria = criarDisparo({ raiz, dadosApp, claudeEstado, executar, modelo: () => MODELO_LINHA })
  const modos = { gravar: async (p, modo) => { fs.mkdirSync(path.join(raiz, p, '.atlas'), { recursive: true }); fs.writeFileSync(path.join(raiz, p, '.atlas', 'modo.json'), JSON.stringify({ modo })) } }
  const construcao = criarConstrucao({
    raiz, dadosApp, home, modos, claudeEstado, executar, iniciarFluxo, exigirPlugin: true,
    modelo: () => MODELO_LINHA,
    pluginDir: (p) => kit.diretorio(p), comandosDoKit: (p) => kit.comandos(p),
    autorDosCommits: (dir) => require('../app/adaptadores/autor-git.cjs').garantirAutor(dir, caminhoGh()),
    // As contas que o cliente liga na tela das contas: o GitHub e o Supabase de teste. A Vercel NÃO vai para a linha: ela é a conta
    // principal do Luiz e só o "Colocar no ar" (com o nome atlas-teste-…) publica nela.
    envContas: () => ({ GH_TOKEN: S.gh, SUPABASE_ACCESS_TOKEN: S.supabase }),
    contatoDoDono: () => process.env.TESTE_EMAIL_DONO || 'megaconstrutora000@gmail.com', // o e-mail da licença no app
  })

  let vercelUsada = false
  const vercel = async (args, o = {}) => {
    vercelUsada = true
    const r = await rodarProcesso('vercel', [...args, '--token', S.vercel], { env: envMinimo({ ...(o.env || {}) }), cwd: o.cwd, timeoutMs: o.timeoutMs || 120_000, entrada: o.entrada ?? null })
    // O que a Vercel respondeu quando recusou (sem a chave): é o que explica um "vercel-link" ou "vercel-deploy".
    if (r.codigo !== 0) console.log(`   vercel ${args.slice(0, 3).join(' ')} → código ${r.codigo}: ${String(r.saida || '').split(S.vercel).join('***').replace(/\s+/g, ' ').slice(-600)}`)
    return r
  }
  const supabase = (args, o = {}) => rodarProcesso('supabase', args, { env: envMinimo({ ...(o.env || {}) }), cwd: o.cwd, timeoutMs: o.timeoutMs || 300_000 })
  // O git do teste precisa entrar no repositório privado como o app entra (lá é o gh das contas; aqui, o token de teste num
  // cabeçalho só do github.com, passado pelo ambiente: nunca em arquivo nem na linha de comando). Sem isto o "buscar a main do
  // GitHub" falhava calado e o teste publicava a versão do computador (04/12/2026: a publicação quebrada nunca era publicada).
  const cabecalhoGit = `AUTHORIZATION: basic ${Buffer.from(`x-access-token:${S.gh}`).toString('base64')}`
  const gitObra = (args, { cwd } = {}) => rodarProcesso('git', args, { env: envMinimo({ GIT_CONFIG_NOSYSTEM: '1', GH_TOKEN: S.gh, GIT_TERMINAL_PROMPT: '0', GIT_CONFIG_COUNT: '1', GIT_CONFIG_KEY_0: 'http.https://github.com/.extraheader', GIT_CONFIG_VALUE_0: cabecalhoGit }), cwd, timeoutMs: 60_000 })
  let posobra = null // criado depois do noAr (o "Publicar agora" usa o mesmo Colocar no ar)
  const noAr = criarNoAr({
    raiz, cofre, vercel, supabase,
    git: gitObra,
    apiSupabase: (m, c, corpo, token) => pedirApiSupabase(m, c, corpo, token),
    authSupabase: (ref, m, c, corpo, chave) => pedirAuthSupabase(ref, m, c, corpo, chave),
    medirVelocidade: (url) => require('../app/adaptadores/print-sistema.cjs').medirAbertura({ url }),
    // Como no app: tentativa de leitura de fora e o teste do vizinho, no banco de teste de verdade (06/12/2026).
    lerDeFora: (ref, chave, tabela) => lerDeForaSupabase(ref, chave, tabela),
    vizinho: { entrar: (ref, chave, email, senha) => entrarSupabase(ref, chave, email, senha), rest: (ref, chave, portador, metodo, tabela, filtro, corpo) => restDaObra(ref, chave, portador, metodo, tabela, filtro, corpo) },
    sondar: (url) => sondarSite(url),
    perguntar: (p, pedido) => disparoVistoria.perguntar(p, pedido, { permitirGit: true, tipo: 'vistoria' }),
    // "Corrigir e continuar" (o cliente na tela da vistoria): o mesmo caminho do app, pelo pós-obra (milestone novo e a linha religa).
    // Conserto sozinho (04/12/2026), como no app: defeito da obra na publicação vai para a linha sem ninguém tocar.
    corrigirSozinho: true,
    aoFicarNoAr: (p) => require('../app/adaptadores/ocorrencias.cjs').criarOcorrencias({ raiz }).fecharDaPublicacao(p),
    antesDeCorrigir: (p) => posobra.aguardarLivre(p),
    correcaoNaFila: (p) => posobra.temFila(p),
    aplicarCorrecao: (p) => posobra.aplicarFila(p),
    corrigir: async (p, achados) => posobra.executar(p, { tipo: 'quebrou', texto: `Antes de abrir ao público, falta corrigir: ${achados.join(' ')}` }, { entendi: 'Você quer abrir o sistema ao público com tudo seguro. Vou:', passos: achados, minutos: 20 }),
    linhaRodando: (p) => construcao.linha.rodando(p),
  })
  posobra = require('../app/adaptadores/posobra.cjs').criarPosObra({ raiz, disparo: disparoLeve, construcao, git: gitObra, noAr: { iniciar: (p, n) => noAr.iniciar(p, n), estado: (p) => noAr.estado(p) }, licenca: { verificar: async () => ({ ok: true }) } })

  // A linha roda e o Atlas faz o papel do vigia e do cliente ("precisa de você": escolhe a recomendada, como na tela).
  // Guarda o que a linha disse e as opções que ofereceu: pedir login/senha ao cliente é falha (Guilherme, 03/12/2026).
  const falasDaLinha = []
  async function rodarLinha(rotulo) {
    const inicio = Date.now()
    const historico = []
    let religadas = 0
    await tempo(rotulo, async () => {
      for (;;) {
        while (construcao.linha.rodando(pasta)) {
          if (Date.now() - inicio > LIMITE_LINHA_MS) { construcao.linha.parar(pasta); historico.push('passou do tempo-limite'); return }
          await esperar(15_000)
        }
        const fim = construcao.linha.ultimoFim(pasta) || {}
        historico.push(`${fim.motivo || '?'} (${pctDoPlan()}%)`)
        falasDaLinha.push([fim.fala || '', ...(Array.isArray(fim.opcoes) ? fim.opcoes.map((o) => `${o && o.rotulo} ${o && o.explica}`) : [])].join(' | '))
        console.log(`   turno terminou: ${fim.motivo} · PLAN ${pctDoPlan()}%${fim.fala ? ` · "${String(fim.fala).slice(0, 300)}"` : ''}`)
        if (pctDoPlan() >= 100 || fim.motivo === 'cota' || religadas >= 4 || Date.now() - inicio > LIMITE_LINHA_MS) return
        religadas++
        const op = Array.isArray(fim.opcoes) ? (fim.opcoes.find((o) => o && o.recomendada) || fim.opcoes[0]) : null
        construcao.linha.religar(pasta, op && op.rotulo ? { decisao: op.rotulo } : {})
      }
    })
    return { historico }
  }
  const pctDoPlan = () => { try { return lerPlanoDoTexto(fs.readFileSync(path.join(raiz, pasta, 'PLAN.md'), 'utf8')).pct } catch { return 0 } }
  let falhou = false
  try {
    // 1. Protótipo (modelo barato: o desenho já tem o seu próprio teste diário).
    const p = criarPrototipo({ raiz, disparo: disparoLeve })
    let proto = null
    try { proto = await tempo('protótipo', () => p.desenhar(pasta, 'Barbearia do teste', ESTILO, RELATO)) } catch (x) { ok('Desenhar o protótipo', false, x && x.message) }
    ok('Protótipo desenhado', !!(proto && proto.versoes && proto.versoes[0] && proto.versoes[0].telas.length), proto && `${proto.versoes[0].telas.length} telas`)
    if (!proto) throw new Error('sem-prototipo')
    try { await require('../app/adaptadores/estilo.cjs').criarEstilo({ raiz, disparo: disparoLeve }).materializar(pasta, { tipo: 'estilo', estilo: ESTILO, entrada: { sentimentos: ['simples'] } }) } catch (x) { ok('Gravar o design-system.md', false, x && x.message) }

    // 2. O kit da obra e o plano.
    const k = await kit.entregar(pasta)
    ok('Kit entregue e montado como plugin', k.ok && !!kit.diretorio(pasta), k.mensagem || '')
    ok('Ferramentas do kit liberadas para a linha', kit.comandos(pasta).length >= 3, kit.comandos(pasta).length + ' comandos')
    let plano = null
    try { plano = await tempo('planejar', () => construcao.planejar(pasta, 'Barbearia do teste')) } catch (x) { ok('O Atlas propõe as etapas', false, x && x.message) }
    if (plano) ok('O Atlas propõe as etapas', plano.etapas.length >= 1, plano.etapas.map((e) => e.nome).join(' · '))

    // 3. A linha de produção constrói (uma etapa só) e o Atlas faz o papel do vigia e do cliente.
    // As capacidades que o Atlas detecta, aceitas como o cliente aceita no quadro "o que o sistema vai ter".
    const caps = plano && Array.isArray(plano.capacidades) ? plano.capacidades : ['lgpd-basico']
    linhasResumo.push(`  - capacidades: ${caps.join(', ')}`)
    await construcao.iniciar(pasta, 'Barbearia do teste', 'automatico', etapasDoTeste(), null, caps)
    const inicioDaObra = Date.now()
    const { historico } = await rodarLinha('construção')
    // Projeto da obra (05/12/2026): a linha escreve projeto.md antes da primeira etapa. Aviso (não falha): a obra segue sem ele.
    try {
      const arq = path.join(raiz, pasta, 'projeto.md')
      const st = fs.statSync(arq)
      const s = Math.max(0, Math.round((st.mtimeMs - inicioDaObra) / 1000))
      const partes = (fs.readFileSync(arq, 'utf8').match(/^## (O que o sistema guarda|Quem pode ver e mudar|Regras|O que cada tela usa)/gm) || []).length
      linhasResumo.push(`  - projeto da obra: escrito ${Math.floor(s / 60)} min ${s % 60} s depois de a obra começar, com ${partes} de 4 partes`)
    } catch { linhasResumo.push('  - projeto da obra: NÃO foi escrito'); console.log('::warning::A linha não escreveu o projeto da obra (projeto.md)') }
    // Fundação pronta (06/12/2026): o Atlas grava a base por código e a linha instala, monta e testa uma vez. Aviso (não falha).
    try {
      const arqF = path.join(raiz, pasta, '.atlas', 'fundacao.json')
      const reg = JSON.parse(fs.readFileSync(arqF, 'utf8'))
      const s = Math.max(0, Math.round((fs.statSync(arqF).mtimeMs - inicioDaObra) / 1000))
      linhasResumo.push(`  - fundação: ${reg.arquivos.length} arquivos gravados por código; conferência ${reg.conferida === true ? `passou ${s} s depois de a obra começar` : reg.conferida === 'falhou' ? 'FALHOU (a obra seguiu)' : 'não foi rodada pela linha'}`)
      if (reg.conferida !== true) console.log('::warning::A fundação da obra não foi conferida com sucesso (.atlas/fundacao.json)')
    } catch { linhasResumo.push('  - fundação: NÃO foi gravada'); console.log('::warning::O Atlas não gravou a fundação da obra') }
    // Banco de amostra (06/12/2026): a linha escreveu registros de exemplo para o inspetor ver as telas de dentro? Aviso (não falha).
    try {
      const dadosAmostra = fs.readFileSync(path.join(raiz, pasta, 'src', 'amostra', 'dados.ts'), 'utf8')
      const comLinhas = [...dadosAmostra.matchAll(/^\s*["']?([a-z_][a-z0-9_]*)["']?\s*:\s*\[\s*[^\]\s]/gim)].map((m) => m[1])
      linhasResumo.push(`  - banco de amostra: ${comLinhas.length ? `registros de exemplo em ${comLinhas.join(', ')}` : 'NENHUMA tabela com registro de exemplo'}`)
      console.log(`   banco de amostra: ${comLinhas.length ? comLinhas.join(', ') : 'nenhuma tabela com registro de exemplo'}`)
      if (!comLinhas.length) console.log('::warning::A linha não escreveu registros de exemplo (src/amostra/dados.ts): o inspetor não viu as telas de dentro')
    } catch { linhasResumo.push('  - banco de amostra: a obra não tem (src/amostra/dados.ts)'); console.log('::warning::A obra nasceu sem o banco de amostra') }
    const fim = construcao.linha.ultimoFim(pasta) || {}
    ok('A linha construiu a obra até 100%', pctDoPlan() >= 100, `${historico.join(' → ')}`)
    if (negados.size) {
      console.log('   comandos NEGADOS à linha:'); for (const [c, n] of negados) console.log(`     ${n}x ${c}`)
      linhasResumo.push(`  - comandos negados à linha: ${[...negados].map(([c, n]) => `${n}x \`${c}\``).join('; ')}`)
    }
    // Comando negado que a linha contornou (a obra chegou a 100%) é aviso para a lista, não falha do teste.
    if (negados.size) console.log(`::warning::${negados.size} comandos negados à linha (ver o resumo)`)
    if (fim.consumo) linhasResumo.push(`  - consumo da linha: ${JSON.stringify(fim.consumo).slice(0, 400)}`)
    const remoto = await rodarProcesso('git', ['remote', 'get-url', 'origin'], { env: envMinimo(), cwd: path.join(raiz, pasta), timeoutMs: 15_000 })
    ok('A obra ficou guardada no GitHub do cliente', remoto.codigo === 0 && /github\.com/.test(remoto.saida), String(remoto.saida || '').trim())
    const ramos = json(await gh('GET', `/repos/${login}/${pasta}/commits?per_page=5`))
    ok('O GitHub tem as mudanças da obra', Array.isArray(ramos) && ramos.length > 0, Array.isArray(ramos) ? `${ramos.length}+ mudanças na main` : 'repositório não encontrado com o nome da obra')
    if (pctDoPlan() < 100) throw new Error('obra-incompleta')

    // 4. Colocar no ar.
    await noAr.iniciar(pasta, pasta)
    let e = noAr.estado(pasta)
    let correcoes = 0
    await tempo('colocar no ar', async () => {
      const t0 = Date.now()
      for (;;) {
        while ((e.fase === 'rodando' || e.fase === 'corrigindo') && Date.now() - t0 < 120 * 60_000) { await esperar(15_000); e = noAr.estado(pasta) }
        // Vistoria reprovou: o cliente aperta "Corrigir e continuar" (até 2 vezes); a linha corrige e a vistoria roda de novo sozinha.
        if (e.fase !== 'vistoria' || correcoes >= 2 || Date.now() - t0 >= 120 * 60_000) return
        correcoes++
        console.log(`   vistoria reprovou (${correcoes}ª): ${(e.achados || []).join(' | ').slice(0, 600)}`)
        linhasResumo.push(`  - vistoria reprovou e o cliente apertou "Corrigir e continuar" (${correcoes}ª vez): ${(e.achados || []).join(' | ').slice(0, 400)}`)
        e = await noAr.corrigir(pasta)
      }
    })
    console.log('   passos:', JSON.stringify(e.passos), e.erro ? `erro: ${JSON.stringify(e.erro)}` : '', e.achados && e.achados.length ? `achados: ${e.achados.join(' | ')}` : '', e.avisos && e.avisos.length ? `avisos: ${e.avisos.join(' | ')}` : '')
    for (const passo of e.passos || []) if (['vistoria', 'banco', 'publicar', 'teste'].includes(passo.id)) ok(`Colocar no ar · ${passo.id}`, passo.estado === 'feito', passo.estado === 'atencao' && passo.id === 'vistoria' ? `vistoria reprovou: ${(e.achados || []).join(' | ')}` : passo.estado === 'erro' && e.erro ? `${e.erro.motivo}${e.erro.detalhe ? `: ${e.erro.detalhe}` : ''}` : passo.estado)
    // Teste do vizinho (06/12/2026): aviso, não falha. Diz o que o Atlas conseguiu provar no banco de teste de verdade.
    { const tudo = JSON.stringify(e); const m = /Teste do vizinho[^"\\]{0,200}/.exec(tudo); const naoFez = (e.avisos || []).find((x) => /teste do vizinho/i.test(x))
      linhasResumo.push(`  - teste do vizinho: ${m ? m[0] : naoFez ? 'NÃO rodou (o Atlas avisou o dono)' : (e.achados || []).some((x) => /teste do vizinho/i.test(x)) ? 'achou furo e segurou a publicação' : 'sem registro'}`) }
    ok('O sistema está no ar e responde', e.fase === 'noar' && !!e.endereco, e.endereco || e.fase)
    if (e.fase !== 'noar') throw new Error('nao-publicou')

    // 5. Depois de publicado (as correções de 03/12 à tarde): o cliente pede uma mudança numa tela que só abre com login.
    //    O fiscal precisa entrar com uma conta de teste criada na hora (nunca pedir login ao cliente) e apagar no fim;
    //    depois o "Publicar agora" tem de subir a main do GitHub (a linha faz o merge lá), não uma versão velha do computador.
    const dirObra = path.join(raiz, pasta)
    try {
      await posobra.executar(pasta, { tipo: 'mudar', texto: 'Na agenda do dia, mostre o serviço ao lado do nome do cliente (por exemplo: "João · Corte").' }, { entendi: 'Você quer ver o serviço ao lado do nome na agenda. Vou:', passos: ['Mostrar o serviço ao lado do nome de cada horário na agenda do dia'], minutos: 15 })
    } catch (x) { ok('Pedir mudança com o sistema no ar', false, x && x.message) }
    mostrarDiario('até a obra no ar')
    const pos = await rodarLinha('pedido de mudança')
    // Luiz (06/12/2026, 20h28): em pedido de mudança o fiscal confere depois, sempre (numa rodada o coordenador pulou).
    const fiscalNaMudanca = agentesDoTurno.linhas().filter((x) => /^[\w-]*:?fiscal:/.test(x))
    mostrarDiario('pedido de mudança')
    ok('O fiscal conferiu o pedido de mudança depois de pronto', fiscalNaMudanca.length >= 1, fiscalNaMudanca.join(' | ') || 'o fiscal não foi chamado')
    ok('A mudança pedida foi construída', pctDoPlan() >= 100, pos.historico.join(' → '))
    const pediuLogin = falasDaLinha.filter((f) => /credencia|\blogins?\b|\bsenhas?\b/i.test(f) && /(passe|mande|envie|informe|dar|me d[êe]|forne[çc]a|preciso d)/i.test(f))
    ok('A linha nunca pediu login ou senha ao cliente', pediuLogin.length === 0, pediuLogin.join(' || ').slice(0, 300))
    const relatorios = []
    const varrer = (d) => { try { for (const n of fs.readdirSync(d, { withFileTypes: true })) { const c = path.join(d, n.name); if (n.isDirectory()) varrer(c); else if (n.name === 'relatorio.json') relatorios.push(c) } } catch { /* sem pasta */ } }
    varrer(path.join(dirObra, '.atlas', 'ao-vivo'))
    const rels = relatorios.map((r) => { try { return JSON.parse(fs.readFileSync(r, 'utf8')) } catch { return null } }).filter(Boolean)
    const comConta = rels.filter((r) => (r.passos || []).some((x) => /conta de teste/.test(x.desc || '')))
    ok('O fiscal abriu o sistema de verdade e entrou com conta de teste', comConta.length > 0, `${rels.length} testes ao vivo; ${comConta.length} com conta de teste${rels.find((r) => r.semConta) ? `; sem conta: ${rels.find((r) => r.semConta).semConta}` : ''}`)
    const reg = (() => { try { return JSON.parse(fs.readFileSync(path.join(dirObra, '.atlas', 'no-ar.json'), 'utf8')) } catch { return {} } })()
    try {
      const chaves = json(await sb('GET', `/v1/projects/${reg.ref}/api-keys?reveal=true`))
      const sec = (Array.isArray(chaves) ? chaves : []).find((k) => k && (k.type === 'secret' || k.name === 'service_role'))
      const us = sec ? json(await pedir({ host: `${reg.ref}.supabase.co`, metodo: 'GET', caminho: '/auth/v1/admin/users?per_page=200', cabecalhos: { apikey: sec.api_key, Authorization: `Bearer ${sec.api_key}` } })) : null
      const lista = Array.isArray(us) ? us : (us && us.users) || []
      const sobras = lista.filter((u) => /^teste-atlas-/.test(u.email || ''))
      ok('Nenhuma conta de teste ficou no banco do cliente', !!sec && sobras.length === 0, sec ? `${lista.length} contas no banco; ${sobras.length} de teste` : 'não li a chave do banco')
    } catch (x) { ok('Nenhuma conta de teste ficou no banco do cliente', false, x && x.message) }

    // "Publicar agora": a produção tem de ficar com o mesmo commit da main do GitHub.
    const mainGh = json(await gh('GET', `/repos/${login}/${pasta}/commits/main`))
    try { await posobra.publicarAgora(pasta, pasta) } catch (x) { ok('Publicar agora', false, x && x.message) }
    let ep = noAr.estado(pasta)
    await tempo('publicar agora', async () => { const t0 = Date.now(); await esperar(5000); ep = noAr.estado(pasta); while ((ep.fase === 'rodando' || ep.fase === 'corrigindo') && Date.now() - t0 < 60 * 60_000) { await esperar(10_000); ep = noAr.estado(pasta) } })
    ok('Publicar agora terminou no ar', ep.fase === 'noar', ep.fase + (ep.erro ? `: ${JSON.stringify(ep.erro)}` : ''))
    // A versão publicada: a que o Atlas registrou ao publicar (.atlas/no-ar.json) ou, sem ela, a que a Vercel informa.
    const regDepois = (() => { try { return JSON.parse(fs.readFileSync(path.join(dirObra, '.atlas', 'no-ar.json'), 'utf8')) } catch { return {} } })()
    const deps = json(await vc('GET', `/v6/deployments?app=${pasta}&target=production&limit=1`))
    const dep = deps && Array.isArray(deps.deployments) ? deps.deployments[0] : null
    const shaProd = regDepois.commit || (dep && dep.meta ? (dep.meta.gitCommitSha || dep.meta.githubCommitSha) : null)
    ok('A produção ficou com a main do GitHub (não uma versão velha)', !!mainGh && !!shaProd && shaProd === mainGh.sha, `produção ${shaProd ? shaProd.slice(0, 7) : '?'} · main ${mainGh && mainGh.sha ? mainGh.sha.slice(0, 7) : '?'}`)
    const site = await sondarSite(e.endereco).catch(() => null)
    ok('O sistema continua respondendo depois do Publicar agora', !!site && site.status >= 200 && site.status < 400, site ? `status ${site.status}` : 'sem resposta')

    // 6. Obra "envelhecida" (proposta 1, Luiz, 04/12/2026): o cliente de verdade pede mudança numa obra de semanas, com paradas
    //    velhas no livro (foi assim que travou o Eduardo e o Guilherme). Estraga de propósito e pede outra mudança: o Atlas tem
    //    de se virar sozinho, sem esperar a parada velha, sem pedir login e sem mostrar texto técnico ao cliente.
    //    Só roda com OBRA_ANTIGA=1 (mais um turno pago da linha): toda semana, e quando mandar.
    if (process.env.OBRA_ANTIGA === '1') {
      const livro = path.join(dirObra, 'docs', 'ocorrencias.json')
      let d = { versao: 1, proximo_id: 1, ocorrencias: [] }
      try { const j = JSON.parse(fs.readFileSync(livro, 'utf8')); if (j && Array.isArray(j.ocorrencias)) d = j } catch { /* livro novo */ }
      const dia = 24 * 60 * 60_000
      const velha = (o) => { const id = d.proximo_id++; d.ocorrencias.push({ id, bloqueia: [], tentativas: [], status: 'aberta', aberta_em: new Date(Date.now() - 10 * dia).toISOString(), ...o }); return id }
      // (a) a parada da Vercel que ficava "esperando até a data" (Guilherme, 03/12); (b) uma parada técnica vencida, sem passo a passo de leigo (Eduardo, 03/12).
      velha({ servico: 'Vercel', motivo: 'a Vercel não publica a main sozinha: o autor do commit não tem acesso ao time (TEAM_ACCESS_REQUIRED)', acao: 'publicar pelo Atlas', liberar_em: new Date(Date.now() + 2 * dia).toISOString() })
      velha({ servico: 'Sites de preços', motivo: 'acesso negado pela permissão deste computador; busca automática sem prova com dados reais', acao: 'conferir endereços e formato, definir SETOP_MG_URL, testar a busca com dados reais', liberar_em: new Date(Date.now() - 9 * dia).toISOString() })
      fs.mkdirSync(path.dirname(livro), { recursive: true })
      fs.writeFileSync(livro, JSON.stringify(d, null, 2) + '\n')
      const antes = falasDaLinha.length
      try {
        await posobra.executar(pasta, { tipo: 'mudar', texto: 'Na agenda do dia, mostre no topo quantos horários tem hoje (por exemplo: "3 horários hoje").' }, { entendi: 'Você quer ver no topo da agenda quantos horários tem no dia. Vou:', passos: ['Mostrar no topo da agenda do dia a quantidade de horários'], minutos: 15 })
      } catch (x) { ok('Obra antiga: pedir mudança', false, x && x.message) }
      const ant = await rodarLinha('pedido de mudança em obra antiga')
      ok('Obra antiga: a mudança foi construída mesmo com paradas velhas no livro', pctDoPlan() >= 100, ant.historico.join(' → '))
      const falas = falasDaLinha.slice(antes)
      const pediu = falas.filter((f) => /credencia|\blogins?\b|\bsenhas?\b/i.test(f) && /(passe|mande|envie|informe|dar|me d[êe]|forne[çc]a|preciso d)/i.test(f))
      ok('Obra antiga: a linha não pediu login nem senha', pediu.length === 0, pediu.join(' || ').slice(0, 300))
      const liberar = falas.filter((f) => /liberar (o )?(bash|comando|permiss)/i.test(f))
      ok('Obra antiga: a linha não ofereceu "liberar permissão"', liberar.length === 0, liberar.join(' || ').slice(0, 300))
      // O que a tela do cliente mostraria agora: nunca o texto técnico da linha.
      const { criarOcorrencias } = require('../app/adaptadores/ocorrencias.cjs')
      const tela = await criarOcorrencias({ raiz }).ler(pasta).catch((x) => ({ erro: x && x.message }))
      const visto = tela ? JSON.stringify([tela.titulo, tela.motivo, tela.passos]) : ''
      ok('Obra antiga: a tela de parada não mostra texto técnico ao cliente', !/SETOP_MG_URL|TEAM_ACCESS|permissão deste computador/.test(visto) && !(tela && tela.erro), tela ? visto.slice(0, 300) : 'nenhuma parada esperando o cliente')
    }

    // 7. Publicação quebrada (Luiz, 04/12/2026: "quero que inclua no teste de ponta a ponta esse cenário"): estraga a main do
    //    GitHub de propósito (erro de escrita no arquivo de entrada: o sistema não monta na Vercel) e manda "Publicar agora".
    //    O Atlas tem de abrir o conserto SOZINHO, a linha corrige, ele publica de novo e o sistema volta a responder.
    //    Só roda com PUBLICACAO_QUEBRADA=1 (mais um turno pago da linha).
    if (process.env.PUBLICACAO_QUEBRADA === '1') {
      let entrada = null
      for (const c of ['src/main.tsx', 'src/main.jsx', 'src/main.ts', 'src/main.js', 'src/index.tsx', 'src/index.jsx']) {
        const r = json(await gh('GET', `/repos/${login}/${pasta}/contents/${c}?ref=main`))
        if (r && typeof r.sha === 'string' && typeof r.content === 'string') { entrada = { caminho: c, sha: r.sha, texto: Buffer.from(r.content, 'base64').toString('utf8') }; break }
      }
      ok('Publicação quebrada: achei o arquivo de entrada do sistema para estragar', !!entrada, entrada ? entrada.caminho : 'nenhum src/main.* na main')
      if (entrada) {
        const MARCA = 'const atlasTesteQuebradoDeProposito: = ;'
        const posto = await gh('PUT', `/repos/${login}/${pasta}/contents/${entrada.caminho}`, { message: 'teste do Atlas: erro de propósito na entrada', content: Buffer.from(`${entrada.texto}\n${MARCA}\n`, 'utf8').toString('base64'), sha: entrada.sha, branch: 'main' })
        ok('Publicação quebrada: a main do GitHub ficou com o erro de propósito', posto.status >= 200 && posto.status < 300, `status ${posto.status}`)
        const antesFalas = falasDaLinha.length
        try { await posobra.publicarAgora(pasta, pasta) } catch (x) { ok('Publicação quebrada: Publicar agora começou', false, x && x.message) }
        let eq = noAr.estado(pasta)
        let viuConserto = false
        const fases = []
        let toquesVistoria = 0
        await tempo('publicação quebrada e conserto sozinho', async () => {
          const t0 = Date.now()
          await esperar(5000)
          for (;;) {
            eq = noAr.estado(pasta)
            if (fases[fases.length - 1] !== eq.fase) fases.push(eq.fase)
            if (eq.fase === 'corrigindo' && eq.sozinho) viuConserto = true
            // A vistoria reprovou de novo depois do conserto sozinho: o teste faz o papel do cliente e toca em "Corrigir e continuar" (até 2 vezes).
            if (eq.fase === 'vistoria' && (eq.achados || []).length && toquesVistoria < 2) { toquesVistoria++; console.log('   vistoria achou:', JSON.stringify(eq.achados).slice(0, 400)); try { await noAr.corrigir(pasta) } catch { /* fica o estado */ } await esperar(10_000); continue }
            if ((eq.fase !== 'rodando' && eq.fase !== 'corrigindo') || Date.now() - t0 > 90 * 60_000) break
            // O teste faz o papel do vigia e do cliente: se a linha parar pedindo uma decisão, escolhe a recomendada.
            if (eq.fase === 'corrigindo' && !construcao.linha.rodando(pasta) && pctDoPlan() < 100) {
              const fim = construcao.linha.ultimoFim(pasta) || {}
              const op = Array.isArray(fim.opcoes) ? (fim.opcoes.find((o) => o && o.recomendada) || fim.opcoes[0]) : null
              falasDaLinha.push([fim.fala || '', ...(Array.isArray(fim.opcoes) ? fim.opcoes.map((o) => `${o && o.rotulo} ${o && o.explica}`) : [])].join(' | '))
              try { construcao.linha.religar(pasta, op && op.rotulo ? { decisao: op.rotulo } : {}) } catch { /* a publicação segue sozinha */ }
            }
            await esperar(10_000)
          }
        })
        // O que o computador tinha na hora: sem isto não dá para saber se o erro do GitHub chegou a ser publicado.
        const gq = async (...a) => { try { const r = await gitObra(a, { cwd: dirObra }); return `${r.codigo}:${String(r.saida || '').trim().split('\n').slice(-2).join(' / ').slice(0, 200)}` } catch (x) { return `falhou:${x && x.message}` } }
        console.log('   git:', JSON.stringify({ ramo: await gq('rev-parse', '--abbrev-ref', 'HEAD'), aqui: await gq('rev-parse', 'HEAD'), github: await gq('rev-parse', 'origin/main'), fetch: await gq('fetch', 'origin', 'main'), estado: await gq('status', '-sb') }), 'avisos:', (eq.avisos || []).join(' | '), eq.erro ? `erro: ${JSON.stringify(eq.erro)}` : '')
        const shaQuebrado = json(posto) && json(posto).commit ? json(posto).commit.sha : null
        const regQ = (() => { try { return JSON.parse(fs.readFileSync(path.join(dirObra, '.atlas', 'no-ar.json'), 'utf8')) } catch { return {} } })()
        ok('Publicação quebrada: a versão com o erro chegou a este computador para ser publicada', fases.includes('corrigindo') || fases.includes('erro') || regQ.commit === shaQuebrado, `fases ${fases.join(' → ')}; avisos: ${(eq.avisos || []).join(' | ').slice(0, 200) || 'nenhum'}`)
        ok('Publicação quebrada: o Atlas abriu o conserto sozinho (ninguém tocou em "Corrigir e continuar")', viuConserto, fases.join(' → '))
        ok('Publicação quebrada: depois do conserto o sistema voltou para o ar', eq.fase === 'noar', eq.fase + (eq.erro ? `: ${JSON.stringify(eq.erro)}` : ''))
        const depoisGh = json(await gh('GET', `/repos/${login}/${pasta}/contents/${entrada.caminho}?ref=main`))
        const textoDepois = depoisGh && typeof depoisGh.content === 'string' ? Buffer.from(depoisGh.content, 'base64').toString('utf8') : null
        ok('Publicação quebrada: a linha tirou o erro da main do GitHub', textoDepois !== null && !textoDepois.includes(MARCA), textoDepois === null ? 'não li o arquivo' : textoDepois.includes(MARCA) ? 'o erro continua lá' : 'sem o erro')
        const siteQ = await sondarSite(e.endereco).catch(() => null)
        ok('Publicação quebrada: o sistema responde no endereço de verdade', !!siteQ && siteQ.status >= 200 && siteQ.status < 400, siteQ ? `status ${siteQ.status}` : 'sem resposta')
        const pediuQ = falasDaLinha.slice(antesFalas).filter((f) => /credencia|\blogins?\b|\bsenhas?\b/i.test(f) && /(passe|mande|envie|informe|dar|me d[êe]|forne[çc]a|preciso d)/i.test(f))
        ok('Publicação quebrada: a linha não pediu login nem senha', pediuQ.length === 0, pediuQ.join(' || ').slice(0, 300))
      }
    }
  } catch (x) {
    falhou = true
    if (!checks.length || checks.every(Boolean)) ok('O teste chegou ao fim', false, x && x.message)
  } finally {
    try { construcao.encerrar() } catch { /* já parada */ }
    try { kit.descartarTudo() } catch { /* temporário */ }
    const feitos = await limpar('depois')
    linhasResumo.push(`- Limpeza: ${feitos.length ? feitos.join('; ') : 'nada a apagar'}${vercelUsada ? '' : ' (a Vercel não chegou a ser usada)'}`)
  }

  const tudo = !falhou && checks.length > 0 && checks.every(Boolean)
  console.log(`\n${tudo ? 'TUDO CERTO' : 'FALHOU'}`)
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `\n## Construção de verdade (autoteste)\n- Resultado: **${tudo ? 'tudo certo' : 'FALHOU'}** (${checks.filter(Boolean).length} de ${checks.length})\n${linhasResumo.join('\n')}\n`)
  return tudo ? 0 : 1
}

module.exports = { PREFIXO, ehDoTeste, nomeDoTeste, vercelParaApagar, reposParaApagar, supabaseParaApagar, kitMarcado, etapasDoTeste }

if (require.main === module) principal().then((c) => process.exit(c), (x) => { console.error(x); process.exit(1) })
