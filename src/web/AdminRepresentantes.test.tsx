import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { TemaProvider } from '../tema/tema'
import { Admin } from './Admin'
import { criarAdminFixture } from './admin-fixture'

// M89 (Luiz, 04/12/2026): quem vende o Atlas e quanto cada um carrega; suspender, desligar e ligar venda à mão.
describe('aba Representantes', () => {
  beforeEach(() => { sessionStorage.clear(); localStorage.clear() })
  const abrir = async (api = criarAdminFixture()) => {
    render(<TemaProvider><Admin api={api} /></TemaProvider>)
    await userEvent.click(await screen.findByRole('link', { name: 'Representantes' }))
    return api
  }

  it('mostra o resumo e a lista com clientes, faturamento, faixa e quanto recebe, com 2 casas decimais', async () => {
    await abrir()
    const resumo = await screen.findByRole('group', { name: 'Resumo dos representantes' })
    expect(within(resumo).getByText('Representantes ativos')).toBeInTheDocument()
    expect(within(resumo).getByText('Vai para os representantes')).toBeInTheDocument()
    const lista = screen.getByRole('region', { name: 'Lista dos representantes' })
    const marina = within(lista).getByRole('button', { name: /Marina Duarte/ })
    expect(within(marina).getByText('438')).toBeInTheDocument()
    expect(within(marina).getByText('R$ 130.086,00')).toBeInTheDocument()
    expect(within(marina).getByText('25,00%')).toBeInTheDocument()
    expect(within(marina).getByText('R$ 31.223,89')).toBeInTheDocument() // 25,00% do líquido (bruto menos a taxa)
    expect(within(marina).getByText('Ativo')).toBeInTheDocument()
    expect(within(lista).getByText('Suspenso')).toBeInTheDocument()
    expect(within(lista).getByText('Desligado')).toBeInTheDocument()
    expect(screen.getByText(/A faixa de cada mês é a que a carteira fechou no mês anterior/)).toBeInTheDocument()
    expect(screen.getByText(/O faturamento bruto define a faixa; o percentual é aplicado sobre o líquido/)).toBeInTheDocument()
    expect(within(resumo).getByText(/líquido, depois da taxa: R\$ 244.088,14/)).toBeInTheDocument()
  })

  it('busca: acha pelo nome, código, cidade, estado ou e-mail, sem ligar para acento e maiúscula', async () => {
    await abrir()
    const lista = await screen.findByRole('region', { name: 'Lista dos representantes' })
    const busca = within(lista).getByRole('searchbox', { name: 'Buscar representante' })
    await userEvent.type(busca, 'otavio')
    expect(within(lista).getByRole('button', { name: /Otávio Nunes/ })).toBeInTheDocument()
    expect(within(lista).queryByRole('button', { name: /Marina Duarte/ })).toBeNull()
    expect(within(lista).getByText('1 de 5 representantes')).toBeInTheDocument()
    await userEvent.clear(busca); await userEvent.type(busca, 'RECIFE')
    expect(within(lista).getByRole('button', { name: /Helena Prado/ })).toBeInTheDocument()
    await userEvent.clear(busca); await userEvent.type(busca, 'ninguém assim')
    expect(within(lista).getByText('Ninguém com “ninguém assim”.')).toBeInTheDocument()
  })

  it('pagamento ainda sem a taxa lida: a tela avisa que entrou pelo valor cheio', async () => {
    const api = criarAdminFixture()
    const ver = api.verRepresentante
    api.verRepresentante = async (id) => { const r = await ver(id); return r.ok ? { ...r, representante: { ...r.representante, pagamentos_sem_taxa: 2 } } : r }
    await abrir(api)
    await userEvent.click(await screen.findByRole('button', { name: /Marina Duarte/ }))
    expect(await screen.findByText(/2 pagamentos deste mês ainda estão sem a taxa lida/)).toBeInTheDocument()
  })

  it('sem nenhum representante, explica o que fazer', async () => {
    const api = criarAdminFixture()
    api.representantes = async () => ({ ok: true, representantes: [], sem_representante: [], resumo: { ativos: 0, suspensos: 0, desligados: 0, clientes_carteiras: 0, clientes_atlas: 0, faturamento_carteiras: 0, liquido_carteiras: 0, vai_para_representantes: 0 } })
    await abrir(api)
    expect(await screen.findByText(/Você ainda não tem representantes/)).toBeInTheDocument()
  })

  it('novo representante: preenche, cria e mostra o link de venda dele', async () => {
    await abrir()
    await userEvent.click(await screen.findByRole('button', { name: 'Novo representante' }))
    const form = screen.getByRole('form', { name: 'Novo representante' })
    await userEvent.type(within(form).getByLabelText('Nome'), 'Paula Lima')
    await userEvent.type(within(form).getByLabelText('E-mail'), 'paula@exemplo.com.br')
    await userEvent.type(within(form).getByLabelText('Código de venda'), 'PAULA')
    expect(within(form).getByText('atlas-ia.app.br/r/paula')).toBeInTheDocument()
    await userEvent.click(within(form).getByRole('button', { name: 'Criar representante' }))
    expect(await screen.findByText(/Paula Lima já pode vender/)).toBeInTheDocument()
    expect(screen.getByText(/Para entrar no painel, peça para abrir atlas-ia.app.br\/representante e tocar em “Criar ou trocar a minha senha”/)).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'Lista dos representantes' })).getByRole('button', { name: /Paula Lima/ })).toBeInTheDocument()
  })

  it('se o login do representante não pôde ser criado, o admin é avisado', async () => {
    const api = criarAdminFixture()
    const criar = api.criarRepresentante
    api.criarRepresentante = async (d) => { const r = await criar(d); return r.ok ? { ...r, login_pronto: false } : r }
    await abrir(api)
    await userEvent.click(await screen.findByRole('button', { name: 'Novo representante' }))
    const form = screen.getByRole('form', { name: 'Novo representante' })
    await userEvent.type(within(form).getByLabelText('Nome'), 'Paula Lima')
    await userEvent.type(within(form).getByLabelText('E-mail'), 'paula@exemplo.com.br')
    await userEvent.type(within(form).getByLabelText('Código de venda'), 'paula')
    await userEvent.click(within(form).getByRole('button', { name: 'Criar representante' }))
    expect(await screen.findByText(/o login do painel não pôde ser criado agora/)).toBeInTheDocument()
  })

  it('na tela do representante dá para preparar o login do painel de novo', async () => {
    const api = await abrir()
    const pedidos: string[] = []
    api.prepararLoginRepresentante = async (id) => { pedidos.push(id); return { ok: true, login_pronto: true } }
    await userEvent.click(await screen.findByRole('button', { name: /Marina Duarte/ }))
    await userEvent.click(await screen.findByRole('button', { name: 'Preparar o login do painel' }))
    expect(await screen.findByText(/Login pronto. Peça para abrir atlas-ia.app.br\/representante e tocar em “Criar ou trocar a minha senha”/)).toBeInTheDocument()
    expect(pedidos).toEqual(['rep-marina'])
  })

  it('o erro do servidor aparece na tela, sem fechar o formulário', async () => {
    const api = criarAdminFixture()
    api.criarRepresentante = async () => ({ ok: false, mensagem: 'Esse código já é de outro representante. Escolha outro.' })
    await abrir(api)
    await userEvent.click(await screen.findByRole('button', { name: 'Novo representante' }))
    const form = screen.getByRole('form', { name: 'Novo representante' })
    await userEvent.type(within(form).getByLabelText('Nome'), 'Paula Lima')
    await userEvent.type(within(form).getByLabelText('E-mail'), 'paula@exemplo.com.br')
    await userEvent.type(within(form).getByLabelText('Código de venda'), 'marina')
    await userEvent.click(within(form).getByRole('button', { name: 'Criar representante' }))
    expect(await within(form).findByRole('alert')).toHaveTextContent('Esse código já é de outro representante')
  })

  it('abre um representante: faixa do mês, carteira, clientes, link e voltar', async () => {
    await abrir()
    await userEvent.click(await screen.findByRole('button', { name: /Marina Duarte/ }))
    expect(await screen.findByRole('heading', { name: 'Marina Duarte' })).toBeInTheDocument()
    expect(screen.getByText('atlas-ia.app.br/r/marina')).toBeInTheDocument()
    const clientes = screen.getByRole('region', { name: 'Clientes da carteira' })
    expect(within(clientes).getByText('Padaria Trigo de Ouro')).toBeInTheDocument()
    expect(within(clientes).getByText('Atrasado')).toBeInTheDocument()
    expect(screen.getByText(/A carteira é do Atlas/)).toBeInTheDocument()
    expect(screen.getByText(/25,00% do líquido de R\$ 124.895,57/)).toBeInTheDocument()
    expect(screen.getByText(/taxa do meio de pagamento: R\$ 5.190,43/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /Voltar aos representantes/ }))
    expect(await screen.findByRole('region', { name: 'Lista dos representantes' })).toBeInTheDocument()
  })

  it('suspender muda na hora; desligar pede confirmação e explica os 12 meses com o percentual de hoje', async () => {
    const api = await abrir()
    const pedidos: string[] = []
    const original = api.situacaoRepresentante
    api.situacaoRepresentante = async (id, s) => { pedidos.push(s); return original(id, s) }
    await userEvent.click(await screen.findByRole('button', { name: /Marina Duarte/ }))
    await userEvent.click(await screen.findByRole('button', { name: 'Suspender' }))
    expect(await screen.findByText('Suspenso')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Reativar' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Desligar' }))
    const aviso = screen.getByRole('alertdialog', { name: 'Desligar Marina Duarte?' })
    expect(aviso).toHaveTextContent(/por até 12 meses, com o percentual de hoje \(25,00%\)/)
    expect(aviso).toHaveTextContent(/não dá para desfazer/)
    expect(pedidos).toEqual(['suspenso'])
    await userEvent.click(within(aviso).getByRole('button', { name: 'Sim, desligar' }))
    expect(await screen.findByText('Desligado')).toBeInTheDocument()
    expect(pedidos).toEqual(['suspenso', 'desligado'])
    expect(screen.queryByRole('button', { name: 'Desligar' })).not.toBeInTheDocument()
  })

  it('ligar um cliente à mão pelo e-mail da compra', async () => {
    const api = await abrir()
    const ligados: Array<[string | null, string]> = []
    const original = api.ligarClienteRepresentante
    api.ligarClienteRepresentante = async (id, email) => { ligados.push([id, email]); return original(id, email) }
    await userEvent.click(await screen.findByRole('button', { name: /Marina Duarte/ }))
    await userEvent.type(await screen.findByLabelText('E-mail da compra do cliente'), 'novo@cliente.com')
    await userEvent.click(screen.getByRole('button', { name: 'Ligar este cliente a Marina Duarte' }))
    expect(await screen.findByText(/Pronto: novo@cliente.com agora está na carteira de Marina Duarte/)).toBeInTheDocument()
    expect(ligados).toEqual([['rep-marina', 'novo@cliente.com']])
  })

  it('vendas sem representante definido: escolher de quem é ou deixar sem', async () => {
    const api = await abrir()
    const ligados: Array<[string | null, string]> = []
    const original = api.ligarClienteRepresentante
    api.ligarClienteRepresentante = async (id, email) => { ligados.push([id, email]); return original(id, email) }
    const pend = await screen.findByRole('region', { name: 'Vendas sem representante definido' })
    expect(within(pend).getByText(/2 vendas sem representante definido/)).toBeInTheDocument()
    const primeira = within(pend).getByRole('group', { name: /Mercearia do Zeca/ })
    await userEvent.selectOptions(within(primeira).getByLabelText('De quem é esta venda?'), 'rep-caio')
    await userEvent.click(within(primeira).getByRole('button', { name: 'Ligar' }))
    const segunda = await within(pend).findByRole('group', { name: /Ateliê Fio Fino/ })
    await userEvent.click(within(segunda).getByRole('button', { name: 'Deixar sem representante' }))
    expect(ligados).toEqual([['rep-caio', 'zeca@exemplo.com.br'], [null, 'fio@exemplo.com.br']])
    expect(screen.queryByRole('region', { name: 'Vendas sem representante definido' })).not.toBeInTheDocument()
  })
})
