import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { TemaProvider } from '../tema/tema'
import { Obras } from './Obras'
import { criarObrasFixture, type ObrasFixture } from './ponte-obras'

const montar = (o: ObrasFixture = criarObrasFixture()) => {
  const onComecar = vi.fn()
  const onTrazer = vi.fn()
  render(<TemaProvider><Obras obras={o} onComecar={onComecar} onTrazer={onTrazer} /></TemaProvider>)
  return { o, onComecar, onTrazer }
}

test('mostra a analogia da casa em cinco etapas, sem a seção de ideias (pedido do Luiz, 22/11/2026)', () => {
  montar()
  expect(screen.getByRole('heading', { name: 'Tudo pronto, Zé. Agora vamos construir.' })).toBeInTheDocument()
  expect(screen.getByRole('heading', { name: 'Fazer um sistema é igual construir uma casa.' })).toBeInTheDocument()
  expect(screen.getAllByText('NUMA CASA')).toHaveLength(5)
  expect(screen.getAllByText('NO ATLAS')).toHaveLength(5)
  expect(screen.queryByText(/IDEIAS PARA BARBEARIAS/)).toBeNull()
  for (const n of ['Agenda online', 'Fidelidade', 'Caixa do dia', 'Estoque']) expect(screen.queryByText(n)).toBeNull()
})

test('o primeiro passo vem antes de tudo, com o prédio subindo ao lado e a analogia logo abaixo', async () => {
  montar()
  const primeira = await screen.findByRole('region', { name: 'Comece a sua primeira obra' })
  const casa = screen.getByRole('region', { name: 'Fazer um sistema é igual construir uma casa' })
  expect(primeira.compareDocumentPosition(casa) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  const predio = screen.getByRole('img', { name: /prédio subindo/ })
  expect(primeira.parentElement).toContainElement(predio)
  expect(screen.getByText('Este prédio é o seu sistema.')).toBeInTheDocument()
})

test('primeira obra vazia tem um único botão principal claro', async () => {
  const { onComecar } = montar()
  expect(await screen.findByRole('heading', { name: 'Comece a sua primeira obra' })).toBeInTheDocument()
  const principal = screen.getByRole('button', { name: 'Começar do zero →' })
  expect(principal.className).toContain('--principal')
  expect(document.querySelectorAll('.at-obras__acao--principal')).toHaveLength(1)
  await userEvent.click(principal)
  expect(onComecar).toHaveBeenCalledWith()
})

test('"Já tenho um protótipo" encaminha ao fluxo de trazer', async () => {
  const { onTrazer } = montar()
  await userEvent.click(screen.getByRole('button', { name: 'Já tenho um protótipo' }))
  expect(onTrazer).toHaveBeenCalledTimes(1)
})

test('com obras já começadas, oferece outra obra', async () => {
  montar(criarObrasFixture('Zé', ['agenda-online']))
  expect(await screen.findByRole('heading', { name: 'Comece outra obra' })).toBeInTheDocument()
  expect(screen.getByText(/Você já tem 1 obra no Canteiro/)).toBeInTheDocument()
})

test('"Abrir a pasta" pede para abrir a pasta das obras', async () => {
  const { o } = montar()
  await userEvent.click(screen.getByRole('button', { name: 'Abrir a pasta' }))
  expect(o.aberturas).toBe(1)
})

// Milestone 37 (23/11/2026): os cartões das obras saíram daqui e foram para o Canteiro de obras (Canteiro.test.tsx).
test('com obras já começadas, leva ao Canteiro de obras', async () => {
  const onVerCanteiro = vi.fn()
  render(<TemaProvider><Obras obras={criarObrasFixture('Zé', ['agenda-online', 'loja'])} onComecar={() => {}} onTrazer={() => {}} onVerCanteiro={onVerCanteiro} /></TemaProvider>)
  expect(await screen.findByText(/Você já tem 2 obras no Canteiro/)).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Ver o Canteiro de obras' }))
  expect(onVerCanteiro).toHaveBeenCalled()
})

// Luiz (03/12/2026): o Elias recebe a obra que o Luiz mandou e continua no Atlas dele.
test('"Receber de outra pessoa" traz a obra e avisa que ela está no Canteiro', async () => {
  const o = { ...criarObrasFixture(), receber: vi.fn(async () => ({ pasta: 'academia-do-ze', nome: 'Academia do Zé', arquivos: 12 })) }
  const onVerCanteiro = vi.fn()
  render(<TemaProvider><Obras obras={o} onComecar={vi.fn()} onTrazer={vi.fn()} onVerCanteiro={onVerCanteiro} /></TemaProvider>)
  await userEvent.click(screen.getByRole('button', { name: 'Receber de outra pessoa' }))
  expect(o.receber).toHaveBeenCalledTimes(1)
  const aviso = await screen.findByRole('status', { name: 'Obra recebida' })
  expect(aviso).toHaveTextContent('Academia do Zé chegou')
  await userEvent.click(screen.getByRole('button', { name: 'Abrir no Canteiro' }))
  expect(onVerCanteiro).toHaveBeenCalledTimes(1)
})

test('arquivo que não é de obra do Atlas: explica em palavras simples', async () => {
  const o = { ...criarObrasFixture(), receber: vi.fn(async () => { throw new Error('pacote-invalido') }) }
  render(<TemaProvider><Obras obras={o} onComecar={vi.fn()} onTrazer={vi.fn()} /></TemaProvider>)
  await userEvent.click(screen.getByRole('button', { name: 'Receber de outra pessoa' }))
  expect(await screen.findByRole('alert')).toHaveTextContent(/não é uma obra do Atlas/)
})

test('sem a ponte de receber (navegador), o botão não aparece', () => {
  montar()
  expect(screen.queryByRole('button', { name: 'Receber de outra pessoa' })).toBeNull()
})
