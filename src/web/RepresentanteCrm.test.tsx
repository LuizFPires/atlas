import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { vi } from 'vitest'
import { TemaProvider } from '../tema/tema'
import { Representante } from './Representante'
import { criarRepresentanteFixture } from './representante-fixture'

// M91 parte 2 (Luiz, 05/12/2026): o CRM do representante, aproveitando o Pipeflow CRM dele.
// Quadro de Propostas (arrastar e soltar, e "Mover" para o celular), Contatos com histórico e os números no Início.
describe('CRM do representante', () => {
  beforeEach(() => { sessionStorage.clear(); localStorage.clear(); window.history.replaceState(null, '', '/representante') })
  const entrar = async (aba?: string, api = criarRepresentanteFixture()) => {
    render(<TemaProvider><Representante api={api} /></TemaProvider>)
    await userEvent.type(await screen.findByLabelText('Seu e-mail'), 'marina@exemplo.com.br')
    await userEvent.type(screen.getByLabelText('Senha'), 'senha-de-teste')
    await userEvent.click(screen.getByRole('button', { name: /^Entrar/ }))
    await screen.findByRole('heading', { name: /Olá, Marina/ })
    if (aba) await userEvent.click(screen.getByRole('link', { name: aba }))
    return api
  }
  const coluna = (nome: string) => screen.findByRole('region', { name: `Coluna ${nome}` })

  describe('Novos clientes (o quadro)', () => {
    const cartaoDe = async (col: string, nome: string) => within(await coluna(col)).findByRole('group', { name: nome })
    it('mostra as sete colunas com quantos e o total em reais de cada uma', async () => {
      await entrar('Funil de vendas')
      expect(await screen.findByRole('heading', { name: 'Funil de vendas' })).toBeInTheDocument()
      for (const nome of ['Novo', 'Conversa marcada', 'Conversando', 'Proposta enviada', 'Negociação', 'Fechou', 'Perdeu']) expect(await coluna(nome)).toBeInTheDocument()
      const novo = await coluna('Novo')
      expect(within(novo).getByText('1 cliente')).toBeInTheDocument()
      expect(within(novo).getByText('Total R$ 297,00')).toBeInTheDocument()
      expect(within(await coluna('Conversando')).getByText('Ninguém aqui')).toBeInTheDocument()
      expect(within(await coluna('Fechou')).getByText('Total R$ 3.811,20')).toBeInTheDocument()
    })

    it('o cartão mostra o cliente, a empresa, o plano, o valor e o retorno; prazo vencido e perto ficam marcados', async () => {
      await entrar('Funil de vendas')
      const cartao = await cartaoDe('Conversa marcada', 'Juliana Reis')
      expect(within(cartao).getByText('Loja da Ju · Team mensal')).toBeInTheDocument()
      expect(within(cartao).getByText('R$ 297,00')).toBeInTheDocument()
      expect(within(cartao).getByText(/Falar de novo em/)).toHaveClass('crm-prazo--perto')
      const vencido = await cartaoDe('Proposta enviada', 'Agenda da Clínica Sorriso')
      expect(within(vencido).getByText(/Era para falar em/)).toHaveClass('crm-prazo--vencido')
    })

    it('cadastro rápido: só nome e WhatsApp, sem microfone; o cartão nasce em Novo mostrando o que falta', async () => {
      const api = await entrar('Funil de vendas')
      const contato = vi.spyOn(api, 'salvarContato'), negocio = vi.spyOn(api, 'salvarNegocio')
      await userEvent.click(await screen.findByRole('button', { name: 'Novo cliente' }))
      const d = screen.getByRole('dialog', { name: 'Novo cliente' })
      expect(within(d).queryByRole('button', { name: 'Falar' })).toBeNull()
      expect(within(d).getByRole('button', { name: 'Salvar' })).toBeDisabled()
      await userEvent.type(within(d).getByLabelText('Nome do cliente'), 'Carla Souza')
      await userEvent.type(within(d).getByLabelText(/WhatsApp/), '(31) 98888-7777')
      await userEvent.click(within(d).getByRole('button', { name: 'Salvar' }))
      const cartao = await cartaoDe('Novo', 'Carla Souza')
      expect(within(cartao).getByText('+ plano')).toBeInTheDocument()
      expect(within(cartao).getByText('+ retorno')).toBeInTheDocument()
      expect(within(cartao).queryByText('+ WhatsApp')).toBeNull()
      expect(contato).toHaveBeenCalledWith({ nome: 'Carla Souza', telefone: '(31) 98888-7777' })
      expect(negocio).toHaveBeenCalledWith(expect.objectContaining({ titulo: 'Carla Souza', etapa: 'novo', contato_id: expect.any(String) }))
      expect(screen.queryByRole('dialog', { name: 'Novo cliente' })).toBeNull()
      expect(screen.getByText('Carla Souza entrou no seu quadro.')).toBeInTheDocument()
    })

    it('cadastro rápido: se a pessoa já está nos contatos, "Usar" liga o negócio a ela sem duplicar', async () => {
      const api = await entrar('Funil de vendas')
      const contato = vi.spyOn(api, 'salvarContato'), negocio = vi.spyOn(api, 'salvarNegocio')
      await userEvent.click(await screen.findByRole('button', { name: 'Novo cliente' }))
      const d = screen.getByRole('dialog', { name: 'Novo cliente' })
      await userEvent.type(within(d).getByLabelText('Nome do cliente'), 'mend')
      expect(within(d).getByText(/Já está nos seus contatos/)).toHaveTextContent('Paulo Mendes · Oficina Mendes')
      await userEvent.click(within(d).getByRole('button', { name: 'Usar Paulo Mendes' }))
      expect(within(d).getByLabelText('Nome do cliente')).toHaveValue('Paulo Mendes')
      await userEvent.click(within(d).getByRole('button', { name: 'Salvar' }))
      await screen.findByText('Paulo Mendes entrou no seu quadro.')
      expect(contato).not.toHaveBeenCalled()
      expect(negocio).toHaveBeenCalledWith(expect.objectContaining({ contato_id: 'paulo' }))
    })

    it('tocar no cartão abre a ficha completa: plano dá o valor, etapa e retorno por toque, observação vai para o histórico', async () => {
      const api = await entrar('Funil de vendas')
      const negocio = vi.spyOn(api, 'salvarNegocio'), nota = vi.spyOn(api, 'criarAtividade')
      await userEvent.click(within(await cartaoDe('Novo', 'Paulo Mendes')).getByRole('button', { name: 'Abrir Paulo Mendes' }))
      const f = screen.getByRole('form', { name: 'Ficha de Paulo Mendes' })
      expect(within(f).getByLabelText('Nome do cliente')).toHaveValue('Paulo Mendes')
      expect(within(f).getByLabelText(/^Empresa/)).toHaveValue('Oficina Mendes')
      expect(within(f).getByRole('button', { name: /Team/, pressed: true })).toBeInTheDocument()
      await userEvent.click(within(f).getByRole('button', { name: /Master/ }))
      await userEvent.click(within(f).getByRole('button', { name: 'Anual −20%' }))
      expect(within(f).getByText('Valor: R$ 3.811,20 por ano.')).toBeInTheDocument()
      await userEvent.click(within(f).getByRole('button', { name: 'Conversando' }))
      await userEvent.click(within(f).getByRole('button', { name: 'Em 1 semana' }))
      expect(within(f).getByText(/O cartão avisa no dia\./)).toBeInTheDocument()
      await userEvent.type(within(f).getByLabelText(/Observação/), 'Quer começar em janeiro.')
      await userEvent.click(within(f).getByRole('button', { name: 'Salvar' }))
      const cartao = await cartaoDe('Conversando', 'Paulo Mendes')
      expect(within(cartao).getByText('Oficina Mendes · Master anual')).toBeInTheDocument()
      expect(negocio).toHaveBeenCalledWith(expect.objectContaining({ id: 'n1', titulo: 'Plano Master anual', valor: '3811.2', etapa: 'conversando', contato_id: 'paulo', prazo: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/) }))
      expect(nota).toHaveBeenCalledWith({ contato_id: 'paulo', tipo: 'nota', descricao: 'Quer começar em janeiro.' })
      expect(screen.queryByRole('form', { name: /^Ficha de/ })).toBeNull()
    })

    it('"Preencher tudo agora" leva o nome para a ficha; salvar cria o contato e o negócio', async () => {
      const api = await entrar('Funil de vendas')
      const contato = vi.spyOn(api, 'salvarContato')
      await userEvent.click(await screen.findByRole('button', { name: 'Novo cliente' }))
      await userEvent.type(screen.getByLabelText('Nome do cliente'), 'Ana Prado')
      await userEvent.click(screen.getByRole('button', { name: 'Preencher tudo agora' }))
      const f = screen.getByRole('form', { name: 'Ficha de Ana Prado' })
      await userEvent.type(within(f).getByLabelText(/^Empresa/), 'Salão Prado')
      await userEvent.click(within(f).getByRole('button', { name: /Start/ }))
      await userEvent.click(within(f).getByRole('button', { name: 'Salvar' }))
      const cartao = await cartaoDe('Novo', 'Ana Prado')
      expect(within(cartao).getByText('Salão Prado · Start mensal')).toBeInTheDocument()
      expect(contato).toHaveBeenCalledWith(expect.objectContaining({ nome: 'Ana Prado', empresa: 'Salão Prado' }))
    })

    it('o erro do servidor ao salvar aparece na ficha', async () => {
      const api = criarRepresentanteFixture()
      api.salvarNegocio = async () => ({ ok: false, mensagem: 'Confira o valor: use só números, como 297 ou 297,00.' })
      await entrar('Funil de vendas', api)
      await userEvent.click(within(await cartaoDe('Novo', 'Paulo Mendes')).getByRole('button', { name: 'Abrir Paulo Mendes' }))
      const f = screen.getByRole('form', { name: 'Ficha de Paulo Mendes' })
      await userEvent.click(within(f).getByRole('button', { name: 'Salvar' }))
      expect(await within(f).findByRole('alert')).toHaveTextContent('Confira o valor')
    })

    it('"Mover" (para o celular) leva o cartão para o fim da outra coluna e avisa', async () => {
      const api = criarRepresentanteFixture()
      const pedidos: Array<[string, string, number]> = []
      const mover = api.moverNegocio
      api.moverNegocio = async (id, etapa, posicao) => { pedidos.push([id, etapa, posicao]); return mover(id, etapa, posicao) }
      await entrar('Funil de vendas', api)
      const cartao = await cartaoDe('Novo', 'Paulo Mendes')
      await userEvent.selectOptions(within(cartao).getByLabelText('Mover Paulo Mendes para'), 'proposta')
      expect(await cartaoDe('Proposta enviada', 'Paulo Mendes')).toBeInTheDocument()
      expect(within(await coluna('Novo')).getByText('Ninguém aqui')).toBeInTheDocument()
      expect(pedidos).toEqual([['n1', 'proposta', 2048]])
      expect(await screen.findByText('Paulo Mendes foi para Proposta enviada.')).toBeInTheDocument()
    })

    it('se o servidor recusar a mudança, o cartão volta para onde estava e o erro aparece', async () => {
      const api = criarRepresentanteFixture()
      api.moverNegocio = async () => ({ ok: false, mensagem: 'Sem conexão com o servidor. Veja a sua internet e tente de novo.' })
      await entrar('Funil de vendas', api)
      const cartao = await cartaoDe('Novo', 'Paulo Mendes')
      await userEvent.selectOptions(within(cartao).getByLabelText('Mover Paulo Mendes para'), 'proposta')
      expect(await screen.findByRole('alert')).toHaveTextContent('Sem conexão com o servidor')
      expect(await cartaoDe('Novo', 'Paulo Mendes')).toBeInTheDocument()
    })

    it('tirar do quadro fica dentro da ficha e pede confirmação', async () => {
      await entrar('Funil de vendas')
      await userEvent.click(within(await cartaoDe('Novo', 'Paulo Mendes')).getByRole('button', { name: 'Abrir Paulo Mendes' }))
      await userEvent.click(screen.getByRole('button', { name: 'Tirar do quadro' }))
      const aviso = screen.getByRole('alertdialog', { name: 'Tirar do quadro?' })
      await userEvent.click(within(aviso).getByRole('button', { name: 'Sim, tirar' }))
      expect(await within(await coluna('Novo')).findByText('Ninguém aqui')).toBeInTheDocument()
    })
  })

  describe('quadro sanfona (computador)', () => {
    const largura = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'clientWidth')
    beforeEach(() => { Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get() { return 1000 } }); window.innerWidth = 1280 })
    afterEach(() => { if (largura) Object.defineProperty(HTMLElement.prototype, 'clientWidth', largura); window.innerWidth = 1024 })

    it('mouse numa coluna: ela abre e as outras viram tiras com o nome e quantos clientes', async () => {
      await entrar('Funil de vendas')
      fireEvent.mouseEnter(await coluna('Conversa marcada'))
      await waitFor(() => expect(screen.getByRole('button', { name: 'Abrir a coluna Novo, 1 cliente' })).toBeInTheDocument())
      expect(within(await coluna('Conversa marcada')).getByRole('group', { name: 'Juliana Reis' })).toBeVisible()
      expect(await coluna('Novo')).toHaveClass('crm-coluna--fina')
      expect(within(await coluna('Novo')).getByRole('group', { name: 'Paulo Mendes', hidden: true })).not.toBeVisible()
      fireEvent.mouseLeave(document.querySelector('.crm-quadro')!)
      expect(await coluna('Novo')).not.toHaveClass('crm-coluna--fina')
    })

    it('tocar numa tira abre aquela coluna na hora (tablet, sem mouse)', async () => {
      await entrar('Funil de vendas')
      fireEvent.mouseEnter(await coluna('Conversa marcada'))
      await userEvent.click(await screen.findByRole('button', { name: 'Abrir a coluna Proposta enviada, 1 cliente' }))
      expect(await coluna('Proposta enviada')).not.toHaveClass('crm-coluna--fina')
      expect(await coluna('Conversa marcada')).toHaveClass('crm-coluna--fina')
    })

    it('o alfinete deixa a coluna sempre aberta e fica guardado no aparelho; tocar de novo solta', async () => {
      await entrar('Funil de vendas')
      expect(within(await coluna('Negociação')).queryByRole('button', { name: /Deixar a coluna/ })).toBeNull()
      fireEvent.mouseEnter(await coluna('Negociação'))
      await userEvent.click(await within(await coluna('Negociação')).findByRole('button', { name: 'Deixar a coluna Negociação aberta' }))
      fireEvent.mouseLeave(document.querySelector('.crm-quadro')!)
      expect(within(await coluna('Negociação')).getByRole('button', { name: 'Soltar a coluna Negociação' })).toHaveAttribute('aria-pressed', 'true')
      expect(await coluna('Negociação')).toHaveClass('crm-coluna--fixa')
      expect(await coluna('Novo')).toHaveClass('crm-coluna--fina')
      expect(JSON.parse(localStorage.getItem('atlas.representante.colunas-fixas') ?? '[]')).toEqual(['negociacao'])
      await userEvent.click(within(await coluna('Negociação')).getByRole('button', { name: 'Soltar a coluna Negociação' }))
      expect(await coluna('Novo')).not.toHaveClass('crm-coluna--fina')
      expect(JSON.parse(localStorage.getItem('atlas.representante.colunas-fixas') ?? '[]')).toEqual([])
    })

    it('alfinetes demais para a tela: aparece a barra de rolar', async () => {
      localStorage.setItem('atlas.representante.colunas-fixas', JSON.stringify(['novo', 'conversando', 'proposta', 'negociacao']))
      await entrar('Funil de vendas')
      await coluna('Novo')
      expect(document.querySelector('.crm-quadro')).toHaveClass('crm-quadro--rola')
    })

    it('no celular fica o jeito de antes: sem tiras e sem alfinete', async () => {
      window.innerWidth = 390
      await entrar('Funil de vendas')
      fireEvent.mouseEnter(await coluna('Conversa marcada'))
      await new Promise((r) => setTimeout(r, 200))
      expect(await coluna('Novo')).not.toHaveClass('crm-coluna--fina')
      expect(screen.queryByRole('button', { name: /^Deixar a coluna/ })).toBeNull()
    })
  })

  describe('Contatos', () => {
    it('lista com busca e filtro por situação', async () => {
      await entrar('Contatos')
      const lista = await screen.findByRole('region', { name: 'Seus contatos' })
      expect(within(lista).getAllByRole('button', { name: /^Abrir / })).toHaveLength(4)
      await userEvent.type(screen.getByLabelText('Buscar contato'), 'oficina')
      expect(within(lista).getAllByRole('button', { name: /^Abrir / }).map((b) => b.getAttribute('aria-label'))).toEqual(['Abrir Paulo Mendes'])
      await userEvent.clear(screen.getByLabelText('Buscar contato'))
      await userEvent.selectOptions(screen.getByLabelText('Mostrar'), 'perdido')
      expect(within(lista).getAllByRole('button', { name: /^Abrir / }).map((b) => b.getAttribute('aria-label'))).toEqual(['Abrir Diego Faria'])
      await userEvent.type(screen.getByLabelText('Buscar contato'), 'zzz')
      expect(within(lista).getByText(/Nenhum contato com essa busca/)).toBeInTheDocument()
    })

    it('novo contato: só o nome é obrigatório; depois de salvar ele aparece na lista', async () => {
      await entrar('Contatos')
      await userEvent.click(await screen.findByRole('button', { name: 'Novo contato' }))
      const form = screen.getByRole('form', { name: 'Novo contato' })
      expect(within(form).getByRole('button', { name: 'Salvar o contato' })).toBeDisabled()
      await userEvent.type(within(form).getByLabelText('Nome'), 'Carla Souza')
      await userEvent.type(within(form).getByLabelText(/^Empresa/), 'Padaria Souza')
      await userEvent.click(within(form).getByRole('button', { name: 'Salvar o contato' }))
      expect(await screen.findByRole('button', { name: 'Abrir Carla Souza' })).toBeInTheDocument()
    })

    it('abre o contato: dados, histórico do mais novo para o mais velho e registrar o que aconteceu', async () => {
      await entrar('Contatos')
      await userEvent.click(await screen.findByRole('button', { name: 'Abrir Juliana Reis' }))
      expect(await screen.findByRole('heading', { name: 'Juliana Reis' })).toBeInTheDocument()
      expect(screen.getByText(/juliana@exemplo.com.br/)).toBeInTheDocument()
      const hist = screen.getByRole('region', { name: 'Histórico' })
      const itens = () => within(hist).getAllByRole('listitem').map((li) => li.textContent ?? '')
      expect(itens()[0]).toContain('Mandei o meu link de venda')
      expect(itens()[1]).toContain('Marcou conversa pelo site')
      await userEvent.selectOptions(screen.getByLabelText('O que aconteceu?'), 'ligacao')
      await userEvent.type(screen.getByLabelText('Conte com as suas palavras'), 'Liguei e ela pediu a proposta.')
      await userEvent.click(screen.getByRole('button', { name: 'Guardar no histórico' }))
      expect(await within(hist).findByText('Liguei e ela pediu a proposta.')).toBeInTheDocument()
      expect(itens()[0]).toContain('Ligação')
      await userEvent.click(screen.getByRole('button', { name: /Voltar aos contatos/ }))
      expect(await screen.findByRole('region', { name: 'Seus contatos' })).toBeInTheDocument()
    })

    it('muda a situação do contato e apaga com confirmação', async () => {
      await entrar('Contatos')
      await userEvent.click(await screen.findByRole('button', { name: 'Abrir Paulo Mendes' }))
      await userEvent.selectOptions(await screen.findByLabelText('Situação do contato'), 'em_contato')
      expect(await screen.findByText('Situação guardada.')).toBeInTheDocument()
      await userEvent.click(screen.getByRole('button', { name: 'Apagar este contato' }))
      const aviso = screen.getByRole('alertdialog', { name: 'Apagar Paulo Mendes?' })
      expect(aviso).toHaveTextContent(/O histórico dele vai junto/)
      await userEvent.click(within(aviso).getByRole('button', { name: 'Sim, apagar' }))
      const lista = await screen.findByRole('region', { name: 'Seus contatos' })
      expect(within(lista).queryByRole('button', { name: 'Abrir Paulo Mendes' })).not.toBeInTheDocument()
    })
  })

  it('Início: os números dos negócios (abertos, valor em aberto, conversão) e os próximos prazos', async () => {
    await entrar()
    const g = await screen.findByRole('group', { name: 'Seus negócios' })
    expect(within(g).getByText('3')).toBeInTheDocument()
    expect(within(g).getByText('R$ 991,00')).toBeInTheDocument()
    expect(within(g).getByText('50,00%')).toBeInTheDocument()
    const prox = screen.getByRole('region', { name: 'Próximos prazos' })
    expect(within(prox).getAllByRole('listitem').map((li) => li.textContent ?? '')[0]).toContain('Agenda da Clínica Sorriso')
    expect(screen.getByRole('region', { name: 'Funil dos seus negócios' })).toBeInTheDocument()
  })

  it('desligado vê o quadro, mas sem os botões de criar, mover, editar e apagar', async () => {
    await entrar('Funil de vendas', criarRepresentanteFixture({ situacao: 'desligado' }))
    expect(await coluna('Novo')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Novo cliente' })).not.toBeInTheDocument()
    expect(screen.queryByLabelText(/^Mover /)).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Abrir [A-Z]/ })).not.toBeInTheDocument()
  })
})
