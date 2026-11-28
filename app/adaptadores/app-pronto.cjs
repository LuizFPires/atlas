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

/** deps: { raiz, obras (criarObras), servidor (criarServidor), cofre, hash () => hex }. */
function criarAppPronto({ raiz, obras, servidor, cofre, hash }) {
  return {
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
