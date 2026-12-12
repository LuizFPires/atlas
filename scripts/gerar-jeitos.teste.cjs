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

// Dica 2 do print "7 things I check" (Luiz, 12/12/2026): espaçamento consistente. Os jeitos seguem a grade de 4 px.
test('todo espaço dos moldes (margem, respiro e vão) está na grade de 4 px', () => {
  const fora = []
  for (const arq of ['kits.css', 'kits.js', 'kitsweb.js']) {
    for (const m of ler(arq).matchAll(/(?<![a-z-])(padding|margin|gap)(-[a-z]+)?:\s*([^;"'}`]+)/g)) {
      for (const n of m[3].matchAll(/(\d+)px/g)) if (+n[1] > 2 && +n[1] % 4 !== 0) fora.push(`${arq}: ${m[0]}`)
    }
  }
  assert.deepStrictEqual(fora.slice(0, 12), [], `${fora.length} fora da grade`)
})

// Print "UI design mistakes" (Luiz, 12/12/2026, 07h29): hierarquia e tipografia. Poucos tamanhos de letra, sempre os mesmos.
test('as letras dos moldes usam uma escala curta de tamanhos', () => {
  const ESCALA = new Set([12, 14, 16, 18, 20, 24, 28, 32, 40, 48, 64, 96])
  const fora = new Set()
  for (const arq of ['kits.css', 'kits.js', 'kitsweb.js']) {
    for (const m of ler(arq).matchAll(/font-size:(\d+)px/g)) if (!ESCALA.has(+m[1]) && +m[1] < 120) fora.add(`${m[1]}px`)
  }
  assert.deepStrictEqual([...fora], [])
})

test('nenhuma tela tem enfeite sem função (a forma solta da abertura do Cofre saiu)', () => {
  assert.ok(!ler('kits.js').includes('class="shape"'))
  assert.ok(!ler('kits.css').includes('.shape{'))
})

// M152 item 5 (Luiz, 12/12/2026: "Pode"): as telas do jeito escolhido viram a base do protótipo. Para isso cada jeito tem o
// seu CSS "solto": sem aninhamento (funciona em celular antigo), só com as regras daquele jeito, pronto para ir numa página.
test('CSS solto por jeito: plano, só com as regras daquele jeito e pequeno', async () => {
  const { gerar } = await modulo()
  const { solto } = gerar()
  for (let k = 1; k <= 10; k++) {
    const css = solto[k]
    assert.ok(css.length > 2000 && css.length < 9000, `jeito ${k}: ${css.length} letras`)
    assert.ok(!css.includes('/*'), 'sem comentários')
    const regras = css.split('}').map((r) => r.trim()).filter(Boolean)
    for (const r of regras) {
      const [sel, corpo] = [r.slice(0, r.indexOf('{')), r.slice(r.indexOf('{') + 1)]
      assert.ok(!corpo.includes('{'), `sem aninhamento: ${r.slice(0, 60)}`)
      for (const s of sel.split(/,(?![^(]*\))/)) assert.ok(s.trim().startsWith('.at-jeito'), `tudo dentro de .at-jeito: ${s}`)
      const ks = [...sel.matchAll(/\.k(\d+)(?![\w-])/g)].map((m) => Number(m[1]))
      assert.ok(!ks.length || ks.includes(k), `jeito ${k} não leva regra de outro: ${sel}`)
    }
    assert.ok(css.includes(`.k${k}`), `jeito ${k} leva as suas regras`)
    // Numa página de verdade a tela ocupa o seu lugar (nos cartões ela é flutuante e reduzida) e pode crescer para baixo.
    assert.ok(css.includes('.at-jeito .real.kt{position:relative}'))
    assert.ok(css.includes('min-height:844px') && css.includes('min-height:800px'))
  }
})

test('o CSS solto gerado no produto está em dia com o protótipo', async () => {
  const { gerar } = await modulo()
  assert.strictEqual(fs.readFileSync(path.join(RAIZ, 'src/app/jeitos/css-solto.ts'), 'utf8'), gerar().tsSolto, 'rode: node scripts/gerar-jeitos.mjs')
})
