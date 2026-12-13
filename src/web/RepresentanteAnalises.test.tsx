// Luiz, 13/12/2026 (14h24, 14h54 e 15h42): Análises do representante — as 7 ideias, com o funil de órbitas aprovado.
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { vi } from 'vitest'
import { TemaProvider } from '../tema/tema'
import { Representante } from './Representante'
import { criarRepresentanteFixture } from './representante-fixture'

const entrar = async (menu = 'Análises') => {
  render(<TemaProvider><Representante api={criarRepresentanteFixture()} /></TemaProvider>)
  await userEvent.type(await screen.findByLabelText('Seu e-mail'), 'marina@exemplo.com.br')
  await userEvent.type(screen.getByLabelText('Senha'), 'senha-de-teste')
  await userEvent.click(screen.getByRole('button', { name: /^Entrar/ }))
  await screen.findByRole('heading', { name: /Olá, Marina/ })
  await userEvent.click(screen.getByRole('link', { name: menu }))
}

describe('Análises', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-12-13T15:00:00Z'))
    sessionStorage.clear(); localStorage.clear(); window.history.replaceState(null, '', '/representante')
  })
  afterEach(() => { vi.useRealTimers() })

  it('cada assunto numa aba (a tela não fica longa)', async () => {
    await entrar()
    expect((await screen.findAllByRole('tab')).map((t) => t.textContent)).toEqual(expect.arrayContaining(['Você recebeu', 'Indicadores', 'Funil', 'Clientes do mês', 'Atividade']))
    expect(screen.queryByRole('region', { name: 'Seu funil' })).toBeNull()
  })

  it('"Você recebeu" soma o período escolhido; 3 meses e "Escolher…" (de / até) mudam a conta', async () => {
    await entrar()
    expect(await screen.findByRole('heading', { name: 'Análises' })).toBeInTheDocument()
    const rec = await screen.findByRole('region', { name: 'Você recebeu' })
    expect(rec).toHaveTextContent(/R\$\s103\.723,20/) // set a dez (12 meses: só esses 4 têm valor)
    expect(rec).toHaveTextContent('nos últimos 12 meses')
    const periodo = screen.getByRole('group', { name: 'Período' })
    await userEvent.click(within(periodo).getByRole('button', { name: '3 meses' }))
    expect(rec).toHaveTextContent(/R\$\s82\.422,52/)
    await userEvent.click(within(periodo).getByRole('button', { name: 'Escolher…' }))
    const de = screen.getByLabelText('De')
    await userEvent.clear(de); await userEvent.type(de, '2026-12-01')
    await userEvent.click(screen.getByRole('button', { name: 'Aplicar' }))
    expect(rec).toHaveTextContent(/R\$\s31\.223,89/)
    expect(rec).toHaveTextContent('de 01/12/2026 até 13/12/2026 · 1 mês')
  })

  it('tocar num mês mostra o valor e quantos clientes pagaram', async () => {
    await entrar()
    const rec = await screen.findByRole('region', { name: 'Você recebeu' })
    await userEvent.click(within(rec).getByLabelText(/^novembro de 2026/))
    expect(rec).toHaveTextContent('novembro de 2026: R$ 26.946,65 · 421 clientes pagaram')
  })

  it('indicadores em abas: clientes novos, taxa de fechamento, reuniões e leads novos', async () => {
    await entrar()
    await userEvent.click(await screen.findByRole('tab', { name: 'Indicadores' }))
    const ind = await screen.findByRole('region', { name: 'Indicadores' })
    const abas = await within(ind).findAllByRole('tab')
    expect(abas.map((a) => a.textContent)).toEqual([expect.stringMatching(/^Clientes novos5/), expect.stringMatching(/^Taxa de fechamento50%/), expect.stringMatching(/^Reuniões27/), expect.stringMatching(/^Leads novos4/)])
    expect(abas[0]).toHaveTextContent('+5 contra 0 em jan/25 a dez/25') // em relação a quê: o período anterior, com o número dele
    await userEvent.click(abas[2])
    expect(ind).toHaveTextContent('Conversas marcadas na sua agenda')
  })

  it('o funil conta quem chegou em cada etapa, aponta onde agir e abre a lista de quem chegou', async () => {
    await entrar()
    await userEvent.click(await screen.findByRole('tab', { name: 'Funil' }))
    const f = await screen.findByRole('region', { name: 'Seu funil' })
    const niveis = await within(f).findByRole('list', { name: 'Quantos chegaram em cada etapa' })
    expect(within(niveis).getAllByRole('button').map((b) => b.querySelector('b')?.textContent)).toEqual(['5', '3', '2', '2', '1', '1'])
    expect(f).toHaveTextContent('CONVERSÃO20%')
    expect(f).toHaveTextContent('Onde agir agora')
    await userEvent.click(within(niveis).getByRole('button', { name: /^Proposta/ }))
    const g = screen.getByRole('dialog', { name: /Quem chegou em Proposta/ })
    expect(g).toHaveTextContent('Agenda da Clínica Sorriso')
    expect(g).toHaveTextContent('Ateliê Fio Fino')
    await userEvent.click(within(g).getByRole('button', { name: 'Fechar' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('clientes do mês: busca, filtro pela situação e a sua parte', async () => {
    await entrar()
    await userEvent.click(await screen.findByRole('tab', { name: 'Clientes do mês' }))
    const c = await screen.findByRole('region', { name: 'Clientes deste mês' })
    expect(within(c).getAllByRole('row')).toHaveLength(6) // cabeçalho + 5
    await userEvent.selectOptions(within(c).getByLabelText('Mostrar'), 'atrasados')
    expect(within(c).getAllByRole('row')).toHaveLength(2)
    expect(c).toHaveTextContent('Oficina do Tonho')
    await userEvent.selectOptions(within(c).getByLabelText('Mostrar'), 'todos')
    await userEvent.type(within(c).getByLabelText('Buscar cliente'), 'clinica')
    expect(within(c).getAllByRole('row')).toHaveLength(2)
    expect(c).toHaveTextContent(/R\$\s914,77/)
  })

  it('aba Atividade: tarefas e o que ele registrou, por tipo', async () => {
    localStorage.setItem('atlas.representante.feitas.2026-12-12', JSON.stringify(['a', 'b']))
    localStorage.setItem('atlas.representante.feitas.2026-10-01', JSON.stringify(['velha']))
    await entrar()
    await userEvent.click(await screen.findByRole('tab', { name: 'Atividade' }))
    const t = await screen.findByRole('region', { name: 'Suas tarefas' })
    await waitFor(() => expect(t).toHaveTextContent('Feitas2'))
    const r = await screen.findByRole('region', { name: 'O que você registrou' })
    await waitFor(() => expect(r).toHaveTextContent('WhatsApp1'))
    expect(r).toHaveTextContent('Nota1')
  })

  it('Mapa: "Receita" mostra quanto cada cidade rende por mês', async () => {
    await entrar('Mapa')
    await userEvent.click(within(await screen.findByRole('group', { name: 'Mostrar no mapa' })).getByRole('button', { name: 'Receita' }))
    const r = screen.getByRole('region', { name: 'Por cidade' })
    expect(r).toHaveTextContent('quanto rende por mês')
    expect(r).toHaveTextContent(/Belo Horizonte\/MG.*R\$\s317,60\/mês/)
    expect(r).not.toHaveTextContent('Sabará')
  })
  // Luiz, 13/12/2026 (17h13): passar o mouse numa cidade da lista destaca a cidade (e o estado) no mapa.
  it('Mapa: passar o mouse numa cidade da lista destaca ela no mapa', async () => {
    await entrar('Mapa')
    const lista = await screen.findByRole('region', { name: 'Por cidade' })
    const mapa = screen.getByRole('group', { name: /Mapa do Brasil/ })
    expect(mapa.querySelector('[data-destaque]')).toBeNull()
    await userEvent.hover(within(lista).getByText('Contagem/MG'))
    expect(mapa.querySelector('[data-destaque="Contagem"]')).not.toBeNull()
    expect(mapa.querySelector('[data-uf="MG"]')).toHaveClass('ad-uf--ativo')
    await userEvent.unhover(within(lista).getByText('Contagem/MG'))
    expect(mapa.querySelector('[data-destaque]')).toBeNull()
  })
})
