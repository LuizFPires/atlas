import { compararVersoes, oQueMudou, quandoFoi } from './comparar-versoes'
import type { TelaDesenhada, VersaoProto } from './ponte-prototipo'

const t = (id: string, html = `<p>${id}</p>`, aparelho: 'celular' | 'computador' = 'celular'): TelaDesenhada => ({ id, nome: `Tela ${id}`, html, aparelho })
const v = (numero: number, telas: TelaDesenhada[]): VersaoProto => ({ numero, resumo: `r${numero}`, telas })

test('voltar: tela diferente volta como era, tela nova some, tela igual fica', () => {
  const agora = v(3, [t('a', '<p>a3</p>'), t('b'), t('c'), t('d', '<p>d</p>', 'computador')])
  const alvo = v(2, [t('a', '<p>a2</p>'), t('b'), t('c'), t('e')])
  const c = compararVersoes(agora, alvo)
  expect(c.voltam.map((p) => p.id)).toEqual(['a', 'e'])
  expect(c.voltam[0].agora?.html).toBe('<p>a3</p>')
  expect(c.voltam[0].fica?.html).toBe('<p>a2</p>')
  expect(c.voltam[1].agora).toBeNull()
  expect(c.saem.map((x) => x.id)).toEqual(['d'])
  expect(c.iguais).toBe(2)
})

test('o que cada versão mudou em relação à anterior, em palavras simples', () => {
  const v1 = v(1, [t('a'), t('b')])
  expect(oQueMudou(v1, null)).toBe('2 telas de celular')
  const v2 = v(2, [t('a'), t('b'), t('x', '<p>x</p>', 'computador'), t('y', '<p>y</p>', 'computador')])
  expect(oQueMudou(v2, v1)).toBe('+2 telas de computador')
  const v3 = v(3, [t('a', '<p>novo</p>'), t('x', '<p>x</p>', 'computador'), t('y', '<p>y</p>', 'computador')])
  expect(oQueMudou(v3, v2)).toBe('1 tela mudou · 1 saiu')
  expect(oQueMudou(v(4, v3.telas), v3)).toBe('Nenhuma tela mudou')
})

test('quando: hoje, ontem ou a data, com a hora de Brasília', () => {
  const agora = new Date('2026-12-03T15:00:00Z') // 12h em Brasília
  expect(quandoFoi('2026-12-03T13:32:00Z', agora)).toBe('HOJE 10:32')
  expect(quandoFoi('2026-12-02T21:40:00Z', agora)).toBe('ONTEM 18:40')
  expect(quandoFoi('2026-11-28T12:05:00Z', agora)).toBe('28/11 09:05')
  expect(quandoFoi(undefined, agora)).toBe('')
})
