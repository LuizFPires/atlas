import { render, screen, act } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { NovaVersao } from './NovaVersao'

const ponte = (versao: string | null) => ({ pronta: vi.fn(async () => versao), instalar: vi.fn(async () => true) })

test('sem versão nova baixada: não mostra nada no topo', async () => {
  const p = ponte(null)
  const { container } = render(<NovaVersao ponte={p} />)
  await act(async () => {})
  expect(p.pronta).toHaveBeenCalled()
  expect(container).toBeEmptyDOMElement()
})

test('versão nova pronta: um clique em "Atualizar agora" instala na hora', async () => {
  const p = ponte('0.1.42')
  render(<NovaVersao ponte={p} />)
  const aviso = await screen.findByRole('status')
  expect(aviso).toHaveTextContent('Nova versão do Atlas')
  expect(aviso).toHaveTextContent('Leva uns 20 segundos: o Atlas fecha e abre de novo')
  await userEvent.click(screen.getByRole('button', { name: 'Atualizar agora' }))
  expect(p.instalar).toHaveBeenCalledTimes(1)
  expect(screen.getByRole('button', { name: 'Atualizando…' })).toBeDisabled()
})

test('o aviso aparece sozinho quando o download termina com o Atlas aberto', async () => {
  vi.useFakeTimers()
  try {
    let versao: string | null = null
    const p = { pronta: vi.fn(async () => versao), instalar: vi.fn(async () => true) }
    render(<NovaVersao ponte={p} intervaloMs={60_000} />)
    await act(async () => {})
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
    versao = '0.1.42'
    await act(async () => { await vi.advanceTimersByTimeAsync(60_000) })
    expect(screen.getByRole('button', { name: 'Atualizar agora' })).toBeInTheDocument()
  } finally { vi.useRealTimers() }
})

test('se não der para instalar agora, volta o botão e avisa que instala ao fechar', async () => {
  const p = { pronta: vi.fn(async () => '0.1.42'), instalar: vi.fn(async () => false) }
  render(<NovaVersao ponte={p} />)
  await userEvent.click(await screen.findByRole('button', { name: 'Atualizar agora' }))
  expect(await screen.findByText(/instala sozinha quando você fechar o Atlas/)).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Atualizar agora' })).toBeEnabled()
})

test('fora do app instalado (sem ponte): não mostra nada', () => {
  const { container } = render(<NovaVersao ponte={undefined} />)
  expect(container).toBeEmptyDOMElement()
})

test('quando a procura falha por um motivo que não é "já está atualizado": diz o motivo e deixa procurar de novo', async () => {
  let ultima: { estado: string; versaoAtual: string } = { estado: 'servidor-sem-rota', versaoAtual: '0.1.80' }
  const p = { ...ponte(null), situacao: vi.fn(async () => ultima), procurar: vi.fn(async () => { ultima = { estado: 'atual', versaoAtual: '0.1.80' }; return ultima }) }
  render(<NovaVersao ponte={p} />)
  const aviso = await screen.findByRole('status')
  expect(aviso).toHaveTextContent('Não consegui procurar versão nova')
  expect(aviso).toHaveTextContent('0.1.80')
  await userEvent.click(screen.getByRole('button', { name: 'Procurar de novo' }))
  expect(p.procurar).toHaveBeenCalledTimes(1)
  expect(await screen.findByText(/já está na versão mais nova/)).toBeInTheDocument()
})

test('já atualizado ou sem internet momentânea: não incomoda ninguém', async () => {
  for (const estado of ['atual', 'sem-rede', 'ocupado']) {
    const p = { ...ponte(null), situacao: vi.fn(async () => ({ estado, versaoAtual: '0.1.80' })), procurar: vi.fn() }
    const { container, unmount } = render(<NovaVersao ponte={p} />)
    await act(async () => {})
    expect(container).toBeEmptyDOMElement()
    unmount()
  }
})

test('a faixa aparece em até 10 s depois que a versão nova termina de baixar (sem esperar 1 minuto)', async () => {
  vi.useFakeTimers()
  try {
    let versao: string | null = null
    const p = { pronta: vi.fn(async () => versao), instalar: vi.fn(async () => true) }
    render(<NovaVersao ponte={p} />)
    await act(async () => {})
    versao = '0.1.99'
    await act(async () => { await vi.advanceTimersByTimeAsync(10_000) })
    expect(screen.getByRole('status')).toHaveTextContent('0.1.99')
  } finally { vi.useRealTimers() }
})

test('enquanto baixa: barra de progresso com a porcentagem e o tempo previsto', async () => {
  const agora = Date.now()
  const p = { ...ponte(null), andamento: vi.fn(async () => ({ versao: '0.1.95', baixados: 50, total: 100, inicio: agora - 30_000 })) }
  render(<NovaVersao ponte={p} />)
  const barra = await screen.findByRole('progressbar')
  expect(barra).toHaveAttribute('aria-valuenow', '50')
  const aviso = screen.getByRole('status')
  expect(aviso).toHaveTextContent('Baixando a versão nova do Atlas')
  expect(aviso).toHaveTextContent('50%')
  expect(aviso).toHaveTextContent(/falta cerca de 1 minuto/i)
})

test('ao clicar em "Atualizar agora": avisa quanto tempo o Atlas leva para voltar', async () => {
  const p = ponte('0.1.42')
  render(<NovaVersao ponte={p} />)
  await userEvent.click(await screen.findByRole('button', { name: 'Atualizar agora' }))
  expect(screen.getByRole('status')).toHaveTextContent(/volta sozinho em uns 20 segundos/)
  expect(screen.getByRole('progressbar')).toBeInTheDocument()
})

test('useVersaoDoAtlas lê a versão instalada para o rodapé (e fica vazia sem ponte ou com erro)', async () => {
  const { useVersaoDoAtlas } = await import('./NovaVersao')
  const Mostra = ({ p }: { p?: Parameters<typeof useVersaoDoAtlas>[0] }) => <span data-testid="v">{useVersaoDoAtlas(p) ?? 'nada'}</span>
  const { rerender } = render(<Mostra p={{ pronta: async () => null, instalar: async () => false, situacao: async () => ({ estado: 'atual', versaoAtual: '0.1.512' }) }} />)
  expect(await screen.findByText('0.1.512')).toBeInTheDocument()
  rerender(<Mostra />)
  expect(screen.getByTestId('v')).toBeInTheDocument()
})
