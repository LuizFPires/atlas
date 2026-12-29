// M96 partes 6 a 9 no celular: minutos do GitHub (tela 4), abrir o código (tela 5), devolvendo (tela 6) e o jeito de trabalhar.
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { CartaoNuvem, JeitoNaConta } from './NuvemCelular'
import { lerEstado, type LugarDaObra } from './api'

const agora = new Date('2026-12-23T12:00:00Z')
const montar = (nuvem: LugarDaObra, ligado = false) => {
  const acoes: Array<Record<string, unknown>> = []
  const acao = async (a: Record<string, unknown>) => { acoes.push(a) }
  render(<CartaoNuvem nuvem={nuvem} ligado={ligado} acao={acao} agora={agora} />)
  return { acoes, user: userEvent.setup() }
}
const minutos = (sobrando: number) => ({ total: 2000, sobrando, renova: '2027-01-01', estimado: false })

test('lerEstado guarda os minutos, a escolha, o código aberto, o "voltando" e o "só com o computador" (lixo sai)', () => {
  const e = lerEstado({ nuvem: [
    { obra_id: 'a', com: 'nuvem', desde: null, devolvendo: true, minutos: minutos(40), escolha: 'comprar', aberto: { ate: '2027-01-01T03:00:00.000Z' }, pausada: true },
    { obra_id: 'b', com: null, minutos: { total: 'x' }, escolha: 'apagar', aberto: { ate: 'amanhã' } },
  ] })
  expect(e.nuvem!.a).toEqual({ com: 'nuvem', desde: null, devolvendo: true, minutos: minutos(40), escolha: 'comprar', aberto: { ate: '2027-01-01T03:00:00.000Z' }, pausada: true })
  expect(e.nuvem!.b).toEqual({ com: null, desde: null })
})

test('tela 4: minutos acabando, quatro escolhas; "Esperar o computador ligar" já vem marcada (recomendada)', async () => {
  const { acoes, user } = montar({ com: null, desde: null, minutos: minutos(40) })
  const c = screen.getByRole('region', { name: 'Os minutos grátis do GitHub estão acabando' })
  expect(c).toHaveTextContent('Sobram 40 minutos, menos de 1 hora de obra. Eles renovam dia 1º (daqui a 9 dias).')
  const grupo = within(c).getByRole('radiogroup', { name: 'Como você quer seguir' })
  expect(within(grupo).getByRole('radio', { name: /Esperar o computador ligar/ })).toBeChecked()
  await user.click(within(grupo).getByRole('radio', { name: /Comprar minutos no GitHub/ }))
  await user.click(within(c).getByRole('button', { name: 'Confirmar' }))
  expect(acoes).toEqual([{ acao: 'escolher', escolha: 'comprar' }])
  expect(within(c).getByRole('link', { name: 'Abrir a cobrança do GitHub' })).toHaveAttribute('href', 'https://github.com/settings/billing')
})

test('tela 5: abrir o código só depois do "Entendi"; "Prefiro esperar" fecha sem mandar nada', async () => {
  const { acoes, user } = montar({ com: null, desde: null, minutos: minutos(10) })
  await user.click(screen.getByRole('radio', { name: /Deixar o código aberto por um tempo/ }))
  await user.click(screen.getByRole('button', { name: 'Confirmar' }))
  const folha = screen.getByRole('dialog', { name: 'Deixar o código do seu sistema aberto?' })
  expect(folha).toHaveTextContent('qualquer pessoa na internet pode ver e copiar o código')
  const abrir = within(folha).getByRole('button', { name: 'Abrir até dia 1º' })
  expect(abrir).toBeDisabled()
  await user.click(within(folha).getByRole('checkbox', { name: /Entendi que qualquer pessoa pode copiar o meu código/ }))
  await user.click(abrir)
  expect(acoes).toEqual([{ acao: 'abrir', entendi: true }])
})

test('código aberto: diz até quando e "Fechar agora"; conferindo e bloqueado também aparecem', async () => {
  const { acoes, user } = montar({ com: 'nuvem', desde: null, minutos: minutos(0), aberto: { ate: '2027-01-01T03:00:00.000Z' } })
  const c = screen.getByRole('region', { name: 'Código aberto' })
  expect(c).toHaveTextContent('O código do seu sistema está aberto até dia 1º.')
  await user.click(within(c).getByRole('button', { name: 'Fechar agora' }))
  expect(acoes).toEqual([{ acao: 'fechar' }])
})

test('achou senha no código: não abriu e explica', () => {
  montar({ com: null, desde: null, minutos: minutos(10), aberto: { bloqueado: true } })
  expect(screen.getByRole('region', { name: 'Código aberto' })).toHaveTextContent('O Atlas achou senha ou dado de cliente no código e não abriu.')
})

test('tela 6: voltando para o computador, com o que a nuvem gastou', () => {
  montar({ com: 'nuvem', desde: null, devolvendo: true, minutos: minutos(40) }, true)
  const c = screen.getByRole('status', { name: 'Onde a obra está trabalhando' })
  expect(c).toHaveTextContent(/voltando para o computador/i)
  expect(screen.getByRole('region', { name: 'Minutos grátis do GitHub' })).toHaveTextContent('98% usado')
})

test('Conta: o jeito de trabalhar troca direto (computador desligado também)', async () => {
  const acoes: Array<Record<string, unknown>> = []
  render(<JeitoNaConta pausada={false} acao={async (a) => { acoes.push(a) }} />)
  // Luiz (28/12/2026 21h00): "Aqui não dá para saber qual modo está." O nome não muda; o estado está escrito.
  const cartao = screen.getByRole('region', { name: 'Nuvem quando desligar' })
  expect(cartao).toHaveTextContent(/Ligada/)
  const chave = screen.getByRole('switch', { name: 'Nuvem quando desligar' })
  expect(chave).toBeChecked()
  await userEvent.click(chave)
  expect(acoes).toEqual([{ acao: 'jeito', jeito: 'computador' }])
  expect(chave).not.toBeChecked()
  expect(cartao).toHaveTextContent(/Desligada.*a obra espera/)
})
