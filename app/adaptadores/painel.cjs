// Adaptador real do PontePainel (src/app/ponte-painel.ts) — processo principal do Electron (só Windows).
//
// O QUE FAZ
//  ler(pasta): lê o PLAN.md da obra e calcula o % PONDERADO pelo `peso:` com a mesma conta do painel do canteiro
//    (.claude/hooks/plano.cjs, carregado de `kitHooks`; se o kit não estiver à mão usa a porta fiel local — o teste de paridade
//    do M19 cobre a conta). Prazo = prazo.cjs do kit (ritmo real da obra; null enquanto não dá para estimar). "Agora na obra" =
//    o que a linha de produção está fazendo (resumo curto do stream do Claude); nada é inventado: sem linha rodando, lista vazia.
//    Parada real: fim da linha por cota (<obra>\.atlas\linha.json) e ocorrências abertas (docs\ocorrencias.json: cota, cobrança,
//    ou algo que só o cliente resolve). Pausa do cliente e OK da etapa ficam em <obra>\.atlas\estado.json.
//  pausar / continuar / aprovarEtapa: pausar derruba a linha (árvore de processos) e marca a pausa; continuar religa a linha
//    (a skill /construir retoma do ponto em que o PLAN parou) e reafirma o recomendado.json do modo da obra; aprovarEtapa registra
//    o OK (passo a passo) e religa a linha se ela tinha parado esperando.
//  aplicarModo: regrava <obra>\.atlas\modo.json e o ~/.claude/recomendado.json GLOBAL (uma obra por vez no computador).
//  enderecoCanteiro: sobe o canteiro do kit (.claude/canteiro/server.cjs) em 127.0.0.1:<porta LIVRE ALEATÓRIA>, registra a obra e
//    devolve SÓ http://127.0.0.1:<porta>/?obra=<id> (null enquanto não subiu → a tela mostra a imagem 3D de apoio). Contra
//    "port squatting": o filho recebe um NONCE (env CANTEIRO_NONCE) e prova que o conhece respondendo a um desafio aleatório
//    em /obras?desafio=...; só então o endereço é publicado. Filho que sai cedo ou porta ocupada = sem canteiro (imagem de apoio).
//  abrirTeste: abre a versão de teste: <obra>\.atlas\teste.json {url:"http://127.0.0.1:<porta>"} (loopback, allowlist) ou, na falta,
//    <obra>\dist\index.html; sem nenhum dos dois: erro 'sem-teste' (não finge). Quem escreve teste.json é a linha do kit (pendência).
//
// COMO TESTAR (Windows): com uma obra rodando, abrir o painel: % igual a `node .claude/hooks/progresso.cjs --curto` na pasta da obra;
// "Pausar" some o processo claude no Gerenciador de Tarefas; "Continuar" o traz de volta; o canteiro 3D abre em http://127.0.0.1:<porta aleatória>.
// Sem Claude/kit: `node --test app/adaptadores/*.teste.cjs`.
'use strict'
const { tipoDaTrava, travaDaObra, comPublico } = require('./travas.cjs')
const fs = require('node:fs')
const http = require('node:http')
const path = require('node:path')
const crypto = require('node:crypto')
const { spawn, spawnSync } = require('node:child_process')
const net = require('node:net')
const { caminhoSeguro, envMinimo } = require('../seguro.cjs')
const { pastaDaObra, pastaAtlas, gravarAtomico, lerJson, lerTexto } = require('./obra-fs.cjs')
const { comoDado } = require('./plan-md.cjs')
const { ehModoObra, gravarRecomendadoGlobal } = require('./modo.cjs')
const { criarCronograma, duracaoPrevista } = require('./cronograma.cjs')
/** Escolhas (OPCOES_PUBLICAR e OPCOES_FECHAR de construcao.cjs) que pausam a obra em vez de religar: religar só faria a linha perguntar de novo. */
const OPCOES_QUE_PAUSAM = new Set(['Ainda não', 'Tentar mais tarde'])
const { calcularDesempenho } = require('./desempenho.cjs')

const RE_MS = /^##\s+(?:Milestone\s+|M)(\d+)\s*[—–:-]\s*(.+?)\s*$/i
const RE_ENDERECO = /^http:\/\/127\.0\.0\.1:\d{2,5}(\/[A-Za-z0-9._~\-/?=&%]*)?$/ // igual a enderecoCanteiroSeguro (ponte-painel.ts)

/** Porta fiel de lerPlano (plano.cjs) a partir do texto: usada só se o kit não estiver disponível. */
/** Pausas de cota a partir do diário: "Parou: a cota…" até a próxima vez que a obra voltou a trabalhar. */
function pausasDoDiario(linhas) {
  const pausas = []
  let aberta = null
  for (const e of linhas) {
    if (e.tipo === 'parada' && /cota/i.test(e.texto)) { if (!aberta) aberta = { inicio: e.em, fim: null }; continue }
    if (aberta && (e.tipo === 'retomada' || e.tipo === 'trabalho' || (e.tipo === 'info' && /começou a trabalhar/i.test(e.texto)))) { aberta.fim = e.em; pausas.push(aberta); aberta = null }
  }
  if (aberta) pausas.push(aberta)
  return pausas
}

/**
 * Histórico de verdade da obra (27/11/2026: "pegar desde o princípio, na criação da obra"): quando a construção começou e quando
 * cada etapa foi entregue. Fontes, todas da própria obra: o diário ("O Atlas começou a trabalhar"), o modo escolhido ao começar,
 * o registro de consumo das rodadas da linha e o git (merge "MN —" ou "docs(mN): medição"). Nada aqui é obrigatório.
 */
function historicoDaObra(cwd, linhasDiario = [], git = (args) => spawnSync('git', args, { cwd, encoding: 'utf8', timeout: 5000, windowsHide: true, env: envMinimo({ GIT_CONFIG_NOSYSTEM: '1' }) })) {
  const inicios = []
  for (const e of linhasDiario) if (e && e.tipo === 'info' && /começou a trabalhar/i.test(String(e.texto)) && Number.isFinite(Date.parse(e.em))) inicios.push(Date.parse(e.em))
  try { const m = lerJson(path.join(cwd, '.atlas', 'modo.json')); if (m && Number.isFinite(Date.parse(m.escolhidoEm))) inicios.push(Date.parse(m.escolhidoEm)) } catch { /* sem modo */ }
  try { for (const c of require('./retrato-obra.cjs').lerConsumo(cwd)) if (c && c.motivo && Number.isFinite(Date.parse(c.inicio))) inicios.push(Date.parse(c.inicio)) } catch { /* sem consumo */ }
  const entregas = {}
  try {
    const r = git(['log', '--format=%cI%x09%s', '-n', '2000'])
    if (r && r.status === 0) {
      for (const l of String(r.stdout || '').split(/\r?\n/).reverse()) { // do mais velho para o mais novo: fica a 1ª entrega
        const [quando, ...resto] = l.split('\t')
        const assunto = resto.join('\t')
        const m = /Merge pull request #\d+.*?\bM(\d{1,3})\b/.exec(assunto) || /^docs\(m(\d{1,3})\):\s*medi/i.exec(assunto)
        if (m && Number.isFinite(Date.parse(quando)) && !entregas[Number(m[1])]) entregas[Number(m[1])] = new Date(Date.parse(quando)).toISOString()
      }
    }
  } catch { /* sem git */ }
  return { inicio: inicios.length ? new Date(Math.min(...inicios)).toISOString() : null, entregas }
}

function lerPlanoDoTexto(texto) {
  const ms = []
  let atual = null
  for (const l of texto.split(/\r?\n/)) {
    const m = l.match(RE_MS)
    if (m) { atual = { n: Number(m[1]), titulo: m[2], peso: 1, total: 0, feitas: 0 }; ms.push(atual); continue }
    if (/^##\s/.test(l)) { atual = null; continue }
    if (!atual) continue
    const p = l.match(/^peso:\s*(\d+(?:[.,]\d+)?)/i)
    if (p) atual.peso = Number(p[1].replace(',', '.'))
    const t = l.match(/^\s*[-*]\s+\[( |x|X)\]/)
    if (t) { atual.total++; if (t[1] !== ' ') atual.feitas++ }
  }
  let pesoTotal = 0, pesoFeito = 0, tarefas = 0, feitas = 0
  for (const m of ms) {
    const frac = m.total ? m.feitas / m.total : 0
    m.pct = Math.round(frac * 100)
    m.status = m.total && m.feitas === m.total ? 'concluido' : m.feitas > 0 ? 'andamento' : 'pendente'
    pesoTotal += m.peso; pesoFeito += m.peso * frac; tarefas += m.total; feitas += m.feitas
  }
  const prox = ms.find((m) => m.status !== 'concluido')
  return { milestones: ms, tarefas, feitas, pct: pesoTotal ? Math.round((pesoFeito / pesoTotal) * 1000) / 10 : 0, proximo: prox ? prox.n : null }
}

/** Igual a textoRestante / textoPrevisao de ponte-painel.ts. */
/** Avanço fino (pedido do Luiz, 24/11/2026: "o 0% pregado na tela" dá a sensação de obra parada). Uma tarefa só vira [x] depois
 *  de revisada, então a etapa em andamento ganha crédito parcial pelo roteiro da /construir, SEM chegar ao valor dela inteira
 *  (só a medição completa a etapa): começou 3%, planejada 15%, cada commit do item até 60%, PR aberto 60%, revisada 85%.
 *  Duas casas, sempre arredondando para baixo (nunca promete mais do que foi feito). */
function parcialDaEtapa(etapa, commits, total) {
  const e = Number(etapa) || 0
  if (e >= 3) return 0.85
  if (e === 2) return 0.6
  if (e === 1) return 0.15 + 0.45 * Math.min(1, total ? commits / total : 0)
  return 0.03 + 0.12 * Math.min(1, total ? commits / total : 0)
}
function avancoFino(p, roteiro, contarCommits) {
  const nRot = roteiro && typeof roteiro.milestone === 'string' ? Number((roteiro.milestone.match(/\d+/) || [])[0]) : NaN
  let pesoTotal = 0, pesoFeito = 0
  for (const m of p.milestones) {
    let frac = m.total ? m.feitas / m.total : 0
    if (m.n === nRot && m.total && m.feitas < m.total) {
      let commits = 0
      try { commits = Number(contarCommits(roteiro.branch)) || 0 } catch { commits = 0 }
      frac = Math.max(frac, m.feitas / m.total + (1 - m.feitas / m.total) * parcialDaEtapa(roteiro.etapa_concluida, commits, m.total - m.feitas))
    }
    pesoTotal += m.peso; pesoFeito += m.peso * frac
  }
  if (!pesoTotal) return 0
  return Math.min(100, Math.floor((pesoFeito / pesoTotal) * 10000 + 1e-6) / 100)
}

/** Quantos commits a branch da etapa tem a mais que a main (cada item da /construir é um commit). Qualquer falha: 0.
 *  Sem prender o Atlas (02/12/2026): git em segundo plano. */
function commitsDaBranchAsync(cwd, branch) {
  if (typeof branch !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._/-]{0,119}$/.test(branch) || branch.includes('..')) return Promise.resolve(0)
  const um = (base) => new Promise((ok) => {
    const p = spawn('git', ['rev-list', '--count', `${base}..${branch}`], { cwd, env: envMinimo(), windowsHide: true })
    let out = ''
    const limite = setTimeout(() => { try { p.kill() } catch { /* já saiu */ } ok(null) }, 3000)
    p.stdout.on('data', (d) => { out += d })
    p.on('error', () => { clearTimeout(limite); ok(null) })
    p.on('close', (code) => { clearTimeout(limite); ok(code === 0 ? Number(out.trim()) || 0 : null) })
  })
  return um('main').then((n) => (n === null ? um('master') : n)).then((n) => n ?? 0)
}

/** Contador de commits com cache (02/12/2026, performance): a tela da obra pergunta a cada 5 s e antes o Atlas inteiro esperava o
 *  git responder. Agora devolve o último valor na hora e conta em segundo plano, no máximo a cada 15 s por obra e branch. */
function criarContadorDeCommits({ contar = commitsDaBranchAsync, agora = () => Date.now(), validadeMs = 15_000 } = {}) {
  const cache = new Map()
  return (cwd, branch) => {
    const k = `${cwd}|${branch}`
    const c = cache.get(k) || { n: 0, em: -Infinity, contando: false }
    if (!c.contando && agora() - c.em >= validadeMs) {
      c.contando = true
      cache.set(k, c)
      let pr
      try { pr = Promise.resolve(contar(cwd, branch)) } catch (e) { pr = Promise.reject(e) }
      pr.then((n) => { c.n = Number(n) || 0 }, () => { /* fica com o último */ })
        .finally(() => { c.contando = false; c.em = agora() })
    }
    cache.set(k, c)
    return c.n
  }
}

function textoRestante(minutos) {
  if (minutos <= 0) return 'nada'
  if (minutos < 60) return `≈ ${Math.max(1, Math.round(minutos))} min`
  const h = Math.floor(minutos / 60), m = Math.round(minutos % 60)
  return m ? `≈ ${h} h ${String(m).padStart(2, '0')}` : `≈ ${h} h`
}
function textoPrevisao(agora, minutos) {
  if (minutos <= 0) return 'Agora'
  const fim = new Date(agora.getTime() + minutos * 60000)
  const dia = (d) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`
  const amanha = new Date(agora.getTime() + 86400000)
  // Luiz (24/12/2026): perto do fim (menos de 3 h), hora e minuto, para combinar com o "faltam ≈ N min".
  const perto = minutos < 180
  const hora = perto ? fim.getHours() : fim.getMinutes() >= 30 ? fim.getHours() + 1 : fim.getHours()
  const h = perto ? `~${fim.getHours()}h${String(fim.getMinutes()).padStart(2, '0')}` : `~${hora % 24}h`
  if (dia(fim) === dia(agora) && hora < 24) return `Hoje, ${h}`
  if (dia(fim) === dia(amanha)) return `Amanhã, ${h}`
  return `${fim.getDate()}/${String(fim.getMonth() + 1).padStart(2, '0')}, ${h}`
}

const nomeCurto = (t) => comoDado(t, 80).join(' ').slice(0, 60).trim() || 'Etapa'

/** Carrega um módulo do kit (hooks/canteiro) se existir; null se não (o painel degrada sem inventar). */
function carregarDoKit(dir, arquivo) {
  try { return dir ? require(path.join(dir, arquivo)) : null } catch { return null }
}

/** Classifica ocorrências abertas (docs/ocorrencias.json) em parada real; null se nenhuma. */
function paradaDeOcorrencias(obj) {
  const abertas = obj && Array.isArray(obj.ocorrencias) ? obj.ocorrencias.filter((o) => o && o.status === 'aberta') : []
  let achada = null
  for (const o of abertas) {
    if (tipoDaTrava(o)) continue // trava conhecida (travas.cjs): a obra segue; a ficha explica
    const t = `${o.servico ?? ''} ${o.motivo ?? ''}`
    if (/(?<!\p{L})(?:cota|limite de uso|usage limit|rate.?limit)(?!\p{L})/iu.test(t)) return 'cota'
    if (/billing|cobran|pagamento|fatura|cart[aã]o/i.test(t)) achada = achada ?? 'billing'
    else if (/credencial|senha|login|autoriz|token|conta/i.test(t)) achada = achada ?? 'voce'
  }
  return achada
}

/** Onde ficam canteiro/ e hooks/: no app instalado, em resources/kit (fora do asar, o servidor roda como processo à parte);
 *  em desenvolvimento, no .claude do repositório. */
function kitDirDoApp({ empacotado, recursos }) {
  return empacotado ? path.join(recursos, 'kit') : path.join(__dirname, '..', '..', '.claude')
}

/**
 * `deps`: { raiz, modos, construcao (com .linha), shell, kitDir?, porta?, home?, agora?, subir? }
 * `porta` (teste): fixa a porta; padrão = porta livre aleatória a cada subida. `subir` (teste): substitui o spawn do canteiro
 * (sem nonce: o servidor falso do teste não o conhece). Padrão de kitDir (hooks/ e canteiro/): a pasta .claude do app (ATLAS_KIT_DIR).
 */
// ───── Projeto da obra (05/12/2026): o projeto.md que a linha escreve antes da primeira etapa, pronto para o dono ler ─────
const PARTES_DO_PROJETO = ['O que o sistema guarda', 'Quem pode ver e mudar', 'Regras', 'O que cada tela usa']
const limpo = (t, max) => String(t).replace(/\(\s*`[^`]*`\s*\)/g, '').replace(/<[^>]*>/g, '').replace(/[<>`*]/g, '').replace(/\s+/g, ' ').trim().slice(0, max)
/**
 * projeto.md → { partes: [{ titulo, linhas: [{ forte, texto }] }], dados, papeis, regras }. Só as quatro partes conhecidas e só as
 * linhas de lista; o nome técnico entre crases sai (o dono não precisa dele). Sem nenhuma parte: null (não há o que mostrar).
 */
function lerProjetoMd(md) {
  const partes = []
  let atual = null
  for (const bruta of String(md || '').slice(0, 400_000).split(/\r?\n/)) {
    const t = /^##\s+(.+?)\s*$/.exec(bruta)
    if (t) {
      const titulo = PARTES_DO_PROJETO.find((x) => t[1].toLowerCase().startsWith(x.toLowerCase()))
      atual = titulo && !partes.some((x) => x.titulo === titulo) ? { titulo, linhas: [] } : null
      if (atual) partes.push(atual)
      continue
    }
    if (!atual || atual.linhas.length >= 60) continue
    const l = /^\s*[-*]\s+(.*)$/.exec(bruta)
    if (!l) continue
    // O que o escritor supôs (o dono não tinha contado) vem marcado; a marca sai do texto e vira um sinal na tela.
    const RE_SUP = /\s*\(\s*suposição do Atlas\s*\)\.?/gi
    const suposicao = RE_SUP.test(l[1])
    l[1] = l[1].replace(RE_SUP, (x) => (/\)\.$/.test(x) ? '.' : ''))
    const m = /^\*\*(.+?)\*\*\s*(.*)$/.exec(l[1])
    const forte = m ? limpo(m[1], 60) : ''
    const texto = limpo((m ? m[2] : l[1]).replace(/^\s*\(\s*`[^`]*`\s*\)/, '').replace(/^\s*[:—–-]\s*/, ''), 300)
    if (forte || texto) atual.linhas.push({ forte, texto: texto.replace(/^[:—–-]\s*/, ''), ...(suposicao ? { suposicao: true } : {}) })
  }
  const com = partes.filter((x) => x.linhas.length > 0)
  if (!com.length) return null
  const quantas = (titulo) => (com.find((x) => x.titulo === titulo) || { linhas: [] }).linhas.length
  return { partes: com, dados: quantas(PARTES_DO_PROJETO[0]), papeis: quantas(PARTES_DO_PROJETO[1]), regras: quantas(PARTES_DO_PROJETO[2]), suposicoes: com.reduce((n, x) => n + x.linhas.filter((y) => y.suposicao).length, 0) }
}

const REGRA_PREVISTO = 2
/** Durações (ms) das etapas medidas pelo Atlas nas OUTRAS obras desta pasta (cronograma.json): base do previsto de uma obra nova. */
function etapasMedidas(raiz, exceto) {
  const medidas = []
  let nomes = []
  try { nomes = fs.readdirSync(raiz) } catch { return medidas }
  for (const nome of nomes) {
    const dir = path.join(raiz, nome)
    if (path.resolve(dir) === path.resolve(exceto)) continue
    let j = null
    try { j = JSON.parse(fs.readFileSync(path.join(dir, '.atlas', 'cronograma.json'), 'utf8')) } catch { continue }
    for (const r of Object.values((j && j.real) || {})) {
      if (!r || r.antes || !r.inicio || !r.fim) continue
      const d = Date.parse(r.fim) - Date.parse(r.inicio)
      if (Number.isFinite(d) && d > 60_000) medidas.push(d)
    }
  }
  return medidas
}

/** A obra parou numa pergunta com opções e a pessoa ainda não escolheu? */
function perguntaAberta(cwd) {
  const l = lerJson(path.join(cwd, '.atlas', 'linha.json'))
  return !!l && l.estado === 'parou' && l.motivo === 'precisa-voce' && Array.isArray(l.opcoes) && l.opcoes.length > 0 && !fs.existsSync(path.join(cwd, '.atlas', 'decisao-pendente.json'))
}

function criarPainel({ raiz, modos, construcao, shell, kitDir = process.env.ATLAS_KIT_DIR || path.join(__dirname, '..', '..', '.claude'), porta = null, home, agora = () => new Date(), subir, contarCommits, vigia = null, diario = null, cronograma = null, fila = null, plano = () => null, servirDist = null, chaveSupabase = async () => null, versaoDeTeste = null }) {
  const escolhidas = new Map() // a última escolha do cliente por obra (clique repetido não vira erro)
  const servir = servirDist || require('./servir-dist.cjs').criarServirDist({ raiz })
  // Luiz, 26/12/2026: a versão de teste é montada COM as configurações públicas do banco (sem elas: "ainda não está ligado ao banco").
  const teste = versaoDeTeste || (servirDist ? { abrir: (p) => servir.abrir(p) } : require('./versao-de-teste.cjs').criarVersaoDeTeste({ raiz, kitDir, token: chaveSupabase, servir }))
  const contadorPadrao = criarContadorDeCommits()
  const hooks = path.join(kitDir, 'hooks')
  const canteiroDir = path.join(kitDir, 'canteiro')
  const linha = construcao.linha
  const filhos = []
  const prontos = new Map() // pasta -> endereço
  const subindo = new Map()

  const arquivoEstado = (pasta) => caminhoSeguro(raiz, pasta, '.atlas', 'estado.json')
  const lerEstadoLocal = (pasta) => {
    const e = lerJson(arquivoEstado(pasta)) || {}
    return { pausada: e.pausada === true, aprovadaAte: Number.isInteger(e.aprovadaAte) ? e.aprovadaAte : 0 }
  }
  const gravarEstadoLocal = (pasta, e) => {
    const dir = pastaAtlas(raiz, pasta)
    gravarAtomico(path.join(dir, 'estado.json'), JSON.stringify({ versao: 1, ...e }) + '\n')
  }

  function planoDa(cwd) {
    const kit = carregarDoKit(hooks, 'plano.cjs')
    if (kit && typeof kit.lerPlano === 'function') { try { const p = kit.lerPlano(cwd); if (p) return p } catch { /* cai na porta local */ } }
    const t = lerTexto(path.join(cwd, 'PLAN.md'))
    return t === null ? null : lerPlanoDoTexto(t)
  }

  /** roteiro.json da /construir (.codex primeiro, como o kit). Quebrado ou ausente: null. */
  function lerRoteiroDa(cwd) {
    for (const r of ['.atlas/roteiro.json', '.codex/roteiro.json', '.claude/roteiro.json']) { const j = lerJson(path.join(cwd, r)); if (j && typeof j === 'object') return j }
    return null
  }

  function prazoDa(cwd, p) {
    const kit = carregarDoKit(hooks, 'prazo.cjs')
    if (!kit || p.pct >= 100) return { restante: null, previsao: null }
    try {
      const r = kit.calcularPrazo(cwd)
      if (r && r.status === 'estimado' && Number.isFinite(r.restanteMs)) {
        const min = r.restanteMs / 60000
        return { restante: textoRestante(min), previsao: textoPrevisao(agora(), min), restanteMin: Math.round(min) }
      }
    } catch { /* sem estimativa */ }
    return { restante: null, previsao: null }
  }

  function enderecoPronto(pasta) {
    const url = prontos.get(pasta)
    return url && RE_ENDERECO.test(url) ? url : null
  }

  /** Sobe o canteiro do kit (127.0.0.1) e registra a obra. Fire-and-forget; o endereço só aparece depois de responder. */
  function garantirCanteiro(pasta, cwd) {
    if (prontos.has(pasta) || subindo.has(pasta)) return
    const servidor = path.join(canteiroDir, 'server.cjs')
    if (!subir && !fs.existsSync(servidor)) return
    const id = crypto.createHash('sha1').update(path.resolve(cwd).toLowerCase()).digest('hex').slice(0, 10) // = idDe (obras.cjs)
    const p = (async () => {
      try {
        const portaUsada = porta || await portaLivre()
        const url = `http://127.0.0.1:${portaUsada}/?obra=${id}`
        let nonce = null
        let saiu = false
        if (subir) await subir({ servidor, cwd, porta: portaUsada })
        else {
          nonce = crypto.randomBytes(24).toString('hex')
          // process.execPath no Electron = o próprio app; ELECTRON_RUN_AS_NODE faz ele rodar o script como Node puro.
          const f = spawn(process.execPath, [servidor, String(portaUsada)], { cwd, windowsHide: true, shell: false, stdio: 'ignore', env: envMinimo({ ELECTRON_RUN_AS_NODE: '1', CLAUDE_PROJECT_DIR: cwd, CANTEIRO_NONCE: nonce }) })
          f.on('error', () => { saiu = true })
          f.on('exit', () => { saiu = true })
          filhos.push(f)
        }
        for (let i = 0; i < 15 && !saiu; i++) {
          if (await responde(portaUsada, nonce)) { if (!saiu) prontos.set(pasta, url); return }
          await new Promise((r) => setTimeout(r, 400))
        }
      } catch { /* sem canteiro vivo: a tela usa a imagem 3D de apoio */ } finally { subindo.delete(pasta) }
    })()
    subindo.set(pasta, p)
  }

  const painel = {
    /** Luiz, 11/12/2026: as últimas ações da obra para o celular ver ao vivo (vazio sem ninguém trabalhando). */
    async atividade(pasta) {
      pastaDaObra(raiz, pasta)
      return typeof linha.atividade === 'function' ? linha.atividade(pasta) : []
    },
    async ler(pasta) {
      const cwd = pastaDaObra(raiz, pasta)
      const p = planoDa(cwd)
      if (!p) throw new Error('sem-plano')
      garantirCanteiro(pasta, cwd)
      const modo = await modos.ler(pasta)
      const local = lerEstadoLocal(pasta)
      const rodando = linha.rodando(pasta)
      const fim = linha.ultimoFim(pasta)
      const acabou = p.pct >= 100
      const prox = p.milestones.find((m) => m.n === p.proximo)
      let parada = null
      let trava = null
      if (!acabou) {
        const livro = lerJson(caminhoSeguro(raiz, pasta, 'docs', 'ocorrencias.json'))
        trava = travaDaObra(livro)
        parada = paradaDeOcorrencias(livro)
        if (!parada && !rodando && fim && fim.estado === 'parou' && fim.motivo === 'cota') parada = 'cota'
      }
      // Projeto público por escolha do dono: não é mais alerta, e fica à vista até voltar para privado (mesmo com a obra pronta).
      trava = comPublico(trava, lerJson(caminhoSeguro(raiz, pasta, '.atlas', 'visibilidade.json')), lerJson(caminhoSeguro(raiz, pasta, 'docs', 'ocorrencias.json')))
      let etapaPronta = null
      if (modo === 'passo-a-passo' && !acabou) {
        const prontas = p.milestones.filter((m) => m.status === 'concluido' && m.n > local.aprovadaAte)
        const ultima = prontas[prontas.length - 1]
        if (ultima) etapaPronta = { n: ultima.n, nome: nomeCurto(ultima.titulo) }
      }
      const { restante, previsao, restanteMin = null } = prazoDa(cwd, p)
      const espera = !acabou && fila ? fila.ler().fila.find((x) => x.pasta === pasta) : null
      const feito = linha.recentes(pasta).slice(-1)[0]
      return {
        pct: acabou ? 100 : avancoFino(p, lerRoteiroDa(cwd), (branch) => (contarCommits ? contarCommits(cwd, branch) : contadorPadrao(cwd, branch))), tarefas: p.tarefas, feitas: p.feitas,
        etapa: prox ? { n: prox.n, nome: nomeCurto(prox.titulo) } : null,
        etapas: p.milestones.map((m) => ({ n: m.n, nome: nomeCurto(m.titulo), feitas: m.feitas, total: m.total, pct: m.pct })),
        restante, previsao, restanteMin,
        // M51: na fila, esperando outra obra ficar pronta (começa sozinha).
        naFila: espera ? { depoisDe: espera.depoisDe, nome: String(espera.depoisDe).replace(/[-_]+/g, ' ').replace(/^./, (c) => c.toLocaleUpperCase('pt-BR')) } : null,
        agora: rodando && !acabou ? [{ sigla: 'IM', quem: 'Equipe de execução', oque: feito || (prox ? `Construindo a etapa ${nomeCurto(prox.titulo)}` : 'Construindo'), tom: 'ativo' }] : [],
        pausadaPorVoce: local.pausada,
        parada,
        trava,
        etapaPronta,
        temTeste: p.feitas > 0,
        // Vigia (24/11/2026): linha que parou sem avançar. O Atlas tenta de novo sozinho e, se não der, pede o cliente com o motivo.
        vigia: acabou || !vigia ? null : (() => { try { return vigia.estado(pasta) } catch { return null } })(),
        // M41: nunca no escuro. Último sinal da linha (medido pelo Atlas), hora de volta da cota e as últimas linhas do diário.
        sinal: rodando && linha.sinal ? linha.sinal(pasta) : null,
        voltaEm: !rodando && fim && fim.estado === 'parou' && fim.motivo === 'cota' && typeof fim.voltaEm === 'string' ? fim.voltaEm : null,
        diario: diario ? diario.ler(cwd, 40) : [],
      }
    },

    /** M41: aba Cronograma. Previsto (guardado no início), real por etapa, término esperado pelo ritmo real e pausas de cota. */
    async cronograma(pasta) {
      const cwd = pastaDaObra(raiz, pasta)
      const p = planoDa(cwd)
      if (!p) throw new Error('sem-plano')
      const crono = cronograma || criarCronograma({ agora })
      let terminoMs = null
      const kit = carregarDoKit(hooks, 'prazo.cjs')
      if (kit && p.pct < 100) { try { const r = kit.calcularPrazo(cwd); if (r && r.status === 'estimado' && Number.isFinite(r.data)) terminoMs = r.data } catch { /* sem ritmo ainda */ } }
      const linhasDiario = diario ? diario.ler(cwd, 500) : []
      // O histórico só é lido quando o cronograma ainda não o usou (nasce agora ou foi criado tarde por uma versão antiga).
      let historico = null
      let guardado = null
      try { guardado = lerJson(path.join(cwd, '.atlas', 'cronograma.json')) } catch { guardado = null }
      if (!guardado || !guardado.historico) historico = historicoDaObra(cwd, linhasDiario)
      // Previsto (regra 2, 08/12/2026): horas de trabalho pelo ritmo das obras já medidas aqui, ou pelo plano do Claude.
      // Só é calculado quando o cronograma nasce ou ainda tem o previsto da regra velha (1 dia a cada 4 etapas).
      const precisaPrevisto = !guardado || (guardado.regra || 1) < REGRA_PREVISTO
      const previstoMs = precisaPrevisto ? duracaoPrevista({ etapas: p.milestones.length, plano: plano(), medidas: etapasMedidas(raiz, cwd) }) : undefined
      return crono.atualizar(cwd, p.milestones.map((m) => ({ n: m.n, titulo: nomeCurto(m.titulo), peso: m.peso, status: m.status, pct: m.pct })), { previstoMs, regra: REGRA_PREVISTO, terminoMs, pausas: pausasDoDiario(linhasDiario), ...(historico ? { historico } : {}) })
    },

    /** Aba Desempenho (26/11/2026): curva S do consumo, ritmo de gasto, pausas previstas pela cota e término projetado.
     *  O orçamento fica fixado em .atlas/desempenho.json quando a 1ª etapa é entregue. */
    async desempenho(pasta) {
      const cwd = pastaDaObra(raiz, pasta)
      const p = planoDa(cwd)
      if (!p) throw new Error('sem-plano')
      const crono = await this.cronograma(pasta)
      const arq = path.join(cwd, '.atlas', 'desempenho.json')
      const guardado = lerJson(arq)
      // retrato-obra.cjs importa este arquivo: o require fica aqui dentro para não fechar um ciclo na carga.
      const d = calcularDesempenho({
        inicio: crono.inicio, previstoFim: crono.previstoFim,
        etapas: p.milestones.map((m) => {
          const real = (crono.etapas || []).find((e) => e.n === m.n)?.real
          // Entregue no mesmo instante em que o cronograma nasceu = já estava pronta antes da construção (não gastou do registro).
          return { n: m.n, peso: m.peso, status: m.status, pct: m.pct, ...(real && real.fim && (real.antes || real.fim === crono.inicio) ? { antesDaObra: true } : {}) }
        }),
        consumo: require('./retrato-obra.cjs').lerConsumo(cwd), pausas: crono.pausas, plano: plano(), agora: agora(),
        // versão 2 (27/11/2026): a 1 podia ter fixado um orçamento minúsculo com etapas feitas antes de medir; é refeita.
        orcamentoGuardado: guardado && guardado.versao === 2 ? guardado.orcamento : null,
      })
      if (d.fixarOrcamento) { try { gravarAtomico(arq, JSON.stringify({ versao: 2, orcamento: d.fixarOrcamento, em: agora().toISOString() })) } catch { /* fica para a próxima leitura */ } }
      delete d.fixarOrcamento
      return d
    },

    /** Consumo no admin (01/12/2026): só os números de cada rodada do Claude nesta obra e o tipo de trabalho; nunca texto. */
    async consumo(pasta) {
      const cwd = pastaDaObra(raiz, pasta)
      const TIPOS = ['linha', 'pedido', 'ajuda', 'vistoria', 'prototipo', 'estilo']
      const n = (v) => (Number.isFinite(Number(v)) && Number(v) >= 0 ? Number(v) : 0)
      const int = (v) => Math.round(n(v))
      return require('./retrato-obra.cjs').lerConsumo(cwd).filter((c) => c && Number.isFinite(Date.parse(c.fim))).map((c) => ({
        fim: new Date(c.fim).toISOString(),
        tipo: !c.tipo && c.motivo ? 'linha' : TIPOS.includes(c.tipo) ? c.tipo : 'outro',
        motivo: typeof c.motivo === 'string' && /^[a-z-]{1,30}$/.test(c.motivo) ? c.motivo : null,
        custo: Math.round(n(c.custoUsd) * 10000) / 10000, passos: int(c.passos), entrada: int(c.entrada), saida: int(c.saida),
        cache_lido: int(c.cacheLido), cache_criado: int(c.cacheCriado), duracao_ms: int(c.duracaoMs),
        ...(c.agentes && typeof c.agentes === 'object' ? { agentes: Object.fromEntries(Object.entries(c.agentes).filter(([a, v]) => /^[a-z][a-z0-9-]{0,29}$/.test(a) && v && typeof v === 'object').slice(0, 20)
          .map(([a, v]) => [a, { custo: Math.round(n(v.custo) * 10000) / 10000, saida: int(v.saida), cache_lido: int(v.cacheLido), chamadas: int(v.chamadas) }])) } : {}),
      }))
    },

    /**
     * O projeto da obra para o dono ler: { estado: 'escrito', partes, dados, papeis, regras }, { estado: 'escrevendo' } (o plano
     * cita o projeto e a linha ainda não o gravou) ou null (obra de antes do projeto, ou arquivo sem as partes).
     */
    async projeto(pasta) {
      const cwd = pastaDaObra(raiz, pasta)
      const ler = (nome) => { try { const a = path.join(cwd, nome); const st = fs.lstatSync(a); return st.isFile() && !st.isSymbolicLink() && st.size <= 400_000 ? fs.readFileSync(a, 'utf8') : null } catch { return null } }
      const md = ler('projeto.md')
      if (md !== null) { const p = lerProjetoMd(md); return p ? { estado: 'escrito', ...p } : null }
      return /^spec:.*\bprojeto\.md\b/m.test(ler('PLAN.md') || '') ? { estado: 'escrevendo' } : null
    },

    /** M41: o diário completo da obra (gaveta "Ver o diário completo"). */
    async diario(pasta) {
      const cwd = pastaDaObra(raiz, pasta)
      return diario ? diario.ler(cwd, 500) : []
    },

    async pausar(pasta) {
      pastaDaObra(raiz, pasta)
      gravarEstadoLocal(pasta, { ...lerEstadoLocal(pasta), pausada: true })
      linha.parar(pasta)
    },

    /** Tira a pausa sem religar a linha (Força total: quem religa é a conferência do conserto). */
    async soltar(pasta) {
      pastaDaObra(raiz, pasta)
      gravarEstadoLocal(pasta, { ...lerEstadoLocal(pasta), pausada: false })
    },

    async continuar(pasta) {
      pastaDaObra(raiz, pasta)
      gravarEstadoLocal(pasta, { ...lerEstadoLocal(pasta), pausada: false })
      // O recomendado.json é global: reafirma o modo DESTA obra antes de religar (o computador pode ter reiniciado).
      const modo = await modos.ler(pasta)
      if (modo) gravarRecomendadoGlobal(modo, { home, agora: agora() })
      // FIO (29/12/2026 16h24): abrir a obra pelo Canteiro religava por cima da pergunta aberta, sem a resposta. Com opções na tela, só a escolha religa.
      if (perguntaAberta(pastaDaObra(raiz, pasta))) return
      if (!linha.rodando(pasta)) {
        // Luiz, 11/12/2026: pergunta a vez da obra NA HORA; sem isso o 1º toque depois de abrir o Atlas era barrado ("obra-na-nuvem").
        if (typeof linha.garantirVez === 'function') await linha.garantirVez(pasta)
        // Escolha guardada (feita com um turno rodando e depois pausada): o Continuar religa com ela.
        const arqDecisao = path.join(pastaDaObra(raiz, pasta), '.atlas', 'decisao-pendente.json')
        const pendente = lerJson(arqDecisao)
        if (pendente && typeof pendente.decisao === 'string' && pendente.decisao) {
          linha.religar(pasta, { decisao: String(pendente.decisao).slice(0, 120) })
          try { fs.unlinkSync(arqDecisao) } catch { /* já foi */ }
        } else linha.religar(pasta)
      }
    },

    /** Conta religada (27/11/2026): a obra que parou por causa dela continua sozinha, e a pergunta velha some. Obra pausada pelo
     *  cliente continua pausada. Devolve true se a obra está trabalhando depois disso. */
    async retomarAposConta(pasta, servicos = []) {
      const cwd = pastaDaObra(raiz, pasta)
      if (linha.rodando(pasta)) return true
      if (lerEstadoLocal(pasta).pausada) return false
      const modo = await modos.ler(pasta)
      if (modo) gravarRecomendadoGlobal(modo, { home, agora: agora() })
      if (vigia && vigia.zerar) vigia.zerar(pasta)
      const nomes = (Array.isArray(servicos) ? servicos : []).filter((x) => ['GitHub', 'Vercel', 'Supabase'].includes(x))
      if (diario) diario.registrar(cwd, { tipo: 'info', texto: `${nomes.length ? nomes.join(' e ') : 'Conta'} ligado de novo. Continuando de onde parou.` })
      linha.religar(pasta)
      return true
    },

    /** Guilherme (24/11/2026): a linha parou perguntando como seguir; o cliente escolheu uma das opções que ela deu. */
    async decidir(pasta, rotulo) {
      const cwd = pastaDaObra(raiz, pasta)
      const v = vigia ? vigia.estado(pasta) : null
      const opcao = v && Array.isArray(v.opcoes) ? v.opcoes.find((o) => o.rotulo === rotulo) : null
      // Segundo clique na mesma escolha (Luiz, 29/12/2026 15h24, FIO: "opcao-invalida" depois de escolher): ela já está valendo.
      const ja = escolhidas.get(pasta)
      if (!opcao && ja && ja.rotulo === rotulo && agora().getTime() - ja.em < 5 * 60_000) return
      if (!opcao) throw new Error('opcao-invalida')
      escolhidas.set(pasta, { rotulo, em: agora().getTime() })
      // "Ainda não" (OK para publicar, construcao.cjs): a mudança fica guardada e a obra pausa. Religar só perguntaria de novo.
      if (opcao.pausa === true && OPCOES_QUE_PAUSAM.has(opcao.rotulo)) {
        try { fs.unlinkSync(path.join(cwd, '.atlas', 'decisao-pendente.json')) } catch { /* não havia */ }
        gravarEstadoLocal(pasta, { ...lerEstadoLocal(pasta), pausada: true })
        if (vigia && vigia.zerar) vigia.zerar(pasta)
        if (diario) diario.registrar(cwd, { tipo: 'info', texto: opcao.rotulo === 'Ainda não' ? 'Você preferiu não publicar agora. A mudança fica guardada e a obra pausada; toque em Continuar quando quiser publicar.' : 'Você preferiu tentar mais tarde. A obra fica pausada, sem gastar sua cota; toque em Continuar quando quiser.' })
        if (linha.rodando(pasta)) linha.parar(pasta)
        return
      }
      gravarEstadoLocal(pasta, { ...lerEstadoLocal(pasta), pausada: false })
      const modo = await modos.ler(pasta)
      if (modo) gravarRecomendadoGlobal(modo, { home, agora: agora() })
      if (vigia && vigia.zerar) vigia.zerar(pasta)
      if (diario) diario.registrar(cwd, { tipo: 'info', texto: `Você escolheu: ${opcao.rotulo}` })
      // Nome do cofre (Luiz, 10/12/2026, Talkin): grava a escolha para a papelada usar sem perguntar de novo.
      const cofre = /^chamar de\s+([a-z0-9][a-z0-9._-]{0,99})\s*$/i.exec(opcao.rotulo)
      if (cofre) { try { fs.mkdirSync(path.join(cwd, '.atlas'), { recursive: true }); fs.writeFileSync(path.join(cwd, '.atlas', 'nome-do-cofre.json'), JSON.stringify({ nome: cofre[1].toLowerCase() }) + '\n') } catch { /* a linha ainda recebe a escolha no pedido */ } }
      // Talkin do Luiz (11/12/2026): com um turno ainda rodando, a escolha se perdia e o turno perguntava de novo. FIO (29/12/2026 15h24):
      // com a obra na nuvem, a mesma coisa. Fica guardada ANTES de religar; o vigia religa com ela quando a linha parar ou a nuvem entregar.
      const arqDecisao = path.join(cwd, '.atlas', 'decisao-pendente.json')
      try { fs.mkdirSync(path.join(cwd, '.atlas'), { recursive: true }); fs.writeFileSync(arqDecisao, JSON.stringify({ decisao: opcao.rotulo, em: agora().toISOString() }) + '\n') } catch { /* sem o guardado: o cliente escolhe de novo */ }
      if (linha.rodando(pasta)) return
      const usada = () => { try { fs.unlinkSync(arqDecisao) } catch { /* já foi */ } }
      try {
        if (typeof linha.garantirVez === 'function') await linha.garantirVez(pasta)
        if (!fs.existsSync(arqDecisao)) return // o vigia já religou com ela
        linha.religar(pasta, { decisao: opcao.rotulo })
        usada()
      } catch (e) {
        if (e && ['obra-na-nuvem', 'main-atrasada', 'ja-rodando'].includes(e.message)) return // guardada: segue sozinha
        usada(); escolhidas.delete(pasta)
        throw e
      }
    },

    async aprovarEtapa(pasta) {
      const cwd = pastaDaObra(raiz, pasta)
      const p = planoDa(cwd)
      if (!p) throw new Error('sem-plano')
      const local = lerEstadoLocal(pasta)
      const concluidas = p.milestones.filter((m) => m.status === 'concluido').map((m) => m.n)
      gravarEstadoLocal(pasta, { ...local, aprovadaAte: Math.max(local.aprovadaAte, ...concluidas, 0) })
      if (p.pct < 100 && !local.pausada && !linha.rodando(pasta)) linha.religar(pasta)
    },

    async aplicarModo(pasta, modo) {
      if (!ehModoObra(modo)) throw new Error('modo-invalido')
      pastaDaObra(raiz, pasta)
      await modos.gravar(pasta, modo)
      gravarRecomendadoGlobal(modo, { home, agora: agora() })
    },

    enderecoCanteiro(pasta) {
      try { pastaDaObra(raiz, pasta) } catch { return null }
      return enderecoPronto(pasta)
    },

    async abrirTeste(pasta) {
      pastaDaObra(raiz, pasta)
      const t = lerJson(caminhoSeguro(raiz, pasta, '.atlas', 'teste.json'))
      // O endereço de teste só vale se ainda estiver ligado (o servidor da linha pode ter sido desligado).
      if (t && typeof t.url === 'string' && RE_ENDERECO.test(t.url) && await enderecoLigado(t.url)) { await shell.openExternal(t.url); return }
      // Luiz, 10/12/2026: nunca abrir dist/index.html como arquivo (file://): a tela fica branca. Serve num endereço local.
      const url = await teste.abrir(pasta) // sem dist: 'sem-teste'
      await shell.openExternal(url)
    },

    /** Chamado ao fechar o app: para a linha e o canteiro que o Atlas subiu. */
    encerrar() {
      servir.encerrar()
      for (const f of filhos) { try { f.kill() } catch { /* já saiu */ } }
    },
  }
  return painel
}

/** Alguém atende neste endereço local? (qualquer resposta em até 1,5 s) */
function enderecoLigado(url) {
  return new Promise((ok) => {
    const req = http.get(url, (r) => { r.resume(); ok(true) })
    req.setTimeout(1500, () => { req.destroy(); ok(false) })
    req.on('error', () => ok(false))
  })
}

/** Pede ao SO uma porta livre em 127.0.0.1 (abre na 0, lê a porta, fecha). */
function portaLivre() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer()
    srv.on('error', reject)
    srv.listen(0, '127.0.0.1', () => { const { port } = srv.address(); srv.close(() => resolve(port)) })
  })
}

/**
 * Confere que a porta é MESMO o nosso canteiro. Com `nonce`: manda um desafio aleatório e exige a prova
 * HMAC-SHA256(nonce, desafio) (o nonce nunca trafega, então quem ocupou a porta antes não consegue responder). Sem nonce (teste): só 200.
 */
function responde(porta, nonce = null) {
  return new Promise((resolve) => {
    const desafio = nonce ? crypto.randomBytes(16).toString('hex') : ''
    const caminho = nonce ? `/obras?desafio=${desafio}` : '/obras'
    const r = http.get({ host: '127.0.0.1', port: porta, path: caminho, timeout: 1000 }, (res) => {
      if (res.statusCode !== 200) { res.resume(); return resolve(false) }
      if (!nonce) { res.resume(); return resolve(true) }
      let corpo = ''
      res.setEncoding('utf8')
      res.on('data', (c) => { corpo += c; if (corpo.length > 2_000_000) res.destroy() })
      res.on('end', () => {
        try {
          const esperado = crypto.createHmac('sha256', nonce).update(desafio).digest('hex')
          const prova = String(JSON.parse(corpo).prova || '')
          resolve(prova.length === esperado.length && crypto.timingSafeEqual(Buffer.from(prova), Buffer.from(esperado)))
        } catch { resolve(false) }
      })
      res.on('error', () => resolve(false))
    })
    r.on('error', () => resolve(false))
    r.on('timeout', () => { r.destroy(); resolve(false) })
  })
}

module.exports = { perguntaAberta, OPCOES_QUE_PAUSAM, lerProjetoMd, criarContadorDeCommits, historicoDaObra, avancoFino, parcialDaEtapa, kitDirDoApp, criarPainel, portaLivre, responde, lerPlanoDoTexto, paradaDeOcorrencias, textoRestante, textoPrevisao, RE_ENDERECO }
