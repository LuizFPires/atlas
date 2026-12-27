// Luiz (26/12/2026 21h37, FIO): a chave certa estava na tela do Fly.io e o Atlas só dizia "não parece a chave". Agora aceita o que dá
// para entender e, quando não dá, diz o que está errado.
import { expect, test } from 'vitest'
import { createRequire } from 'node:module'
import { chaveFlyValida, lerChaveFly, textoChaveFly } from './ponte-ligar-contas'
const cjs = createRequire(import.meta.url)('../../app/adaptadores/contas-cli.cjs') as { lerChaveFly: typeof lerChaveFly }
const A = 'fm2_' + 'aB3'.repeat(200); const CERTA = `FlyV1 ${A}`

test.each([['como veio', CERTA], ['sem o começo', A], ['colada duas vezes', `${CERTA}${CERTA}`], ['duas vezes com espaço', `${CERTA} ${CERTA}`], ['com quebra de linha no meio', `FlyV1 ${A.slice(0, 80)}\n${A.slice(80)}`], ['com o nome da variável', `FLY_API_TOKEN="${CERTA}"`], ['com aspas e espaços', `  "${CERTA}"  `]])('aceita: %s', (_n, bruto) => {
  expect(lerChaveFly(bruto)).toEqual({ chave: CERTA }); expect(cjs.lerChaveFly(bruto)).toEqual({ chave: CERTA })
  expect(chaveFlyValida(CERTA)).toBe(true)
})
test('várias partes separadas por vírgula, mesmo compridas, continuam inteiras', () => {
  const p = `FlyV1 fm2_${'x'.repeat(2500)},fm2_${'y'.repeat(2500)}`
  expect(lerChaveFly(p.replace(',', ', '))).toEqual({ chave: p })
})
test.each([['Comprar 400 sacos de cimento', 'outra-coisa'], ['', 'vazia'], ['FlyV1 fm2_abc', 'pedaco'], ['sk-ant-api03-abc', 'outra-coisa']])('diz o que está errado: %s', (bruto, erro) => {
  expect(lerChaveFly(bruto)).toEqual({ erro }); expect(cjs.lerChaveFly(bruto)).toEqual({ erro })
  expect(textoChaveFly(erro as 'vazia')).not.toMatch(/FlyV1.*FlyV1/)
})
