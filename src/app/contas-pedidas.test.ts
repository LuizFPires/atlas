import { esquecerContas, lerContasPedidas, pedirContas } from './contas-pedidas'

beforeEach(() => localStorage.clear())

test('guarda só contas que o Atlas sabe criar, sem repetir, e esquece quando liga', () => {
  expect(lerContasPedidas()).toEqual([])
  expect(pedirContas(['fly', 'aws', 'fly'])).toEqual(['fly'])
  expect(lerContasPedidas()).toEqual(['fly'])
  expect(esquecerContas(['fly'])).toEqual([])
  expect(lerContasPedidas()).toEqual([])
})

test('armazenamento estragado não quebra', () => {
  localStorage.setItem('atlas.contas.pedidas', '{x')
  expect(lerContasPedidas()).toEqual([])
})
