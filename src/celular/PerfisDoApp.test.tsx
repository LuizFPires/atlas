// Perfis no aplicativo (Luiz, 13/12/2026): um login só; quem tem mais de um perfil escolhe como entrar e troca pelo topo.
// Cliente é sempre cliente; representante pode ser representante e cliente; só o administrador tem os três — e o perfil
// Representante dele é de consulta (escolhe qual representante e vê o painel dele sem poder mudar nada).
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { AppCelular } from './AppCelular'
import { criarApiCelularFixture } from './api'
import { criarPerfisFixture } from '../web/perfis-pontes'
import type { QuaisPerfis } from './perfis'

// Os painéis do representante e do administrador carregam à parte; na máquina do GitHub isso passa de 1 segundo.
const LENTO = { timeout: 8000 }

const montar = (p: Partial<QuaisPerfis>) => {
  const perfis = criarPerfisFixture({ cliente: false, representante: false, admin: false, consulta_representante: false, ...p })
  render(<AppCelular api={criarApiCelularFixture()} intervalo={20} perfis={perfis} />)
  return perfis
}

describe('perfis no aplicativo', () => {
  beforeEach(() => { localStorage.clear(); sessionStorage.clear() })

  it('só cliente: entra direto nas obras, sem perguntar', async () => {
    montar({ cliente: true })
    expect(await screen.findByRole('heading', { name: 'Minhas obras' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: /Como você quer entrar/ })).toBeNull()
    expect(screen.queryByRole('button', { name: /Trocar de perfil/ })).toBeNull()
  })

  it('representante e cliente: escolhe Representante e vê o painel dele, podendo mexer', async () => {
    montar({ cliente: true, representante: true })
    const lista = await screen.findByRole('group', { name: 'Perfis' })
    expect(within(lista).getAllByRole('button').map((b) => b.textContent)).toEqual([expect.stringMatching(/^Representante/), expect.stringMatching(/^Cliente/)])
    await userEvent.click(within(lista).getByRole('button', { name: /Representante/ }))
    expect(await screen.findByRole('heading', { name: /Olá, Marina/ }, LENTO)).toBeInTheDocument()
    expect(screen.queryByText(/Só para consulta/)).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Funil de vendas' }))
    expect(await screen.findByRole('button', { name: 'Novo cliente' })).toBeInTheDocument()
  })

  it('administrador: três perfis; Representante pede qual e abre só para consulta', async () => {
    montar({ cliente: true, admin: true, consulta_representante: true })
    const lista = await screen.findByRole('group', { name: 'Perfis' })
    expect(within(lista).getAllByRole('button')).toHaveLength(3)
    await userEvent.click(within(lista).getByRole('button', { name: /Representante/ }))
    await userEvent.click(await screen.findByRole('button', { name: /Marina Duarte/ }, LENTO))
    expect(await screen.findByRole('heading', { name: /Olá, Marina/ }, LENTO)).toBeInTheDocument()
    expect(screen.getByText(/Só para consulta/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Funil de vendas' }))
    await screen.findByRole('heading', { name: 'Funil de vendas' })
    expect(screen.queryByRole('button', { name: 'Novo cliente' })).toBeNull()
  })

  it('trocar de perfil pelo topo: abre "Entrar como" e vai para o administrador', async () => {
    montar({ cliente: true, admin: true, consulta_representante: true })
    await userEvent.click(within(await screen.findByRole('group', { name: 'Perfis' })).getByRole('button', { name: /Cliente/ }))
    expect(await screen.findByRole('heading', { name: 'Minhas obras' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Trocar de perfil (agora: Cliente)' }))
    const folha = screen.getByRole('dialog', { name: 'Entrar como' })
    await userEvent.click(within(folha).getByRole('button', { name: /Administrador/ }))
    // Primeiro o painel termina de abrir (ele carrega à parte); só então o topo é o de verdade.
    expect(await screen.findByRole('navigation', { name: 'Menu do administrador' }, LENTO)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Trocar de perfil (agora: Administrador)' })).toBeInTheDocument()
  })

  it('"entrar direto no último que usei" fica guardado no aparelho', async () => {
    montar({ cliente: true, representante: true })
    await userEvent.click(within(await screen.findByRole('group', { name: 'Perfis' })).getByRole('button', { name: /Representante/ }))
    await screen.findByRole('heading', { name: /Olá, Marina/ }, LENTO)
    expect(localStorage.getItem('atlas.app.perfil')).toBe('representante')
  })

  it('com o último perfil guardado, abre direto nele', async () => {
    localStorage.setItem('atlas.app.perfil', 'representante')
    montar({ cliente: true, representante: true })
    expect(await screen.findByRole('heading', { name: /Olá, Marina/ }, LENTO)).toBeInTheDocument()
  })

  it('desligar a chave: da próxima vez pergunta de novo', async () => {
    montar({ cliente: true, representante: true })
    const chave = await screen.findByRole('switch', { name: /entrar direto no último/ })
    await userEvent.click(chave)
    await userEvent.click(within(screen.getByRole('group', { name: 'Perfis' })).getByRole('button', { name: /Cliente/ }))
    await screen.findByRole('heading', { name: 'Minhas obras' })
    expect(localStorage.getItem('atlas.app.perfil')).toBeNull()
  })

  it('se não der para saber os perfis (servidor antigo, sem internet), abre como cliente', async () => {
    const perfis = criarPerfisFixture({ cliente: true, representante: true, admin: false, consulta_representante: false })
    perfis.ver = async () => ({ ok: false, mensagem: 'Sem conexão com o servidor.' })
    render(<AppCelular api={criarApiCelularFixture()} intervalo={20} perfis={perfis} />)
    expect(await screen.findByRole('heading', { name: 'Minhas obras' })).toBeInTheDocument()
  })
})
