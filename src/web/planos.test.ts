import { APPS_ANUAL, dinheiro, mensalNoAnual, MENSAL, oQueDeixaDeTer, TEXTOS_PLANOS, valorAnual } from './planos'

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
  expect(ROTULO_FORMATO.pt).toEqual({ app_e_web: 'App + Web', app: 'Só app', web: 'Só web' })
  expect(ROTULO_FORMATO.en.app_e_web).toBe('App + Web')
})

// Luiz, 08/12/2026: antes de descer, o que deixa de ter.
test('o que deixa de ter ao descer de plano (e nada ao subir)', () => {
  expect(oQueDeixaDeTer('master', 'team')).toEqual([
    'Computadores construindo ao mesmo tempo: Até 4 → Até 2',
    'Testar a ideia com pessoas simuladas: Até 1.000 → Até 500',
    'Entrevistar as pessoas do teste',
    'Vender o sistema para outras empresas: Sem limite → 1 sistema',
    'App Store e Google Play',
    'Vender fora do Brasil (inglês e dólar)',
    'E-mails com o seu domínio',
  ])
  expect(oQueDeixaDeTer('team', 'start')).toEqual([
    'Computadores construindo ao mesmo tempo: Até 2 → 1',
    'Testar a ideia com pessoas simuladas: Até 500 → Até 100',
    'Vender o sistema para outras empresas',
  ])
  expect(oQueDeixaDeTer('team', 'master')).toEqual([])
})
