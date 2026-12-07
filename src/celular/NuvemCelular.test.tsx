// M96: onde a obra está trabalhando, no celular (telas 3 e 6 do protótipo aprovado em 07/12/2026).
import { render, screen } from '@testing-library/react'
import { CartaoNuvem, rotuloDoLugar } from './NuvemCelular'
import { lerEstado } from './api'

const AGORA = new Date('2026-12-07T12:00:00Z')

test('tela 3: computador desligado e a obra na nuvem — diz desde quando, em linguagem simples', () => {
  render(<CartaoNuvem nuvem={{ com: 'nuvem', desde: '2026-12-07T01:14:00Z' }} ligado={false} />)
  const c = screen.getByRole('status', { name: 'Onde a obra está trabalhando' })
  expect(c).toHaveTextContent('Seu computador está desligado')
  expect(c).toHaveTextContent(/A obra seguiu na nuvem do seu GitHub às \d{2}:\d{2}/)
})

test('tela 6: o computador ligou com a obra na nuvem — a nuvem termina o passo e devolve', () => {
  render(<CartaoNuvem nuvem={{ com: 'nuvem', desde: '2026-12-07T01:14:00Z' }} ligado />)
  const c = screen.getByRole('status', { name: 'Onde a obra está trabalhando' })
  expect(c).toHaveTextContent('Voltando para o computador')
  expect(c).toHaveTextContent('Os dois nunca trabalham ao mesmo tempo')
})

test('obra no computador ou sem a nuvem: nada aparece', () => {
  const { container } = render(<CartaoNuvem nuvem={{ com: 'computador', desde: null }} ligado />)
  expect(container).toBeEmptyDOMElement()
  render(<CartaoNuvem nuvem={null} ligado={false} />)
  expect(screen.queryByRole('status')).toBeNull()
})

test('rótulo do topo da obra: "na nuvem" quando é a nuvem que trabalha', () => {
  expect(rotuloDoLugar({ com: 'nuvem', desde: null }, 'Construindo agora no notebook')).toBe('Trabalhando na nuvem')
  expect(rotuloDoLugar(null, 'Construindo agora no notebook')).toBe('Construindo agora no notebook')
  void AGORA
})

test('lerEstado: guarda onde cada obra trabalha e descarta o que vier estranho', () => {
  const e = lerEstado({ computador: {}, nuvem: [{ obra_id: 'agenda', com: 'nuvem', desde: '2026-12-07T01:14:00Z' }, { obra_id: 'x', com: 'marte' }, 'lixo'] })
  expect(e.nuvem).toEqual({ agenda: { com: 'nuvem', desde: '2026-12-07T01:14:00Z' }, x: { com: null, desde: null } })
})
