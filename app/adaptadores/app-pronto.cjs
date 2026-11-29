// M82 — "Montar como obra": o app pronto que é do cliente vira uma obra nova em Atlas\Obras (Windows) ou ~/Atlas/Obras (Mac).
//
// O QUE FAZ
//  montar(segmento, nome): lê a credencial deste computador no cofre, pede ao servidor os arquivos do app (/apps-prontos/entregar:
//    o servidor confere se o app é desta licença e já põe o aviso de licença e a marca d'água do cliente), cria a pasta da obra
//    (nome livre: barbearia, barbearia-2...) e grava arquivo a arquivo. Devolve { pasta, nome }.
//
// DEFESAS
//  - O caminho de cada arquivo é conferido parte a parte (nada de "..", absoluto, "\", ":", ponto inicial fora de .gitignore e afins)
//    e passa por caminhoSeguro (dentro da obra, sem link). Arquivo criado com 'wx' (nunca sobrescreve).
//  - Instruções de agente (CLAUDE.md, .claude/, .mcp.json) NUNCA entram na obra: o kit é entregue por obra, não fica no disco.
//  - Tudo ou nada: qualquer arquivo recusado ou erro de gravação apaga a pasta criada nesta tentativa.
//  - Limites: 600 arquivos, 20 MB cada, 60 MB no total.
//
// COMO TESTAR: `node --test app/adaptadores/app-pronto.teste.cjs`. No Atlas: Apps prontos → um app que é seu → "Montar como obra":
// aparece a pasta da obra com o código do app; os arquivos .ts/.tsx/.html/.css/.md começam com o aviso de licença.
'use strict'
const fs = require('node:fs')
const path = require('node:path')
const { caminhoSeguro } = require('../seguro.cjs')

const SEGMENTOS = ['barbearia', 'restaurante', 'mercearia', 'academia']
const CHAVE_COFRE = 'atlas/dispositivo'
const PARTE_OK = /^[A-Za-z0-9_@][A-Za-z0-9_.@-]{0,99}$/
const PONTO_OK = /^\.[A-Za-z0-9][A-Za-z0-9_.-]{0,40}$/
const FORA = new Set(['claude.md', 'claude.local.md', '.claude', '.mcp.json', '.git', 'node_modules'])
const MAX_ARQUIVOS = 600
const MAX_ARQUIVO = 20 * 1024 * 1024
const MAX_TOTAL = 60 * 1024 * 1024

function caminhoOk(c) {
  if (typeof c !== 'string' || !c || c.length > 300 || c.startsWith('/')) return false
  return c.split('/').every((p) => p !== '.' && p !== '..' && (PARTE_OK.test(p) || PONTO_OK.test(p)))
}
const ficaFora = (c) => c.split('/').some((p) => FORA.has(p.toLowerCase()))

// Mandar uma obra para a prateleira (só o administrador; o servidor confere): nunca vão instruções de agente, segredos, a
// ligação com o ar (Vercel, registro do Atlas) nem lixo de build. O app da prateleira é construído até antes de ir ao ar:
// quem compra coloca no ar com as contas dele.
const FORA_DO_ENVIO = /(^|\/)(claude\.md|claude\.local\.md|\.claude|\.mcp\.json|\.env(\..*)?|\.vercel|\.atlas|\.git|node_modules|dist|\.supabase|\.temp)(\/|$)/i
const BINARIO = /\.(png|jpe?g|webp|gif|ico|woff2?|ttf|otf)$/i
const MAX_ENVIO = 8 * 1024 * 1024

function listarObra(dir, base = '', acc = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const rel = base ? `${base}/${e.name}` : e.name
    if (FORA_DO_ENVIO.test(rel) || e.isSymbolicLink()) continue
    if (e.isDirectory()) listarObra(path.join(dir, e.name), rel, acc)
    else if (e.isFile()) acc.push(rel)
    if (acc.length > MAX_ARQUIVOS) throw new Error('obra-grande-demais')
  }
  return acc
}

/** deps: { raiz, obras (criarObras), servidor (criarServidor), cofre, hash () => hex }. */
function criarAppPronto({ raiz, obras, servidor, cofre, hash }) {
  async function credencial() {
    let ativ = null
    try { ativ = JSON.parse((await cofre.ler(CHAVE_COFRE)) || 'null') } catch { ativ = null }
    if (!ativ || typeof ativ.token !== 'string' || !ativ.token) throw new Error('nao-ativado')
    return { corpo: { email: String(ativ.email || ''), computador_hash: await hash() }, cab: { 'X-Atlas-Dispositivo': ativ.token } }
  }
  async function postar(rota, extra, c) {
    const r = await servidor.postar(rota, { ...c.corpo, ...extra }, c.cab)
    let corpo = null
    try { corpo = JSON.parse(r.corpo) } catch { corpo = null }
    if (r.status !== 200) throw new Error(corpo && typeof corpo.mensagem === 'string' ? corpo.mensagem.slice(0, 400) : 'servidor-indisponivel')
    return corpo
  }
  return {
    /** Só o administrador do Atlas (o servidor confere). Devolve { segmento, arquivos }. */
    async enviarParaPrateleira(pasta, segmento) {
      if (!SEGMENTOS.includes(segmento)) throw new Error('segmento-invalido')
      const obra = caminhoSeguro(raiz, String(pasta))
      const lista = listarObra(obra)
      if (lista.length === 0) throw new Error('obra-vazia')
      const c = await credencial()
      await postar('/apps-prontos/envio/iniciar', { segmento }, c)
      for (const rel of lista) {
        const dados = fs.readFileSync(caminhoSeguro(obra, ...rel.split('/')))
        if (dados.length > MAX_ENVIO) throw new Error('arquivo-grande-demais')
        const bin = BINARIO.test(rel)
        await postar('/apps-prontos/envio/arquivo', { segmento, caminho: rel, conteudo: bin ? dados.toString('base64') : dados.toString('utf8'), base64: bin }, c)
      }
      const r = await postar('/apps-prontos/envio/publicar', { segmento }, c)
      return { segmento, arquivos: Number(r && r.arquivos) || lista.length }
    },
    async montar(segmento, nome) {
      if (!SEGMENTOS.includes(segmento)) throw new Error('segmento-invalido')
      let ativ = null
      try { ativ = JSON.parse((await cofre.ler(CHAVE_COFRE)) || 'null') } catch { ativ = null }
      if (!ativ || typeof ativ.token !== 'string' || !ativ.token) throw new Error('nao-ativado')
      const r = await servidor.postar('/apps-prontos/entregar', { email: String(ativ.email || ''), computador_hash: await hash(), segmento }, { 'X-Atlas-Dispositivo': ativ.token })
      let corpo = null
      try { corpo = JSON.parse(r.corpo) } catch { corpo = null }
      if (r.status !== 200) throw new Error(corpo && typeof corpo.mensagem === 'string' ? corpo.mensagem.slice(0, 400) : 'servidor-indisponivel')
      const lista = corpo && Array.isArray(corpo.arquivos) ? corpo.arquivos : null
      if (!lista || lista.length === 0 || lista.length > MAX_ARQUIVOS) throw new Error('app-invalido')
      // Confere tudo ANTES de criar a pasta.
      let total = 0
      const arquivos = []
      for (const a of lista) {
        if (!a || !caminhoOk(a.caminho) || typeof a.conteudo !== 'string') throw new Error('app-invalido')
        if (ficaFora(a.caminho)) continue
        const dados = a.base64 === true ? Buffer.from(a.conteudo, 'base64') : Buffer.from(a.conteudo, 'utf8')
        if (dados.length > MAX_ARQUIVO) throw new Error('app-invalido')
        total += dados.length
        if (total > MAX_TOTAL) throw new Error('app-invalido')
        arquivos.push({ partes: a.caminho.split('/'), dados })
      }
      const { pasta } = await obras.criarSubpasta(nome)
      const obra = caminhoSeguro(raiz, pasta)
      try {
        for (const a of arquivos) {
          let dir = obra
          for (const p of a.partes.slice(0, -1)) {
            dir = caminhoSeguro(obra, path.relative(obra, path.join(dir, p)))
            try { fs.mkdirSync(dir) } catch (e) { if (e.code !== 'EEXIST') throw e }
          }
          fs.writeFileSync(caminhoSeguro(obra, ...a.partes), a.dados, { flag: 'wx' })
        }
      } catch (e) {
        fs.rmSync(obra, { recursive: true, force: true })
        throw e
      }
      return { pasta, nome: String(nome) }
    },
  }
}

module.exports = { criarAppPronto, caminhoOk }
