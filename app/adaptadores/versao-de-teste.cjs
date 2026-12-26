// "Ver como ficou" (Luiz, 26/12/2026 06h36, FIO): a tela abriu "O sistema ainda não está ligado ao banco." O sistema no ar estava
// certo: o endereço e a chave PÚBLICA do banco só existem na hospedagem, e o dist que a obra monta neste computador sai sem eles.
// Aqui o Atlas monta a versão de teste com essas configurações e só então abre.
//  - Obra que já foi ao ar: banco de verdade (o mesmo do sistema no ar), com a chave pública. A secreta nunca entra.
//  - Obra que ainda não foi ao ar: os registros de exemplo da fundação, quando ela tem; sem eles, monta sem banco.
//  - Não deu para ler a configuração ou a montagem falhou: diz o motivo, em vez de abrir uma tela quebrada.
//  - Nada vai para arquivo: os valores ficam só no ambiente da montagem. Nada mudou desde a última: não monta de novo.
// COMO TESTAR: node --test app/adaptadores/versao-de-teste.teste.cjs
'use strict'
const childProcess = require('node:child_process')
const fs = require('node:fs')
const path = require('node:path')
const { caminhoSeguro } = require('../seguro.cjs')

/** "npm run build" sem travar o app. Devolve o código de saída (null = passou do tempo ou não começou). */
function rodarBuildPadrao(dir, configuracoes, { plataforma = process.platform, limiteMs = 5 * 60_000 } = {}) {
  const win = plataforma === 'win32'
  return new Promise((ok) => {
    let p
    try { p = childProcess.spawn(win ? 'npm.cmd' : 'npm', ['run', 'build'], { cwd: dir, env: { ...process.env, ...configuracoes }, windowsHide: true, shell: win, detached: !win, stdio: 'ignore' }) } catch { ok(null); return }
    const t = setTimeout(() => {
      try { if (win) childProcess.spawnSync('taskkill', ['/pid', String(p.pid), '/T', '/F'], { windowsHide: true }); else process.kill(-p.pid, 'SIGKILL') } catch { /* já saiu */ }
      ok(null)
    }, limiteMs)
    p.once('error', () => { clearTimeout(t); ok(null) })
    p.once('exit', (c) => { clearTimeout(t); ok(c) })
  })
}

const temBuild = (dir) => { try { return typeof JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8')).scripts.build === 'string' } catch { return false } }
const temAmostra = (dir) => { try { return fs.existsSync(path.join(dir, 'src', 'lib', 'amostra.ts')) && /VITE_ATLAS_AMOSTRA/.test(fs.readFileSync(path.join(dir, 'src', 'lib', 'supabase.ts'), 'utf8')) } catch { return false } }
const estadoDoDist = (dir) => { try { const st = fs.statSync(path.join(dir, 'dist', 'index.html')); return `${st.size}:${st.mtimeMs}` } catch { return null } }

/** As configurações públicas para montar a obra neste computador: { env, motivo } (motivo null = pode montar). */
async function ambienteDeTeste(dir, { token, lerConfiguracao }) {
  const chave = await Promise.resolve().then(token).catch(() => null)
  const cfg = await lerConfiguracao(dir, { token: chave })
  if (cfg.motivo === 'sem-banco') return { env: temAmostra(dir) ? { VITE_ATLAS_AMOSTRA: '1' } : {}, motivo: null }
  return cfg
}
const configuracaoDoKit = (kitDir) => (dir, o) => require(path.join(kitDir, 'hooks', 'contas-teste.cjs')).configuracoesPublicas(dir, o)

function criarVersaoDeTeste({ raiz, kitDir = null, token = async () => null, servir, configurar = null, impressao = null, rodarBuild = rodarBuildPadrao }) {
  const doKit = (arquivo) => require(path.join(kitDir, 'hooks', arquivo))
  const lerConfiguracao = configurar || configuracaoDoKit(kitDir)
  const impressaoDe = impressao || ((dir, env) => { try { return doKit('ao-vivo.cjs').impressaoDaObra(dir, env) } catch { return null } })
  const prontas = new Map() // pasta → { impressao, dist }
  const montando = new Map() // pasta → promessa (dois toques: uma montagem só)

  async function preparar(pasta) {
    const dir = caminhoSeguro(raiz, pasta)
    if (!temBuild(dir)) return
    // Obra que ainda não montou nada (sem dist e sem as peças instaladas): não há o que ver. O servidor responde 'sem-teste'.
    if (!estadoDoDist(dir) && !fs.existsSync(path.join(dir, 'node_modules'))) return
    const { env, motivo } = await ambienteDeTeste(dir, { token, lerConfiguracao })
    if (motivo) throw new Error(motivo === 'sem-conta' ? 'teste-sem-conta' : 'teste-sem-banco')
    const agora = impressaoDe(dir, env)
    const ja = prontas.get(pasta)
    if (agora && ja && ja.impressao === agora && ja.dist && ja.dist === estadoDoDist(dir)) return
    prontas.delete(pasta)
    if (await rodarBuild(dir, env) !== 0) throw new Error('teste-nao-montou')
    // A obra pode ter mexido no código durante a montagem: só reaproveita se ficou igual.
    if (agora && impressaoDe(dir, env) === agora) prontas.set(pasta, { impressao: agora, dist: estadoDoDist(dir) })
  }

  return {
    /** Monta (se precisar) e devolve o endereço local. Lança 'teste-sem-conta' | 'teste-sem-banco' | 'teste-nao-montou' | 'sem-teste'. */
    async abrir(pasta) {
      pasta = String(pasta)
      let p = montando.get(pasta)
      if (!p) { p = preparar(pasta).finally(() => montando.delete(pasta)); montando.set(pasta, p) }
      await p
      return servir.abrir(pasta)
    },
  }
}

module.exports = { criarVersaoDeTeste, ambienteDeTeste, configuracaoDoKit, temAmostra, rodarBuildPadrao }
