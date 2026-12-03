// Enviar a obra para outra pessoa (Luiz, 03/12/2026: "exportar o protótipo, design, nome… para o Elias prosseguir no Atlas dele").
// Só a FASE DE PROJETO (antes da construção: sem PLAN.md). O arquivo é um .zip com outro nome (EXTENSAO) e um atlas-obra.json.
//
// O QUE VAI: o protótipo inteiro (relato, mapa, todas as versões e a escolhida), o visual (design-system*.md, estilo/), a marca,
//   a planilha, os arquivos que o cliente entregou, as capacidades escolhidas e os testes da ideia. Só tipos de dado (LISTA).
// O QUE NUNCA VAI: segredo (.env e qualquer arquivo sem extensão de dado), .git, o kit (.claude), CLAUDE.md, PLAN/PRD/SPEC, o estado
//   desta máquina (.atlas fora da lista, .canteiro), node_modules, programa (.exe etc.). Contas ligadas, cada um liga as suas.
// AO RECEBER (o arquivo vem de outra pessoa: NÃO CONFIÁVEL): o mesmo leitor estrito do .zip de outra IA (zip-leitor.cjs: sem link,
//   sem zip64, sem cripto, sem sobreposição, CRC e tamanho reais); só caminhos da lista, parte a parte com nome limpo; imagem precisa
//   ter assinatura de imagem; "MZ"/ELF recusa; limites de tamanho; pasta nova (nunca escreve por cima: nome-2, nome-3…); qualquer
//   falha apaga a pasta nova inteira. Nada recebido é aberto nem executado; o HTML das telas só vive em iframe sem permissão.
'use strict'
const fs = require('node:fs')
const path = require('node:path')
const zlib = require('node:zlib')
const { listar, extrairEntrada, ErroZip, crc32 } = require('./zip-leitor.cjs')
const { nomeParaPasta } = require('./obras.cjs')

const EXTENSAO = '.atlas'
const MANIFESTO = 'atlas-obra.json'
const LIMITES = { arquivo: 25 * 1024 * 1024, total: 150 * 1024 * 1024, entradas: 3000, razao: 200, pisoRazao: 1024 * 1024, pacote: 160 * 1024 * 1024 }
const EXT_OK = new Set(['html', 'htm', 'css', 'md', 'json', 'txt', 'csv', 'png', 'jpg', 'jpeg', 'webp', 'gif', 'svg', 'pdf', 'xlsx', 'xls', 'docx', 'doc'])
const IMAGEM = { png: [0x89, 0x50, 0x4e, 0x47], jpg: [0xff, 0xd8, 0xff], jpeg: [0xff, 0xd8, 0xff], gif: [0x47, 0x49, 0x46], webp: [0x52, 0x49, 0x46, 0x46] }
/** Pastas da fase de projeto (tudo dentro delas, com extensão de dado) e arquivos soltos aceitos. */
const PASTAS = ['prototipo', 'marca', 'estilo', 'planilha', 'arquivos-do-cliente', '.atlas/testes']
const SOLTOS = [/^design-system(-\d+)?\.md$/i, /^telas\.md$/i, /^regras\.md$/i, /^\.atlas\/capacidades\.json$/]
const PROIBIDOS = /(^|\/)(claude\.md|claude\.local\.md|plan\.md|prd\.md|spec\.md|agents\.md|\.mcp\.json)$/i
const PARTE = /^[A-Za-z0-9_][A-Za-z0-9 ._()+-]{0,119}$/
const RESERVADO = /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i

const erro = (codigo) => Object.assign(new Error(codigo), { codigo })
const extDe = (rel) => { const m = /\.([a-z0-9]+)$/i.exec(rel); return m ? m[1].toLowerCase() : '' }

/** O caminho (com /) pode ir no pacote? Mesma regra para enviar e para receber. */
function caminhoAceito(rel) {
  if (typeof rel !== 'string' || !rel || rel.length > 300 || rel.includes('\\') || rel.startsWith('/') || /[\0:]/.test(rel)) return false
  const partes = rel.split('/')
  if (partes.some((p) => p === '' || p === '.' || p === '..' || !(PARTE.test(p) || p === '.atlas') || RESERVADO.test(p) || /[. ]$/.test(p))) return false
  if (PROIBIDOS.test(rel) || !EXT_OK.has(extDe(rel))) return false
  if (SOLTOS.some((re) => re.test(rel))) return true
  return PASTAS.some((d) => rel.startsWith(`${d}/`))
}

/** Conteúdo bate com o tipo? Programa nunca; imagem precisa ter a assinatura de imagem. */
function conteudoAceito(rel, buf) {
  if ((buf[0] === 0x4d && buf[1] === 0x5a) || (buf[0] === 0x7f && buf[1] === 0x45 && buf[2] === 0x4c && buf[3] === 0x46)) return false
  const sig = IMAGEM[extDe(rel)]
  return !sig || sig.every((b, i) => buf[i] === b)
}

/** .zip mínimo (deflate quando ajuda), no formato que o zip-leitor aceita. entradas: [{ nome, dados: Buffer }]. */
function escreverZip(entradas) {
  const locais = []
  const centrais = []
  let pos = 0
  for (const { nome, dados } of entradas) {
    const n = Buffer.from(nome, 'utf8')
    const crc = (crc32(0xFFFFFFFF, dados) ^ 0xFFFFFFFF) >>> 0
    const def = zlib.deflateRawSync(dados)
    const usarDef = def.length < dados.length
    const corpo = usarDef ? def : dados
    const metodo = usarDef ? 8 : 0
    const l = Buffer.alloc(30)
    l.writeUInt32LE(0x04034b50, 0); l.writeUInt16LE(20, 4); l.writeUInt16LE(0x0800, 6); l.writeUInt16LE(metodo, 8)
    l.writeUInt32LE(0, 10); l.writeUInt32LE(crc, 14); l.writeUInt32LE(corpo.length, 18); l.writeUInt32LE(dados.length, 22)
    l.writeUInt16LE(n.length, 26); l.writeUInt16LE(0, 28)
    const c = Buffer.alloc(46)
    c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); c.writeUInt16LE(0x0800, 8); c.writeUInt16LE(metodo, 10)
    c.writeUInt32LE(0, 12); c.writeUInt32LE(crc, 16); c.writeUInt32LE(corpo.length, 20); c.writeUInt32LE(dados.length, 24)
    c.writeUInt16LE(n.length, 28); c.writeUInt16LE(0, 30); c.writeUInt16LE(0, 32); c.writeUInt16LE(0, 34); c.writeUInt16LE(0, 36)
    c.writeUInt32LE(0, 38); c.writeUInt32LE(pos, 42)
    locais.push(l, n, corpo)
    centrais.push(c, n)
    pos += l.length + n.length + corpo.length
  }
  const cd = Buffer.concat(centrais)
  const fim = Buffer.alloc(22)
  fim.writeUInt32LE(0x06054b50, 0); fim.writeUInt16LE(entradas.length, 8); fim.writeUInt16LE(entradas.length, 10)
  fim.writeUInt32LE(cd.length, 12); fim.writeUInt32LE(pos, 16)
  return Buffer.concat([...locais, cd, fim])
}

/** Os arquivos da fase de projeto de uma obra (caminho com / → conteúdo). Pula link, o que não está na lista e programa. */
function arquivosDoProjeto(dir) {
  const saida = []
  let total = 0
  const andar = (abs, rel, nivel) => {
    if (nivel > 8) return
    for (const d of fs.readdirSync(abs, { withFileTypes: true })) {
      const r = rel ? `${rel}/${d.name}` : d.name
      const a = path.join(abs, d.name)
      if (d.isSymbolicLink()) continue
      if (d.isDirectory()) {
        if (PASTAS.some((p) => p === r || p.startsWith(`${r}/`) || r.startsWith(`${p}/`))) andar(a, r, nivel + 1)
        continue
      }
      if (!d.isFile() || !caminhoAceito(r)) continue
      const st = fs.statSync(a)
      if (st.size > LIMITES.arquivo) continue
      const dados = fs.readFileSync(a)
      if (!conteudoAceito(r, dados)) continue
      total += dados.length
      if (total > LIMITES.total || saida.length >= LIMITES.entradas - 1) throw erro('obra-grande-demais')
      saida.push({ nome: r, dados })
    }
  }
  andar(dir, '', 0)
  return saida
}

/** Nome que a pessoa deu à obra (prototipo/obra.json), senão o da pasta. */
function nomeDaObra(dir, pasta) {
  try { const j = JSON.parse(fs.readFileSync(path.join(dir, 'prototipo', 'obra.json'), 'utf8')); if (j && typeof j.nome === 'string' && j.nome.trim()) return j.nome.trim().slice(0, 80) } catch { /* sem nome guardado */ }
  return pasta.replace(/-/g, ' ')
}

/** Gera o arquivo da obra em `destino`. Só a fase de projeto: obra com PLAN.md recusa ('obra-em-construcao'). */
async function exportarObra({ raiz, pasta, destino, agora = () => new Date() }) {
  const { caminhoSeguro } = require('../seguro.cjs')
  const dir = caminhoSeguro(raiz, String(pasta))
  if (!fs.lstatSync(dir).isDirectory()) throw erro('obra-inexistente')
  if (fs.existsSync(path.join(dir, 'PLAN.md'))) throw erro('obra-em-construcao')
  const arquivos = arquivosDoProjeto(dir)
  if (!arquivos.some((a) => a.nome.startsWith('prototipo/') || /^design-system/i.test(a.nome))) throw erro('obra-vazia')
  const nome = nomeDaObra(dir, String(pasta))
  const manifesto = { formato: 'atlas-obra', versao: 1, nome, criadoEm: agora().toISOString(), arquivos: arquivos.length }
  const zip = escreverZip([{ nome: MANIFESTO, dados: Buffer.from(JSON.stringify(manifesto, null, 2)) }, ...arquivos])
  const tmp = `${destino}.${process.pid}.tmp`
  fs.writeFileSync(tmp, zip)
  fs.renameSync(tmp, destino)
  return { nome, arquivos: arquivos.length, bytes: zip.length, destino }
}

/** Recebe o arquivo de outra pessoa numa PASTA NOVA da raiz das obras. Tudo ou nada. */
async function receberObra({ raiz, arquivo }) {
  let st
  try { st = fs.lstatSync(arquivo) } catch { throw erro('arquivo-inexistente') }
  if (!st.isFile()) throw erro('tipo-nao-aceito')
  if (st.size > LIMITES.pacote) throw erro('grande-demais')
  const fd = fs.openSync(arquivo, 'r')
  let criada = null
  try {
    let entradas
    try { ({ entradas } = listar(fd, st.size)) } catch (e) { throw e instanceof ErroZip ? erro(e.message === 'tipo-nao-aceito' ? 'tipo-nao-aceito' : 'caminho-inseguro') : erro('tipo-nao-aceito') }
    const arquivos = entradas.filter((e) => e.tipo === 'arquivo')
    if (entradas.some((e) => e.tipo !== 'arquivo' && e.tipo !== 'pasta')) throw erro('caminho-inseguro')
    if (arquivos.length > LIMITES.entradas) throw erro('pacote-invalido')
    const man = arquivos.find((e) => e.nome === MANIFESTO)
    if (!man || man.tamanho > 20_000) throw erro('pacote-invalido')
    const contador = { total: 0, limites: LIMITES }
    const ler = async (e) => { const partes = []; await extrairEntrada(fd, e, (b) => partes.push(Buffer.from(b)), contador); return Buffer.concat(partes) }
    let manifesto
    try { manifesto = JSON.parse((await ler(man)).toString('utf8')) } catch { throw erro('pacote-invalido') }
    if (!manifesto || manifesto.formato !== 'atlas-obra' || manifesto.versao !== 1 || typeof manifesto.nome !== 'string') throw erro('pacote-invalido')
    const resto = arquivos.filter((e) => e !== man)
    for (const e of resto) {
      if (e.nome.includes('..') || /(^|\/)(PLAN|CLAUDE|PRD|SPEC)\.md$/i.test(e.nome)) throw erro('pacote-invalido')
      if (!caminhoAceito(e.nome)) throw erro(EXT_OK.has(extDe(e.nome)) ? 'pacote-invalido' : 'arquivo-nao-aceito')
    }
    const nome = manifesto.nome.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 80) || 'Obra recebida'
    // Pasta nova, nunca por cima de uma existente.
    fs.mkdirSync(raiz, { recursive: true })
    const base = nomeParaPasta(nome)
    let pasta = null
    for (let i = 1; i < 1000 && !pasta; i++) {
      const p = i === 1 ? base : `${base}-${i}`
      try { fs.mkdirSync(path.join(raiz, p)); pasta = p } catch (e) { if (e.code !== 'EEXIST') throw e }
    }
    if (!pasta) throw erro('sem-nome-livre')
    criada = path.join(raiz, pasta)
    const raizReal = fs.realpathSync(criada)
    for (const e of resto) {
      const dados = await ler(e)
      if (!conteudoAceito(e.nome, dados)) throw erro('arquivo-nao-aceito')
      const alvo = path.join(raizReal, ...e.nome.split('/'))
      if (!path.resolve(alvo).startsWith(raizReal + path.sep)) throw erro('caminho-inseguro')
      fs.mkdirSync(path.dirname(alvo), { recursive: true })
      if (!fs.realpathSync(path.dirname(alvo)).startsWith(raizReal)) throw erro('caminho-inseguro')
      fs.writeFileSync(alvo, dados, { flag: 'wx' })
    }
    // O nome que a pessoa deu à obra segue junto (a obra aparece com ele).
    const obraJson = path.join(raizReal, 'prototipo', 'obra.json')
    if (!fs.existsSync(obraJson)) { fs.mkdirSync(path.dirname(obraJson), { recursive: true }); fs.writeFileSync(obraJson, JSON.stringify({ nome }), { flag: 'wx' }) }
    criada = null
    return { pasta, nome, arquivos: resto.length }
  } finally {
    try { fs.closeSync(fd) } catch { /* já fechado */ }
    if (criada) { try { fs.rmSync(criada, { recursive: true, force: true }) } catch { /* melhor esforço */ } }
  }
}

module.exports = { EXTENSAO, MANIFESTO, LIMITES, exportarObra, receberObra, escreverZip, caminhoAceito, conteudoAceito }
