import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Shell } from './Shell'
import { TemaProvider } from '../tema/tema'

test('mostra itens, marca o ativo e tem um botão só: Chamar o Claude', async () => {
  const onNavegar = vi.fn(), onFalar = vi.fn()
  render(<Shell ativo="obras" onNavegar={onNavegar} onFalar={onFalar} />)
  expect(within(screen.getByRole('navigation', { name: 'Menu principal' })).getAllByRole('link').map((l) => l.textContent?.trim())).toEqual(['Nova obra', 'Canteiro de obras', 'Obras concluídas', 'Lançamentos', 'Apps prontos'])
  expect(screen.getByRole('link', { name: 'Nova obra' })).toHaveAttribute('aria-current', 'page')
  await userEvent.click(screen.getByRole('button', { name: /Chamar o Claude/ }))
  expect(onFalar).toHaveBeenCalled()
  expect(screen.queryByRole('link', { name: /Ajuda do Atlas/ })).not.toBeInTheDocument()
  await userEvent.click(screen.getByRole('link', { name: 'Obras concluídas' }))
  expect(onNavegar).toHaveBeenCalledWith('concluidas')
})

test('telas de dentro da obra (protótipo, obra, pós-obra) acendem o Canteiro de obras no menu', () => {
  render(<Shell ativo="prototipo" onNavegar={() => {}} onFalar={() => {}} />)
  expect(screen.getByRole('link', { name: 'Canteiro de obras' })).toHaveAttribute('aria-current', 'page')
})

test('no tema claro usa o monograma de fundo claro', async () => {
  const { TemaProvider } = await import('../tema/tema')
  const { default: claro } = await import('../assets/monograma-fundo-claro.png')
  const { default: escuro } = await import('../assets/monograma-fundo-escuro.png')
  localStorage.setItem('atlas.tema', 'claro')
  const { container, unmount } = render(<TemaProvider><Shell ativo="ajuda" onNavegar={() => {}} onFalar={() => {}} /></TemaProvider>)
  expect(container.querySelector('.at-lateral__marca img')).toHaveAttribute('src', claro)
  unmount()
  localStorage.setItem('atlas.tema', 'escuro')
  const r = render(<TemaProvider><Shell ativo="obras" onNavegar={() => {}} onFalar={() => {}} /></TemaProvider>)
  expect(r.container.querySelector('.at-lateral__marca img')).toHaveAttribute('src', escuro)
  localStorage.removeItem('atlas.tema')
})

// ---- cartão da licença (contador do teste) ----------------------------------------------------------------------------------

test('sem dado de licença, ou com licença paga: a linha de sempre, sem botão de compra', () => {
  const { rerender } = render(<Shell ativo="obras" onNavegar={() => {}} onFalar={() => {}} />)
  expect(screen.getByText('Licença ativa · este computador')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Quero o Atlas' })).toBeNull()
  rerender(<Shell ativo="obras" onNavegar={() => {}} onFalar={() => {}} licenca={{ estado: 'ativa' }} onComprar={() => {}} />)
  expect(screen.getByText('Licença ativa · este computador')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Quero o Atlas' })).toBeNull()
})

test('licença paga nos 7 dias de arrependimento: mostra quando a entrega em produção libera', () => {
  const { rerender } = render(<Shell ativo="obras" onNavegar={() => {}} onFalar={() => {}} licenca={{ estado: 'ativa', entrega: 'Entrega em produção libera em 25/11' }} />)
  expect(screen.getByText('Licença ativa · este computador')).toBeInTheDocument()
  expect(screen.getByText('Entrega em produção libera em 25/11')).toBeInTheDocument()
  rerender(<Shell ativo="obras" onNavegar={() => {}} onFalar={() => {}} licenca={{ estado: 'ativa' }} />)
  expect(screen.queryByText(/Entrega em produção libera/)).toBeNull()
})

test('teste em andamento: rótulo, quanto falta, quando vence e o botão de compra', async () => {
  const onComprar = vi.fn()
  render(<Shell ativo="obras" onNavegar={() => {}} onFalar={() => {}} licenca={{ estado: 'contando', rotulo: 'TESTE GRÁTIS', titulo: 'Faltam 3 dias', sub: 'Vence em 24/11' }} onComprar={onComprar} />)
  const cartao = screen.getByRole('status', { name: 'Seu acesso ao Atlas' })
  expect(cartao).toHaveTextContent('TESTE GRÁTIS')
  expect(cartao).toHaveTextContent('Faltam 3 dias')
  expect(cartao).toHaveTextContent('Vence em 24/11')
  expect(screen.queryByText('Licença ativa · este computador')).toBeNull()
  await userEvent.click(screen.getByRole('button', { name: 'Quero o Atlas' }))
  expect(onComprar).toHaveBeenCalledTimes(1)
})

test('teste vencido: avisa que acabou e mantém o botão', () => {
  render(<Shell ativo="obras" onNavegar={() => {}} onFalar={() => {}} licenca={{ estado: 'vencida', rotulo: 'TESTE GRÁTIS', titulo: 'Seu teste acabou', sub: null }} onComprar={() => {}} />)
  expect(screen.getByRole('status', { name: 'Seu acesso ao Atlas' })).toHaveTextContent('Seu teste acabou')
  expect(screen.getByRole('button', { name: 'Quero o Atlas' })).toBeInTheDocument()
})

test('cartão do plano: mostra só o que o app leu do Claude; nunca cota ou horário inventados', () => {
  const { rerender } = render(<Shell ativo="obras" onNavegar={() => {}} onFalar={() => {}} plano={{ valor: 'Ultra', sub: 'Conectado neste computador' }} />)
  expect(screen.getByText('Ultra')).toBeInTheDocument()
  expect(screen.getByText('Conectado neste computador')).toBeInTheDocument()
  expect(screen.queryByText(/64% da cota|Renova hoje/)).toBeNull()
  rerender(<Shell ativo="obras" onNavegar={() => {}} onFalar={() => {}} />)
  expect(screen.queryByText('Plano Claude')).toBeNull()
  expect(screen.queryByText(/64% da cota|Renova hoje/)).toBeNull()
})

test('Claude não conectado: o cartão do plano leva a conectar o Claude', async () => {
  const conectar = vi.fn()
  render(<TemaProvider><Shell ativo="obras" onNavegar={() => {}} onFalar={() => {}} plano={{ valor: 'Não conectado', sub: 'Conecte o Claude para construir' }} onConectarClaude={conectar}><p>x</p></Shell></TemaProvider>)
  await userEvent.click(screen.getByRole('button', { name: 'Conectar o Claude' }))
  expect(conectar).toHaveBeenCalled()
})

test('a faixa do topo (ex.: nova versão) vem antes do conteúdo da tela', () => {
  const { container } = render(<Shell ativo="obras" onNavegar={() => {}} onFalar={() => {}} topo={<p>faixa</p>}><h1>tela</h1></Shell>)
  const main = container.querySelector('main.at-conteudo')!
  expect(main.firstElementChild).toHaveTextContent('faixa')
})

// Cada teste começa como o Atlas recém-aberto: menu recolhido.
beforeEach(() => { localStorage.removeItem('atlas:menu:aberto'); sessionStorage.removeItem('atlas:menu:aberto') })

// Luiz, 24/11/2026: "colocar ícones para esses menus e tornar esse menu lateral colapsável ... por default, ele deveria vir colapsado".
describe('menu recolhível', () => {
  beforeEach(() => { localStorage.removeItem('atlas:menu:aberto'); sessionStorage.removeItem('atlas:menu:aberto') })

  test('vem recolhido: só ícones, com o nome no aviso do mouse; o botão abre e a escolha fica guardada', async () => {
    const { container, unmount } = render(<Shell ativo="obras" onNavegar={() => {}} onFalar={() => {}} />)
    const lateral = container.querySelector('.at-lateral')!
    expect(lateral).toHaveClass('at-lateral--recolhida')
    expect(container.querySelectorAll('.at-item svg')).toHaveLength(5)
    expect(screen.getByRole('link', { name: 'Apps prontos' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Canteiro de obras' })).toHaveAttribute('title', 'Canteiro de obras')
    await userEvent.click(screen.getByRole('button', { name: 'Abrir o menu' }))
    expect(lateral).not.toHaveClass('at-lateral--recolhida')
    expect(screen.getByRole('button', { name: 'Recolher o menu' })).toHaveAttribute('aria-expanded', 'true')
    unmount()
    const r = render(<Shell ativo="obras" onNavegar={() => {}} onFalar={() => {}} />)
    expect(r.container.querySelector('.at-lateral')).not.toHaveClass('at-lateral--recolhida')
  })

  // Luiz (17/12/2026 15h15): "o menu lateral colapsado por default". Aberto uma vez, ele ficava aberto para sempre; agora a escolha
  // vale só enquanto o Atlas está aberto. Toda vez que o Atlas abre, o menu vem recolhido.
  test('ao abrir o Atlas de novo, o menu volta recolhido (mesmo que da última vez ficou aberto)', () => {
    localStorage.setItem('atlas:menu:aberto', '1')
    const { container } = render(<Shell ativo="obras" onNavegar={() => {}} onFalar={() => {}} />)
    expect(container.querySelector('.at-lateral')).toHaveClass('at-lateral--recolhida')
  })

  test('recolhido, o prazo da cortesia continua à vista (só o número de dias)', () => {
    const { container } = render(<Shell ativo="obras" onNavegar={() => {}} onFalar={() => {}} licenca={{ estado: 'contando', rotulo: 'CORTESIA', titulo: 'Faltam 5 dias', sub: 'Vence em 28/11' }} />)
    expect(container.querySelector('.at-teste__curto')).toHaveTextContent('5d')
  })
})

// Luiz, 28/11/2026: trocar o e-mail do Atlas neste computador (ex.: sair da cortesia de teste e entrar com a conta de verdade).
test('licença: "Usar outro e-mail" pede confirmação antes de sair da conta neste computador', async () => {
  const trocar = vi.fn()
  render(<Shell ativo="obras" onNavegar={() => {}} onFalar={() => {}} licenca={{ estado: 'ativa' }} onTrocarConta={trocar} />)
  await userEvent.click(screen.getByRole('button', { name: 'Abrir o menu' }))
  await userEvent.click(screen.getByRole('button', { name: 'Usar outro e-mail' }))
  expect(trocar).not.toHaveBeenCalled()
  expect(screen.getByText(/obras continuam na pasta/)).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Não' }))
  expect(screen.queryByText(/obras continuam na pasta/)).not.toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Usar outro e-mail' }))
  await userEvent.click(screen.getByRole('button', { name: 'Sim, trocar' }))
  expect(trocar).toHaveBeenCalled()
})

// Luiz, 28/11/2026: na cortesia o botão não aparecia (o menu mostra o cartão do prazo, não o da licença).
test('cortesia: o cartão do prazo também tem "Usar outro e-mail", com confirmação', async () => {
  const trocar = vi.fn()
  render(<Shell ativo="obras" onNavegar={() => {}} onFalar={() => {}} licenca={{ estado: 'contando', rotulo: 'CORTESIA', titulo: 'Faltam 8 dias', sub: 'Vence em 05/12' }} onComprar={() => {}} onTrocarConta={trocar} />)
  await userEvent.click(screen.getByRole('button', { name: 'Abrir o menu' }))
  await userEvent.click(screen.getByRole('button', { name: 'Usar outro e-mail' }))
  await userEvent.click(screen.getByRole('button', { name: 'Sim, trocar' }))
  expect(trocar).toHaveBeenCalled()
})

// Luiz, 28/11/2026: a confirmação dentro do menu ficava espremida e cortada embaixo. Agora é uma janela no meio da tela.
test('trocar e-mail: a confirmação abre como janela no meio da tela (fora do menu) e fecha com Esc', async () => {
  render(<Shell ativo="obras" onNavegar={() => {}} onFalar={() => {}} licenca={{ estado: 'contando', rotulo: 'CORTESIA', titulo: 'Faltam 8 dias', sub: null }} onTrocarConta={() => {}} />)
  await userEvent.click(screen.getByRole('button', { name: 'Usar outro e-mail' }))
  const janela = screen.getByRole('dialog', { name: 'Entrar com outro e-mail?' })
  expect(janela.closest('aside')).toBeNull()
  await userEvent.keyboard('{Escape}')
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})

// Luiz (29/11/2026): o botão de ajuda tinha o mesmo microfone das telas e confundia. Agora é um atendente com fone (pedido de
// ajuda); o microfone fica só onde se fala.
// Luiz, 09/12/2026 (opção A): o botão mostra que é o próprio Claude, que vê a obra inteira e resolve (não um "atendente").
test('o botão "Chamar o Claude" usa o ícone do Claude (brilho) e diz o que ele faz', () => {
  render(<Shell ativo="obras" onNavegar={() => {}} onFalar={() => {}} />)
  const b = screen.getByRole('button', { name: /Chamar o Claude/ })
  expect(b.querySelector('svg')).toHaveAttribute('data-icone', 'brilho')
  expect(b).toHaveTextContent('vê a obra inteira e resolve')
})

test('cartão do plano sem seletor de modelo (Luiz, 02/12/2026: o modelo é fixo, cada agente tem o seu)', () => {
  render(<Shell ativo="obras" onNavegar={() => {}} onFalar={() => {}} plano={{ valor: 'Max', sub: 'Conectado neste computador' }} />)
  expect(screen.queryByRole('combobox', { name: /modelo/i })).toBeNull()
  expect(screen.queryByText(/^Modelo$/i)).toBeNull()
})

// Eduardo/Luiz (03/12/2026): trocar a conta do Claude no mesmo Atlas. Qualquer conta do Claude serve; o Atlas não confere de quem é.
test('Plano Claude: mostra a conta ligada e "Trocar de conta" pede confirmação antes de abrir o login do Claude', async () => {
  const trocar = vi.fn()
  render(<Shell ativo="obras" onNavegar={() => {}} onFalar={() => {}} plano={{ valor: 'Pro', sub: 'Conectado neste computador', conta: 'ana@empresa.com' }} onTrocarClaude={trocar} />)
  expect(screen.getByText('ana@empresa.com')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Trocar de conta do Claude' }))
  const d = screen.getByRole('dialog', { name: 'Trocar de conta do Claude?' })
  expect(d).toHaveTextContent('Entre na conta que você quer usar e toque em Autorizar')
  expect(d).toHaveTextContent('As obras continuam')
  await userEvent.click(screen.getByRole('button', { name: 'Não' }))
  expect(trocar).not.toHaveBeenCalled()
  await userEvent.click(screen.getByRole('button', { name: 'Trocar de conta do Claude' }))
  await userEvent.click(screen.getByRole('button', { name: 'Abrir o Claude' }))
  expect(trocar).toHaveBeenCalledTimes(1)
  expect(screen.queryByRole('dialog')).toBeNull()
})

test('Plano Claude: sem Claude conectado não há "Trocar de conta" (o botão é Conectar o Claude)', () => {
  render(<Shell ativo="obras" onNavegar={() => {}} onFalar={() => {}} plano={{ valor: 'Não conectado', sub: 'Conecte o Claude para construir' }} onTrocarClaude={() => {}} onConectarClaude={() => {}} />)
  expect(screen.queryByRole('button', { name: 'Trocar de conta do Claude' })).toBeNull()
})

// Luiz, 08/12/2026: subir e descer de plano também pelo computador.
test('licença paga: atalho "Plano e computadores" abre a Minha conta (trocar de plano, pagamentos)', () => {
  render(<Shell ativo="obras" onNavegar={() => {}} onFalar={() => {}} licenca={{ estado: 'ativa' }} />)
  const a = screen.getByRole('link', { name: 'Plano e computadores' })
  expect(a).toHaveAttribute('href', 'https://atlas-ia.app.br/conta')
  expect(a).toHaveAttribute('target', '_blank')
})

test('mostra a versão do Atlas no rodapé, canto direito (e nada quando não sabe)', () => {
  const { unmount } = render(<Shell ativo="obras" onNavegar={() => {}} onFalar={() => {}} versao="0.1.512" />)
  expect(screen.getByText('Atlas 0.1.512')).toHaveClass('at-versao')
  unmount()
  render(<Shell ativo="obras" onNavegar={() => {}} onFalar={() => {}} />)
  expect(document.querySelector('.at-versao')).toBeNull()
})
