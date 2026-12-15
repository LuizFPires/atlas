import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { medicaoAnonima } from './medicao'
import { ModalCompra } from './ModalCompra'
import { iniciarCompra, pixPago } from './compra'

const cfg = { api: 'https://api.atlas.test/functions/v1', contaId: 'conta-1' }
const resp = (status: number, corpo: unknown) => Promise.resolve(new Response(JSON.stringify(corpo), { status }))

describe('compra', () => {
  test('chama o checkout de implantação do M3 e devolve a URL do gateway', async () => {
    const f = vi.fn(() => resp(200, { url: 'https://checkout.stripe.com/c/pay/cs_1' }))
    const r = await iniciarCompra(' Ana@Loja.com ', cfg, f as unknown as typeof fetch, '1.0', 1, undefined, undefined, undefined, '529.982.247-25')
    expect(r).toEqual({ ok: true, url: 'https://checkout.stripe.com/c/pay/cs_1' })
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('https://api.atlas.test/functions/v1/pagamento/checkout')
    expect(JSON.parse(init.body as string)).toEqual({ conta_id: 'conta-1', tipo: 'implantacao', email: 'ana@loja.com', parcelas: 1, aceite_termos: true, versao_termos: '1.0', documento: '52998224725' })
  })
  test('app pronto: manda tipo prateleira e o segmento ao checkout', async () => {
    const f = vi.fn(() => resp(200, { url: 'https://checkout.stripe.com/c/pay/cs_2' }))
    await iniciarCompra('ana@loja.com', cfg, f as unknown as typeof fetch, '1.0', 4, 'barbearia', undefined, undefined, '52998224725')
    const [, init] = f.mock.calls[0] as unknown as [string, RequestInit]
    expect(JSON.parse(init.body as string)).toMatchObject({ tipo: 'prateleira', segmento: 'barbearia', parcelas: 4 })
  })
  test('modal da prateleira mostra R$ 7.300 e as parcelas do app pronto', async () => {
    render(<ModalCompra aberto segmento="academia" onFechar={() => {}} abrirPagamento={() => {}} />)
    expect(screen.getByText(/À vista: R\$\s7\.300,00/)).toBeInTheDocument()
    expect(screen.getByRole('option', { name: /3x de R\$\s2\.433,33 \(sem juros\)/ })).toBeInTheDocument()
    expect(screen.getByText(/de uma empresa só/)).toBeInTheDocument()
  })
  test('e-mail ruim, sem configuração, erro do servidor e URL não https não vão ao pagamento', async () => {
    const f = vi.fn()
    expect((await iniciarCompra('ana', cfg, f, '1.0')).ok).toBe(false)
    expect((await iniciarCompra('ana@loja.com', null, f, '1.0')).ok).toBe(false)
    expect(f).not.toHaveBeenCalled()
    const erro = await iniciarCompra('ana@loja.com', cfg, (() => resp(429, { mensagem: 'Muitas tentativas. Espere uns minutos.' })) as unknown as typeof fetch, '1.0', 1, undefined, undefined, undefined, '52998224725')
    expect(erro).toEqual({ ok: false, mensagem: 'Muitas tentativas. Espere uns minutos.' })
    expect((await iniciarCompra('ana@loja.com', cfg, (() => resp(200, { url: 'http://x.test' })) as unknown as typeof fetch, '1.0', 1, undefined, undefined, undefined, '52998224725')).ok).toBe(false)
  })
  test('o modal avisa quando o e-mail está errado', async () => {
    render(<ModalCompra aberto onFechar={() => {}} abrirPagamento={() => {}} />)
    await userEvent.type(screen.getByLabelText(/Qual o seu e-mail/), 'ana')
    await userEvent.click(screen.getByRole('checkbox', { name: /Li e aceito/ }))
    await userEvent.click(screen.getByRole('button', { name: /Ir para o pagamento/ }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/Confira o e-mail/)
  })
})

// Luiz (04/12/2026): e-mail errado = cartão cobrado e acesso perdido. Antes de pagar, o Atlas sugere o conserto e faz conferir.
describe('conferir o e-mail antes de pagar', () => {
  const preencher = async (email: string) => {
    await userEvent.type(screen.getByLabelText(/Qual o seu e-mail/), email)
    await userEvent.type(screen.getByLabelText(/CPF ou CNPJ de quem compra/), '52998224725')
    await userEvent.click(screen.getByRole('checkbox', { name: /Li e aceito/ }))
  }
  test('erro de digitação: o Atlas pergunta "Você quis dizer…?" e um toque corrige', async () => {
    render(<ModalCompra aberto onFechar={() => {}} abrirPagamento={() => {}} />)
    await preencher('luiz@gmail.con')
    await userEvent.click(screen.getByRole('button', { name: /Você quis dizer luiz@gmail\.com\?/ }))
    expect(screen.getByLabelText(/Qual o seu e-mail/)).toHaveValue('luiz@gmail.com')
    expect(screen.queryByRole('button', { name: /Você quis dizer/ })).not.toBeInTheDocument()
  })
  test('antes de ir ao pagamento, mostra o e-mail em destaque e só segue depois do "Sim"; "Corrigir" volta ao campo', async () => {
    const abrir = vi.fn()
    const f = vi.fn(() => resp(200, { url: 'https://checkout.stripe.com/c/pay/cs_9' }))
    vi.stubGlobal('fetch', f)
    vi.stubEnv('VITE_API_URL', 'https://api.atlas.test/functions/v1'); vi.stubEnv('VITE_CONTA_ID', 'conta-1')
    render(<ModalCompra aberto plano="team" ciclo="mensal" onFechar={() => {}} abrirPagamento={abrir} formasReal={false} />)
    await preencher('ana@loja.com')
    await userEvent.click(screen.getByRole('button', { name: /Ir para o pagamento/ }))
    const caixa = await screen.findByRole('alertdialog', { name: 'Confira o seu e-mail' })
    expect(within(caixa).getByText('ana@loja.com')).toBeInTheDocument()
    expect(within(caixa).getByText(/É nele que chega o seu Atlas/)).toBeInTheDocument()
    expect(abrir).not.toHaveBeenCalled()
    await userEvent.click(within(caixa).getByRole('button', { name: 'Corrigir o e-mail' }))
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    expect(screen.getByLabelText(/Qual o seu e-mail/)).toHaveFocus()
    expect(f).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: /Ir para o pagamento/ }))
    await userEvent.click(within(await screen.findByRole('alertdialog', { name: 'Confira o seu e-mail' })).getByRole('button', { name: 'Sim, ir para o pagamento' }))
    await waitFor(() => expect(abrir).toHaveBeenCalledWith('https://checkout.stripe.com/c/pay/cs_9'))
    expect(f).toHaveBeenCalledTimes(1)
    vi.unstubAllGlobals(); vi.unstubAllEnvs()
  })
})

describe('real só com CPF (M31)', () => {
  test('sem CPF/CNPJ válido a compra em real nem sai do navegador, e a tela explica', async () => {
    const f = vi.fn()
    for (const d of [undefined, '', '529.982.247-24']) {
      const r = await iniciarCompra('ana@loja.com', cfg, f as unknown as typeof fetch, '1.0', 1, undefined, undefined, undefined, d)
      expect(r).toEqual({ ok: false, mensagem: expect.stringMatching(/CPF ou o CNPJ.*em dólar/) })
    }
    expect(f).not.toHaveBeenCalled()
  })
  test('em dólar não pede documento', async () => {
    const f = vi.fn(() => resp(200, { url: 'https://checkout.stripe.com/c/pay/cs_3' }))
    expect((await iniciarCompra('ana@loja.com', cfg, f as unknown as typeof fetch, '1.0', 1, undefined, undefined, 'us')).ok).toBe(true)
  })
  test('o modal em real tem o campo CPF ou CNPJ, com a pontuação automática e o aviso de quem não tem documento', async () => {
    render(<ModalCompra aberto onFechar={() => {}} abrirPagamento={() => {}} />)
    const campo = screen.getByLabelText(/CPF ou CNPJ de quem compra/)
    await userEvent.type(campo, '11222333000181')
    expect(campo).toHaveValue('11.222.333/0001-81')
    expect(screen.getByText(/de fora do Brasil, a compra é pela página em inglês, em dólar/)).toBeInTheDocument()
  })
})

describe('consentimento (LGPD)', () => {
  test('sem aceite a compra nem sai do navegador', async () => {
    const f = vi.fn()
    const r = await iniciarCompra('ana@loja.com', cfg, f as unknown as typeof fetch)
    expect(r).toMatchObject({ ok: false })
    expect(f).not.toHaveBeenCalled()
  })
  test('o botão de pagamento fica desligado até marcar a caixa, que tem links para a política e os termos', async () => {
    const abrir = vi.fn()
    render(<ModalCompra aberto onFechar={() => {}} abrirPagamento={abrir} />)
    const botao = screen.getByRole('button', { name: /Ir para o pagamento/ })
    expect(botao).toBeDisabled()
    expect(screen.getByRole('link', { name: 'Política de Privacidade' })).toHaveAttribute('href', '/privacidade')
    expect(screen.getByRole('link', { name: 'Termos de Uso' })).toHaveAttribute('href', '/termos')
    await userEvent.click(screen.getByRole('checkbox', { name: /Li e aceito/ }))
    expect(botao).toBeEnabled()
    await userEvent.click(screen.getByRole('checkbox', { name: /Li e aceito/ }))
    expect(botao).toBeDisabled()
    expect(abrir).not.toHaveBeenCalled()
  })
})

describe('medição', () => {
  test('a medição é anônima e não depende de consentimento (sem banner)', () => {
    // Contagem agregada e cookieless: roda sob interesse legítimo (LGPD), sem pedir nada.
    expect(medicaoAnonima()).toBe(true)
  })
})

test('compra feita de dentro do app manda a origem "app"; pelo site não manda origem', async () => {
  const f = vi.fn(async () => new Response(JSON.stringify({ url: 'https://checkout.stripe.com/x' }), { status: 200 }))
  const cfg = { api: 'https://x.test', contaId: 'c1' }
  await iniciarCompra('ana@loja.com', cfg, f as unknown as typeof fetch, '1.0', 2, undefined, 'app', undefined, '52998224725')
  await iniciarCompra('ana@loja.com', cfg, f as unknown as typeof fetch, '1.0', 2, undefined, undefined, undefined, '52998224725')
  const corpos = (f.mock.calls as unknown as [string, RequestInit][]).map((c) => JSON.parse(c[1].body as string))
  expect(corpos[0]).toMatchObject({ origem: 'app', tipo: 'implantacao', parcelas: 2 })
  expect('origem' in corpos[1]).toBe(false)
})

describe('compra em dólar (M31)', () => {
  test('mercado us: manda "mercado: us" ao checkout e as mensagens saem em inglês', async () => {
    const f = vi.fn(() => resp(200, { url: 'https://checkout.stripe.com/c/pay/cs_us' }))
    await iniciarCompra('john@shop.com', cfg, f as unknown as typeof fetch, '1.2', 1, undefined, undefined, 'us')
    const [, init] = f.mock.calls[0] as unknown as [string, RequestInit]
    expect(JSON.parse(init.body as string)).toMatchObject({ tipo: 'implantacao', mercado: 'us', parcelas: 1 })
    expect(await iniciarCompra('john', cfg, f as unknown as typeof fetch, '1.2', 1, undefined, undefined, 'us')).toEqual({ ok: false, mensagem: 'Check the email: it needs an @ and an ending, like .com.' })
  })
  test('modal em inglês: $1,700 à vista, sem parcelas, e nenhum texto em português', () => {
    render(<ModalCompra idioma="en" aberto onFechar={() => {}} abrirPagamento={() => {}} />)
    expect(screen.getByRole('heading', { name: 'Where should we send your access?' })).toBeInTheDocument()
    expect(screen.getByText(/\$1,700, one payment/)).toBeInTheDocument()
    expect(screen.queryByRole('combobox')).toBeNull()
    expect(screen.getByRole('dialog').textContent).not.toMatch(/[ãõçáéíóúâêô]|R\$|Pix/)
  })
})

describe('planos (28/11/2026)', () => {
  test('assinatura: manda tipo assinatura, plano e ciclo, sem parcelas', async () => {
    const f = vi.fn(() => resp(200, { url: 'https://checkout.stripe.com/c/pay/cs_p' }))
    await iniciarCompra('ana@loja.com', cfg, f as unknown as typeof fetch, '1.0', 1, undefined, undefined, undefined, '52998224725', { plano: 'team', ciclo: 'anual' })
    const [, init] = f.mock.calls[0] as unknown as [string, RequestInit]
    const corpo = JSON.parse(init.body as string)
    expect(corpo).toMatchObject({ tipo: 'assinatura', plano: 'team', ciclo: 'anual', documento: '52998224725' })
    expect('parcelas' in corpo).toBe(false)
  })
  // M158 (Luiz, 14/12/2026): em real, Pix, boleto ou cartão; o anual no cartão parcela em até 10x (1 a 3x sem juros, 4x+ 2% a.m.).
  // Luiz (14/12/2026, 21h35): chave e webhook de produção do Asaas no cofre: Pix, boleto e cartão ligados no site.
  test('no site, o Asaas está ligado: o modal oferece Pix, boleto e cartão', () => {
    render(<ModalCompra aberto plano="team" ciclo="mensal" onFechar={() => {}} abrirPagamento={() => {}} />)
    expect(screen.getByRole('group', { name: 'Como você quer pagar?' })).toBeInTheDocument()
  })
  test('com o Asaas desligado, o modal não oferece Pix/boleto e a compra segue pela Stripe', () => {
    render(<ModalCompra aberto plano="team" ciclo="mensal" onFechar={() => {}} abrirPagamento={() => {}} formasReal={false} />)
    expect(screen.queryByRole('group', { name: 'Como você quer pagar?' })).toBeNull()
    expect(screen.getByText(/R\$\s297 por mês, no cartão/)).toBeInTheDocument()
  })
  test('modal do plano em real: escolhe Pix, boleto ou cartão; Pix vem marcado e o resumo acompanha', async () => {
    render(<ModalCompra aberto plano="team" ciclo="mensal" onFechar={() => {}} abrirPagamento={() => {}} formasReal />)
    const formas = screen.getByRole('group', { name: 'Como você quer pagar?' })
    expect(within(formas).getByRole('button', { name: /Pix/ })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByText(/R\$\s297 por mês, no Pix/)).toBeInTheDocument()
    await userEvent.click(within(formas).getByRole('button', { name: /Boleto/ }))
    expect(screen.getByText(/no boleto/)).toBeInTheDocument()
    expect(screen.getByText(/O acesso libera quando o banco confirma, em até 3 dias úteis/)).toBeInTheDocument()
    expect(screen.queryByRole('combobox')).toBeNull() // mensal não parcela
  })
  test('anual no cartão: aparecem as parcelas de 1 a 10x do valor do ano', async () => {
    render(<ModalCompra aberto plano="team" ciclo="anual" onFechar={() => {}} abrirPagamento={() => {}} formasReal />)
    expect(screen.getByText(/R\$\s2\.851,20 por ano/)).toBeInTheDocument()
    expect(screen.queryByRole('combobox')).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: /Cartão/ }))
    const sel = screen.getByRole('combobox') as HTMLSelectElement
    expect(sel.options).toHaveLength(10)
    expect(sel.options[2].textContent).toMatch(/3x de R\$\s950,40 \(sem juros\)/)
    expect(sel.options[9].textContent).toMatch(/10x de R\$\s317,41 \(com juros\)/)
  })
  test('assinatura em real manda a forma e, no anual no cartão, as parcelas', async () => {
    const f = vi.fn(() => resp(200, { url: 'https://sandbox.asaas.com/i/pay_1' }))
    await iniciarCompra('ana@loja.com', cfg, f as unknown as typeof fetch, '1.0', 10, undefined, undefined, undefined, '52998224725', { plano: 'team', ciclo: 'anual', forma: 'cartao' })
    expect(JSON.parse(((f.mock.calls[0] as unknown as [string, RequestInit])[1].body) as string)).toMatchObject({ tipo: 'assinatura', forma: 'cartao', parcelas: 10 })
    await iniciarCompra('ana@loja.com', cfg, f as unknown as typeof fetch, '1.0', 10, undefined, undefined, undefined, '52998224725', { plano: 'team', ciclo: 'mensal', forma: 'pix' })
    const c2 = JSON.parse(((f.mock.calls[1] as unknown as [string, RequestInit])[1].body) as string)
    expect(c2).toMatchObject({ forma: 'pix' })
    expect('parcelas' in c2).toBe(false)
  })
  test('modal do plano em inglês: US$ 197 por mês', () => {
    render(<ModalCompra idioma="en" aberto plano="start" ciclo="mensal" onFechar={() => {}} abrirPagamento={() => {}} />)
    expect(screen.getByText(/US\$ 197 a month/)).toBeInTheDocument()
  })
})

// Luiz (15/12/2026 13h33, protótipo aprovado às 13h42): o formulário cabe na tela e, no Pix, o QR Code aparece no próprio site.
describe('Pix no próprio site', () => {
  const PIX = { imagem: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAAB', copia: '00020126580014br.gov.bcb.pix0136abc5204000053039865406197.005802BR', ref: 'atlas1:start:mensal:1:-:abcdefghijklmnopqrstuvwx', valor: 197 }
  test('o checkout devolve o Pix; coisa estranha no lugar do Pix é ignorada (fica só o endereço)', async () => {
    const ok = vi.fn(() => resp(200, { url: 'https://www.asaas.com/i/1', pix: PIX }))
    expect(await iniciarCompra('ana@loja.com', cfg, ok as unknown as typeof fetch, '1.0', 1, undefined, undefined, undefined, '52998224725', { plano: 'start', ciclo: 'mensal', forma: 'pix' })).toEqual({ ok: true, url: 'https://www.asaas.com/i/1', pix: PIX })
    for (const ruim of [{ ...PIX, imagem: '<svg onload=x>' }, { ...PIX, copia: 'javascript:1' }, { ...PIX, ref: 'qualquer' }, { ...PIX, valor: 'x' }]) {
      const f = vi.fn(() => resp(200, { url: 'https://www.asaas.com/i/1', pix: ruim }))
      expect(await iniciarCompra('ana@loja.com', cfg, f as unknown as typeof fetch, '1.0', 1, undefined, undefined, undefined, '52998224725', { plano: 'start', ciclo: 'mensal', forma: 'pix' })).toEqual({ ok: true, url: 'https://www.asaas.com/i/1' })
    }
  })
  test('pergunta ao servidor se o Pix caiu (só sim ou não)', async () => {
    const f = vi.fn(() => resp(200, { paga: true }))
    expect(await pixPago(PIX.ref, cfg, f as unknown as typeof fetch)).toBe(true)
    expect(JSON.parse(((f.mock.calls[0] as unknown as [string, RequestInit])[1].body) as string)).toEqual({ ref: PIX.ref })
    expect((f.mock.calls[0] as unknown as [string])[0]).toBe('https://api.atlas.test/functions/v1/compra/situacao')
    expect(await pixPago(PIX.ref, cfg, (() => Promise.reject(new Error('rede'))) as unknown as typeof fetch)).toBe(false)
  })
  test('no Pix, a janela mostra o QR Code, o valor, para quem vai e o copia e cola; quando cai, segue sozinha para o cadastro', async () => {
    const abrir = vi.fn()
    let pago = false
    render(<ModalCompra aberto plano="start" ciclo="mensal" onFechar={() => {}} abrirPagamento={abrir} formasReal
      pedirCompra={async () => ({ ok: true, url: 'https://www.asaas.com/i/1', pix: PIX })} consultarPix={async () => pago} intervaloPix={20} />)
    await userEvent.type(screen.getByLabelText('Qual o seu e-mail?'), 'ana@loja.com')
    await userEvent.type(screen.getByLabelText(/CPF ou CNPJ/), '52998224725')
    await userEvent.click(screen.getByRole('checkbox'))
    await userEvent.click(screen.getByRole('button', { name: /Gerar o Pix de R\$\s197/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Sim, gerar o Pix' }))
    const tela = await screen.findByRole('dialog', { name: 'Pague com Pix' })
    expect(within(tela).getByRole('img', { name: /QR Code do Pix/ })).toHaveAttribute('src', `data:image/png;base64,${PIX.imagem}`)
    expect(within(tela).getByText(/R\$\s197,00/)).toBeInTheDocument()
    expect(within(tela).getByText(/SBL Engenharia/)).toBeInTheDocument()
    expect(within(tela).getByText(PIX.copia)).toBeInTheDocument()
    expect(within(tela).getByRole('button', { name: 'Copiar' })).toBeInTheDocument()
    expect(within(tela).getByText('Esperando o Pix cair…')).toBeInTheDocument()
    expect(abrir).not.toHaveBeenCalled()
    pago = true
    await waitFor(() => expect(abrir).toHaveBeenCalledWith(`/compra/sucesso?session_id=${encodeURIComponent(PIX.ref)}`))
  })
  test('boleto e cartão continuam abrindo a página segura do Asaas', async () => {
    const abrir = vi.fn()
    render(<ModalCompra aberto plano="start" ciclo="mensal" onFechar={() => {}} abrirPagamento={abrir} formasReal pedirCompra={async () => ({ ok: true, url: 'https://www.asaas.com/i/2' })} consultarPix={async () => false} />)
    await userEvent.click(screen.getByRole('button', { name: /Boleto/ }))
    await userEvent.type(screen.getByLabelText('Qual o seu e-mail?'), 'ana@loja.com')
    await userEvent.type(screen.getByLabelText(/CPF ou CNPJ/), '52998224725')
    await userEvent.click(screen.getByRole('checkbox'))
    await userEvent.click(screen.getByRole('button', { name: /Ir para o pagamento/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Sim, ir para o pagamento' }))
    await waitFor(() => expect(abrir).toHaveBeenCalledWith('https://www.asaas.com/i/2'))
  })
})

