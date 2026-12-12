// Gera os moldes dos 10 jeitos de usar (src/app/jeitos/moldes.ts e jeitos.css) a partir do protótipo aprovado pelo Luiz
// em 12/12/2026 (docs/prototipos/modelos-de-design). O protótipo é a fonte da verdade: mudou lá, rode
//   node scripts/gerar-jeitos.mjs
// Cada texto visível das telas vira uma frase numerada (FRASES). Os moldes só leem F[n]: assim o Atlas troca as frases
// pelas da ideia do cliente sem que nenhum texto de fora vire código.
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const PROTO = path.join(RAIZ, 'docs/prototipos/modelos-de-design')
const SAIDA = path.join(RAIZ, 'src/app/jeitos')

// Palavras entre aspas que são código (classe, desenho), não texto de tela.
const CODIGO = new Set(['cad', 'tes', 'rosto', 'pen', 'fr', 'on', 'nv', 'ok', 'li', 'at', 'inherit', 'STQQSS'])
const temTexto = (t) => /[A-Za-zÀ-ÿ]{2}/.test(t) || /R\$/.test(t)
const ehFraseEntreAspas = (t) =>
  temTexto(t) && !CODIGO.has(t) && !/[<>=;{}#]|\(|--/.test(t) && !/:/.test(t.replace(/\d\d:\d\d/g, ''))

export function converter(fonte, frases = []) {
  const indice = (t) => { let n = frases.indexOf(t); if (n < 0) { n = frases.length; frases.push(t) } return n }
  let i = 0
  let saida = ''

  // Texto solto dentro de um molde: vira ${F[n]} (os espaços das pontas ficam).
  const texto = (t) => {
    if (!temTexto(t)) return t
    const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(t)
    return `${m[1]}\${F[${indice(m[2])}]}${m[3]}`
  }
  const aspas = (q) => {
    const ini = i
    i += 1
    while (i < fonte.length && fonte[i] !== q) i += fonte[i] === '\\' ? 2 : 1
    i += 1
    return fonte.slice(ini, i)
  }
  function molde() {
    saida += '`'; i += 1
    let solto = ''
    const fecha = () => { saida += texto(solto); solto = '' }
    while (i < fonte.length) {
      const c = fonte[i]
      if (c === '`') { fecha(); saida += '`'; i += 1; return }
      if (c === '$' && fonte[i + 1] === '{') { fecha(); saida += '${'; i += 2; codigo(true); continue }
      if (c === '<') { fecha(); etiqueta(); continue }
      if (c === '\\') { solto += fonte.slice(i, i + 2); i += 2; continue }
      solto += c; i += 1
    }
    throw new Error('molde sem fim')
  }
  function etiqueta() {
    while (i < fonte.length) {
      const c = fonte[i]
      if (c === '$' && fonte[i + 1] === '{') { saida += '${'; i += 2; codigo(true); continue }
      if (c === '`') throw new Error('molde fechado dentro de uma etiqueta')
      saida += c; i += 1
      if (c === '>') return
    }
  }
  function codigo(dentro) {
    let fundo = 0
    while (i < fonte.length) {
      const c = fonte[i]
      if (c === '`') { molde(); continue }
      if (c === "'") {
        const s = aspas("'")
        const valor = s.slice(1, -1)
        saida += !valor.includes('\\') && ehFraseEntreAspas(valor) ? `F[${indice(valor)}]` : s
        continue
      }
      if (c === '"') { saida += aspas('"'); continue }
      if (c === '/' && fonte[i + 1] === '/') { const f = fonte.indexOf('\n', i); const fim = f < 0 ? fonte.length : f; saida += fonte.slice(i, fim); i = fim; continue }
      if (c === '{') fundo += 1
      if (c === '}') { if (dentro && fundo === 0) { saida += '}'; i += 1; return } fundo -= 1 }
      saida += c; i += 1
    }
    if (dentro) throw new Error('interpolação sem fim')
  }
  codigo(false)
  return { codigo: saida, frases }
}

const ler = (n) => readFileSync(path.join(PROTO, n), 'utf8')
const linhasDe = (texto, comecos) => texto.split('\n').filter((l) => comecos.some((c) => l.startsWith(c))).join('\n')

export function gerar() {
  const pagina = ler('index.html')
  // Ícones e dados de exemplo ficam na página do protótipo; os moldes, nos dois arquivos de kits.
  const base = linhasDe(pagina, ['const I={', 'const AG=', 'const CL=', 'const ini=', 'const SV=', "const OK='"])
  const corpo = [base, ler('kits.js'), ler('kitsweb.js')].join('\n')
    .split('\n').filter((l) => !l.startsWith('const telaK=') && !l.startsWith('const webK=')).join('\n')
  const { codigo, frases } = converter(corpo)
  const ts = [
    '/* eslint-disable */',
    '// @ts-nocheck',
    '// GERADO por scripts/gerar-jeitos.mjs a partir de docs/prototipos/modelos-de-design. Não edite à mão.',
    `export const FRASES: readonly string[] = ${JSON.stringify(frases, null, 1)}`,
    '',
    '/** Os moldes dos 10 jeitos. `F` são as frases JÁ limpas (sem nada que vire código). */',
    'export function criarMoldes(F: readonly string[]): { KIT: Record<number, (() => string)[]>; KW: Record<number, (() => string)[]> } {',
    codigo,
    'return { KIT, KW }',
    '}',
    '',
  ].join('\n')
  const css = [
    '/* GERADO por scripts/gerar-jeitos.mjs a partir de docs/prototipos/modelos-de-design/kits.css. Não edite à mão. */',
    '.at-jeito{position:relative;overflow:hidden;flex:none;background:var(--s-bg)}',
    '.at-jeito__real{position:absolute;left:0;top:0;transform-origin:0 0}',
    '.at-jeito{',
    '.real{transform-origin:0 0;color:var(--s-txt);font-family:var(--s-f);background:var(--s-bg);position:absolute;left:0;top:0;text-align:left}',
    '.real *{box-sizing:border-box}',
    '.real h1,.real h2,.real h3{font-family:var(--s-ft);margin:0;letter-spacing:-.01em}',
    '.real svg{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round;flex:none}',
    '.F{width:390px;height:844px;display:flex;flex-direction:column;font-size:15px}',
    ler('kits.css'),
    '}',
    '',
  ].join('\n')
  const solto = Object.fromEntries(Array.from({ length: 10 }, (_, i) => [i + 1, cssSolto(css, i + 1)]))
  const tsSolto = [
    '// GERADO por scripts/gerar-jeitos.mjs a partir de docs/prototipos/modelos-de-design/kits.css. Não edite à mão.',
    '// O CSS de cada jeito, sem aninhamento e só com as regras dele: vai dentro das telas guardadas na obra (base do protótipo).',
    `export const CSS_SOLTO: Readonly<Record<number, string>> = ${JSON.stringify(solto, null, 1)}`,
    '',
  ].join('\n')
  return { ts, css, frases, solto, tsSolto }
}

/** Separa por vírgula sem cortar o que está entre parênteses. */
const porVirgula = (t) => t.split(/,(?![^(]*\))/).map((x) => x.trim()).filter(Boolean)

/** Desfaz o aninhamento: devolve regras planas [seletor, declarações]. `pai` é a lista de seletores de fora. */
function aplanar(corpo, pai, saida = []) {
  let decl = '', p = 0
  const fechar = () => { if (decl.trim() && pai.length) saida.push([pai.join(','), decl.trim().replace(/;$/, '')]); decl = '' }
  while (p < corpo.length) {
    const ponto = corpo.indexOf(';', p), chave = corpo.indexOf('{', p)
    if (chave === -1 || (ponto !== -1 && ponto < chave)) { // declaração (ou o resto do bloco)
      const fim = ponto === -1 ? corpo.length : ponto + 1
      decl += corpo.slice(p, fim); p = fim
      continue
    }
    fechar()
    let fundo = 1, q = chave + 1
    while (q < corpo.length && fundo) { if (corpo[q] === '{') fundo++; else if (corpo[q] === '}') fundo--; q++ }
    const filhos = porVirgula(corpo.slice(p, chave))
    if (filhos.some((f) => f.startsWith('@'))) throw new Error('kits.css com @regra: o CSS solto não sabe ler')
    const juntos = pai.length ? pai.flatMap((a) => filhos.map((f) => (f.includes('&') ? f.replaceAll('&', a) : `${a} ${f}`))) : filhos
    aplanar(corpo.slice(chave + 1, q - 1), juntos, saida)
    p = q
  }
  fechar()
  return saida
}

/** O CSS de UM jeito para uma página de verdade: regras planas (cada seletor começa em .at-jeito), sem as dos outros jeitos. */
export function cssSolto(css, k) {
  const limpo = css.replace(/\/\*[\s\S]*?\*\//g, '')
  const ini = limpo.indexOf('.at-jeito{\n')
  const regras = aplanar(limpo.slice(ini + '.at-jeito{\n'.length, limpo.lastIndexOf('}')), [])
  const saida = ['.at-jeito{position:relative;background:var(--s-bg)}']
  for (const [sel, decl] of regras) {
    const seletores = porVirgula(sel).filter((x) => {
      const ks = [...x.matchAll(/\.k(\d+)(?![\w-])/g)].map((m) => Number(m[1]))
      return !ks.length || ks.includes(k)
    })
    if (seletores.length) saida.push(`${seletores.map((x) => `.at-jeito ${x}`).join(',')}{${decl}}`)
  }
  // Nos cartões de escolha a tela flutua e é reduzida; na página ela ocupa o lugar dela e pode crescer para baixo.
  saida.push('.at-jeito .real.kt{position:relative}', '.at-jeito .real.F{height:auto;min-height:844px}', '.at-jeito .real.kt.kw{height:auto;min-height:800px}')
  return saida.join('\n')
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { ts, css, frases, tsSolto } = gerar()
  writeFileSync(path.join(SAIDA, 'moldes.ts'), ts)
  writeFileSync(path.join(SAIDA, 'jeitos.css'), css)
  writeFileSync(path.join(SAIDA, 'css-solto.ts'), tsSolto)
  console.log(`moldes.ts e jeitos.css gerados · ${frases.length} frases`)
}
