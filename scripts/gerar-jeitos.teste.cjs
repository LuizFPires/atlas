// Os moldes dos 10 jeitos saem do protótipo aprovado. Estes testes garantem que a conversão não muda nenhuma tela
// e que os arquivos gerados no produto estão em dia com o protótipo.
const test = require('node:test')
const assert = require('node:assert')
const fs = require('node:fs')
const path = require('node:path')

const RAIZ = path.resolve(__dirname, '..')
const PROTO = path.join(RAIZ, 'docs/prototipos/modelos-de-design')
const ler = (n) => fs.readFileSync(path.join(PROTO, n), 'utf8')

async function modulo() { return import('./gerar-jeitos.mjs') }
function original() {
  const pagina = ler('index.html')
  const base = pagina.split('\n').filter((l) => ['const I={', 'const AG=', 'const CL=', 'const ini=', 'const SV=', "const OK='"].some((c) => l.startsWith(c))).join('\n')
  return [base, ler('kits.js'), ler('kitsweb.js')].join('\n').split('\n').filter((l) => !l.startsWith('const telaK=') && !l.startsWith('const webK=')).join('\n')
}
const telas = (m) => {
  const r = {}
  for (let k = 1; k <= 10; k++) {
    m.KIT[k].forEach((f, p) => { r[`celular ${k}.${p}`] = f() })
    m.KW[k].forEach((f, t) => { r[`computador ${k}.${t}`] = f() })
  }
  return r
}

test('a conversão em frases numeradas não muda nenhuma das 80 telas do protótipo', async () => {
  const { converter } = await modulo()
  const fonte = original()
  const { codigo, frases } = converter(fonte)
  const antes = telas(new Function(`${fonte}\nreturn { KIT, KW }`)())
  const depois = telas(new Function('F', `${codigo}\nreturn { KIT, KW }`)(frases))
  assert.strictEqual(Object.keys(antes).length, 80)
  for (const nome of Object.keys(antes)) assert.strictEqual(depois[nome], antes[nome], nome)
})

test('nenhum texto de tela fica fora das frases: trocar as frases troca tudo que se lê', async () => {
  const { converter } = await modulo()
  const { codigo, frases } = converter(original())
  const m = new Function('F', `${codigo}\nreturn { KIT, KW }`)(frases.map(() => 'XX'))
  for (const [nome, html] of Object.entries(telas(m))) {
    const texto = html.replace(/<svg[\s\S]*?<\/svg>/g, '').replace(/<[^>]*>/g, ' ')
    const sobra = texto.match(/[A-Za-zÀ-ÿ]{2,}/g)?.filter((p) => p !== 'XX' && !/^X+$/.test(p)) ?? []
    assert.deepStrictEqual(sobra, [], `${nome}: ${sobra.join(', ')}`)
  }
})

test('os arquivos gerados no produto estão em dia com o protótipo', async () => {
  const { gerar } = await modulo()
  const { ts, css } = gerar()
  const lido = (n) => fs.readFileSync(path.join(RAIZ, 'src/app/jeitos', n), 'utf8')
  assert.strictEqual(lido('moldes.ts'), ts, 'rode: node scripts/gerar-jeitos.mjs')
  assert.strictEqual(lido('jeitos.css'), css, 'rode: node scripts/gerar-jeitos.mjs')
})
