// Auditoria das telas de cobrança (Luiz, 04/12/2026, "pode seguir pelo 1 e 2").
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { TEXTOS_PLANOS } from './planos'

test('plano anual: "cancele quando quiser" vem junto com o que acontece com o ano já pago (sem devolução do restante depois dos 7 dias)', () => {
  const pt = TEXTOS_PLANOS.pt.avisoCiclo.anual
  expect(pt).toContain('Sem fidelidade')
  expect(pt).toMatch(/Depois dos 7 dias de desistência, o ano já pago vale até o fim e não há devolução do restante\./)
  const en = TEXTOS_PLANOS.en.avisoCiclo.anual
  expect(en).toMatch(/After the 7-day withdrawal period, the year you paid for stays valid until its end and the remainder is not refunded\./)
  // o mensal não precisa disso: paga mês a mês
  expect(TEXTOS_PLANOS.pt.avisoCiclo.mensal).not.toMatch(/devolução/)
})

test('o texto do modelo antigo de preço (mensalidade de R$ 200 a partir do 2º mês) saiu da janela de compra', () => {
  const f = readFileSync(join(__dirname, 'ModalCompra.tsx'), 'utf8')
  expect(f).not.toMatch(/R\$ 200\/mês/)
  expect(f).not.toMatch(/cobrada à parte/)
  expect(f).not.toMatch(/billed separately/)
  expect(readFileSync(join(__dirname, 'parcelas.ts'), 'utf8')).not.toMatch(/R\$ 200/)
})
