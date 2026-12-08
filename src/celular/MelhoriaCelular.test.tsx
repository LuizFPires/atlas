// Melhoria no login pelo celular (Luiz, 07/12/2026, caminho 2) e o que o celular aceita do servidor.
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { CartaoMelhoriaLogin } from './TudoCelular'
import { lerMomento } from './api'
import { TEXTO_MELHORIA_EXEMPLO } from '../app/ponte-melhoria'

test('melhoria no login: "Aplicar" manda o pedido de mudança já escrito; "Agora não" esconde', async () => {
  const pedidos: Array<{ tipo: string; dados?: Record<string, unknown> }> = []
  const pedir = async (tipo: string, dados?: Record<string, unknown>) => { pedidos.push({ tipo, dados }) }
  const user = userEvent.setup()
  render(<CartaoMelhoriaLogin texto={TEXTO_MELHORIA_EXEMPLO} ligado pedir={pedir as never} />)
  const c = screen.getByRole('region', { name: 'Melhoria no login' })
  expect(c).toHaveTextContent('pode chegar vencido')
  await user.click(within(c).getByRole('button', { name: 'Aplicar' }))
  expect(pedidos).toEqual([{ tipo: 'mudanca', dados: { etapa: 'entender', texto: TEXTO_MELHORIA_EXEMPLO } }])
  await user.click(within(c).getByRole('button', { name: 'Agora não' }))
  expect(screen.queryByRole('region', { name: 'Melhoria no login' })).toBeNull()
})

test('lerMomento guarda a revisão geral e a melhoria no login; descarta o que não confere', () => {
  const base = { obra_id: 'o1', nivel: 'pronta', titulo: 'Pronta', acoes: [], ajuda: [] }
  const [, m] = lerMomento({ ...base, melhoriaLogin: { texto: 'Troque o link por código' }, revisao: { situacao: 'nunca', convite: true, mudancasDesde: null } })!
  expect(m.melhoriaLogin).toEqual({ texto: 'Troque o link por código' })
  expect(m.revisao).toEqual({ situacao: 'nunca', convite: true, mudancasDesde: null })
  const [, ruim] = lerMomento({ ...base, melhoriaLogin: { texto: 5 }, revisao: { situacao: 'apagar' } })!
  expect(ruim.melhoriaLogin).toBeUndefined()
  expect(ruim.revisao).toBeUndefined()
})

test('lerMomento: o resultado da revisão passa limpo (quem desconhecido sai)', () => {
  const [, m] = lerMomento({ obra_id: 'o1', nivel: 'pronta', titulo: 'Pronta', acoes: [], ajuda: [], revisao: { situacao: 'pronta', convite: false, mudancasDesde: 2, ultima: { em: '2026-12-05T10:00:00.000Z', commit: 'abc1234', certo: ['Entrada'], achados: [{ id: 'a1', classe: 'consertar', quem: 'seguranca', titulo: 'Tabela aberta', explica: 'Qualquer um lê' }, { id: 'a2', classe: 'x', quem: 'hacker', titulo: 't', explica: 'e' }] } } })!
  expect(m.revisao?.ultima?.achados).toEqual([{ id: 'a1', classe: 'consertar', quem: 'seguranca', titulo: 'Tabela aberta', explica: 'Qualquer um lê' }])
  expect(m.revisao?.mudancasDesde).toBe(2)
})

