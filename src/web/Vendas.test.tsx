import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { TemaProvider } from '../tema/tema'
import { Vendas } from './Vendas'

const montar = (onComprar = vi.fn()) => {
  const r = render(<TemaProvider><Vendas onComprar={onComprar} /></TemaProvider>)
  return { onComprar, ...r }
}

test('página enxuta (Luiz, 14/12/2026): 8 blocos, sem os blocos repetidos nem textos de espaço reservado', () => {
  const { container } = montar()
  expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Sem saber programar')
  for (const t of ['Se dá para explicar, dá para construir.', 'Escolha até onde o seu sistema vai.', 'Perguntas de quem nunca programou']) {
    expect(screen.getByRole('heading', { name: t })).toBeInTheDocument()
  }
  expect(screen.getByRole('heading', { name: /Você faz 3 coisas\. O Atlas faz o resto\./ })).toBeInTheDocument()
  // Planos (28/11/2026): sem implantação.
  expect(screen.queryByText('R$ 4.800')).toBeNull()
  expect(screen.queryByText(/Implantação/)).toBeNull()
  // saíram: depoimentos (até ter de verdade), "O que você recebe", "Para quem é", "Fale como um amigo", "sobe andar por andar", apps prontos.
  expect(container.textContent).not.toMatch(/Espaço para depoimentos|espaço do seu vídeo|O que você recebe|não é para todo mundo|Curso e treinamento|app do Claude/)
  expect(container.querySelector('#pronto')).toBeNull()
  expect(container.textContent).not.toMatch(/3 estilos/)
  expect(screen.getByText(/10 jeitos prontos/)).toBeInTheDocument()
  expect(screen.getAllByAltText(/canteiro 3D/i).length).toBeGreaterThan(0)
})

test('os botões de compra chamam onComprar', async () => {
  const { onComprar } = montar()
  await userEvent.click(screen.getAllByRole('button', { name: /Quero construir o meu/ })[0])
  expect(onComprar).toHaveBeenCalled()
})

test('não usa emoji nem promete atendimento humano', () => {
  const { container } = montar()
  expect(container.textContent).not.toMatch(/\p{Extended_Pictographic}/u)
  expect(container.textContent).not.toMatch(/atendente|suporte humano|falar com (uma )?pessoa/i)
})

// Luiz (14/12/2026): os apps prontos saíram da página; o "app pronto incluso" do plano abre a explicação.
test('apps prontos: o plano anual abre a explicação (o que são, como chegam, sem preço), e fecha', async () => {
  render(<TemaProvider><Vendas onComprar={vi.fn()} /></TemaProvider>)
  await userEvent.click(screen.getByRole('button', { name: /2 apps prontos inclusos · em breve/ }))
  const d = screen.getByRole('dialog', { name: /Escolha um app que já está feito/ })
  for (const n of ['Barbearia', 'Restaurante', 'Mercearia', 'Academia']) expect(within(d).getByText(n)).toBeInTheDocument()
  expect(d.textContent).toMatch(/pronto para usar na sua empresa, ainda fora do ar\. Colocar no ar é com você/)
  expect(d.textContent).toMatch(/Inclusos no Team anual \(1 app\) e no Master anual \(2 apps\)/)
  expect(d.textContent).not.toMatch(/R\$|590/)
  await userEvent.click(within(d).getByRole('button', { name: 'Fechar' }))
  expect(screen.queryByRole('dialog')).toBeNull()
})

test('planos: Start, Team e Master; anual com 20% e o valor do ano; tabela compara; assinar manda plano e ciclo', async () => {
  const onAssinar = vi.fn()
  render(<TemaProvider><Vendas onComprar={vi.fn()} onAssinar={onAssinar} /></TemaProvider>)
  for (const n of ['Start', 'Team', 'Master']) expect(screen.getByRole('article', { name: n })).toBeInTheDocument()
  expect(screen.getByText('cobrado R$ 2.851,20 por ano')).toBeInTheDocument()
  expect(screen.getByText(/2 apps prontos inclusos · em breve/)).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Mensal' }))
  expect(screen.getByText('R$ 297')).toBeInTheDocument()
  expect(screen.queryByText(/apps? prontos? inclusos?/)).toBeNull()
  await userEvent.click(screen.getByRole('button', { name: /Assinar o Master/ }))
  expect(onAssinar).toHaveBeenCalledWith('master', 'mensal')
  const tabela = screen.getByRole('table', { name: 'Compare os planos' })
  expect(tabela).toHaveTextContent('Comandar o Atlas pelo celular')
  expect(tabela).toHaveTextContent('Até 1.000')
})

test('perto do preço: o Atlas só funciona com uma assinatura do Claude, paga à parte, e plano maior anda mais rápido', () => {
  render(<Vendas onComprar={() => {}} />)
  const aviso = screen.getByRole('note', { name: 'Assinatura do Claude' })
  expect(aviso).toHaveTextContent('O Atlas só funciona com uma assinatura do Claude')
  expect(aviso).toHaveTextContent('paga direto à Anthropic, à parte do Atlas')
  expect(aviso).toHaveTextContent('Quanto maior o plano, mais rápido a obra anda')
  expect(aviso).not.toHaveTextContent(/plano Pro|no Max/)
})

test('dúvidas fechadas: só a pergunta aparece; abrir mostra a resposta (quando vai para o ar: 8º dia da compra)', async () => {
  montar()
  const p = screen.getByText('Quando o meu sistema vai para o ar?')
  const d = p.closest('details') as HTMLDetailsElement
  expect(d.open).toBe(false)
  await userEvent.click(p)
  expect(d.open).toBe(true)
  expect(d).toHaveTextContent('Desde o primeiro dia')
  expect(d).toHaveTextContent('a partir do 8º dia da compra')
})

// Luiz (02/12/2026): cancelamento a qualquer momento, sem multa nem fidelidade; 2ª pergunta, 8 no total.
test('dúvidas: cancelar é a 2ª, o pagamento que não passa logo depois, e são 6 ao todo', () => {
  montar()
  const d = screen.getByText('Posso cancelar quando quiser?').closest('details') as HTMLElement
  expect(d).toHaveTextContent('sem multa e sem fidelidade')
  expect(d).toHaveTextContent('até o fim do período já pago')
  const todas = d.parentElement!.children
  expect(todas).toHaveLength(6)
  expect(todas[1]).toBe(d)
  expect(todas[2]).toHaveTextContent('E se o pagamento não passar?')
})

test('seção dos agentes: o mestre de obras coordena especialistas de mesa limpa, e a conta de tokens aparece com premissas', () => {
  montar()
  const sec = screen.getByRole('region', { name: 'Como o Atlas trabalha por dentro' })
  expect(within(sec).getByRole('heading', { name: 'O mestre de obras não carrega a obra inteira na cabeça.' })).toBeInTheDocument()
  const desenhos = within(sec).getAllByRole('img', { name: /Mestre de obras no centro/ }) // um para computador, outro para celular
  expect(desenhos).toHaveLength(2)
  for (const d of desenhos) for (const quem of ['Arquiteta', 'Equipe de execução', 'Inspetor de qualidade', 'Técnico de segurança', 'Eng. de desempenho', 'Despachante']) expect(d).toHaveTextContent(quem)
  expect(sec).toHaveTextContent('22 milhões')
  expect(sec).toHaveTextContent('7 milhões')
  expect(sec).toHaveTextContent('quase 70% a menos')
  expect(sec).toHaveTextContent('69% a menos') // a conta exata fica na nota, para quem quiser refazer
  expect(sec).toHaveTextContent('mesmo com as revisões de cada etapa')
  expect(within(sec).getByRole('note', { name: 'Como fizemos a conta' })).toHaveTextContent('conta simplificada')
  for (const g of ['Um método pronto, no automático', 'A sua cota do Claude rende mais']) expect(within(sec).getByText(g)).toBeInTheDocument()
})

// ---- M31: página em inglês (F00VendasEN), bandeirinhas e Windows · Mac ---------------------------------------------------
describe('página em inglês (M31)', () => {
  const montarEn = () => render(<TemaProvider><Vendas onComprar={vi.fn()} idioma="en" /></TemaProvider>)

  test('título e planos em dólar; app pronto sem preço na página', () => {
    const { container } = montarEn()
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('No coding required.')
    expect(screen.queryByText('$1,700')).toBeNull()
    expect(container.textContent).not.toMatch(/590/)
    expect(screen.getByText('billed US$ 2,851.20 a year')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'If you can explain it, you can build it.' })).toBeInTheDocument()
  })

  test('nenhum texto do português aparece na página em inglês', () => {
    const { container } = montarEn()
    // O nome da empresa (SBL Engenharia Tecnologia e Participações LTDA) é nome próprio: fica como é.
    const texto = (container.textContent ?? '').replace('SBL Engenharia Tecnologia e Participações LTDA', '')
    for (const pt of ['Quero', 'Você', 'Preço', 'Dúvidas', 'obra', 'português simples', 'Pix', 'R$']) expect(texto).not.toContain(pt)
    expect(texto).not.toMatch(/[ãõçáéíóúâêô]/)
  })

  test('bandeirinhas no topo, com o inglês marcado; Windows e Mac logo abaixo dos botões', () => {
    montarEn()
    expect(screen.getByRole('link', { name: 'English (US)' })).toHaveAttribute('aria-current', 'true')
    expect(screen.getByRole('link', { name: 'Português (Brasil)' })).toHaveAttribute('aria-current', 'false')
    const plat = screen.getByLabelText('Works on Windows, Mac')
    expect(plat).toHaveTextContent('Windows')
    expect(plat).toHaveTextContent('Mac')
    expect(screen.getByRole('img', { name: 'In English and Portuguese' })).toBeInTheDocument()
  })
})

test('português: bandeira do Brasil marcada, Windows e Mac (nada de "só Windows")', () => {
  montar()
  expect(screen.getByRole('link', { name: 'Português (Brasil)' })).toHaveAttribute('aria-current', 'true')
  expect(screen.getByLabelText('Funciona em Windows, Mac')).toBeInTheDocument()
  expect(screen.getByText('O código é seu, para sempre')).toBeInTheDocument()
})

// Luiz, 28/11/2026: Testar a ideia com o VÍDEO da própria tela do Atlas (a ideia no centro, as pessoas em volta, as conexões,
// os pontos ficando azuis e vermelhos e o gráfico embaixo) e um texto curto ao lado. Chega de texto e gráfico.
test('seção Testar a ideia: texto curto à esquerda e o vídeo da tela real tocando sozinho, mudo e em repetição', () => {
  const { container } = render(<TemaProvider><Vendas onComprar={vi.fn()} /></TemaProvider>)
  const s = container.querySelector('#testar') as HTMLElement
  expect(s.textContent).toMatch(/antes de construir/i)
  expect(s.textContent).toMatch(/pessoas simuladas/)
  expect(s.textContent).toMatch(/Até 100 pessoas no Start, 500 no Team e 1\.000 no Master/)
  expect(s.querySelectorAll('li')).toHaveLength(0)
  const v = s.querySelector('video') as HTMLVideoElement
  expect(v).toHaveAttribute('src', '/vendas/testar-ideia.mp4')
  expect(v).toHaveAttribute('poster', '/vendas/testar-ideia.jpg')
  expect(v.autoplay && v.muted && v.loop).toBe(true)
  expect(v).toHaveAttribute('playsinline')
  expect(v).toHaveAttribute('aria-label', expect.stringMatching(/pessoas simuladas/))
  expect(screen.getByRole('link', { name: 'Testar a ideia' })).toHaveAttribute('href', '#testar')
})

test('Testar a ideia em inglês', () => {
  const { container } = render(<TemaProvider><Vendas onComprar={vi.fn()} idioma="en" /></TemaProvider>)
  expect((container.querySelector('#testar') as HTMLElement).textContent).toMatch(/simulated people/)
})

// Luiz, 28/11/2026: o app pronto vem construído e pronto para usar, ainda fora do ar; colocar no ar é do cliente, com as contas dele.
test('a equipe em três frases; o detalhe fica para quem abre "Ver a equipe por dentro"', () => {
  const { container } = montar()
  const s = container.querySelector('#equipe-resumo') as HTMLElement
  expect(s.textContent).toMatch(/14 especialistas de IA/)
  const d = s.querySelector('details') as HTMLDetailsElement
  expect(d.open).toBe(false)
  expect(within(d).getByText('Ver a equipe por dentro')).toBeInTheDocument()
})

// Luiz (02/12/2026): a equipe do Atlas por modelo do Claude, com gráfico de pizza, em português e em inglês.
describe('seção da equipe por modelo', () => {
  test('português: total, os modelos com as quantidades do kit e o gráfico (sem o Haiku desde 06/12/2026)', () => {
    render(<TemaProvider><Vendas onComprar={vi.fn()} /></TemaProvider>)
    const sec = screen.getByRole('region', { name: 'A equipe do Atlas' })
    expect(within(sec).getByRole('heading', { name: '14 especialistas de IA. Cada um no modelo certo para o seu trabalho.' })).toBeInTheDocument()
    expect(sec).toHaveTextContent('2no Opus')
    expect(sec).toHaveTextContent('12no Sonnet')
    expect(sec).not.toHaveTextContent('Haiku')
    expect(sec).not.toHaveTextContent('mais leve')
    expect(sec).toHaveTextContent('Quem constrói, confere e fica de plantão usa o modelo rápido e preciso.')
    expect(sec).toHaveTextContent('Opus e Sonnet são modelos do Claude, da Anthropic.')
    expect(within(sec).getByRole('img', { name: 'Gráfico de pizza da equipe do Atlas: 2 especialistas no Opus e 12 no Sonnet, de 14.' })).toBeInTheDocument()
  })
  test('inglês', () => {
    render(<TemaProvider><Vendas onComprar={vi.fn()} idioma="en" /></TemaProvider>)
    const sec = screen.getByRole('region', { name: 'The Atlas team' })
    expect(within(sec).getByRole('heading', { name: '14 AI specialists. Each one on the right model for its job.' })).toBeInTheDocument()
    expect(within(sec).getByRole('img', { name: 'Pie chart of the Atlas team: 2 specialists on Opus and 12 on Sonnet, out of 14.' })).toBeInTheDocument()
    expect(sec).not.toHaveTextContent('Haiku')
    expect(sec).toHaveTextContent('The ones who build, check and stay on call use the fast, precise model.')
  })
})

// Luiz (02/12/2026): o anual é cobrado de uma vez e ocupa o limite do cartão; o mensal ocupa só o mês. Dito às claras, sem fidelidade.
test('planos: aviso de como o cartão é cobrado em cada ciclo', async () => {
  montar()
  const user = userEvent.setup()
  const preco = document.getElementById('preco')!
  expect(within(preco).getByText(/cobrado de uma vez no cartão e ocupa o limite do ano/)).toBeInTheDocument()
  await user.click(within(preco).getByRole('button', { name: 'Mensal' }))
  expect(within(preco).getByText(/ocupa no limite só o valor do mês/)).toBeInTheDocument()
  expect(within(preco).getByText(/Sem fidelidade/)).toBeInTheDocument()
})

// Luiz (02/12/2026): a seção "Testar a ideia" sem moldura e com o vídeo mais rápido (quem rola a página quer ver movimento).
test('testar a ideia: vídeo acelerado e sem moldura', () => {
  montar()
  const v = document.querySelector('.v-testar-video') as HTMLVideoElement
  v.dispatchEvent(new Event('loadedmetadata'))
  expect(v.playbackRate).toBe(1.75)
  expect(v.defaultPlaybackRate).toBe(1.75)
})

// Luiz (10/12/2026 10h30, vídeo): o site não mostrava onde entrar na conta.
// Luiz (13/12/2026 17h37): o "Entrar" do topo abre a mesma tela de login do rodapé (/login).
test('o topo do site tem "Entrar" que leva à mesma tela de login do rodapé', () => {
  render(<TemaProvider><Vendas onComprar={vi.fn()} /></TemaProvider>)
  expect(screen.getByRole('link', { name: 'Entrar' })).toHaveAttribute('href', '/login')
  expect(screen.getByRole('link', { name: 'Login' })).toHaveAttribute('href', '/login')
})
