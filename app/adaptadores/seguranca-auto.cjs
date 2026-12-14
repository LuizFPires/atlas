#!/usr/bin/env node
// Conferência automática de segurança das obras (Luiz, 05/12/2026: "o máximo de segurança contra ataques e vazamentos").
// Regras fixas, SEM IA: o que a revisão por leitura pode deixar passar, a máquina confere do mesmo jeito toda vez.
//  - avaliarBanco:      o banco de verdade (ou as migrations) tem tabela sem tranca, regra aberta, visão que fura a tranca, pasta pública?
//  - procurarSegredos:  tem chave secreta guardada nos arquivos da obra?
//  - avaliarCabecalhos: o site manda as proteções do navegador?
// O que é público DE PROPÓSITO fica escrito em docs/seguranca.json, com o motivo:
//   {"publico":[{"tabela":"produtos","quem":"todos|logados","pode":["ler","criar"],"motivo":"vitrine do site"}],
//    "arquivos_publicos":[{"pasta":"fotos","motivo":"fotos dos produtos"}]}
// Este arquivo existe em dois lugares IGUAIS: app/adaptadores (o "Colocar no ar" usa) e .claude/hooks (os revisores da obra usam).
// Uso na obra: node .claude/hooks/seguranca-auto.cjs [--pacotes]   → JSON {bloqueia, ressalvas, naoConferido}; sai com 1 se bloqueia.
'use strict'
const fs = require('node:fs')
const path = require('node:path')

/** Consultas (só leitura) que o "Colocar no ar" faz no banco de verdade do cliente. Tabela que veio de extensão (mapas etc.) fica de fora. */
const CONSULTAS = {
  tabelas: "select c.relname as nome, c.relkind as tipo, c.relrowsecurity as rls, coalesce(array_to_string(c.reloptions, ','), '') as opcoes from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind in ('r', 'p', 'v') and not exists (select 1 from pg_depend d where d.objid = c.oid and d.deptype = 'e') order by 1",
  politicas: "select tablename as tabela, policyname as nome, cmd, array_to_string(roles, ',') as papeis, coalesce(qual, '') as usando, coalesce(with_check, '') as conferindo from pg_policies where schemaname = 'public' order by 1, 2",
  baldes: 'select id, public as publico from storage.buckets order by 1',
}

const ACOES = ['ler', 'criar', 'mudar', 'apagar']
const DO_COMANDO = { SELECT: ['ler'], INSERT: ['criar'], UPDATE: ['mudar'], DELETE: ['apagar'], ALL: ACOES }
const NOME_ACAO = { ler: 'ler', criar: 'criar registros', mudar: 'mudar', apagar: 'apagar' }
const texto = (v, max = 200) => (typeof v === 'string' ? v.slice(0, max) : '')

/** docs/seguranca.json → o que foi declarado público. Entrada sem motivo (ou torta) é ignorada: não libera nada. */
function lerDeclaracao(json) {
  let j = null
  try { j = typeof json === 'string' ? JSON.parse(json) : json } catch { j = null }
  const publico = []
  for (const p of Array.isArray(j && j.publico) ? j.publico.slice(0, 200) : []) {
    if (!p || typeof p !== 'object' || !/^[a-z_][a-z0-9_]{0,62}$/i.test(texto(p.tabela)) || texto(p.motivo, 300).trim().length < 5) continue
    const pode = (Array.isArray(p.pode) ? p.pode : []).filter((a) => ACOES.includes(a))
    if (pode.length) publico.push({ tabela: p.tabela.toLowerCase(), quem: p.quem === 'todos' ? 'todos' : 'logados', pode })
  }
  const arquivos = []
  for (const a of Array.isArray(j && j.arquivos_publicos) ? j.arquivos_publicos.slice(0, 50) : []) {
    if (a && typeof a === 'object' && texto(a.pasta).trim() && texto(a.motivo, 300).trim().length >= 5) arquivos.push(a.pasta.trim())
  }
  return { publico, arquivos }
}

const ehTrue = (s) => /^[\s(]*true[\s)]*$/i.test(String(s || ''))
const papeisDe = (s) => String(s || '').replace(/[{}"]/g, '').split(',').map((x) => x.trim().toLowerCase()).filter(Boolean)

/** { tabelas:[{nome,tipo,rls,opcoes}], politicas:[{tabela,nome,cmd,papeis,usando,conferindo}], baldes:[{id,publico}] } → achados em português simples. */
function avaliarBanco(banco, declaracao) {
  const d = declaracao && Array.isArray(declaracao.publico) ? declaracao : lerDeclaracao(null)
  const bloqueia = []
  const naoConferido = []
  const b = banco || {}
  const liberado = (tabela, quem, acao) => d.publico.some((p) => p.tabela === String(tabela).toLowerCase() && p.pode.includes(acao) && (p.quem === 'todos' || quem === 'logados'))

  if (!Array.isArray(b.tabelas)) naoConferido.push('Não deu para conferir as trancas das tabelas do banco.')
  else for (const t of b.tabelas.slice(0, 500)) {
    if (!t || typeof t.nome !== 'string') continue
    if (t.tipo === 'v') {
      if (!/security_invoker\s*=\s*(true|on|1)/i.test(String(t.opcoes || '')) && !liberado(t.nome, 'todos', 'ler')) bloqueia.push(`A visão "${t.nome}" mostra os dados sem respeitar a tranca das tabelas: quem não devia consegue ler. Conserto: recriar a visão com security_invoker = true.`)
    } else if (t.rls !== true && t.rls !== 't' && t.rls !== 'true') {
      bloqueia.push(`A tabela "${t.nome}" está sem tranca: qualquer pessoa na internet consegue ler e mudar os dados dela. Conserto: ligar a tranca (row level security) e criar as regras de quem vê o quê.`)
    }
  }

  if (!Array.isArray(b.politicas)) naoConferido.push('Não deu para conferir as regras de acesso das tabelas.')
  else for (const p of b.politicas.slice(0, 2000)) {
    if (!p || typeof p.tabela !== 'string') continue
    const papeis = papeisDe(p.papeis)
    if (papeis.length && papeis.every((r) => r === 'service_role' || r === 'postgres' || r === 'supabase_admin')) continue // só o servidor
    const cmd = String(p.cmd || 'ALL').toUpperCase()
    const aberta = cmd === 'INSERT' ? ehTrue(p.conferindo) : ehTrue(p.usando) || (cmd !== 'SELECT' && cmd !== 'DELETE' && ehTrue(p.conferindo))
    if (!aberta) continue
    const quem = papeis.length && papeis.every((r) => r === 'authenticated') ? 'logados' : 'todos'
    const faltam = (DO_COMANDO[cmd] || ACOES).filter((a) => !liberado(p.tabela, quem, a))
    if (!faltam.length) continue
    const gente = quem === 'todos' ? 'qualquer pessoa na internet, mesmo sem entrar no sistema,' : 'qualquer pessoa que tenha uma conta no sistema'
    bloqueia.push(`Na tabela "${p.tabela}", ${gente} consegue ${faltam.map((a) => NOME_ACAO[a]).join(', ')} TODOS os registros (regra "${texto(p.nome, 60)}"). Conserto: a regra passa a olhar de quem é o dado; se a tabela é pública de propósito, declarar em docs/seguranca.json com o motivo.`)
  }

  if (!Array.isArray(b.baldes)) naoConferido.push('Não deu para conferir as pastas de arquivos do banco.')
  else for (const x of b.baldes.slice(0, 200)) {
    if (x && typeof x.id === 'string' && (x.publico === true || x.publico === 't' || x.publico === 'true') && !d.arquivos.includes(x.id)) bloqueia.push(`A pasta de arquivos "${x.id}" é pública: quem tiver o endereço de um arquivo abre sem entrar no sistema. Conserto: deixar a pasta privada; se é pública de propósito (fotos de vitrine), declarar em docs/seguranca.json com o motivo.`)
  }
  return { bloqueia: bloqueia.slice(0, 12), naoConferido }
}

// ───────────── migrations (antes de existir banco no ar) ─────────────
const semComentarios = (sql) => String(sql || '').replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/--[^\n]*/g, ' ')
const NOME = '(?:"?([a-z_][a-z0-9_]*)"?\\.)?"?([a-z_][a-z0-9_]*)"?'
/** O que vem entre o parêntese que abre em `i` e o que fecha. */
function entreParenteses(s, i) {
  let n = 0
  for (let k = i; k < s.length; k++) {
    if (s[k] === '(') n++
    else if (s[k] === ')') { n--; if (n === 0) return s.slice(i + 1, k) }
  }
  return ''
}
/** [{arquivo, sql}] em ordem → o mesmo formato do banco de verdade ({tabelas, politicas}), para a mesma avaliação. */
function analisarSql(arquivos) {
  const tabelas = new Map()
  const politicas = []
  const doPublico = (esquema) => !esquema || esquema.toLowerCase() === 'public'
  for (const a of Array.isArray(arquivos) ? arquivos : []) {
    const sql = semComentarios(a && a.sql)
    for (const comando of sql.split(';')) {
      const c = comando.trim()
      let m
      if ((m = new RegExp(`^create\\s+(?:unlogged\\s+)?table\\s+(?:if\\s+not\\s+exists\\s+)?${NOME}`, 'i').exec(c))) { if (doPublico(m[1])) tabelas.set(m[2].toLowerCase(), { nome: m[2].toLowerCase(), tipo: 'r', rls: false, opcoes: '' }) }
      else if ((m = new RegExp(`^alter\\s+table\\s+(?:if\\s+exists\\s+)?(?:only\\s+)?${NOME}\\s+enable\\s+row\\s+level\\s+security`, 'i').exec(c))) { const t = tabelas.get(m[2].toLowerCase()); if (t && doPublico(m[1])) t.rls = true }
      else if ((m = new RegExp(`^alter\\s+table\\s+(?:if\\s+exists\\s+)?(?:only\\s+)?${NOME}\\s+disable\\s+row\\s+level\\s+security`, 'i').exec(c))) { const t = tabelas.get(m[2].toLowerCase()); if (t && doPublico(m[1])) t.rls = false }
      else if ((m = new RegExp(`^drop\\s+(?:table|view)\\s+(?:if\\s+exists\\s+)?${NOME}`, 'i').exec(c))) { if (doPublico(m[1])) tabelas.delete(m[2].toLowerCase()) }
      else if ((m = new RegExp(`^create\\s+(?:or\\s+replace\\s+)?view\\s+${NOME}([\\s\\S]*?)\\bas\\b`, 'i').exec(c))) { if (doPublico(m[1])) tabelas.set(m[2].toLowerCase(), { nome: m[2].toLowerCase(), tipo: 'v', rls: false, opcoes: m[3].replace(/\s+/g, '') .replace(/^with\(|\)$/gi, '') }) }
      else if ((m = new RegExp(`^create\\s+policy\\s+("[^"]+"|[a-z0-9_]+)\\s+on\\s+${NOME}([\\s\\S]*)$`, 'i').exec(c))) {
        if (!doPublico(m[2])) continue
        const resto = m[4]
        const cmd = (/\bfor\s+(select|insert|update|delete|all)\b/i.exec(resto) || [])[1]
        const para = (/\bto\s+([a-z0-9_,\s"]+?)(?=\s+(?:using|with)\b|$)/i.exec(resto) || [])[1]
        const iU = resto.search(/\busing\s*\(/i)
        const iC = resto.search(/\bwith\s+check\s*\(/i)
        politicas.push({ tabela: m[3].toLowerCase(), nome: m[1].replace(/"/g, ''), cmd: (cmd || 'ALL').toUpperCase(), papeis: para ? para.replace(/["\s]/g, '') : 'public', usando: iU >= 0 ? entreParenteses(resto, resto.indexOf('(', iU)).trim() : '', conferindo: iC >= 0 ? entreParenteses(resto, resto.indexOf('(', iC)).trim() : '' })
      }
    }
  }
  return { tabelas: [...tabelas.values()], politicas }
}

// ───────────── segredos nos arquivos guardados ─────────────
const PADROES = [
  { tipo: 'chave secreta de pagamento (Stripe)', re: /\b[sr]k_live_[A-Za-z0-9]{16,}/ },
  { tipo: 'segredo do aviso de pagamento (Stripe)', re: /\bwhsec_[A-Za-z0-9]{24,}/ },
  { tipo: 'chave de pagamento (Asaas)', re: /\$aact_[A-Za-z0-9_=:-]{20,}/ },
  { tipo: 'chave secreta do banco (Supabase)', re: /\bsb_secret_[A-Za-z0-9_-]{16,}/ },
  { tipo: 'chave de conta do Supabase', re: /\bsbp_[a-f0-9]{40}\b/ },
  { tipo: 'chave de inteligência artificial', re: /\bsk-(?:ant-|proj-)?[A-Za-z0-9_-]{24,}/ },
  { tipo: 'chave do GitHub', re: /\b(?:ghp|gho|ghs|github_pat)_[A-Za-z0-9_]{30,}/ },
  { tipo: 'chave da Amazon', re: /\bAKIA[0-9A-Z]{16}\b/ },
  { tipo: 'chave privada', re: /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/ },
]
const RE_JWT = /\beyJ[A-Za-z0-9_-]{8,}\.(eyJ[A-Za-z0-9_-]{8,})\.[A-Za-z0-9_-]{6,}/g
const RE_VAR_FRENTE = /\b((?:VITE|NEXT_PUBLIC|EXPO_PUBLIC|REACT_APP)_[A-Z0-9_]*(?:SERVICE_ROLE|SECRET|PRIVATE|SENHA|PASSWORD)[A-Z0-9_]*)\b/
/** Texto (pedido, nota, documento): citar o NOME da variável não leva nada ao navegador. Chave de verdade escrita nele continua achado. */
const ehTexto = (arq) => /\.(md|mdx|markdown|txt)$/i.test(arq)
const ehEnv = (arq) => /(^|\/)\.env(\.[A-Za-z0-9_-]+)?$/.test(arq) && !/\.(example|exemplo|sample|template)$/i.test(arq)
/** [{arquivo, conteudo}] → achados "arquivo, linha N: tipo". Nunca devolve a chave. */
function procurarSegredos(arquivos) {
  const achados = []
  for (const a of Array.isArray(arquivos) ? arquivos : []) {
    if (!a || typeof a.arquivo !== 'string') continue
    const arq = a.arquivo.split(path.sep).join('/')
    if (ehEnv(arq)) { achados.push(`O arquivo "${arq}" (onde ficam senhas e chaves) está guardado junto com o código. Conserto: tirar o arquivo do repositório; depois o dono troca as chaves que estavam nele.`); continue }
    const linhas = String(a.conteudo || '').slice(0, 2_000_000).split(/\r?\n/)
    let ja = false
    for (let i = 0; i < linhas.length && !ja; i++) {
      const l = linhas[i].slice(0, 4000)
      let tipo = (PADROES.find((p) => p.re.test(l)) || {}).tipo
      if (!tipo) {
        for (const m of l.matchAll(RE_JWT)) {
          try { if (JSON.parse(Buffer.from(m[1], 'base64url').toString('utf8')).role === 'service_role') tipo = 'chave secreta do banco (service_role)' } catch { /* não é um JWT de verdade */ }
        }
      }
      const v = !tipo && !ehTexto(arq) && RE_VAR_FRENTE.exec(l)
      if (tipo) { achados.push(`${arq}, linha ${i + 1}: tem uma ${tipo} escrita no arquivo. Quem vê o código consegue usar. Conserto: tirar a chave do código; depois o dono troca essa chave por uma nova no serviço.`); ja = true }
      else if (v) { achados.push(`${arq}, linha ${i + 1}: a variável ${v[1]} leva um segredo para a parte do sistema que roda no navegador, onde qualquer pessoa consegue ver. Conserto: o segredo passa a ficar só no servidor.`); ja = true }
    }
  }
  return achados.slice(0, 12)
}

// ───────────── cabeçalhos do site no ar ─────────────
/** Cabeçalhos da resposta do site → proteções do navegador que faltam (ressalvas; não bloqueia). */
function avaliarCabecalhos(cabecalhos) {
  const c = {}
  for (const [k, v] of Object.entries(cabecalhos && typeof cabecalhos === 'object' ? cabecalhos : {})) c[String(k).toLowerCase()] = String(Array.isArray(v) ? v.join(', ') : v)
  const falta = []
  const csp = c['content-security-policy'] || ''
  if (!csp) falta.push('Falta a proteção que impede o site de rodar código de outros endereços (Content-Security-Policy).')
  if (!/frame-ancestors/i.test(csp) && !c['x-frame-options']) falta.push('Falta a proteção que impede o site de ser aberto escondido dentro de outro site (frame-ancestors ou X-Frame-Options).')
  if (!/nosniff/i.test(c['x-content-type-options'] || '')) falta.push('Falta a proteção contra arquivo disfarçado (X-Content-Type-Options: nosniff).')
  if (!c['referrer-policy']) falta.push('Falta a proteção que evita vazar o endereço das páginas para outros sites (Referrer-Policy).')
  if (!c['strict-transport-security']) falta.push('Falta a proteção que obriga a conexão segura com cadeado (Strict-Transport-Security).')
  return falta
}

// ───────────── uso na obra (revisores do kit) ─────────────
// ---- Por etapa (revisão do agente seguranca, 06/12/2026) -------------------------------------------------------------------
// Padrões perigosos conhecidos nas linhas que a etapa ACRESCENTOU. São suspeitas, não veredito: a máquina aponta, o técnico julga.
const PADROES_PERIGOSOS = [
  ['texto-vira-pagina', /dangerouslySetInnerHTML|\.(?:inner|outer)HTML\s*=|insertAdjacentHTML\s*\(|\bv-html\b|document\.write\s*\(/, 'texto colocado na página como código; se vier do usuário, é a porta do ataque de página (XSS)'],
  ['codigo-de-texto', /\beval\s*\(|new\s+Function\s*\(|set(?:Timeout|Interval)\s*\(\s*['"`]/, 'código montado a partir de texto; com texto de fora, executa o que o atacante escrever'],
  ['consulta-colada', /\b(?:select|insert\s+into|update|delete\s+from)\b[^\n]*(?:\$\{|['"]\s*\+)/i, 'consulta ao banco montada com texto colado; use consulta com parâmetros'],
  ['chave-no-navegador', /(?:local|session)Storage\.setItem\s*\(\s*['"`][^'"`]*(?:token|jwt|senha|password|secret|chave)/i, 'chave de acesso guardada onde qualquer código da página lê'],
  ['servidor-aberto', /Access-Control-Allow-Origin['"]?\s*[,:]\s*['"]\*|\borigin\s*:\s*(?:['"]\*['"]|true)\b|\bcors\s*\(\s*\)/i, 'servidor aceitando chamada de qualquer site; libere só os endereços do sistema'],
  ['link-que-roda-codigo', /(?:href|src)\s*=\s*["'{`]*\s*javascript:/i, 'link que executa código em vez de abrir um endereço'],
]
const RE_FORA_DA_ETAPA = /\.(test|spec|teste)\.[cm]?[jt]sx?$|(^|\/)(tests?|__tests__|e2e|docs|prototipo|node_modules|dist)\/|\.(md|txt)$/i

/** [{ arquivo, linha, tipo, oQueE, trecho }] a partir de um diff unificado (git diff -U0 base...HEAD). No máximo 20. */
function padroesPerigosos(diff) {
  const achados = []
  let arquivo = null
  let linha = 0
  for (const l of String(diff || '').split(/\r?\n/)) {
    if (l.startsWith('+++ ')) { arquivo = l.slice(4).replace(/^b\//, '').trim(); continue }
    if (l.startsWith('--- ') || l.startsWith('diff --git')) continue
    const h = /^@@ -\d+(?:,\d+)? \+(\d+)/.exec(l)
    if (h) { linha = Number(h[1]); continue }
    if (!arquivo || arquivo === '/dev/null' || l.startsWith('-')) continue
    const n = linha++
    if (!l.startsWith('+') || RE_FORA_DA_ETAPA.test(arquivo)) continue
    const p = PADROES_PERIGOSOS.find(([, re]) => re.test(l))
    if (p && achados.length < 20) achados.push({ arquivo, linha: n, tipo: p[0], oQueE: p[2], trecho: l.slice(1).trim().slice(0, 90) })
  }
  return achados
}

// Onde há o que atacar: entrada de gente de fora, dados de clientes, segredos, permissões, dependências, dinheiro.
const RE_SENSIVEL = [
  /(^|\/)supabase\//i, /(^|\/)migrations?\//i, /\.sql$/i, /(^|\/)(api|functions|server|backend|edge)\//i,
  /auth|login|logout|senha|password|token|sess(ao|ion)|permiss|role|rls|polic(y|ies)|admin|convite|invite/i,
  /(^|\/)\.env|secret|segredo|credenc|chave|key\b/i, /(^|\/)(package\.json|package-lock\.json|pnpm-lock\.yaml|yarn\.lock)$/i,
  /(^|\/)(vercel\.json|netlify\.toml|middleware\.[jt]s|app\.json|eas\.json)$/i,
  /upload|storage|arquivo|file|cookie|cors|crypto|webhook|pagamento|payment|checkout|cobran|pix|stripe|mercado-?pago/i,
]
/** 'completa' quando a etapa mexe em área sensível ou a máquina achou padrão perigoso; 'curta' quando só mexeu em tela. */
function tamanhoDaRevisao(arquivos, suspeitas = []) {
  if (suspeitas && suspeitas.length) return 'completa'
  return (arquivos || []).map((x) => String(x).split(path.sep).join('/')).some((x) => !RE_FORA_DA_ETAPA.test(x) && RE_SENSIVEL.some((r) => r.test(x))) ? 'completa' : 'curta'
}

// ───────────── banco de amostra (só para o teste antes de existir banco) ─────────────
const RE_TESTE_AMOSTRA = /\.(test|spec)\.[cm]?[jt]sx?$|(^|\/)(__tests__|tests?)\//
const DA_FUNDACAO = /^src\/(lib\/(supabase|amostra)\.ts|amostra\/|vite-env\.d\.ts$)/
const CONFIG_QUE_VAI_AO_AR = /^(vercel\.json|package\.json|vite\.config\.[cm]?[jt]s|\.env(\..+)?|\.github\/workflows\/[^/]+\.ya?ml)$/
/**
 * Os registros de exemplo e a conta de amostra não podem valer no sistema de verdade. Duas coisas bloqueiam:
 * a amostra ligada numa configuração que vai para o ar, e código do sistema usando a amostra direto (só a ligação com o banco,
 * src/lib/supabase.ts, pode conhecê-la; os testes automáticos também podem).
 */
function amostraForaDoLugar(arquivos) {
  const achados = []
  for (const a of Array.isArray(arquivos) ? arquivos : []) {
    const nome = String((a && a.arquivo) || '').split(path.sep).join('/')
    const texto = String((a && a.conteudo) || '')
    if (!nome || !texto) continue
    if (CONFIG_QUE_VAI_AO_AR.test(nome)) {
      if (/VITE_ATLAS_AMOSTRA/.test(texto)) achados.push(`Os dados de amostra ligados em ${nome}: essa configuração (VITE_ATLAS_AMOSTRA) só existe no teste do Atlas e nunca pode ir para o ar. Tire a linha.`)
      continue
    }
    if (!/^src\//.test(nome) || DA_FUNDACAO.test(nome) || RE_TESTE_AMOSTRA.test(nome)) continue
    if (/from\s+['"][^'"]*\/amostra(\/[^'"]*)?['"]|VITE_ATLAS_AMOSTRA|@amostra\.test|SENHA_DA_AMOSTRA/.test(texto)) achados.push(`${nome} usa os dados de amostra direto. Só a ligação com o banco (src/lib/supabase.ts) conhece a amostra: a tela usa sempre o \`supabase\` de lá, e nunca cita a conta de amostra.`)
  }
  return achados.slice(0, 6)
}

function conferirPasta(cwd, opcoes = {}) {
  const { listar } = opcoes
  // pacotes: null = não pedido (ou obra sem pacotes); undefined (pedido e não rodou) = não conferido; {criticas, altas} = resultado.
  const pacotes = 'pacotes' in opcoes ? opcoes.pacotes : null
  const naoConferido = []
  const ler = (rel) => { try { const p = path.join(cwd, rel); const s = fs.lstatSync(p); return s.isFile() && s.size <= 1_000_000 ? fs.readFileSync(p, 'utf8') : null } catch { return null } }
  const dir = path.join(cwd, 'supabase', 'migrations')
  let sqls = []
  try { sqls = fs.readdirSync(dir).filter((f) => /^[A-Za-z0-9_.-]+\.sql$/.test(f)).sort().map((f) => ({ arquivo: f, sql: ler(path.join('supabase', 'migrations', f)) || '' })) } catch { sqls = [] }
  const declaracao = lerDeclaracao(ler(path.join('docs', 'seguranca.json')))
  const banco = sqls.length ? avaliarBanco({ ...analisarSql(sqls), baldes: [] }, declaracao) : { bloqueia: [], naoConferido: [] }
  let nomes = null
  try { nomes = listar ? listar() : null } catch { nomes = null }
  if (!Array.isArray(nomes)) naoConferido.push('Não deu para listar os arquivos guardados no repositório; a busca por chaves secretas não rodou.')
  const BINARIO = /\.(png|jpe?g|gif|webp|ico|pdf|zip|gz|woff2?|ttf|otf|mp[34]|webm|mov|wasm|lock)$/i
  const arquivos = (nomes || []).filter((n) => typeof n === 'string' && n && !n.includes('..') && !path.isAbsolute(n) && !BINARIO.test(n) && !/(^|\/)(node_modules|dist|build|\.next)\//.test(n) && !/(^|\/)package-lock\.json$/.test(n)).slice(0, 4000)
    .map((n) => (ehEnv(n.split(path.sep).join('/')) ? { arquivo: n, conteudo: '' } : { arquivo: n, conteudo: ler(n) })).filter((a) => a.conteudo !== null)
  const ressalvas = []
  if (pacotes && pacotes.criticas > 0) banco.bloqueia.push(`O sistema usa ${pacotes.criticas} ${pacotes.criticas === 1 ? 'peça pronta (pacote) com falha crítica conhecida' : 'peças prontas (pacotes) com falha crítica conhecida'}. Atualize os pacotes ("npm audit" mostra quais).`)
  if (pacotes && pacotes.altas > 0) ressalvas.push(`O sistema usa ${pacotes.altas} ${pacotes.altas === 1 ? 'pacote com falha grave conhecida' : 'pacotes com falha grave conhecida'}. Atualize quando der ("npm audit" mostra quais).`)
  if (pacotes === undefined) naoConferido.push('Os pacotes do sistema não foram conferidos contra a lista de falhas conhecidas.')
  return { bloqueia: [...procurarSegredos(arquivos), ...amostraForaDoLugar(arquivos), ...banco.bloqueia].slice(0, 12), ressalvas, naoConferido: [...naoConferido, ...banco.naoConferido] }
}

if (require.main === module) {
  const cp = require('node:child_process')
  const cwd = process.env.CLAUDE_PROJECT_DIR || process.cwd()
  const listar = () => cp.execFileSync('git', ['ls-files'], { cwd, encoding: 'utf8', timeout: 20000, maxBuffer: 8_000_000 }).split(/\r?\n/).filter(Boolean)
  let pacotes
  if (process.argv.includes('--pacotes') && fs.existsSync(path.join(cwd, 'package-lock.json'))) {
    try {
      let saida = ''
      try { saida = cp.execFileSync(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['audit', '--omit=dev', '--json'], { cwd, encoding: 'utf8', timeout: 120000, maxBuffer: 20_000_000, shell: process.platform === 'win32' }) } catch (e) { saida = String((e && e.stdout) || '') } // npm audit sai com 1 quando acha falha
      const v = JSON.parse(saida).metadata.vulnerabilities
      pacotes = { criticas: Number(v.critical) || 0, altas: Number(v.high) || 0 }
    } catch { pacotes = undefined }
  } else pacotes = null // não pedido, ou obra sem package-lock.json
  const r = conferirPasta(cwd, { listar, pacotes })
  // --base <base>: o que a ETAPA mudou (padrões perigosos e o tamanho da revisão). Sem isso, só a conferência da obra inteira.
  const iB = process.argv.indexOf('--base')
  const base = iB > -1 ? process.argv[iB + 1] : null
  if (base && /^[\w./-]+$/.test(base)) {
    try {
      const git = (args) => cp.execFileSync('git', args, { cwd, encoding: 'utf8', timeout: 30000, maxBuffer: 30_000_000 })
      const suspeitas = padroesPerigosos(git(['diff', '-U0', `${base}...HEAD`]))
      r.suspeitas = suspeitas.map((a) => `${a.arquivo}:${a.linha} — ${a.tipo}: ${a.oQueE}. Trecho: ${a.trecho}`)
      r.revisao = tamanhoDaRevisao(git(['diff', '--name-only', `${base}...HEAD`]).split(/\r?\n/).filter(Boolean), suspeitas)
    } catch { r.naoConferido.push('Não deu para ler o que a etapa mudou; faça a revisão completa.'); r.revisao = 'completa' }
  }
  console.log(JSON.stringify(r, null, 2))
  process.exit(r.bloqueia.length ? 1 : 0)
}

module.exports = { CONSULTAS, lerDeclaracao, avaliarBanco, analisarSql, procurarSegredos, amostraForaDoLugar, avaliarCabecalhos, conferirPasta, padroesPerigosos, tamanhoDaRevisao }
