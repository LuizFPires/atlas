// @vitest-environment node
// M31: toda frase de tela em português, nas telas já traduzidas, precisa ter a versão em inglês (ou estar na lista do que não se
// traduz: desenhos de ícone, estilos, nomes). Texto novo sem inglês reprova aqui, em vez de aparecer em português para quem comprou em inglês.
import fs from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { ARQUIVOS_EM_INGLES, PASTAS_EM_INGLES } from './cobertura'
import en from './en/app.json'
import ignorar from './en/ignorar.json'

const { extrair } = createRequire(import.meta.url)('../../scripts/i18n-extrair.cjs') as { extrair: (a: string[], raiz?: string) => Record<string, string[]> }
const RAIZ = path.resolve(__dirname, '../..')

/** As telas e os módulos .ts que elas importam (os textos de erro, passo a passo e avisos moram neles).
 * Fora: jeitos/moldes.ts, que são as frases de exemplo das telas do cliente (dados que o Claude reescreve na língua dele), não a tela do Atlas; e jeitos/arte.ts, que são só desenhos (SVG). */
function comAjudantes(telas: string[]): string[] {
  const vistos = new Set<string>()
  const fila = telas.map((f) => path.join(RAIZ, f))
  while (fila.length) {
    const f = fila.pop() as string
    if (vistos.has(f)) continue
    vistos.add(f)
    for (const m of fs.readFileSync(f, 'utf8').matchAll(/from '(\.[^']+)'/g)) {
      const base = path.resolve(path.dirname(f), m[1])
      const alvo = ['.ts', '.tsx'].map((e) => base + e).find((c) => fs.existsSync(c))
      if (alvo && alvo.endsWith('.ts') && !/[/\\](i18n|ui[/\\]voz|jeitos[/\\](moldes|css-solto|arte))/.test(alvo) && !/index\.ts$/.test(alvo) && !/[/\\]voz-[^/\\]+$/.test(alvo)) fila.push(alvo)
    }
  }
  return [...vistos]
}

const TELAS_EM_INGLES = [
  ...PASTAS_EM_INGLES.flatMap((d) => fs.readdirSync(path.join(RAIZ, d)).filter((f) => f.endsWith('.tsx') && !/\.test\.tsx$|teste\.tsx$/.test(f)).map((f) => `${d}/${f}`)),
  ...fs.readdirSync(path.join(RAIZ, 'src/web')).filter((f) => ARQUIVOS_EM_INGLES.test(f)).map((f) => `src/web/${f}`),
]

test('as telas traduzidas não têm frase em português sem inglês', () => {
  const achadas = extrair(comAjudantes(TELAS_EM_INGLES), RAIZ)
  const dic = en as Record<string, string>
  const fora = new Set(ignorar as string[])
  const faltam = Object.entries(achadas).filter(([pt]) => !(pt in dic) && !fora.has(pt)).map(([pt, arqs]) => `${arqs[0]}: ${pt}`)
  expect(faltam).toEqual([])
})

test('o dicionário não guarda português como se fosse inglês', () => {
  const suspeitas = Object.entries(en as Record<string, string>).filter(([, v]) => /\b(você|obra|não|está|também)\b/i.test(v.replace(/"[^"]*"/g, '')))  // entre aspas: nome de botão de site em português
  expect(suspeitas).toEqual([])
})

// M31: em inglês o teste da ideia pergunta em dólar (idioma-claude.cjs), então as faixas de preço e o preço de hoje saem em US$.
test('teste da ideia em inglês: faixas e preço em dólar', () => {
  const dic = JSON.parse(fs.readFileSync(path.join(__dirname, 'en', 'app.json'), 'utf8')) as Record<string, string>
  expect(['R$ 0', 'até R$ 19', 'R$ 20 a 39', 'R$ 40 a 69', 'R$ 70 ou mais'].map((pt) => dic[pt])).toEqual(['US$ 0', 'up to US$ 19', 'US$ 20 to 39', 'US$ 40 to 69', 'US$ 70 or more'])
  expect(dic['Hoje o {0} está em R$ {1}.']).toBe('Today {0} is at US$ {1}.')
})
