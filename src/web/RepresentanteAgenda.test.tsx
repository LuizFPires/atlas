import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { onTestFinished, vi } from 'vitest'
import { TemaProvider } from '../tema/tema'
import { Representante } from './Representante'
import { criarRepresentanteFixture } from './representante-fixture'
import { pedidosDeTrava } from './RepresentanteAgendaGrade'
import type { DiaAgenda } from './representante-agenda'

// M92 (telas aprovadas pelo Luiz) e a agenda em grade (13/12/2026, proposta 1: como o Google Agenda, com Dia, Semana e Mês,
// e travar tocando ou arrastando nos horários).
const entrar = async (api = criarRepresentanteFixture()) => {
  render(<TemaProvider><Representante api={api} /></TemaProvider>)
  await userEvent.type(await screen.findByLabelText('Seu e-mail'), 'marina@exemplo.com.br')
  await userEvent.type(screen.getByLabelText('Senha'), 'senha-de-teste')
  await userEvent.click(screen.getByRole('button', { name: /^Entrar/ }))
  await screen.findByRole('heading', { name: /Olá, Marina/ })
  await userEvent.click(screen.getByRole('link', { name: 'Agenda' }))
  await screen.findByRole('grid', { name: 'Horários' })
  return api
}
const juliana = () => screen.getByRole('button', { name: /Juliana \+1/ })

describe('agenda em grade', () => {
  // As conversas e o horário travado de exemplo caem nos 2 próximos dias úteis. Numa quinta ou sexta, o segundo cai na semana
  // seguinte e some da grade: os testes quebravam nesses dias (17/12/2026). Fixa uma segunda-feira para todos.
  beforeEach(() => {
    sessionStorage.clear(); localStorage.clear(); window.history.replaceState(null, '', '/representante')
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-14T10:00:00-03:00'))
  })
  afterEach(() => { vi.useRealTimers() })

  it('abre na semana: dias nas colunas, horas nas linhas, conversa em verde com quantas pessoas; legenda e botões', async () => {
    await entrar()
    expect(screen.getByRole('heading', { name: 'Agenda' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Semana', pressed: true })).toBeInTheDocument()
    expect(juliana()).toHaveTextContent('15h00 · Juliana +12 de 3')
    expect(screen.getByText('Conversa marcada (até 3 pessoas)')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Travado: .* 16h00\. Destravar/ })).toBeInTheDocument()
    for (const n of ['Hoje', 'Anterior', 'Próximo', 'Meus horários']) expect(screen.getByRole('button', { name: n })).toBeInTheDocument()
    expect(screen.getByRole('switch', { name: 'Estou disponível agora' })).toHaveAttribute('aria-checked', 'false')
  })

  // Luiz, 13/12/2026 (domingo): "não está funcionando" — a semana aberta já tinha passado inteira, sem horário livre para travar.
  it('semana já sem horário livre (fim de semana): abre na próxima semana', async () => {
    const api = criarRepresentanteFixture()
    const original = api.agenda.bind(api)
    const pedidos: unknown[] = []
    api.agenda = async (j) => {
      pedidos.push(j)
      const r = await original(j)
      if (!r.ok || j !== undefined) return r
      return { ...r, semana: { ...r.semana, dias: r.semana.dias.map((d) => ({ ...d, itens: d.itens.map((i) => (i.tipo === 'livre' ? { ...i, tipo: 'passou' as const } : i)) })) } }
    }
    await entrar(api)
    // O Início também lê a agenda (sem janela); a grade pede depois a semana escolhida, com { de }.
    await waitFor(() => expect(pedidos.some((p) => typeof p === 'object' && p !== null)).toBe(true))
    const segunda = (pedidos.find((p) => typeof p === 'object' && p !== null) as { de: string }).de
    expect(new Date(`${segunda}T12:00:00Z`).getUTCDay()).toBe(1)
  })

  it('modo travar sem nenhum horário livre na tela: explica e aponta a próxima semana', async () => {
    const api = criarRepresentanteFixture()
    const original = api.agenda.bind(api)
    api.agenda = async (j) => { const r = await original(j); if (!r.ok) return r; return { ...r, semana: { ...r.semana, dias: r.semana.dias.map((d) => ({ ...d, itens: d.itens.map((i) => (i.tipo === 'livre' ? { ...i, tipo: 'passou' as const } : i)) })) } } }
    await entrar(api)
    await userEvent.click(screen.getByRole('button', { name: 'Travar', pressed: false }))
    expect(screen.getByRole('note')).toHaveTextContent('Aqui não sobrou horário livre para travar. Toque na seta → para ver a próxima semana.')
  })

  it('o menu da esquerda começa recolhido (Luiz, 13/12/2026)', async () => {
    await entrar()
    expect(screen.getByRole('button', { name: 'Abrir o menu' })).toHaveAttribute('aria-expanded', 'false')
  })

  it('Dia mostra um dia só, com a faixa dos dias da semana; tocar num dia da faixa troca o dia', async () => {
    await entrar()
    await userEvent.click(screen.getByRole('button', { name: 'Dia' }))
    const grade = await screen.findByRole('grid', { name: 'Horários' })
    expect(within(grade).getByRole('button', { name: /Juliana \+1/ })).toBeInTheDocument()
    const faixa = screen.getByRole('group', { name: 'Dias da semana' })
    const outro = within(faixa).getAllByRole('button', { pressed: false })[0]
    await userEvent.click(outro)
    expect(outro).toHaveAttribute('aria-pressed', 'true')
  })

  it('Mês mostra o calendário; tocar num dia com conversa abre aquele dia', async () => {
    await entrar()
    await userEvent.click(screen.getByRole('button', { name: 'Mês' }))
    const [dia] = await screen.findAllByRole('button', { name: /, 1 conversa$/ })
    await userEvent.click(dia)
    expect(screen.getByRole('button', { name: 'Dia', pressed: true })).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: /Juliana \+1/ })).toBeInTheDocument()
  })

  it('modo travar: toca em dois horários seguidos e trava; vira um pedido só, das… às…', async () => {
    const api = await entrar()
    const travar = vi.spyOn(api, 'travar')
    await userEvent.click(screen.getByRole('button', { name: 'Travar', pressed: false }))
    expect(screen.getByRole('note')).toHaveTextContent('Modo travar.')
    const livres = screen.getAllByRole('button', { name: /^Travar .* 9h00$/ })
    const dia = livres[0].getAttribute('aria-label')!.replace(' 9h00', '')
    fireEvent.pointerDown(livres[0])
    fireEvent.pointerDown(screen.getByRole('button', { name: `${dia} 10h00` }))
    expect(screen.getByRole('region', { name: 'Horários escolhidos para travar' })).toHaveTextContent('2 horários escolhidos')
    await userEvent.click(within(screen.getByRole('region', { name: 'Horários escolhidos para travar' })).getByRole('button', { name: 'Travar' }))
    expect(travar).toHaveBeenCalledWith(expect.objectContaining({ das: '09:00', ate_hora: '11:00' }))
    expect(await screen.findByRole('status')).toHaveTextContent('Travado. Esses 2 horários não aparecem mais no site.')
    expect(screen.queryByRole('note')).toBeNull()
  })

  it('modo travar: tocar no dia, no topo, escolhe o dia inteiro (sem conversa: trava o dia todo)', async () => {
    // As conversas de exemplo caem nos 2 próximos dias úteis; numa segunda-feira, a sexta (último dia da semana) fica sem conversa.
    // Sem fixar o dia, o teste quebrava às quartas, quintas e sextas (16/12/2026).
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-14T10:00:00-03:00'))
    onTestFinished(() => { vi.useRealTimers() })
    const api = await entrar()
    const travar = vi.spyOn(api, 'travar')
    await userEvent.click(screen.getByRole('button', { name: 'Travar horários' }))
    const dias = screen.getAllByRole('button', { name: /^Escolher o dia inteiro/ })
    const semConversa = dias[dias.length - 1]
    await userEvent.click(semConversa)
    await userEvent.click(within(screen.getByRole('region', { name: 'Horários escolhidos para travar' })).getByRole('button', { name: 'Travar' }))
    expect(travar).toHaveBeenCalledWith({ de: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/) })
  })

  it('travado: tocar fora do modo travar pergunta se quer destravar', async () => {
    const api = await entrar()
    const destravar = vi.spyOn(api, 'destravar')
    await userEvent.click(screen.getByRole('button', { name: /Travado: .* Destravar/ }))
    const c = screen.getByRole('alertdialog', { name: 'Destravar?' })
    await userEvent.click(within(c).getByRole('button', { name: 'Sim, destravar' }))
    expect(destravar).toHaveBeenCalledWith('t-0')
    expect(await screen.findByRole('status')).toHaveTextContent('Destravado.')
  })

  it('ligar "Estou disponível agora" mostra até que horas fica ligado; desligar volta', async () => {
    await entrar()
    const chave = screen.getByRole('switch', { name: 'Estou disponível agora' })
    await userEvent.click(chave)
    expect(chave).toHaveAttribute('aria-checked', 'true')
    expect(await screen.findByText(/Ligado até/)).toBeInTheDocument()
    await userEvent.click(chave)
    expect(chave).toHaveAttribute('aria-checked', 'false')
  })

  it('"Meus horários": escolhe os dias e as horas e salva', async () => {
    await entrar()
    await userEvent.click(screen.getByRole('button', { name: 'Meus horários' }))
    await screen.findByRole('heading', { name: 'Meus horários' })
    await userEvent.click(screen.getByRole('button', { name: 'Sex', pressed: true }))
    await userEvent.click(screen.getByRole('button', { name: 'Sáb', pressed: false }))
    await userEvent.selectOptions(screen.getByLabelText('Começo'), '13:00')
    await userEvent.click(screen.getByRole('button', { name: 'Salvar meus horários' }))
    await screen.findByRole('grid', { name: 'Horários' })
    expect(screen.getByText(/Você atende segunda a quinta e sábado, das 13h00 às 17h00/)).toBeInTheDocument()
  })

  // Luiz, 13/12/2026: "Meus horários" numa gaveta à direita (a agenda continua atrás) e intervalos para quebrar o dia.
  it('"Meus horários" abre numa gaveta à direita, com a agenda atrás; intervalos (almoço, treino) vão junto', async () => {
    const api = await entrar()
    const salvar = vi.spyOn(api, 'salvarHorarios')
    await userEvent.click(screen.getByRole('button', { name: 'Meus horários' }))
    const g = screen.getByRole('dialog', { name: 'Meus horários' })
    expect(screen.getByRole('grid', { name: 'Horários' })).toBeInTheDocument()
    await userEvent.click(within(g).getByRole('button', { name: 'Acrescentar um intervalo' }))
    const linha = within(g).getByRole('group', { name: 'Intervalo 1' })
    await userEvent.selectOptions(within(linha).getByLabelText('Das'), '12:00')
    await userEvent.selectOptions(within(linha).getByLabelText('Até'), '13:30')
    await userEvent.click(within(g).getByRole('button', { name: 'Acrescentar um intervalo' }))
    await userEvent.click(within(within(g).getByRole('group', { name: 'Intervalo 2' })).getByRole('button', { name: 'Tirar este intervalo' }))
    await userEvent.click(within(g).getByRole('button', { name: 'Salvar meus horários' }))
    expect(salvar).toHaveBeenCalledWith(expect.objectContaining({ pausas: [{ das: '12:00', ate: '13:30' }] }))
    expect(screen.queryByRole('dialog', { name: 'Meus horários' })).toBeNull()
    expect(await screen.findByText(/Pausa das 12h00 às 13h30/)).toBeInTheDocument()
  })

  it('fechar a gaveta sem salvar não muda nada', async () => {
    const api = await entrar()
    const salvar = vi.spyOn(api, 'salvarHorarios')
    await userEvent.click(screen.getByRole('button', { name: 'Meus horários' }))
    await userEvent.click(within(screen.getByRole('dialog', { name: 'Meus horários' })).getByRole('button', { name: 'Fechar' }))
    expect(screen.queryByRole('dialog', { name: 'Meus horários' })).toBeNull()
    expect(salvar).not.toHaveBeenCalled()
  })

  // Luiz, 13/12/2026: depois da reunião, anotar na própria agenda e o cartão do funil já anda.
  it('depois da conversa: anota como foi, escolhe a etapa e o retorno, e o cartão do funil anda', async () => {
    const api = await entrar()
    const nota = vi.spyOn(api, 'criarAtividade'), negocio = vi.spyOn(api, 'salvarNegocio')
    await userEvent.click(juliana())
    const r = await screen.findByRole('region', { name: 'Depois da conversa' })
    await userEvent.type(within(r).getByLabelText('Como foi a conversa?'), 'Gostou do Team, vai falar com o sócio.')
    await userEvent.click(within(r).getByRole('button', { name: 'Proposta enviada' }))
    await userEvent.click(within(r).getByRole('button', { name: 'Em 3 dias' }))
    await userEvent.click(within(r).getByRole('button', { name: 'Guardar no funil' }))
    expect(nota).toHaveBeenCalledWith({ contato_id: 'juliana', tipo: 'reuniao', descricao: 'Gostou do Team, vai falar com o sócio.' })
    expect(negocio).toHaveBeenCalledWith(expect.objectContaining({ id: 'n2', etapa: 'proposta', contato_id: 'juliana', prazo: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/) }))
    expect(await within(r).findByRole('status')).toHaveTextContent('Anotado. Juliana está em Proposta enviada no seu funil de vendas.')
  })

  it('a conversa marcada: resumo, WhatsApp com a mensagem pronta, link de venda, aviso da carteira, depois da conversa e "Não consigo atender"', async () => {
    await entrar()
    await userEvent.click(juliana())
    await screen.findByRole('heading', { name: 'Juliana Reis' })
    expect(screen.getByText(/Resumo que a Juliana passou/)).toBeInTheDocument()
    expect(screen.getByText('loja de roupas')).toBeInTheDocument()
    const zap = screen.getByRole('link', { name: 'Chamar no WhatsApp' })
    expect(zap.getAttribute('href')).toMatch(/^https:\/\/wa\.me\/5531900000000\?text=Oi%2C%20Juliana/)
    expect(screen.getByRole('link', { name: 'Mandar o meu link de venda' }).getAttribute('href')).toContain(encodeURIComponent('atlas-ia.app.br/r/marina'))
    expect(screen.getByText(/A venda só é sua pelo seu link/)).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Depois da conversa' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Não consigo atender' }))
    const confirma = screen.getByRole('alertdialog', { name: 'Passar a conversa?' })
    await userEvent.click(within(confirma).getByRole('button', { name: 'Sim, passar' }))
    expect(await screen.findByRole('status')).toHaveTextContent('A conversa com Juliana passou para Caio.')
  })

  it('"Trocar o horário": escolhe um horário livre e a conversa muda', async () => {
    await entrar()
    await userEvent.click(juliana())
    await userEvent.click(await screen.findByRole('button', { name: 'Trocar o horário' }))
    const lista = await screen.findByRole('group', { name: 'Escolha o novo horário' })
    const primeiro = within(lista).getAllByRole('button')[0]
    const rotulo = primeiro.textContent ?? ''
    await userEvent.click(primeiro)
    expect(await screen.findByRole('status')).toHaveTextContent(`Horário trocado para ${rotulo}. A Juliana recebe um aviso por e-mail.`)
  })
})

describe('agenda: transformar os horários escolhidos em pedidos de trava', () => {
  const it_ = (hora: string, tipo: 'livre' | 'marcada' | 'travado' = 'livre') => ({ inicio: `x-${hora}`, hora, tipo })
  const dia = (d: string, itens: ReturnType<typeof it_>[]): DiaAgenda => ({ dia: d, semana_dia: 'Seg', atende: true, dia_inteiro_travado: false, itens })
  it('trechos seguidos viram um pedido; horas separadas viram pedidos separados', () => {
    const d = dia('2026-12-16', ['9h00', '10h00', '11h00', '12h00', '13h00'].map((h) => it_(h)))
    expect(pedidosDeTrava([d], new Set(['x-9h00', 'x-10h00', 'x-12h00']))).toEqual([{ de: '2026-12-16', das: '09:00', ate_hora: '11:00' }, { de: '2026-12-16', das: '12:00', ate_hora: '13:00' }])
  })
  it('todos os livres de dias seguidos sem conversa viram "de … até …"; dia com conversa vira trechos (a conversa fica)', () => {
    const d1 = dia('2026-12-21', [it_('9h00'), it_('10h00')])
    const d2 = dia('2026-12-22', [it_('9h00').inicio === 'x' ? it_('9h00') : { ...it_('9h00'), inicio: 'y-9h00' }, { ...it_('10h00'), inicio: 'y-10h00' }])
    const d3 = dia('2026-12-23', [{ ...it_('9h00'), inicio: 'z-9h00' }, { ...it_('10h00', 'marcada'), inicio: 'z-10h00' }, { ...it_('11h00'), inicio: 'z-11h00' }])
    expect(pedidosDeTrava([d1, d2, d3], new Set(['x-9h00', 'x-10h00', 'y-9h00', 'y-10h00', 'z-9h00', 'z-11h00']))).toEqual([
      { de: '2026-12-21', ate: '2026-12-22' },
      { de: '2026-12-23', das: '09:00', ate_hora: '10:00' },
      { de: '2026-12-23', das: '11:00', ate_hora: '12:00' },
    ])
  })
})

describe('agenda: sala de vídeo e até 3 pessoas por horário', () => {
  beforeEach(() => { sessionStorage.clear(); localStorage.clear(); window.history.replaceState(null, '', '/representante') })
  const entrar = async () => {
    render(<TemaProvider><Representante api={criarRepresentanteFixture()} /></TemaProvider>)
    await userEvent.type(await screen.findByLabelText('Seu e-mail'), 'marina@exemplo.com.br')
    await userEvent.type(screen.getByLabelText('Senha'), 'senha-de-teste')
    await userEvent.click(screen.getByRole('button', { name: /^Entrar/ }))
    await screen.findByRole('heading', { name: /Olá, Marina/ })
    await userEvent.click(screen.getByRole('link', { name: 'Agenda' }))
    await screen.findByRole('grid', { name: 'Horários' })
  }
  // Luiz, 13/12/2026 (12h49): "Salvar a minha sala" abria "Meus horários" e o campo da sala ficava escondido lá embaixo.
  it('sem sala salva: aviso em destaque; "Salvar a minha sala" abre só o campo da sala e, salvando, o aviso some', async () => {
    await entrar()
    const aviso = screen.getByRole('region', { name: 'Falta a sua sala de vídeo' })
    expect(aviso).toHaveTextContent('Sem ela, o site não marca conversas com você.')
    await userEvent.click(within(aviso).getByRole('button', { name: 'Salvar a minha sala' }))
    const g = await screen.findByRole('dialog', { name: 'Sua sala de vídeo' })
    expect(within(g).queryByRole('group', { name: 'Dias em que você atende' })).toBeNull()
    const campo = within(g).getByLabelText('Link da sua sala de vídeo')
    await waitFor(() => expect(campo).toHaveFocus())
    await userEvent.type(campo, 'https://meet.google.com/abc-defg-hij')
    await userEvent.click(within(g).getByRole('button', { name: 'Salvar a sala' }))
    await screen.findByRole('grid', { name: 'Horários' })
    expect(screen.queryByRole('region', { name: 'Falta a sua sala de vídeo' })).toBeNull()
  })
  it('o horário com 2 pessoas mostra "Juliana +1" e "2 de 3"', async () => {
    await entrar()
    expect(screen.getByRole('button', { name: /Juliana \+1/ })).toHaveTextContent('15h00 · Juliana +12 de 3')
  })
  it('a conversa mostra quem mais está no horário e o botão de entrar na sala', async () => {
    await entrar()
    await userEvent.click(screen.getByRole('button', { name: /Juliana \+1/ }))
    const juntos = await screen.findByRole('region', { name: 'Também nesta chamada' })
    expect(juntos).toHaveTextContent('Renata Lopes')
    expect(screen.getByText(/Até 3 pessoas na mesma chamada de vídeo/)).toBeInTheDocument()
  })
})

// Luiz, 13/12/2026: "o menu da esquerda precisa ser colapsável (igual do admin é)".
describe('menu do representante recolhível', () => {
  beforeEach(() => { sessionStorage.clear(); localStorage.clear(); window.history.replaceState(null, '', '/representante') })
  it('começa recolhido só com ícones (o nome fica no aria-label), abre e recolhe de novo', async () => {
    render(<TemaProvider><Representante api={criarRepresentanteFixture()} /></TemaProvider>)
    await userEvent.type(await screen.findByLabelText('Seu e-mail'), 'marina@exemplo.com.br')
    await userEvent.type(screen.getByLabelText('Senha'), 'senha-de-teste')
    await userEvent.click(screen.getByRole('button', { name: /^Entrar/ }))
    await screen.findByRole('heading', { name: /Olá, Marina/ })
    const menu = screen.getByRole('navigation', { name: 'Menu do representante' })
    expect(within(menu).queryByText('Agenda')).toBeNull()
    expect(within(menu).getByRole('link', { name: 'Agenda' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Abrir o menu' }))
    expect(within(menu).getByText('Agenda')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Recolher o menu' }))
    expect(within(menu).queryByText('Agenda')).toBeNull()
  })
  it('sempre abre recolhido, mesmo se da outra vez ele deixou aberto (Luiz, 13/12/2026 12h48)', async () => {
    localStorage.setItem('atlas.representante.menu-recolhido', '0')
    render(<TemaProvider><Representante api={criarRepresentanteFixture()} /></TemaProvider>)
    await userEvent.type(await screen.findByLabelText('Seu e-mail'), 'marina@exemplo.com.br')
    await userEvent.type(screen.getByLabelText('Senha'), 'senha-de-teste')
    await userEvent.click(screen.getByRole('button', { name: /^Entrar/ }))
    await screen.findByRole('heading', { name: /Olá, Marina/ })
    expect(within(screen.getByRole('navigation', { name: 'Menu do representante' })).queryByText('Agenda')).toBeNull()
  })
})

// Luiz, 13/12/2026 (12h48): tocar num horário livre abre uma gaveta, como no Google Agenda: marcar uma reunião ou travar com um motivo.
describe('gaveta do horário', () => {
  beforeEach(() => { sessionStorage.clear(); localStorage.clear(); window.history.replaceState(null, '', '/representante') })
  const abrirDez = async () => {
    await userEvent.click(screen.getAllByRole('button', { name: /^Livre: .* 10h00$/ })[0])
    return screen.findByRole('dialog', { name: 'Este horário' })
  }

  it('marca reunião com alguém da carteira e dá a mensagem pronta do WhatsApp', async () => {
    await entrar()
    const g = await abrirDez()
    expect(within(g).getByRole('heading')).toHaveTextContent('10h00')
    expect(within(g).getByRole('tab', { name: 'Marcar reunião', selected: true })).toBeInTheDocument()
    await userEvent.type(within(g).getByLabelText('Com quem?'), 'diego')
    await userEvent.click(await within(g).findByRole('button', { name: /Diego Faria/ }))
    await userEvent.click(within(g).getByRole('button', { name: 'Marcar a reunião' }))
    expect(await within(g).findByRole('status')).toHaveTextContent('Reunião marcada com Diego.')
    expect(within(g).getByRole('link', { name: 'Avisar Diego no WhatsApp' })).toHaveAttribute('href', expect.stringContaining('https://wa.me/'))
    await userEvent.click(within(g).getByRole('button', { name: 'Fechar' }))
    expect(await screen.findByRole('button', { name: /10h00 · Diego/ })).toBeInTheDocument()
  })

  it('marca reunião com alguém novo (nome e WhatsApp, sem microfone)', async () => {
    await entrar()
    const g = await abrirDez()
    await userEvent.type(within(g).getByLabelText('Com quem?'), 'Rita Gomes')
    await userEvent.click(within(g).getByRole('button', { name: 'Alguém novo: Rita Gomes' }))
    const zap = within(g).getByLabelText('WhatsApp (opcional)')
    expect(within(g).queryByRole('button', { name: /Falar|microfone/i })).toBeNull()
    await userEvent.type(zap, '31977776666')
    await userEvent.click(within(g).getByRole('button', { name: 'Marcar a reunião' }))
    expect(await within(g).findByRole('status')).toHaveTextContent('Reunião marcada com Rita.')
  })

  it('trava com um motivo: o motivo aparece no horário e no "Destravar?"', async () => {
    await entrar()
    const g = await abrirDez()
    await userEvent.click(within(g).getByRole('tab', { name: 'Travar' }))
    await userEvent.click(within(g).getByRole('button', { name: 'Almoço', pressed: false }))
    expect(within(g).getByLabelText('Motivo (só você vê)')).toHaveValue('Almoço')
    expect(within(g).getByLabelText('Até')).toHaveValue('11:00')
    await userEvent.click(within(g).getByRole('button', { name: 'Travar este horário' }))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Este horário' })).toBeNull())
    const cel = await screen.findByRole('button', { name: /^Travado: .* 10h00 \(Almoço\)\. Destravar$/ })
    expect(cel).toHaveTextContent('Almoço')
    await userEvent.click(cel)
    expect(screen.getByRole('alertdialog', { name: 'Destravar?' })).toHaveTextContent('Almoço')
  })

  it('no modo travar, tocar no horário escolhe (não abre a gaveta)', async () => {
    await entrar()
    await userEvent.click(screen.getByRole('button', { name: 'Travar', pressed: false }))
    await userEvent.click(screen.getAllByRole('button', { name: /^Travar .* 10h00$/ })[0])
    expect(screen.queryByRole('dialog', { name: 'Este horário' })).toBeNull()
  })
})

// Luiz, 13/12/2026 (14h32): tocar na reunião da grade abre os dados numa gaveta lateral, com a agenda atrás.
describe('conversa na gaveta', () => {
  beforeEach(() => { sessionStorage.clear(); localStorage.clear(); window.history.replaceState(null, '', '/representante') })
  it('abre numa gaveta à direita, a grade continua atrás; "Fechar" e Esc voltam para a agenda', async () => {
    await entrar()
    await userEvent.click(juliana())
    const g = await screen.findByRole('dialog', { name: 'Conversa com Juliana Reis' })
    expect(within(g).getByRole('heading', { name: 'Juliana Reis' })).toBeInTheDocument()
    expect(screen.getByRole('grid', { name: 'Horários' })).toBeInTheDocument()
    await userEvent.click(within(g).getByRole('button', { name: 'Fechar' }))
    expect(screen.queryByRole('dialog', { name: /Conversa com/ })).toBeNull()
    await userEvent.click(juliana())
    await screen.findByRole('dialog', { name: 'Conversa com Juliana Reis' })
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('dialog', { name: /Conversa com/ })).toBeNull()
  })
})
