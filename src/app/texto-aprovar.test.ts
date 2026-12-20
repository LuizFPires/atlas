import { textoAprovar } from './texto-aprovar'

// Luiz (20/12/2026 15h19): a aba Celular termina na tela 20 e o botão dizia "23 telas"; o botão explica de onde vêm as 23.
test('com telas faltando nos dois aparelhos, o botão diz quantas de cada', () => {
  expect(textoAprovar(18, 5, 'abrir as contas')).toBe('Aprovar as 23 telas que faltam (18 do celular e 5 do computador) e abrir as contas →')
  expect(textoAprovar(1, 1, 'abrir as contas')).toBe('Aprovar as 2 telas que faltam (1 do celular e 1 do computador) e abrir as contas →')
})
test('num aparelho só, fica como antes', () => {
  expect(textoAprovar(0, 0, 'abrir as contas')).toBe('Telas aprovadas: abrir as contas →')
  expect(textoAprovar(1, 0, 'abrir as contas')).toBe('Aprovar a 1 tela que falta e abrir as contas →')
  expect(textoAprovar(0, 4, 'ver o sistema funcionando')).toBe('Aprovar as 4 telas que faltam e ver o sistema funcionando →')
})
