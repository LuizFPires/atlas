import { registrarPassada, vozLenta, esquecerRitmo } from './voz-ritmo'

beforeEach(() => esquecerRitmo())

// Luiz, 29/11/2026: o Atlas mede quanto o Whisper bom leva por trecho; se a média das últimas passadas passar de 3,5 s, marca
// este computador como "lento" (fica guardado) e, da próxima vez, usa o modelo mais leve.
test('passadas rápidas: não marca lento', () => {
  for (const ms of [900, 1200, 1500]) registrarPassada(ms)
  expect(vozLenta()).toBe(false)
})
test('média das últimas 3 passadas acima de 3,5 s: marca lento e lembra', () => {
  for (const ms of [5000, 4200, 3900]) registrarPassada(ms)
  expect(vozLenta()).toBe(true)
  expect(localStorage.getItem('atlas.voz.lenta')).toBe('1')
})
test('uma passada lenta só (a primeira, que carrega o modelo) não marca', () => {
  registrarPassada(12000)
  expect(vozLenta()).toBe(false)
})
