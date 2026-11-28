import { libera, LIMITES, planoDoResumo, planoQueLibera } from './plano-atlas'

const agora = '2026-12-01T12:00:00.000Z'
test('teste grátis = Start; cortesia do gestor = Master; paga = o plano dela (sem plano = Start); sem resposta não trava', () => {
  expect(planoDoResumo({ tipo: 'cortesia', origem: 'degustacao', validade_em: agora, vencida: false, agora })).toBe('start')
  expect(planoDoResumo({ tipo: 'cortesia', origem: null, validade_em: agora, vencida: false, agora })).toBe('master')
  expect(planoDoResumo({ tipo: 'paga', origem: null, validade_em: null, vencida: false, plano: 'team', agora })).toBe('team')
  expect(planoDoResumo({ tipo: 'paga', origem: null, validade_em: null, vencida: false, agora })).toBe('start')
  expect(planoDoResumo(null)).toBe('master')
})

test('o que cada plano libera (Luiz, 28/11/2026)', () => {
  expect([LIMITES.start.testar, LIMITES.team.testar, LIMITES.master.testar]).toEqual([100, 500, 1000])
  expect(libera('start', 'vender')).toBe(false)
  expect(libera('team', 'vender')).toBe(true)
  expect(LIMITES.team.vender).toBe(1)
  for (const r of ['lojas', 'emails', 'entrevistas'] as const) {
    expect(libera('team', r)).toBe(false)
    expect(libera('master', r)).toBe(true)
    expect(planoQueLibera(r)).toBe('master')
  }
  expect(planoQueLibera('vender')).toBe('team')
})
