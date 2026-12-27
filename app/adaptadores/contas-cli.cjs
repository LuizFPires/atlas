// Liga as contas do cliente (GitHub, Vercel, Supabase) a ESTE computador, para a linha de produção conseguir guardar e publicar.
// Tela: prototipo/caminho-novo/C1Contas (aprovada pelo Luiz em 24/11/2026). Antes, a pessoa só entrava nos sites e a obra parava
// quando o agente pedia `! gh auth login` num terminal que o leigo nunca vê.
//
// COMO CADA CONTA LIGA (a pessoa nunca digita comando nem senha no Atlas)
//  - GitHub: `gh auth login --web` (fluxo de código do próprio GitHub). O Atlas lê o código da saída, mostra grande na tela e abre
//    github.com/login/device ao lado; a pessoa cola e clica em Continue. O login fica no cofre do Windows, guardado pelo gh.
//  - Vercel: `vercel login` (mesmo fluxo de código). CI=1 impede a CLI de abrir o navegador do computador: o Atlas abre o site ao lado.
//  - Supabase: a chave é conferida pela API HTTPS do Supabase (sem CLI). A CLI dele NÃO faz login sem terminal ("Cannot use automatic login flow inside non-TTY environments"). A pessoa cria
//    uma chave no site e cola aqui; o Atlas testa com o próprio Supabase e só então guarda no COFRE (DPAPI). Nunca vai a arquivo,
//    log nem linha de comando: chega à linha de produção pelo ambiente (SUPABASE_ACCESS_TOKEN).
//  - Fly.io (29/11/2026, só na obra com robô): a pessoa cria a chave no site (Create token) e cola; o Atlas confere na API do
//    próprio Fly.io (api.machines.dev) e guarda no COFRE. A linha e o "Colocar no ar" recebem pelo ambiente (FLY_API_TOKEN). O flyctl
//    não existe no npm: é baixado do GitHub oficial com versão e soma SHA-256 fixas (FLYCTL) e só então aberto.
//
// FERRAMENTAS: o gh vem do instalador. Vercel, Supabase e a EAS da Expo (lojas, M59) são instaladas pelo Atlas na pasta dele (<userData>\ferramentas), com
// versão fixa, sem `-g`; a linha as recebe no PATH (o `npx` continua proibido para o Claude).
//
// COMO TESTAR: `node --test app/adaptadores/contas-cli.teste.cjs`. No Windows: Obra nova → … → As contas → Ligar: o código aparece,
// o site abre ao lado; depois de confirmar, a linha fica "Ligado como <usuário>".
'use strict'
const { garantirOrganizacao } = require('./supabase-organizacao.cjs')
const fs = require('node:fs')
const path = require('node:path')

const { spawn } = require('node:child_process')

const CHAVE_SUPABASE = 'contas/supabase'
// Fly.io, o funcionário dos fundos (Luiz, 29/11/2026): só existe na obra que precisa de um robô ligado o tempo todo.
const CHAVE_FLY = 'contas/fly'
// Luiz, 11/12/2026 20h36: a chave da Vercel (criada no site e colada). O login com código fica preso a este computador e não serve
// para a nuvem do GitHub; a chave serve aos dois. Vai à CLI e à linha só pelo ambiente (VERCEL_TOKEN), nunca em arquivo.
const CHAVE_VERCEL = 'contas/vercel'
const chaveVercelValida = (c) => typeof c === 'string' && /^[A-Za-z0-9_-]{20,200}$/.test(c)
// flyctl com versão e soma fixas (conferidas no site oficial em 29/11/2026). Arquivo com soma diferente nunca é aberto.
const FLYCTL = {
  versao: '0.5.0',
  somas: {
    'Windows_x86_64.zip': 'e31154bf480392ac376660096201bebcdfa61091cf5334f2d36eb8e863cd5ce1',
    'Windows_arm64.zip': '5ccdb7f77efc3df8992c6cb729e0a1edd305c493026f6f21a9786b49e69ce8c2',
    'macOS_arm64.tar.gz': '61274cbda662b34971e7ad4ab35af8754fe544f622866bc54a8e3134ae675a24',
    'macOS_x86_64.tar.gz': '8c8b2d49de3c4b3a320693697b388c53f4422c3773e0b916340c7522ae53bb9f',
    'Linux_x86_64.tar.gz': 'd0e9fcc10f60b12b93344e03b108c974a8c82e56e28fbad8624edefe5c1e504d',
    'Linux_arm64.tar.gz': '426a6c4fa9a7f136b709a1058c01ee14ae86599b5c42401e661ae150770cedc7',
  },
}
/** O arquivo do flyctl deste computador (ex.: 'Windows_x86_64.zip'). */
function arquivoFlyctl(plataforma, arch) {
  const so = plataforma === 'win32' ? 'Windows' : plataforma === 'darwin' ? 'macOS' : 'Linux'
  const cpu = arch === 'arm64' ? 'arm64' : 'x86_64'
  return `${so}_${cpu}.${so === 'Windows' ? 'zip' : 'tar.gz'}`
}
/** Chave do Fly.io: "FlyV1 fm2_…" (a do painel, pode ter várias partes separadas por vírgula) ou fo1_/fm2_ sozinha. */
const chaveFlyValida = (c) => typeof c === 'string' && 'chave' in lerChaveFly(c)
/** Igual à da tela (ponte-ligar-contas.ts): tira espaços e aspas, aceita colada duas vezes (Luiz, 26/12/2026 21h37). */
function lerChaveFly(bruto) {
  const t = String(bruto ?? '').replace(/[\s"'`\u200B-\u200F\u2060\uFEFF]+/g, '')
  if (!t) return { erro: 'vazia' }
  // Colada duas vezes: cada cópia começa com FlyV1; vale a última. Sem o "FlyV1", o Atlas põe.
  const partes = t.split(/FlyV1(?=f[mo]\d_)/)
  const i = partes[partes.length - 1].search(/f[mo]\d_/)
  if (i !== 0) return { erro: 'outra-coisa' }
  const miolo = partes[partes.length - 1]
  if (!/^[A-Za-z0-9_+/=,-]+$/.test(miolo) || miolo.length > 16_000) return { erro: 'outra-coisa' }
  if (miolo.length < 40) return { erro: 'pedaco' }
  return { chave: /^fo/.test(miolo) ? miolo : `FlyV1 ${miolo}` }
}

/** Baixa só do GitHub oficial do Fly.io (https, segue redirecionamento para o armazenamento do próprio GitHub). */
function baixarArquivo(url, destino, { saltos = 5 } = {}) {
  const https = require('node:https')
  return new Promise((resolve, reject) => {
    const u = new URL(url)
    if (u.protocol !== 'https:' || !/(^|\.)github(usercontent)?\.com$/.test(u.hostname)) { reject(new Error('endereco-invalido')); return }
    const req = https.get(u, { timeout: 60_000 }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location && saltos > 0) {
        res.resume()
        baixarArquivo(new URL(res.headers.location, u).toString(), destino, { saltos: saltos - 1 }).then(resolve, reject)
        return
      }
      if (res.statusCode !== 200) { res.resume(); reject(new Error(`baixar-${res.statusCode}`)); return }
      const f = fs.createWriteStream(destino)
      res.pipe(f)
      f.on('finish', () => f.close(() => resolve()))
      f.on('error', reject)
    })
    req.on('timeout', () => req.destroy(new Error('timeout')))
    req.on('error', reject)
  })
}
// Saída de ferramenta que é internet ou serviço instável (vale tentar de novo) x erro de montagem do sistema (não adianta repetir).
const RE_INSTAVEL = /\b(429|5\d\d)\b|rate limit|ECONN\w*|ETIMEDOUT|ENOTFOUND|EAI_AGAIN|socket hang up|fetch failed|network|timed? ?out|service unavailable|bad gateway/i
const RE_BUILD = /error TS\d+|Command ".*build.*" exited|Build failed|Module not found|SyntaxError|Failed to compile/i
const MAX_SAIDA = 200_000

/** Roda e espera (sem shell, a não ser .cmd do npm com argumentos FIXOS). Saída = stdout+stderr, com teto. */
function rodarProcesso(cmd, args, { env, cwd, timeoutMs = 20_000, entrada = null } = {}) {
  return new Promise((resolve) => {
    let saida = ''
    let p
    try { p = spawn(cmd, args, { env, cwd, windowsHide: true, shell: /\.cmd$/i.test(cmd), stdio: [entrada === null ? 'ignore' : 'pipe', 'pipe', 'pipe'] }) } catch { resolve({ codigo: 1, saida: '' }); return }
    if (entrada !== null) { try { p.stdin.end(String(entrada)) } catch { /* fechou */ } } // valor de segredo vai pela entrada, nunca nos argumentos
    const junta = (b) => { if (saida.length < MAX_SAIDA) saida += String(b) }
    p.stdout.on('data', junta)
    p.stderr.on('data', junta)
    const t = setTimeout(() => { try { p.kill() } catch { /* já saiu */ } }, timeoutMs)
    p.on('error', () => { clearTimeout(t); resolve({ codigo: 1, saida }) })
    p.on('close', (c) => { clearTimeout(t); resolve({ codigo: c ?? 1, saida }) })
  })
}

/** Processo longo (login): entrega o texto aos poucos e avisa no fim. */
function iniciarProcesso(cmd, args, { env, onTexto, onFim }) {
  let p
  try { p = spawn(cmd, args, { env, windowsHide: true, shell: false, stdio: ['pipe', 'pipe', 'pipe'] }) } catch { setTimeout(() => onFim(1), 0); return { escrever() {}, parar() {} } }
  p.stdout.on('data', (b) => onTexto(String(b)))
  p.stderr.on('data', (b) => onTexto(String(b)))
  let fim = false
  const acabar = (c) => { if (!fim) { fim = true; onFim(c) } }
  p.on('error', () => acabar(1))
  p.on('close', (c) => acabar(c ?? 1))
  return {
    escrever: (t) => { try { p.stdin.write(t) } catch { /* fechado */ } },
    parar: () => { try { p.kill() } catch { /* já saiu */ } },
  }
}
const VERSOES = { vercel: '66', supabase: '3', eas: '27' }
const PACOTES = {
  vercel: { pacote: 'vercel', script: ['vercel', 'dist', 'vc.js'] },
  supabase: { pacote: 'supabase', script: ['supabase', 'dist', 'supabase.js'] },
  eas: { pacote: 'eas-cli', script: ['eas-cli', 'bin', 'run'] },
}
const RE_CODIGO = /\b([A-Z0-9]{4}-[A-Z0-9]{4})\b/
const ENDERECO_FIXO = { github: 'https://github.com/login/device', hosp: 'https://vercel.com/device' }
const ENDERECO_OK = {
  github: (u) => u.hostname === 'github.com' && u.pathname === '/login/device',
  hosp: (u) => u.hostname === 'vercel.com' && /^\/(oauth\/)?device$/.test(u.pathname),
}

/** Código (XXXX-XXXX) e endereço oficial a partir da saída da CLI; endereço de outro site é trocado pelo fixo. null = ainda não. */
function codigoEEndereco(conta, texto) {
  const m = RE_CODIGO.exec(String(texto))
  if (!m) return null
  let url = ENDERECO_FIXO[conta]
  for (const bruto of String(texto).match(/https:\/\/[^\s"'<>]+/g) || []) {
    try { const u = new URL(bruto); if (u.protocol === 'https:' && ENDERECO_OK[conta](u)) { url = u.toString(); break } } catch { /* ignora */ }
  }
  return { codigo: m[1], url }
}

const chaveSupabaseValida = (c) => typeof c === 'string' && /^sbp_[a-z0-9]{40}$/i.test(c)

/** O gh: a instalação padrão no Windows (o PATH do app pode ser o de antes do instalador) ou o do PATH. */
function comandoGh(env = process.env, existe = fs.existsSync, plataforma = process.platform) {
  if (plataforma === 'win32') {
    const exe = path.win32.join(env.ProgramFiles || env.PROGRAMFILES || 'C:\\Program Files', 'GitHub CLI', 'gh.exe')
    if (existe(exe)) return exe
  }
  if (plataforma !== 'win32') { const achado = require('../plataforma.cjs').acharPrograma('gh', env.PATH, existe); if (achado) return achado } // Mac (M46)
  return 'gh'
}

/**
 * deps: { dadosApp, cofre, rodar(cmd, args, {env, timeoutMs}) → {codigo, saida}, iniciar(cmd, args, {env, onTexto, onFim}) →
 *         {escrever, parar}, plataforma?, env? (base, já mínimo), existe?, execPath? }
 */
function criarContasCli({ dadosApp, cofre, apiSupabase = null, apiFly = null, cartaoFly = null, apiVercel = null, baixar = baixarArquivo, rodar = rodarProcesso, iniciar = iniciarProcesso, plataforma = process.platform, arch = process.arch, env = process.env, existe = fs.existsSync, execPath = process.execPath }) {
  const pastaFerr = path.join(dadosApp, 'ferramentas')
  const binFerr = path.join(pastaFerr, 'node_modules', '.bin')
  const estados = {}
  const logins = {}
  // A linha de produção é ligada de forma síncrona: a chave fica em memória (lida do cofre ao abrir e ao guardar), nunca em arquivo.
  let chaveCache = null
  let conferida = null // { chave, em, ok }: a última vez que o Supabase respondeu sobre a chave guardada
  let chaveFlyCache = null
  let chaveVercelCache = null
  const pastaFly = path.join(pastaFerr, 'flyctl')
  const binFly = path.join(pastaFly, plataforma === 'win32' ? 'flyctl.exe' : 'flyctl')
  // Auditoria "afirma sem conferir" (03/12/2026): como no Supabase, o próprio Fly.io diz se a chave guardada ainda vale
  // (conferência guardada por 5 min). Recusada (401/403) = não ligado, e a linha deixa de recebê-la. Sem internet não é recusa.
  let flyConferida = null
  let flyRecusada = false
  const lerFly = async () => {
    let c = null
    try { c = await cofre.ler(CHAVE_FLY) } catch { /* cofre indisponível = não ligado */ }
    if (!chaveFlyValida(c)) { flyRecusada = false; chaveFlyCache = null; return null }
    if (apiFly) {
      const agora = Date.now()
      if (!flyConferida || flyConferida.chave !== c || agora - flyConferida.em > 5 * 60_000) {
        try { await apiFly('GET', '/v1/apps?org_slug=personal', c); flyConferida = { chave: c, em: agora, ok: true } } catch (e) {
          const m = String((e && e.message) || '')
          flyConferida = m === 'fly-401' || m === 'fly-403' ? { chave: c, em: agora, ok: false } : null
        }
      }
    }
    flyRecusada = !!(flyConferida && flyConferida.chave === c && flyConferida.ok === false)
    if (flyRecusada && estados.fly === 'ligado') delete estados.fly
    chaveFlyCache = flyRecusada ? null : c
    return chaveFlyCache
  }
  const recarregar = async () => {
    try { const c = await cofre.ler(CHAVE_SUPABASE); chaveCache = chaveSupabaseValida(c) ? c : null } catch { chaveCache = null }
    try { const v = await cofre.ler(CHAVE_VERCEL); chaveVercelCache = chaveVercelValida(v) ? v : null } catch { chaveVercelCache = null }
    await lerFly()
  }

  const gh = () => ({ cmd: comandoGh(env, existe, plataforma), pre: [], env: {} })
  // Vercel e Supabase: o script da CLI rodado pelo próprio Node do Electron (sem shell, sem .cmd).
  const viaNode = (script) => ({ cmd: execPath, pre: [path.join(pastaFerr, 'node_modules', ...script)], env: { ELECTRON_RUN_AS_NODE: '1' } })
  const vercel = () => viaNode(['vercel', 'dist', 'vc.js'])
  const supabase = () => viaNode(['supabase', 'dist', 'supabase.js'])
  const easCli = () => viaNode(['eas-cli', 'bin', 'run'])
  const ferramentaDe = (conta) => (conta === 'github' ? gh() : vercel())

  const rodarCom = async (f, args, extra = {}, timeoutMs = 20_000, opcoes = {}) => {
    try { return await rodar(f.cmd, [...f.pre, ...args], { env: { ...env, ...f.env, ...extra }, timeoutMs, ...opcoes }) } catch { return { codigo: 1, saida: '' } }
  }

  /** Pasta do Node no Windows: o do Atlas (ferramentas/node, do preparo) ou o do sistema (PATH, Arquivos de Programas). */
  const nodeDoWindows = () => {
    const tem = (d) => existe(path.win32.join(d, 'node.exe')) && existe(path.win32.join(d, 'node_modules', 'npm', 'bin', 'npm-cli.js'))
    const doPath = String(env.PATH || env.Path || '').split(';').filter((d) => d && path.win32.isAbsolute(d))
    const candidatas = [path.join(pastaFerr, 'node'), ...doPath, path.win32.join(env.ProgramFiles || 'C:\\Program Files', 'nodejs')]
    return candidatas.find(tem) || null
  }

  let guardaPronto
  const montarGuardaUmaVez = () => {
    if (guardaPronto !== undefined) return guardaPronto
    try { guardaPronto = require('./publicacoes.cjs').montarGuarda({ dir: path.join(dadosApp, 'guarda'), dadosApp, real: path.join(pastaFerr, 'node_modules', 'vercel', 'dist', 'vc.js'), execPath, plataforma }) } catch { guardaPronto = null }
    return guardaPronto
  }

  const self = {
    CHAVE_SUPABASE,

    /**
     * Instala na pasta do Atlas (versões fixas, sem global) SÓ as ferramentas que o passo precisa, cada uma no seu `npm install`:
     * a da Expo (pesada, só para as lojas) nunca mais trava a ligação da Vercel nem o "Colocar no ar" (27/11/2026). Falhou = tenta
     * de novo uma vez (internet que piscou). true = todas as pedidas prontas.
     */
    async instalarFerramentas(nomes = ['vercel']) {
      fs.mkdirSync(pastaFerr, { recursive: true })
      // Windows (Luiz, 08/12/2026): o npm.cmd precisava de shell, e o shell partia a pasta "C:\Users\Luiz Felipe\..." no espaço —
      // a Vercel nunca instalava ("ferramentas-indisponiveis"). Agora: node.exe + npm-cli.js, sem shell, cada argumento inteiro.
      const nodeWin = plataforma === 'win32' ? nodeDoWindows() : null
      const npm = nodeWin
        ? { cmd: path.win32.join(nodeWin, 'node.exe'), pre: [path.win32.join(nodeWin, 'node_modules', 'npm', 'bin', 'npm-cli.js')], env: { PATH: `${nodeWin};${env.PATH || env.Path || ''}` } }
        : { cmd: plataforma === 'win32' ? 'npm.cmd' : 'npm', pre: [], env: {} }
      let tudo = true
      for (const nome of nomes) {
        if (!PACOTES[nome]) { tudo = false; continue }
        if (self.ferramentasProntas([nome])) continue
        let ok = false
        for (let i = 0; i < 2 && !ok; i++) {
          const r = await rodarCom(npm, ['install', '--prefix', pastaFerr, '--no-audit', '--no-fund', `${PACOTES[nome].pacote}@${VERSOES[nome]}`], {}, 600_000)
          ok = r.codigo === 0
        }
        if (!ok) tudo = false
      }
      return tudo
    },
    ferramentasProntas: (nomes = ['vercel']) => nomes.every((n) => (n === 'fly' ? existe(binFly) : PACOTES[n] && existe(path.join(pastaFerr, 'node_modules', ...PACOTES[n].script)))),

    /**
     * flyctl (Fly.io): não existe no npm. Baixa do GitHub oficial a versão fixa, confere a soma SHA-256 fixa e só então extrai
     * (tar do sistema: o do Windows 10+ abre .zip). Soma diferente = apaga e não instala. true = pronto.
     */
    async instalarFlyctl() {
      if (existe(binFly)) return true
      const nome = arquivoFlyctl(plataforma, arch)
      const soma = FLYCTL.somas[nome]
      if (!soma) return false
      fs.mkdirSync(pastaFly, { recursive: true })
      const arquivo = path.join(pastaFly, `baixado-${nome}`)
      try {
        await baixar(`https://github.com/superfly/flyctl/releases/download/v${FLYCTL.versao}/flyctl_${FLYCTL.versao}_${nome}`, arquivo)
        const lida = require('node:crypto').createHash('sha256').update(fs.readFileSync(arquivo)).digest('hex')
        if (lida !== soma) return false
        const r = await rodar('tar', ['-xf', arquivo], { cwd: pastaFly, env, timeoutMs: 120_000 })
        if (r.codigo !== 0) return false
        if (plataforma !== 'win32') { try { fs.chmodSync(binFly, 0o755) } catch { /* sem o arquivo: não ficou pronto */ } }
        return existe(binFly)
      } catch { return false } finally { try { fs.rmSync(arquivo, { force: true }) } catch { /* já saiu */ } }
    },

    estado: (conta) => estados[conta] || 'pendente',

    /** Começa o login de GitHub ('github') ou Vercel ('hosp'). Devolve { codigo, url } assim que a CLI mostra o código. */
    ligar(conta, { esperaMs = 60_000 } = {}) {
      if (conta !== 'github' && conta !== 'hosp') return Promise.reject(new Error('conta-invalida'))
      if (logins[conta]) { logins[conta].parar(); delete logins[conta] }
      const f = ferramentaDe(conta)
      const args = conta === 'github'
        ? ['auth', 'login', '--hostname', 'github.com', '--git-protocol', 'https', '--web', '--scopes', 'workflow']
        : ['login']
      const extra = conta === 'hosp' ? { CI: '1' } : { GH_PROMPT_DISABLED: '1' }
      estados[conta] = 'esperando'
      return new Promise((resolve, reject) => {
        let texto = ''
        let achou = false
        let proc = null
        const timer = setTimeout(() => {
          if (achou) return
          estados[conta] = 'erro'
          if (proc) proc.parar()
          delete logins[conta]
          reject(new Error('sem-codigo'))
        }, esperaMs)
        proc = iniciar(f.cmd, [...f.pre, ...args], {
          env: { ...env, ...f.env, ...extra },
          onTexto: (t) => {
            if (achou) return
            texto = (texto + String(t)).slice(-4000)
            const r = codigoEEndereco(conta, texto)
            if (!r) return
            achou = true
            clearTimeout(timer)
            if (conta === 'github') proc.escrever('\n') // "Press Enter to open github.com in your browser..."
            resolve(r)
          },
          onFim: (codigo) => {
            clearTimeout(timer)
            if (logins[conta] === proc) delete logins[conta]
            estados[conta] = codigo === 0 ? 'ligado' : 'erro'
            if (!achou) { achou = true; reject(new Error('falhou')) }
          },
        })
        logins[conta] = proc
      })
    },

    /** Para o login em andamento (a pessoa saiu da tela). */
    cancelar(conta) { if (logins[conta]) { logins[conta].parar(); delete logins[conta]; if (estados[conta] === 'esperando') estados[conta] = 'pendente' } },

    /**
     * Testa a chave com a API do próprio Supabase (HTTPS, a mesma do "Colocar no ar"; sem CLI, sem instalar nada) e só então guarda
     * no cofre. 401/403 = recusada; sem internet = 'sem-internet' (nunca "recusada" por engano: a pessoa geraria chave à toa).
     */
    async guardarChaveSupabase(bruta) {
      const chave = String(bruta ?? '').trim()
      if (!chaveSupabaseValida(chave)) return { ok: false, motivo: 'formato' }
      try {
        const lista = await apiSupabase('GET', '/v1/projects', null, chave)
        if (!Array.isArray(lista)) return { ok: false, motivo: 'sem-internet' }
      } catch (e) {
        const m = String((e && e.message) || '')
        return { ok: false, motivo: m === 'supabase-401' || m === 'supabase-403' ? 'recusada' : 'sem-internet' }
      }
      await cofre.guardar(CHAVE_SUPABASE, chave)
      chaveCache = chave
      conferida = { chave, em: Date.now(), ok: true }
      estados.supabase = 'ligado'
      // Luiz (21/12/2026 14h10): ligar já deixa a conta pronta para o banco: sem organização, o Atlas cria uma grátis.
      try {
        const org = await garantirOrganizacao(apiSupabase, chave)
        return org.criada ? { ok: true, organizacaoCriada: true } : { ok: true }
      } catch { return { ok: true, semOrganizacao: true } }
    },

    /** GitHub por chave (Igor, 26/12/2026 11h58: ligar pelo celular com o computador desligado). A chave chega trancada; aqui o próprio
     *  gh confere quem é e as permissões ANTES de entrar (um login que já existe não se perde) e guarda no cofre dele. */
    async guardarChaveGithub(bruta) {
      const chave = String(bruta ?? '').trim()
      if (!/^gh[po]_[A-Za-z0-9]{30,251}$/.test(chave)) return { ok: false, motivo: 'formato' }
      const r = await rodarCom(gh(), ['api', '--include', 'user', '--hostname', 'github.com'], { GH_TOKEN: chave, GH_PROMPT_DISABLED: '1' })
      const txt = String(r.saida || '')
      const status = /HTTP\/[\d.]+\s+(\d{3})/.exec(txt)
      if (!status) return { ok: false, motivo: 'sem-internet' }
      if (status[1] === '401' || status[1] === '403') return { ok: false, motivo: 'recusada' }
      if (r.codigo !== 0 || status[1] !== '200') return { ok: false, motivo: 'sem-internet' }
      const escopos = ((/^x-oauth-scopes:\s*(.*)$/im.exec(txt) || [])[1] || '').split(',').map((x) => x.trim())
      if (!['repo', 'workflow'].every((x) => escopos.includes(x)) || !escopos.some((x) => /^(read|write|admin):org$/.test(x))) return { ok: false, motivo: 'permissoes' }
      const e = await rodarCom(gh(), ['auth', 'login', '--hostname', 'github.com', '--git-protocol', 'https', '--with-token'], { GH_PROMPT_DISABLED: '1' }, 30_000, { entrada: chave + '\n' })
      if (e.codigo !== 0) return { ok: false, motivo: 'sem-internet' }
      estados.github = 'ligado'
      const login = /"login":\s*"([A-Za-z0-9-]{1,60})"/.exec(txt)
      return { ok: true, usuario: login ? login[1] : null }
    },

    /** Vercel (Luiz, 11/12/2026 20h36): testa a chave na própria Vercel (quem é o dono) e só então guarda no cofre. */
    async guardarChaveVercel(bruta) {
      const chave = String(bruta ?? '').trim()
      if (!chaveVercelValida(chave)) return { ok: false, motivo: 'formato' }
      let usuario = null
      try {
        const r = apiVercel ? await apiVercel('GET', '/v2/user', chave) : null
        if (!r || typeof r !== 'object') return { ok: false, motivo: 'sem-internet' }
        usuario = r.user && typeof r.user.username === 'string' ? r.user.username.slice(0, 80) : null
      } catch (e) {
        const m = String((e && e.message) || '')
        return { ok: false, motivo: m === 'vercel-401' || m === 'vercel-403' ? 'recusada' : 'sem-internet' }
      }
      await cofre.guardar(CHAVE_VERCEL, chave)
      chaveVercelCache = chave
      estados.hosp = 'ligado'
      return { ok: true, usuario }
    },

    /**
     * Fly.io: testa a chave com a API do próprio Fly.io (lista os apps da organização pessoal) e só então guarda no cofre.
     * 401/403 = recusada; sem internet = 'sem-internet'. Nunca vai a arquivo, log nem linha de comando.
     */
    async guardarChaveFly(bruta) {
      // Guarda a chave inteira (com o "FlyV1 " do começo), mesmo que a pessoa tenha colado só o pedaço "fm2_…": é assim que o
      // Fly.io e a ferramenta dele esperam. Espaços e quebras de linha do copiar e colar saem.
      const { chave } = lerChaveFly(bruta)
      if (!chave) return { ok: false, motivo: 'formato' }
      try {
        const r = await apiFly('GET', '/v1/apps?org_slug=personal', chave)
        if (!r || typeof r !== 'object') return { ok: false, motivo: 'sem-internet' }
      } catch (e) {
        const m = String((e && e.message) || '')
        return { ok: false, motivo: m === 'fly-401' || m === 'fly-403' ? 'recusada' : 'sem-internet' }
      }
      await cofre.guardar(CHAVE_FLY, chave)
      chaveFlyCache = chave
      flyConferida = { chave, em: Date.now(), ok: true }
      flyRecusada = false
      estados.fly = 'ligado'
      // 21/12/2026 (revisão das contas): sem cartão, o Fly.io recusa o robô no "colocar no ar". Confere agora; sem resposta, segue.
      if (cartaoFly && (await cartaoFly(chave).catch(() => null)) === false) return { ok: true, semCartao: true }
      return { ok: true }
    },
    /** Só a pergunta "o Fly.io está ligado?" (para o "Colocar no ar" esperar quando a obra tem robô). */
    flyLigado: async () => Boolean(await lerFly()),

    /** Para a tela: cada conta ligada (perguntando à própria CLI) e com qual usuário. */
    async situacao() {
      const g = await rodarCom(gh(), ['auth', 'status', '--hostname', 'github.com'])
      const conta = /account\s+(\S+)/.exec(g.saida || '')
      const ghOk = g.codigo === 0
      const v = await rodarCom(vercel(), ['whoami'], { CI: '1', ...(chaveVercelCache ? { VERCEL_TOKEN: chaveVercelCache } : {}) })
      const linhaV = String(v.saida || '').split(/\r?\n/).map((l) => l.replace(/^>\s*/, '').trim()).filter(Boolean).pop() || null
      let chave = null
      try { chave = await cofre.ler(CHAVE_SUPABASE) } catch { /* cofre indisponível = não ligado */ }
      // Eduardo (03/12/2026): chave com formato certo mas RECUSADA pelo Supabase (vencida ou apagada no site) contava como ligada;
      // a obra "religava" e parava de novo, em laço. Agora o próprio Supabase diz se a chave vale (conferência guardada por 5 min).
      // Sem internet não é recusa: continua valendo o que estava.
      let recusada = false
      if (!chaveSupabaseValida(chave)) chave = null
      else if (apiSupabase) {
        const agora = Date.now()
        if (!conferida || conferida.chave !== chave || agora - conferida.em > 5 * 60_000) {
          try { await apiSupabase('GET', '/v1/projects', null, chave); conferida = { chave, em: agora, ok: true } } catch (e) {
            const m = String((e && e.message) || '')
            conferida = m === 'supabase-401' || m === 'supabase-403' ? { chave, em: agora, ok: false } : null
          }
        }
        if (conferida && conferida.chave === chave && conferida.ok === false) recusada = true
      }
      if (recusada) { chave = null; chaveCache = null; if (estados.supabase === 'ligado') delete estados.supabase }
      else if (chave) chaveCache = chave // a tela diz "Ligado": a linha também passa a receber a chave
      if (ghOk) estados.github = 'ligado'
      if (v.codigo === 0) estados.hosp = 'ligado'
      const fly = await lerFly()
      if (fly) estados.fly = 'ligado'
      return {
        github: { ligado: ghOk, usuario: ghOk && conta ? conta[1] : null },
        hosp: { ligado: v.codigo === 0, usuario: v.codigo === 0 ? linhaV : null },
        supabase: { ligado: !!chave, usuario: null, ...(recusada ? { recusada: true } : {}) },
        fly: { ligado: !!fly, usuario: null, ...(flyRecusada ? { recusada: true } : {}) },
      }
    },

    /** "Colocar no ar" (no-ar.cjs): roda a CLI da Vercel ou do Supabase do cliente na pasta da obra. Segredo só por `env`/`entrada`. */
    async rodarFerramenta(nome, args, { cwd, env: extra = {}, entrada = null, timeoutMs = 120_000 } = {}) {
      if (nome !== 'vercel' && nome !== 'supabase' && nome !== 'eas' && nome !== 'fly') return { codigo: 1, saida: '' }
      if (!Array.isArray(args) || !args.every((a) => typeof a === 'string')) return { codigo: 1, saida: '' }
      if (nome === 'fly') {
        const token = await lerFly()
        if (!token) return { codigo: 1, saida: 'fly-desligado' }
        return rodarCom({ cmd: binFly, pre: [], env: {} }, args, { ...extra, FLY_API_TOKEN: token, FLY_NO_UPDATE_CHECK: '1' }, timeoutMs, { cwd, entrada })
      }
      const f = nome === 'vercel' ? vercel() : nome === 'eas' ? easCli() : supabase()
      return rodarCom(f, args, nome === 'vercel' ? { CI: '1', ...(chaveVercelCache ? { VERCEL_TOKEN: chaveVercelCache } : {}), ...extra } : extra, timeoutMs, { cwd, entrada })
    },

    /**
     * Igual a rodarFerramenta, mas quando a saída mostra internet ou serviço instável (não erro do sistema), tenta de novo sozinho
     * (até 3 vezes, 10 s entre elas). Para a página de vendas, o domínio e as lojas (27/11/2026).
     */
    async rodarFerramentaTentando(nome, args, opcoes = {}, { esperar = (ms) => new Promise((r) => setTimeout(r, ms)), esperaMs = 10_000 } = {}) {
      for (let i = 0; ; i++) {
        const r = await self.rodarFerramenta(nome, args, opcoes)
        const saida = String(r.saida || '')
        if (r.codigo === 0 || i >= 2 || RE_BUILD.test(saida) || !RE_INSTAVEL.test(saida)) return r
        await esperar(esperaMs)
      }
    },

    /** Ambiente extra da linha de produção: ferramentas no PATH e a chave do Supabase (só se existir). */
    envDaLinha(pathAtual = env.PATH || env.Path || '') {
      // O `vercel` da linha passa pelo guarda do Atlas (publicacoes.cjs): só a main publica, a mesma versão não sai duas vezes e
      // perto do limite de 100 por 24 h a linha para de publicar. Sem o guarda montado, a linha segue com a CLI direto.
      const guarda = montarGuardaUmaVez()
      const out = { PATH: [guarda, binFerr, pathAtual].filter(Boolean).join(path.delimiter) }
      if (chaveCache) out.SUPABASE_ACCESS_TOKEN = chaveCache
      if (chaveFlyCache) out.FLY_API_TOKEN = chaveFlyCache
      if (chaveVercelCache) out.VERCEL_TOKEN = chaveVercelCache
      return out
    },
    /** A chave do Supabase em uso (só para o processo principal ler o servidor da obra; nunca vai ao Claude). */
    chaveSupabase: () => chaveCache,
    /** Relê a chave do cofre (ao abrir o app). */
    recarregar,

    encerrar() { for (const c of Object.keys(logins)) self.cancelar(c) },
  }
  return self
}

module.exports = { RE_INSTAVEL, RE_BUILD, rodarProcesso, comandoGh, criarContasCli, codigoEEndereco, chaveSupabaseValida, CHAVE_SUPABASE, CHAVE_FLY, CHAVE_VERCEL, chaveVercelValida, FLYCTL, chaveFlyValida, lerChaveFly, arquivoFlyctl, baixarArquivo }
