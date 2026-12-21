import { textoAprovar } from './texto-aprovar'

// Luiz (21/12/2026 06h10): o botão com a conta inteira ficou grosseiro; fica só "Aprovar as telas".
test('faltando telas, o botão diz só "Aprovar as telas"', () => {
  expect(textoAprovar(25, 19)).toBe('Aprovar as telas →')
  expect(textoAprovar(1, 0)).toBe('Aprovar as telas →')
  expect(textoAprovar(0, 4)).toBe('Aprovar as telas →')
})
test('tudo aprovado, segue para o próximo passo', () => {
  expect(textoAprovar(0, 0, 'abrir as contas')).toBe('Telas aprovadas: abrir as contas →')
})
