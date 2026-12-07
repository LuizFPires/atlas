// Revisão geral no celular (Luiz, 07/12/2026: protótipo aprovado nas telas do celular, com a revisão permanente).
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { CartaoRevisao } from './TudoCelular'
import { RESULTADO_EXEMPLO, type EstadoRevisao } from '../app/ponte-revisao'

const montar = (r: EstadoRevisao, ligado = true) => {
  const pedidos: Array<{ tipo: string; dados?: Record<string, unknown> }> = []
  const pedir = async (tipo: string, dados?: Record<string, unknown>) => { pedidos.push({ tipo, dados }) }
  render(<CartaoRevisao revisao={r} ligado={ligado} pedir={pedir as never} agora={new Date('2026-12-07T12:00:00Z')} />)
  return { pedidos, user: userEvent.setup() }
}

test('convite (obra de antes das melhorias): um toque começa; "Agora não" guarda a resposta', async () => {
  const { pedidos, user } = montar({ situacao: 'nunca', convite: true, mudancasDesde: null })
  const c = screen.getByRole('region', { name: 'Revisão geral' })
  expect(c).toHaveTextContent('Quer que os especialistas do Atlas confiram o seu sistema inteiro, do começo ao fim?')
  expect(c).toHaveTextContent('Eles só olham e testam. Nada muda sem você aprovar.')
  await user.click(within(c).getByRole('button', { name: 'Fazer a revisão geral' }))
  await user.click(within(c).getByRole('button', { name: 'Agora não' }))
  expect(pedidos).toEqual([{ tipo: 'revisao_geral', dados: { acao: 'iniciar' } }, { tipo: 'revisao_geral', dados: { acao: 'dispensar' } }])
})

test('revisando: a barra e o que cada especialista já fez', () => {
  montar({ situacao: 'revisando', convite: false, mudancasDesde: null, pct: 40, passos: [{ nome: 'Segurança', feito: true }, { nome: 'Qualidade', feito: true }, { nome: 'Desempenho', feito: false }] })
  const c = screen.getByRole('region', { name: 'Revisão geral' })
  expect(within(c).getByRole('progressbar', { name: 'Avanço da revisão geral' })).toHaveAttribute('aria-valuenow', '40')
  expect(within(c).getByRole('list', { name: 'Passos da revisão' })).toHaveTextContent('Segurança')
  expect(within(c).queryByRole('button', { name: 'Fazer a revisão geral' })).toBeNull()
})

test('pronta: o resultado em português simples; "Consertar tudo" e escolher só alguns', async () => {
  const { pedidos, user } = montar({ situacao: 'pronta', convite: false, mudancasDesde: 2, ultima: RESULTADO_EXEMPLO })
  const c = screen.getByRole('region', { name: 'Revisão geral' })
  expect(c).toHaveTextContent('Última: há 12 dias · 2 mudanças depois')
  await user.click(within(c).getByRole('button', { name: 'Ver o resultado' }))
  const folha = screen.getByRole('dialog', { name: 'Resultado da revisão geral' })
  expect(folha).toHaveTextContent('3 pontos para acertar: 2 para consertar e 1 que vale melhorar.')
  expect(within(folha).getAllByText('CONSERTAR')).toHaveLength(2)
  expect(folha).toHaveTextContent('Entrar e sair')
  await user.click(within(folha).getByRole('button', { name: 'Escolher o que consertar' }))
  await user.click(within(folha).getByRole('checkbox', { name: /A lista de produtos fica lenta/ }))
  await user.click(within(folha).getByRole('button', { name: 'Consertar os escolhidos' }))
  expect(pedidos.at(-1)).toEqual({ tipo: 'revisao_geral', dados: { acao: 'consertar', ids: ['r3'] } })
  await user.click(within(folha).getByRole('button', { name: 'Consertar tudo' }))
  expect(pedidos.at(-1)).toEqual({ tipo: 'revisao_geral', dados: { acao: 'consertar', ids: 'todos' } })
})

test('em dia: não oferece rodar de novo (não gasta a cota à toa) e mostra a última', async () => {
  montar({ situacao: 'em-dia', convite: false, mudancasDesde: 0, ultima: RESULTADO_EXEMPLO })
  const c = screen.getByRole('region', { name: 'Revisão geral' })
  expect(c).toHaveTextContent('Revisão geral em dia')
  expect(c).toHaveTextContent('Não precisa gastar a sua cota de novo.')
  expect(within(c).queryByRole('button', { name: 'Fazer a revisão geral' })).toBeNull()
  expect(within(c).getByRole('button', { name: 'Ver o resultado' })).toBeInTheDocument()
})

test('com conserto em andamento, o cartão diz qual pedido está cuidando disso', () => {
  montar({ situacao: 'pronta', convite: false, mudancasDesde: 1, ultima: RESULTADO_EXEMPLO, conserto: { pedido: 'p010', em: '2026-12-07T11:00:00Z' } })
  expect(screen.getByRole('region', { name: 'Revisão geral' })).toHaveTextContent('O conserto está na obra (pedido p010)')
})
