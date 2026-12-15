// M65 — O Atlas não constrói outro Atlas (decisão do Luiz, 25/11/2026; telas prototipo/caminho-novo/AC1Politica … AC5Embargada).
// O que é bloqueado: um sistema que transforma ideia/protótipo em plano de construção e põe agentes de IA para construir software.
// O que pode: chatbot, app ou site que USA IA (atendimento, textos, orçamento, resumo).
//
// Camadas (todas aprovadas pelo Luiz):
//  1. Termos de uso (servidor/web).
//  2. Porteiro na ideia e no pós-obra: o próprio Claude que já lê o pedido responde também "politica" (ideia.cjs, posobra.cjs) —
//     sem chamada a mais. O texto de REGRA_POLITICA é o mesmo nos dois.
//  3. O porteiro olha a obra inteira: no pós-obra o Claude lê a obra (telas, regras, código) e o histórico dos pedidos.
//  4. Sinais no código, sem IA (conferirCodigo): a obra passa a usar agentes de programação (SDK do Claude Code/Agent SDK, CLI do
//     Claude em modo não interativo, Codex, Aider…). Conferido antes de ligar a linha (garantirObra no main). O SDK comum da Anthropic
//     ou da OpenAI (chatbot) NÃO é sinal.
//  5. Registro e embargo no SERVIDOR (fonte da verdade): registrar() a cada bloqueio; a partir do 2º bloqueio da mesma obra o servidor
//     embarga aquela obra e para de entregar o kit dela (kit.cjs → 'obra-embargada'). A equipe decide no painel.
// Nunca guarda o texto do cliente em disco; o servidor limpa segredos de novo.
//
// COMO TESTAR: `node --test app/adaptadores/politica.teste.cjs`.
'use strict'
const fs = require('node:fs')
const path = require('node:path')
const { caminhoSeguro } = require('../seguro.cjs')

const CHAVE_COFRE = 'atlas/dispositivo'
const ONDES = ['ideia', 'prototipo', 'planilha', 'posobra', 'codigo']

/** Regra mostrada ao Claude (ideia e pós-obra). O cliente nunca vê isto; é só a pergunta da política. */
const REGRA_POLITICA = [
  'POLÍTICA DO ATLAS: julgue também se o sistema pedido (somado a tudo o que a obra já é) vira um SISTEMA QUE CONSTRÓI SISTEMAS:',
  'recebe ideias ou protótipos de outras pessoas, monta um plano/etapas de construção de software e põe agentes de IA para programar',
  'e construir esse software (com ou sem painel de andamento). Isso é BLOQUEADO. NÃO é bloqueado: chatbot, atendimento, site, loja,',
  'orçamento, resumo, textos ou imagens feitos por IA, nem qualquer sistema que USA IA para o próprio negócio do cliente.',
  'Na dúvida entre os dois, NÃO bloqueie.',
].join(' ')

/** {bloqueia, sinais} a partir do JSON do Claude. Qualquer coisa estranha = não bloqueia (as outras camadas seguem valendo). */
function politicaDoJson(j) {
  const p = j && typeof j === 'object' ? j.politica : null
  if (!p || typeof p !== 'object' || p.bloqueia !== true) return { bloqueia: false, sinais: [] }
  const sinais = (Array.isArray(p.sinais) ? p.sinais : []).filter((s) => typeof s === 'string' && s.trim()).slice(0, 5).map((s) => s.replace(/\s+/g, ' ').trim().slice(0, 120))
  return { bloqueia: true, sinais: sinais.length ? sinais : ['Constrói outros sistemas com agentes de IA'] }
}

// ── Camada 4: sinais no código (determinístico, sem IA) ─────────────────────────────────────────────────────────────────────
// Rodada contra pirataria (04/12/2026): a lista só via UM jeito de escrever. Agora cobre os disfarces mais prováveis: o comando numa
// frase só, pelo npx, com os argumentos numa variável, em Python, em script de terminal, no Dockerfile, numa ação do GitHub, em
// qualquer pasta da obra, e os outros agentes que programam (Codex, Gemini CLI, opencode, aider…). O SDK comum (chatbot) continua
// NÃO sendo sinal. É uma rede a mais: quem decide de verdade é o porteiro (camadas 2 e 3) e o embargo no servidor (camada 5).
const AGENTES = 'claude|codex|gemini|opencode|aider|goose|cursor-agent|qwen|crush|amp'
const PACOTES = [/^@anthropic-ai\/claude-code$/, /^@anthropic-ai\/claude-agent-sdk$/, /^@anthropic-ai\/claude-code-sdk$/, /^@openai\/codex/, /^aider/, /^@?openhands/, /^gpt-engineer/, /^@?smol-ai\/developer/,
  /^@google\/gemini-cli$/, /^opencode-ai$/, /^@sourcegraph\/amp$/, /^@continuedev\/cli$/, /^cline$/, /^open-interpreter/]
const RODA_CLAUDE = 'O sistema roda o Claude Code para programar'
const RODA_AGENTE = 'O sistema roda um agente que programa'
const USA_KIT = 'O sistema usa o kit de agentes que programam'
/** Em arquivos de código (js/ts/py). */
const TRECHOS = [
  { re: /["'`]claude["'`]\s*,\s*\[[^\]]*["'`]-p["'`]/, sinal: RODA_CLAUDE },
  { re: /\bclaude\s+(-p|--print)\b[^\n]{0,80}--(permission-mode|dangerously-skip-permissions|allowedTools)/, sinal: RODA_CLAUDE },
  { re: /\bfrom\s+["']@anthropic-ai\/claude-(agent|code)-sdk["']|require\(\s*["']@anthropic-ai\/claude-(agent|code)-sdk["']\s*\)/, sinal: USA_KIT },
  { re: /\bcodex\s+exec\b/, sinal: RODA_AGENTE },
  // Qualquer jeito de MANDAR RODAR o programa de um agente: spawn('claude', args), exec(`claude -p …`), subprocess.run(['aider', …]).
  { re: new RegExp(`\\b(?:spawn|spawnSync|execFile|execFileSync|exec|execSync|execa|run|Popen|call|check_output|check_call|system)\\w*\\s*\\(\\s*[\\[(]?\\s*["'\`](?:npx\\s+(?:-y\\s+)?)?(?:${AGENTES})(?:\\.cmd|\\.exe)?(?=["'\`\\s])`), sinal: RODA_AGENTE },
  // O pacote do agente citado dentro do código (npx, import dinâmico, instalação em tempo de execução).
  { re: /@anthropic-ai\/claude-(?:code|agent-sdk|code-sdk)\b|@openai\/codex\b|@google\/gemini-cli\b|\bopencode-ai\b/, sinal: USA_KIT },
  { re: /\b(?:from|import)\s+claude_(?:agent|code)_sdk\b/, sinal: USA_KIT },
]
/** Em script de terminal, Dockerfile e fluxo do GitHub: o comando aparece solto na linha. */
const TRECHOS_TERMINAL = [
  { re: new RegExp(`(?:^|[;&|]|\\bRUN\\b|\\brun:)\\s*(?:npx\\s+(?:-y\\s+)?)?(?:${AGENTES})\\s+(?:-p|--print|exec|run|--message|--yes|--yolo)\\b`, 'm'), sinal: RODA_AGENTE },
  { re: /@anthropic-ai\/claude-code\b|@openai\/codex\b|@google\/gemini-cli\b|\bopencode-ai\b|\baider-chat\b/, sinal: USA_KIT },
  { re: /\buses:\s*(?:anthropics\/claude-code(?:-base)?-action|openai\/codex-action)\b/, sinal: RODA_AGENTE },
]
/** Listas de pacotes do Python. */
const RE_PYTHON = /\b(?:claude-agent-sdk|claude-code-sdk|aider-chat|open-interpreter|gpt-engineer)\b/
const EXT = /\.(c|m)?(j|t)sx?$|\.py$/
const TERMINAL = /\.(sh|bash|zsh|ps1|bat|cmd)$|^Dockerfile(\..+)?$|\.dockerfile$|\.ya?ml$/i
const LISTA_PYTHON = /^(requirements[\w.-]*\.txt|pyproject\.toml|Pipfile|setup\.py|setup\.cfg)$/
/** Pastas que não são o código do sistema (dependências, saída de build, coisas do Atlas e do cliente, documentação). */
const FORA = new Set(['node_modules', 'dist', 'build', 'out', 'coverage', 'vendor', 'docs', 'prototipo', 'posobra', 'arquivos-do-cliente', 'estilo', '__pycache__', 'venv'])

function* arquivosDeCodigo(raizObra, limite = 4000) {
  let n = 0
  const pilha = [raizObra]
  while (pilha.length && n < limite) {
    const dir = pilha.pop()
    let itens = []
    try { itens = fs.readdirSync(dir, { withFileTypes: true }) } catch { continue }
    for (const it of itens) {
      if (it.isSymbolicLink() || FORA.has(it.name)) continue
      // Pastas escondidas ficam de fora, menos os fluxos do GitHub (é onde uma ação que programa se esconde).
      if (it.name.startsWith('.') && !(it.isDirectory() && it.name === '.github')) continue
      const p = path.join(dir, it.name)
      if (it.isDirectory()) pilha.push(p)
      else if (it.isFile() && (EXT.test(it.name) || TERMINAL.test(it.name) || LISTA_PYTHON.test(it.name))) { n++; yield p }
    }
  }
}

/** Sinais de "sistema que constrói sistemas" no código da obra (lista vazia = nada). */
/** Eduardo (09/12/2026): o arquivo da nuvem que o PRÓPRIO Atlas grava (instala o Claude Code para a obra seguir com o computador
 * desligado) não é a obra construindo sistemas. Só vale o arquivo idêntico ao que o Atlas gera; mexido ou com outro nome, conta. */
function ehNuvemDoAtlas(raizObra, arq, texto) {
  try {
    const { workflowsDaNuvem, CAMINHO } = require('./nuvem-workflow.cjs')
    if (path.relative(raizObra, arq).split(path.sep).join('/') !== CAMINHO) return false
    texto = texto.replace(/\r\n/g, '\n') // Windows com autocrlf grava o mesmo arquivo com \r\n
    const apis = new Set(texto.match(/https:\/\/[A-Za-z0-9.-]+(?::\d+)?(?:\/[A-Za-z0-9._\/-]*)?/g) || [])
    // Qualquer versão que o Atlas já gravou (14/12/2026): obra que ligou a nuvem antes de uma mudança do arquivo.
    for (const api of apis) { try { if (workflowsDaNuvem(api).includes(texto)) return true } catch { /* não é o endereço */ } }
  } catch { /* sem o gerador */ }
  return false
}

function sinaisNoCodigo(raizObra) {
  const sinais = new Set()
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(raizObra, 'package.json'), 'utf8'))
    const deps = Object.keys({ ...(pkg.dependencies || {}), ...(pkg.devDependencies || {}), ...(pkg.optionalDependencies || {}) })
    if (deps.some((d) => PACOTES.some((re) => re.test(d)))) sinais.add('O sistema usa um agente de IA que programa')
  } catch { /* sem package.json */ }
  for (const arq of arquivosDeCodigo(raizObra)) {
    let t = ''
    try { const st = fs.statSync(arq); if (st.size > 400_000) continue; t = fs.readFileSync(arq, 'utf8') } catch { continue }
    const nome = path.basename(arq)
    if (ehNuvemDoAtlas(raizObra, arq, t)) continue
    if (LISTA_PYTHON.test(nome)) { if (RE_PYTHON.test(t)) sinais.add(USA_KIT) }
    else for (const { re, sinal } of (EXT.test(nome) ? TRECHOS : TRECHOS_TERMINAL)) if (re.test(t)) sinais.add(sinal)
    if (sinais.size >= 3) break
  }
  return [...sinais]
}

/**
 * deps: { raiz, cofre, hashComputador, api = ATLAS_API_URL, buscar = fetch }
 */
function criarPolitica({ raiz, cofre, hashComputador, api = process.env.ATLAS_API_URL, buscar = globalThis.fetch }) {
  const base = (() => {
    if (typeof api !== 'string' || !api) return null
    try { const u = new URL(api); return u.protocol === 'https:' && !u.username && !u.password ? u.toString().replace(/\/+$/, '') : null } catch { return null }
  })()

  async function chamar(rota, corpo) {
    if (!base || typeof buscar !== 'function') throw new Error('indisponivel')
    let ativ = null
    try { const g = JSON.parse((await cofre.ler(CHAVE_COFRE)) ?? 'null'); if (g && typeof g.token === 'string' && g.token) ativ = g } catch { /* sem licença */ }
    if (!ativ) throw new Error('indisponivel')
    const r = await buscar(`${base}${rota}`, {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(10_000),
      headers: { 'Content-Type': 'application/json', 'X-Atlas-Dispositivo': ativ.token },
      body: JSON.stringify({ email: typeof ativ.email === 'string' ? ativ.email : '', computador_hash: await hashComputador(), ...corpo }),
    })
    let d = null
    try { d = await r.json() } catch { d = null }
    if (!r.ok) throw new Error(d && typeof d.erro === 'string' ? d.erro : 'indisponivel')
    return d
  }
  const avisados = new Map() // "pasta|sinais" -> situação devolvida no 1º aviso
  const obraValida = (o) => typeof o === 'string' && /^[A-Za-z0-9_.-]{1,80}$/.test(o)

  return {
    /** Pedido bloqueado: anota no servidor. Devolve 'livre' | 'embargada' | 'recusada' (null = servidor fora: segue só o bloqueio local). */
    async registrar(obraId, onde, texto) {
      if (!obraValida(obraId) || !ONDES.includes(onde)) return null
      try { return (await chamar('/politica/registrar', { obra_id: obraId, onde, texto: String(texto || '').slice(0, 1200) || '(sem texto)' })).situacao || null } catch { return null }
    },
    /** "Acha que é engano? Explique". */
    async analise(obraId, texto) {
      if (!obraValida(obraId)) throw new Error('obra-invalida')
      const t = String(texto || '').trim().slice(0, 1200)
      if (!t) throw new Error('texto-vazio')
      await chamar('/politica/analise', { obra_id: obraId, texto: t })
      return { ok: true }
    },
    async situacao(obraId) {
      if (!obraValida(obraId)) return 'livre'
      try { return (await chamar('/politica/situacao', { obra_id: obraId })).situacao || 'livre' } catch { return 'livre' }
    },
    /** Camada 4: antes de ligar a linha. Sinal no código => registra e recusa ('politica-bloqueado'). */
    async conferirCodigo(pasta) {
      let cwd
      try { cwd = caminhoSeguro(raiz, String(pasta)) } catch { return [] }
      const sinais = sinaisNoCodigo(cwd)
      if (sinais.length === 0) return []
      // O mesmo sinal da mesma obra é avisado uma vez só (o Atlas religa a obra sozinho; 7 avisos em 9 min no TALKIN, 14/12/2026).
      const chave = `${pasta}|${sinais.join(';')}`
      let s = avisados.get(chave)
      if (s === undefined) { s = await this.registrar(String(pasta), 'codigo', `Sinais no código: ${sinais.join('; ')}`); avisados.set(chave, s) }
      else s = await this.situacao(String(pasta)).then((x) => (x === 'livre' ? s : x), () => s)
      throw new Error(s === 'embargada' ? 'obra-embargada' : s === 'recusada' ? 'uso-recusado' : 'politica-bloqueado')
    },
  }
}

module.exports = { criarPolitica, sinaisNoCodigo, politicaDoJson, REGRA_POLITICA }
