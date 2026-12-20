import { modelosProntos, noIdioma, MODELOS_PRONTOS } from './representante-modelos'

// Luiz, 19/12/2026 20h28: "pode completar tudo em inglês" — as mensagens prontas do representante (WhatsApp e e-mail) no idioma da tela.
afterEach(() => { document.documentElement.lang = 'pt-BR' })

test('em português: as mensagens e os modelos de sempre', () => {
  document.documentElement.lang = 'pt-BR'
  expect(noIdioma('Oi!', 'Hi!')).toBe('Oi!')
  expect(modelosProntos()).toBe(MODELOS_PRONTOS)
})

test('em inglês: as mensagens e os modelos prontos em inglês, com os mesmos campos', () => {
  document.documentElement.lang = 'en'
  expect(noIdioma('Oi!', 'Hi!')).toBe('Hi!')
  const en = modelosProntos()
  expect(en.map((m) => m.id)).toEqual(MODELOS_PRONTOS.map((m) => m.id))
  expect(en[0].texto).toMatch(/^Hi, \{primeiro_nome\}!/)
  expect(en.every((m) => !/Oi|Tudo bem/.test(m.texto))).toBe(true)
  expect(en.find((m) => m.id === 'pronto-depois')!.texto).toContain('{meu_link}')
})
