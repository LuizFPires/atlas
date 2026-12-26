// Aprovar tela por tela (Luiz, 26/12/2026 09h00): carrossel de duplas Hoje × Como vai ficar, decisão em cada tela.
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { afterEach, expect, test, vi } from 'vitest'
import { CarrosselTelas } from './CarrosselTelas'
import type { DecisaoTela, FotoTela, PreviaPosObra } from './ponte-posobra'

afterEach(cleanup)
const png = (t: string) => 'data:image/png;base64,' + btoa(t)
const tela = (id: string, nome: string, x: Partial<FotoTela> = {}): FotoTela => ({ id, nome, tipo: 'existe', aparelho: 'computador', muda: `Muda ${nome}.`, tiradaEm: '2026-12-26T11:52:00Z', antes: png(`A${id}`), depois: png(`D${id}`), ...x })
const PREVIA: PreviaPosObra = { base: 0, versao: 1, telas: [], real: { telas: [tela('t1', 'Cadastro'), tela('t2', 'Editar obra', { tipo: 'nova', antes: null }), tela('t3', 'Conversa no WhatsApp', { tipo: 'conversa', antes: null })], faltaram: ['Relatório'], amostra: true, resumo: '', endereco: '', pasta: 'posobra/previas/r1' } }

function montar({ previa = PREVIA, inicio = {} as Record<string, DecisaoTela>, soVer = false } = {}) {
  const onDecidir = vi.fn(); const onConcluir = vi.fn(async () => {}); const onFechar = vi.fn()
  const Tela = () => {
    const [d, setD] = useState(inicio)
    return <CarrosselTelas pedido="Conversa do FIO" previa={previa} decisoes={d} soVer={soVer} onFechar={onFechar} onConcluir={onConcluir} onDecidir={async (t, x, q) => { onDecidir(t, x, q); setD((v) => ({ ...v, [t]: x === 'aprovada' ? { d: x } : { d: x, quer: q! } })) }} />
  }
  render(<Tela />)
  return { user: userEvent.setup(), onDecidir, onConcluir, onFechar }
}

test('passa de dupla em dupla pelas setas; tela nova e conversa dizem que não há foto de hoje', async () => {
  const { user } = montar()
  expect(screen.getByRole('heading', { name: 'Tela 1 de 3: Cadastro' })).toBeInTheDocument()
  expect(screen.getByAltText('Cadastro: foto de hoje')).toHaveAttribute('src', png('At1'))
  expect(screen.getByRole('button', { name: 'Tela anterior' })).toBeDisabled()
  await user.click(screen.getByRole('button', { name: 'Próxima tela' }))
  expect(screen.getByText('Esta tela ainda não existe')).toBeInTheDocument()
  expect(screen.queryByAltText(/foto de hoje/)).toBeNull()
  await user.keyboard('{ArrowRight}')
  expect(screen.getByText('É uma conversa, não uma tela do sistema')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Próxima tela' })).toBeDisabled()
  expect(screen.getByText(/Não consegui fotografar: Relatório/)).toBeInTheDocument()
})

test('aprova e pede diferente em cada tela; no fim só redesenha o que ele pediu', async () => {
  const { user, onDecidir, onConcluir } = montar()
  await user.click(screen.getByRole('button', { name: 'Aprovar esta tela' }))
  expect(screen.getByRole('heading', { name: 'Tela 2 de 3: Editar obra' })).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Quero diferente' }))
  await user.type(screen.getByLabelText('O que você quer diferente nesta tela?'), 'botão maior')
  await user.click(screen.getByRole('button', { name: 'Guardar e continuar' }))
  expect(onDecidir).toHaveBeenLastCalledWith('t2', 'ajustar', 'botão maior')
  expect(screen.getByText('1 aprovada · 1 para ajustar · 1 para ver')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Aprovar esta tela' }))
  const fim = screen.getByRole('region', { name: 'Resumo' })
  expect(within(fim).getByText('O Atlas vai redesenhar 1 tela')).toBeInTheDocument()
  await user.click(within(fim).getByRole('button', { name: 'Redesenhar' }))
  expect(onConcluir).toHaveBeenCalledWith('redesenhar')
})

test('depois de redesenhar: abre na tela que falta, e com tudo aprovado manda construir', async () => {
  const { user, onConcluir } = montar({ inicio: { t1: { d: 'aprovada' }, t3: { d: 'aprovada' } } })
  expect(screen.getByRole('heading', { name: 'Tela 2 de 3: Editar obra' })).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Aprovar esta tela' }))
  expect(screen.getByText('As 3 telas estão aprovadas')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Pode construir' }))
  expect(onConcluir).toHaveBeenCalledWith('construir')
})

test('sem foto: nunca escreve "Hoje"; diz que é desenho e por quê', () => {
  montar({ previa: { base: 1, versao: 2, semFoto: 'sem-navegador', telas: [{ id: 'a', nome: 'Início', aparelho: 'celular', antes: '<p>velho</p>', depois: '<p>novo</p>' }] } })
  expect(screen.queryByText('Hoje')).toBeNull()
  expect(screen.getByText('Desenho anterior')).toBeInTheDocument()
  expect(screen.getByText(/não achou um navegador/)).toBeInTheDocument()
})

test('já aprovado: só olha, sem botões de decidir; Esc fecha', async () => {
  const { user, onFechar } = montar({ soVer: true })
  expect(screen.queryByRole('button', { name: 'Aprovar esta tela' })).toBeNull()
  await user.keyboard('{Escape}')
  expect(onFechar).toHaveBeenCalled()
})

// Luiz (FIO, 26/12/2026 16h16): "os títulos das telas ocupou quase a tela toda" (51 telas).
test('muitas telas: os nomes ficam numa lista que abre num botão; escolher leva até a tela e fecha a lista', async () => {
  const muitas = Array.from({ length: 51 }, (_, k) => tela(`t${k + 1}`, `Tela ${k + 1} do FIO`))
  const { user, onFechar } = montar({ previa: { ...PREVIA, real: { ...PREVIA.real!, telas: muitas } }, inicio: { t1: { d: 'aprovada' }, t3: { d: 'ajustar', quer: 'maior' } } })
  expect(screen.queryByRole('button', { name: /Tela 40 do FIO/ })).toBeNull()
  expect(screen.getByRole('progressbar', { name: 'Telas que você já decidiu' })).toHaveAttribute('aria-valuenow', '2')
  await user.click(screen.getByRole('button', { name: 'Ver a lista das 51 telas' }))
  const lista = screen.getByRole('group', { name: 'Telas desta mudança' })
  expect(within(lista).getAllByRole('button')).toHaveLength(51)
  expect(within(lista).getByRole('button', { name: /^2\D/ })).toHaveAttribute('aria-current', 'true')
  await user.keyboard('{Escape}')
  expect(screen.queryByRole('group', { name: 'Telas desta mudança' })).toBeNull()
  expect(onFechar).not.toHaveBeenCalled()
  await user.click(screen.getByRole('button', { name: 'Ver a lista das 51 telas' }))
  await user.click(screen.getByRole('button', { name: /Tela 40 do FIO/ }))
  expect(screen.getByRole('heading', { name: 'Tela 40 de 51: Tela 40 do FIO' })).toBeInTheDocument()
  expect(screen.queryByRole('group', { name: 'Telas desta mudança' })).toBeNull()
})
