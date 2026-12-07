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
const TOKEN_RE = /sk-ant-oat\d{2}-[A-Za-z0-9_-]{20,400}/
const PARTE = /^[A-Za-z0-9](?:[A-Za-z0-9._-]{0,99})$/
const repoValido = (r) => typeof r === 'string' && r.split('/').length === 2 && r.split('/').every((x) => PARTE.test(x) && !x.includes('..'))

function tokenDaSaida(saida) {
  if (typeof saida !== 'string') return null
  const m = saida.match(TOKEN_RE)
  return m ? m[0] : null
}

/** deps: { dados (pasta <userData>\nuvem), cofre, rodarClaude(args, opções), rodarGh(args, { entrada }), chamar(rota, corpo) (servidor do Atlas), agora } */
const CHAVE_COFRE = 'atlas/claude-nuvem'

function criarNuvem({ dados, cofre, rodarClaude, rodarGh, chamar, api = process.env.ATLAS_API_URL, agora = () => new Date() }) {
  const arquivo = () => path.join(dados, 'config.json')
  const marca = (dir) => path.join(dir, '.atlas', 'nuvem.json')

  const config = () => {
    try {
      const j = JSON.parse(fs.readFileSync(arquivo(), 'utf8'))
      const escolha = ESCOLHAS.includes(j.escolha) ? j.escolha : null
      return { escolha, ligada: escolha === 'nuvem' }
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

  async function segredo(nome, repo, valor) {
    const r = await rodarGh(['secret', 'set', nome, '--repo', repo], { entrada: valor })
    if (!r || r.codigo !== 0) throw new Error('nuvem-github-recusou')
  }

  return {
    config,
    escolher(escolha) {
      if (!ESCOLHAS.includes(escolha)) throw new Error('escolha-invalida')
      fs.mkdirSync(dados, { recursive: true })
      const tmp = `${arquivo()}.${process.pid}.tmp`
      fs.writeFileSync(tmp, JSON.stringify({ versao: 1, escolha, ligada: escolha === 'nuvem', em: agora().toISOString() }) + '\n')
      fs.renameSync(tmp, arquivo())
      return config()
    },
    /** O dono autoriza o Claude no navegador (login oficial do Claude Code). true = a chave está no cofre. */
    async autorizarClaude() {
      let token = null
      try { const r = await rodarClaude(['setup-token'], { timeoutMs: 10 * 60_000, maxSaida: 200_000 }); token = r && r.codigo === 0 ? tokenDaSaida(r.saida) : null } catch { token = null }
      if (!token) throw new Error('nuvem-claude-nao-autorizou')
      try { await cofre.guardar(CHAVE_COFRE, token) } finally { token = null }
      return true
    },
    async claudeAutorizado() { try { return !!tokenDaSaida(await cofre.ler(CHAVE_COFRE)) } catch { return false } },
    /** Desligar a nuvem neste computador também apaga a chave do cofre (as obras já ligadas continuam com a delas no GitHub). */
    async esquecerClaude() { try { await cofre.apagar(CHAVE_COFRE) } catch { /* já não tinha */ } },
    obraLigada(dir) {
      try { return !!JSON.parse(fs.readFileSync(marca(dir), 'utf8')).repo } catch { return false }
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
      // 3. A partida: o arquivo do GitHub Actions (sem segredo e sem as instruções dos agentes), pelo próprio GitHub.
      await instalarWorkflow(repo)
      // 4. A marca na obra (sem segredo).
      fs.mkdirSync(path.join(dir, '.atlas'), { recursive: true })
      fs.writeFileSync(marca(dir), JSON.stringify({ versao: 1, repo, obra_id: r.obra_id, ligadaEm: agora().toISOString() }) + '\n')
      return { ok: true, instalar_url: typeof r.instalar_url === 'string' && r.instalar_url.startsWith('https://github.com/apps/') ? r.instalar_url : null }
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

module.exports = { criarNuvem, tokenDaSaida }
