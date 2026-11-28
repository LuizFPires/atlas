import { APPS_ANUAL, dinheiro, mensalNoAnual, MENSAL, TEXTOS_PLANOS, valorAnual } from './planos'

test('mesmos números do servidor: 197/297/397 e anual com 20% de desconto', () => {
  expect(MENSAL).toEqual({ start: 197, team: 297, master: 397 })
  expect([valorAnual('start'), valorAnual('team'), valorAnual('master')]).toEqual([1891.2, 2851.2, 3811.2])
  expect(mensalNoAnual('start')).toBe(157.6)
  expect(APPS_ANUAL).toEqual({ start: 0, team: 1, master: 2 })
})

test('dinheiro no jeito de cada página', () => {
  expect(dinheiro(1891.2)).toBe('R$ 1.891,20')
  expect(dinheiro(197)).toBe('R$ 197')
  expect(dinheiro(1891.2, true)).toBe('US$ 1,891.20')
})

test('a tabela tem os 3 planos em cada linha, nos dois idiomas, e o celular vale para todos', () => {
  for (const T of [TEXTOS_PLANOS.pt, TEXTOS_PLANOS.en]) {
    for (const l of T.linhas) expect(l.valores).toHaveLength(3)
    expect(T.linhas[1].valores).toEqual([true, true, true])
  }
})

test('formato de cada app pronto: rótulo nos dois idiomas', async () => {
  const { ROTULO_FORMATO } = await import('./conteudo')
  expect(ROTULO_FORMATO.pt).toEqual({ app_e_web: 'App no celular + sistema web', app: 'Só app no celular', web: 'Só sistema web' })
  expect(ROTULO_FORMATO.en.app_e_web).toBe('Mobile app + web system')
})
