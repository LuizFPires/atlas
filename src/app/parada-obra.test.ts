import { paradaDaObra } from './parada-obra'

test('paradaDaObra: trabalhando → nada; pausada; precisa de você; parada sem ninguém', () => {
  const base = { pct: 0.9, tarefas: 1, feitas: 0, etapa: null, etapas: [], restante: null, previsao: null, agora: [], pausadaPorVoce: false, parada: null, etapaPronta: null, temTeste: false }
  expect(paradaDaObra({ ...base, agora: [{ sigla: 'IM', quem: 'Implementador', oque: 'x', tom: 'ativo' }] })).toBeNull()
  expect(paradaDaObra({ ...base, pausadaPorVoce: true })).toMatch(/pausada por você/)
  expect(paradaDaObra({ ...base, vigia: { situacao: 'precisa-voce', tentativa: 3, de: 3, motivo: 'x' } })).toMatch(/precisa de você/)
  expect(paradaDaObra(base)).toMatch(/ninguém trabalhando/)
})
