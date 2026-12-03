import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { GavetaVersoes } from './GavetaVersoes'
import type { TelaDesenhada, VersaoProto } from './ponte-prototipo'

const t = (id: string, html = `<p>${id}</p>`, aparelho: 'celular' | 'computador' = 'celular'): TelaDesenhada => ({ id, nome: `Tela ${id}`, html, aparelho })
const VERSOES: VersaoProto[] = [
  { numero: 1, resumo: 'Primeiras telas', em: '2026-12-02T21:40:00Z', telas: [t('a'), t('b')] },
  { numero: 2, resumo: 'Painel', pedido: 'Crie o sistema da equipe no computador.', em: '2026-12-03T12:58:00Z', telas: [t('a'), t('b'), t('p', '<p>p</p>', 'computador')] },
  { numero: 3, resumo: 'Cor', pedido: 'Deixe os pedidos parados em vermelho.', em: '2026-12-03T13:32:00Z', telas: [t('a', '<p>vermelho</p>'), t('b'), t('p', '<p>p</p>', 'computador')] },
]

const montar = (onVoltar = vi.fn(async () => {})) => {
  const onFechar = vi.fn()
  render(<GavetaVersoes versoes={VERSOES} atual={3} onVoltar={onVoltar} onFechar={onFechar} agora={new Date('2026-12-03T15:00:00Z')} />)
  return { onVoltar, onFechar, gaveta: screen.getByRole('dialog', { name: 'Versões do protótipo' }) }
}

test('lista da mais nova para a mais antiga, com o pedido, quando e o que mudou; a atual marcada', () => {
  const { gaveta } = montar()
  const itens = within(gaveta).getAllByRole('button', { name: /^Versão \d/ })
  expect(itens.map((b) => b.getAttribute('aria-label')?.slice(0, 8))).toEqual(['Versão 3', 'Versão 2', 'Versão 1'])
  expect(itens[0]).toHaveTextContent('HOJE 10:32')
  expect(itens[0]).toHaveTextContent('AGORA')
  expect(itens[0]).toHaveTextContent('“Deixe os pedidos parados em vermelho.”')
  expect(itens[0]).toHaveTextContent('1 tela mudou')
  expect(itens[1]).toHaveTextContent('+1 tela de computador')
  expect(itens[2]).toHaveTextContent('ONTEM 18:40')
  expect(itens[2]).toHaveTextContent('Primeiras telas, a partir da sua ideia.')
})

test('abre comparando com a anterior: o que volta, o que sai, o que fica, lado a lado', () => {
  const { gaveta } = montar()
  expect(within(gaveta).getByText('SE VOCÊ VOLTAR PARA A VERSÃO 2')).toBeInTheDocument()
  expect(within(gaveta).getByRole('heading', { name: '1 tela volta a ser como era' })).toBeInTheDocument()
  expect(within(gaveta).getByLabelText('telas voltam como eram')).toHaveTextContent('1')
  expect(within(gaveta).getByLabelText('telas saem do protótipo')).toHaveTextContent('0')
  expect(within(gaveta).getByLabelText('telas continuam iguais')).toHaveTextContent('2')
  expect(within(gaveta).getByTitle('Tela a como está agora, na versão 3').getAttribute('srcdoc')).toContain('vermelho')
  expect(within(gaveta).getByTitle('Tela a como fica na versão 2').getAttribute('srcdoc')).toContain('<p>a</p>')
  expect(within(gaveta).getByText(/Nada se perde: a versão 3 continua guardada/)).toBeInTheDocument()
})

test('escolher a versão 1 mostra as telas de computador saindo', async () => {
  const { gaveta } = montar()
  await userEvent.click(within(gaveta).getByRole('button', { name: /^Versão 1/ }))
  expect(within(gaveta).getByLabelText('telas saem do protótipo')).toHaveTextContent('1')
  expect(within(gaveta).getByText('Esta tela não existe na versão 1')).toBeInTheDocument()
})

test('a versão atual não compara; voltar e continuar fazem o que dizem', async () => {
  const { gaveta, onVoltar, onFechar } = montar()
  await userEvent.click(within(gaveta).getByRole('button', { name: /^Versão 3/ }))
  expect(within(gaveta).getByText(/Esta é a versão que você está vendo agora/)).toBeInTheDocument()
  await userEvent.click(within(gaveta).getByRole('button', { name: /^Versão 2/ }))
  await userEvent.click(within(gaveta).getByRole('button', { name: 'Voltar para a versão 2' }))
  expect(onVoltar).toHaveBeenCalledWith(2)
  await userEvent.click(within(gaveta).getByRole('button', { name: 'Continuar na versão 3' }))
  expect(onFechar).toHaveBeenCalled()
})
