import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ComprarAtlas } from './ComprarAtlas'
import { VERSAO_TERMOS } from '../web/textos-legais'

const EMAIL = 'ana@loja.com'
const URL_PAGAMENTO = 'https://www.asaas.com/i/abc123'
type Iniciar = Parameters<typeof ComprarAtlas>[0]['iniciar']

function montar(iniciar: Iniciar = vi.fn(async () => ({ ok: true as const, url: URL_PAGAMENTO })), abrirPagamento = vi.fn(async () => {})) {
  const onFechar = vi.fn(), onPagamentoAberto = vi.fn()
  render(<ComprarAtlas aberto email={EMAIL} onFechar={onFechar} iniciar={iniciar} abrirPagamento={abrirPagamento} onPagamentoAberto={onPagamentoAberto} />)
  return { iniciar, abrirPagamento, onFechar, onPagamentoAberto }
}
const aceitar = () => userEvent.click(screen.getByRole('checkbox'))
const ir = () => userEvent.click(screen.getByRole('button', { name: /Ir para o pagamento|Gerar o Pix/ }))

test('mostra os planos do site (Team anual marcado) e o e-mail da ativação, que não pode ser trocado', () => {
  montar()
  expect(screen.getByRole('dialog', { name: 'Ficar com o Atlas' })).toBeInTheDocument()
  expect(screen.getByRole('radio', { name: /Team/ })).toHaveAttribute('aria-checked', 'true')
  expect(screen.getByText(/Atlas Team: R\$ 2\.851,20 por ano/)).toBeInTheDocument()
  expect(screen.getByText(EMAIL)).toBeInTheDocument()
  // O e-mail não é campo: só o CPF/CNPJ ("real só com CPF", M31).
  expect(screen.getAllByRole('textbox')).toHaveLength(1)
  expect(screen.getByLabelText(/CPF ou CNPJ de quem compra/)).toBeInTheDocument()
})

test('sem aceitar os termos não vai ao pagamento', async () => {
  const { iniciar } = montar()
  expect(screen.getByRole('button', { name: /Ir para o pagamento|Gerar o Pix/ })).toBeDisabled()
  expect(iniciar).not.toHaveBeenCalled()
})

test('dá para ler a Política de Privacidade e os Termos de Uso sem sair do app', async () => {
  montar()
  await userEvent.click(screen.getByRole('button', { name: 'Termos de Uso' }))
  expect(screen.getByRole('region', { name: 'Termos de Uso' })).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Política de Privacidade' }))
  expect(screen.getByRole('region', { name: 'Política de Privacidade' })).toBeInTheDocument()
})

test('com aceite: pede o pagamento com o e-mail fixo, o plano, o ciclo e a forma escolhidos, a versão dos termos e a origem "app", e abre a página no navegador', async () => {
  const { iniciar, abrirPagamento, onPagamentoAberto } = montar()
  await userEvent.type(screen.getByLabelText(/CPF ou CNPJ/), '52998224725')
  expect(screen.getByLabelText(/CPF ou CNPJ/)).toHaveValue('529.982.247-25')
  await userEvent.click(screen.getByRole('button', { name: 'Mensal' }))
  await userEvent.click(screen.getByRole('radio', { name: /Master/ }))
  await userEvent.click(screen.getByRole('button', { name: /Cartão de crédito/ }))
  expect(screen.getByText(/Atlas Master: R\$ 397 por mês, no cartão/)).toBeInTheDocument()
  await aceitar()
  await ir()
  expect(iniciar).toHaveBeenCalledWith({ email: EMAIL, plano: 'master', ciclo: 'mensal', forma: 'cartao', versaoTermos: VERSAO_TERMOS, origem: 'app', documento: '529.982.247-25' })
  expect(abrirPagamento).toHaveBeenCalledWith(URL_PAGAMENTO)
  expect(onPagamentoAberto).toHaveBeenCalledTimes(1)
  expect(await screen.findByRole('status')).toHaveTextContent('Abri a página de pagamento no seu navegador. Quando você pagar, eu aviso aqui.')
})

test('duplo clique abre um pagamento só', async () => {
  let soltar: (v: { ok: true; url: string }) => void = () => {}
  const iniciar = vi.fn(() => new Promise<{ ok: true; url: string }>((r) => { soltar = r }))
  montar(iniciar)
  await aceitar()
  const botao = screen.getByRole('button', { name: /Ir para o pagamento|Gerar o Pix/ })
  await userEvent.click(botao)
  await userEvent.click(screen.getByRole('button', { name: /Abrindo o pagamento|Gerando o Pix/ }))
  soltar({ ok: true, url: URL_PAGAMENTO })
  expect(await screen.findByRole('status')).toBeInTheDocument()
  expect(iniciar).toHaveBeenCalledTimes(1)
})

test('o servidor recusou: o recado aparece e dá para tentar de novo', async () => {
  const { abrirPagamento } = montar(vi.fn(async () => ({ ok: false as const, mensagem: 'Muitas tentativas. Espere uns minutos.' })))
  await aceitar()
  await ir()
  expect(await screen.findByRole('alert')).toHaveTextContent('Muitas tentativas. Espere uns minutos.')
  expect(abrirPagamento).not.toHaveBeenCalled()
  expect(screen.getByRole('button', { name: /Ir para o pagamento|Gerar o Pix/ })).toBeEnabled()
})

test('o navegador não abriu a página (endereço recusado): avisa, sem dizer que abriu', async () => {
  const { onPagamentoAberto } = montar(undefined, vi.fn(async () => { throw new Error('host-nao-permitido') }))
  await aceitar()
  await ir()
  expect(await screen.findByRole('alert')).toHaveTextContent(/^Não consegui abrir a página de pagamento\. Isso é um defeito do Atlas.*Chamar o Claude.*\(código: host-nao-permitido\)$/)
  expect(onPagamentoAberto).not.toHaveBeenCalled()
  expect(screen.queryByRole('status')).toBeNull()
})

test('fechado não mostra nada', () => {
  render(<ComprarAtlas aberto={false} email={EMAIL} onFechar={() => {}} iniciar={vi.fn()} abrirPagamento={vi.fn()} onPagamentoAberto={() => {}} />)
  expect(screen.queryByRole('dialog')).toBeNull()
})

// Luiz (15/12/2026 17h43): a compra de dentro do app, no Brasil, vai pelo Asaas, com Pix, boleto ou cartão. No Pix, o QR Code
// aparece no próprio Atlas (como no site); a tela fecha sozinha quando a licença vira paga.
const PIX = { imagem: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk', copia: '00020126580014br.gov.bcb.pix', ref: 'atlas1:team:anual:1:-:abcdefghijklmnopqrstuvwx', valor: 3792 }
test('Pix (o padrão): mostra o QR Code e o copia e cola no próprio Atlas, sem abrir o navegador, e passa a esperar o pagamento', async () => {
  const { iniciar, abrirPagamento, onPagamentoAberto } = montar(vi.fn(async () => ({ ok: true as const, url: URL_PAGAMENTO, pix: PIX })))
  expect(screen.getByRole('button', { name: /^Pix/ })).toHaveAttribute('aria-pressed', 'true')
  await userEvent.type(screen.getByLabelText(/CPF ou CNPJ/), '52998224725')
  await aceitar()
  await userEvent.click(screen.getByRole('button', { name: /Gerar o Pix/ }))
  expect(iniciar).toHaveBeenCalledWith(expect.objectContaining({ forma: 'pix', origem: 'app' }))
  expect(await screen.findByRole('heading', { name: 'Pague com Pix' })).toBeInTheDocument()
  expect(screen.getByRole('img', { name: 'QR Code do Pix' })).toHaveAttribute('src', `data:image/png;base64,${PIX.imagem}`)
  expect(screen.getByText(PIX.copia)).toBeInTheDocument()
  expect(screen.getByText(/Esperando o Pix cair/)).toBeInTheDocument()
  expect(abrirPagamento).not.toHaveBeenCalled()
  expect(onPagamentoAberto).toHaveBeenCalledTimes(1)
})

test('boleto: abre a página do boleto no navegador e avisa que libera em até 3 dias úteis', async () => {
  const { iniciar, abrirPagamento } = montar()
  await userEvent.click(screen.getByRole('button', { name: /^Boleto/ }))
  expect(screen.getByText(/no boleto\. O acesso libera quando o banco confirma, em até 3 dias úteis/)).toBeInTheDocument()
  await userEvent.type(screen.getByLabelText(/CPF ou CNPJ/), '52998224725')
  await aceitar()
  await ir()
  expect(iniciar).toHaveBeenCalledWith(expect.objectContaining({ forma: 'boleto' }))
  expect(abrirPagamento).toHaveBeenCalledWith(URL_PAGAMENTO)
})
