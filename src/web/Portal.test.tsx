import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { TemaProvider } from '../tema/tema'
import { Portal } from './Portal'
import { criarPortalApi, CHAVE_SESSAO, type ConfigPortal } from './portal-api'

const cfg: ConfigPortal = { api: 'https://api.test', authUrl: 'https://auth.test/auth/v1', anonKey: 'anon' }
const resp = (corpo: unknown, status = 200) => ({ ok: status < 400, status, json: async () => corpo }) as Response

beforeEach(() => sessionStorage.clear())

describe('login do portal', () => {
  test('e-mail e código: pede o código ao Auth do Atlas e abre a conta com o token', async () => {
    const f = vi.fn(async (url: string) => {
      if (url.endsWith('/portal/entrar/codigo')) return resp({})
      if (url.endsWith('/verify')) return resp({ access_token: 'jwt-ana' })
      if (url.endsWith('/portal/conta')) return resp(CONTA)
      return resp({ nome: 'Zé', empresa: 'Barbearia do Zé', email: 'ze@barbearia.com' })
    })
    const api = criarPortalApi(cfg, f as unknown as typeof fetch)
    render(<TemaProvider><Portal api={api} /></TemaProvider>)
    expect(screen.getByRole('heading', { name: 'Entrar na minha conta' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Falar' })).toBeInTheDocument() // microfone no campo
    await userEvent.type(screen.getByLabelText(/Qual o seu e-mail/), 'ze@barbearia.com')
    await userEvent.click(screen.getByRole('button', { name: /Receber o código/ }))
    await userEvent.type(await screen.findByLabelText(/Código que chegou/), '123456')
    expect(screen.getByText(/Não achou o e-mail\? Olhe também nas abas Promoções e Atualizações do Gmail e na caixa de spam/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /^Entrar/ }))
    expect(await screen.findByRole('heading', { name: 'Minha conta' })).toBeInTheDocument()
    expect(screen.getByText('Zé · Barbearia do Zé')).toBeInTheDocument()
    // a chamada ao servidor leva o token no cabeçalho, nunca e-mail/id no corpo
    const chamada = (f.mock.calls as unknown as Array<[string, RequestInit]>).find(([u]) => u.endsWith('/portal/eu'))!
    expect(chamada[1].headers).toMatchObject({ Authorization: 'Bearer jwt-ana' })
    expect(chamada[1].body).toBe('{}')
    expect(sessionStorage.getItem(CHAVE_SESSAO)).toBe('jwt-ana')
    // o código sai pelo servidor do Atlas (e-mail do Atlas), nunca pelo envio padrão do Supabase Auth (/otp)
    const pedido = (f.mock.calls as unknown as Array<[string, RequestInit]>).find(([u]) => u.endsWith('/portal/entrar/codigo'))!
    expect(pedido[0]).toBe('https://api.test/portal/entrar/codigo')
    expect(pedido[1].body).toBe(JSON.stringify({ email: 'ze@barbearia.com' }))
    expect((f.mock.calls as unknown as Array<[string]>).some(([u]) => u.endsWith('/otp'))).toBe(false)
  })

  test('código errado mostra mensagem amiga e não abre a conta', async () => {
    const f = vi.fn(async (url: string) => (url.endsWith('/portal/entrar/codigo') ? resp({}) : resp({ msg: 'x' }, 403)))
    render(<TemaProvider><Portal api={criarPortalApi(cfg, f as unknown as typeof fetch)} /></TemaProvider>)
    await userEvent.type(screen.getByLabelText(/Qual o seu e-mail/), 'ze@barbearia.com')
    await userEvent.click(screen.getByRole('button', { name: /Receber o código/ }))
    await userEvent.type(await screen.findByLabelText(/Código que chegou/), '000000')
    await userEvent.click(screen.getByRole('button', { name: /^Entrar/ }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Código incorreto ou vencido')
    expect(screen.queryByRole('heading', { name: 'Minha conta' })).toBeNull()
  })

  test('e-mail de quem não comprou: o servidor recusa e a sessão é descartada', async () => {
    const f = vi.fn(async (url: string) => {
      if (url.endsWith('/portal/entrar/codigo')) return resp({})
      if (url.endsWith('/verify')) return resp({ access_token: 'jwt-x' })
      return resp({ erro: 'sem_compra', mensagem: 'Não achamos uma compra do Atlas para esse e-mail.' }, 403)
    })
    const api = criarPortalApi(cfg, f as unknown as typeof fetch)
    render(<TemaProvider><Portal api={api} /></TemaProvider>)
    await userEvent.type(screen.getByLabelText(/Qual o seu e-mail/), 'x@y.com')
    await userEvent.click(screen.getByRole('button', { name: /Receber o código/ }))
    await userEvent.type(await screen.findByLabelText(/Código que chegou/), '123456')
    await userEvent.click(screen.getByRole('button', { name: /^Entrar/ }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Não achamos uma compra')
    await waitFor(() => expect(api.logado()).toBe(false))
  })

  test('sem configuração, explica em vez de quebrar', async () => {
    render(<TemaProvider><Portal api={criarPortalApi(null)} /></TemaProvider>)
    await userEvent.type(screen.getByLabelText(/Qual o seu e-mail/), 'ze@barbearia.com')
    await userEvent.click(screen.getByRole('button', { name: /Receber o código/ }))
    expect(await screen.findByRole('alert')).toHaveTextContent('ainda não está aberto')
  })
})

const CONTA = {
  perfil: { nome: 'Zé', empresa: 'Barbearia do Zé', email: 'ze@barbearia.com' },
  licenca: {
    status: 'ativa', comprada_em: '2026-11-18T12:00:00.000Z', mensalidade_valor: 200, mensalidade_ativa: true, mensalidade_encerra_em: null,
    proxima_cobranca_em: '2026-12-18T12:00:00.000Z', arrependimento_ate: '2026-11-25T12:00:00.000Z',
    pode_cancelar_compra: true, pode_cancelar_mensalidade: true, pode_mudar_pagamento: true,
  },
  computador: { ativado_em: '2026-11-18T12:00:00.000Z' },
  troca: { pode_agora: true, proxima_troca_em: null },
  pagamentos: [{ data: '2026-11-18T12:00:00.000Z', descricao: 'Implantação do Atlas (curso, treinamento e licença)', valor: 4800, status: 'pago', tipo: 'implantacao' }],
}

/** Servidor falso já com sessão aberta nesta aba. */
export function sessaoAberta(rotas: Record<string, (corpo: unknown) => Response>) {
  sessionStorage.setItem(CHAVE_SESSAO, 'jwt-ze')
  const f = vi.fn(async (url: string, init?: RequestInit) => {
    const rota = url.replace('https://api.test', '')
    return (rotas[rota] ?? (() => resp({ erro: 'nao_encontrado' }, 404)))(init?.body ? JSON.parse(String(init.body)) : {})
  })
  return { f, api: criarPortalApi(cfg, f as unknown as typeof fetch) }
}

describe('tela da conta (item 2)', () => {
  test('mostra licença, mensalidade, computador e pagamentos como no protótipo', async () => {
    const { api } = sessaoAberta({ '/portal/eu': () => resp(CONTA.perfil), '/portal/conta': () => resp(CONTA) })
    render(<TemaProvider><Portal api={api} /></TemaProvider>)
    expect(await screen.findByRole('heading', { name: 'Minha conta' })).toBeInTheDocument()
    expect(screen.getByText('● Ativa')).toBeInTheDocument()
    expect(screen.getByText(/Implantação paga em 18\/11\/2026/)).toBeInTheDocument()
    expect(screen.getByText(/R\$\s*200,00\/mês/)).toBeInTheDocument()
    expect(screen.getByText(/Próxima cobrança: 18\/12\/2026/)).toBeInTheDocument()
    expect(screen.getByText('Computador com a licença')).toBeInTheDocument()
    expect(screen.getByText(/Ativado em 18\/11\/2026/)).toBeInTheDocument()
    expect(screen.getByText('Implantação do Atlas (curso, treinamento e licença)')).toBeInTheDocument()
    expect(screen.getByText(/R\$\s*4\.800,00/)).toBeInTheDocument()
    expect(screen.getByText('Agendado')).toBeInTheDocument()
  })

  // Luiz, 08/12/2026: só os últimos 6 pagamentos, cada um com a etiqueta colorida.
  test('pagamentos: só os últimos 6, com a etiqueta de cada um', async () => {
    const p = (d: string, status: string) => ({ data: `${d}T12:00:00.000Z`, descricao: 'Mensalidade', valor: 297, status, tipo: 'mensalidade' })
    const conta = { ...CONTA, pagamentos: [p('2026-11-28', 'falhou'), p('2026-10-28', 'pago'), p('2026-10-03', 'pendente'), p('2026-09-28', 'estornado'), p('2026-08-28', 'pago'), p('2026-07-28', 'pago'), p('2026-06-28', 'pago'), p('2026-05-28', 'pago')] }
    const { api } = sessaoAberta({ '/portal/eu': () => resp(CONTA.perfil), '/portal/conta': () => resp(conta) })
    render(<TemaProvider><Portal api={api} /></TemaProvider>)
    expect(await screen.findByText('Não passou')).toHaveClass('p-pag-st--erro')
    expect(screen.getByText('Aguardando')).toHaveClass('p-pag-st--espera')
    expect(screen.getAllByText('Mensalidade')).toHaveLength(6)
    expect(screen.queryByText('28/05/2026')).toBeNull()
  })

  test('trocar forma de pagamento leva ao portal de cobrança (https) do cliente', async () => {
    const { api } = sessaoAberta({ '/portal/eu': () => resp(CONTA.perfil), '/portal/conta': () => resp(CONTA), '/portal/forma-pagamento': () => resp({ url: 'http://evil.test' }) })
    render(<TemaProvider><Portal api={api} /></TemaProvider>)
    await userEvent.click(await screen.findByRole('button', { name: 'Trocar forma de pagamento' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('por segurança ele não abriu') // só aceita https
  })

  test('sessão vencida no servidor: pede para entrar de novo', async () => {
    const { api } = sessaoAberta({ '/portal/eu': () => resp({ mensagem: 'Entre de novo na sua conta para continuar.' }, 401) })
    render(<TemaProvider><Portal api={api} /></TemaProvider>)
    expect(await screen.findByRole('alert')).toHaveTextContent('Entre de novo')
    expect(api.logado()).toBe(false)
  })
})

describe('trocar de computador (item 3)', () => {
  test('desativar pede código por e-mail, confirma e mostra "Licença liberada"', async () => {
    let conta: unknown = CONTA
    const { api, f } = sessaoAberta({
      '/portal/eu': () => resp(CONTA.perfil),
      '/portal/conta': () => resp(conta),
      '/portal/trocar/solicitar-codigo': () => resp({ ok: true, enviado_para: 'z***@barbearia.com' }),
      '/portal/trocar/desativar': (corpo) => {
        if ((corpo as { codigo: string }).codigo !== '123456') return resp({ mensagem: 'Código incorreto.' }, 400)
        conta = { ...CONTA, computador: null, troca: { pode_agora: false, proxima_troca_em: '2026-11-25T12:00:00.000Z' } }
        return resp({ ok: true, enviado_para: 'z***@barbearia.com', proxima_troca_em: '2026-11-25T12:00:00.000Z' })
      },
    })
    render(<TemaProvider><Portal api={api} /></TemaProvider>)
    expect(await screen.findByText(/Não precisa do computador antigo/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Desativar este computador' }))
    expect(await screen.findByText(/z\*\*\*@barbearia\.com/)).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: 'Falar' }).length).toBeGreaterThan(0) // código também pode ser falado
    await userEvent.type(screen.getByLabelText(/Código que chegou/), '999999')
    await userEvent.click(screen.getByRole('button', { name: /Desativar e liberar/ }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Código incorreto.')
    await userEvent.clear(screen.getByLabelText(/Código que chegou/))
    await userEvent.type(screen.getByLabelText(/Código que chegou/), '123456')
    await userEvent.click(screen.getByRole('button', { name: /Desativar e liberar/ }))
    expect(await screen.findByText('Licença liberada.')).toBeInTheDocument()
    expect(screen.getByText(/Próxima troca possível a partir de 25\/11\/2026/)).toBeInTheDocument()
    // nenhuma chamada leva id/e-mail no corpo: só o código
    const corpos = (f.mock.calls as unknown as Array<[string, RequestInit]>).filter(([u]) => u.includes('/trocar/')).map(([, i]) => String(i.body))
    expect(corpos.every((b) => !/email|licenca|cliente/.test(b))).toBe(true)
  })

  test('dentro dos 7 dias o botão fica travado e explica quando libera', async () => {
    const { api } = sessaoAberta({
      '/portal/eu': () => resp(CONTA.perfil),
      '/portal/conta': () => resp({ ...CONTA, troca: { pode_agora: false, proxima_troca_em: '2026-11-25T12:00:00.000Z' } }),
    })
    render(<TemaProvider><Portal api={api} /></TemaProvider>)
    expect(await screen.findByRole('button', { name: 'Desativar este computador' })).toBeDisabled()
    expect(screen.getByText(/1 vez a cada 7 dias: próxima troca possível a partir de 25\/11\/2026/)).toBeInTheDocument()
  })

  test('sem computador ativo: oferece reenviar o acesso', async () => {
    const { api } = sessaoAberta({
      '/portal/eu': () => resp(CONTA.perfil),
      '/portal/conta': () => resp({ ...CONTA, computador: null }),
      '/portal/reenviar-acesso': () => resp({ ok: true, enviado_para: 'z***@barbearia.com' }),
    })
    render(<TemaProvider><Portal api={api} /></TemaProvider>)
    await userEvent.click(await screen.findByRole('button', { name: /Enviar o acesso de novo/ }))
    expect(await screen.findByText(/Mandamos um novo link de instalação para/)).toBeInTheDocument()
  })
})

describe('cancelar compra e mensalidade (item 4)', () => {
  // Protótipo aprovado pelo Luiz em 04/12/2026: a confirmação diz o que acontece, não pergunta o motivo e pede o e-mail da conta.
  test('desistir da compra: a tela diz o que acontece, pede o e-mail da conta e só então cancela', async () => {
    let conta: unknown = CONTA
    const { api, f } = sessaoAberta({
      '/portal/eu': () => resp(CONTA.perfil),
      '/portal/conta': () => resp(conta),
      '/portal/compra/cancelar': () => {
        conta = { ...CONTA, licenca: { ...CONTA.licenca, status: 'cancelada', pode_cancelar_compra: false, pode_cancelar_mensalidade: false } }
        return resp({ ok: true, estornados: 1 })
      },
    })
    render(<TemaProvider><Portal api={api} /></TemaProvider>)
    await userEvent.click(await screen.findByRole('button', { name: 'Cancelar a compra' }))
    const caixa = screen.getByRole('alertdialog', { name: 'Desistir da compra' })
    for (const t of ['O dinheiro volta inteiro', 'O que você construiu é seu', 'Ele não vai para o ar', 'O Atlas para de construir agora', 'Dá para voltar quando quiser']) expect(within(caixa).getByText(t)).toBeInTheDocument()
    expect(within(caixa).getByText(/Atlas › Obras/)).toBeInTheDocument()
    expect(within(caixa).getByText(/a partir do 8º dia/)).toBeInTheDocument()
    expect(within(caixa).getByText(/Não perguntamos o motivo/)).toBeInTheDocument()
    expect(f.mock.calls.some(([u]) => String(u).includes('/cancelar'))).toBe(false) // nada sai antes de confirmar
    // e-mail errado: não sai nada e a tela explica
    await userEvent.type(within(caixa).getByLabelText('Digite o e-mail da sua conta'), 'outro@barbearia.com')
    await userEvent.click(within(caixa).getByRole('button', { name: 'Desistir da compra' }))
    expect(await within(caixa).findByRole('alert')).toHaveTextContent(/não é o desta conta/)
    expect(f.mock.calls.some(([u]) => String(u).includes('/cancelar'))).toBe(false)
    await userEvent.clear(within(caixa).getByLabelText('Digite o e-mail da sua conta'))
    await userEvent.type(within(caixa).getByLabelText('Digite o e-mail da sua conta'), ' Ze@Barbearia.com')
    await userEvent.click(within(caixa).getByRole('button', { name: 'Desistir da compra' }))
    expect(await screen.findByText(/Compra cancelada\. Devolvemos o que você pagou/)).toBeInTheDocument()
    expect(screen.getByText(/Mandamos um e-mail com tudo isto por escrito/)).toBeInTheDocument()
    const chamada = (f.mock.calls as unknown as Array<[string, RequestInit]>).find(([u]) => u.endsWith('/portal/compra/cancelar'))!
    expect(JSON.parse(chamada[1].body as string)).toEqual({ confirmar: true, email_confirmacao: 'ze@barbearia.com' })
  })

  test('cancelar a assinatura: diz até quando vale, que o que está no ar continua e que dá para voltar', async () => {
    const { api } = sessaoAberta({
      '/portal/eu': () => resp(CONTA.perfil),
      '/portal/conta': () => resp({ ...CONTA, licenca: { ...CONTA.licenca, pode_cancelar_compra: false } }),
      '/portal/mensalidade/cancelar': () => resp({ ok: true, encerra_em: '2026-12-18T12:00:00.000Z' }),
    })
    render(<TemaProvider><Portal api={api} /></TemaProvider>)
    expect(screen.queryByRole('button', { name: 'Cancelar a compra' })).toBeNull()
    await userEvent.click(await screen.findByRole('button', { name: 'Cancelar a assinatura' }))
    const caixa = screen.getByRole('alertdialog', { name: 'Cancelar a assinatura' })
    for (const t of ['A cobrança para', 'O que você construiu é seu', 'O que já está no ar continua no ar', 'O Atlas para de construir', 'Dá para voltar quando quiser']) expect(within(caixa).getByText(t)).toBeInTheDocument()
    expect(within(caixa).getAllByText(/18\/12\/2026/).length).toBeGreaterThan(0)
    expect(within(caixa).getByText(/30 dias depois do fim, fica só para consulta/)).toBeInTheDocument()
    await userEvent.type(within(caixa).getByLabelText('Digite o e-mail da sua conta'), 'ze@barbearia.com')
    await userEvent.click(within(caixa).getByRole('button', { name: 'Cancelar a assinatura' }))
    expect(await screen.findByText(/Sua licença continua valendo até 18\/12\/2026/)).toBeInTheDocument()
  })

  test('"Não quero cancelar: voltar" desiste do pedido; erro do servidor aparece em linguagem simples', async () => {
    const { api } = sessaoAberta({
      '/portal/eu': () => resp(CONTA.perfil),
      '/portal/conta': () => resp(CONTA),
      '/portal/compra/cancelar': () => resp({ mensagem: 'O prazo de 7 dias para desistir da compra já passou.' }, 409),
    })
    render(<TemaProvider><Portal api={api} /></TemaProvider>)
    await userEvent.click(await screen.findByRole('button', { name: 'Cancelar a compra' }))
    await userEvent.click(screen.getByRole('button', { name: 'Não quero cancelar: voltar' }))
    expect(screen.queryByRole('alertdialog')).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Cancelar a compra' }))
    const caixa = screen.getByRole('alertdialog')
    await userEvent.type(within(caixa).getByLabelText('Digite o e-mail da sua conta'), 'ze@barbearia.com')
    await userEvent.click(within(caixa).getByRole('button', { name: 'Desistir da compra' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('O prazo de 7 dias')
  })

  test('sem direito a nenhum cancelamento, a seção nem aparece', async () => {
    const { api } = sessaoAberta({
      '/portal/eu': () => resp(CONTA.perfil),
      '/portal/conta': () => resp({ ...CONTA, licenca: { ...CONTA.licenca, pode_cancelar_compra: false, pode_cancelar_mensalidade: false } }),
    })
    render(<TemaProvider><Portal api={api} /></TemaProvider>)
    await screen.findByRole('heading', { name: 'Minha conta' })
    expect(screen.queryByText('Cancelamento')).toBeNull()
  })
})

describe('excluir minha conta (LGPD)', () => {
  const abrir = (extra: Record<string, (corpo: unknown) => Response> = {}) => {
    const s = sessaoAberta({ '/portal/eu': () => resp(CONTA.perfil), '/portal/conta': () => resp(CONTA), ...extra })
    render(<TemaProvider><Portal api={s.api} /></TemaProvider>)
    return s
  }
  const chamadasExcluir = (f: ReturnType<typeof sessaoAberta>['f']) => (f.mock.calls as unknown as Array<[string, RequestInit]>).filter(([u]) => u.endsWith('/portal/conta/excluir'))

  test('pede confirmação dizendo o que some; "voltar" não chama o servidor', async () => {
    const { f } = abrir()
    await userEvent.click(await screen.findByRole('button', { name: 'Excluir minha conta' }))
    const dialogo = screen.getByRole('alertdialog')
    expect(dialogo).toHaveTextContent(/apagado, para sempre/)
    expect(dialogo).toHaveTextContent(/pagamentos/)
    await userEvent.click(screen.getByRole('button', { name: 'Não, voltar' }))
    expect(screen.queryByRole('alertdialog')).toBeNull()
    expect(chamadasExcluir(f)).toHaveLength(0)
  })

  test('confirmando: chama o servidor com o token (sem id/e-mail no corpo), encerra a sessão e avisa', async () => {
    const { f, api } = abrir({ '/portal/conta/excluir': () => resp({ ok: true }) })
    await userEvent.click(await screen.findByRole('button', { name: 'Excluir minha conta' }))
    await userEvent.click(screen.getByRole('button', { name: 'Sim, excluir tudo' }))
    expect(await screen.findByText(/A sua conta foi excluída/)).toBeInTheDocument()
    const [c] = chamadasExcluir(f)
    expect(c[1].headers).toMatchObject({ Authorization: 'Bearer jwt-ze' })
    expect(JSON.parse(String(c[1].body))).toEqual({ confirmar: true })
    expect(api.logado()).toBe(false)
    expect(sessionStorage.getItem(CHAVE_SESSAO)).toBeNull()
  })

  test('fail-closed: se o servidor falha, mostra o erro e NÃO diz que apagou nem derruba a sessão', async () => {
    const { api } = abrir({ '/portal/conta/excluir': () => resp({ erro: 'gateway_nao_configurado', mensagem: 'Não deu para parar a cobrança. Nada foi apagado.' }, 503) })
    await userEvent.click(await screen.findByRole('button', { name: 'Excluir minha conta' }))
    await userEvent.click(screen.getByRole('button', { name: 'Sim, excluir tudo' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Nada foi apagado')
    expect(screen.queryByText(/A sua conta foi excluída/)).toBeNull()
    expect(api.logado()).toBe(true)
  })

  test('sem rede também não finge', async () => {
    const s = abrir()
    s.f.mockImplementation(async (url: string) => { if (url.endsWith('/excluir')) throw new Error('offline'); return resp(url.endsWith('/eu') ? CONTA.perfil : CONTA) })
    await userEvent.click(await screen.findByRole('button', { name: 'Excluir minha conta' }))
    await userEvent.click(screen.getByRole('button', { name: 'Sim, excluir tudo' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Sem conexão')
    expect(screen.queryByText(/A sua conta foi excluída/)).toBeNull()
  })
})
