// "Hoje" de verdade (Luiz, 26/12/2026 09h00, FIO): "precisamos garantir que o que o Atlas mostra como sendo as telas atuais são DE
// FATO as telas atuais". O sistema atrás do login não abria no endereço no ar, e o Atlas comparava dois DESENHOS do protótipo (um
// deles com telas que nunca foram construídas).
// Aqui o Atlas abre o sistema CONSTRUÍDO: tira uma cópia da versão pronta da obra (a main, nunca o trabalho pela metade), monta com
// os registros de exemplo da fundação e serve só neste computador. A pessoa já "entrou" (a sessão de exemplo do papel), sem senha.
//  - Obra sem os registros de exemplo: o endereço no ar, como antes (só as telas que abrem sem login).
//  - Nada muda na obra: a cópia mora em .atlas/fotos (fora do git) e sai assim que monta; fica só o resultado, por commit.
// COMO TESTAR: node --test app/adaptadores/telas-de-hoje.teste.cjs
'use strict'
const fs = require('node:fs')
const path = require('node:path')
const { caminhoSeguro } = require('../seguro.cjs')
const { temAmostra } = require('./versao-de-teste.cjs')

const CHAVE_SESSAO = 'atlas-amostra-sessao'
/** A sessão que a amostra (src/lib/amostra.ts da obra) guarda ao entrar como `papel`: o navegador das fotos já começa dentro. */
function sessaoDaAmostra(papel) {
  const p = String(papel || '').toLowerCase()
  if (!/^[a-z0-9_-]{1,30}$/.test(p)) return null
  const user = { id: `amostra-${p}`, email: `${p}@amostra.test`, aud: 'authenticated', role: 'authenticated', app_metadata: { papel: p, role: p, amostra: true }, user_metadata: { nome: `${p[0].toUpperCase()}${p.slice(1)} (amostra)` }, created_at: '2026-01-01T00:00:00Z' }
  return { [CHAVE_SESSAO]: JSON.stringify({ access_token: 'amostra', refresh_token: 'amostra', token_type: 'bearer', expires_in: 3600, user }) }
}

/** Os testes da obra não entram na cópia (o "vitest run" da obra varre as pastas e rodaria tudo em dobro). */
function tirarTestes(dir) {
  for (const x of fs.readdirSync(dir, { withFileTypes: true })) {
    const c = path.join(dir, x.name)
    if (x.isSymbolicLink()) continue
    if (x.isDirectory()) tirarTestes(c)
    else if (/\.(test|spec)\.[cm]?[jt]sx?$/.test(x.name)) fs.rmSync(c, { force: true })
  }
}

/** `git(args, {cwd})` → {codigo, saida}; `rodarBuild(dir, env)` → código; `servirPasta(dir)` → {sv, url}. */
function criarTelasDeHoje({ raiz, git, rodarBuild, servirPasta }) {
  const montando = new Map()
  const enderecoNoAr = (dir) => { try { const r = JSON.parse(fs.readFileSync(path.join(dir, '.atlas', 'no-ar.json'), 'utf8')); return typeof r.endereco === 'string' && /^https?:\/\//i.test(r.endereco) ? new URL(r.endereco).href : null } catch { return null } }

  async function commitPronto(dir) {
    for (const b of ['main', 'master', 'HEAD']) {
      const r = await git(['rev-parse', '--verify', '--quiet', `${b}^{commit}`], { cwd: dir })
      const s = r && r.codigo === 0 ? String(r.saida || '').trim() : ''
      if (/^[0-9a-f]{40,64}$/.test(s)) return s
    }
    return null
  }

  /** Monta a versão pronta com os registros de exemplo. Devolve a pasta montada. Lança 'fotos-nao-montou'. */
  async function montar(pasta, dir) {
    const sha = await commitPronto(dir)
    if (!sha) throw new Error('fotos-nao-montou')
    const fotos = caminhoSeguro(raiz, pasta, '.atlas', 'fotos')
    const pronta = path.join(fotos, sha.slice(0, 12))
    if (fs.existsSync(path.join(pronta, 'index.html'))) return pronta
    const codigo = path.join(fotos, 'codigo')
    const limpar = async () => { fs.rmSync(codigo, { recursive: true, force: true }); await git(['worktree', 'prune'], { cwd: dir }) }
    await limpar()
    fs.mkdirSync(fotos, { recursive: true })
    try {
      const r = await git(['worktree', 'add', '--detach', '--force', codigo, sha], { cwd: dir })
      if (!r || r.codigo !== 0 || !temAmostra(codigo)) throw new Error('fotos-nao-montou')
      tirarTestes(codigo)
      // As peças instaladas (node_modules) são as da obra: a cópia mora dentro dela e o Node procura para cima.
      if (await rodarBuild(codigo, { VITE_ATLAS_AMOSTRA: '1' }) !== 0 || !fs.existsSync(path.join(codigo, 'dist', 'index.html'))) throw new Error('fotos-nao-montou')
      for (const x of fs.readdirSync(fotos)) if (/^[0-9a-f]{12}$/.test(x)) fs.rmSync(path.join(fotos, x), { recursive: true, force: true })
      fs.renameSync(path.join(codigo, 'dist'), pronta)
      return pronta
    } finally { await limpar().catch(() => {}) }
  }

  return {
    /** Onde fotografar: { url, amostra, fechar } ou null (não há sistema para abrir). */
    async abrir(pasta) {
      pasta = String(pasta)
      const dir = caminhoSeguro(raiz, pasta)
      const noAr = enderecoNoAr(dir)
      if (temAmostra(dir)) {
        try {
          let p = montando.get(pasta)
          if (!p) { p = montar(pasta, dir).finally(() => montando.delete(pasta)); montando.set(pasta, p) }
          const { sv, url } = await servirPasta(await p)
          return { url: new URL(url).href, amostra: true, fechar: () => { try { sv.close() } catch { /* já fechou */ } } }
        } catch { /* não montou: tenta o endereço no ar */ }
      }
      return noAr ? { url: noAr, amostra: false, fechar: () => {} } : null
    },
  }
}

module.exports = { criarTelasDeHoje, sessaoDaAmostra }
