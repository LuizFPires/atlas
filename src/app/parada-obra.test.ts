import { explicarParada } from './parada-obra'

const base = { pct: 0.9, tarefas: 1, feitas: 0, etapa: null, etapas: [], restante: null, previsao: null, agora: [], pausadaPorVoce: false, parada: null, etapaPronta: null, temTeste: false }

// "Com o Atlas" (Luiz, 26/12/2026 08h33): por que parou, o que acontece agora e se depende dele.
test('explicarParada: cota diz a hora em que volta; o que é dele vem com botão; trabalhando → nada', () => {
  expect(explicarParada({ ...base, agora: [{ sigla: 'IM', quem: 'x', oque: 'x', tom: 'ativo' }] })).toBeNull()
  expect(explicarParada({ ...base, parada: 'cota', voltaEm: '2026-12-26T14:00:00Z' })).toMatchObject({ voce: false, agora: expect.stringContaining('às 11h00') })
  expect(explicarParada({ ...base, pausadaPorVoce: true })).toMatchObject({ voce: true, botao: 'Continuar a obra' })
  expect(explicarParada({ ...base, parada: 'voce' })).toMatchObject({ voce: true, botao: 'Ver o que fazer' })
  expect(explicarParada(base)).toMatchObject({ voce: false })
})
