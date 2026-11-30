// M31: data, hora e número no formato de quem usa. Em inglês, o formato americano e o fuso do próprio computador;
// em português, como sempre (dia/mês e horário de Brasília onde a tela já pedia).
import { fusoDaTela, localDaTela } from './formato'

afterEach(() => { document.documentElement.lang = 'pt-BR' })

test('português: pt-BR e Brasília', () => {
  document.documentElement.lang = 'pt-BR'
  expect(localDaTela()).toBe('pt-BR')
  expect(fusoDaTela()).toBe('America/Sao_Paulo')
  expect(new Date('2026-12-03T15:00:00Z').toLocaleDateString(localDaTela(), { timeZone: fusoDaTela(), day: '2-digit', month: '2-digit' })).toBe('03/12')
})

test('inglês: formato americano e o fuso do computador', () => {
  document.documentElement.lang = 'en'
  expect(localDaTela()).toBe('en-US')
  expect(fusoDaTela()).toBeUndefined()
  expect(new Date('2026-12-03T15:00:00Z').toLocaleDateString(localDaTela(), { timeZone: 'UTC', day: '2-digit', month: '2-digit' })).toBe('12/03')
})
