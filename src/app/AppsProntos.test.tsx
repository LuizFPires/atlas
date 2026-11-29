import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { AppsProntos } from './AppsProntos'
import { criarAppsProntosApi, criarAppsProntosFixture, type SituacaoApps } from './apps-prontos'

const situacao = (extra: Partial<SituacaoApps> = {}): SituacaoApps => ({ valor: 590, moeda: 'brl', inclusos: 1, inclusos_usados: 0, meus: [], disponiveis: ['barbearia', 'restaurante', 'mercearia', 'academia'], ...extra })

test('mostra os 4 apps com o preço (só aqui dentro) e o que o plano inclui', async () => {
  const apps = criarAppsProntosFixture(situacao())
  render(<AppsProntos apps={apps} abrirPagamento={vi.fn()} />)
  for (const n of ['Barbearia', 'Restaurante', 'Mercearia', 'Academia']) expect(await screen.findByRole('heading', { name: n })).toBeInTheDocument()
  expect(screen.getByText(/O seu plano inclui 1 app pronto/)).toBeInTheDocument()
  expect(screen.getAllByText('App no celular + sistema web')).toHaveLength(4)
  expect(screen.getAllByRole('button', { name: /Pegar o meu/ })).toHaveLength(4)
})

test('pegar o incluso: o app vira seu e os outros passam a ser comprados por R$ 590', async () => {
  const apps = criarAppsProntosFixture(situacao())
  render(<AppsProntos apps={apps} abrirPagamento={vi.fn()} />)
  fireEvent.click(await screen.findByRole('button', { name: 'Pegar o meu: Barbearia' }))
  expect(await screen.findByText('É SEU')).toBeInTheDocument()
  expect(screen.getAllByRole('button', { name: /Comprar por R\$ 590/ })).toHaveLength(3)
})

test('comprar abre o pagamento no navegador e avisa que o app aparece quando o pagamento passar', async () => {
  const apps = criarAppsProntosFixture(situacao({ inclusos: 0 }))
  const abrir = vi.fn(async () => {})
  render(<AppsProntos apps={apps} abrirPagamento={abrir} />)
  expect(await screen.findByText(/No plano anual do Team e do Master/)).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Comprar por R$ 590: Academia' }))
  await waitFor(() => expect(abrir).toHaveBeenCalledWith(expect.stringMatching(/^https:\/\/checkout\.stripe\.com\//)))
  expect(await screen.findByText(/A página de pagamento abriu no seu navegador/)).toBeInTheDocument()
})

test('em dólar para licença em inglês', async () => {
  render(<AppsProntos apps={criarAppsProntosFixture(situacao({ moeda: 'usd', inclusos: 0 }))} abrirPagamento={vi.fn()} />)
  expect(await screen.findByRole('button', { name: 'Comprar por US$ 590: Barbearia' })).toBeInTheDocument()
})

test('app que já é seu: "Montar como obra" pede o nome do negócio (com microfone) e monta', async () => {
  const montar = vi.fn(async () => {})
  render(<AppsProntos apps={criarAppsProntosFixture(situacao({ meus: [{ segmento: 'restaurante', origem: 'compra' }] }))} abrirPagamento={vi.fn()} onMontar={montar} />)
  fireEvent.click(await screen.findByRole('button', { name: 'Montar como obra: Restaurante' }))
  const campo = screen.getByLabelText(/Como se chama o seu negócio/)
  expect(screen.getAllByRole('button', { name: /microfone|falar/i }).length).toBeGreaterThan(0)
  fireEvent.change(campo, { target: { value: 'Cantina da Rosa' } })
  fireEvent.click(screen.getByRole('button', { name: 'Montar' }))
  await waitFor(() => expect(montar).toHaveBeenCalledWith('restaurante', 'Cantina da Rosa'))
})

test('montar que falha mostra a frase do servidor e deixa tentar de novo', async () => {
  const montar = vi.fn(async () => { throw new Error('Este app pronto ainda está sendo preparado.') })
  render(<AppsProntos apps={criarAppsProntosFixture(situacao({ meus: [{ segmento: 'academia', origem: 'incluso' }] }))} abrirPagamento={vi.fn()} onMontar={montar} />)
  fireEvent.click(await screen.findByRole('button', { name: 'Montar como obra: Academia' }))
  fireEvent.change(screen.getByLabelText(/Como se chama o seu negócio/), { target: { value: 'Corpo em Dia' } })
  fireEvent.click(screen.getByRole('button', { name: 'Montar' }))
  expect(await screen.findByText('Este app pronto ainda está sendo preparado.')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Montar' })).toBeEnabled()
})

test('sem resposta do servidor: frase de leigo e tentar de novo', async () => {
  const apps = { situacao: vi.fn().mockRejectedValueOnce(new Error('x')).mockResolvedValue(situacao()), pegar: vi.fn(), comprar: vi.fn() }
  render(<AppsProntos apps={apps} abrirPagamento={vi.fn()} />)
  fireEvent.click(await screen.findByRole('button', { name: 'Tentar de novo' }))
  expect(await screen.findByRole('heading', { name: 'Barbearia' })).toBeInTheDocument()
})

test('api: manda a credencial do computador e a conta; a mensagem do servidor vira o erro', async () => {
  const cofre = { ler: vi.fn(async () => JSON.stringify({ token: 'tok', email: 'ana@loja.com', nome: 'Ana' })), gravar: vi.fn(), apagar: vi.fn() }
  const chamadas: Array<{ url: string; corpo: Record<string, unknown> }> = []
  const f = vi.fn(async (url: string, init?: RequestInit) => {
    chamadas.push({ url, corpo: JSON.parse(String(init?.body)) })
    if (url.endsWith('/apps-prontos/pegar')) return new Response(JSON.stringify({ erro: 'sem_incluso', mensagem: 'Você já pegou.' }), { status: 403 })
    return new Response(JSON.stringify({ url: 'https://checkout.stripe.com/c/pay/cs_1' }), { status: 200 })
  }) as unknown as typeof fetch
  const api = criarAppsProntosApi({ cofre: cofre as never, hashComputador: async () => 'a'.repeat(64) }, 'https://api.test', 'conta-1', f)
  expect(await api.comprar('barbearia')).toBe('https://checkout.stripe.com/c/pay/cs_1')
  expect(chamadas[0]).toMatchObject({ url: 'https://api.test/apps-prontos/comprar', corpo: { segmento: 'barbearia', conta_id: 'conta-1', computador_hash: 'a'.repeat(64) } })
  await expect(api.pegar('academia')).rejects.toThrow('Você já pegou.')
  await act(async () => {})
})

test('app ainda em preparo: aparece com "Em breve", sem botão de pegar nem de comprar', async () => {
  render(<AppsProntos apps={criarAppsProntosFixture(situacao({ disponiveis: ['barbearia'] }))} abrirPagamento={vi.fn()} />)
  expect(await screen.findByRole('button', { name: 'Pegar o meu: Barbearia' })).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Pegar o meu: Academia' })).toBeNull()
  expect(screen.getAllByText('EM BREVE')).toHaveLength(3)
})

// Luiz, 28/11/2026: os apps prontos são construídos no próprio Atlas e o administrador manda a obra para a prateleira.
test('administrador: escolhe a obra e o ramo e manda para a prateleira', async () => {
  const enviar = vi.fn(async () => ({ arquivos: 42 }))
  render(<AppsProntos apps={criarAppsProntosFixture({ ...situacao(), admin: true })} abrirPagamento={vi.fn()} prateleira={{ obras: async () => ['barbearia-do-ze', 'outra'], enviar }} />)
  await screen.findByRole('option', { name: 'barbearia-do-ze' }) // a lista das obras chega depois
  fireEvent.change(screen.getByLabelText('Obra'), { target: { value: 'barbearia-do-ze' } })
  fireEvent.change(screen.getByLabelText('Ramo na prateleira'), { target: { value: 'barbearia' } })
  fireEvent.click(screen.getByRole('button', { name: 'Mandar para a prateleira' }))
  await waitFor(() => expect(enviar).toHaveBeenCalledWith('barbearia-do-ze', 'barbearia'))
  expect(await screen.findByText(/42 arquivos/)).toBeInTheDocument()
})

test('quem não é administrador não vê a parte de mandar para a prateleira', async () => {
  render(<AppsProntos apps={criarAppsProntosFixture(situacao())} abrirPagamento={vi.fn()} prateleira={{ obras: async () => [], enviar: vi.fn() }} />)
  await screen.findByRole('heading', { name: 'Barbearia' })
  expect(screen.queryByRole('button', { name: 'Mandar para a prateleira' })).toBeNull()
})

test('deixa claro: o app pronto vem pronto para usar e quem coloca no ar é o cliente, com as contas dele', async () => {
  render(<AppsProntos apps={criarAppsProntosFixture(situacao())} abrirPagamento={vi.fn()} />)
  expect(await screen.findByText(/Colocar no ar é com você/)).toBeInTheDocument()
})
