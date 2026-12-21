// Revisão das contas (Luiz, 21/12/2026 14h24): chave de verdade numa conta do gateway ainda não aprovada não pode passar calada.
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { TemaProvider } from '../tema/tema'
import { LigarAqui } from './LigarAqui'
import { criarLigarContasFixture } from './ponte-ligar-contas'

test('Asaas ainda sem aprovação: diz o que falta e só segue quando a pessoa toca em Entendi', async () => {
  const f = criarLigarContasFixture()
  f.chavePagamento = async () => ({ ok: true, gateway: 'asaas', teste: false, ativacao: 'pendente' })
  const ligado = vi.fn()
  render(<TemaProvider><LigarAqui ponte={f} conta="asaas" nome="o Asaas" onde={() => ({ x: 0, y: 0, width: 10, height: 10 })} urlSite="" onLigado={ligado} /></TemaProvider>)
  await userEvent.click(screen.getByRole('button', { name: /Ligar o Asaas/ }))
  await userEvent.type(screen.getByLabelText('Chave do Asaas'), '$aact_prod_' + 'c'.repeat(60))
  await userEvent.click(screen.getByRole('button', { name: 'Pronto' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('ainda não aprovou a sua conta')
  expect(ligado).not.toHaveBeenCalled()
  await userEvent.click(screen.getByRole('button', { name: /Entendi, continuar/ }))
  expect(ligado).toHaveBeenCalled()
})

test('Fly.io: chave certa sem cartão volta ao passo do cartão, explica e não marca ligado', async () => {
  const f = criarLigarContasFixture()
  f.chaveFly = async () => ({ ok: true, semCartao: true })
  const ligado = vi.fn()
  render(<TemaProvider><LigarAqui ponte={f} conta="fly" nome="o Fly.io" onde={() => ({ x: 0, y: 0, width: 10, height: 10 })} urlSite="" onLigado={ligado} /></TemaProvider>)
  await userEvent.click(screen.getByRole('button', { name: /Ligar o Fly.io/ }))
  await userEvent.click(screen.getByRole('button', { name: /Já coloquei o cartão/ }))
  await userEvent.type(screen.getByLabelText('Chave do Fly.io'), 'FlyV1 fm2_' + 'a'.repeat(60))
  await userEvent.click(screen.getByRole('button', { name: 'Pronto' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('ainda não mostra um cartão')
  expect(screen.getByRole('button', { name: /Já coloquei o cartão/ })).toBeInTheDocument()
  expect(ligado).not.toHaveBeenCalled()
})
