// Aprovar tela por tela no celular (Luiz, 26/12/2026 09h00).
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, test, vi } from 'vitest'
import type { VisorTelas } from '../app/celular-remoto'
import { lerMomento } from './api'
import { TelasCelular } from './TelasCelular'

afterEach(cleanup)
const visor: VisorTelas = { telas: [{ id: 't1', nome: 'Cadastro', tipo: 'existe', muda: 'Ganha apelidos.', quando: '26/12 às 08h52' }, { id: 't2', nome: 'Editar obra', tipo: 'nova', muda: '', quando: '' }], amostra: true, faltaram: [] }

test('uma tela por vez, com Hoje e Como vai ficar; as decisões vão juntas no fim', async () => {
  const onConcluir = vi.fn()
  const user = userEvent.setup()
  render(<TelasCelular pedido="Apelidos" doc="<p>doc</p>" visor={visor} ocupado={false} onConcluir={onConcluir} onFechar={() => {}} />)
  expect(screen.getByTitle('Cadastro: como vai ficar').getAttribute('srcdoc')).toContain('#tela-t1-depois{display:block!important}')
  await user.click(screen.getByRole('button', { name: 'Hoje' }))
  expect(screen.getByTitle('Cadastro: hoje').getAttribute('srcdoc')).toContain('#tela-t1-hoje{')
  expect(screen.getByText(/Foto do seu sistema, 26\/12 às 08h52/)).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Aprovar esta tela' }))
  expect(screen.getByText('Tela 2 de 2: Editar obra')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Hoje' }))
  expect(screen.getByText('Esta tela ainda não existe')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Quero diferente' }))
  await user.type(screen.getByLabelText('O que você quer diferente nesta tela?'), 'botão maior')
  await user.click(screen.getByRole('button', { name: 'Guardar e continuar' }))
  await user.click(screen.getByRole('button', { name: 'Redesenhar' }))
  expect(onConcluir).toHaveBeenCalledWith([{ tela: 't1', d: 'aprovada' }, { tela: 't2', d: 'ajustar', quer: 'botão maior' }])
})

test('o celular só aceita do servidor o visor que confere', () => {
  const ler = (v: unknown) => lerMomento({ obra_id: 'o1', nivel: 'pronta', titulo: 'x', mudanca: { plano: null, pedidos: [], lista: [], visor: v } })![1].mudanca!.visor
  expect(ler(visor)).toEqual(visor)
  expect(ler({ telas: [{ id: '../x', tipo: 'existe' }] })).toBeUndefined()
  expect(ler({ telas: [{ id: 't1', nome: 'A', tipo: 'foto' }] })).toBeUndefined()
})
