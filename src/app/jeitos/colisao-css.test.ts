// Luiz (16/12/2026): no jeito "Cofre", os valores (+ R$ 38,50) apareciam dentro de uma caixa preta. Era a regra `.v`
// do site (src/web/web.css) vazando para dentro das telas de exemplo, que também usam a classe `v`.
// Este teste reprova qualquer classe das telas dos jeitos que também tenha regra solta no CSS do app ou do site,
// a não ser que tela-jeito.css a neutralize dentro de .at-jeito.
import { readFileSync, readdirSync, statSync } from 'node:fs'
import path from 'node:path'

const RAIZ = path.resolve(__dirname, '../../..')
const arquivos = (dir: string): string[] => readdirSync(dir).flatMap((n) => {
  const p = path.join(dir, n)
  return statSync(p).isDirectory() ? arquivos(p) : [p]
})

test('as classes das telas dos jeitos não pegam regras soltas do CSS do app ou do site', () => {
  const moldes = readFileSync(path.join(__dirname, 'moldes.ts'), 'utf8')
  const usadas = new Set([...moldes.matchAll(/class="([^"]*)"/g)].flatMap((m) => m[1].replace(/\$\{[^}]*\}/g, ' ').split(/\s+/)).filter((c) => /^[a-z][\w-]*$/i.test(c)))
  const neutralizadas = readFileSync(path.join(__dirname, 'tela-jeito.css'), 'utf8')
  const vazam: string[] = []
  for (const css of arquivos(path.join(RAIZ, 'src')).filter((f) => f.endsWith('.css') && !f.includes(`${path.sep}jeitos${path.sep}`))) {
    const texto = readFileSync(css, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
    for (const m of texto.matchAll(/(?:^|[},])\s*\.([\w-]+)\s*[{,]/g)) {
      const c = m[1]
      if (usadas.has(c) && !neutralizadas.includes(`.at-jeito .${c}{`)) vazam.push(`.${c} em ${path.relative(RAIZ, css)}`)
    }
  }
  expect(vazam).toEqual([])
})
