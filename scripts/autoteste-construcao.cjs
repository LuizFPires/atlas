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
  return [{ n: 'M1', nome: 'Agenda da barbearia funcionando', desc: 'Entrada do dono (e-mail e senha) e as duas telas do protótipo (agenda do dia e novo horário), com os horários guardados no banco (Supabase).' }]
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
  const { pedir, pedirApiSupabase, pedirAuthSupabase, sondarSite } = require('../app/adaptadores/no-ar-rede.cjs')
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
  const gh = (metodo, caminho) => pedir({ host: 'api.github.com', metodo, caminho, cabecalhos: { Accept: 'application/vnd.github+json', Authorization: `Bearer ${S.gh}`, 'User-Agent': 'atlas-autoteste', 'X-GitHub-Api-Version': '2022-11-28' } })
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
  const iniciarFluxo = (args, o) => iniciarClaudeEmFluxo(args, { ...comChave(o), onLinha: (l) => { verNegados(l); if (o && o.onLinha) o.onLinha(l) } })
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
  const posobra = require('../app/adaptadores/posobra.cjs').criarPosObra({ raiz, disparo: disparoLeve, construcao, licenca: { verificar: async () => ({ ok: true }) } })
  const noAr = criarNoAr({
    raiz, cofre, vercel, supabase,
    git: (args, { cwd } = {}) => rodarProcesso('git', args, { env: envMinimo({ GIT_CONFIG_NOSYSTEM: '1' }), cwd, timeoutMs: 15_000 }),
    apiSupabase: (m, c, corpo, token) => pedirApiSupabase(m, c, corpo, token),
    authSupabase: (ref, m, c, corpo, chave) => pedirAuthSupabase(ref, m, c, corpo, chave),
    sondar: (url) => sondarSite(url),
    perguntar: (p, pedido) => disparoVistoria.perguntar(p, pedido, { permitirGit: true, tipo: 'vistoria' }),
    // "Corrigir e continuar" (o cliente na tela da vistoria): o mesmo caminho do app, pelo pós-obra (milestone novo e a linha religa).
    corrigir: async (p, achados) => posobra.executar(p, { tipo: 'quebrou', texto: `Antes de abrir ao público, falta corrigir: ${achados.join(' ')}` }, { entendi: 'Você quer abrir o sistema ao público com tudo seguro. Vou:', passos: achados, minutos: 20 }),
    linhaRodando: (p) => construcao.linha.rodando(p),
  })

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
    const inicio = Date.now()
    const historico = []
    let religadas = 0
    await tempo('construção', async () => {
      for (;;) {
        while (construcao.linha.rodando(pasta)) {
          if (Date.now() - inicio > LIMITE_LINHA_MS) { construcao.linha.parar(pasta); historico.push('passou do tempo-limite'); return }
          await esperar(15_000)
        }
        const fim = construcao.linha.ultimoFim(pasta) || {}
        historico.push(`${fim.motivo || '?'} (${pctDoPlan()}%)`)
        console.log(`   turno terminou: ${fim.motivo} · PLAN ${pctDoPlan()}%${fim.fala ? ` · "${String(fim.fala).slice(0, 300)}"` : ''}`)
        if (pctDoPlan() >= 100 || fim.motivo === 'cota' || religadas >= 4 || Date.now() - inicio > LIMITE_LINHA_MS) return
        religadas++
        // "precisa de você": o cliente escolhe a opção recomendada, como faria na tela.
        const op = Array.isArray(fim.opcoes) ? (fim.opcoes.find((o) => o && o.recomendada) || fim.opcoes[0]) : null
        construcao.linha.religar(pasta, op && op.rotulo ? { decisao: op.rotulo } : {})
      }
    })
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
    ok('O sistema está no ar e responde', e.fase === 'noar' && !!e.endereco, e.endereco || e.fase)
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
