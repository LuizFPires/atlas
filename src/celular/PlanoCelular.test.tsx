// Luiz, 08/12/2026: "Plano e computadores" vira uma tela do app do celular (antes abria o site, sem voltar para o app).
// Subir e descer de plano, os últimos pagamentos com etiqueta e, no teste grátis, assinar ali mesmo.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { PlanoCelular, type PontePlanoCelular } from './PlanoCelular'
import type { ContaPortal } from '../web/portal-api'

const pag = (data: string, status: 'pago' | 'falhou' | 'pendente' | 'estornado' = 'pago', valor = 297) => ({ data, descricao: 'Mensalidade', valor, status, tipo: 'mensalidade' as const })

function conta(extra: Partial<ContaPortal> = {}, lic: Partial<ContaPortal['licenca']> = {}): ContaPortal {
  return {
    perfil: { nome: 'Ana', empresa: '', email: 'ana@loja.com' },
    licenca: { status: 'ativa', comprada_em: '2026-05-28T12:00:00Z', mensalidade_valor: 297, mensalidade_ativa: true, mensalidade_encerra_em: null, proxima_cobranca_em: '2026-12-28T12:00:00Z', arrependimento_ate: null, pode_cancelar_compra: false, pode_cancelar_mensalidade: true, pode_mudar_pagamento: true, ...lic },
    computador: { ativado_em: '2026-06-01T12:00:00Z' },
    computadores: [{ id: 'a1', ativado_em: '2026-06-01T12:00:00Z' }],
    plano: { plano: 'team', ciclo: 'mensal', valor: 297, computadores: 2, pendente: null, pode_trocar: true },
    troca: { pode_agora: true, proxima_troca_em: null },
    pagamentos: ['2026-11-28', '2026-10-28', '2026-09-28', '2026-08-28', '2026-07-28', '2026-06-28', '2026-05-28', '2026-04-28'].map((d) => pag(`${d}T12:00:00Z`)),
    ...extra,
  }
}

function ponte(c: ContaPortal, o: Partial<PontePlanoCelular> = {}): PontePlanoCelular {
  let atual = c
  return {
    conta: vi.fn(async () => atual),
    previa: vi.fn(async (plano) => (plano === 'master' ? { direcao: 'subir' as const, valor: 397, cobra_agora: 66.7 } : { direcao: 'descer' as const, valor: plano === 'team' ? 297 : 197, muda_em: '2026-12-28T12:00:00Z', desligar_quantos: plano === 'start' ? 1 : 0 })),
    trocar: vi.fn(async (plano, ciclo) => {
      const subir = plano === 'master' && atual.plano!.plano !== 'master'
      if (subir) atual = { ...atual, plano: { ...atual.plano!, plano, ciclo, valor: 397, computadores: 4 } }
      else atual = { ...atual, plano: { ...atual.plano!, pendente: { plano, ciclo, em: '2026-12-28T12:00:00Z', desligar: 1 } } }
      return subir ? { direcao: 'subir' as const } : { direcao: 'descer' as const, muda_em: '2026-12-28T12:00:00Z' }
    }),
    desfazer: vi.fn(async () => { atual = { ...atual, plano: { ...atual.plano!, pendente: null } } }),
    formaPagamento: vi.fn(async () => 'https://www.asaas.com/i/pay_prox'),
    assinar: vi.fn(async () => ({ url: 'https://www.asaas.com/i/pay_x' })),
    ...o,
  }
}

test('assinante: plano, computadores e só a próxima mais os últimos 6 pagamentos, cada um com a etiqueta; voltar volta para o app', async () => {
  const onVoltar = vi.fn()
  render(<PlanoCelular ponte={ponte(conta())} onVoltar={onVoltar} abrirPagamento={vi.fn()} />)
  expect(await screen.findByText('Plano Team · mensal')).toBeInTheDocument()
  expect(screen.getByText(/1 de 2/)).toBeInTheDocument()
  const lista = screen.getByRole('list', { name: 'Pagamentos' })
  const linhas = within(lista).getAllByRole('listitem')
  expect(linhas).toHaveLength(7)
  expect(within(linhas[0]).getByText('Próxima')).toBeInTheDocument()
  expect(within(linhas[1]).getByText('Pago')).toBeInTheDocument()
  expect(within(lista).queryByText(/28\/04/)).toBeNull()
  await userEvent.click(screen.getByRole('button', { name: 'Voltar' }))
  expect(onVoltar).toHaveBeenCalled()
})

test('pagamento que não passou: etiqueta vermelha e o aviso com "Pagar agora" abre a página segura', async () => {
  const c = conta({ pagamentos: [pag('2026-11-28T12:00:00Z', 'falhou'), pag('2026-10-28T12:00:00Z'), pag('2026-10-03T12:00:00Z', 'pendente'), pag('2026-09-28T12:00:00Z', 'estornado')] }, { status: 'atrasada' })
  const abrir = vi.fn()
  render(<PlanoCelular ponte={ponte(c)} onVoltar={vi.fn()} abrirPagamento={abrir} />)
  const aviso = await screen.findByRole('alert')
  expect(aviso).toHaveTextContent(/não passou/)
  const lista = screen.getByRole('list', { name: 'Pagamentos' })
  for (const t of ['Não passou', 'Aguardando', 'Devolvido']) expect(within(lista).getByText(t)).toBeInTheDocument()
  await userEvent.click(within(aviso).getByRole('button', { name: /Pagar agora/ }))
  await waitFor(() => expect(abrir).toHaveBeenCalledWith('https://www.asaas.com/i/pay_prox'))
})

test('subir: escolhe o Master, vê quanto cobra hoje e confirma; o preço fica numa linha só', async () => {
  const p = ponte(conta())
  render(<PlanoCelular ponte={p} onVoltar={vi.fn()} abrirPagamento={vi.fn()} />)
  await userEvent.click(await screen.findByRole('button', { name: 'Trocar de plano' }))
  await userEvent.click(screen.getByRole('radio', { name: /Master/ }))
  expect(await screen.findByText(/diferença dos dias que faltam/)).toHaveTextContent(/R\$\s66,70/)
  await userEvent.click(screen.getByRole('button', { name: /Subir para o Master/ }))
  expect(p.trocar).toHaveBeenCalledWith('master', 'mensal', [])
  expect(await screen.findByRole('heading', { name: 'Agora você está no Master' })).toBeInTheDocument()
})

test('descer: mostra o que deixa de ter, que nada é apagado e que os apps prontos continuam seus; escolhe o computador que para; dá para voltar atrás', async () => {
  const c = conta({ plano: { plano: 'master', ciclo: 'mensal', valor: 397, computadores: 4, pendente: null, pode_trocar: true }, computadores: [{ id: 'a1', ativado_em: '2026-06-01T12:00:00Z' }, { id: 'a2', ativado_em: '2026-07-01T12:00:00Z' }, { id: 'a3', ativado_em: '2026-08-01T12:00:00Z' }] })
  const p = ponte(c, { previa: vi.fn(async () => ({ direcao: 'descer' as const, valor: 297, muda_em: '2026-12-28T12:00:00Z', desligar_quantos: 1 })) })
  render(<PlanoCelular ponte={p} onVoltar={vi.fn()} abrirPagamento={vi.fn()} />)
  await userEvent.click(await screen.findByRole('button', { name: 'Trocar de plano' }))
  await userEvent.click(screen.getByRole('radio', { name: /Team/ }))
  await userEvent.click(await screen.findByRole('button', { name: 'Ver o que muda' }))
  expect(screen.getByRole('heading', { name: /Mudar para o Team em 28\/12/ })).toBeInTheDocument()
  const perde = screen.getByRole('list', { name: 'O que deixa de ter' })
  expect(within(perde).getByText(/App Store e Google Play/)).toBeInTheDocument()
  expect(screen.getByText(/apps prontos que você pegou continuam seus/)).toBeInTheDocument()
  const confirmar = screen.getByRole('button', { name: /Confirmar a mudança em 28\/12/ })
  expect(confirmar).toBeDisabled()
  await userEvent.click(screen.getByRole('checkbox', { name: /Computador 2/ }))
  await userEvent.click(confirmar)
  expect(p.trocar).toHaveBeenCalledWith('team', 'mensal', ['a2'])
  expect(await screen.findByText(/muda para o Team/)).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Manter o Master' }))
  expect(p.desfazer).toHaveBeenCalled()
  await waitFor(() => expect(screen.queryByText(/muda para o Team/)).toBeNull())
})

test('teste grátis: "Assine o Atlas" com os planos, CPF e o aceite; abre o pagamento seguro', async () => {
  const c = conta({ plano: { plano: 'start', ciclo: 'mensal', valor: 0, computadores: 1, pendente: null, pode_trocar: false }, pagamentos: [] }, { teste_gratis: true, proxima_cobranca_em: null, mensalidade_ativa: false })
  const p = ponte(c)
  const abrir = vi.fn()
  render(<PlanoCelular ponte={p} onVoltar={vi.fn()} abrirPagamento={abrir} />)
  expect(await screen.findByRole('heading', { name: 'Assine o Atlas' })).toBeInTheDocument()
  const botao = screen.getByRole('button', { name: /Assinar o Team/ })
  expect(botao).toBeDisabled()
  await userEvent.type(screen.getByLabelText(/CPF ou CNPJ/), '52998224725')
  await userEvent.click(screen.getByRole('checkbox', { name: /Li e aceito/ }))
  await userEvent.click(screen.getByRole('button', { name: /^Cartão/ }))
  await userEvent.click(botao)
  expect(p.assinar).toHaveBeenCalledWith(expect.objectContaining({ plano: 'team', ciclo: 'anual', forma: 'cartao', documento: '529.982.247-25' }))
  await waitFor(() => expect(abrir).toHaveBeenCalledWith('https://www.asaas.com/i/pay_x'))
})

// Luiz (16/12/2026): só Asaas. No celular, o Pix vem como copia e cola aqui mesmo; boleto e cartão abrem a página de pagamento.
const PIX = { imagem: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk', copia: '00020126580014br.gov.bcb.pix' }
test('teste grátis pelo Pix (o padrão): copia e cola aqui mesmo e, quando cai, mostra que assinou', async () => {
  const c = conta({ plano: { plano: 'start', ciclo: 'mensal', valor: 0, computadores: 1, pendente: null, pode_trocar: false }, pagamentos: [] }, { teste_gratis: true, proxima_cobranca_em: null, mensalidade_ativa: false })
  let pago = false
  const p = ponte(c, { conta: vi.fn(async () => (pago ? conta() : c)), assinar: vi.fn(async () => ({ url: 'https://www.asaas.com/i/pay_x', pix: { ...PIX, ref: 'r', valor: 2851.2 } })) })
  const abrir = vi.fn()
  render(<PlanoCelular ponte={p} onVoltar={vi.fn()} abrirPagamento={abrir} intervalo={20} />)
  expect(await screen.findByRole('button', { name: /^Pix/ })).toHaveAttribute('aria-pressed', 'true')
  await userEvent.type(screen.getByLabelText(/CPF ou CNPJ/), '52998224725')
  await userEvent.click(screen.getByRole('checkbox', { name: /Li e aceito/ }))
  await userEvent.click(screen.getByRole('button', { name: /Assinar o Team/ }))
  expect(await screen.findByText(PIX.copia)).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Copiar o código do Pix' })).toBeInTheDocument()
  expect(abrir).not.toHaveBeenCalled()
  pago = true
  expect(await screen.findByRole('heading', { name: /Pronto: você assinou o Atlas/ }, { timeout: 2000 })).toBeInTheDocument()
})

test('subir pelo Asaas: paga a diferença pelo Pix copia e cola e só diz que subiu quando o pagamento cai', async () => {
  let pago = false
  const base = conta()
  const p = ponte(base, {
    conta: vi.fn(async () => (pago ? conta({ plano: { ...base.plano!, plano: 'master', valor: 397, computadores: 4 } }) : base)),
    previa: vi.fn(async () => ({ direcao: 'subir' as const, valor: 397, cobra_agora: 66.7, pagar_por: 'pagina' as const })),
    trocar: vi.fn(async () => ({ direcao: 'subir' as const, aguardando_pagamento: true, pagar: { valor: 66.7, url: 'https://www.asaas.com/i/pay_dif', pix: PIX } })),
  })
  render(<PlanoCelular ponte={p} onVoltar={vi.fn()} abrirPagamento={vi.fn()} intervalo={20} />)
  await userEvent.click(await screen.findByRole('button', { name: 'Trocar de plano' }))
  await userEvent.click(screen.getByRole('radio', { name: /Master/ }))
  expect(await screen.findByText(/Pix, boleto ou cartão/)).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: /Subir para o Master/ }))
  expect(await screen.findByText(PIX.copia)).toBeInTheDocument()
  expect(screen.queryByRole('heading', { name: 'Agora você está no Master' })).not.toBeInTheDocument()
  pago = true
  expect(await screen.findByRole('heading', { name: 'Agora você está no Master' }, { timeout: 2000 })).toBeInTheDocument()
})

// Luiz (28/12/2026 21h27): "Por essa tela o usuário consegue contratar o plano do Atlas?" Na cortesia, não conseguia.
describe('cortesia', () => {
  const comCortesia = (dias: number, vencida = false) => conta({ plano: { plano: 'start', ciclo: 'mensal', valor: 197, computadores: 1, pendente: null, pode_trocar: false }, pagamentos: [] }, { cortesia: { ate: '2027-01-02T02:59:00Z', dias, vencida }, proxima_cobranca_em: null, mensalidade_ativa: false })
  const abrir = (c: ContaPortal, o: Partial<PontePlanoCelular> = {}) => { const p = ponte(c, o); render(<PlanoCelular ponte={p} onVoltar={vi.fn()} abrirPagamento={vi.fn()} intervalo={20} />); return p }
  test('em dia: diz que não paga nada e até quando vale, sem preço falso nem aviso; "Assinar um plano" abre os planos no Anual', async () => {
    abrir(comCortesia(90))
    const cartao = await screen.findByRole('region', { name: 'Cortesia' })
    expect(cartao).toHaveTextContent(/Você não paga nada.*Vale até 01\/01\/2027/)
    expect(screen.queryByText(/R\$/)).toBeNull()
    expect(screen.queryByText(/acaba em/)).toBeNull()
    await userEvent.click(within(cartao).getByRole('button', { name: 'Assinar um plano' }))
    expect(screen.getByRole('button', { name: /Anual/ })).toHaveAttribute('aria-pressed', 'true')
    // O destaque é o valor por mês; o total do ano fica escrito.
    const team = screen.getByRole('radio', { name: /Team/ })
    expect(team.querySelector('.cel-pl-preco')).toHaveTextContent('237,60')
    expect(team).toHaveTextContent(/2\.851,20 por ano/)
    expect(screen.getByText(/Você paga .*2\.851,20 agora e usa por 1 ano/)).toBeInTheDocument()
    expect(screen.queryByText(/teste grátis/)).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Mensal' }))
    expect(screen.getByRole('radio', { name: /Team/ }).querySelector('.cel-pl-preco')).toHaveTextContent('297')
    expect(screen.getByText(/Você paga .*297.* agora e a cada mês/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Voltar' }))
    expect(screen.getByRole('region', { name: 'Cortesia' })).toBeInTheDocument()
  })
  test('quase acabando e acabou: o aviso certo', async () => {
    abrir(comCortesia(4))
    expect(await screen.findByRole('status')).toHaveTextContent('Sua cortesia acaba em 4 dias.')
    cleanup()
    abrir(comCortesia(0, true))
    expect(await screen.findByRole('alert')).toHaveTextContent('Sua cortesia acabou.')
    expect(screen.getByRole('button', { name: 'Assinar e continuar' })).toBeInTheDocument()
  })
  test('assinou pelo Pix: quando cai, a cortesia vira plano', async () => {
    let pago = false
    const c = comCortesia(4)
    abrir(c, { conta: vi.fn(async () => (pago ? conta() : c)), assinar: vi.fn(async () => ({ url: 'https://www.asaas.com/i/pay_x', pix: { ...PIX, ref: 'r', valor: 2851.2 } })) })
    await userEvent.click(await screen.findByRole('button', { name: 'Assinar um plano' }))
    await userEvent.type(screen.getByLabelText(/CPF ou CNPJ/), '52998224725')
    await userEvent.click(screen.getByRole('checkbox', { name: /Li e aceito/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Assinar o Team anual' }))
    expect(await screen.findByText(PIX.copia)).toBeInTheDocument()
    pago = true
    expect(await screen.findByRole('heading', { name: /Pronto: você assinou o Atlas/ }, { timeout: 2000 })).toBeInTheDocument()
  })
})
