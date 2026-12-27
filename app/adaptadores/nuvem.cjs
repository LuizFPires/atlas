// M96 — Ligar a nuvem do GitHub (07/12/2026). Tela 1 do protótipo aprovado: "Computador ou nuvem" / "Só com o computador ligado".
//
// O QUE FAZ
//  config()/escolher(escolha): o jeito de trabalhar do dono, guardado em <userData>\nuvem\config.json (sem segredo nenhum).
//  ligarObra(dirObra, repo): liga a nuvem de UMA obra que já tem repositório no GitHub:
//    1. A chave da assinatura do Claude (autorizarClaude, uma vez só, na instalação: tela 1) vai para o cofre do GitHub do
//       repositório (`gh secret set CLAUDE_CODE_OAUTH_TOKEN`, valor pela entrada, nunca nos argumentos).
//    2. Pede ao servidor do Atlas a chave da nuvem desta obra e guarda no cofre do GitHub (ATLAS_NUVEM_CHAVE), do mesmo jeito.
//    3. Marca a obra em .atlas/nuvem.json (repo, id e data; nenhum segredo).
//  autorizarClaude(): `claude setup-token`, o login OFICIAL do Claude Code: abre o navegador, o dono clica em Autorizar e o PRÓPRIO
//    Claude Code gera uma chave longa da assinatura dele. O Atlas guarda essa chave só no cofre do computador (o mesmo cofre do
//    Windows/Mac das outras chaves), nunca em arquivo e nunca no servidor do Atlas. DECISÃO MINHA (para o Luiz conferir): guardar no
//    cofre é o que deixa a tela 1 pedir o clique uma vez só (cada obra nova precisa da chave no cofre do GitHub dela).
//  PENDENTE (máquina de verdade): conferir que `claude setup-token` funciona sem terminal (o Atlas roda sem janela de texto).
'use strict'
const fs = require('node:fs')
const path = require('node:path')

const ESCOLHAS = ['computador', 'nuvem']
/** Versão do arquivo do GitHub (atlas-nuvem.yml). Obra marcada com versão menor é ligada de novo (chaves e arquivo novos). */
/** 3 (11/12/2026): o arquivo passa as chaves do colocar no ar (ATLAS_VERCEL_TOKEN e ATLAS_SUPABASE_TOKEN) para a máquina. */
const WORKFLOW_VERSAO = 3
const TOKEN_RE = /sk-ant-oat\d{2}-[A-Za-z0-9_-]{20,400}/
const PARTE = /^[A-Za-z0-9](?:[A-Za-z0-9._-]{0,99})$/
const repoValido = (r) => typeof r === 'string' && r.split('/').length === 2 && r.split('/').every((x) => PARTE.test(x) && !x.includes('..'))

/**
 * A chave do Claude na saída do `claude setup-token`. Sem terminal (08/12/2026, notebook do Luiz) o Claude Code desenha a tela com
 * cores e quebra a chave na largura da janela: tira as cores e, enquanto a linha anterior veio cheia (60+ letras), junta a
 * seguinte se ela for só pedaço de chave. Para na linha em branco (o texto que vem depois, "Store this token…", também é letra).
 */
function tokenDaSaida(saida) {
  if (typeof saida !== 'string') return null
  // Terminal do Windows (ConPTY): as linhas vêm por posição do cursor (ESC[3;1H): vira quebra de linha. Títulos (ESC]…BEL) e
  // cores somem.
  const limpo = saida
    .replace(/\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)/g, '')
    .replace(/\x1b\[[0-9;?]*[HfABEFG]/g, '\n')
    .replace(/\x1b\[[0-9;?]*[ -\/]*[@-~]/g, '')
    .replace(/\r/g, '')
  const i = limpo.search(/sk-ant-oat\d{2}-/)
  if (i < 0) return null
  const linhas = limpo.slice(i).split('\n')
  let t = ''
  for (const [k, l] of linhas.entries()) {
    const parte = k === 0 ? (l.match(/^[A-Za-z0-9_-]+/) || [''])[0] : l.trim()
    if (k > 0 && (!parte || !/^[A-Za-z0-9_-]+$/.test(parte) || linhas[k - 1].trimEnd().length < 60)) break // só linha cheia quebra
    t += parte
    if (k === 0 && parte.length < l.trimEnd().length) break // a chave acabou no meio da linha
  }
  const m = t.match(TOKEN_RE)
  return m && m[0] === t ? t : null
}

/** deps: { dados (pasta <userData>\nuvem), cofre, rodarClaude(args, opções), rodarClaudeNoTerminal (o setup-token só fala num terminal), rodarGh(args, { entrada }), chamar(rota, corpo) (servidor do Atlas), agora } */
const CHAVE_COFRE = 'atlas/claude-nuvem'
// Colocar no ar pela nuvem (Luiz, 11/12/2026): [nome, chave no cofre do computador, segredo no GitHub, formato].
const CHAVES_NOAR = [
  ['vercel', 'contas/vercel', 'ATLAS_VERCEL_TOKEN', (v) => /^[A-Za-z0-9_-]{20,200}$/.test(v)],
  ['supabase', 'contas/supabase', 'ATLAS_SUPABASE_TOKEN', (v) => /^sbp_[A-Za-z0-9]{40}$/.test(v)],
]

function criarNuvem({ dados, cofre, rodarClaude, rodarClaudeNoTerminal = rodarClaude, rodarGh, chamar, api = process.env.ATLAS_API_URL, agora = () => new Date() }) {
  const arquivo = () => path.join(dados, 'config.json')
  const marca = (dir) => path.join(dir, '.atlas', 'nuvem.json')

  const config = () => {
    try {
      const j = JSON.parse(fs.readFileSync(arquivo(), 'utf8'))
      const escolha = ESCOLHAS.includes(j.escolha) ? j.escolha : null
      return { escolha, ligada: escolha === 'nuvem', ...(escolha === 'nuvem' && j.pausada === true ? { pausada: true } : {}), ...(j.noar === true ? { noar: true } : {}), ...(j.noarPerguntado === true ? { noarPerguntado: true } : {}) }
    } catch { return { escolha: null, ligada: false } }
  }

  async function instalarWorkflow(repo) {
    const { workflowDaNuvem, CAMINHO } = require('./nuvem-workflow.cjs')
    const conteudo = Buffer.from(workflowDaNuvem(String(api || '').replace(/\/+$/, ''))).toString('base64')
    const atual = await rodarGh(['api', `repos/${repo}/contents/${CAMINHO}`, '--jq', '.sha'], {})
    const sha = atual && atual.codigo === 0 ? String(atual.saida || '').trim() : ''
    const r = await rodarGh(['api', '-X', 'PUT', `repos/${repo}/contents/${CAMINHO}`, '-f', 'message=Atlas: partida da obra na nuvem', '-f', `content=${conteudo}`, ...(/^[0-9a-f]{40}$/.test(sha) ? ['-f', `sha=${sha}`] : [])], {})
    if (!r || r.codigo !== 0) throw new Error('nuvem-github-recusou')
  }

  // A licença do colocar no ar (noar / noarPerguntado) vale até o dono mudar: trocar o jeito de trabalhar não esquece.
  const lerBruto = () => { try { return JSON.parse(fs.readFileSync(arquivo(), 'utf8')) } catch { return {} } }
  const gravarConfig = (c) => {
    const b = lerBruto()
    c = { ...(b.noar === true ? { noar: true } : {}), ...(b.noarPerguntado === true ? { noarPerguntado: true } : {}), ...c }
    fs.mkdirSync(dados, { recursive: true })
    const tmp = `${arquivo()}.${process.pid}.tmp`
    fs.writeFileSync(tmp, JSON.stringify({ versao: 1, ...c, em: agora().toISOString() }) + '\n')
    fs.renameSync(tmp, arquivo())
  }
  const lerMarca = (dir) => { try { return JSON.parse(fs.readFileSync(marca(dir), 'utf8')) } catch { return null } }

  /** As chaves que a nuvem usa para colocar no ar, lidas do cofre do computador na hora (nunca guardadas em outro lugar). */
  async function chavesNoAr() {
    const lidas = []
    for (const [nome, cofreNome, segredoNome, ok] of CHAVES_NOAR) {
      let v = null
      try { v = await cofre.ler(cofreNome) } catch { v = null }
      if (typeof v === 'string' && ok(v)) lidas.push({ nome, segredoNome, valor: v })
    }
    return lidas
  }
  /** Copia as chaves do colocar no ar para o cofre do GitHub do repositório (só pela entrada do gh) e marca só os NOMES na obra. */
  async function copiarParaObra(dir, repo) {
    const lidas = await chavesNoAr()
    for (const k of lidas) { try { await segredo(k.segredoNome, repo, k.valor) } finally { k.valor = null } }
    return lidas.map((k) => k.nome)
  }

  async function segredo(nome, repo, valor) {
    const r = await rodarGh(['secret', 'set', nome, '--repo', repo], { entrada: valor })
    if (!r || r.codigo !== 0) throw new Error('nuvem-github-recusou')
  }

  return {
    config,
    escolher(escolha) {
      if (!ESCOLHAS.includes(escolha)) throw new Error('escolha-invalida')
      gravarConfig({ escolha, ligada: escolha === 'nuvem' })
      return config()
    },
    /** Parte 9: "Só com o computador ligado" (computador) ou "computador e nuvem" (nuvem), sem esquecer o Claude nem desligar as
     *  obras no GitHub. Vale na hora para todas as obras (o servidor para de dar a partida). */
    async jeito(valor) {
      if (!ESCOLHAS.includes(valor)) throw new Error('escolha-invalida')
      await chamar('/nuvem/jeito', { jeito: valor })
      gravarConfig({ escolha: 'nuvem', ligada: true, pausada: valor === 'computador' })
      return config()
    },
    /** A obra está ligada à nuvem? {repo, obra_id} ou null. */
    obraDaPasta(dir) {
      const m = lerMarca(dir)
      return m && repoValido(m.repo) && /^g[0-9a-f]{32}$/.test(String(m.obra_id)) ? { repo: m.repo, obra_id: m.obra_id } : null
    },
    /** Parte 7: conta os minutos do GitHub do dono e manda o saldo para cada obra ligada. O servidor devolve o jeito de trabalhar
     *  (o dono pode ter trocado pelo celular): fica igual aqui. */
    async mandarMinutos(dirs) {
      const obras = dirs.map((d) => this.obraDaPasta(d)).filter(Boolean)
      if (!obras.length) return null
      const { minutosDoGithub } = require('./minutos.cjs')
      const m = await minutosDoGithub({ gh: (args) => rodarGh(args, {}), agora, repos: obras.map((o) => o.repo) })
      if (!m) return null
      let pausada = null
      for (const o of obras) {
        const r = await chamar('/nuvem/minutos', { obra_id: o.obra_id, sobrando: m.sobrando, total: m.total, renova: m.renova, estimado: m.estimado }).catch(() => null)
        if (r && typeof r.pausada === 'boolean') pausada = r.pausada
      }
      const c = config()
      if (pausada !== null && c.ligada && !!c.pausada !== pausada) gravarConfig({ escolha: 'nuvem', ligada: true, pausada })
      return m
    },
    /** O dono autoriza o Claude no navegador (login oficial do Claude Code). true = a chave está no cofre. */
    async autorizarClaude() {
      let token = null
      // O Claude Code mostra a chave e fica parado esperando tecla: quando ela aparece, o terminal invisível espera um instante (ela
      // pode chegar em pedaços), encerra o programa e o Atlas lê a chave inteira do que veio.
      const pronto = (saida) => !!tokenDaSaida(saida)
      try { const r = await rodarClaudeNoTerminal(['setup-token'], { timeoutMs: 10 * 60_000, maxSaida: 200_000, pronto }); token = r && (r.codigo === 0 || r.parado) ? tokenDaSaida(r.saida) : null } catch { token = null }
      if (!token) throw new Error('nuvem-claude-nao-autorizou')
      try { await cofre.guardar(CHAVE_COFRE, token) } finally { token = null }
      return true
    },
    async claudeAutorizado() { try { return !!tokenDaSaida(await cofre.ler(CHAVE_COFRE)) } catch { return false } },
    /** Desligar a nuvem neste computador também apaga a chave do cofre (as obras já ligadas continuam com a delas no GitHub). */
    async esquecerClaude() { try { await cofre.apagar(CHAVE_COFRE) } catch { /* já não tinha */ } },
    obraLigada(dir) {
      const m = lerMarca(dir)
      return !!(m && m.repo && Number(m.versao) >= WORKFLOW_VERSAO)
    },
    /** obraCelular: o id com que o celular conhece a obra (para o servidor dar a partida na nuvem quando o celular pede). */
    async ligarObra(dir, repo, obraCelular = null) {
      if (!repoValido(repo)) throw new Error('nuvem-repo-invalido')
      // 1. A chave da assinatura do Claude (autorizada uma vez, guardada no cofre do computador).
      let token = null
      try { token = tokenDaSaida(await cofre.ler(CHAVE_COFRE)) } catch { token = null }
      if (!token) throw new Error('nuvem-claude-nao-autorizou')
      try { await segredo('CLAUDE_CODE_OAUTH_TOKEN', repo, token) } finally { token = null }
      // 2. A chave da nuvem (credencial do Atlas para esta obra).
      const r = await chamar('/nuvem/ligar', { repo, ...(typeof obraCelular === 'string' && /^[\w.-]{1,64}$/.test(obraCelular) ? { obra_celular: obraCelular } : {}) })
      if (!r || typeof r.chave !== 'string' || !/^an_[0-9a-f]{64}$/.test(r.chave)) throw new Error('servidor-indisponivel')
      await segredo('ATLAS_NUVEM_CHAVE', repo, r.chave)
      // 2b. Com a licença do dono, as chaves do colocar no ar (Vercel e Supabase), do mesmo jeito.
      const noar = config().noar ? await copiarParaObra(dir, repo) : []
      // 3. A partida: o arquivo do GitHub Actions (sem segredo e sem as instruções dos agentes), pelo próprio GitHub.
      await instalarWorkflow(repo)
      // 4. A marca na obra (sem segredo).
      fs.mkdirSync(path.join(dir, '.atlas'), { recursive: true })
      fs.writeFileSync(marca(dir), JSON.stringify({ versao: WORKFLOW_VERSAO, repo, obra_id: r.obra_id, ligadaEm: agora().toISOString(), ...(noar.length ? { noar } : {}) }) + '\n')
      return { ok: true, instalar_url: typeof r.instalar_url === 'string' && r.instalar_url.startsWith('https://github.com/apps/') ? r.instalar_url : null }
    },
    /** "Liberar" (true) ou "Agora não" (false): a licença para guardar as chaves do colocar no ar no cofre do GitHub. */
    liberarNoAr(sim) {
      const b = lerBruto()
      const { noar: _n, ...resto } = b
      fs.mkdirSync(dados, { recursive: true })
      const tmp = `${arquivo()}.${process.pid}.tmp`
      fs.writeFileSync(tmp, JSON.stringify({ versao: 1, ...resto, ...(sim === true ? { noar: true } : {}), noarPerguntado: true, em: agora().toISOString() }) + '\n')
      fs.renameSync(tmp, arquivo())
      return config()
    },
    /** A obra ligada ainda não recebeu todas as chaves que o computador tem? (nomes na marca; o valor nunca sai do cofre). */
    async faltaCopiar(dir) {
      const m = lerMarca(dir)
      if (!config().noar || !m || !repoValido(m.repo)) return false
      const tem = Array.isArray(m.noar) ? m.noar : []
      return (await chavesNoAr()).some((k) => { k.valor = null; return !tem.includes(k.nome) })
    },
    /** Copia as chaves do colocar no ar para as obras já ligadas (conta ligada ou chave trocada depois). Devolve quantas obras. */
    async copiarChavesNoAr(dirs) {
      if (!config().noar) return 0
      let n = 0
      for (const dir of dirs) {
        const m = lerMarca(dir)
        if (!m || !repoValido(m.repo)) continue
        try {
          const nomes = await copiarParaObra(dir, m.repo)
          if (!nomes.length) continue
          fs.writeFileSync(marca(dir), JSON.stringify({ ...m, noar: [...new Set([...(Array.isArray(m.noar) ? m.noar : []), ...nomes])] }) + '\n')
          n++
        } catch { /* tenta na próxima volta */ }
      }
      return n
    },
    /** Luiz, 19/12/2026 04h24: o colocar no ar vai para a nuvem por padrão. Pode? (nuvem ligada nesta obra e não pausada, o
     *  "Colocar no ar na nuvem" liberado e as chaves da Vercel e do Supabase já no cofre do GitHub). Senão, o motivo. */
    podePublicarNaNuvem(dir) {
      const c = config()
      const m = lerMarca(dir)
      if (!c.ligada || !m || !repoValido(m.repo) || Number(m.versao) < WORKFLOW_VERSAO || typeof m.obra_id !== 'string') return { ok: false, motivo: 'nuvem-desligada' }
      if (c.pausada) return { ok: false, motivo: 'nuvem-pausada' }
      if (!c.noar) return { ok: false, motivo: 'nuvem-sem-noar' }
      const tem = Array.isArray(m.noar) ? m.noar : []
      if (!CHAVES_NOAR.every(([nome]) => tem.includes(nome))) return { ok: false, motivo: 'nuvem-sem-chaves' }
      return { ok: true }
    },
    /** Deixa o colocar no ar para a nuvem do GitHub (o servidor guarda o pedido e dá a partida). Lança se o servidor recusar. */
    async publicarNaNuvem(dir, acao, nome) {
      const m = lerMarca(dir)
      if (!m || typeof m.obra_id !== 'string') throw new Error('nuvem-desligada')
      const r = await chamar('/nuvem/publicar', { obra_id: m.obra_id, acao: String(acao), ...(nome ? { nome: String(nome) } : {}) })
      if (!r || r.ok !== true) throw new Error('servidor-indisponivel')
      return { ok: true }
    },
    /** Tira o pedido que a nuvem ainda não pegou (ela não começou; o computador vai publicar). { tirado } */
    async desistirDaNuvem(dir) {
      const m = lerMarca(dir)
      if (!m || typeof m.obra_id !== 'string') return { tirado: false }
      const r = await chamar('/nuvem/publicar/desistir', { obra_id: m.obra_id })
      return { tirado: !!r && r.tirado === true }
    },
    /** O andamento que a nuvem contou (o mesmo que o celular vê). null se ainda não começou. */
    async andamentoNaNuvem(dir) {
      const m = lerMarca(dir)
      if (!m || typeof m.obra_id !== 'string') return null
      const r = await chamar('/nuvem/publicar/andamento', { obra_id: m.obra_id }).catch(() => null)
      return r && r.noar && typeof r.noar === 'object' ? r.noar : null
    },
    /** O app do Atlas está instalado na conta do GitHub do dono? null = não dá para saber (GitHub não ligado no computador). */
    async appInstalado() {
      const u = await rodarGh(['api', 'user', '--jq', '.login'], {})
      const dono = u && u.codigo === 0 ? String(u.saida || '').trim() : ''
      if (!PARTE.test(dono)) return null
      const r = await chamar('/nuvem/situacao', { dono })
      return r && typeof r.app_instalado === 'boolean' ? { app_instalado: r.app_instalado, instalar_url: r.instalar_url } : null
    },
    async situacao(repo) {
      if (!repoValido(repo)) throw new Error('nuvem-repo-invalido')
      return chamar('/nuvem/situacao', { repo })
    },
  }
}

/** Códigos de falha que a tela sabe explicar (o resto vira "desconhecido": nada de texto cru de erro na tela). */
const ERROS_LIGAR = new Set(['nuvem-claude-nao-autorizou', 'nuvem-repo-invalido', 'servidor-indisponivel', 'nuvem-sem-github', 'nuvem-segredo', 'nuvem-workflow', 'sem-internet'])

/**
 * Luiz (18/12/2026 11h06, obra APV do João): em que pé está a ligação de UMA obra com a nuvem, por regra fixa.
 * so-computador (a pessoa escolheu só o computador), ligada, sem-github (a obra ainda não foi para o GitHub), sem-claude (falta
 * autorizar o Claude para a nuvem), sem-app (falta liberar o app do Atlas no GitHub), ligando (o Atlas ainda vai tentar), falhou.
 */
function situacaoDaLigacao({ nuvemEscolhida, temRepo, ligada, claudeAutorizado, appInstalado, erro }) {
  if (!nuvemEscolhida) return { situacao: 'so-computador' }
  if (ligada) return { situacao: 'ligada' }
  if (!temRepo) return { situacao: 'sem-github' }
  if (!claudeAutorizado) return { situacao: 'sem-claude' }
  if (appInstalado === false) return { situacao: 'sem-app' }
  if (erro) return { situacao: 'falhou', erro: ERROS_LIGAR.has(erro) ? erro : 'desconhecido' }
  return { situacao: 'ligando' }
}

module.exports = { criarNuvem, tokenDaSaida, WORKFLOW_VERSAO, situacaoDaLigacao }
