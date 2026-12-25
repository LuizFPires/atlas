// Luiz (25/12/2026 14h52, protótipo "Obra no celular", opção A): dentro da obra, uma barra embaixo com 4 abas — Obra, Mudanças,
// Usar e Ajustes — e o botão redondo de Pedir mudança no meio. Cada assunto tem a sua casa; um ponto âmbar mostra onde há algo
// esperando você.
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { AppCelular } from './AppCelular'
import { criarApiCelularFixture, lerMomento } from './api'
import type { MomentoCelular } from '../app/celular-remoto'

const ocorrencia: MomentoCelular['ocorrencia'] = { id: 4, titulo: 'Z-API: precisa de você', motivo: 'Falta uma coisa que só você consegue fazer.', minutos: 5, passos: [{ titulo: 'Entre no FIO com o seu e-mail e crie a conta da sua construtora.', desc: '' }], campo: null }

function momentoFio(extra: Partial<MomentoCelular> = {}): MomentoCelular {
  return {
    nivel: 'esperando', selo: '', rotulo: '', titulo: '', texto: '', acoes: [], ajuda: [], modo: 'auto',
    noar: { fase: 'noar', nome: 'meu-fio', endereco: 'https://meu-fio.vercel.app', novidade: false, sugestao: 'meu-fio', passos: [], achados: [], erro: null, aviso: null },
    mudanca: { plano: null, pedidos: [
      { id: 'p005', nome: 'Ligar', titulo: 'Ligar a Z-API à entrada de mensagens', texto: 'Qual é a URL do webhook?', status: 'em-andamento', fila: 'agora', pct: 95, andamento: 'demorando', podeCancelar: true, podeDescartar: false },
      { id: 'p008', nome: 'Ligar', titulo: 'Ligar a Z-API à entrada de mensagens', texto: 'Qual é a URL do webhook?', status: 'em-andamento', fila: 'fila', posicao: 1, podeCancelar: true, podeDescartar: false },
    ] },
    ...extra,
  }
}

async function abrirAgenda(momento: MomentoCelular) {
  const api = criarApiCelularFixture({ momentos: { o1: momento } })
  render(<AppCelular api={api} intervalo={20} />)
  await userEvent.click(await screen.findByRole('button', { name: /Agenda da Barbearia/ }))
  return api
}

const barra = () => screen.getByRole('tablist', { name: 'Partes da obra' })

test('a obra abre na aba Obra, com as 4 abas e o Falar com o Atlas no meio', async () => {
  await abrirAgenda(momentoFio())
  const abas = within(barra()).getAllByRole('tab').map((t) => t.textContent)
  expect(abas).toEqual(['Obra', 'Pedidos', 'Usar', 'Ajustes'])
  expect(within(barra()).getByRole('tab', { name: /Obra/ })).toHaveAttribute('aria-selected', 'true')
  expect(within(barra()).getByRole('button', { name: 'Falar com o Atlas' })).toBeInTheDocument()
  // A aba Obra é curta: andamento e o que precisa de você. Mudanças, Usar e Ajustes ficam nas abas deles.
  expect(screen.queryByRole('region', { name: 'Mudanças' })).toBeNull()
  expect(screen.queryByRole('group', { name: 'Como acompanhar a obra' })).toBeNull()
})

test('cada aba mostra a sua parte: Pedidos, Usar (no ar) e Ajustes (como acompanhar)', async () => {
  const api = await abrirAgenda(momentoFio())
  await userEvent.click(within(barra()).getByRole('tab', { name: /^Pedidos/ }))
  expect(screen.getByRole('region', { name: 'Mudanças' })).toBeInTheDocument()
  await userEvent.click(within(barra()).getByRole('tab', { name: /Usar/ }))
  expect(screen.getByRole('link', { name: /Abrir o Agenda da Barbearia/ })).toHaveAttribute('href', 'https://meu-fio.vercel.app')
  await userEvent.click(within(barra()).getByRole('tab', { name: /Ajustes/ }))
  const grupo = screen.getByRole('group', { name: 'Como acompanhar a obra' })
  await userEvent.click(within(grupo).getByRole('button', { name: /Etapa por etapa/ }))
  expect(api.pedidos.at(-1)).toEqual({ tipo: 'modo', obra_id: 'o1', dados: { modo: 'passo' } })
  expect(screen.getByRole('button', { name: /^Pausar a obra/ })).toBeInTheDocument()
})

test('o ponto âmbar mostra a aba que precisa de você', async () => {
  await abrirAgenda(momentoFio({ ocorrencia }))
  expect(within(barra()).getByRole('tab', { name: 'Obra · precisa de você' })).toBeInTheDocument()
  expect(within(barra()).getByRole('tab', { name: 'Pedidos' })).toBeInTheDocument()
})

test('com o plano esperando o seu OK, o ponto vai para Pedidos', async () => {
  await abrirAgenda(momentoFio({ mudanca: { plano: { entendi: 'Você quer o botão maior.', passos: ['Aumentar o botão'], minutos: 10, bloqueado: null }, pedidos: [] } }))
  expect(within(barra()).getByRole('tab', { name: 'Pedidos · precisa de você' })).toBeInTheDocument()
})

// Luiz (25/12/2026 13h36, FIO): "Sendo feita agora · 95% · Está demorando… você não precisa fazer nada" com a obra parada
// esperando ele. Com algo que só o dono faz aberto, a mudança diz que está parada esperando você, e onde.
test('mudança parada pela obra que precisa de você: diz parada, não "você não precisa fazer nada"', async () => {
  await abrirAgenda(momentoFio({ ocorrencia }))
  await userEvent.click(within(barra()).getByRole('tab', { name: /^Pedidos/ }))
  const mud = screen.getByRole('region', { name: 'Mudanças' })
  expect(within(mud).getByText(/Parada · 95% · espera você na aba Obra/)).toBeInTheDocument()
  expect(within(mud).queryByText(/você não precisa fazer nada/)).toBeNull()
})

// O mesmo pedido duas vezes (p005 e p008, FIO): a cópia diz que é repetida.
test('pedido repetido aparece marcado como repetido', async () => {
  await abrirAgenda(momentoFio())
  await userEvent.click(within(barra()).getByRole('tab', { name: /^Pedidos/ }))
  const mud = screen.getByRole('region', { name: 'Mudanças' })
  expect(within(mud).getAllByText(/Repetido: é igual a outro pedido da lista/)).toHaveLength(1)
})

// No ar sem o endereço (veio vazio do notebook): o nome já diz o endereço; nunca "Colocar no ar" com o sistema no ar.
test('no ar com endereço vazio: mostra o endereço pelo nome, sem "Colocar no ar"', async () => {
  const m = momentoFio()
  await abrirAgenda({ ...m, noar: { ...m.noar!, endereco: '' } })
  await userEvent.click(within(barra()).getByRole('tab', { name: /Usar/ }))
  expect(screen.queryByRole('button', { name: 'Colocar no ar' })).toBeNull()
  expect(screen.getByRole('link', { name: /Abrir o Agenda da Barbearia/ })).toHaveAttribute('href', 'https://meu-fio.vercel.app')
})

// Luiz (25/12/2026 15h21, FIO "só fica em 95%"): feita e esperando só o teste com dados reais.
test('mudança feita esperando o teste: diz isso, sem "Sendo feita agora"', async () => {
  const m = momentoFio()
  await abrirAgenda({ ...m, mudanca: { plano: null, pedidos: [{ id: 'p005', nome: 'Ligar', titulo: 'Ligar a Z-API', texto: 'x', status: 'em-andamento', fila: null, andamento: 'teste', podeCancelar: true, podeDescartar: false }] } })
  await userEvent.click(within(barra()).getByRole('tab', { name: /^Pedidos/ }))
  const mud = screen.getByRole('region', { name: 'Mudanças' })
  expect(within(mud).getByText(/Já está feita\. Falta o teste com dados reais/)).toBeInTheDocument()
  expect(within(mud).queryByText(/Sendo feita agora/)).toBeNull()
})

// Luiz (25/12/2026 16h33, FIO): "cadê o pedido que acabei de fazer? Sumiu da tela". O notebook pôs o pedido na lista de pedidos,
// mas o celular jogava fora a lista ao ler o servidor: nada aparecia.
test('a lista de pedidos que vem do servidor chega na tela do celular', () => {
  const r = lerMomento({ obra_id: 'fio', nivel: 'defeito', titulo: 'Parou', acoes: [], ajuda: [], mudanca: { plano: null, pedidos: [],
    lista: [{ id: 'l-fe9d5ca4ab', titulo: 'Me passe a URL do webhook', texto: 'Me passe a URL do webhook do FIO.', estado: 'erro', desde: '2026-12-25T19:30:56.579Z', ajustes: 0 },
      { id: '../x', titulo: 'ruim', texto: 'x', estado: 'erro', desde: '', ajustes: 0 }, { id: 'l-1', titulo: 'estado estranho', texto: 'x', estado: 'apagar', desde: '', ajustes: 0 }],
    listaNoVisor: 'l-fe9d5ca4ab' } })!
  expect(r[1].mudanca?.lista).toEqual([{ id: 'l-fe9d5ca4ab', titulo: 'Me passe a URL do webhook', texto: 'Me passe a URL do webhook do FIO.', estado: 'erro', desde: '2026-12-25T19:30:56.579Z', ajustes: 0 }])
  expect(r[1].mudanca?.listaNoVisor).toBe('l-fe9d5ca4ab')
})

// Luiz (25/12/2026 16h39, protótipo "Falar com o Atlas" aprovado): o botão do meio é uma porta só. Pergunta o Atlas responde na
// hora (a conversa do Claude, que olha a obra); mudança vira pedido com "O Atlas entendeu assim" e "Pode fazer". A aba vira Pedidos.
describe('Falar com o Atlas', () => {
  test('o botão do meio se chama "Falar com o Atlas", abre "O que você precisa?" e manda para a conversa do Claude', async () => {
    const api = await abrirAgenda(momentoFio())
    expect(within(barra()).getByRole('tab', { name: /^Pedidos/ })).toBeInTheDocument()
    await userEvent.click(within(barra()).getByRole('button', { name: 'Falar com o Atlas' }))
    const folha = screen.getByRole('dialog', { name: 'Falar com o Atlas' })
    expect(within(folha).getByText('O que você precisa?')).toBeInTheDocument()
    await userEvent.type(within(folha).getByLabelText('Sua mensagem para o Atlas'), 'Qual é a URL do webhook?')
    await userEvent.click(within(folha).getByRole('button', { name: 'Enviar' }))
    expect(api.pedidos.at(-1)).toEqual({ tipo: 'ajuda', obra_id: 'o1', dados: { mensagem: 'Qual é a URL do webhook?' } })
  })

  test('depois da resposta, "Na verdade quero mudar o sistema" manda a última fala como pedido de mudança', async () => {
    const api = await abrirAgenda(momentoFio({ ajuda: [{ de: 'cliente', texto: 'Quero o boletim em PDF' }, { de: 'atlas', texto: 'Hoje o boletim sai só em texto.' }] }))
    await userEvent.click(within(barra()).getByRole('button', { name: 'Falar com o Atlas' }))
    await userEvent.click(within(screen.getByRole('dialog', { name: 'Falar com o Atlas' })).getByRole('button', { name: 'Na verdade quero mudar o sistema' }))
    expect(api.pedidos.at(-1)).toEqual({ tipo: 'mudanca', obra_id: 'o1', dados: { etapa: 'entender', texto: 'Quero o boletim em PDF' } })
  })

  test('mudança entendida aparece na conversa: "Pode fazer" autoriza, "Não era isso" descarta', async () => {
    const plano = { entendi: 'Todo boletim vai também em PDF.', passos: ['Gerar o PDF', 'Mandar junto'], minutos: 30, bloqueado: null }
    const api = await abrirAgenda(momentoFio({ mudanca: { plano, pedidos: [] } }))
    await userEvent.click(within(barra()).getByRole('button', { name: 'Falar com o Atlas' }))
    const folha = screen.getByRole('dialog', { name: 'Falar com o Atlas' })
    expect(within(folha).getByText('Todo boletim vai também em PDF.')).toBeInTheDocument()
    await userEvent.click(within(folha).getByRole('button', { name: 'Não era isso' }))
    expect(api.pedidos.at(-1)).toEqual({ tipo: 'mudanca', obra_id: 'o1', dados: { etapa: 'descartar_guardado' } })
    await userEvent.click(within(folha).getByRole('button', { name: 'Pode fazer' }))
    expect(api.pedidos.at(-1)).toEqual({ tipo: 'mudanca', obra_id: 'o1', dados: { etapa: 'fazer' } })
  })
})
