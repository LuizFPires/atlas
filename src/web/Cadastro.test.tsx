import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { TemaProvider } from '../tema/tema'
import { Cadastro } from './Cadastro'
import { enviarCadastro, sessionIdDaUrl } from './cadastro-api'
import { juntarFalaEmail } from './compra'
import { falaParaEmail } from '../ui'

const montar = (onEnviar = vi.fn(async () => ({ ok: true }) as const)) => {
  render(<TemaProvider><Cadastro onEnviar={onEnviar} temProva /></TemaProvider>)
  return onEnviar
}

const escolherCidade = async (digitar: string, opcao: string) => {
  await userEvent.type(screen.getByLabelText(/De qual cidade/), digitar)
  await userEvent.click(await screen.findByRole('option', { name: opcao }))
}

test('tem as 5 perguntas, cada uma com microfone', () => {
  montar()
  for (const r of [/Como o Atlas vai te chamar/, /nome da sua empresa/, /O que a sua empresa faz/, /De qual cidade/, /Qual o seu e-mail/]) expect(screen.getByLabelText(r)).toBeInTheDocument()
  expect(screen.getAllByRole('button', { name: 'Falar' })).toHaveLength(5)
})

test('a transcrição é editável: o texto falado cai no campo e dá para mudar', async () => {
  const w = window as unknown as { webkitSpeechRecognition: unknown }
  let inst: { onresult: (e: unknown) => void; onend: () => void } | undefined
  w.webkitSpeechRecognition = class {
    lang = ''; continuous = false; interimResults = false
    onresult: ((e: unknown) => void) | null = null
    onend: (() => void) | null = null
    onerror = null
    constructor() { inst = this as never }
    start() {}
    stop() { this.onend?.() }
  }
  montar()
  await userEvent.click(screen.getAllByRole('button', { name: 'Falar' })[2])
  const falado = { isFinal: true, 0: { transcript: 'barbearia de bairro' } }
  inst!.onresult({ resultIndex: 0, results: [falado] })
  const campo = await screen.findByDisplayValue('barbearia de bairro')
  await userEvent.type(campo, ' e produtos')
  expect(campo).toHaveValue('barbearia de bairro e produtos')
  delete (w as { webkitSpeechRecognition?: unknown }).webkitSpeechRecognition
})

test('valida antes de enviar e mostra a tela de e-mail depois de enviar', async () => {
  const onEnviar = montar()
  // 04/12/2026: sem cidade e estado o botão nem libera; com eles, as outras respostas são conferidas ao tocar.
  expect(screen.getByRole('button', { name: /Receber meu acesso/ })).toBeDisabled()
  await escolherCidade('campinas', 'Campinas – SP')
  await userEvent.click(screen.getByRole('button', { name: /Receber meu acesso/ }))
  expect(await screen.findByRole('alert')).toHaveTextContent(/como o Atlas vai te chamar/i)
  expect(onEnviar).not.toHaveBeenCalled()
  await userEvent.type(screen.getByLabelText(/Como o Atlas vai te chamar/), 'Zé')
  await userEvent.type(screen.getByLabelText(/O que a sua empresa faz/), 'Barbearia')
  await userEvent.type(screen.getByLabelText(/Qual o seu e-mail/), 'ze@barbearia.com.br')
  await userEvent.click(screen.getByRole('button', { name: /Receber meu acesso/ }))
  await waitFor(() => expect(onEnviar).toHaveBeenCalledWith({ nome: 'Zé', empresa: '', faz: 'Barbearia', cidade: 'Campinas', uf: 'SP', email: 'ze@barbearia.com.br' }))
  expect(await screen.findByRole('status')).toHaveTextContent(/Olhe o seu e-mail/)
  expect(screen.getByText(/Não achou o e-mail\? Olhe também nas abas Promoções e Atualizações do Gmail e na caixa de spam/)).toBeInTheDocument()
})

test('voz com o campo de e-mail já preenchido: a fala nova substitui ou continua, sem colar as palavras', () => {
  expect(juntarFalaEmail('ze@barbearia.com', 'ana arroba loja ponto com ponto br')).toBe('ana@loja.com.br')
  expect(juntarFalaEmail('ze', 'arroba barbearia ponto com')).toBe('ze@barbearia.com')
  expect(juntarFalaEmail('ze@barbearia', 'ponto com ponto br')).toBe('ze@barbearia.com.br')
})

test('sem a prova da compra, não afirma que o pagamento foi confirmado', () => {
  render(<TemaProvider><Cadastro onEnviar={vi.fn()} temProva={false} /></TemaProvider>)
  expect(screen.queryByText(/Pagamento confirmado/)).not.toBeInTheDocument()
  expect(screen.getByRole('alert')).toHaveTextContent(/volte pelo botão da página de pagamento/i)
})

test('o tela de sucesso mostra o e-mail REAL da compra (mascarado) devolvido pelo servidor', async () => {
  const onEnviar = vi.fn(async () => ({ ok: true, enviado_para: 'z***@barbearia.com.br', email_diferente: true }) as const)
  montar(onEnviar)
  await userEvent.type(screen.getByLabelText(/Como o Atlas vai te chamar/), 'Zé')
  await userEvent.type(screen.getByLabelText(/O que a sua empresa faz/), 'Barbearia')
  await escolherCidade('campinas', 'Campinas – SP')
  await userEvent.type(screen.getByLabelText(/Qual o seu e-mail/), 'outro@x.com')
  await userEvent.click(screen.getByRole('button', { name: /Receber meu acesso/ }))
  const s = await screen.findByRole('status')
  expect(s).toHaveTextContent('z***@barbearia.com.br')
  expect(s).toHaveTextContent(/diferente do da compra/)
})

test('lê o session_id da URL e só aceita o formato do Stripe', () => {
  expect(sessionIdDaUrl('?session_id=cs_test_a1B2c3D4e5')).toBe('cs_test_a1B2c3D4e5')
  expect(sessionIdDaUrl('?session_id=ana@x.com')).toBe('')
  expect(sessionIdDaUrl('')).toBe('')
})

test('fala vira e-mail', () => {
  expect(falaParaEmail('ze arroba barbearia ponto com ponto br')).toBe('ze@barbearia.com.br')
})

test('enviarCadastro manda as respostas ao POST /cadastro', async () => {
  const f = vi.fn(async () => new Response('{"ok":true}', { status: 200 }))
  const r = await enviarCadastro({ nome: 'Zé', empresa: 'B', faz: 'corte', cidade: 'Campinas', uf: 'SP', email: 'ze@b.com' }, { api: 'https://api.test/fn' }, f as unknown as typeof fetch, 'cs_test_a1B2c3D4e5')
  expect(r).toMatchObject({ ok: true })
  const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit]
  expect(url).toBe('https://api.test/fn/cadastro')
  expect(JSON.parse(init.body as string)).toEqual({ session_id: 'cs_test_a1B2c3D4e5', nome: 'Zé', empresa: 'B', ramo: 'corte', cidade: 'Campinas', uf: 'SP', email: 'ze@b.com' })
  expect((await enviarCadastro({ nome: 'a', empresa: '', faz: 'b', cidade: 'X', uf: 'SP', email: 'c@d.e' }, null)).ok).toBe(false)
  // sem session_id nem chama o servidor; resposta 202 (Pix pendente) não é sucesso
  const g = vi.fn()
  expect((await enviarCadastro({ nome: 'a', empresa: '', faz: 'b', cidade: 'X', uf: 'SP', email: 'c@d.e' }, { api: 'https://api.test/fn' }, g as unknown as typeof fetch, '')).ok).toBe(false)
  expect(g).not.toHaveBeenCalled()
  const pend = vi.fn(async () => new Response('{"ok":false,"pendente":true,"mensagem":"espere"}', { status: 202 }))
  expect(await enviarCadastro({ nome: 'a', empresa: '', faz: 'b', cidade: 'X', uf: 'SP', email: 'c@d.e' }, { api: 'https://api.test/fn' }, pend as unknown as typeof fetch, 'cs_test_a1B2c3D4e5')).toEqual({ ok: false, mensagem: 'espere' })
})

test('cidade: digitar sem acento acha a sugestão, setas + Enter escolhem e a UF aparece; Esc fecha', async () => {
  montar()
  const campo = screen.getByLabelText(/De qual cidade/)
  await userEvent.type(campo, 'sao paulo')
  expect(await screen.findByRole('option', { name: 'São Paulo – SP' })).toBeInTheDocument()
  await userEvent.keyboard('{Escape}')
  expect(screen.queryByRole('option')).not.toBeInTheDocument()
  await userEvent.keyboard('{ArrowDown}{Enter}')
  expect(campo).toHaveValue('São Paulo')
  expect(screen.getByLabelText('Estado: SP')).toBeInTheDocument()
  // mexer no texto desfaz o estado: precisa escolher de novo
  await userEvent.type(campo, 'x')
  expect(screen.queryByLabelText(/Estado:/)).not.toBeInTheDocument()
})

test('cidade que não existe: avisa com gentileza e não deixa enviar sem escolher da lista', async () => {
  const onEnviar = montar()
  await userEvent.type(screen.getByLabelText(/De qual cidade/), 'zzzzqq')
  expect(await screen.findByText(/Não achei essa cidade/)).toBeInTheDocument()
  await userEvent.type(screen.getByLabelText(/Como o Atlas vai te chamar/), 'Zé')
  await userEvent.type(screen.getByLabelText(/O que a sua empresa faz/), 'Barbearia')
  expect(screen.getByRole('button', { name: /Receber meu acesso/ })).toBeDisabled()
  expect(screen.getByRole('note')).toHaveTextContent(/Escolha a sua cidade na lista para liberar o botão/)
  expect(onEnviar).not.toHaveBeenCalled()
})

// ---- M31: cadastro em inglês (compra em dólar) ----------------------------------------------------------------------------
describe('cadastro em inglês (M31)', () => {
  const montarEn = (onEnviar = vi.fn(async () => ({ ok: true, enviado_para: 'j***@shop.com' }) as const)) => {
    const r = render(<TemaProvider><Cadastro idioma="en" onEnviar={onEnviar} temProva /></TemaProvider>)
    return { onEnviar, ...r }
  }
  test('4 perguntas (sem cidade do Brasil), compra em dólar e nenhum texto em português', () => {
    const { container } = montarEn()
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Welcome to Atlas! Just 4 quick answers.')
    expect(screen.getAllByRole('button', { name: 'Speak' })).toHaveLength(4)
    expect(screen.getByText('Atlas subscription')).toBeInTheDocument()
    expect((container.textContent ?? '').replace(/SBL Engenharia Tecnologia e Participações LTDA/g, '')).not.toMatch(/[ãõçáéíóúâêô]|R\$/)
  })
  test('envia sem cidade e mostra o recado de sucesso em inglês', async () => {
    const { onEnviar } = montarEn()
    await userEvent.type(screen.getByLabelText(/What should Atlas call you/), 'John')
    await userEvent.type(screen.getByLabelText(/What does your business do/), 'Barber shop')
    await userEvent.type(screen.getByLabelText(/What’s your email/), 'john@shop.com')
    await userEvent.click(screen.getByRole('button', { name: /Email me my access/ }))
    await waitFor(() => expect(onEnviar).toHaveBeenCalledWith(expect.objectContaining({ nome: 'John', cidade: '', uf: '' })))
    expect(await screen.findByRole('heading', { name: 'Done, John! Check your email.' })).toBeInTheDocument()
  })
})

// Luiz (04/12/2026): e-mail digitado errado na compra. A tela mostra o botão de baixar e deixa corrigir o e-mail na primeira hora.
describe('e-mail da compra errado', () => {
  const preencher = async (email: string) => {
    await userEvent.type(screen.getByLabelText(/Como o Atlas vai te chamar/), 'Ana')
    await userEvent.type(screen.getByLabelText(/O que a sua empresa faz/), 'Loja de roupas')
    await escolherCidade('campinas', 'Campinas – SP')
    const campo = screen.getByLabelText(/Qual o seu e-mail/)
    await userEvent.clear(campo)
    await userEvent.type(campo, email)
    await userEvent.click(screen.getByRole('button', { name: /Receber meu acesso/ }))
  }
  test('depois do cadastro, o botão de baixar o Atlas aparece na própria tela (não depende do e-mail)', async () => {
    montar(vi.fn(async () => ({ ok: true, enviado_para: 'a***@loja.com', link: 'https://atlas-ia.app.br/instalar?t=abc' }) as const))
    await preencher('ana@loja.com')
    expect(await screen.findByRole('link', { name: /Baixar o Atlas agora/ })).toHaveAttribute('href', 'https://atlas-ia.app.br/instalar?t=abc')
  })
  test('e-mail diferente do da compra: a tela pergunta qual é o certo e manda de novo com a escolha', async () => {
    const onEnviar = vi.fn()
      .mockResolvedValueOnce({ ok: false, confirmar_email: true, email_compra: 'a***@loja.con', mensagem: 'O e-mail que você digitou agora é diferente do e-mail da compra. Qual é o certo?' })
      .mockResolvedValueOnce({ ok: true, enviado_para: 'a***@loja.com', link: 'https://atlas-ia.app.br/instalar?t=abc' })
    montar(onEnviar as never)
    await preencher('ana@loja.com')
    const caixa = await screen.findByRole('alertdialog', { name: 'Qual é o e-mail certo?' })
    expect(within(caixa).getAllByText(/a\*\*\*@loja\.con/).length).toBeGreaterThan(0)
    await userEvent.click(within(caixa).getByRole('button', { name: /O certo é ana@loja\.com/ }))
    await waitFor(() => expect(onEnviar).toHaveBeenCalledTimes(2))
    expect(onEnviar.mock.calls[1][0]).toMatchObject({ email: 'ana@loja.com', corrigir_email: 'trocar' })
    expect(await screen.findByText(/a\*\*\*@loja\.com/)).toBeInTheDocument()
  })
  test('na tela "olhe o seu e-mail": "O e-mail está errado?" abre o conserto, e o acesso vai para o e-mail novo', async () => {
    const onCorrigir = vi.fn(async () => ({ ok: true, enviado_para: 'a***@loja.com', link: 'https://atlas-ia.app.br/instalar?t=novo' }) as const)
    render(<TemaProvider><Cadastro onEnviar={vi.fn(async () => ({ ok: true, enviado_para: 'a***@loja.con', link: 'https://atlas-ia.app.br/instalar?t=abc' }) as const)} onCorrigir={onCorrigir} temProva /></TemaProvider>)
    await preencher('ana@loja.con')
    await userEvent.click(await screen.findByRole('button', { name: /O e-mail está errado\? Corrigir/ }))
    await userEvent.type(screen.getByLabelText('Qual é o e-mail certo?'), 'ana@loja.com')
    await userEvent.click(screen.getByRole('button', { name: 'Corrigir e mandar de novo' }))
    await waitFor(() => expect(onCorrigir).toHaveBeenCalledWith('ana@loja.com'))
    expect(await screen.findByText(/a\*\*\*@loja\.com/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Baixar o Atlas agora/ })).toHaveAttribute('href', 'https://atlas-ia.app.br/instalar?t=novo')
  })
  test('conserto recusado (passou 1 hora): a tela mostra a frase do servidor e nada muda', async () => {
    const onCorrigir = vi.fn(async () => ({ ok: false, mensagem: 'Por segurança, o e-mail só pode ser corrigido por aqui na primeira hora depois da compra, e esse prazo já passou.' }) as const)
    render(<TemaProvider><Cadastro onEnviar={vi.fn(async () => ({ ok: true, enviado_para: 'a***@loja.con' }) as const)} onCorrigir={onCorrigir} temProva /></TemaProvider>)
    await preencher('ana@loja.con')
    await userEvent.click(await screen.findByRole('button', { name: /O e-mail está errado\? Corrigir/ }))
    await userEvent.type(screen.getByLabelText('Qual é o e-mail certo?'), 'ana@loja.com')
    await userEvent.click(screen.getByRole('button', { name: 'Corrigir e mandar de novo' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/primeira hora/)
    expect(screen.getByText(/a\*\*\*@loja\.con/)).toBeInTheDocument()
  })
})

// Luiz (04/12/2026): a cidade e o estado alimentam o mapa do admin. O botão só libera com os dois escolhidos na lista.
test('o botão de receber o acesso só libera depois de escolher a cidade e o estado, e a tela diz por quê', async () => {
  const onEnviar = montar()
  const botao = screen.getByRole('button', { name: /Receber meu acesso/ })
  await userEvent.type(screen.getByLabelText(/Como o Atlas vai te chamar/), 'Ana')
  await userEvent.type(screen.getByLabelText(/O que a sua empresa faz/), 'Loja de roupas')
  await userEvent.type(screen.getByLabelText(/Qual o seu e-mail/), 'ana@loja.com')
  expect(botao).toBeDisabled()
  expect(screen.getByText(/Escolha a sua cidade na lista para liberar o botão/)).toBeInTheDocument()
  await userEvent.type(screen.getByLabelText(/De qual cidade/), 'campinas')
  expect(botao).toBeDisabled() // digitou, mas ainda não escolheu na lista: sem estado
  await userEvent.click(await screen.findByRole('option', { name: 'Campinas – SP' }))
  expect(botao).toBeEnabled()
  expect(screen.queryByText(/Escolha a sua cidade na lista para liberar o botão/)).not.toBeInTheDocument()
  await userEvent.click(botao)
  await waitFor(() => expect(onEnviar).toHaveBeenCalledWith(expect.objectContaining({ cidade: 'Campinas', uf: 'SP' })))
})

test('em inglês não há cidade: o botão já vem liberado', () => {
  render(<TemaProvider><Cadastro idioma="en" onEnviar={vi.fn()} temProva /></TemaProvider>)
  expect(screen.getByRole('button', { name: /Email me my access/ })).toBeEnabled()
})
