import { destaqueEconomia, ESTIMATIVA_AGENDAMENTO, lidosNaConversa, estimarTokens } from './tokens'

// Conta da página de vendas (pedido do Luiz, 22/11/2026): honesta, com premissas à vista e números que dá para refazer.
test('numa conversa, cada troca relê tudo o que já foi dito: o total cresce como bola de neve', () => {
  expect(lidosNaConversa({ base: 0, trocas: 3, porTroca: 10 })).toBe(10 + 20 + 30)
  expect(lidosNaConversa({ base: 5, trocas: 2, porTroca: 10 })).toBe(15 + 25)
})

// Luiz (02/12/2026): desde 24/11 segurança e desempenho só revisam quando a etapa mexe no que eles cuidam; o inspetor de
// qualidade revisa sempre. Média de 2 revisores por etapa: 22 milhões contra cerca de 7 milhões (69%, "quase 70%").
test('app de agendamento em 8 etapas: Claude sozinho lê cerca de 22 milhões; o Atlas, cerca de 7 milhões', () => {
  const e = estimarTokens(ESTIMATIVA_AGENDAMENTO)
  expect(e.sozinho).toBe(22_380_000)
  expect(e.atlas).toBe(6_840_000)
  expect(e.economiaPct).toBe(69)
})

test('destaque da economia: 69% vira "quase 70%"; número redondo fica como está', () => {
  expect(destaqueEconomia(69)).toEqual({ quase: true, valor: 70 })
  expect(destaqueEconomia(68)).toEqual({ quase: true, valor: 70 })
  expect(destaqueEconomia(70)).toEqual({ quase: false, valor: 70 })
  expect(destaqueEconomia(64)).toEqual({ quase: false, valor: 64 })
})

test('o Atlas economiza mesmo contando as revisões por etapa (em média duas: o inspetor sempre, segurança ou desempenho quando entram)', () => {
  const semRevisao = estimarTokens({ ...ESTIMATIVA_AGENDAMENTO, revisores: 0 })
  const comRevisao = estimarTokens(ESTIMATIVA_AGENDAMENTO)
  expect(ESTIMATIVA_AGENDAMENTO.revisores).toBe(2)
  expect(comRevisao.atlas).toBeGreaterThan(semRevisao.atlas)
  expect(comRevisao.atlas).toBeLessThan(comRevisao.sozinho)
})
