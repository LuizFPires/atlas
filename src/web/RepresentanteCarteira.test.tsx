// Carteira, Recebimentos e Mapa do representante (Luiz, 13/12/2026; protótipo aprovado às 11h06).
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { vi } from 'vitest'
import { TemaProvider } from '../tema/tema'
import { Representante } from './Representante'
import { criarRepresentanteFixture } from './representante-fixture'

const entrar = async (aba: string, api = criarRepresentanteFixture()) => {
  render(<TemaProvider><Representante api={api} /></TemaProvider>)
  await userEvent.type(await screen.findByLabelText('Seu e-mail'), 'marina@exemplo.com.br')
  await userEvent.type(screen.getByLabelText('Senha'), 'senha-de-teste')
  await userEvent.click(screen.getByRole('button', { name: /^Entrar/ }))
  await screen.findByRole('heading', { name: /Olá, Marina/ })
  await userEvent.click(screen.getByRole('link', { name: aba }))
  return api
}
const nomes = (r: HTMLElement) => within(r).getAllByRole('group').map((g) => g.getAttribute('aria-label'))

describe('Carteira', () => {
  beforeEach(() => { sessionStorage.clear(); localStorage.clear(); window.history.replaceState(null, '', '/representante') })

  it('menu: Contatos e Clientes viraram Carteira; o Mapa entrou', async () => {
    await entrar('Carteira')
    const menu = screen.getByRole('navigation', { name: 'Menu do representante' })
    expect(within(menu).queryByRole('link', { name: 'Contatos' })).toBeNull()
    expect(within(menu).queryByRole('link', { name: 'Clientes' })).toBeNull()
    expect(within(menu).getByRole('link', { name: 'Mapa' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: /Leads/, selected: true })).toBeInTheDocument()
  })

  it('leads: quem já fechou não entra; busca; filtros com quantos; último contato e etapa do funil', async () => {
    await entrar('Carteira')
    const lista = await screen.findByRole('region', { name: 'Seus leads' })
    await waitFor(() => expect(nomes(lista)).toEqual(['Juliana Reis', 'Paulo Mendes', 'Diego Faria']))
    const ju = within(lista).getByRole('group', { name: 'Juliana Reis' })
    expect(ju).toHaveTextContent('Conversa marcada')
    expect(ju).toHaveTextContent('ontem')
    await userEvent.type(screen.getByLabelText('Buscar na carteira'), 'oficina')
    expect(nomes(lista)).toEqual(['Paulo Mendes'])
    await userEvent.clear(screen.getByLabelText('Buscar na carteira'))
    await userEvent.click(within(screen.getByRole('group', { name: 'Filtrar leads' })).getByRole('button', { name: /Sem contato há 7\+ dias/ }))
    expect(screen.getByText(/Ninguém com esse filtro/)).toBeInTheDocument()
  })

  it('leads: WhatsApp com a mensagem pronta, e-mail e ligar', async () => {
    await entrar('Carteira')
    const ju = await screen.findByRole('group', { name: 'Juliana Reis' })
    expect(within(ju).getByRole('link', { name: 'WhatsApp para Juliana Reis' }).getAttribute('href')).toBe(`https://wa.me/5531900000000?text=${encodeURIComponent('Oi, Juliana! Tudo bem?')}`)
    expect(within(ju).getByRole('link', { name: 'E-mail para Juliana Reis' }).getAttribute('href')).toMatch(/^mailto:juliana@exemplo\.com\.br\?/)
    expect(within(ju).getByRole('link', { name: 'Ligar para Juliana Reis' }).getAttribute('href')).toBe('tel:31900000000')
  })

  it('leads: reunião marcada aparece no aviso e no filtro', async () => {
    await entrar('Carteira')
    expect(await screen.findByRole('note', { name: 'Reuniões marcadas' })).toHaveTextContent('Juliana Reis')
    await userEvent.click(within(screen.getByRole('group', { name: 'Filtrar leads' })).getByRole('button', { name: /Reunião marcada/ }))
    expect(nomes(screen.getByRole('region', { name: 'Seus leads' }))).toEqual(['Juliana Reis'])
  })

  it('novo lead: só o nome é obrigatório; depois de salvar ele aparece na lista', async () => {
    await entrar('Carteira')
    await userEvent.click(await screen.findByRole('button', { name: 'Novo lead' }))
    const form = screen.getByRole('form', { name: 'Novo contato' })
    await userEvent.type(within(form).getByLabelText('Nome'), 'Carla Souza')
    await userEvent.click(within(form).getByRole('button', { name: 'Salvar o contato' }))
    expect(await screen.findByRole('button', { name: 'Abrir Carla Souza' })).toBeInTheDocument()
    expect(screen.getByText('Carla Souza entrou nos seus leads.')).toBeInTheDocument()
  })

  // Luiz, 13/12/2026 (17h10): "Novo lead" abre numa gaveta lateral, só com texto nos campos (sem microfone).
  it('novo lead abre numa gaveta lateral, com os campos só de escrever, e fecha em "Não salvar"', async () => {
    await entrar('Carteira')
    await userEvent.click(await screen.findByRole('button', { name: 'Novo lead' }))
    const g = screen.getByRole('dialog', { name: 'Novo contato' })
    expect(g.closest('.ad-gaveta-fundo')).not.toBeNull()
    for (const r of ['Nome', 'Telefone (WhatsApp)', 'E-mail', 'Empresa', 'Cargo', 'Cidade', 'Estado']) expect(within(g).getByLabelText(r)).toBeInTheDocument()
    expect(within(g).queryByRole('button', { name: /Falar|microfone/i })).toBeNull()
    await userEvent.click(within(g).getByRole('button', { name: 'Não salvar' }))
    expect(screen.queryByRole('dialog', { name: 'Novo contato' })).not.toBeInTheDocument()
  })

  it('abrir o lead: dados, histórico e registrar o que aconteceu; voltar', async () => {
    await entrar('Carteira')
    await userEvent.click(await screen.findByRole('button', { name: 'Abrir Juliana Reis' }))
    expect(await screen.findByRole('heading', { name: 'Juliana Reis' })).toBeInTheDocument()
    const hist = screen.getByRole('region', { name: 'Histórico' })
    await userEvent.type(screen.getByLabelText('Conte com as suas palavras'), 'Liguei e ela pediu a proposta.')
    await userEvent.click(screen.getByRole('button', { name: 'Guardar no histórico' }))
    expect(await within(hist).findByText('Liguei e ela pediu a proposta.')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /Voltar aos contatos/ }))
    expect(await screen.findByRole('region', { name: 'Seus leads' })).toBeInTheDocument()
  })

  it('clientes: situação, plano, uso do Atlas e último uso; quem parou recebe "Oferecer ajuda", quem usa muito "Parabenizar"', async () => {
    await entrar('Carteira')
    await userEvent.click(screen.getByRole('tab', { name: /Clientes/ }))
    const lista = await screen.findByRole('region', { name: 'Seus clientes' })
    const tonho = within(lista).getByRole('group', { name: 'Oficina do Tonho' })
    expect(tonho).toHaveTextContent('Atrasado')
    expect(tonho).toHaveTextContent('Parado')
    const ajuda = within(tonho).getByRole('link', { name: 'Oferecer ajuda a Oficina do Tonho' })
    expect(decodeURIComponent(ajuda.getAttribute('href') ?? '')).toContain('Posso te ajudar em alguma coisa?')
    const trigo = within(lista).getByRole('group', { name: 'Padaria Trigo de Ouro' })
    expect(trigo).toHaveTextContent('Muito ativo')
    expect(within(trigo).getByRole('link', { name: 'Parabenizar Padaria Trigo de Ouro' })).toBeInTheDocument()
    expect(screen.getByRole('note', { name: 'Pedem atenção' })).toHaveTextContent('Oficina do Tonho')
  })

  it('clientes: filtros de uso (muito ativos, pouco uso, parados) e atrasados', async () => {
    await entrar('Carteira')
    await userEvent.click(screen.getByRole('tab', { name: /Clientes/ }))
    const f = screen.getByRole('group', { name: 'Filtrar clientes' })
    const lista = screen.getByRole('region', { name: 'Seus clientes' })
    await userEvent.click(within(f).getByRole('button', { name: /Muito ativos/ }))
    expect(nomes(lista)).toEqual(['Padaria Trigo de Ouro'])
    await userEvent.click(within(f).getByRole('button', { name: /Pouco uso/ }))
    expect(nomes(lista)).toEqual(['Studio Corpo Leve'])
    await userEvent.click(within(f).getByRole('button', { name: /Parados/ }))
    expect(nomes(lista)).toEqual(['Oficina do Tonho'])
  })

  it('lista ou cartões: a escolha fica guardada no aparelho', async () => {
    await entrar('Carteira')
    await userEvent.click(screen.getByRole('button', { name: 'Cartões' }))
    expect(screen.getByRole('button', { name: 'Cartões' })).toHaveAttribute('aria-pressed', 'true')
    expect(localStorage.getItem('atlas.representante.carteira-jeito')).toBe('cartoes')
  })
})

describe('Recebimentos', () => {
  beforeEach(() => { sessionStorage.clear(); localStorage.clear(); window.history.replaceState(null, '', '/representante') })

  it('números, curva com projeção e meta, e o mês a mês', async () => {
    await entrar('Recebimentos')
    const k = await screen.findByRole('group', { name: 'Seus números' })
    expect(k).toHaveTextContent('Você recebe neste mês')
    expect(k).toHaveTextContent('↑ 16% sobre o mês passado')
    expect(screen.getByRole('img', { name: /Curva de crescimento/ })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('tab', { name: 'Mês a mês' }))
    expect(screen.getByRole('region', { name: 'Recebimentos mês a mês' })).toHaveTextContent('novembro de 2026')
  })

  // Luiz, 13/12/2026 (17h15): a tela em 3 abas — Principal, Fechados a caminho e Mês a mês.
  it('três abas: Principal (curva, simulador, metas), Fechados a caminho e Mês a mês', async () => {
    await entrar('Recebimentos')
    const abas = within(await screen.findByRole('tablist', { name: 'Recebimentos' })).getAllByRole('tab')
    expect(abas.map((a) => a.textContent)).toEqual(['Principal', expect.stringMatching(/^Fechados, a caminho/), 'Mês a mês'])
    expect(screen.getByRole('region', { name: 'E se eu fechar' })).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Fechados, a caminho' })).toBeNull()
    await userEvent.click(abas[1])
    expect(screen.getByRole('region', { name: 'Fechados, a caminho' })).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'E se eu fechar' })).toBeNull()
  })

  it('"E se eu fechar…": mexer na régua muda quanto passa a receber', async () => {
    await entrar('Recebimentos')
    const caixa = await screen.findByRole('region', { name: 'E se eu fechar' })
    await waitFor(() => expect(caixa).toHaveTextContent(/negócios abertos no funil \(3 negócios\)/))
    const antes = caixa.textContent
    fireEvent.change(within(caixa).getByRole('slider', { name: 'Quanto do funil você fecha' }), { target: { value: '100' } })
    expect(caixa).toHaveTextContent('fechando 100% do funil')
    expect(caixa.textContent).not.toBe(antes)
  })

  it('"E se eu fechar…": escolhe as colunas do funil que entram e mostra a conta em palavras simples', async () => {
    await entrar('Recebimentos')
    const caixa = await screen.findByRole('region', { name: 'E se eu fechar' })
    await waitFor(() => expect(caixa).toHaveTextContent(/negócios abertos no funil \(3 negócios\)/))
    const colunas = within(caixa).getByRole('group', { name: 'Colunas do funil que entram na conta' })
    expect(within(colunas).getAllByRole('button', { pressed: true })).toHaveLength(5)
    await userEvent.click(within(colunas).getByRole('button', { name: /^Novo/ }))
    expect(within(colunas).getByRole('button', { name: /^Novo/, pressed: false })).toBeInTheDocument()
    expect(caixa).toHaveTextContent(/\(2 negócios\)/)
    expect(localStorage.getItem('atlas.representante.simulador-colunas')).not.toContain('novo')
    const conta = within(caixa).getByRole('list', { name: 'Como a conta é feita' })
    expect(conta).toHaveTextContent('O plano anual conta 1/12 por mês')
    expect(conta).toHaveTextContent(/sobre o valor líquido/)
    expect(conta).toHaveTextContent(/“Fechou” não entra/)
  })

  it('"Fechados, a caminho": quem fechou no funil e ainda não pagou, quanto vem por mês e o botão do link; a curva mostra com eles', async () => {
    await entrar('Recebimentos')
    expect(await screen.findByRole('img', { name: /Curva de crescimento/ })).toHaveAccessibleName(/com os fechados/)
    await userEvent.click(screen.getByRole('tab', { name: /^Fechados, a caminho/ }))
    const caixa = await screen.findByRole('region', { name: 'Fechados, a caminho' })
    await waitFor(() => expect(caixa).toHaveTextContent('Renata Lopes'))
    expect(caixa).toHaveTextContent('Master anual')
    expect(caixa).toHaveTextContent(/\+R\$ [\d.]+\/mês quando pagarem/)
    expect(within(caixa).getByRole('link', { name: 'Mandar o meu link para Renata' })).toHaveAttribute('href', expect.stringContaining('atlas-ia.app.br%2Fr%2Fmarina'))
  })

  // Luiz, 13/12/2026 (13h24): "o que essa sombra verde representa? … não deixar nenhuma informação no ar".
  it('a curva explica cada linha e a sombra numa legenda com palavras simples, com os valores do último mês', async () => {
    await entrar('Recebimentos')
    const leg = await screen.findByRole('list', { name: 'O que cada linha do gráfico mostra' })
    await waitFor(() => expect(leg).toHaveTextContent('com os fechados'))
    const itens = within(leg).getAllByRole('listitem').map((li) => li.textContent ?? '')
    expect(itens.some((t) => /Linha cheia.*o que você recebeu de verdade/i.test(t))).toBe(true)
    expect(itens.some((t) => /Tracejada.*cresceu em média R\$\s[\d.]+ por mês.*continua esse ritmo/i.test(t))).toBe(true)
    expect(itens.some((t) => /Sombra verde.*tirada do seu histórico.*variou cerca de R\$\s[\d.]+.*o mês que vem deve ficar entre R\$\s[\d.]+ e R\$\s[\d.]+/i.test(t))).toBe(true)
    expect(leg).not.toHaveTextContent('18%')
    expect(itens.some((t) => /Pontilhada.*com os fechados.*quando pagarem/i.test(t))).toBe(true)
    expect(itens.some((t) => /Roxa.*sua meta/i.test(t))).toBe(true)
  })

  it('metas: mostra o progresso e o que falta; mudar e salvar', async () => {
    const api = await entrar('Recebimentos', criarRepresentanteFixture())
    const salvar = vi.spyOn(api, 'salvarMetas')
    const m = await screen.findByRole('region', { name: 'Suas metas' })
    expect(within(m).getByRole('group', { name: 'Meta de receita' })).toHaveTextContent('de R$ 35.000')
    await userEvent.click(within(m).getByRole('button', { name: 'Mudar as metas' }))
    const f = within(m).getByRole('form', { name: 'Suas metas do mês' })
    await userEvent.clear(within(f).getByLabelText('Quanto quero receber no mês (R$)'))
    await userEvent.type(within(f).getByLabelText('Quanto quero receber no mês (R$)'), '40000')
    await userEvent.type(within(f).getByLabelText('Reuniões no mês'), '12')
    await userEvent.click(within(f).getByRole('button', { name: 'Salvar as metas' }))
    expect(salvar).toHaveBeenCalledWith({ receita: 40000, clientes: 6, reunioes: 12 })
    expect(await screen.findByText('Metas salvas.')).toBeInTheDocument()
    expect(within(m).getByRole('group', { name: 'Meta de receita' })).toHaveTextContent('de R$ 40.000')
  })
})

describe('Mapa', () => {
  beforeEach(() => { sessionStorage.clear(); localStorage.clear(); window.history.replaceState(null, '', '/representante') })
  it('clientes por cidade (sem quem cancelou); trocar para leads', async () => {
    await entrar('Mapa')
    const r = await screen.findByRole('region', { name: 'Por cidade' })
    expect(within(r).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['Belo Horizonte/MG1 cliente', 'Betim/MG1 cliente', 'Contagem/MG1 cliente', 'Nova Lima/MG1 cliente'])
    await userEvent.click(screen.getByRole('button', { name: 'Leads' }))
    await waitFor(() => expect(within(r).getAllByRole('listitem')[0]).toHaveTextContent('Belo Horizonte/MG'))
  })
})

describe('Início: para fazer hoje e agenda de hoje', () => {
  beforeEach(() => { sessionStorage.clear(); localStorage.clear(); window.history.replaceState(null, '', '/representante') })
  const naHome = async (api = criarRepresentanteFixture()) => {
    render(<TemaProvider><Representante api={api} /></TemaProvider>)
    await userEvent.type(await screen.findByLabelText('Seu e-mail'), 'marina@exemplo.com.br')
    await userEvent.type(screen.getByLabelText('Senha'), 'senha-de-teste')
    await userEvent.click(screen.getByRole('button', { name: /^Entrar/ }))
    await screen.findByRole('heading', { name: /Olá, Marina/ })
    return api
  }
  it('a lista junta cliente atrasado e cliente parado, com a ação ali mesmo', async () => {
    await naHome()
    const r = await screen.findByRole('region', { name: 'Para fazer hoje' })
    await waitFor(() => expect(within(r).getAllByRole('listitem').length).toBeGreaterThan(0))
    expect(r).toHaveTextContent('Oficina do Tonho está com o pagamento atrasado')
    const ajuda = within(r).getByRole('link', { name: 'Lembrar: Oficina do Tonho' })
    expect(decodeURIComponent(ajuda.getAttribute('href') ?? '')).toContain('o pagamento do Atlas deste mês ainda não entrou')
  })
  it('marcar como feito risca, conta e fica guardado no aparelho; desmarcar volta', async () => {
    await naHome()
    const r = await screen.findByRole('region', { name: 'Para fazer hoje' })
    const marcar = await within(r).findByRole('checkbox', { name: /Marcar como feito: Oficina do Tonho está com o pagamento atrasado/ })
    await userEvent.click(marcar)
    expect(within(r).getByRole('checkbox', { name: /Desmarcar: Oficina do Tonho/ })).toHaveAttribute('aria-checked', 'true')
    expect(r).toHaveTextContent(/1 de \d+ feitas/)
    const dia = new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 10)
    expect(JSON.parse(localStorage.getItem(`atlas.representante.feitas.${dia}`) ?? '[]')).toEqual(['atrasado:tonho@exemplo.com.br'])
    await userEvent.click(within(r).getByRole('checkbox', { name: /Desmarcar: Oficina do Tonho/ }))
    expect(r).toHaveTextContent(/0 de \d+ feitas/)
  })
  it('agenda de hoje ao lado, com "Ver a agenda"', async () => {
    await naHome()
    const ag = await screen.findByRole('region', { name: 'Agenda de hoje' })
    await userEvent.click(within(ag).getByRole('button', { name: 'Ver a agenda' }))
    expect(await screen.findByRole('grid', { name: 'Horários' })).toBeInTheDocument()
  })
})
