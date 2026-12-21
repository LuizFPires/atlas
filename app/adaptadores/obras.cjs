// Adaptador real do PonteObras (src/app/ponte-obras.ts) — roda no processo principal do Electron (só Windows).
//
// O QUE FAZ: a pasta das obras é <home do usuário>\Atlas\Obras (nunca Desktop/Documentos por causa do OneDrive).
// listar = subpastas reais (sem links); criarSubpasta = mkdir SEM recursive, EEXIST => próximo nome livre (obra, obra-2...);
// situacao = onde a obra parou (estilo, protótipo, marca, PLAN); abrirPasta = abre SÓ a raiz no Explorador. O nome da pasta vem de nomeParaPasta (mesma regra do front).
//
// COMO TESTAR (Windows): no app, criar uma obra nova: deve aparecer C:\Users\<você>\Atlas\Obras\<nome>; criar outra
// com o mesmo nome gera <nome>-2; "Abrir pasta" abre o Explorador na raiz.
'use strict'
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { caminhoSeguro, pararClaudeEm } = require('../seguro.cjs')

/** Igual a nomeParaPasta de src/app/ponte-obras.ts (manter em sincronia). */
function nomeParaPasta(nome) {
  const s = String(nome)
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
    .replace(/-+$/g, '')
  const base = s || 'obra'
  return /^(con|prn|aux|nul|com\d|lpt\d)$/.test(base) ? `${base}-obra` : base
}

const raizPadrao = () => path.join(os.homedir(), 'Atlas', 'Obras')

/** `deps`: { raiz, shell, pararLinha } (shell para abrirPasta e para a Lixeira; pararLinha derruba a construção antes de excluir).
 *  Garante a raiz (único mkdir recursivo, fixo e sem dado do cliente). */
/** Nome legível: uma linha, sem marcação, até 80 letras. */
const limparNome = (t) => String(t || '').replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80)
/** O nome que está em marca/marca.md (o mais novo: marca-2.md, marca-3.md...), na seção "## Nome". */
function nomeDaMarca(raiz, pasta) {
  let nomes = []
  try { nomes = fs.readdirSync(caminhoSeguro(raiz, pasta, 'marca')).filter((n) => /^marca(-\d+)?\.md$/i.test(n)) } catch { return '' }
  nomes.sort((a, b) => (Number((/-(\d+)\./.exec(a) || [])[1]) || 1) - (Number((/-(\d+)\./.exec(b) || [])[1]) || 1))
  const arq = nomes.at(-1)
  if (!arq) return ''
  let txt = ''
  try { txt = fs.readFileSync(caminhoSeguro(raiz, pasta, 'marca', arq), 'utf8') } catch { return '' }
  const m = /^## Nome\s*$([\s\S]*?)(?=^## |(?![\s\S]))/m.exec(txt)
  if (!m) return ''
  const linha = m[1].split(/\r?\n/).map((l) => l.trim()).find((l) => l.startsWith('- '))
  const n = linha ? limparNome(linha.slice(2)) : ''
  return n === '(sem nome)' ? '' : n
}

/** De onde a obra veio: hoje só "celular", com a hora ISO do pedido. Qualquer outra coisa é ignorada. */
function origemValida(o) {
  if (!o || typeof o !== 'object' || o.de !== 'celular' || typeof o.em !== 'string' || o.em.length > 40 || Number.isNaN(Date.parse(o.em))) return null
  return { de: 'celular', em: new Date(o.em).toISOString() }
}

function criarObras({ raiz = raizPadrao(), shell, pararLinha, pararClaude = pararClaudeEm, esperar = (ms) => new Promise((r) => setTimeout(r, ms)) } = {}) {
  const garantirRaiz = () => { fs.mkdirSync(raiz, { recursive: true }) }
  return {
    raiz: () => raiz,
    async listar() {
      garantirRaiz()
      return fs.readdirSync(raiz, { withFileTypes: true }).filter((d) => d.isDirectory() && !d.isSymbolicLink() && !d.name.startsWith('.')).map((d) => d.name)
    },
    async criarSubpasta(nome, opcoes = {}) {
      garantirRaiz()
      const base = nomeParaPasta(nome)
      for (let i = 1; i < 1000; i++) {
        const pasta = i === 1 ? base : `${base}-${i}`
        const caminho = caminhoSeguro(raiz, pasta)
        try { fs.mkdirSync(caminho) } catch (e) { if (e.code === 'EEXIST') continue; throw e }
        // Luiz (21/12/2026 20h38): a obra que começou no celular guarda de onde veio (o cartão mostra "do celular · 14/12").
        const origem = origemValida(opcoes && opcoes.origem)
        if (origem) { fs.mkdirSync(caminhoSeguro(raiz, pasta, '.atlas'), { recursive: true }); fs.writeFileSync(caminhoSeguro(raiz, pasta, '.atlas', 'origem.json'), JSON.stringify(origem)) }
        return { pasta, caminho }
      }
      throw new Error('sem-nome-livre')
    },
    /** Onde a obra parou (Minhas obras → "Continuar"): só confere o que cada etapa deixou na pasta. Nada é lido para a tela.
     *  estilo = design-system*.md na raiz; prototipo = ao menos uma versão em prototipo/versoes; marca = marca/marca*.md; plano = PLAN.md. */
    async situacao(pasta) {
      const dir = caminhoSeguro(raiz, String(pasta))
      if (!fs.lstatSync(dir).isDirectory()) throw new Error('obra-inexistente')
      const nomes = (...p) => { try { return fs.readdirSync(caminhoSeguro(raiz, String(pasta), ...p)) } catch { return [] } }
      const existe = (...p) => { try { return fs.lstatSync(caminhoSeguro(raiz, String(pasta), ...p)).isFile() } catch { return false } }
      const s = {
        estilo: nomes().some((n) => /^design-system(-\d+)?\.md$/i.test(n)),
        // Também o protótipo trazido de outra IA (prototipo/telas/*.html), antes de virar versão (Luiz, 26/11/2026).
        prototipo: nomes('prototipo', 'versoes').length > 0 || nomes('prototipo', 'telas').some((n) => /\.html?$/i.test(n)),
        marca: nomes('marca').some((n) => /^marca(-\d+)?\.md$/i.test(n)),
        plano: existe('PLAN.md'),
      }
      // Obras concluídas (M37): o endereço e o dia em que entrou no ar. O domínio próprio só conta quando já está no ar (M57).
      const json = (arq) => { try { return JSON.parse(fs.readFileSync(caminhoSeguro(raiz, String(pasta), '.atlas', arq), 'utf8')) } catch { return null } }
      const host = (v) => (typeof v === 'string' && /^[a-z0-9.-]{3,253}$/i.test(v) ? v.toLowerCase() : null)
      const reg = json('no-ar.json')
      const dom = json('dominio.json')
      // O registro de verdade guarda o endereço com https:// (no-ar.cjs); site quebrado não conta como no ar (Luiz, 16/12/2026).
      const doRegistro = reg && !reg.quebrado && typeof reg.endereco === 'string' ? host(reg.endereco.replace(/^https?:\/\//i, '').replace(/\/+$/, '')) : null
      const endereco = (dom && dom.fase === 'noar' && host(dom.dominio)) || doRegistro
      if (endereco) s.noAr = { endereco, quando: reg && typeof reg.quando === 'string' && !Number.isNaN(Date.parse(reg.quando)) ? reg.quando : null }
      // O nome como a pessoa escreveu (Luiz, 10/12/2026): o da marca (o batismo) e, sem ele, o do começo da obra. Nunca o da pasta.
      const nome = nomeDaMarca(raiz, String(pasta)) || (() => { try { const j = JSON.parse(fs.readFileSync(caminhoSeguro(raiz, String(pasta), 'prototipo', 'obra.json'), 'utf8')); return typeof j.nome === 'string' ? limparNome(j.nome) : '' } catch { return '' } })()
      if (nome) s.nome = nome
      const origem = origemValida(json('origem.json'))
      if (origem) s.origem = origem
      return s
    },
    /** Excluir obra (Luiz, 23/11/2026): só obra em andamento, NUNCA concluída (PLAN.md com tudo marcado). Para a construção e
     *  manda a pasta para a Lixeira do Windows (o Atlas não desfaz; a Lixeira é a última rede de segurança). */
    async excluir(pasta) {
      pasta = String(pasta)
      const dir = caminhoSeguro(raiz, pasta)
      let st
      try { st = fs.lstatSync(dir) } catch { throw new Error('obra-inexistente') }
      if (!st.isDirectory() || st.isSymbolicLink()) throw new Error('obra-inexistente')
      let plan = null
      try { plan = fs.readFileSync(caminhoSeguro(raiz, pasta, 'PLAN.md'), 'utf8') } catch { /* sem plano: ainda no projeto */ }
      if (plan !== null && /^\s*[-*]\s+\[[xX]\]/m.test(plan) && !/^\s*[-*]\s+\[ \]/m.test(plan)) throw new Error('obra-concluida')
      if (pararLinha) pararLinha(pasta)
      // Luiz, 17/12/2026: o Claude trabalhando dentro da pasta (ex.: os textos das telas dos jeitos) segura a pasta no Windows.
      // Para ele, espera o Windows soltar e tenta de novo sozinho; se ainda não der, é a pasta aberta em outro programa.
      try { await pararClaude(dir) } catch { /* segue: a Lixeira diz se ainda está presa */ }
      for (let tentativa = 1; ; tentativa++) {
        try { await shell.trashItem(dir); return } catch {
          if (tentativa >= 4) throw new Error('obra-em-uso')
          await esperar(1500)
        }
      }
    },
    async abrirPasta() {
      garantirRaiz()
      const erro = await shell.openPath(raiz) // string vazia = ok
      if (erro) throw new Error('nao-abriu')
    },
  }
}

module.exports = { criarObras, nomeParaPasta, raizPadrao }
