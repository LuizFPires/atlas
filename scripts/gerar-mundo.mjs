// Luiz, 11/12/2026 22h11: "o pedido da cidade pode ser para usuários estrangeiros também ... o mapa para um mapa global".
// Gera (uma vez, quando os dados mudarem) dois arquivos do site, sem biblioteca de mapa em tempo de uso:
//  - src/web/cidades-mundo.ts: cidades do mundo com 15 mil habitantes ou mais (fora o Brasil, que usa a lista do IBGE),
//    "nome|PAÍS|lon|lat", da maior para a menor. Origem: GeoNames (CC BY 4.0), pelo pacote all-the-cities.
//  - src/web/mapa-mundo.ts: os países em caminhos SVG (projeção equirretangular), com o centro de cada um.
//    Origem: Natural Earth (domínio público), pelo pacote world-atlas (110m).
// Rodar: node scripts/gerar-mundo.mjs
import fs from 'node:fs'
import { createRequire } from 'node:module'
const require = createRequire(import.meta.url)
const cidades = require('all-the-cities')
const topo = require('world-atlas/countries-110m.json')
const { feature } = require('topojson-client')

const lista = cidades.filter((c) => c.population >= 15000 && c.country !== 'BR' && /^[A-Z]{2}$/.test(c.country))
  .sort((a, b) => b.population - a.population)
  .map((c) => [c.name.replace(/[|\n]/g, ' ').trim(), c.country, c.loc.coordinates[0].toFixed(2), c.loc.coordinates[1].toFixed(2)].join('|'))
fs.writeFileSync('src/web/cidades-mundo.ts', `// Arquivo GERADO por scripts/gerar-mundo.mjs: não edite à mão.\n// Cidades com 15 mil habitantes ou mais, fora o Brasil. Dados: GeoNames (geonames.org), licença CC BY 4.0.\nexport const CIDADES_MUNDO_TXT = ${JSON.stringify(lista.join('\n'))}\n`)

// Países: o número ISO do world-atlas vira a sigla de 2 letras pelo próprio GeoNames (país de cada cidade não basta: usa a tabela abaixo).
const L = 1000, A = 500 // largura e altura do mapa (equirretangular: x = lon, y = lat; corta a Antártida)
const px = ([lon, lat]) => [Math.round(((lon + 180) / 360) * L), Math.round(((84 - lat) / (84 + 58)) * A)]
const iso = JSON.parse(fs.readFileSync(new URL('./iso-numerico.json', import.meta.url), 'utf8'))
const paises = []
for (const f of feature(topo, topo.objects.countries).features) {
  const sigla = iso[String(f.id).padStart(3, '0')]
  if (!sigla || sigla === 'AQ') continue
  const polis = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates
  let d = ''
  let maior = null
  for (const p of polis) {
    const anel = p[0]
    // Anel que cruza a linha de data (Rússia, Fiji): no salto de longitude o traço recomeça, sem riscar o mapa de lado a lado.
    let parte = ''
    anel.forEach((q, i) => { const [x, y] = px(q); parte += (i === 0 || Math.abs(q[0] - anel[i - 1][0]) > 180 ? 'M' : 'L') + x + ' ' + y })
    d += parte + (anel.some((q, i) => i > 0 && Math.abs(q[0] - anel[i - 1][0]) > 180) ? '' : 'Z')
    const area = Math.abs(anel.reduce((s, q, i) => { const r = anel[(i + 1) % anel.length]; return s + (q[0] * r[1] - r[0] * q[1]) }, 0))
    if (!maior || area > maior.area) maior = { area, anel }
  }
  const cx = maior.anel.reduce((s, q) => s + q[0], 0) / maior.anel.length
  const cy = maior.anel.reduce((s, q) => s + q[1], 0) / maior.anel.length
  const [x, y] = px([cx, cy])
  paises.push({ sigla, d, x, y })
}
paises.sort((a, b) => a.sigla.localeCompare(b.sigla))
fs.writeFileSync('src/web/mapa-mundo.ts', `// Arquivo GERADO por scripts/gerar-mundo.mjs: não edite à mão.\n// Países do mundo em caminhos SVG (equirretangular), com o centro de cada um. Dados: Natural Earth (domínio público), via world-atlas.\nexport interface PaisMapa { sigla: string; d: string; x: number; y: number }\nexport const MUNDO_LARGURA = ${L}\nexport const MUNDO_ALTURA = ${A}\n/** Posição (no mapa do mundo) de um ponto pela longitude e latitude. */\nexport const posicaoMundo = (lon: number, lat: number) => ({ x: Math.round(((lon + 180) / 360) * ${L}), y: Math.round(((84 - lat) / 142) * ${A}) })\nexport const PAISES: PaisMapa[] = ${JSON.stringify(paises)}\n`)
console.log(lista.length, 'cidades;', paises.length, 'países')
