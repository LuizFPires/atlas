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
  return { ts, css, frases }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { ts, css, frases } = gerar()
  writeFileSync(path.join(SAIDA, 'moldes.ts'), ts)
  writeFileSync(path.join(SAIDA, 'jeitos.css'), css)
  console.log(`moldes.ts e jeitos.css gerados · ${frases.length} frases`)
}
