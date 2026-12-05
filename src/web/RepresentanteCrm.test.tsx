import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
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

  describe('Propostas (o quadro)', () => {
    it('mostra as sete colunas com quantos negócios e o total em reais de cada uma', async () => {
      await entrar('Propostas')
      for (const nome of ['Novo', 'Conversa marcada', 'Conversando', 'Proposta enviada', 'Negociação', 'Fechou', 'Perdeu']) expect(await coluna(nome)).toBeInTheDocument()
      const novo = await coluna('Novo')
      expect(within(novo).getByText('1 negócio')).toBeInTheDocument()
      expect(within(novo).getByText('Total R$ 297,00')).toBeInTheDocument()
      expect(within(await coluna('Conversando')).getByText('Sem negócios')).toBeInTheDocument()
      expect(within(await coluna('Fechou')).getByText('Total R$ 3.811,20')).toBeInTheDocument()
    })

    it('o cartão mostra nome, valor, contato e prazo; prazo vencido e prazo perto ficam marcados', async () => {
      await entrar('Propostas')
      const cartao = within(await coluna('Conversa marcada')).getByRole('group', { name: 'Plano Team da Loja da Ju' })
      expect(within(cartao).getByText('Juliana Reis · Loja da Ju')).toBeInTheDocument()
      expect(within(cartao).getByText(/Vence em/)).toHaveClass('crm-prazo--perto')
      const vencido = within(await coluna('Proposta enviada')).getByRole('group', { name: 'Agenda da Clínica Sorriso' })
      expect(within(vencido).getByText(/Venceu em/)).toHaveClass('crm-prazo--vencido')
    })

    it('novo negócio: preenche, salva e o cartão aparece na coluna escolhida', async () => {
      await entrar('Propostas')
      await userEvent.click(await screen.findByRole('button', { name: 'Novo negócio' }))
      const form = screen.getByRole('form', { name: 'Novo negócio' })
      await userEvent.type(within(form).getByLabelText('Nome do negócio'), 'Sistema da Padaria')
      await userEvent.type(within(form).getByLabelText('Valor (R$)'), '397,00')
      await userEvent.selectOptions(within(form).getByLabelText('Contato'), 'paulo')
      await userEvent.selectOptions(within(form).getByLabelText('Etapa'), 'conversando')
      await userEvent.click(within(form).getByRole('button', { name: 'Salvar o negócio' }))
      const cartao = await within(await coluna('Conversando')).findByRole('group', { name: 'Sistema da Padaria' })
      expect(within(cartao).getByText('R$ 397,00')).toBeInTheDocument()
      expect(within(cartao).getByText('Paulo Mendes · Oficina Mendes')).toBeInTheDocument()
      expect(screen.queryByRole('form', { name: 'Novo negócio' })).not.toBeInTheDocument()
    })

    it('o erro do servidor ao salvar aparece no formulário', async () => {
      const api = criarRepresentanteFixture()
      api.salvarNegocio = async () => ({ ok: false, mensagem: 'Confira o valor: use só números, como 297 ou 297,00.' })
      await entrar('Propostas', api)
      await userEvent.click(await screen.findByRole('button', { name: 'Novo negócio' }))
      const form = screen.getByRole('form', { name: 'Novo negócio' })
      await userEvent.type(within(form).getByLabelText('Nome do negócio'), 'Sistema da Padaria')
      await userEvent.click(within(form).getByRole('button', { name: 'Salvar o negócio' }))
      expect(await within(form).findByRole('alert')).toHaveTextContent('Confira o valor')
    })

    it('"Mover" (para o celular) leva o cartão para o fim da outra coluna e avisa', async () => {
      const api = criarRepresentanteFixture()
      const pedidos: Array<[string, string, number]> = []
      const mover = api.moverNegocio
      api.moverNegocio = async (id, etapa, posicao) => { pedidos.push([id, etapa, posicao]); return mover(id, etapa, posicao) }
      await entrar('Propostas', api)
      const cartao = within(await coluna('Novo')).getByRole('group', { name: 'Estoque da Oficina Mendes' })
      await userEvent.selectOptions(within(cartao).getByLabelText('Mover Estoque da Oficina Mendes para'), 'proposta')
      expect(await within(await coluna('Proposta enviada')).findByRole('group', { name: 'Estoque da Oficina Mendes' })).toBeInTheDocument()
      expect(within(await coluna('Novo')).getByText('Sem negócios')).toBeInTheDocument()
      expect(pedidos).toEqual([['n1', 'proposta', 2048]])
      expect(await screen.findByText('Negócio movido para Proposta enviada.')).toBeInTheDocument()
    })

    it('se o servidor recusar a mudança, o cartão volta para onde estava e o erro aparece', async () => {
      const api = criarRepresentanteFixture()
      api.moverNegocio = async () => ({ ok: false, mensagem: 'Sem conexão com o servidor. Veja a sua internet e tente de novo.' })
      await entrar('Propostas', api)
      const cartao = within(await coluna('Novo')).getByRole('group', { name: 'Estoque da Oficina Mendes' })
      await userEvent.selectOptions(within(cartao).getByLabelText('Mover Estoque da Oficina Mendes para'), 'proposta')
      expect(await screen.findByRole('alert')).toHaveTextContent('Sem conexão com o servidor')
      expect(within(await coluna('Novo')).getByRole('group', { name: 'Estoque da Oficina Mendes' })).toBeInTheDocument()
    })

    it('editar muda o valor; apagar pede confirmação', async () => {
      await entrar('Propostas')
      let cartao = within(await coluna('Novo')).getByRole('group', { name: 'Estoque da Oficina Mendes' })
      await userEvent.click(within(cartao).getByRole('button', { name: 'Editar Estoque da Oficina Mendes' }))
      const form = screen.getByRole('form', { name: 'Editar o negócio' })
      const valor = within(form).getByLabelText('Valor (R$)')
      await userEvent.clear(valor)
      await userEvent.type(valor, '500')
      await userEvent.click(within(form).getByRole('button', { name: 'Salvar o negócio' }))
      cartao = await within(await coluna('Novo')).findByRole('group', { name: 'Estoque da Oficina Mendes' })
      expect(within(cartao).getByText('R$ 500,00')).toBeInTheDocument()
      await userEvent.click(within(cartao).getByRole('button', { name: 'Apagar Estoque da Oficina Mendes' }))
      const aviso = screen.getByRole('alertdialog', { name: 'Apagar o negócio?' })
      expect(within(await coluna('Novo')).getByRole('group', { name: 'Estoque da Oficina Mendes' })).toBeInTheDocument()
      await userEvent.click(within(aviso).getByRole('button', { name: 'Sim, apagar' }))
      expect(await within(await coluna('Novo')).findByText('Sem negócios')).toBeInTheDocument()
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
      await userEvent.type(within(form).getByLabelText('Empresa'), 'Padaria Souza')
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
    await entrar('Propostas', criarRepresentanteFixture({ situacao: 'desligado' }))
    expect(await coluna('Novo')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Novo negócio' })).not.toBeInTheDocument()
    expect(screen.queryByLabelText(/^Mover /)).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Apagar / })).not.toBeInTheDocument()
  })
})
