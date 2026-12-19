// Teste grátis novo (Luiz, 19/12/2026; desenho em docs/superpowers/specs/2026-12-19-degustacao-local-design.md).
// Só para quem chegou pelo teste grátis do site (a tela decide: src/app/teste-gratis.ts). Faz as telas do protótipo funcionarem
// de verdade NO COMPUTADOR da pessoa, sem GitHub, Vercel, Supabase nem servidor do Atlas:
//   - o Claude só MARCA as telas com atributos data-* (sem script) e inventa os dados de exemplo;
//   - o motor fixo (degustacao/atlas-teste.js) guarda e mostra os dados;
//   - um servidor pequeno, só enquanto a tela do teste está aberta, entrega o sisteminha ao Atlas e ao celular no mesmo Wi-Fi,
//     num endereço com código aleatório. Os dados ficam em <obra>/degustacao/dados.json e são só de experimentar.
// Mora em degustacao/, separado da obra: sem PLAN.md, para a obra continuar parada em "Ligar as contas" (fase-obra.ts).
const crypto = require('node:crypto')
const fs = require('node:fs')
const http = require('node:http')
const os = require('node:os')
const path = require('node:path')
const { caminhoSeguro } = require('../seguro.cjs')
const { pastaDaObra, gravarAtomico, lerTexto, lerJson } = require('./obra-fs.cjs')
const { REGRA_CONTEUDO_CLIENTE, blocoDoCliente, umaLinha, extrairJson, garantirSubpasta } = require('./projeto-comum.cjs')

const MOTOR = path.join(__dirname, 'degustacao', 'atlas-teste.js')
const MAX_HTML = 500_000
const MAX_DADOS = 2_000_000
const MAX_COLECOES = 40
const MAX_REGISTROS = 2000
const MAX_CAMPOS = 40
const MAX_VALOR = 2000
const LOTE = 5
const LOTES_JUNTOS = 3
const ID_TELA = /^[a-z0-9][a-z0-9-]{0,40}$/
const NOME_COLECAO = /^[a-z][a-z0-9_]{0,40}$/
const NOME_CAMPO = /^[a-zA-Z][a-zA-Z0-9_]{0,40}$/
const ID_REGISTRO = /^[a-z0-9]{1,40}$/
const PERIGOSO = /<\s*(script|iframe|object|embed|base|meta|link)\b/i

/** Dados do teste (vindos do Claude ou do sisteminha): só coleções de registros com texto curto. Fora disso, null. */
function dadosValidos(obj) {
  if (!obj || typeof obj !== 'object' || !obj.colecoes || typeof obj.colecoes !== 'object' || Array.isArray(obj.colecoes)) return null
  const colecoes = {}
  for (const [nome, lista] of Object.entries(obj.colecoes).slice(0, MAX_COLECOES)) {
    if (!NOME_COLECAO.test(nome) || !Array.isArray(lista)) continue
    colecoes[nome] = []
    const ids = new Set()
    for (const r of lista.slice(0, MAX_REGISTROS)) {
      if (!r || typeof r !== 'object' || Array.isArray(r)) continue
      const reg = {}
      for (const [campo, v] of Object.entries(r).slice(0, MAX_CAMPOS + 1)) {
        if (campo === 'id' || !NOME_CAMPO.test(campo)) continue
        if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') reg[campo] = String(v).slice(0, MAX_VALOR)
      }
      let id = typeof r.id === 'string' && ID_REGISTRO.test(r.id) && !ids.has(r.id) ? r.id : ''
      while (!id || ids.has(id)) id = crypto.randomBytes(5).toString('hex')
      ids.add(id)
      colecoes[nome].push({ id, ...reg })
    }
  }
  return { colecoes }
}

/** Telas marcadas pelo Claude: só as pedidas, sem script nem nada perigoso. A tela que voltar torta fica de fora (o Atlas usa a original). */
function telasMarcadasDoJson(obj, idsPedidos) {
  const pedidos = new Set(idsPedidos)
  const saida = new Map()
  for (const t of Array.isArray(obj && obj.telas) ? obj.telas : []) {
    if (!t || typeof t.id !== 'string' || !pedidos.has(t.id) || saida.has(t.id)) continue
    if (typeof t.html !== 'string' || !t.html || t.html.length > MAX_HTML || PERIGOSO.test(t.html) || t.html.includes('\0')) continue
    saida.set(t.id, t.html)
  }
  return saida
}

/** Endereço do computador na rede de casa ou do escritório (para o celular no mesmo Wi-Fi). Sem rede: null. */
function ipDaRede(interfaces = os.networkInterfaces()) {
  const privado = (ip) => /^10\./.test(ip) || /^192\.168\./.test(ip) || /^172\.(1[6-9]|2\d|3[01])\./.test(ip)
  const todos = []
  for (const lista of Object.values(interfaces || {})) for (const i of lista || []) if (i && !i.internal && (i.family === 'IPv4' || i.family === 4)) todos.push(i.address)
  return todos.find(privado) || null
}

const escapar = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])

/** A página do sisteminha: cada tela numa seção, o aviso de teste e o motor do Atlas. */
function montarIndex({ nome, telas }) {
  const secoes = telas.map((t) => `<section class="atlas-tela" id="tela-${t.id}" data-aparelho="${t.aparelho === 'computador' ? 'computador' : 'celular'}" hidden>\n${t.html}\n</section>`).join('\n')
  return `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapar(nome || 'Seu sistema')} · teste grátis</title>
<style>
*{box-sizing:border-box}body{margin:0}
.atlas-tela[data-aparelho="celular"]{max-width:430px;margin:0 auto;min-height:100vh}
#atlas-faixa{position:sticky;top:0;z-index:50;background:#2a2410;color:#e9c46a;font:13px system-ui,sans-serif;padding:7px 12px;text-align:center}
#atlas-aviso{position:fixed;left:50%;bottom:24px;transform:translate(-50%,20px);opacity:0;transition:.2s;background:#14161a;color:#fff;font:14px system-ui,sans-serif;padding:10px 16px;border-radius:12px;z-index:60;pointer-events:none}
#atlas-aviso.mostra{opacity:1;transform:translate(-50%,0)}
</style></head><body>
<div id="atlas-faixa">Teste grátis · o que você digitar aqui é só para experimentar</div>
${secoes}
<script src="atlas-teste.js"></script>
</body></html>
`
}

function pedidoDados(nome, relato, telas, exemplos) {
  return [
    REGRA_CONTEUDO_CLIENTE,
    'TESTE GRÁTIS DO ATLAS: as telas abaixo vão funcionar de verdade no computador do cliente, com dados de exemplo. Monte os DADOS DE EXEMPLO.',
    '- Crie as coleções que essas telas usam (ex.: clientes, horarios, servicos), com nomes em minúsculas, sem acento, com _ no lugar de espaço.',
    '- Em cada coleção, de 3 a 8 registros realistas, com os campos que as telas mostram (nomes de campo sem acento, ex.: nome, telefone, data, hora, valor). Valores sempre como texto curto.',
    '- Use as MESMAS pessoas, produtos, valores e datas dos exemplos abaixo, quando houver.',
    'Responda SOMENTE com um objeto JSON, sem texto antes nem depois: {"colecoes":{"clientes":[{"nome":"Ana Souza","telefone":"(31) 99999-1234"}]}}',
    '',
    'Nome do sistema:', ...blocoDoCliente(nome, '(sem nome)'),
    '', 'Telas do teste:', ...telas.map((t) => `- ${t.id} (${t.aparelho === 'computador' ? 'computador' : 'celular'}): ${t.nome}`),
    ...(exemplos.length ? ['', 'Exemplos da obra:', ...exemplos.map((e) => `- ${e}`)] : []),
    '', 'Relato do cliente:', ...blocoDoCliente(relato, '(sem relato)'),
  ].join('\n')
}

function pedidoMarcar(lote, todas, colecoes) {
  return [
    REGRA_CONTEUDO_CLIENTE,
    'TESTE GRÁTIS DO ATLAS: faça estas telas do protótipo FUNCIONAREM, sem mudar o visual. Devolva o MESMO HTML de cada tela, só acrescentando atributos (e, se faltar, o name dos campos):',
    '- href="#tela-<id>" ou data-ir="<id>": leva para outra tela. Só para as telas da lista "Telas do teste".',
    '- data-lista="<coleção>" no elemento que contém os itens; dentro dele deixe UM item modelo com data-item, com {{campo}} onde vai cada valor (apague os outros itens repetidos).',
    '- data-detalhe="<coleção>" na área que mostra um registro aberto, com {{campo}}.',
    '- <form data-salvar="<coleção>" data-depois="<id da tela para onde volta>"> com cada campo com name="<campo>"; o botão de enviar é type="submit".',
    '- data-apagar data-depois="<id>" no botão de apagar do detalhe; data-contar="<coleção>" num número de total; data-somar="<coleção>:<campo>" num total em dinheiro; data-buscar="<coleção>" no campo de busca.',
    '- data-com-o-plano em botões, links e menus que levam a telas fora da lista ou que precisam de serviço de fora (pagamento, e-mail, WhatsApp, login com Google, mapa, câmera).',
    '- NUNCA escreva script, onclick ou qualquer on*=, javascript:, iframe, link externo ou imagem externa. Não mude cores, textos fixos nem a arrumação.',
    'Responda SOMENTE com um objeto JSON, sem texto antes nem depois: {"telas":[{"id":"<id>","html":"<o html marcado>"}]}',
    '',
    'Telas do teste (ids que existem):', ...todas.map((t) => `- ${t.id}: ${t.nome}`),
    '', 'Coleções e campos dos dados:', ...Object.entries(colecoes).map(([n, l]) => `- ${n}: ${[...new Set(l.flatMap((r) => Object.keys(r).filter((k) => k !== 'id')))].join(', ')}`),
    '', 'Telas para marcar agora (HTML do protótipo):',
    ...lote.flatMap((t) => [`=== tela ${t.id} (${t.aparelho === 'computador' ? 'computador' : 'celular'}) ===`, t.html]),
  ].join('\n')
}

function criarDegustacao({ raiz, disparo, telasAtuais, exemplos = () => [], nomeDaObra = () => '', relato = () => '', rede = () => os.networkInterfaces() }) {
  const andamento = new Map() // pasta -> { fase, feitas, total, erro? }
  const construindo = new Map()
  let servidor = null // { pasta, token, porta, srv }
  const arq = (pasta, nome) => caminhoSeguro(raiz, pasta, 'degustacao', nome)

  function pronta(pasta) {
    try { const j = lerJson(arq(pasta, 'telas.json')); return j && Array.isArray(j.telas) ? j : null } catch { return null }
  }

  async function trabalho(pasta) {
    const telas = (await telasAtuais(pasta)).filter((t) => t && ID_TELA.test(t.id) && typeof t.html === 'string')
    if (!telas.length) throw new Error('sem-telas')
    const passo = { fase: 'construindo', feitas: 0, total: telas.length }
    andamento.set(pasta, passo)
    const nome = String(nomeDaObra(pasta) || '')
    let ex = []
    try { ex = (exemplos(pasta) || []).filter((x) => typeof x === 'string').slice(0, 12) } catch { ex = [] }
    const textoRelato = (() => { try { return String(relato(pasta) || '').slice(0, 20_000) } catch { return '' } })()
    const resposta = await disparo.perguntar(pasta, pedidoDados(nome, textoRelato, telas, ex), { ferramentas: false, timeoutMs: 300_000, tipo: 'teste grátis · dados' })
    const iniciais = dadosValidos(extrairJson(resposta, 'objeto')) || { colecoes: {} }

    const marcadas = new Map()
    const lotes = []
    for (let i = 0; i < telas.length; i += LOTE) lotes.push(telas.slice(i, i + LOTE))
    let proximo = 0
    async function trabalhador() {
      while (proximo < lotes.length) {
        const lote = lotes[proximo++]
        for (let tentativa = 0; tentativa < 2; tentativa++) {
          try {
            const r = telasMarcadasDoJson(extrairJson(await disparo.perguntar(pasta, pedidoMarcar(lote, telas, iniciais.colecoes), { ferramentas: false, timeoutMs: 600_000, maxSaida: 4_000_000, tipo: 'teste grátis · telas' }), 'objeto'), lote.map((t) => t.id))
            for (const [id, html] of r) marcadas.set(id, html)
            if (r.size === lote.length) break
          } catch (e) { if (e && /cota|sem-claude|nao-conectado/.test(String(e.message))) throw e }
        }
        passo.feitas += lote.length
      }
    }
    await Promise.all(Array.from({ length: Math.min(LOTES_JUNTOS, lotes.length) }, trabalhador))

    garantirSubpasta(raiz, pasta, 'degustacao')
    const finais = telas.map((t) => ({ id: t.id, nome: umaLinha(t.nome, 60, t.id), aparelho: t.aparelho === 'computador' ? 'computador' : 'celular', html: marcadas.get(t.id) || t.html }))
    gravarAtomico(arq(pasta, 'atlas-teste.js'), fs.readFileSync(MOTOR, 'utf8'))
    gravarAtomico(arq(pasta, 'index.html'), montarIndex({ nome, telas: finais }))
    // Refazer (a pessoa mudou o protótipo) não apaga o que ela já digitou.
    if (!fs.existsSync(arq(pasta, 'dados.json'))) gravarAtomico(arq(pasta, 'dados.json'), JSON.stringify(iniciais))
    gravarAtomico(arq(pasta, 'telas.json'), JSON.stringify({ versao: 1, quando: new Date().toISOString(), telas: finais.map(({ id, nome: n, aparelho }) => ({ id, nome: n, aparelho, funciona: marcadas.has(id) })) }))
  }

  function responder(res, status, corpo, tipo = 'text/plain; charset=utf-8') {
    res.writeHead(status, {
      'Content-Type': tipo,
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; connect-src 'self'; form-action 'none'; base-uri 'none'",
    })
    res.end(corpo)
  }

  function atender(req, res) {
    const s = servidor
    const url = String(req.url || '').split('?')[0]
    if (!s || !url.startsWith(`/${s.token}/`)) return responder(res, 404, 'não encontrado')
    const resto = url.slice(s.token.length + 2)
    try {
      if (req.method === 'GET' && (resto === '' || resto === 'index.html')) return responder(res, 200, lerTexto(arq(s.pasta, 'index.html'), MAX_HTML * 40), 'text/html; charset=utf-8')
      if (req.method === 'GET' && resto === 'atlas-teste.js') return responder(res, 200, lerTexto(arq(s.pasta, 'atlas-teste.js'), 200_000), 'text/javascript; charset=utf-8')
      if (req.method === 'GET' && resto === 'dados') return responder(res, 200, lerTexto(arq(s.pasta, 'dados.json'), MAX_DADOS), 'application/json; charset=utf-8')
      if (req.method === 'PUT' && resto === 'dados') {
        let tam = 0
        const partes = []
        req.on('data', (c) => { tam += c.length; if (tam > MAX_DADOS) { req.destroy(); return } partes.push(c) })
        req.on('end', () => {
          if (tam > MAX_DADOS) return
          let d = null
          try { d = dadosValidos(JSON.parse(Buffer.concat(partes).toString('utf8'))) } catch { d = null }
          if (!d) return responder(res, 400, 'dados-invalidos')
          try { gravarAtomico(arq(s.pasta, 'dados.json'), JSON.stringify(d)) } catch { return responder(res, 500, 'nao-gravou') }
          responder(res, 204, '')
        })
        return undefined
      }
    } catch { return responder(res, 404, 'não encontrado') }
    return responder(res, 404, 'não encontrado')
  }

  return {
    /** Onde está o teste desta obra: nada, construindo (n de N), pronto (com as telas) ou erro. */
    async estado(pasta) {
      pasta = String(pasta)
      pastaDaObra(raiz, pasta)
      const a = andamento.get(pasta)
      if (a) return { ...a }
      const p = pronta(pasta)
      return p ? { fase: 'pronto', telas: p.telas } : { fase: 'nada' }
    },

    /** Faz as telas do protótipo funcionarem. Chamar de novo durante a construção devolve a mesma. */
    construir(pasta) {
      pasta = String(pasta)
      pastaDaObra(raiz, pasta)
      const rodando = construindo.get(pasta)
      if (rodando) return rodando
      const t = trabalho(pasta)
        .then(() => { andamento.delete(pasta); return { fase: 'pronto', telas: (pronta(pasta) || { telas: [] }).telas } })
        .catch((e) => { andamento.set(pasta, { fase: 'erro', feitas: 0, total: 0, erro: String((e && e.message) || 'erro') }); throw e })
        .finally(() => construindo.delete(pasta))
      construindo.set(pasta, t)
      return t
    },

    /** Liga o servidor do teste desta obra (um por vez) e devolve os endereços: o do Atlas e o do celular no mesmo Wi-Fi. */
    async abrir(pasta) {
      pasta = String(pasta)
      pastaDaObra(raiz, pasta)
      if (!pronta(pasta)) throw new Error('teste-nao-pronto')
      if (servidor && servidor.pasta !== pasta) await this.fechar()
      if (!servidor) {
        const token = crypto.randomBytes(16).toString('hex')
        const srv = http.createServer(atender)
        srv.requestTimeout = 30_000
        await new Promise((ok, falha) => { srv.once('error', falha); srv.listen(0, '0.0.0.0', ok) })
        servidor = { pasta, token, porta: srv.address().port, srv }
      }
      const { token, porta } = servidor
      let ip = null
      try { ip = ipDaRede(rede()) } catch { ip = null }
      return { local: `http://127.0.0.1:${porta}/${token}/`, rede: ip ? `http://${ip}:${porta}/${token}/` : null }
    },

    /** Desliga o servidor do teste (ao sair da tela). */
    async fechar() {
      const s = servidor
      servidor = null
      if (s) await new Promise((ok) => { s.srv.close(() => ok()); s.srv.closeAllConnections?.() })
    },
  }
}

module.exports = { criarDegustacao, dadosValidos, telasMarcadasDoJson, ipDaRede, montarIndex }
