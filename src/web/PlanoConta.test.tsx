// M81: trocar de plano e desligar computadores (Team e Master) no "Minha conta".
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { TemaProvider } from '../tema/tema'
import { Portal } from './Portal'
import { CHAVE_SESSAO, type ConfigPortal, criarPortalApi } from './portal-api'

const cfg: ConfigPortal = { api: 'https://api.test', authUrl: 'https://auth.test/auth/v1', anonKey: 'anon' }
function sessaoAberta(rotas: Record<string, (corpo: unknown) => Response>) {
  sessionStorage.setItem(CHAVE_SESSAO, 'jwt-ze')
  const f = vi.fn(async (url: string, init?: RequestInit) => {
    const rota = url.replace('https://api.test', '')
    return (rotas[rota] ?? (() => resp({ erro: 'nao_encontrado' }, 404)))(init?.body ? JSON.parse(String(init.body)) : {})
  })
  return { f, api: criarPortalApi(cfg, f as unknown as typeof fetch) }
}
beforeEach(() => sessionStorage.clear())

const resp = (corpo: unknown, status = 200) => ({ ok: status < 400, status, json: async () => corpo }) as Response
const PERFIL = { nome: 'Zé', empresa: 'Barbearia do Zé', email: 'ze@barbearia.com' }
const contaCom = (plano: object, extra: object = {}) => ({
  perfil: PERFIL,
  licenca: {
    status: 'ativa', comprada_em: '2026-11-28T12:00:00.000Z', mensalidade_valor: 200, mensalidade_ativa: true, mensalidade_encerra_em: null,
    proxima_cobranca_em: '2026-12-28T12:00:00.000Z', arrependimento_ate: null, pode_cancelar_compra: false, pode_cancelar_mensalidade: true, pode_mudar_pagamento: true,
  },
  computador: { ativado_em: '2026-11-28T12:00:00.000Z' },
  computadores: [{ id: 'at-1', ativado_em: '2026-11-28T12:00:00.000Z' }, { id: 'at-2', ativado_em: '2026-11-29T12:00:00.000Z' }],
  troca: { pode_agora: true, proxima_troca_em: null },
  pagamentos: [],
  plano: { plano: 'team', ciclo: 'mensal', valor: 297, computadores: 2, pendente: null, pode_trocar: true, ...plano },
  ...extra,
})
const corpos = (f: ReturnType<typeof sessaoAberta>['f'], rota: string) =>
  (f.mock.calls as unknown as Array<[string, RequestInit]>).filter(([u]) => u.endsWith(rota)).map(([, i]) => JSON.parse(String(i.body)))

describe('seu plano', () => {
  test('subir: mostra quanto cobra hoje e só troca depois de confirmar', async () => {
    const { api, f } = sessaoAberta({
      '/portal/eu': () => resp(PERFIL),
      '/portal/conta': () => resp(contaCom({})),
      '/portal/plano/previa': () => resp({ direcao: 'subir', valor: 397, cobra_agora: 66.67 }),
      '/portal/plano/trocar': () => resp({ ok: true, direcao: 'subir', plano: 'master', ciclo: 'mensal' }),
    })
    render(<TemaProvider><Portal api={api} /></TemaProvider>)
    expect(await screen.findByText('Seu plano')).toBeInTheDocument()
    expect(screen.getByText(/Plano Team:/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Trocar de plano' }))
    await userEvent.click(screen.getByRole('radio', { name: /Master/ }))
    const caixa = await screen.findByRole('alertdialog', { name: 'Confirmar a troca de plano' })
    expect(within(caixa).getByText(/Muda agora para o Master mensal/)).toBeInTheDocument()
    expect(within(caixa).getByText(/R\$\s*66,67/)).toBeInTheDocument()
    expect(corpos(f, '/portal/plano/trocar')).toHaveLength(0)
    await userEvent.click(within(caixa).getByRole('button', { name: 'Confirmar e pagar a diferença' }))
    expect(await screen.findByText(/você já está no Master mensal/)).toBeInTheDocument()
    expect(corpos(f, '/portal/plano/trocar')[0]).toEqual({ plano: 'master', ciclo: 'mensal', desligar: [], confirmar: true })
  })

  // Luiz (16/12/2026): pelo Asaas a diferença é paga na hora, por Pix (aqui mesmo), boleto ou cartão; o plano muda quando cai.
  test('subir pelo Asaas: mostra a diferença, gera o Pix aqui mesmo e só diz que mudou quando o pagamento cai', async () => {
    let pago = false
    const pix = { imagem: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk', copia: '00020126580014br.gov.bcb.pix' }
    const { api } = sessaoAberta({
      '/portal/eu': () => resp(PERFIL),
      '/portal/conta': () => resp(contaCom(pago ? { plano: 'master', valor: 397, computadores: 4 } : {})),
      '/portal/plano/previa': () => resp({ direcao: 'subir', valor: 397, cobra_agora: 66.67, pagar_por: 'pagina' }),
      '/portal/plano/trocar': () => resp({ ok: true, direcao: 'subir', plano: 'master', ciclo: 'mensal', aguardando_pagamento: true, pagar: { valor: 66.67, url: 'https://www.asaas.com/i/pay_dif', pix } }),
    })
    render(<TemaProvider><Portal api={api} intervaloPagamento={20} /></TemaProvider>)
    await userEvent.click(await screen.findByRole('button', { name: 'Trocar de plano' }))
    await userEvent.click(screen.getByRole('radio', { name: /Master/ }))
    const caixa = await screen.findByRole('alertdialog', { name: 'Confirmar a troca de plano' })
    expect(within(caixa).getByText(/Pix, boleto ou cartão/)).toBeInTheDocument()
    await userEvent.click(within(caixa).getByRole('button', { name: 'Gerar o pagamento da diferença' }))
    expect(await screen.findByRole('img', { name: 'QR Code do Pix' })).toBeInTheDocument()
    expect(screen.getByText(pix.copia)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /boleto ou cartão/ })).toHaveAttribute('href', 'https://www.asaas.com/i/pay_dif')
    expect(screen.getByText(/Esperando o pagamento cair/)).toBeInTheDocument()
    expect(screen.queryByText(/você já está no Master/)).not.toBeInTheDocument()
    pago = true
    expect(await screen.findByText(/você já está no Master mensal/, {}, { timeout: 2000 })).toBeInTheDocument()
  })

  test('descer com 2 computadores: escolhe qual desliga no dia, e só então confirma', async () => {
    const { api, f } = sessaoAberta({
      '/portal/eu': () => resp(PERFIL),
      '/portal/conta': () => resp(contaCom({})),
      '/portal/plano/previa': () => resp({ direcao: 'descer', valor: 197, muda_em: '2026-12-28T12:00:00.000Z', desligar_quantos: 1 }),
      '/portal/plano/trocar': () => resp({ ok: true, direcao: 'descer', muda_em: '2026-12-28T12:00:00.000Z' }),
    })
    render(<TemaProvider><Portal api={api} /></TemaProvider>)
    await userEvent.click(await screen.findByRole('button', { name: 'Trocar de plano' }))
    await userEvent.click(screen.getByRole('radio', { name: /Start/ }))
    const caixa = await screen.findByRole('alertdialog', { name: 'Confirmar a troca de plano' })
    expect(within(caixa).getByText(/Muda no dia 28\/12\/2026 para o Start mensal/)).toBeInTheDocument()
    expect(within(caixa).getByText(/sem devolução/)).toBeInTheDocument()
    // Luiz, 08/12/2026: antes de confirmar, o que deixa de ter e que os apps prontos continuam do dono.
    expect(within(within(caixa).getByRole('list', { name: 'O que deixa de ter' })).getByText(/Vender o sistema para outras empresas/)).toBeInTheDocument()
    expect(within(caixa).getByText(/apps prontos que você pegou continuam seus/)).toBeInTheDocument()
    const confirmar = within(caixa).getByRole('button', { name: /Confirmar a mudança em 28\/12\/2026/ })
    expect(confirmar).toBeDisabled()
    await userEvent.click(within(caixa).getByRole('checkbox', { name: /Computador 2/ }))
    expect(within(caixa).getByRole('checkbox', { name: /Computador 1/ })).toBeDisabled()
    await userEvent.click(confirmar)
    expect(corpos(f, '/portal/plano/trocar')[0]).toMatchObject({ plano: 'start', ciclo: 'mensal', desligar: ['at-2'] })
    expect(await screen.findByText(/No dia 28\/12\/2026 o plano muda para o Start mensal/)).toBeInTheDocument()
  })

  test('troca marcada aparece e "Manter o plano de hoje" desfaz', async () => {
    const { api, f } = sessaoAberta({
      '/portal/eu': () => resp(PERFIL),
      '/portal/conta': () => resp(contaCom({ pendente: { plano: 'start', ciclo: 'mensal', em: '2026-12-28T12:00:00.000Z', desligar: 1 } })),
      '/portal/plano/desfazer': () => resp({ ok: true }),
    })
    render(<TemaProvider><Portal api={api} /></TemaProvider>)
    expect(await screen.findByText(/1 computador desliga/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Manter o plano de hoje' }))
    expect(await screen.findByText(/você continua no Team/)).toBeInTheDocument()
    expect(corpos(f, '/portal/plano/desfazer')).toHaveLength(1)
  })
})

describe('computadores (Team e Master)', () => {
  test('lista cada computador e desliga o escolhido com o código do e-mail', async () => {
    const { api, f } = sessaoAberta({
      '/portal/eu': () => resp(PERFIL),
      '/portal/conta': () => resp(contaCom({})),
      '/portal/trocar/solicitar-codigo': () => resp({ ok: true, enviado_para: 'z***@barbearia.com' }),
      '/portal/trocar/desativar': () => resp({ ok: true, enviado_para: 'z***@barbearia.com', proxima_troca_em: null }),
    })
    render(<TemaProvider><Portal api={api} /></TemaProvider>)
    expect(await screen.findByText('Computadores com a licença')).toBeInTheDocument()
    expect(screen.getByText(/Ligados agora: 2/)).toBeInTheDocument()
    const botoes = screen.getAllByRole('button', { name: 'Desligar' })
    expect(botoes).toHaveLength(2)
    await userEvent.click(botoes[1])
    await userEvent.type(await screen.findByLabelText(/Código que chegou/), '123456')
    await userEvent.click(screen.getByRole('button', { name: 'Desligar este computador' }))
    expect(await screen.findByText(/Computador desligado/)).toBeInTheDocument()
    expect(corpos(f, '/portal/trocar/desativar')[0]).toEqual({ codigo: '123456', computador: 'at-2' })
  })
})
