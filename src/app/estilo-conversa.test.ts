// Luiz (29/11/2026): a referência pode ser só o nome ("gosto da loja da Apple, da Simpla e do Airbnb"); o Atlas entende.
import { entenderReferencias, seuNegocio } from './estilo-dados'

test('frase falada vira os nomes das marcas, sem as palavras de ligação', () => {
  expect(entenderReferencias('Eu gosto da loja da Apple, da Simpla e do Airbnb').map((r) => r.nome)).toEqual(['Apple', 'Simpla', 'Airbnb'])
  expect(entenderReferencias('acho bonito o app do Nubank e o site da Aesop.').map((r) => r.nome)).toEqual(['Nubank', 'Aesop'])
})

test('marca conhecida já vem com o site; desconhecida fica só com o nome', () => {
  const [apple, simpla] = entenderReferencias('Apple, Simpla')
  expect(apple).toEqual({ tipo: 'nome', nome: 'Apple', site: 'apple.com' })
  expect(simpla).toEqual({ tipo: 'nome', nome: 'Simpla' })
})

test('link colado continua valendo, e só o endereço seguro', () => {
  const [a, b] = entenderReferencias('aesop.com e https://nubank.com.br/?utm_source=x')
  expect(a).toEqual({ tipo: 'link', nome: 'aesop.com', site: 'https://aesop.com/' })
  expect(b).toEqual({ tipo: 'link', nome: 'nubank.com.br', site: 'https://nubank.com.br/' })
  expect(entenderReferencias('javascript:alert(1)').map((r) => r.tipo)).toEqual(['nome'])
})

test('sem repetição, nomes compridos demais ficam de fora', () => {
  expect(entenderReferencias('Apple e apple e APPLE').map((r) => r.nome)).toEqual(['Apple'])
  expect(entenderReferencias('x'.repeat(80))).toEqual([])
  expect(entenderReferencias('   ')).toEqual([])
})

test('o título fala do negócio quando dá para saber pelo nome da obra', () => {
  expect(seuNegocio('Agenda e financeiro de barbearia')).toBe('a sua barbearia')
  expect(seuNegocio('Pedidos do restaurante da Ana')).toBe('o seu restaurante')
  expect(seuNegocio('Meu ponto')).toBe('o seu negócio')
})
