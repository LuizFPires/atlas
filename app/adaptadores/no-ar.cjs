// Colocar no ar com um clique (M56; telas prototipo/caminho-novo/PB1Publicar… PB5NoAr, aprovadas pelo Luiz em 25/11/2026).
// O cliente aperta "Colocar no ar" e o Atlas faz sozinho, nas contas DO CLIENTE já ligadas no começo da obra (contas-cli.cjs):
//   1. vistoria   — o Claude, SÓ LEITOR (disparo.perguntar), confere segredos, RLS, privacidade e build; reprovado => para e mostra
//                   os pontos (tela PB4). "Corrigir e continuar" manda os pontos pela linha da obra (posobra.executar) e recomeça.
//   2. banco      — Supabase do cliente: cria o projeto em São Paulo (sa-east-1) pela API oficial (api.supabase.com, token do cofre),
//                   senha do banco gerada aqui e guardada SÓ no cofre (nunca em arquivo, log ou linha de comando: vai pelo ambiente),
//                   espera ficar pronto, aplica as migrations pela API de gestão (HTTPS, sem conexão direta ao Postgres) e publica as funções. Obra sem supabase/ = pula.
//   3. publicar   — Vercel do cliente: cria o projeto com o nome escolhido, grava as variáveis do Supabase (valor pela entrada
//                   padrão, nunca na linha de comando) e publica em produção. Endereço: https://<nome>.vercel.app
//   4. github     — a Vercel NÃO publica sozinha a cada push: mudança do pós-obra só vai ao ar no "Colocar no ar" (aprovar antes).
//   5. teste      — abre o endereço de verdade e confere que o sistema responde.
//   6. celular    — o endereço vira QR e mensagem de WhatsApp na tela (o QR é feito no app, sem serviço de fora).
// O registro <obra>\.atlas\no-ar.json guarda SÓ o que não é segredo (nome, ref do projeto, endereço, data) para religar sem recriar.
// O Atlas não paga, não cria conta, não digita senha do cliente. Nada destrutivo: banco novo e vazio; projeto existente é reaproveitado.
//
// COMO TESTAR: `node --test app/adaptadores/no-ar.teste.cjs` (sem rede, sem CLI). No Windows/Mac com as contas ligadas: obra a 100% →
// "Colocar no ar" → os 6 passos andam sozinhos e o endereço abre no celular.
'use strict'
const { garantirOrganizacao } = require('./supabase-organizacao.cjs')
const fs = require('node:fs')
const path = require('node:path')
const crypto = require('node:crypto')
const { caminhoSeguro } = require('../seguro.cjs')
const { pastaAtlas, pastaDaObra, gravarAtomico, lerJson } = require('./obra-fs.cjs')
const { extrairJson, umaLinha } = require('./projeto-comum.cjs')

// 'robo' (Luiz, 29/11/2026): o funcionário dos fundos no Fly.io, só na obra que tem fly.toml (senão, pulado).
const PASSOS = ['vistoria', 'banco', 'publicar', 'robo', 'github', 'teste', 'acesso', 'celular']
const PASTAS_ROBO = ['robo', 'worker', 'fundos', '.']
/** Pasta do robô da obra (a que tem fly.toml: robo/, worker/, fundos/ ou a raiz); null = a obra não tem robô. */
function ondeRobo(cwd) {
  for (const p of PASTAS_ROBO) { const dir = p === '.' ? cwd : path.join(cwd, p); if (fs.existsSync(path.join(dir, 'fly.toml'))) return dir }
  return null
}
/** A senha interna entre o robô e as funções do servidor (28/12/2026, FIO: o robô subiu sem a ROTINA_TOKEN, desligou sozinho e nenhum
 *  boletim saiu). Só os nomes desta família, e só quando os DOIS lados usam: chave de serviço do cliente (Anthropic, Z-API…) nunca entra
 *  aqui, porque o Atlas cria uma nova e gravaria por cima. Os avisos no celular têm a deles. */
const RE_SENHA_INTERNA = /\b(?!AVISOS_)(?:[A-Z0-9]+_)*(?:ROTINAS?|ROBO|CRON|RELOGIO|AGENDADOR|INTERN[AO])(?:_[A-Z0-9]+)*_(?:TOKEN|SEGREDO|SECRET|SENHA|CHAVE|KEY)\b/g
function senhasInternas(cwd) {
  const nomes = (dir) => {
    const achados = new Set()
    const andar = (d, nivel) => {
      let itens = []
      try { itens = fs.readdirSync(d, { withFileTypes: true }) } catch { return }
      for (const i of itens) {
        const p = path.join(d, i.name)
        if (i.isDirectory()) { if (nivel < 6 && !/^(node_modules|dist|\.git)$/.test(i.name)) andar(p, nivel + 1) }
        else if (i.isFile() && /\.[cm]?[jt]s$/.test(i.name) && !/\.(test|teste|spec)\./.test(i.name)) {
          try { if (fs.statSync(p).size < 1_000_000) for (const n of fs.readFileSync(p, 'utf8').match(RE_SENHA_INTERNA) || []) achados.add(n) } catch { /* arquivo ilegível: fica de fora */ }
        }
      }
    }
    andar(dir, 0)
    return achados
  }
  const robo = ondeRobo(cwd)
  if (!robo) return []
  const funcoes = nomes(path.join(cwd, 'supabase', 'functions'))
  return [...nomes(robo)].filter((n) => funcoes.has(n)).sort().slice(0, 5)
}
/** O robô ficou de pé? true = ligado; false = parou ou caiu sozinho; null = o Fly.io não disse (não assusta à toa). */
const maquinasDoRobo = (saida) => { try { const t = String(saida || ''); const l = JSON.parse(t.slice(t.indexOf('['))); return Array.isArray(l) ? l : [] } catch { return [] } }
function roboDePe(saida) {
  const l = maquinasDoRobo(saida)
  if (!l.length) return null
  // Os eventos vêm do mais novo para o mais velho: queda de antes da última troca de versão é do robô antigo.
  const desta = (m) => { const v = Array.isArray(m.events) ? m.events : []; const i = v.findIndex((x) => x && (x.type === 'update' || x.type === 'launch')); return i < 0 ? v : v.slice(0, i) }
  const caiu = (m) => desta(m).slice(0, 3).some((v) => { const x = v && v.type === 'exit' && v.request && v.request.exit_event; return Boolean(x) && x.requested_stop !== true && Number(x.exit_code) > 0 })
  return l.some((m) => m && m.state === 'started' && !caiu(m))
}
/** O nome do app no fly.toml (só nome válido no Fly.io); null = sem nome ou estranho. */
function appDoRobo(toml) {
  const m = /^\s*app\s*=\s*["']([^"']*)["']/m.exec(String(toml || ''))
  return m && /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/.test(m[1]) ? m[1] : null
}
// Erro no código do robô (a linha corrige) x conta ou Fly.io fora.
const RE_BUILD_FLY = /error building|failed to build|SyntaxError|Module not found|Cannot find module|npm ERR!|exited with code|Dockerfile/i
const NOME = /^[a-z0-9]([a-z0-9-]{1,46}[a-z0-9])$/
const CHAVE_SUPABASE = 'contas/supabase'
const chaveSenha = (pasta) => `no-ar/${crypto.createHash('sha256').update(String(pasta)).digest('hex').slice(0, 16)}/banco`

const nomeValido = (n) => typeof n === 'string' && NOME.test(n) && !n.includes('--')

/** "Ponto da Ampla" -> "pontodaampla" (o mesmo jeito do slugDaObra do front, com hífen permitido). */
function nomeDaObra(texto) {
  const s = String(texto || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').replace(/-{2,}/g, '-')
  return s.slice(0, 40).replace(/-+$/, '') || 'meu-sistema'
}

/** Nomes para sugerir quando o escolhido não está livre. */
function candidatos(base, extra = '') {
  const b = nomeDaObra(base)
  const e = extra ? nomeDaObra(extra) : ''
  const lista = [b, e && `${b}${e}`, e && `${b}-${e}`, e && `${e}-${b}`, `${b}-app`, `meu-${b}`, `${b}-sistema`]
  return [...new Set(lista.filter((n) => n && nomeValido(n)))]
}

/** Nomes das variáveis do Supabase que o app lê (do .env.example da obra). Só nomes: nunca valores. */
function variaveisSupabase(textoEnvExample) {
  const nomes = String(textoEnvExample || '').split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith('#')).map((l) => l.split('=')[0].trim()).filter((n) => /^[A-Z][A-Z0-9_]{0,80}$/.test(n))
  const url = nomes.filter((n) => /SUPABASE_URL$/.test(n))
  const chave = nomes.filter((n) => /SUPABASE_(ANON|PUBLISHABLE)(_KEY)?$/.test(n))
  // Chave secreta (Eduardo, 01/12/2026): só nome EXATO de servidor; com VITE_/NEXT_PUBLIC_ ela iria para o navegador, então nunca.
  const secreta = nomes.filter((n) => /^SUPABASE_(SERVICE_ROLE|SECRET)(_KEY)?$/.test(n))
  return { url, chave, secreta }
}

/** A chave pública (anon/publishable) da resposta de /v1/projects/<ref>/api-keys. Nunca a secreta. */
function chavePublica(lista) {
  if (!Array.isArray(lista)) return null
  const ok = (k) => k && typeof k.api_key === 'string' && k.api_key.length > 20
  const pub = lista.find((k) => ok(k) && k.type === 'publishable') || lista.find((k) => ok(k) && k.name === 'anon')
  return pub ? pub.api_key : null
}

/** O que o Claude respondeu na vistoria -> {laudo, achados[]} limpo. Resposta estranha = reprovado (fail-closed). */
function laudoDoTexto(texto) {
  let j = null
  try { j = extrairJson(texto) } catch { j = null }
  if (!j || typeof j !== 'object') return { laudo: 'reprovado', achados: ['Não consegui ler o resultado da vistoria. O Atlas vai conferir de novo.'] }
  const laudo = ['aprovado', 'aprovado-com-ressalvas', 'reprovado'].includes(j.laudo) ? j.laudo : 'reprovado'
  const achados = (Array.isArray(j.bloqueia) ? j.bloqueia : []).slice(0, 6).map((s) => umaLinha(s, 240)).filter(Boolean)
  if (laudo === 'reprovado' && achados.length === 0) achados.push('A vistoria não aprovou, mas não disse o motivo. O Atlas vai conferir de novo.')
  const titulo = laudo === 'reprovado' && typeof j.titulo === 'string' ? umaLinha(j.titulo, 60) : ''
  return { laudo, achados: laudo === 'reprovado' ? achados : [], ...(titulo ? { titulo } : {}) }
}

// Os pontos que a vistoria lê. UM LUGAR SÓ (05/12/2026): o agente vistoriador do kit traz estas mesmas frases (kit-estrutura.test.ts
// confere), para toda melhoria valer na vistoria do app e na de quem usa o kit direto.
const ITENS_DA_VISTORIA = [
  'Quem pode o quê: toda função do servidor (supabase/functions, rotas de API) e toda consulta confere quem está logado e de quem é o dado? Trocando o id ou o número no endereço ou no pedido, uma pessoa consegue ver ou mudar o dado de outra? O que é só do dono é conferido no servidor, não só escondido na tela?',
  'Banco: toda tabela com dados de pessoas em supabase/migrations tem RLS ligado e regras que olham de quem é o dado. Leia docs/seguranca.json: cada tabela ou pasta declarada pública faz sentido ser pública e o motivo é verdadeiro? Dado de pessoa (nome, e-mail, telefone, CPF, endereço) declarado público é ponto que impede.',
  'Injeção: SQL montado com texto que veio do usuário; texto do usuário colocado na página como HTML (dangerouslySetInnerHTML, innerHTML, eval); redirecionamento para endereço vindo do usuário.',
  'Segredos: service_role ou chave de pagamento usada em código que roda no navegador ou no celular; segredo em log ou em mensagem de erro.',
  'Dinheiro e entrada de fora: aviso de pagamento (webhook) com a assinatura conferida; valor e situação decididos no servidor; envio de arquivo com tipo e tamanho conferidos; formulário público e código de acesso com limite de tentativas.',
  'Existe página de privacidade (LGPD) se o app tem cadastro; existe jeito de apagar a conta.',
  'O .env.example lista todas as variáveis que o app lê.',
]
const PEDIDO_VISTORIA = [
  'Você é o vistoriador (habite-se). Esta obra vai para a internet agora. Só LEIA: não altere nada.',
  'O Atlas já conferiu por máquina se há chave secreta nos arquivos e vai conferir as trancas das tabelas no banco de verdade. Você olha o sistema INTEIRO atrás do que só lendo se descobre. Aponte só o que impede abrir ao público:',
  ...ITENS_DA_VISTORIA.map((t, i) => `${i + 1}. ${t}`),
  'Explique cada problema em uma frase em português simples, para quem não programa (ex.: "Um funcionário conseguia ver o ponto de outro funcionário."), e diga o arquivo.',
  'Responda SOMENTE com JSON: {"laudo":"aprovado|aprovado-com-ressalvas|reprovado","titulo":"se reprovou, o conserto em até 45 letras, sem ponto final (ex.: Corrigir a página de privacidade)","bloqueia":["frase simples"]}',
].join('\n')

/**
 * deps:
 *  raiz, cofre
 *  vercel(args, {cwd, entrada?, timeoutMs?}) -> {codigo, saida}      (CLI do cliente, contas-cli.rodarFerramenta)
 *  supabase(args, {cwd, env?, timeoutMs?}) -> {codigo, saida}
 *  git(args, {cwd}) -> {codigo, saida}
 *  apiSupabase(metodo, caminho, corpo|null, token) -> json            (só api.supabase.com)
 *  sondar(url) -> {status, cabecalhos, corpo}                         (só https://<nome>.vercel.app)
 *  lerDeFora(ref, chave pública, tabela) -> {status, linhas}          (tentativa de leitura SEM login, só <ref>.supabase.co/rest/v1)
 *  perguntar(pasta, pedido) -> texto                                  (disparo só leitor)
 *  corrigir(pasta, achados[], titulo?) -> void                                 (posobra pela linha da obra)
 *  linhaRodando(pasta) -> boolean                                     (a correção ainda está na linha?)
 *  esperar(ms), agora(), gerarSenha()
 */
// Saída da CLI ao publicar funções: falta de permissão e instabilidade (internet, Supabase fora) NÃO são defeito da obra.
const RE_SEM_PERMISSAO = /\b(401|403)\b|unauthori[sz]ed|forbidden|invalid access token/i
const { RE_INSTAVEL, RE_BUILD } = require('./contas-cli.cjs')
const { obraTemAvisos } = require('./avisos.cjs')
const { obraTemPagamento } = require('./pagamento-obra.cjs')
const seguranca = require('./seguranca-auto.cjs')
// A Vercel (plano grátis) recusa publicar quando não reconhece quem assinou a última mudança no GitHub (as mudanças da obra
// saem assinadas pelo Atlas). Guilherme, 27/11/2026: "Deploy bloqueado".
const { RE_BLOQUEADO } = require('./publicacoes.cjs') // o mesmo filtro da linha (publicacoes.cjs)
const UUID = /^[0-9a-f-]{36}$/
// Acima disto o Atlas AVISA que o sistema abre devagar (não segura a publicação): 4 s para abrir ou 2 MB baixados.
const LENTO_MS = 4000
const PESADO_KB = 2000
const { testeDoVizinho, CONSULTA_COLUNAS } = require('./teste-vizinho.cjs')
const EMAIL = /^[^\s@<>()",;:]{1,64}@[a-z0-9.-]{1,180}\.[a-z]{2,24}$/i
/** A chave secreta do banco (só em memória, para criar a conta do dono): a nova ('secret') ou a antiga ('service_role'). */
function chaveSecreta(lista) {
  if (!Array.isArray(lista)) return null
  const ok = (k) => k && typeof k.api_key === 'string' && k.api_key.length > 20 && !/[*•]/.test(k.api_key)
  const k = lista.find((x) => ok(x) && x.type === 'secret') || lista.find((x) => ok(x) && x.name === 'service_role')
  return k ? k.api_key : null
}
/** O sistema tem entrada com senha (Supabase Auth)? Procura no código (sem node_modules/.git), no máximo 4000 arquivos. */
function usaLogin(cwd) {
  return achaNoCodigo(cwd, /\.auth\.(signInWithPassword|signInWithOtp|signUp|resetPasswordForEmail|getUser|getSession)\b/)
}
/** Como a pessoa entra por e-mail (Guilherme, 07/12/2026: "o link já nasce expirado"): 'codigo' (o app confere o código de 6
 *  números, verifyOtp), 'link' (pede e-mail ao Supabase sem conferir código: o e-mail leva um link, que antivírus de e-mail gasta
 *  e que não abre em outro aparelho) ou null (sem entrada por e-mail). */
function jeitoDoLogin(cwd) {
  if (achaNoCodigo(cwd, /\.auth\.verifyOtp\s*\(/)) return 'codigo'
  if (achaNoCodigo(cwd, /\.auth\.(signInWithOtp|resetPasswordForEmail)\b/)) return 'link'
  return null
}
/** Os e-mails do Supabase do cliente só com o código de 6 números (sem link nenhum), vale 10 minutos. Para sistemas que
 *  conferem o código (jeitoDoLogin = 'codigo'); num sistema de link, trocar isso quebraria a entrada. */
function emailsDeCodigo(nome) {
  const n = String(nome || 'o sistema').replace(/[<>&"']/g, '').slice(0, 60) || 'o sistema'
  const corpo = (titulo, uso) => `<div style="font-family:Arial,sans-serif;max-width:480px;margin:0 auto;color:#10131a"><h2 style="margin:0 0 16px">${titulo}</h2><p style="font-size:40px;font-weight:800;letter-spacing:8px;background:#eef2f8;border-radius:12px;padding:18px;text-align:center;margin:0 0 16px">{{ .Token }}</p><p style="color:#5b6472">${uso} em ${n}. Ele vale por 10 minutos e só funciona uma vez.</p><p style="color:#5b6472">Não pediu? Pode ignorar este e-mail: ninguém entra sem o código.</p></div>`
  return {
    mailer_otp_exp: 600,
    mailer_otp_length: 6,
    mailer_subjects_magic_link: `Seu código para entrar: {{ .Token }}`,
    mailer_templates_magic_link_content: corpo('Seu código para entrar', 'Digite esse código na tela de entrada'),
    mailer_subjects_recovery: `Seu código para criar a senha nova: {{ .Token }}`,
    mailer_templates_recovery_content: corpo('Seu código para criar a senha nova', 'Digite esse código na tela de senha nova'),
    mailer_subjects_confirmation: `Seu código para confirmar o cadastro: {{ .Token }}`,
    mailer_templates_confirmation_content: corpo('Seu código para confirmar o cadastro', 'Digite esse código para terminar o cadastro'),
    mailer_subjects_email_change: `Seu código para trocar o e-mail: {{ .Token }}`,
    mailer_templates_email_change_content: corpo('Seu código para trocar o e-mail', 'Digite esse código para confirmar o e-mail novo'),
  }
}
function achaNoCodigo(cwd, RE) {
  const pilha = [cwd]
  let n = 0
  while (pilha.length && n < 4000) {
    const d = pilha.pop()
    let itens = []
    try { itens = fs.readdirSync(d, { withFileTypes: true }) } catch { continue }
    for (const it of itens) {
      if (it.name.startsWith('.') || it.name === 'node_modules' || it.name === 'dist' || it.name === 'build' || it.name === 'supabase') continue
      const c = path.join(d, it.name)
      if (it.isDirectory()) { pilha.push(c); continue }
      if (!/\.(t|j)sx?$|\.vue$|\.svelte$/.test(it.name)) continue
      n++
      try { if (fs.statSync(c).size < 400_000 && RE.test(fs.readFileSync(c, 'utf8'))) return true } catch { /* segue */ }
    }
  }
  return false
}
/** As linhas que explicam o erro (ERROR, statement, hint), sem endereço de conexão, senha, chave ou token; no máximo 600 letras. */
function resumoDoErro(saida) {
  const limpas = String(saida)
    .replace(/postgres(ql)?:\/\/\S+/gi, '[conexão]')
    .replace(/\b(sbp_|sb_secret_|eyJ)[A-Za-z0-9._-]{10,}/g, '[chave]')
    .replace(/(password|senha|pass)\s*[=:]\s*\S+/gi, '$1=[oculta]')
    .split(/\r?\n/).map((l) => l.trim()).filter(Boolean)
  const importantes = limpas.filter((l) => /error|erro|statement|hint|detail|failed|falhou/i.test(l))
  return (importantes.length ? importantes : limpas.slice(-4)).join(' · ').slice(0, 600)
}

function criarNoAr({ raiz, cofre, vercel, supabase, avisos = null, servicos = null, pagamento = null, fly = null, flyLigado = async () => false, git, apiSupabase, authSupabase = null, conferirDono = null, emailDoDono = async () => null, emailDoSistema = async () => null, sondar, lerDeFora = null, vizinho = null, medirVelocidade = null, perguntar, corrigir, linhaRodando = () => false, puxarMain = null, ocupada = () => false, esperar = (ms) => new Promise((r) => setTimeout(r, ms)), agora = () => new Date(), gerarSenha = () => crypto.randomBytes(24).toString('base64url'), esperaBancoMs = 10_000, tentativasBanco = 120, esperaCotaMs = 10 * 60_000, esperasCota = 7 * 24 * 6, registrarObra = null, apiAtlas = null, aoPublicar = null , corrigirSozinho = false, antesDeCorrigir = null, correcaoNaFila = () => false, aplicarCorrecao = null, aoFicarNoAr = null, aoParar = null, aoComecar = null, nuvem = null, nuvemEsperaMs = 5_000, nuvemNaoComecouMs = 15 * 60_000, nuvemDesisteMs = 5 * 60_000 }) {
  const jobs = new Map() // pasta -> estado vivo

  const arquivoRegistro = (pasta) => caminhoSeguro(raiz, String(pasta), '.atlas', 'no-ar.json')
  const lerRegistro = (pasta) => {
    let j = null
    try { j = lerJson(arquivoRegistro(pasta)) } catch { j = null }
    if (!j || typeof j !== 'object') return {}
    const out = {}
    if (nomeValido(j.nome)) out.nome = j.nome
    if (typeof j.ref === 'string' && /^[a-z0-9]{10,40}$/.test(j.ref)) out.ref = j.ref
    if (typeof j.endereco === 'string' && /^https:\/\/[a-z0-9-]+\.vercel\.app$/.test(j.endereco)) out.endereco = j.endereco
    if (typeof j.quando === 'string') out.quando = j.quando.slice(0, 40)
    if (j.testado === true) out.testado = true
    if (j.quebrado === true) out.quebrado = true
    if (typeof j.commit === 'string' && /^[0-9a-f]{40}$/.test(j.commit)) out.commit = j.commit
    if (j.robo && typeof j.robo.app === 'string' && appDoRobo(`app = "${j.robo.app}"`)) out.robo = { app: j.robo.app }
    if (j.email && typeof j.email.dominio === 'string' && /^[a-z0-9.-]{4,190}$/.test(j.email.dominio)) out.email = { dominio: j.email.dominio }
    if (j.acesso && typeof j.acesso.email === 'string' && EMAIL.test(j.acesso.email)) {
      out.acesso = { email: j.acesso.email, novo: j.acesso.novo === true, senha: j.acesso.senha === true }
      if (typeof j.acesso.id === 'string' && UUID.test(j.acesso.id)) out.acesso.id = j.acesso.id
    }
    return out
  }
  const gravarRegistro = (pasta, r) => { pastaAtlas(raiz, String(pasta)); gravarAtomico(arquivoRegistro(pasta), JSON.stringify({ versao: 1, ...r }) + '\n') }
  const cwdDe = (pasta) => pastaDaObra(raiz, String(pasta))
  /** A versão (commit) da obra agora; null sem git ou com erro. */
  const versaoAtual = async (cwd) => {
    try { const r = await git(['rev-parse', 'HEAD'], { cwd }); const s = String(r.saida || '').trim(); return r.codigo === 0 && /^[0-9a-f]{40}$/.test(s) ? s : null } catch { return null }
  }
  /** Guilherme (03/12/2026): a linha faz o merge no GitHub e a main daqui fica para trás; antes de publicar, traz a main do GitHub.
   *  Só avança (--ff-only): nada daqui é apagado. Sem internet, publica o que tem aqui e diz. Sabendo que a do GitHub é mais nova e
   *  não conseguindo trazer ('velha'), não publica: subir a antiga dizendo "versão nova" é pior do que parar. */
  async function atualizarDoGitHub(cwd, pasta) {
    try {
      const r = await git(['rev-parse', '--abbrev-ref', 'HEAD'], { cwd })
      const ramo = String(r.saida || '').trim()
      if (r.codigo !== 0 || !['main', 'master'].includes(ramo)) return 'fora-da-main'
      // FIO (02/01/2027, 11h49): a busca falhou por um instante (outra busca do próprio Atlas segurava o git), a versão nova já estava
      // neste computador e mesmo assim a de dois dias antes foi para o ar. Tenta duas vezes e junta o que já chegou de qualquer jeito.
      const buscar = async () => { try { return (await git(['fetch', 'origin', ramo], { cwd, timeoutMs: 60_000 })).codigo === 0 } catch { return false } }
      let buscou = await buscar()
      if (!buscou) { await esperar(3_000); buscou = await buscar() }
      const emDia = async () => { const d = await git(['merge-base', '--is-ancestor', `origin/${ramo}`, 'HEAD'], { cwd }); return d.codigo === 0 || d.codigo > 1 } // 1 = a do GitHub tem algo que falta aqui; outro código = não deu para saber
      const juntar = async () => { try { await git(['merge', '--ff-only', `origin/${ramo}`], { cwd, timeoutMs: 60_000 }) } catch { /* confere abaixo */ } return emDia() }
      let certo = await juntar()
      if (!certo) { await esperar(3_000); certo = await juntar() }
      // O caminho cuidadoso da obra: tira trava velha do git e guarda de lado o que só existe aqui (nada se perde).
      if (!certo && puxarMain && !linhaRodando(pasta)) { try { await puxarMain(cwd) } catch { /* confere abaixo */ } certo = await emDia() }
      if (!certo) return 'velha'
      return buscou ? 'ok' : 'sem-github'
    } catch { return 'sem-github' /* segue com a versão daqui */ }
  }
  const buscouEm = new Map()
  async function versaoDoGitHub(cwd) {
    try {
      const r = await git(['rev-parse', '--abbrev-ref', 'HEAD'], { cwd })
      const ramo = String(r.saida || '').trim()
      if (r.codigo !== 0 || !['main', 'master'].includes(ramo)) return null
      if (!buscouEm.has(cwd) || ms() - buscouEm.get(cwd) > 5 * 60_000) { buscouEm.set(cwd, ms()); await git(['fetch', 'origin', ramo], { cwd, timeoutMs: 30_000 }) }
      const o = await git(['rev-parse', `origin/${ramo}`], { cwd })
      const s = String(o.saida || '').trim()
      return o.codigo === 0 && /^[0-9a-f]{40}$/.test(s) ? s : null
    } catch { return null }
  }
  // O .git da obra fica FORA da pasta enviada à Vercel só durante a publicação de novo (bloqueio pelo autor).
  const pausaGit = (cwd) => path.join(path.dirname(cwd), `.atlas-git-pausa-${path.basename(cwd)}`)
  const SEM_GIT = (cwd) => ({ GIT_DIR: path.join(pausaGit(cwd), 'nao-existe'), GIT_CEILING_DIRECTORIES: path.dirname(cwd) })
  function tirarGit(cwd) {
    const git = path.join(cwd, '.git')
    try { if (!fs.existsSync(git) || fs.existsSync(pausaGit(cwd))) return false; fs.renameSync(git, pausaGit(cwd)); return true } catch { return false }
  }
  function restaurarGit(cwd) {
    const git = path.join(cwd, '.git')
    try { if (fs.existsSync(pausaGit(cwd)) && !fs.existsSync(git)) fs.renameSync(pausaGit(cwd), git) } catch { /* tenta na próxima */ }
  }

  /** Os links de senha e confirmação do Supabase apontam para localhost:3000 num projeto novo (Guilherme, 28/11/2026: "não
   *  funcionou o reset de senha"). Aponta para o endereço do sistema, sem trocar um endereço que o cliente já configurou. */
  /** O sistema confere código? Então os e-mails do Supabase dele levam só o código (o nome do sistema entra no texto). */
  /** LOCAPONTO do Guilherme (14/12/2026): o registro local pode não saber a ref (obra publicada pela nuvem do GitHub, registro
   *  perdido). Antes de criar banco novo, procura NA CONTA o banco que já é desta obra: pelo endereço que o código da obra usa
   *  (supabase/.temp/project-ref ou a URL *.supabase.co dos .env locais; só a URL é lida) ou pelo nome do endereço no registro.
   *  Só vale banco que está na conta e ativo, e só quando há um único candidato. Achou: grava a ref (não pergunta de novo). */
  async function bancoJaDaObra(pasta, token) {
    const cwd = cwdDe(pasta)
    const refs = new Set()
    try { const r = fs.readFileSync(path.join(cwd, 'supabase', '.temp', 'project-ref'), 'utf8').trim(); if (/^[a-z0-9]{10,40}$/.test(r)) refs.add(r) } catch { /* sem link do CLI */ }
    for (const f of ['.env', '.env.local', '.env.production', '.env.production.local']) {
      let txt = ''
      try { txt = fs.readFileSync(path.join(cwd, f), 'utf8').slice(0, 200_000) } catch { continue }
      for (const m of txt.matchAll(/https:\/\/([a-z0-9]{10,40})\.supabase\.co\b/g)) refs.add(m[1])
    }
    const reg = lerRegistro(pasta)
    let lista = null
    try { lista = await apiSupabase('GET', '/v1/projects', null, token) } catch { return null }
    if (!Array.isArray(lista)) return null
    const vivos = lista.filter((p) => p && typeof p.id === 'string' && /^[a-z0-9]{10,40}$/.test(p.id) && !/REMOVED|GOING_DOWN|FAILED/.test(String(p.status || '')))
    let achados = vivos.filter((p) => refs.has(p.id))
    if (!achados.length && reg.nome) achados = vivos.filter((p) => typeof p.name === 'string' && p.name.toLowerCase() === reg.nome)
    if (achados.length !== 1) return null
    const ref = achados[0].id
    gravarRegistro(pasta, { ...lerRegistro(pasta), ref })
    return ref
  }
  const codigoDe = (pasta, e) => { try { return jeitoDoLogin(cwdDe(pasta)) === 'codigo' ? { nome: (e && e.nome) || lerRegistro(pasta).nome || pasta } : null } catch { return null } }
  async function ajustarLinks(ref, token, endereco, codigo = null) {
    if (!ref || !token || typeof endereco !== 'string' || !/^https:\/\/[a-z0-9.-]+$/i.test(endereco)) return false
    try {
      const c = (await apiSupabase('GET', `/v1/projects/${ref}/config/auth`, null, token)) || {}
      const atual = typeof c.site_url === 'string' ? c.site_url : ''
      const lista = typeof c.uri_allow_list === 'string' && c.uri_allow_list ? c.uri_allow_list.split(',').map((x) => x.trim()).filter(Boolean) : []
      const novo = `${endereco}/**`
      const corpo = {}
      if (!atual || /localhost|127\.0\.0\.1/i.test(atual)) corpo.site_url = endereco
      if (!lista.includes(novo)) corpo.uri_allow_list = [...lista, novo].join(',')
      // Sistema que entra por código: os e-mails levam só o código (sem link que morre antes do clique).
      if (codigo) for (const [k, v] of Object.entries(emailsDeCodigo(codigo.nome))) if (c[k] !== v) corpo[k] = v
      if (!Object.keys(corpo).length) return true
      await apiSupabase('PATCH', `/v1/projects/${ref}/config/auth`, corpo, token)
      return true
    } catch { return false }
  }
  /** Luiz (27/12/2026): o servidor do sistema precisa saber o próprio endereço para montar links (WhatsApp, e-mail). O Atlas grava
   *  sozinho em toda publicação, com o domínio próprio do cliente quando houver. Não é segredo; ninguém digita nada. */
  async function gravarEndereco(pasta, e, endereco) {
    const ref = lerRegistro(pasta).ref
    if (!ref || !/^https:\/\/[a-z0-9.-]+$/i.test(String(endereco))) return
    try {
      const token = await cofre.ler(CHAVE_SUPABASE)
      if (!token) throw new Error('sem-token')
      let valor = endereco
      try {
        const c = await apiSupabase('GET', `/v1/projects/${ref}/config/auth`, null, token)
        const proprio = c && typeof c.site_url === 'string' ? c.site_url.trim().replace(/\/+$/, '') : ''
        if (/^https:\/\/[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(proprio)) valor = proprio
      } catch { /* sem a configuração, vale o endereço que acabou de publicar */ }
      await apiSupabase('POST', `/v1/projects/${ref}/secrets`, [{ name: 'ENDERECO_DO_SISTEMA', value: valor }], token)
    } catch {
      if (fs.existsSync(path.join(cwdDe(pasta), 'supabase', 'functions'))) e.avisos.push('Não consegui guardar o endereço do sistema no seu banco. O sistema está no ar, mas links mandados por mensagem podem não abrir. Publique de novo mais tarde.')
    }
  }
  /** Resend (28/11/2026): o envio de e-mail do login do sistema passa a sair pelo Resend do cliente, do domínio dele. A senha
   *  (chave só de envio) vai direto para o Supabase; no registro fica só o domínio. */
  async function ligarEmailNoBanco(pasta, ref, token, cfg, nome) {
    if (!ref || !token || !cfg || typeof cfg.senha !== 'string' || typeof cfg.dominio !== 'string') return false
    await apiSupabase('PATCH', `/v1/projects/${ref}/config/auth`, {
      external_email_enabled: true, smtp_admin_email: `nao-responda@${cfg.dominio}`, smtp_host: 'smtp.resend.com', smtp_port: '465',
      smtp_user: 'resend', smtp_pass: cfg.senha, smtp_sender_name: String(nome || 'Sistema').slice(0, 60),
    }, token)
    gravarRegistro(pasta, { ...lerRegistro(pasta), email: { dominio: cfg.dominio } })
    return true
  }
  async function ligarEmailSeHouver(pasta, ref, token, e) {
    let cfg = null
    try { cfg = await emailDoSistema() } catch { cfg = null }
    if (!cfg) return
    try { if (await ligarEmailNoBanco(pasta, ref, token, cfg, e.nome)) { e.email = { dominio: cfg.dominio }; contar(e, `E-mails do sistema saindo de nao-responda@${cfg.dominio}.`) } } catch { e.avisos.push('Não consegui ligar os e-mails do sistema pelo Resend agora. O Atlas tenta de novo na próxima publicação.') }
  }
  async function chaveSecretaDoBanco(ref) {
    let token = null
    try { token = await cofre.ler(CHAVE_SUPABASE) } catch { token = null }
    if (!token) return { token: null, secreta: null }
    try { return { token, secreta: chaveSecreta(await apiSupabase('GET', `/v1/projects/${ref}/api-keys?reveal=true`, null, token)) } } catch { return { token, secreta: null } }
  }
  async function acharIdDoDono(ref, email, secreta) {
    for (let pagina = 1; pagina <= 20; pagina++) {
      const r = await authSupabase(ref, 'GET', `/auth/v1/admin/users?page=${pagina}&per_page=200`, null, secreta)
      const lista = Array.isArray(r) ? r : (r && Array.isArray(r.users) ? r.users : [])
      const u = lista.find((x) => x && typeof x.email === 'string' && x.email.toLowerCase() === email)
      if (u && typeof u.id === 'string' && UUID.test(u.id)) return u.id
      if (lista.length < 200) break
    }
    return null
  }

  const PAPEIS_PADRAO = [{ id: 'dono', nome: 'Dono', descricao: 'vê e muda tudo', interno: true }, { id: 'equipe', nome: 'Funcionário', descricao: 'usa o dia a dia', interno: true }]
  function papeisDaObra(pasta) {
    let j = null
    try { j = JSON.parse(fs.readFileSync(path.join(cwdDe(pasta), 'docs', 'papeis.json'), 'utf8')) } catch { j = null }
    const lista = j && Array.isArray(j.papeis) ? j.papeis : []
    const ok = lista
      .filter((p) => p && typeof p.id === 'string' && /^[a-z][a-z0-9_-]{0,30}$/.test(p.id) && typeof p.nome === 'string' && p.nome.trim() && p.interno === true)
      .map((p) => ({ id: p.id, nome: p.nome.trim().slice(0, 40), descricao: typeof p.descricao === 'string' ? p.descricao.trim().slice(0, 80) : '' }))
    return ok.length ? ok : PAPEIS_PADRAO.map(({ interno, ...p }) => p) // eslint-disable-line no-unused-vars
  }
  async function acessoDoBanco(pasta) {
    cwdDe(pasta)
    const reg = lerRegistro(pasta)
    if (!reg.ref || !authSupabase) throw new Error('sem-publicacao')
    const { secreta } = await chaveSecretaDoBanco(reg.ref)
    if (!secreta) throw new Error('supabase-sem-chave')
    return { reg, secreta }
  }
  const PALAVRAS = ['ponte', 'azul', 'casa', 'sol', 'lua', 'rio', 'mar', 'vento', 'pedra', 'folha', 'trem', 'barco', 'nuvem', 'campo', 'verde', 'ouro', 'prata', 'cedro', 'ipe', 'onda', 'serra', 'praia', 'vila', 'porto', 'bola', 'gato', 'pato', 'leao', 'tigre', 'urso', 'lima', 'uva', 'coco', 'cafe', 'mel', 'pao', 'fogo', 'gelo', 'neve', 'areia', 'flor', 'jardim', 'torre', 'farol', 'ilha', 'lago', 'monte', 'trilha']
  /** Senha inicial fácil de ditar ("ponte-azul-farol-47"): ~26 bits, vale só até a pessoa trocar no primeiro acesso. */
  const senhaInicial = () => `${[0, 1, 2].map(() => PALAVRAS[crypto.randomInt(PALAVRAS.length)]).join('-')}-${String(crypto.randomInt(100)).padStart(2, '0')}`

  /** Primeiro acesso (Guilherme, 27/11/2026): o sistema só entra por convite e ninguém criava a conta do dono. O Atlas cria a
   *  conta com o e-mail da licença (confirmada, sem senha, papel "dono" no app_metadata, que só o servidor muda). A senha o
   *  dono cria em "Esqueci minha senha" na tela de entrada. O Atlas não define, não vê e não guarda senha. */
  /**
   * Depois de publicar: o Atlas entra no sistema NO AR como o dono (conta de teste, apagada no fim) e confere se ele chega ao
   * painel (conferir-dono.cjs; Guilherme, 04/12/2026). Trancado = erro 'dono-nao-entra', que a linha corrige. Não deu para
   * conferir (sem navegador, sem tela de entrada) nunca reprova.
   */
  async function passoDono(pasta, e, endereco) {
    if (!conferirDono) return 'pulado'
    const reg = lerRegistro(pasta)
    if (!reg.ref || !authSupabase || !usaLogin(cwdDe(pasta))) return 'pulado'
    let secreta = null
    let r = null
    try {
      ({ secreta } = await chaveSecretaDoBanco(reg.ref))
      if (!secreta) return 'pulado'
      sub(e, 'Conferindo se você consegue entrar no seu sistema', { costume: [15, 60] })
      r = await conferirDono({ ref: reg.ref, secreta, endereco, authSupabase })
    } catch { return 'nao-conferiu' } finally { secreta = null }
    if (r && r.resultado === 'trancado') throw Object.assign(new Error('dono-nao-entra'), { passo: 'acesso', detalhe: String(r.detalhe || '').slice(0, 300) })
    if (r && r.resultado === 'entrou') contar(e, 'O Atlas entrou no sistema como o dono e chegou ao painel.')
    return r ? r.resultado : 'nao-conferiu'
  }
  async function passoAcesso(pasta, e) {
    const reg = lerRegistro(pasta)
    if (!reg.ref || !authSupabase || !usaLogin(cwdDe(pasta))) return 'pulado'
    if (reg.acesso) {
      e.acesso = reg.acesso
      let t = null
      try { t = await cofre.ler(CHAVE_SUPABASE) } catch { t = null }
      await ajustarLinks(reg.ref, t, reg.endereco || e.endereco, codigoDe(pasta, e)) // obras publicadas antes de 28/11 também passam a ter os links certos
      await ligarEmailSeHouver(pasta, reg.ref, t, e)
      return 'feito'
    }
    let email = null
    try { email = await emailDoDono() } catch { email = null }
    if (typeof email !== 'string' || !EMAIL.test(email.trim())) { e.avisos.push('Não achei o seu e-mail para criar o seu acesso ao sistema. Crie pela tela de entrada ou peça ao Atlas em "Pedir mudança".'); return 'atencao' }
    email = email.trim().toLowerCase()
    sub(e, 'Criando o seu acesso de dono', { costume: [3, 20] })
    let token = null
    try { token = await cofre.ler(CHAVE_SUPABASE) } catch { token = null }
    let secreta = null
    try { secreta = token ? chaveSecreta(await apiSupabase('GET', `/v1/projects/${reg.ref}/api-keys?reveal=true`, null, token)) : null } catch { secreta = null }
    if (!secreta) { e.avisos.push('Não consegui criar o seu acesso ao sistema agora. Tente "Colocar no ar" de novo mais tarde.'); return 'atencao' }
    await ajustarLinks(reg.ref, token, reg.endereco || e.endereco, codigoDe(pasta, e))
    let novo = true
    let id = null
    try {
      const u = await authSupabase(reg.ref, 'POST', '/auth/v1/admin/users', { email, email_confirm: true, app_metadata: { papel: 'dono' } }, secreta)
      id = u && typeof u.id === 'string' && UUID.test(u.id) ? u.id : null
    } catch (err) {
      const txt = `${err && err.message} ${err && err.detalhe}`
      if (!/\b422\b|email_exists|already (been )?registered|already exists/i.test(txt)) { e.avisos.push('Não consegui criar o seu acesso ao sistema agora. Tente "Colocar no ar" de novo mais tarde.'); return 'atencao' }
      novo = false
    }
    secreta = null
    e.acesso = { email, novo, senha: false, ...(id ? { id } : {}) }
    gravarRegistro(pasta, { ...lerRegistro(pasta), acesso: e.acesso })
    contar(e, novo ? `Acesso de dono criado para ${email}.` : `${email} já tinha acesso ao sistema.`)
    await ligarEmailSeHouver(pasta, reg.ref, token, e)
    return 'feito'
  }

  const novoEstado = (nome) => ({ fase: 'rodando', nome, passos: Object.fromEntries(PASSOS.map((p) => [p, 'falta'])), achados: [], endereco: null, erro: null, avisos: [], acesso: null, email: null, esperandoCota: false, sub: null, duracoes: {}, diario: [], inicioPasso: null })
  const publico = (e) => e && ({ ...(e.nuvem ? { nuvem: true } : {}), ...(e.nuvem && e.nuvemComecou ? { nuvemComecou: true } : {}), ...(e.porQueNoComputador ? { porQueNoComputador: e.porQueNoComputador } : {}), ...(e.sozinho ? { sozinho: true } : {}), ...(e.conserto ? { conserto: e.conserto } : {}), fase: e.fase, nome: e.nome, passos: PASSOS.map((id) => ({ id, estado: e.passos[id] })), achados: [...e.achados], endereco: e.endereco, erro: e.erro, avisos: [...e.avisos], acesso: e.acesso ? { ...e.acesso } : null, email: e.email ? { ...e.email } : null, esperandoCota: e.esperandoCota === true, sub: e.sub ? { ...e.sub } : null, duracoes: { ...(e.duracoes || {}) }, diario: (e.diario || []).map((l) => ({ ...l })) })

  // Publicação em andamento marcada no disco (Luiz, 27/12/2026): se o Atlas fechar no meio, ela não morre calada.
  const RETOMA_ATE_MS = 2 * 60 * 60_000
  const arqMarca = (pasta) => path.join(cwdDe(pasta), '.atlas', 'publicando.json')
  const lerMarca = (pasta) => { try { const m = JSON.parse(fs.readFileSync(arqMarca(pasta), 'utf8')); return m && typeof m.nome === 'string' && Number.isFinite(Date.parse(m.em)) ? m : null } catch { return null } }
  const apagarMarca = (pasta) => { try { fs.rmSync(arqMarca(pasta), { force: true }) } catch { /* some na próxima */ } }
  /** Roda com a marca no disco. Terminou (certo ou errado), a marca sai: a tela já diz como acabou. */
  const comMarca = async (pasta, e, promessa) => {
    try { pastaAtlas(raiz, String(pasta)); gravarAtomico(arqMarca(pasta), JSON.stringify({ nome: e.nome, em: agora().toISOString(), commit: (await versaoDoGitHub(cwdDe(pasta))) || (await versaoAtual(cwdDe(pasta))), ...(e.nuvem ? { nuvem: true } : {}), ...(e.fora ? { escolhidas: true } : {}) })) } catch { /* sem a marca, só não retoma */ }
    try { return await promessa() } finally { apagarMarca(pasta) }
  }

  /** Tira da nuvem o pedido que ela ainda não pegou. true = saiu: só este computador publica. Na dúvida (ela pegou, sem rede), false. */
  async function retirarDaNuvem(pasta) {
    try { const r = await nuvem.desistir(pasta); return !!r && r.tirado === true } catch { return false }
  }

  /** O colocar no ar que está na nuvem: o computador só acompanha o andamento que ela conta (o mesmo do celular). */
  async function acompanharNuvem(pasta, e) {
    const inicio = agora().getTime()
    let desistirEm = inicio + nuvemDesisteMs // depois, uma tentativa por minuto
    for (;;) {
      let a = null
      try { a = await nuvem.andamento(pasta) } catch { a = null }
      const est = a && a.est && typeof a.est === 'object' ? a.est : null
      if (est && typeof est.fase === 'string') {
        e.nuvemComecou = true
        e.fase = est.fase
        for (const q of Array.isArray(est.passos) ? est.passos : []) if (q && Object.prototype.hasOwnProperty.call(e.passos, q.id) && typeof q.estado === 'string') e.passos[q.id] = q.estado
        e.achados = (Array.isArray(est.achados) ? est.achados : []).filter((x) => typeof x === 'string').slice(0, 8)
        e.endereco = typeof est.endereco === 'string' && /^https:\/\/[\w.-]+(\/.*)?$/.test(est.endereco) ? est.endereco : null
        e.erro = est.erro && typeof est.erro.motivo === 'string' ? { passo: String(est.erro.passo || 'vistoria'), motivo: est.erro.motivo } : null
        e.sub = null
        if (est.acesso && typeof est.acesso.email === 'string') e.acesso = { email: est.acesso.email, novo: est.acesso.novo === true, ...(est.acesso.senha ? { senha: true } : {}) }
        if (e.fase === 'noar' && e.endereco) gravarRegistro(pasta, { ...lerRegistro(pasta), nome: e.nome, endereco: e.endereco, testado: true, quebrado: false, quando: agora().toISOString(), fora: [], ...(e.commitNuvem ? { commit: e.commitNuvem } : {}), ...(e.acesso ? { acesso: e.acesso } : {}) })
        if (e.fase !== 'rodando') return
      } else if (a && a.fase === 'erro') {
        e.fase = 'erro'; e.erro = { passo: 'vistoria', motivo: 'nuvem-parou' }
        return
      } else if (!e.nuvemComecou && nuvem.desistir && agora().getTime() > desistirEm && (desistirEm = agora().getTime() + 60_000) && (await retirarDaNuvem(pasta))) {
        // Igor (27/12/2026): a nuvem não começou. O pedido saiu de lá (ela não publica mais) e este computador publica, sem clique.
        e.nuvem = false; delete e.commitNuvem
        e.porQueNoComputador = 'nuvem-nao-comecou'
        return rodar(pasta, e)
      } else if (agora().getTime() - inicio > nuvemNaoComecouMs) {
        e.fase = 'erro'; e.erro = { passo: 'vistoria', motivo: 'nuvem-nao-comecou' }
        return
      }
      await esperar(nuvemEsperaMs)
    }
  }


  // Acompanhamento (PG1Progresso, 27/11/2026): o que a etapa faz agora, quanto já foi DE VERDADE e o diário com hora.
  const ms = () => agora().getTime()
  /** O que a etapa está fazendo agora. pct = contagem real (null: a tela anda pelo tempo de costume, em segundos). */
  const sub = (e, texto, { pct = null, costume = null } = {}) => { e.sub = { texto, pct: pct === null ? null : Math.max(0, Math.min(100, Math.round(pct))), costume, inicio: e.inicioPasso || ms(), noticia: ms() } }
  /** Notícia de verdade: vai para o diário (com hora) e renova o sinal de vida. */
  const contar = (e, texto) => {
    e.diario.push({ hora: agora().toISOString(), texto })
    if (e.diario.length > 30) e.diario.splice(0, e.diario.length - 30)
    if (e.sub) e.sub.noticia = ms()
  }
  /** Só renova o sinal de vida (conferiu e ainda não mudou). */
  const vivo = (e) => { if (e.sub) e.sub.noticia = ms() }

  async function nomeLivre(nome, pasta = null) {
    if (!nomeValido(nome)) return 'invalido'
    if (pasta) { const r = lerRegistro(pasta); if (r.nome === nome) return 'seu' }
    try {
      const r = await sondar(`https://${nome}.vercel.app/`)
      const erro = String((r.cabecalhos && (r.cabecalhos['x-vercel-error'] || r.cabecalhos['X-Vercel-Error'])) || '')
      if (r.status === 404 && erro === 'DEPLOYMENT_NOT_FOUND') return 'livre'
      if (r.status >= 200 && r.status < 500) return 'ocupado'
      return 'incerto'
    } catch { return 'incerto' }
  }

  /** Defeitos da obra que a linha corrige (o texto vai como o pedido de correção). */
  const CORRIGIVEIS = {
    'supabase-migrations': (det) => `As tabelas do banco não subiram no Supabase de verdade (supabase/migrations). Corrija as migrations para que "supabase db push" rode limpo num banco novo, sem apagar dados.${det ? ` Erro do banco: ${det}` : ''}`,
    'vercel-build': (det) => `O sistema não compila na Vercel ("npm run build" falhou). Corrija para que o build de produção passe limpo.${det ? ` Erro do build: ${det}` : ''}`,
    'vercel-404': () => 'A Vercel publicou o sistema, mas a página inicial dá "404 NOT_FOUND": a Vercel não achou o index.html no que foi montado. Confira onde o build grava os arquivos (pasta de saída, "outputDirectory" no vercel.json, ou o projeto numa subpasta) e que "npm run build" gera o index.html na raiz da saída. Corrija para que o endereço abra a tela inicial.',
    'fly-build': (det) => `O robô do sistema (a pasta com fly.toml) não montou no Fly.io. Corrija o Dockerfile e o código do robô para que "fly deploy --remote-only" monte limpo.${det ? ` Erro: ${det}` : ''}`,
    // Publicou e não respondeu (04/12/2026): quase sempre é defeito da obra (página em branco, erro ao abrir, variável faltando).
    'teste-falhou': (det, e) => `O sistema foi publicado em https://${e && e.nome ? e.nome : 'o-endereco'}.vercel.app, mas a página inicial não respondeu no teste depois de publicar (o Atlas tentou por alguns minutos). Descubra a causa (erro ao abrir a página, variável de ambiente faltando, rota inicial, arquivo de configuração da Vercel) rodando o sistema como em produção ("npm run build" e "npm run preview"), corrija e confira com o fiscal que a página inicial abre.`,
    // Guilherme, 04/12/2026: o dono ficou trancado para fora do próprio sistema.
    'dono-nao-entra': (det, e) => `O sistema está no ar em https://${e && e.nome ? e.nome : 'o-endereco'}.vercel.app, mas o DONO não consegue usar: o Atlas entrou com uma conta que só tem app_metadata.papel = 'dono' (igual à que o Atlas cria para o dono, sem cadastro em nenhuma outra tabela) e, em vez do painel, a tela mostrou: "${det || 'um aviso de acesso não liberado'}". Corrija conforme a skill login-usuarios ("O dono sempre entra"): o papel de quem manda em tudo tem id 'dono'; o dono chega ao painel no primeiro acesso sem depender de outra pessoa nem de cadastro extra (o gatilho cria o que faltar); a primeira tela do dono tem data-atlas="painel-dono" no elemento de fora; nenhuma tela sem saída. Se o banco no ar precisa de ajuste (migration), ele vai junto. Confira com o fiscal entrando como a conta de teste 'dono'.`,
    'supabase-funcoes': (det) => `As funções do servidor (supabase/functions) não subiram no Supabase. Corrija para que "supabase functions deploy" funcione.${det ? ` Erro: ${det}` : ''}`,
  }

  /** Lê os .sql de supabase/migrations em ordem de nome. */
  function migrationsDaObra(cwd) {
    const dir = path.join(cwd, 'supabase', 'migrations')
    if (!fs.existsSync(dir)) return []
    return fs.readdirSync(dir).filter((f) => /^[A-Za-z0-9_.-]+\.sql$/.test(f)).sort()
      .map((arquivo) => ({ arquivo, versao: arquivo.split('_')[0].replace(/\.sql$/, ''), nome: arquivo.replace(/\.sql$/, '').split('_').slice(1).join('_'), sql: fs.readFileSync(path.join(dir, arquivo), 'utf8') }))
  }
  const literal = (t) => `'${String(t).replace(/'/g, "''")}'`
  /** Uma consulta no banco pela API (até 6 tentativas, ~1 min, para banco recém-criado ou internet instável). */
  async function consultar(ref, token, query, { arquivo = null } = {}) {
    for (let i = 0; ; i++) {
      try { return await apiSupabase('POST', `/v1/projects/${ref}/database/query`, { query }, token) } catch (err) {
        const m = String((err && err.message) || '')
        if (m === 'supabase-401' || m === 'supabase-403') throw Object.assign(new Error('supabase-sem-permissao-banco'), { passo: 'banco' })
        if (/^supabase-4\d\d$/.test(m) && m !== 'supabase-408' && m !== 'supabase-429') {
          const det = resumoDoErro(String(err.detalhe || m))
          throw Object.assign(new Error('supabase-migrations'), { passo: 'banco', detalhe: (arquivo ? `${arquivo}: ` : '') + det })
        }
        if (i >= 5) throw Object.assign(new Error('supabase-conexao'), { passo: 'banco' }) // ~1 min: banco recém-ligado esquentando
        await esperar(esperaBancoMs)
      }
    }
  }
  async function aplicarMigrations(cwd, ref, token, e) {
    const lista = migrationsDaObra(cwd)
    if (!lista.length) return
    await consultar(ref, token, 'create schema if not exists supabase_migrations; create table if not exists supabase_migrations.schema_migrations (version text not null primary key, statements text[], name text);')
    const feitas = await consultar(ref, token, 'select version from supabase_migrations.schema_migrations;')
    const ja = new Set((Array.isArray(feitas) ? feitas : []).map((r) => r && String(r.version)))
    let i = 0
    for (const m of lista) {
      i++
      sub(e, `Criando as tabelas · ${i} de ${lista.length}`, { pct: 40 + (35 * (i - 1)) / lista.length })
      if (ja.has(m.versao)) continue
      const registro = `insert into supabase_migrations.schema_migrations (version, name) values (${literal(m.versao)}, ${literal(m.nome)}) on conflict (version) do nothing;`
      // Numa transação só (como o CLI): falhou no meio = nada fica pela metade. "concurrently" não roda em transação.
      const solta = /\bconcurrently\b/i.test(m.sql) || /^\s*(begin|commit|start transaction)\b/im.test(m.sql)
      const query = solta ? `${m.sql}\n;\n${registro}` : `begin;\n${m.sql}\n;\n${registro}\ncommit;`
      await consultar(ref, token, query, { arquivo: m.arquivo })
    }
    contar(e, `Tabelas prontas: ${lista.length} ${lista.length === 1 ? 'arquivo' : 'arquivos'}.`)
  }

  async function passoBanco(pasta, e) {
    const cwd = cwdDe(pasta)
    if (!fs.existsSync(path.join(cwd, 'supabase'))) return null // obra sem banco
    let token = null
    try { token = await cofre.ler(CHAVE_SUPABASE) } catch { token = null }
    if (!token) throw Object.assign(new Error('sem-conta-supabase'), { passo: 'banco' })
    const reg = lerRegistro(pasta)
    let ref = reg.ref || (await bancoJaDaObra(pasta, token))
    let senha = null
    try { senha = await cofre.ler(chaveSenha(pasta)) } catch { senha = null }
    if (!ref) {
      // M31: licença em inglês = quem usa o sistema está fora do Brasil; o banco nasce nos EUA (Virgínia), perto dele.
      let fora = false
      try { fora = JSON.parse((await cofre.ler(require('./licenca.cjs').CHAVE_COFRE)) || 'null')?.idioma === 'en' } catch { fora = false }
      sub(e, fora ? 'Criando o banco nos EUA' : 'Criando o banco em São Paulo', { pct: 5 })
      let org
      try { org = await garantirOrganizacao(apiSupabase, token) } catch (x) { throw Object.assign(x, { passo: 'banco' }) }
      if (org.criada) contar(e, 'Sua conta do Supabase não tinha organização: criei uma grátis chamada Atlas.')
      senha = gerarSenha()
      await cofre.guardar(chaveSenha(pasta), senha)
      const criado = await apiSupabase('POST', '/v1/projects', { name: e.nome, organization_slug: org.slug, db_pass: senha, region: fora ? 'us-east-1' : 'sa-east-1' }, token)
      ref = criado && typeof criado.id === 'string' ? criado.id : (criado && criado.ref)
      if (typeof ref !== 'string' || !/^[a-z0-9]{10,40}$/.test(ref)) throw Object.assign(new Error('supabase-nao-criou'), { passo: 'banco' })
      gravarRegistro(pasta, { ...reg, nome: e.nome, ref })
      contar(e, fora ? 'Banco criado no Supabase, nos EUA.' : 'Banco criado no Supabase, em São Paulo.')
    }
    for (let i = 0; i < tentativasBanco; i++) {
      // Sem contagem possível: o Supabase só diz "ainda não". A barra anda pelo tempo de costume (10% a 40%).
      if (i === 0) sub(e, 'Esperando o Supabase ligar o banco', { pct: 10 })
      const p = await apiSupabase('GET', `/v1/projects/${ref}`, null, token)
      vivo(e)
      if (e.sub && i > 0) e.sub.pct = Math.min(38, 10 + Math.round((i * esperaBancoMs) / 1000 / 300 * 28))
      if (p && p.status === 'ACTIVE_HEALTHY') { contar(e, 'O Supabase ligou o banco.'); break }
      if (p && /FAILED|REMOVED/.test(String(p.status))) throw Object.assign(new Error('supabase-falhou'), { passo: 'banco' })
      if (i === tentativasBanco - 1) throw Object.assign(new Error('supabase-demorou'), { passo: 'banco' })
      await esperar(esperaBancoMs)
    }
    const envBanco = { SUPABASE_ACCESS_TOKEN: token }
    // Migrations pela API de gestão do Supabase (HTTPS, a mesma que já criou o projeto), NUNCA pela conexão direta do Postgres
    // (`supabase link` + `db push`): essa conexão é bloqueada em muitas redes (porta 5432/6543, IPv6) e travava o passo para
    // sempre em "o banco não aceitou a conexão" (Guilherme, 27/11/2026). Registro na mesma tabela do Supabase CLI.
    await aplicarMigrations(cwd, ref, token, e)
    const pastaFn = path.join(cwd, 'supabase', 'functions')
    if (fs.existsSync(pastaFn)) {
      const funcoes = fs.readdirSync(pastaFn, { withFileTypes: true }).filter((f) => f.isDirectory() && !f.name.startsWith('_') && /^[a-z0-9][a-z0-9_-]{0,60}$/i.test(f.name))
      let j = 0
      for (const f of funcoes) {
        j++
        sub(e, `Publicando as funções · ${j} de ${funcoes.length}`, { pct: 75 + (20 * (j - 1)) / funcoes.length })
        // --use-api: o próprio Supabase monta a função (HTTPS). Sem Docker no computador do cliente e sem conexão direta ao banco.
        for (let i = 0; ; i++) {
          // --yes (08/12/2026): o Supabase CLI 3 pede confirmação para mudar o projeto e, sem terminal, recusa (HostedMutationConsentRequiredError).
          // O "sim" do dono é o clique em Colocar no ar. --project-ref segue (o CLI 2 não conhece --remote; o 3 aceita os dois).
          const r = await supabase(['functions', 'deploy', f.name, '--project-ref', ref, '--use-api', '--yes'], { cwd, env: envBanco, timeoutMs: 300_000 })
          if (r.codigo === 0) break
          const saida = String(r.saida || '')
          if (RE_SEM_PERMISSAO.test(saida)) throw Object.assign(new Error('supabase-sem-permissao-banco'), { passo: 'banco' })
          if (!RE_INSTAVEL.test(saida)) throw Object.assign(new Error('supabase-funcoes'), { passo: 'banco', detalhe: resumoDoErro(saida) })
          if (i >= 2) throw Object.assign(new Error('supabase-conexao'), { passo: 'banco' })
          await esperar(esperaBancoMs)
        }
      }
      if (funcoes.length) contar(e, `Funções do servidor publicadas: ${funcoes.length}.`)
    }
    sub(e, 'Buscando a chave pública do banco', { pct: 95 })
    // A chave pública do banco às vezes aparece só alguns instantes depois do banco pronto: busca de novo. Sem ela o sistema
    // publicaria quebrado (não fala com o banco), então para com o motivo explicado em vez de fingir que deu certo.
    let chave = null
    for (let i = 0; i < 6 && !chave; i++) {
      if (i) await esperar(esperaBancoMs)
      try { chave = chavePublica(await apiSupabase('GET', `/v1/projects/${ref}/api-keys`, null, token)) } catch { chave = null }
    }
    if (!chave) throw Object.assign(new Error('supabase-sem-chave'), { passo: 'banco' })
    // Avisos no celular (29/11/2026): chaves e relógio no Supabase do cliente. Se falhar, o sistema vai ao ar assim mesmo.
    let vapid = null
    if (avisos && obraTemAvisos(cwd)) {
      sub(e, 'Ligando os avisos no celular', { pct: 97 })
      try { vapid = (await avisos.preparar(pasta, ref, token)).publica; contar(e, 'Avisos no celular ligados.') } catch { e.avisos.push('Os avisos no celular não ficaram prontos agora. O sistema está no ar; o Atlas tenta de novo na próxima publicação.') }
    }
    // Serviços de fora (26/12/2026): as chaves que a pessoa colou antes de a obra ter banco entram agora.
    if (servicos) { try { if (await servicos.preparar(pasta, ref, token)) contar(e, 'Chaves dos serviços de fora guardadas no seu banco.') } catch { e.avisos.push('A chave de um serviço de fora não entrou no banco agora. O sistema está no ar; o Atlas tenta de novo na próxima publicação.') } }
    // Pagamento na conta do cliente (30/11/2026): webhook e segredos. Sem isso a cobrança não confirma: aqui o erro PARA.
    let cobrancaLigada = false
    if (pagamento && obraTemPagamento(cwd)) { try { cobrancaLigada = (await pagamento.situacao()).ligado === true } catch { cobrancaLigada = false } }
    if (pagamento && obraTemPagamento(cwd) && !cobrancaLigada) {
      e.avisos.push('Está no ar sem cobrança (fase de teste): todo mundo usa de graça. Quando quiser cobrar, é só tocar em Colocar no ar de novo: lá aparece Ligar a cobrança (a conta onde o dinheiro cai, Asaas ou Stripe).')
    } else if (pagamento && obraTemPagamento(cwd)) {
      sub(e, 'Ligando os pagamentos na sua conta', { pct: 98 })
      let r
      try { r = await pagamento.preparar(pasta, ref, token) } catch (err) {
        const m = String((err && err.message) || '')
        throw Object.assign(new Error(/^pagamento-40[13]$/.test(m) ? 'pagamento-recusada' : m === 'pagamento-desligado' ? m : 'pagamento-webhook'), { passo: 'banco' })
      }
      contar(e, `Pagamentos ligados na sua conta do ${r.gateway === 'stripe' ? 'Stripe' : 'Asaas'}.`)
      if (r.teste) e.avisos.push(`Os pagamentos estão em modo de teste: as cobranças não são de verdade. Para cobrar de verdade, toque em "Trocar a chave do pagamento", cole a chave de verdade do ${r.gateway === 'stripe' ? 'Stripe' : 'Asaas'} e coloque no ar de novo.`)
    }
    contar(e, 'Banco pronto.')
    return { url: `https://${ref}.supabase.co`, ref, chave, vapid }
  }

  /** Vercel: tenta de novo (até 3 vezes) quando o erro é internet ou a Vercel instável; erro de verdade (build, conta) volta na hora. */
  async function vercelTentando(args, o) {
    for (let i = 0; ; i++) {
      const r = await vercel(args, o)
      if (r.codigo === 0 || i >= 2 || RE_BUILD.test(String(r.saida || '')) || !RE_INSTAVEL.test(String(r.saida || ''))) return r
      await esperar(esperaBancoMs)
    }
  }

  async function passoPublicar(pasta, e, banco) {
    const cwd = cwdDe(pasta)
    sub(e, 'Ligando a obra à sua conta Vercel', { pct: 5 })
    await vercel(['project', 'add', e.nome], { cwd, timeoutMs: 60_000 }) // já existe = segue (é dele)
    // Só a main publica pelo GitHub (Guilherme, 29/11/2026: as prévias dos ramos de trabalho esgotavam as 100 publicações por dia).
    try { require('./vercel-so-main.cjs').garantirSoMain(cwd, { criar: true }) } catch { /* segue: o deploy do Atlas não depende disso */ }
    // Framework no vercel.json (Eduardo, 01/12/2026): sem ele, projeto "Other" na Vercel procura a pasta public e a publicação pelo GitHub falha.
    try { require('./vercel-so-main.cjs').garantirFramework(cwd) } catch { /* segue */ }
    const l = await vercelTentando(['link', '--yes', '--project', e.nome], { cwd, timeoutMs: 60_000 })
    if (l.codigo !== 0) throw Object.assign(new Error('vercel-link'), { passo: 'publicar' })
    if (banco) {
      let exemplo = ''
      try { exemplo = fs.readFileSync(path.join(cwd, '.env.example'), 'utf8') } catch { exemplo = '' }
      const nomes = variaveisSupabase(exemplo)
      const valores = [...nomes.url.map((n) => [n, banco.url]), ...(banco.chave ? nomes.chave.map((n) => [n, banco.chave]) : [])]
      let k = 0
      for (const [n, v] of valores) {
        k++
        sub(e, `Gravando o endereço do banco · ${k} de ${valores.length}`, { pct: 10 + (10 * (k - 1)) / valores.length })
        const r = await vercelTentando(['env', 'add', n, 'production', '--force'], { cwd, entrada: v, timeoutMs: 60_000 })
        if (r.codigo !== 0) throw Object.assign(new Error('vercel-variaveis'), { passo: 'publicar' })
      }
      // Chave secreta do banco (Eduardo, 01/12/2026): as funções de servidor da obra precisam dela; pela entrada, nunca em arquivo.
      if (nomes.secreta.length && banco.ref) {
        const { secreta } = await chaveSecretaDoBanco(banco.ref)
        if (!secreta) e.avisos.push('Não consegui ler a chave secreta do banco: as partes do sistema que rodam no servidor podem falhar. Publique de novo em alguns minutos.')
        else {
          for (const n of nomes.secreta) {
            sub(e, 'Gravando a chave secreta do banco (só no servidor)', { pct: 20 })
            const r = await vercelTentando(['env', 'add', n, 'production', '--sensitive', '--force'], { cwd, entrada: secreta, timeoutMs: 60_000 })
            if (r.codigo !== 0) throw Object.assign(new Error('vercel-variaveis'), { passo: 'publicar' })
          }
          contar(e, 'Chave secreta do banco gravada na Vercel (só para o servidor).')
        }
      }
      if (banco.vapid) {
        const r = await vercelTentando(['env', 'add', 'VITE_VAPID_PUBLIC_KEY', 'production', '--force'], { cwd, entrada: banco.vapid, timeoutMs: 60_000 })
        if (r.codigo !== 0) throw Object.assign(new Error('vercel-variaveis'), { passo: 'publicar' })
      }
      if (nomes.url.length === 0) e.avisos.push('O sistema não diz onde lê o endereço do banco (.env.example). O Atlas publicou mesmo assim.')
      if (valores.length) contar(e, 'Endereço do banco gravado na Vercel.')
    }
    // Regra B (Luiz, 28/11/2026): a obra fica registrada no servidor do Atlas e o sistema recebe a chave para perguntar se a
    // assinatura está ativa (aviso fixo na área do dono; depois de 30 dias, área do dono limitada; os clientes do dono seguem).
    // A chave e o endereço não são segredo. Sem resposta do servidor, publica assim mesmo: o aviso só não aparece.
    if (registrarObra && apiAtlas) {
      let chave = null
      try { chave = await registrarObra(pasta) } catch { chave = null }
      if (typeof chave === 'string' && /^[a-f0-9]{32}$/.test(chave)) {
        for (const [n, v] of [['VITE_ATLAS_OBRA', chave], ['VITE_ATLAS_API', apiAtlas]]) {
          const r = await vercelTentando(['env', 'add', n, 'production', '--force'], { cwd, entrada: v, timeoutMs: 60_000 })
          if (r.codigo !== 0) throw Object.assign(new Error('vercel-variaveis'), { passo: 'publicar' })
        }
      } else e.avisos.push('Não consegui registrar a obra no servidor do Atlas agora: o aviso da assinatura do Atlas não vai aparecer neste sistema até a próxima publicação.')
    }
    // A Vercel só responde no fim: a barra anda pelo tempo de costume (2 a 4 min) e para em 90% até a resposta.
    sub(e, 'Montando a versão final na Vercel', { costume: [120, 240] })
    restaurarGit(cwd)
    let d = await vercelTentando(['deploy', '--prod', '--yes'], { cwd, timeoutMs: 900_000 })
    if (d.codigo !== 0 && RE_BLOQUEADO.test(String(d.saida || ''))) {
      // Bloqueio pelo autor das mudanças: publica de novo SEM o histórico do GitHub junto (o .git sai da pasta só durante
      // o envio e volta logo depois; se o Atlas fechar no meio, volta na próxima vez). O código continua igual.
      contar(e, 'A Vercel não reconheceu quem assinou as mudanças. Publicando de novo sem o histórico do GitHub.')
      sub(e, 'Publicando de novo na Vercel', { costume: [120, 240] })
      const tirou = tirarGit(cwd)
      try { d = await vercelTentando(['deploy', '--prod', '--yes'], { cwd, timeoutMs: 900_000, env: SEM_GIT(cwd) }) } finally { if (tirou) restaurarGit(cwd) }
      if (d.codigo !== 0 && RE_BLOQUEADO.test(String(d.saida || ''))) throw Object.assign(new Error('vercel-bloqueado'), { passo: 'publicar', detalhe: resumoDoErro(String(d.saida || '')) })
    }
    if (d.codigo !== 0) {
      // O sistema não compila na Vercel: é defeito da obra, a linha corrige ("Corrigir e continuar"). Outro erro: conta ou Vercel fora.
      const saida = String(d.saida || '')
      const build = RE_BUILD.test(saida)
      throw Object.assign(new Error(build ? 'vercel-build' : 'vercel-deploy'), { passo: 'publicar', detalhe: resumoDoErro(saida) })
    }
    contar(e, `A Vercel publicou o sistema em ${e.nome}.vercel.app.`)
    // Conta da Vercel (publicacoes.cjs): o guarda da linha precisa saber desta publicação (limite e versão repetida).
    if (aoPublicar) { try { await aoPublicar(cwd) } catch { /* só a conta: a publicação já deu certo */ } }
    return `https://${e.nome}.vercel.app`
  }

  /** O robô no Fly.io: cria o app (se já é dele, segue), grava o banco pela ENTRADA e põe no ar com uma máquina só (custo). */
  async function passoRobo(pasta, e, banco) {
    const dir = ondeRobo(cwdDe(pasta))
    if (!dir) return false
    let toml = ''
    try { toml = fs.readFileSync(path.join(dir, 'fly.toml'), 'utf8') } catch { toml = '' }
    const app = appDoRobo(toml) || `${e.nome}-robo`.slice(0, 63)
    sub(e, 'Ligando o robô à sua conta do Fly.io', { pct: 5 })
    await fly(['apps', 'create', app, '--org', 'personal'], { cwd: dir, timeoutMs: 60_000 }) // já existe = segue (é dele)
    const reg = lerRegistro(pasta)
    // Nova a cada publicação e gravada nos dois lados: não precisa ficar guardada em lugar nenhum.
    const internas = banco && reg.ref ? senhasInternas(cwdDe(pasta)).map((name) => ({ name, value: crypto.randomBytes(32).toString('base64url') })) : []
    if (banco && reg.ref) {
      const { secreta } = await chaveSecretaDoBanco(reg.ref)
      const linhas = [`SUPABASE_URL=${banco.url}`, ...(secreta ? [`SUPABASE_SERVICE_ROLE_KEY=${secreta}`] : []), ...internas.map((x) => `${x.name}=${x.value}`)]
      sub(e, 'Gravando o endereço do banco no robô', { pct: 15 })
      const r = await fly(['secrets', 'import', '--stage', '--app', app], { cwd: dir, entrada: `${linhas.join('\n')}\n`, timeoutMs: 60_000 })
      if (r.codigo !== 0) throw Object.assign(new Error('fly-deploy'), { passo: 'robo', detalhe: resumoDoErro(String(r.saida || '')) })
    }
    sub(e, 'Montando o robô no Fly.io', { costume: [90, 300] })
    const d = await fly(['deploy', '--remote-only', '--yes', '--app', app, '--ha=false'], { cwd: dir, timeoutMs: 900_000 })
    if (d.codigo !== 0) {
      const saida = String(d.saida || '')
      throw Object.assign(new Error(RE_BUILD_FLY.test(saida) ? 'fly-build' : 'fly-deploy'), { passo: 'robo', detalhe: resumoDoErro(saida) })
    }
    gravarRegistro(pasta, { ...lerRegistro(pasta), robo: { app } })
    if (internas.length) {
      // Depois do robô: se ele não montar, o que está no ar continua com a senha de antes dos dois lados.
      sub(e, 'Combinando a senha do robô com o servidor', { pct: 90 })
      for (let i = 0; ; i++) {
        try { await apiSupabase('POST', `/v1/projects/${reg.ref}/secrets`, internas, await cofre.ler(CHAVE_SUPABASE)); break } catch {
          if (i >= 2) throw Object.assign(new Error('supabase-conexao'), { passo: 'robo' })
          await esperar(esperaBancoMs)
        }
      }
    }
    // "Publicado" não é "ligado": o robô pode desligar sozinho logo depois (foi o que calou o boletim do FIO).
    sub(e, 'Vendo se o robô ficou ligado', { pct: 95 })
    let dePe = null
    let ligou = false
    for (let i = 0; i < (ligou ? 4 : 3) && dePe !== true; i++) {
      await esperar(esperaBancoMs)
      try {
        const m = await fly(['machine', 'list', '--app', app, '--json'], { cwd: dir, timeoutMs: 60_000 })
        dePe = m.codigo === 0 ? roboDePe(m.saida) : null
        // FIO (28/12/2026, 14h22): máquina que já estava parada recebe a versão nova e continua parada. Liga uma vez.
        const parada = dePe === false && !ligou ? maquinasDoRobo(m.saida).find((x) => x && ['stopped', 'suspended', 'created'].includes(x.state) && /^[a-z0-9]{1,40}$/i.test(String(x.id))) : null
        if (parada) { ligou = true; sub(e, 'Ligando o robô', { pct: 96 }); await fly(['machine', 'start', String(parada.id), '--app', app], { cwd: dir, timeoutMs: 60_000 }) }
      } catch { dePe = null }
    }
    if (dePe === false) {
      e.avisos.push('O robô do sistema foi publicado, mas não ficou ligado. O que ele faz sozinho (horários, lembretes, mensagens) não vai acontecer. Conte isso na Ajuda do Atlas, que ele conserta.')
      return 'atencao'
    }
    contar(e, 'O robô está ligado no Fly.io.')
    return 'feito'
  }

  async function passoGithub(pasta) {
    const cwd = cwdDe(pasta)
    const r = await git(['remote', 'get-url', 'origin'], { cwd })
    const url = String(r.saida || '').trim()
    if (r.codigo !== 0 || !/^https:\/\/github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+?(\.git)?$/.test(url)) return false
    // Aprovar antes (Luiz, 27/11/2026): a Vercel NÃO publica sozinha a cada mudança no GitHub. Mudança do pós-obra só vai ao ar
    // quando o cliente clica em "Colocar no ar" (que passa de novo por este caminho: vistoria, banco, publicar e teste).
    const c = await vercel(['git', 'disconnect', '--yes'], { cwd, timeoutMs: 60_000 })
    return c.codigo === 0 || /not connected|no git|não está|isn't connected|is not linked/i.test(String(c.saida || ''))
  }

  async function passoTeste(endereco, e) {
    let naoAchou = 0
    // Endereço novo: o DNS e o cadeado (https) podem levar alguns minutos para chegar a este computador. Espera até ~5 min.
    for (let i = 0; i < 30; i++) {
      sub(e, i ? `Abrindo o endereço · tentativa ${i + 1}` : 'Abrindo o endereço de verdade', { costume: [5, 120] })
      try {
        const r = await sondar(`${endereco}/`)
        if (r.status === 200 && /<html|<!doctype/i.test(String(r.corpo || ''))) return true
        // 404 NOT_FOUND (não DEPLOYMENT_NOT_FOUND): a publicação existe, mas não tem página inicial. Não é demora: é defeito.
        const erro = String((r.cabecalhos && (r.cabecalhos['x-vercel-error'] || r.cabecalhos['X-Vercel-Error'])) || '')
        naoAchou = r.status === 404 && erro === 'NOT_FOUND' ? naoAchou + 1 : 0
        if (naoAchou >= 3) throw Object.assign(new Error('vercel-404'), { passo: 'teste' })
      } catch (err) { if (err && err.message === 'vercel-404') throw err /* senão: tenta de novo */ }
      await esperar(10_000)
    }
    return false
  }

  // ───── Segurança das obras (Luiz, 05/12/2026): conferência por máquina, sem IA (seguranca-auto.cjs) ─────
  /** Chave secreta nos arquivos guardados no repositório? Devolve os pontos (vazio = nada achado). */
  async function segredosNosArquivos(pasta) {
    const cwd = cwdDe(pasta)
    let nomes = null
    try { const r = await git(['ls-files'], { cwd }); nomes = r.codigo === 0 ? String(r.saida || '').split(/\r?\n/).filter(Boolean) : null } catch { nomes = null }
    // Sem git (ou git falhando): anda pela pasta. Aqui o .env local é normal (não está guardado em lugar nenhum), então fica de fora.
    if (!nomes) {
      nomes = []
      const FORA = new Set(['node_modules', '.git', 'dist', 'build', '.next', '.atlas', '.vercel', '.canteiro', 'planilha', 'coverage'])
      const andar = (rel, nivel) => {
        let itens = []
        try { itens = fs.readdirSync(path.join(cwd, rel), { withFileTypes: true }) } catch { return }
        for (const it of itens) {
          if (nomes.length >= 4000) return
          const r = rel ? `${rel}/${it.name}` : it.name
          if (it.isDirectory()) { if (!FORA.has(it.name) && nivel < 6) andar(r, nivel + 1) }
          else if (it.isFile() && !/^\.env(\.|$)/.test(it.name)) nomes.push(r)
        }
      }
      andar('', 0)
    }
    const r = seguranca.conferirPasta(cwd, { listar: () => nomes })
    // As migrations são conferidas no banco de verdade (depois do passo do banco), que é o que vale: aqui só os segredos.
    const pontos = r.bloqueia.filter((x) => !/^(A tabela|Na tabela|A visão|A pasta de arquivos) "/.test(x))
    return pontos
  }
  /** O banco de verdade está trancado? Lê as trancas e as regras e TENTA ler cada tabela de fora, sem login. */
  async function trancasDoBanco(pasta, e, banco) {
    const cwd = cwdDe(pasta)
    let token = null
    try { token = await cofre.ler(CHAVE_SUPABASE) } catch { token = null }
    let texto = null
    try { texto = fs.readFileSync(path.join(cwd, 'docs', 'seguranca.json'), 'utf8').slice(0, 200_000) } catch { texto = null }
    const declaracao = seguranca.lerDeclaracao(texto)
    const ler = async (query) => { try { const r = await apiSupabase('POST', `/v1/projects/${banco.ref}/database/query`, { query }, token); return Array.isArray(r) ? r : null } catch { return null } }
    const dados = { tabelas: await ler(seguranca.CONSULTAS.tabelas), politicas: await ler(seguranca.CONSULTAS.politicas), baldes: await ler(seguranca.CONSULTAS.baldes) }
    const r = seguranca.avaliarBanco(dados, declaracao)
    const pontos = [...r.bloqueia]
    if (lerDeFora && Array.isArray(dados.tabelas)) {
      for (const t of dados.tabelas.slice(0, 80)) {
        if (!t || typeof t.nome !== 'string' || !/^[a-z_][a-z0-9_]{0,62}$/i.test(t.nome)) continue
        if (declaracao.publico.some((p) => p.tabela === t.nome.toLowerCase() && p.quem === 'todos' && p.pode.includes('ler'))) continue
        if (pontos.some((x) => x.includes(`"${t.nome}"`))) continue
        try {
          const x = await lerDeFora(banco.ref, banco.chave, t.nome)
          if (x && x.status === 200 && x.linhas > 0) pontos.push(`O Atlas tentou ler "${t.nome}" de fora, sem entrar no sistema, e conseguiu: os dados estão abertos para qualquer pessoa na internet. Conserto: a regra de acesso passa a olhar de quem é o dado; se a tabela é pública de propósito, declarar em docs/seguranca.json com o motivo.`)
        } catch { /* sem resposta: a leitura das trancas acima é o que vale */ }
      }
    }
    // Teste do vizinho (Luiz, 06/12/2026): ler as regras ajuda, mas só TENTAR prova. Com contas de teste do Atlas, no banco de
    // verdade: banco sem ninguém usando = grava uma linha de teste e tenta com a outra conta; com gente = só tenta ler.
    if (vizinho && authSupabase && Array.isArray(dados.tabelas) && dados.tabelas.some((t) => t && t.tipo === 'r')) {
      sub(e, 'Testando se um cliente alcança o dado do outro', { pct: 99 })
      let v = null
      try {
        const { secreta } = await chaveSecretaDoBanco(banco.ref)
        if (secreta) {
          const usuarios = (x) => (Array.isArray(x) ? x : (x && Array.isArray(x.users) ? x.users : []))
          const rede = {
            listarContas: async () => usuarios(await authSupabase(banco.ref, 'GET', '/auth/v1/admin/users?page=1&per_page=200', null, secreta)).map((u) => u && u.email),
            criarConta: async (email, senha) => {
              const c = await authSupabase(banco.ref, 'POST', '/auth/v1/admin/users', { email, password: senha, email_confirm: true }, secreta)
              const id = c && (c.id || (c.user && c.user.id))
              if (typeof id !== 'string' || !UUID.test(id)) throw new Error() // sem id: o teste do vizinho conta como não feito (fica só aqui dentro)
              return id
            },
            apagarConta: (id) => authSupabase(banco.ref, 'DELETE', `/auth/v1/admin/users/${id}`, null, secreta),
            entrar: (email, senha) => vizinho.entrar(banco.ref, banco.chave, email, senha),
            rest: (metodo, tabela, filtro, corpo, jwt) => vizinho.rest(banco.ref, banco.chave, jwt || secreta, metodo, tabela, filtro, corpo),
          }
          v = await testeDoVizinho({ tabelas: dados.tabelas.filter((t) => t && t.tipo === 'r'), colunas: (await ler(CONSULTA_COLUNAS)) || [], declaracao, rede, gerarSenha, pular: dados.tabelas.filter((t) => t && pontos.some((x) => x.includes(`"${t.nome}"`))).map((t) => t.nome) })
          pontos.push(...v.pontos)
        }
      } catch { v = null }
      if (!v || !v.feito) e.avisos.push('Não consegui fazer agora o teste do vizinho (o Atlas tenta, com contas de teste, alcançar o dado de uma conta usando outra). Você não precisa fazer nada: o sistema foi publicado com as outras conferências de segurança, e o Atlas tenta de novo sozinho na próxima publicação.')
      else if (!v.pontos.length) {
        if (v.modo === 'so-leitura') contar(e, 'Teste do vizinho feito: uma conta nova não enxerga dados de outras pessoas.')
        else if (v.gravou.length) contar(e, `Teste do vizinho feito: uma conta não alcança o dado da outra (${v.gravou.length === 1 ? '1 tabela testada' : `${v.gravou.length} tabelas testadas`} gravando e tentando).`)
        else if (v.modo === 'completo') contar(e, 'Teste do vizinho: não deu para gravar um dado de teste sozinho em nenhuma tabela; valeram as regras do banco, já conferidas.')
      }
    }
    if (r.naoConferido.length) e.avisos.push('Não consegui conferir as trancas do banco agora (o Supabase não respondeu). O sistema foi publicado sem essa conferência; o Atlas confere de novo na próxima publicação.')
    else contar(e, 'Trancas do banco conferidas no banco de verdade.')
    return pontos.slice(0, 12)
  }

  /** A vistoria usa o Claude. Cota acabou ('claude-cota'): não é erro, a obra espera renovar sozinha (a tela mostra que está
   *  esperando) e continua de onde parou. Depois de ~7 dias tentando, vira erro explicado com "Tentar de novo". */
  async function vistoriaEsperandoCota(pasta, e) {
    for (let i = 0; ; i++) {
      try {
        const texto = await perguntar(pasta, PEDIDO_VISTORIA)
        e.esperandoCota = false
        return texto
      } catch (err) {
        if (!(err && err.message === 'claude-cota') || i >= esperasCota) { e.esperandoCota = false; throw err }
        e.esperandoCota = true
        await esperar(esperaCotaMs)
      }
    }
  }

  /** O teste do endereço falhou: se o registro dizia que ESTE endereço estava no ar, ele não está mais (a publicação nova o trocou). */
  function marcarQuebrado(pasta, endereco) {
    const reg = lerRegistro(pasta)
    if (reg.endereco === endereco) gravarRegistro(pasta, { ...reg, quebrado: true })
  }

  // Publicações de antes desta correção (sem "testado"): confere uma vez por sessão, em segundo plano, se o endereço abre.
  const conferindo = new Map()
  function conferirLegado(pasta, reg) {
    if (conferindo.has(pasta)) return conferindo.get(pasta)
    const p = (async () => {
      let ok = null
      for (let i = 0; i < 3 && ok === null; i++) {
        try {
          const r = await sondar(`${reg.endereco}/`)
          if (r.status === 200) ok = true
          else if (r.status === 404) ok = false
        } catch { /* sem internet: não conclui nada */ }
        if (ok === null) await esperar(5_000)
      }
      if (ok === null) return
      const atual = lerRegistro(pasta)
      if (atual.endereco === reg.endereco && !atual.testado) gravarRegistro(pasta, { ...atual, ...(ok ? { testado: true } : { quebrado: true }) })
    })().catch(() => {})
    conferindo.set(pasta, p)
    return p
  }

  const autoTentou = new Set()
  /** Espera o conserto: a linha desta obra trabalhando OU a correção ainda na fila (outra obra segurava o computador). Com a
   *  linha livre e a correção na fila, aplica (teste pago de 15/12/2026: sem isso publicava de novo a versão quebrada). */
  const esperarConserto = async (pasta) => {
    await esperar(15_000)
    for (let i = 0; i < 2880; i++) {
      if (linhaRodando(pasta)) { await esperar(15_000); continue }
      let naFila = false
      try { naFila = !!correcaoNaFila(pasta) } catch { naFila = false }
      if (!naFila) return
      if (aplicarCorrecao) { try { await aplicarCorrecao(pasta) } catch { /* tenta na próxima volta */ } }
      await esperar(15_000)
    }
  }
  async function rodar(pasta, e, { pularVistoria = false } = {}) {
    const marca = (p, s) => {
      if (s === 'agora') { e.inicioPasso = ms(); e.sub = null }
      else if (e.passos[p] === 'agora') { if (e.inicioPasso) e.duracoes[p] = Math.max(0, ms() - e.inicioPasso); e.sub = null }
      e.passos[p] = s
    }
    // A vistoria (ou as trancas do banco) achou pontos. Auditoria de lançamento (Luiz, 14/12/2026; teste de domingo de 13/12): o
    // mesmo princípio do conserto sozinho — o que a linha corrige não espera o clique em "Corrigir e continuar". Uma vez por
    // tentativa de publicar: a linha corrige, o Atlas espera e confere tudo de novo. Reprovou de novo (ou o conserto não pôde
    // começar): para e mostra os pontos, como sempre. Nada é publicado enquanto houver ponto aberto.
    const pontos = async (passo, achados, titulo = '') => {
      marca(passo, 'atencao')
      // Só as escolhidas (Luiz, 26/12/2026): o conserto entraria na main, com as que ele deixou de fora. Para e ele decide.
      if (e.fora) { marca(passo, 'erro'); e.fase = 'erro'; e.erro = { passo, motivo: 'escolha-reprovada', detalhe: achados.join('; ').slice(0, 600) }; return }
      e.achados = achados
      e.tituloAchados = titulo
      e.fase = 'vistoria'
      if (!corrigirSozinho || autoTentou.has(pasta)) return
      autoTentou.add(pasta)
      try { if (antesDeCorrigir) await antesDeCorrigir(pasta) } catch { /* segue */ }
      try { await corrigir(pasta, achados, titulo) } catch (x) { e.conserto = String((x && x.message) || 'falhou').slice(0, 60); return }
      e.fase = 'corrigindo'
      e.sozinho = true
      e.achados = []
      await esperarConserto(pasta)
      const nome = e.nome
      delete e.sozinho
      Object.assign(e, novoEstado(nome))
      return rodar(pasta, e)
    }
    try {
      // Auditoria (04/12/2026): se a versão mais nova do GitHub não veio, a publicação segue com a deste computador, mas DIZ.
      const veio = await atualizarDoGitHub(cwdDe(pasta), pasta)
      e.versaoCerta = veio !== 'sem-github'
      if (veio === 'velha') throw Object.assign(new Error('versao-velha'), { passo: 'vistoria' })
      if (veio === 'sem-github') e.avisos.push('Não consegui buscar a versão mais nova no GitHub agora. Publiquei a versão que está neste computador; se faltar alguma mudança, toque em Publicar de novo daqui a pouco.')
      // Obra com robô e o Fly.io ainda não ligado: só o "Colocar no ar" espera (nada sobe pela metade).
      if (ondeRobo(cwdDe(pasta)) && !(fly && (await flyLigado()))) throw Object.assign(new Error('fly-desligado'), { passo: 'robo' })
      // Obra que cobra e a conta de pagamento ainda não ligada (Luiz, 08/12/2026): NÃO trava. Todo sistema começa grátis, na fase de
      // teste com a equipe; a cobrança se liga depois (passoBanco avisa como).
      if (!pularVistoria) {
        marca('vistoria', 'agora')
        sub(e, 'Procurando chaves secretas nos arquivos', { costume: [2, 20] })
        const chaves = await segredosNosArquivos(pasta)
        if (chaves.length) return pontos('vistoria', chaves)
        sub(e, 'Conferindo segurança, privacidade e acessos', { costume: [60, 180] })
        const laudo = laudoDoTexto(await vistoriaEsperandoCota(pasta, e))
        if (laudo.laudo === 'reprovado') return pontos('vistoria', laudo.achados, laudo.titulo)
      }
      if (!pularVistoria) contar(e, 'Vistoria aprovada.')
      marca('vistoria', 'feito')
      marca('banco', 'agora')
      const banco = await passoBanco(pasta, e)
      if (banco) {
        // Antes de o site ir ao ar: o banco de verdade está trancado? Ponto aberto para aqui, como na vistoria (a linha corrige).
        sub(e, 'Conferindo as trancas do banco de verdade', { pct: 99 })
        const abertos = await trancasDoBanco(pasta, e, banco)
        if (abertos.length) return pontos('banco', abertos)
      }
      marca('banco', banco ? 'feito' : 'pulado')
      marca('publicar', 'agora')
      const endereco = await passoPublicar(pasta, e, banco)
      // Rafael (28/11/2026): o endereço só vira "no ar" no registro DEPOIS do teste (antes, um teste que falhou ficava "no ar").
      gravarRegistro(pasta, { ...lerRegistro(pasta), nome: e.nome })
      marca('publicar', 'feito')
      marca('robo', 'agora')
      marca('robo', (await passoRobo(pasta, e, banco)) || 'pulado')
      marca('github', 'agora')
      sub(e, 'Ligando a publicação ao seu repositório', { costume: [5, 30] })
      const ligado = await passoGithub(pasta)
      marca('github', ligado ? 'feito' : 'atencao')
      if (!ligado) e.avisos.push('Não consegui desligar a publicação automática da Vercel. Uma mudança pode entrar no ar antes de você aprovar.')
      marca('teste', 'agora')
      let ok = false
      try { ok = await passoTeste(endereco, e) } catch (err) { marcarQuebrado(pasta, endereco); throw err }
      if (!ok) { marcarQuebrado(pasta, endereco); throw Object.assign(new Error('teste-falhou'), { passo: 'teste' }) }
      gravarRegistro(pasta, { ...lerRegistro(pasta), nome: e.nome, endereco, quando: agora().toISOString(), testado: true, quebrado: false, fora: e.fora || [] })
      contar(e, 'O sistema respondeu no endereço de verdade.')
      // Proteções do navegador (cabeçalhos): avisa o que falta, sem segurar a publicação (obras antigas ainda não têm).
      try {
        const falta = seguranca.avaliarCabecalhos((await sondar(`${endereco}/`)).cabecalhos)
        if (falta.length) e.avisos.push(`O site está no ar, mas ${falta.length === 1 ? 'falta 1 proteção do navegador' : `faltam ${falta.length} proteções do navegador`} (contra site falso e código de fora). Peça em "Chamar o Claude": "ligar as proteções do navegador".`)
      } catch { /* o teste acima já passou; sem resposta agora, fica para a próxima publicação */ }
      // Velocidade de verdade (06/12/2026): quanto demora para abrir em tela de celular. Conta no diário; devagar = só avisa
      // (decisão do Luiz: ainda não há limite testado para segurar a publicação). Sem conseguir medir, não diz nada.
      if (medirVelocidade) {
        sub(e, 'Medindo em quanto tempo o sistema abre no celular', { costume: [5, 30] })
        try {
          const v = await medirVelocidade(`${endereco}/`)
          if (v && v.ms > 0) {
            const seg = (Math.round(v.ms / 100) / 10).toFixed(1).replace('.', ',')
            const plural = Math.round(v.ms / 100) / 10 >= 2 ? 'segundos' : 'segundo'
            const kb = Math.max(0, Math.round(Number(v.kb) || 0))
            if (v.ms > LENTO_MS || kb > PESADO_KB) e.avisos.push(`Seu sistema está no ar, mas demorou ${seg} ${plural} para abrir em tela de celular e pesa ${kb} KB (medido daqui, pela internet deste computador). Você não precisa fazer nada agora. Se quiser que abra mais rápido, peça em "Pedir mudança": "deixe o sistema mais rápido para abrir".`)
            else contar(e, `Seu sistema abre em ${seg} ${plural} em tela de celular e pesa ${kb} KB (medido daqui, pela internet deste computador).`)
          }
        } catch { /* sem navegador ou sem resposta: nunca invento número */ }
      }
      marca('teste', 'feito')
      await gravarEndereco(pasta, e, endereco)
      marca('acesso', 'agora')
      let acesso = 'atencao'
      try { acesso = await passoAcesso(pasta, e) } catch { e.avisos.push('Não consegui criar o seu acesso ao sistema agora. Tente "Colocar no ar" de novo mais tarde.') }
      // O dono consegue entrar? Trancado para fora = a publicação NÃO fica como pronta: a linha corrige (uma vez, sozinha).
      if (acesso !== 'pulado') await passoDono(pasta, e, endereco)
      marca('acesso', acesso)
      marca('celular', 'feito')
      e.endereco = endereco
      // Guilherme (28/11/2026): guarda QUAL versão foi para o ar, para "Publicar" saber quando há versão nova.
      const commit = await versaoAtual(cwdDe(pasta))
      if (commit) gravarRegistro(pasta, { ...lerRegistro(pasta), commit })
      e.fase = 'noar'
      autoTentou.delete(pasta)
      // Paradas que a própria publicação resolve (a Vercel que "não publica sozinha") são fechadas aqui (04/12/2026).
      if (aoFicarNoAr) { try { await aoFicarNoAr(pasta, { versaoCerta: e.versaoCerta !== false }) } catch { /* o sistema já está no ar */ } }
    } catch (err) {
      const passo = err && err.passo && PASSOS.includes(err.passo) ? err.passo : PASSOS.find((p) => e.passos[p] === 'agora') || 'publicar'
      marca(passo, 'erro')
      e.fase = 'erro'
      e.erro = { passo, motivo: String((err && err.message) || 'falhou').slice(0, 60), ...(err && typeof err.detalhe === 'string' && err.detalhe ? { detalhe: err.detalhe } : {}) }
      // Conserto sozinho (Luiz, 04/12/2026: "fazer de tudo para resolver o problema e avançar"): defeito da obra que a linha
      // corrige não espera o cliente tocar em "Corrigir e continuar". Uma vez por tentativa de publicar (sem laço): a linha
      // corrige, o Atlas espera ela terminar e publica de novo. Se o conserto não pode começar, fica o erro explicado de sempre.
      if (corrigirSozinho && !e.fora && CORRIGIVEIS[e.erro.motivo] && !autoTentou.has(pasta)) {
        autoTentou.add(pasta)
        // O "Publicar agora" segura a obra fora da branch dela até ver que a publicação parou: espera ele devolver.
        try { if (antesDeCorrigir) await antesDeCorrigir(pasta) } catch { /* segue: no pior caso o pedido entra na fila */ }
        let comecou = false
        // Sem licença, sem plano: fica o erro de sempre, mas diz por que o conserto não começou (teste pago de 15/12/2026).
        try { await corrigir(pasta, [CORRIGIVEIS[e.erro.motivo](e.erro.detalhe || '', e)]); comecou = true } catch (x) { e.erro.conserto = String((x && x.message) || 'falhou').slice(0, 60) }
        if (comecou) {
          e.fase = 'corrigindo'
          e.sozinho = true
          e.achados = []
          await esperarConserto(pasta)
          const nome = e.nome
          delete e.sozinho
          Object.assign(e, novoEstado(nome))
          return rodar(pasta, e)
        }
      }
      // Parou de vez: quem prometeu avisar no celular avisa (auditoria de 04/12/2026).
      if (aoParar) { try { await aoParar(pasta, e.erro) } catch { /* o erro já está na tela */ } }
    }
  }

  return {
    PASSOS,
    nomeLivre,
    /** Nome sugerido (o do registro, se já publicou) e alternativas livres. */
    async sugerir(pasta, obraNome, extra = '') {
      const reg = lerRegistro(pasta)
      if (reg.nome) return { nome: reg.nome, livres: [reg.nome] }
      const livres = []
      for (const n of candidatos(obraNome, extra)) {
        if (livres.length >= 4) break
        if ((await nomeLivre(n)) === 'livre') livres.push(n)
      }
  return { nome: livres[0] || null, livres }
    },
    /** Começa (ou recomeça) a colocar no ar. Não espera terminar: a tela acompanha por estado(). */
    async iniciar(pasta, nome, opcoes) {
      pasta = String(pasta)
      cwdDe(pasta)
      if (!nomeValido(nome)) throw new Error('nome-invalido')
      const atual = jobs.get(pasta)
      // 'corrigindo' também é publicação em andamento: a linha conserta e o Atlas publica de novo sozinho (auditoria de 15/12/2026).
      if (atual && (atual.fase === 'rodando' || atual.fase === 'corrigindo')) throw new Error('ja-rodando')
      if (ocupada(pasta)) throw new Error('claude-com-a-obra') // Força total: o Claude direto está mexendo nesta pasta
      // `fora`: as mudanças prontas que ele deixou para depois (posobra.publicarAgora já pôs na pasta a versão sem elas).
      const escolheu = !!(opcoes && Array.isArray(opcoes.fora))
      const fora = escolheu && opcoes.fora.length ? opcoes.fora.map(String) : null
      // Parou uma publicação só das escolhidas: "Tentar de novo" daqui levaria todas. Ele escolhe de novo em Pedidos.
      if (!escolheu && atual && atual.fora && atual.fase === 'erro') throw new Error('escolha-de-novo')
      const situacao = await nomeLivre(nome, pasta)
      if (situacao === 'ocupado' || situacao === 'invalido') throw new Error('nome-ocupado')
      // Luiz, 19/12/2026 04h24: "Vamos deixar por default o colocar no ar com o computador desligado. Não precisa ter o clique."
      // Pode ir pela nuvem do GitHub do cliente: vai, e o computador só acompanha (pode fechar o Atlas). Não pode, ou o servidor
      // recusou: o computador publica, como antes, e a tela diz o motivo numa linha.
      let porQue = null
      // A nuvem parou ou não começou da última vez: esta tentativa vai pelo computador (como a tela promete).
      if (nuvem && atual && atual.nuvem && atual.fase === 'erro') porQue = 'nuvem-recusou'
      else if (nuvem && !fora && !(opcoes && opcoes.noComputador)) {
        let pode = null
        try { pode = await nuvem.pode(pasta) } catch { pode = null }
        if (pode && pode.ok) {
          try {
            await nuvem.iniciar(pasta, nome)
            const e = novoEstado(nome)
            e.nuvem = true
            buscouEm.delete(cwdDe(pasta))
            e.commitNuvem = await versaoDoGitHub(cwdDe(pasta)) // a nuvem publica a main do GitHub de agora
            jobs.set(pasta, e)
            autoTentou.delete(pasta)
            if (aoComecar) { try { Promise.resolve(aoComecar(pasta, nome)).catch(() => {}) } catch { /* registro é extra */ } }
            e.promessa = comMarca(pasta, e, () => acompanharNuvem(pasta, e))
            return publico(e)
          } catch { porQue = 'nuvem-recusou' }
        } else if (pode && typeof pode.motivo === 'string') porQue = pode.motivo
      }
      // Um pedido antigo que a nuvem não pegou não pode publicar depois, por cima deste.
      if (nuvem && nuvem.desistir) await retirarDaNuvem(pasta)
      const e = novoEstado(nome)
      if (porQue) e.porQueNoComputador = porQue
      if (fora) e.fora = fora
      jobs.set(pasta, e)
      autoTentou.delete(pasta) // tentativa nova do cliente: o conserto sozinho vale de novo, uma vez
      // Matheus (11/12/2026): o começo da publicação fica registrado fora do computador (main.cjs → diário da obra → servidor).
      if (aoComecar) { try { Promise.resolve(aoComecar(pasta, nome)).catch(() => {}) } catch { /* registro é extra */ } }
      e.promessa = comMarca(pasta, e, () => rodar(pasta, e))
      return publico(e)
    },
    /** Alguma publicação andando NESTE computador (o Atlas não pode fechar para se atualizar agora). */
    publicando() { return [...jobs.values()].some((e) => !e.nuvem && (e.fase === 'rodando' || e.fase === 'corrigindo')) },
    /** Ao abrir o Atlas: a publicação que ele cortou no meio continua. Só com o clique de há pouco, e só da versão que ele mandou. */
    async retomar(pasta) {
      pasta = String(pasta)
      const m = lerMarca(pasta)
      if (!m || jobs.has(pasta)) return null
      if (agora().getTime() - Date.parse(m.em) > RETOMA_ATE_MS) { apagarMarca(pasta); return null }
      if (m.nuvem && nuvem) {
        const e = novoEstado(m.nome); e.nuvem = true
        jobs.set(pasta, e)
        e.promessa = comMarca(pasta, e, () => acompanharNuvem(pasta, e))
        return 'acompanha'
      }
      if (m.escolhidas) return null // a lista das escolhidas se desfez: ele escolhe de novo
      const v = m.commit ? (await versaoDoGitHub(cwdDe(pasta))) || (await versaoAtual(cwdDe(pasta))) : null
      if (m.commit && v && v !== m.commit) return null
      await this.iniciar(pasta, m.nome, { noComputador: true })
      return 'recomecou'
    },
    estado(pasta) {
      const est = this.estadoCru(pasta)
      // FIO (28/12/2026): robô ou cobrança = a nuvem não publica. O celular precisa saber para não prometer a nuvem.
      let so = false
      try { so = Boolean(ondeRobo(cwdDe(String(pasta)))) || require('./pagamento-obra.cjs').obraTemPagamento(cwdDe(String(pasta))) } catch { so = false }
      return so && est ? { ...est, soNoComputador: true } : est
    },
    estadoCru(pasta) {
      pasta = String(pasta)
      const e = jobs.get(pasta)
      if (e) return publico(e)
      const cortada = lerMarca(pasta)
      if (cortada) return { fase: 'erro', nome: cortada.nome, passos: PASSOS.map((id) => ({ id, estado: id === 'vistoria' ? 'erro' : 'falta' })), achados: [], endereco: null, erro: { passo: 'vistoria', motivo: 'atlas-fechou' }, avisos: [] }
      const reg = lerRegistro(pasta)
      if (reg.endereco && reg.quebrado) return { fase: 'erro', nome: reg.nome || null, passos: PASSOS.map((id) => ({ id, estado: id === 'teste' ? 'erro' : 'feito' })), achados: [], endereco: null, erro: { passo: 'teste', motivo: 'site-fora' }, avisos: [] }
      if (reg.endereco && !reg.testado) void conferirLegado(pasta, reg)
      if (reg.endereco) return { fase: 'noar', nome: reg.nome || null, passos: PASSOS.map((id) => ({ id, estado: id === 'robo' && !reg.robo ? 'pulado' : 'feito' })), achados: [], endereco: reg.endereco, erro: null, avisos: [], acesso: reg.acesso || null, email: reg.email || null }
      return { fase: 'parado', nome: reg.nome || null, passos: PASSOS.map((id) => ({ id, estado: 'falta' })), achados: [], endereco: null, erro: null, avisos: [] }
    },
    /**
     * A obra já publicada tem versão nova? (Guilherme, 28/11/2026.) Compara a versão de agora com a que foi para o ar; nas
     * publicações antigas (sem a versão guardada), compara a data do último commit com o dia da publicação. Na dúvida, não.
     */
    async novidade(pasta) {
      pasta = String(pasta)
      const cwd = cwdDe(pasta)
      const reg = lerRegistro(pasta)
      const job = jobs.get(pasta)
      if (!reg.endereco || (job && job.fase !== 'noar' && job.fase !== 'erro')) return { temNovidade: false }
      if (typeof reg.commit === 'string') {
        // A main do GitHub conta (a linha faz o merge lá): olha a versão de lá, buscando no máximo a cada 5 minutos.
        const remota = await versaoDoGitHub(cwd)
        const v = remota || (await versaoAtual(cwd))
        if (!v || v === reg.commit) return { temNovidade: false }
        // FIO (25/12/2026 18h41): commit só de documentos (livro de ocorrências, PLAN, protótipo) não muda o sistema no ar.
        try {
          const r = await git(['diff', '--name-only', reg.commit, v], { cwd })
          const mudou = String(r.saida || '').split('\n').map((x) => x.trim()).filter(Boolean)
          if (r.codigo === 0 && mudou.length && mudou.every((f) => f.startsWith('docs/') || f.startsWith('prototipo/') || f.startsWith('posobra/') || f.startsWith('.atlas/') || /\.md$/i.test(f))) return { temNovidade: false }
        } catch { /* sem o diff, vale a comparação da versão */ }
        return { temNovidade: true }
      }
      const quando = Date.parse(reg.quando || '')
      if (!Number.isFinite(quando)) return { temNovidade: false }
      try {
        const r = await git(['log', '-1', '--format=%cI'], { cwd })
        const ultimo = Date.parse(String(r.saida || '').trim())
        return { temNovidade: r.codigo === 0 && Number.isFinite(ultimo) && ultimo > quando + 60_000 }
      } catch { return { temNovidade: false } }
    },
    /** A vistoria achou pontos: manda pela linha da obra e recomeça sozinho quando a linha terminar (a tela chama de novo). */
    /**
     * Antes de colocar no ar (o Atlas é autoexplicativo, 26/11/2026): a obra precisa de banco? Vai criar um novo? A conta do
     * Supabase está ligada? Quantos bancos ATIVOS ela já tem (a conta grátis aceita 2)? Nunca trava: se a API não responde,
     * bancosAtivos fica null e a tela só não mostra a contagem.
     */
    async conferirAntes(pasta) {
      pasta = String(pasta)
      let token = null
      try { token = await cofre.ler(CHAVE_SUPABASE) } catch { token = null }
      const contaLigada = Boolean(token)
      const precisaRobo = Boolean(ondeRobo(cwdDe(pasta)))
      let roboLigado = false
      if (precisaRobo) { try { roboLigado = Boolean(fly) && (await flyLigado()) } catch { roboLigado = false } }
      const precisaPagamento = Boolean(pagamento) && obraTemPagamento(cwdDe(pasta))
      let pag = { ligado: false, gateway: null, teste: false }
      if (precisaPagamento) { try { pag = await pagamento.situacao() } catch { pag = { ligado: false, gateway: null, teste: false } } }
      const robo = { precisaRobo, roboLigado, ...(precisaPagamento ? { precisaPagamento, pagamentoLigado: pag.ligado === true, pagamentoGateway: pag.gateway, pagamentoTeste: pag.teste === true } : {}) }
      if (!fs.existsSync(path.join(cwdDe(pasta), 'supabase'))) return { precisaBanco: false, bancoNovo: false, contaLigada, bancosAtivos: null, ...robo }
      const bancoNovo = !lerRegistro(pasta).ref && !(contaLigada && (await bancoJaDaObra(pasta, token)))
      if (!contaLigada || !bancoNovo) return { precisaBanco: true, bancoNovo, contaLigada, bancosAtivos: null, ...robo }
      let bancosAtivos = null
      // 08/12/2026: o banco nasce na 1ª organização (a mesma escolha de passoBanco). Se ela é paga, não há limite de 2 grátis.
      let org = null
      let supabasePago = null
      try {
        const orgs = await apiSupabase('GET', '/v1/organizations', null, token)
        org = Array.isArray(orgs) ? orgs.find((o) => o && typeof o.slug === 'string') || orgs.find((o) => o && typeof o.id === 'string') || null : null
        if (org) { const d = await apiSupabase('GET', `/v1/organizations/${encodeURIComponent(org.slug || org.id)}`, null, token); if (d && typeof d.plan === 'string') supabasePago = d.plan !== 'free' }
      } catch { org = null; supabasePago = null }
      try {
        const lista = await apiSupabase('GET', '/v1/projects', null, token)
        const daOrg = (p) => !org || ![p.organization_id, p.organization_slug].some((x) => typeof x === 'string') || [p.organization_id, p.organization_slug].includes(org.slug) || [p.organization_id, p.organization_slug].includes(org.id)
        if (Array.isArray(lista)) bancosAtivos = lista.filter((p) => p && typeof p.status === 'string' && !/INACTIVE|PAUS|REMOVED|GOING_DOWN|FAILED/.test(p.status) && daOrg(p)).length
      } catch { bancosAtivos = null }
      return { precisaBanco: true, bancoNovo, contaLigada, bancosAtivos, ...(supabasePago !== null ? { supabasePago } : {}), ...robo }
    },
    /** Resend verificado: liga os e-mails do sistema desta obra (já publicada). */
    async ligarEmails(pasta) {
      pasta = String(pasta)
      cwdDe(pasta)
      const reg = lerRegistro(pasta)
      if (!reg.ref || !reg.endereco) return { ok: false, motivo: 'sem-publicacao' }
      const cfg = await emailDoSistema()
      if (!cfg) return { ok: false, motivo: 'resend-sem-dominio' }
      let token = null
      try { token = await cofre.ler(CHAVE_SUPABASE) } catch { token = null }
      if (!token) return { ok: false, motivo: 'supabase-sem-chave' }
      await ajustarLinks(reg.ref, token, reg.endereco, codigoDe(pasta, reg))
      await ligarEmailNoBanco(pasta, reg.ref, token, cfg, reg.nome)
      const e = jobs.get(pasta)
      if (e) e.email = { dominio: cfg.dominio }
      return { ok: true, dominio: cfg.dominio }
    },

    /** Senha do dono criada no próprio Atlas (Guilherme, 28/11/2026): grava direto na conta do sistema; não fica em arquivo,
     *  em log nem na resposta. Sem e-mail e sem link. */
    async definirSenha(pasta, senha) {
      pasta = String(pasta)
      cwdDe(pasta)
      if (typeof senha !== 'string' || senha.length < 8) throw new Error('senha-curta')
      if (Buffer.byteLength(senha, 'utf8') > 72) throw new Error('senha-longa')
      const reg = lerRegistro(pasta)
      if (!reg.ref || !reg.acesso || !authSupabase) throw new Error('sem-acesso')
      let { secreta } = await chaveSecretaDoBanco(reg.ref)
      if (!secreta) throw new Error('supabase-sem-chave')
      try {
        const id = reg.acesso.id || await acharIdDoDono(reg.ref, reg.acesso.email, secreta)
        if (!id) throw new Error('sem-acesso')
        await authSupabase(reg.ref, 'PUT', `/auth/v1/admin/users/${id}`, { password: senha }, secreta)
        gravarRegistro(pasta, { ...lerRegistro(pasta), acesso: { ...reg.acesso, id, senha: true } })
      } finally { secreta = null }
      const e = jobs.get(pasta)
      if (e && e.acesso) e.acesso = { ...e.acesso, senha: true }
      return { ok: true }
    },

    /** Papéis da equipe (Luiz, 28/11/2026): vêm do sistema construído (docs/papeis.json, skill login-usuarios). Só os internos;
     *  sem o arquivo (obras antigas), dono e funcionário. */
    async papeis(pasta) {
      return papeisDaObra(String(pasta))
    },
    /** Quem é da equipe no sistema (o público que se cadastra sozinho fica de fora). O dono primeiro. */
    async pessoas(pasta) {
      pasta = String(pasta)
      const { reg, secreta: s0 } = await acessoDoBanco(pasta)
      let secreta = s0
      const internos = new Set(papeisDaObra(pasta).map((p) => p.id))
      const lista = []
      try {
        for (let pagina = 1; pagina <= 20; pagina++) {
          const r = await authSupabase(reg.ref, 'GET', `/auth/v1/admin/users?page=${pagina}&per_page=200`, null, secreta)
          const us = Array.isArray(r) ? r : (r && Array.isArray(r.users) ? r.users : [])
          lista.push(...us)
          if (us.length < 200) break
        }
      } finally { secreta = null }
      const donoEmail = reg.acesso && typeof reg.acesso.email === 'string' ? reg.acesso.email.toLowerCase() : ''
      const agoraMs = agora().getTime()
      return lista
        .filter((u) => u && typeof u.id === 'string' && UUID.test(u.id) && typeof u.email === 'string')
        .map((u) => {
          const am = (u.app_metadata && typeof u.app_metadata === 'object') ? u.app_metadata : {}
          const nome = u.user_metadata && typeof u.user_metadata.nome === 'string' ? u.user_metadata.nome.slice(0, 80) : ''
          const voce = (reg.acesso && reg.acesso.id === u.id) || u.email.toLowerCase() === donoEmail
          const papel = typeof am.papel === 'string' ? am.papel : (voce ? 'dono' : '')
          const ban = u.banned_until ? Date.parse(u.banned_until) : NaN
          return { id: u.id, email: u.email.toLowerCase(), nome, papel, voce, bloqueado: Number.isFinite(ban) && ban > agoraMs, trocarSenha: am.trocar_senha === true }
        })
        .filter((p) => p.voce || internos.has(p.papel))
        .sort((a, b) => Number(b.voce) - Number(a.voce))
    },
    /** Coloca uma pessoa da equipe: conta confirmada, papel da lista, senha inicial que obriga trocar no primeiro acesso.
     *  A senha volta só nesta resposta (para o dono mandar pelo WhatsApp); não vai para arquivo nem log. */
    async colocarPessoa(pasta, { nome, email, papel } = {}) {
      pasta = String(pasta)
      nome = typeof nome === 'string' ? nome.trim().replace(/\s+/g, ' ') : ''
      email = typeof email === 'string' ? email.trim().toLowerCase() : ''
      if (!nome || nome.length > 80 || !EMAIL.test(email)) throw new Error('pessoa-invalida')
      if (!papeisDaObra(pasta).some((p) => p.id === papel)) throw new Error('papel-invalido')
      const { reg, secreta: s0 } = await acessoDoBanco(pasta)
      let secreta = s0
      let senha = senhaInicial()
      try {
        const u = await authSupabase(reg.ref, 'POST', '/auth/v1/admin/users', { email, password: senha, email_confirm: true, app_metadata: { papel, trocar_senha: true }, user_metadata: { nome } }, secreta)
        const id = u && typeof u.id === 'string' && UUID.test(u.id) ? u.id : null
        return { ok: true, id, senha }
      } catch (err) {
        const txt = `${err && err.message} ${err && err.detalhe}`
        if (/\b422\b|email_exists|already (been )?registered|already exists/i.test(txt)) throw new Error('pessoa-ja-existe')
        throw err
      } finally { secreta = null; senha = null }
    },
    /** Nova senha inicial (esqueceu a senha sem e-mail ligado): a pessoa troca no próximo acesso. */
    async novaSenha(pasta, id) {
      pasta = String(pasta)
      if (typeof id !== 'string' || !UUID.test(id)) throw new Error('pessoa-invalida')
      const { reg, secreta: s0 } = await acessoDoBanco(pasta)
      let secreta = s0
      const senha = senhaInicial()
      try { await authSupabase(reg.ref, 'PUT', `/auth/v1/admin/users/${id}`, { password: senha, app_metadata: { trocar_senha: true } }, secreta) } finally { secreta = null }
      return { ok: true, senha }
    },
    /** Tirar o acesso: a conta fica bloqueada no Supabase Auth (os dados que ela lançou continuam no sistema). */
    async tirarAcesso(pasta, id) {
      pasta = String(pasta)
      if (typeof id !== 'string' || !UUID.test(id)) throw new Error('pessoa-invalida')
      const reg0 = lerRegistro(pasta)
      if (reg0.acesso && reg0.acesso.id === id) throw new Error('nao-pode-tirar-dono')
      const { reg, secreta: s0 } = await acessoDoBanco(pasta)
      let secreta = s0
      try { await authSupabase(reg.ref, 'PUT', `/auth/v1/admin/users/${id}`, { ban_duration: '876000h' }, secreta) } finally { secreta = null }
      return { ok: true }
    },

    async corrigir(pasta) {
      pasta = String(pasta)
      const e = jobs.get(pasta)
      // Corrige pela linha: os pontos da vistoria OU um erro que é defeito da obra (tabelas ou funções do banco que não subiram).
      const doBanco = e && e.fase === 'erro' && e.erro && CORRIGIVEIS[e.erro.motivo] ? [CORRIGIVEIS[e.erro.motivo](e.erro.detalhe || '', e)] : null
      if (e && e.fora) throw new Error('escolha-de-novo')
      if (!e || (!doBanco && (e.fase !== 'vistoria' || e.achados.length === 0))) throw new Error('nada-para-corrigir')
      await corrigir(pasta, doBanco || e.achados, doBanco ? '' : e.tituloAchados || '')
      e.fase = 'corrigindo'
      e.achados = []
      // Quando a linha terminar a correção, recomeça sozinho pela vistoria (confere de novo antes de abrir as portas).
      e.promessa = (async () => {
        await esperar(15_000)
        for (let i = 0; i < 2880 && linhaRodando(pasta); i++) await esperar(15_000)
        Object.assign(e, novoEstado(e.nome))
        await rodar(pasta, e)
      })()
      return publico(e)
    },
    /** Teste: espera o trabalho em andamento. */
    _esperar: (pasta) => (jobs.get(String(pasta)) || {}).promessa,
    _gravarRegistro: (pasta, r) => gravarRegistro(String(pasta), r),
    _conferido: (pasta) => conferindo.get(String(pasta)),
  }
}

/** Talkin (14/12/2026): a frase da parada para o diário da obra (que vai ao servidor e ao celular). Leva o passo e o motivo do
 *  serviço para dar para saber depois o que falhou; tira chave, token e e-mail. */
const NOME_DO_PASSO = { vistoria: 'da vistoria', banco: 'do banco de dados', publicar: 'de publicar o site', robo: 'do robô', github: 'do GitHub', teste: 'do teste no ar', acesso: 'do acesso do dono', celular: 'dos avisos no celular' }
function textoDaParada(erro) {
  const fim = ' O sistema no ar continua o de antes.'
  if (!erro || typeof erro !== 'object') return `Colocar no ar parou.${fim}`
  const motivo = erro.motivo ? String(erro.motivo).slice(0, 60) : ''
  const passo = NOME_DO_PASSO[erro.passo] ? ` no passo ${NOME_DO_PASSO[erro.passo]}` : ''
  const det = typeof erro.detalhe === 'string' ? erro.detalhe
    .replace(/\beyJ[\w-]+\.[\w-]+\.[\w-]*/g, '[chave]')
    .replace(/\b(sbp|sb_secret|sb_publishable|sk|pk|rk|whsec|ghp|gho|ghs|github_pat|vercel)_[\w-]{8,}/gi, '[chave]')
    .replace(/\$aact_[\w$-]{8,}/g, '[chave]')
    .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, '[e-mail]')
    .replace(/\s+/g, ' ').trim() : ''
  const conserto = erro.conserto ? ` O conserto sozinho não começou (${String(erro.conserto).slice(0, 60)}).` : ''
  const base = `Colocar no ar parou${passo}${motivo ? ` (${motivo})` : ''}`
  if (!det) return `${base}.${conserto}${fim}`
  const cabe = 400 - base.length - fim.length - conserto.length - 3
  return `${base}: ${det.length > cabe ? `${det.slice(0, cabe - 1)}…` : det}.${conserto}${fim}`.replace(/\.\.(?= O sistema)/, '.')
}

module.exports = { senhasInternas, roboDePe, textoDaParada, jeitoDoLogin, emailsDeCodigo, ondeRobo, appDoRobo, criarNoAr, nomeValido, nomeDaObra, candidatos, variaveisSupabase, chavePublica, chaveSecreta, usaLogin, RE_BLOQUEADO, laudoDoTexto, chaveSenha, PASSOS, PEDIDO_VISTORIA, ITENS_DA_VISTORIA }
