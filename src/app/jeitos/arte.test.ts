// Luiz (16/12/2026): "estamos falando de um aplicativo de bolsa de valores e aparece cadeira de cortar cabelo e tesoura.
// Parece que o sistema não entendeu o que está sendo construído."
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { ORIGINAL, TEMAS, temaValido, vestir } from './arte'
import { JEITOS, telaCelular, telaComputador, telasParaGuardar } from './jeitos'
import { FRASES } from './moldes'

const todas = (tema?: Parameters<typeof telaCelular>[3]) => JEITOS.flatMap((j) => [
  ...[0, 1, 2, 3, 4].map((p) => telaCelular(j.k, p, FRASES, tema)),
  ...[0, 1, 2].map((t) => telaComputador(j.k, t, FRASES, tema)),
]).join('\n')
const daBarbearia = (html: string) => Object.values(ORIGINAL).filter((d) => html.includes(d))

test('os desenhos originais são exatamente os dos moldes (se o protótipo mudar, este teste avisa)', () => {
  const moldes = readFileSync(path.join(__dirname, 'moldes.ts'), 'utf8')
  for (const d of Object.values(ORIGINAL)) expect(moldes).toContain(d)
  expect(daBarbearia(todas('barbearia')).length).toBe(daBarbearia(todas()).length)
  expect(daBarbearia(todas()).length).toBeGreaterThanOrEqual(4)
})

test.each(TEMAS.filter((t) => t !== 'barbearia'))('tema %s: nenhuma tela de nenhum jeito mostra cadeira, tesoura ou pente', (tema) => {
  expect(daBarbearia(todas(tema))).toEqual([])
})

test('cada tema tem desenhos próprios, e todos são SVG do Atlas (sem script, sem endereço de fora)', () => {
  const vistos = new Set<string>()
  for (const tema of TEMAS) {
    const html = vestir(Object.values(ORIGINAL).join(''), tema)
    expect(vistos.has(html)).toBe(false)
    vistos.add(html)
    expect(html).not.toMatch(/<script|href|url\(|on\w+=/i)
  }
})

test('tema que vem de fora: só vale palavra da lista; o resto vira "geral"', () => {
  expect(temaValido('financas')).toBe('financas')
  expect(temaValido('Finanças')).toBe('geral')
  expect(temaValido('<svg>')).toBe('geral')
  expect(temaValido(undefined)).toBe('geral')
})

test('as telas guardadas na obra (base do protótipo) também vão com o tema', () => {
  const guardadas = telasParaGuardar(JEITOS[0], FRASES, null, 'financas').map((t) => t.html).join('\n')
  expect(daBarbearia(guardadas)).toEqual([])
})

test('a lista de temas do computador (estilo.cjs) é a mesma daqui', () => {
  const cjs = readFileSync(path.resolve(__dirname, '../../../app/adaptadores/estilo.cjs'), 'utf8')
  const m = /const TEMAS = \[([^\]]*)\]/.exec(cjs)
  expect(m && m[1].split(',').map((x) => x.trim().replace(/'/g, ''))).toEqual([...TEMAS])
})
