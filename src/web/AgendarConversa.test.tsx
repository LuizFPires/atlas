import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { vi } from 'vitest'
import { AgendarConversa } from './AgendarConversa'
import { GerenciarConversa } from './GerenciarConversa'
import type { ConversaApi, Horario } from './conversa-api'

// M92 parte 3 (Luiz, 13/12/2026): o cliente marca a conversa pelo site (sugestões prontas que abrem o calendário),
// e troca ou desmarca pelo link do e-mail. O nome e sobrenome do representante aparece em toda tela de horários.
const MARINA = { codigo: 'marina', nome: 'Marina Duarte' }
const CAIO = { codigo: 'caio', nome: 'Caio Figueiredo' }
const h = (dia: string, sd: string, hora: string, rep = MARINA): Horario => ({ inicio: `${dia}T${String(Number(hora.split('h')[0]) + 3).padStart(2, '0')}:00:00.000Z`, dia, semana_dia: sd, hora, representante: rep })
const HS = [h('2026-12-14', 'Seg', '15h00'), h('2026-12-15', 'Ter', '9h00'), h('2026-12-15', 'Ter', '10h00'), h('2026-12-15', 'Ter', '14h00'), h('2026-12-16', 'Qua', '11h00'), h('2026-12-22', 'Ter', '16h00')]

function fakeApi(extra: Partial<ConversaApi> = {}): ConversaApi {
  return {
    horarios: vi.fn(async () => ({ ok: true as const, representante: null, horarios: HS })),
    marcar: vi.fn(async (d) => ({ ok: true as const, quando: d.inicio, dia: '2026-12-15', semana_dia: 'Ter', hora: '9h00', representante: MARINA, email: d.email.toLowerCase() })),
    falarAgora: vi.fn(async () => ({ ok: true as const, disponivel: false })),
    ver: vi.fn(async () => ({ ok: true as const, nome: 'Juliana', quando: HS[0].inicio, dia: '2026-12-14', semana_dia: 'Seg', hora: '15h00', representante: MARINA, situacao: 'marcada' })),
    horariosTroca: vi.fn(async (_t, outros) => ({ ok: true as const, representante: outros ? null : MARINA, horarios: outros ? [h('2026-12-15', 'Ter', '17h00', CAIO)] : HS.slice(1) })),
    trocar: vi.fn(async (_t, inicio, codigo) => ({ ok: true as const, quando: inicio, dia: '2026-12-15', semana_dia: 'Ter', hora: codigo === 'caio' ? '17h00' : '9h00', representante: codigo === 'caio' ? CAIO : MARINA })),
    desmarcar: vi.fn(async () => ({ ok: true as const })),
    ...extra,
  }
}
const abrir = async (api = fakeApi()) => {
  render(<AgendarConversa api={api} hoje="2026-12-14" fuso="America/Sao_Paulo" />)
  await userEvent.click(screen.getByRole('button', { name: /Agendar uma conversa/ }))
  return within(await screen.findByRole('dialog', { name: /Quando fica melhor para você/ }))
}

describe('marcar a conversa pelo site', () => {
  it('a chamada depois dos planos; "Falar agora" só com alguém disponível, com o nome dele', async () => {
    const { unmount } = render(<AgendarConversa api={fakeApi()} hoje="2026-12-14" fuso="America/Sao_Paulo" />)
    expect(screen.getByRole('heading', { name: 'Quer conversar com uma pessoa antes de assinar?' })).toBeInTheDocument()
    await screen.findByRole('button', { name: /Agendar uma conversa/ })
    expect(screen.queryByRole('link', { name: /Falar agora/ })).toBeNull()
    unmount()
    render(<AgendarConversa api={fakeApi({ falarAgora: vi.fn(async () => ({ ok: true as const, disponivel: true, nome: 'Caio Figueiredo', whatsapp: '5531999990000' })) })} hoje="2026-12-14" fuso="America/Sao_Paulo" />)
    const zap = await screen.findByRole('link', { name: /Falar agora no WhatsApp/ })
    expect(zap).toHaveTextContent('Caio Figueiredo está disponível agora')
    expect(zap.getAttribute('href')).toMatch(/^https:\/\/wa\.me\/5531999990000\?text=/)
  })

  it('passo 1: 3 sugestões prontas, cada uma com o nome do representante', async () => {
    const m = await abrir()
    const s = m.getByRole('radiogroup', { name: 'Sugestões de horário' })
    const ops = within(s).getAllByRole('radio')
    expect(ops.map((o) => o.textContent)).toEqual([
      'O mais cedoSegunda, 14/12, às 15h00com Marina Duarte',
      'Amanhã de manhãTerça, 15/12, às 9h00com Marina Duarte',
      'Amanhã à tardeTerça, 15/12, às 14h00com Marina Duarte',
    ])
  })

  it('caminho inteiro: sugestão → dados → 3 perguntas → marcada, com quem atende e o e-mail', async () => {
    const api = fakeApi()
    const m = await abrir(api)
    await userEvent.click(m.getByRole('radio', { name: /Amanhã de manhã/ }))
    await userEvent.click(m.getByRole('button', { name: 'Continuar' }))
    await userEvent.type(m.getByLabelText('O seu nome'), 'Juliana Reis')
    await userEvent.type(m.getByLabelText('O seu e-mail'), 'juliana@exemplo.com.br')
    await userEvent.type(m.getByLabelText('O seu WhatsApp'), '31900000000')
    await userEvent.click(m.getByRole('button', { name: 'Continuar' }))
    expect(m.getByText('Pergunta 1 de 3')).toBeInTheDocument()
    await userEvent.type(m.getByLabelText('Qual é o seu negócio?'), 'loja de roupas')
    await userEvent.click(m.getByRole('button', { name: 'Próxima pergunta' }))
    await userEvent.type(m.getByLabelText('O que você quer que o sistema faça?'), 'estoque')
    await userEvent.click(m.getByRole('button', { name: 'Próxima pergunta' }))
    await userEvent.type(m.getByLabelText('Como você faz isso hoje?'), 'caderno')
    await userEvent.click(m.getByRole('button', { name: 'Marcar a conversa' }))
    expect(api.marcar).toHaveBeenCalledWith({ inicio: HS[1].inicio, codigo: 'marina', nome: 'Juliana Reis', email: 'juliana@exemplo.com.br', whatsapp: '31900000000', resumo: { negocio: 'loja de roupas', quer: 'estoque', hoje: 'caderno' }, idioma: 'pt', fuso: 'America/Sao_Paulo' })
    const ok = await screen.findByRole('dialog', { name: 'Conversa marcada' })
    expect(ok).toHaveTextContent('Terça, 15/12, às 9h00')
    expect(ok).toHaveTextContent('Quem vai falar com você: Marina Duarte, representante do Atlas.')
    expect(ok).toHaveTextContent('juliana@exemplo.com.br')
    expect(ok).toHaveTextContent('Precisa mudar o horário ou remarcar a reunião? O e-mail tem o link para isso.')
  })

  it('"Pular as perguntas" marca sem resumo', async () => {
    const api = fakeApi()
    const m = await abrir(api)
    await userEvent.click(m.getByRole('button', { name: 'Continuar' }))
    await userEvent.type(m.getByLabelText('O seu nome'), 'Ju')
    await userEvent.type(m.getByLabelText('O seu e-mail'), 'ju@x.com')
    await userEvent.type(m.getByLabelText('O seu WhatsApp'), '31900000000')
    await userEvent.click(m.getByRole('button', { name: 'Continuar' }))
    await userEvent.click(m.getByRole('button', { name: 'Pular as perguntas' }))
    expect(api.marcar).toHaveBeenCalledWith(expect.objectContaining({ inicio: HS[0].inicio, resumo: null }))
    await screen.findByRole('dialog', { name: 'Conversa marcada' })
  })

  it('"Escolher outro dia e horário" abre o calendário do mês; dia com horário livre é botão; horas em manhã e tarde', async () => {
    const m = await abrir()
    await userEvent.click(m.getByRole('button', { name: 'Escolher outro dia e horário' }))
    const cal = m.getByRole('grid', { name: 'Dezembro de 2026' })
    expect(within(cal).getByRole('button', { name: '22 de dezembro' })).toBeEnabled()
    expect(within(cal).queryByRole('button', { name: '19 de dezembro' })).toBeNull()
    await userEvent.click(within(cal).getByRole('button', { name: '22 de dezembro' }))
    expect(m.getByText('Tarde')).toBeInTheDocument()
    await userEvent.click(m.getByRole('radio', { name: /16h00/ }))
    expect(m.getByText(/Quem vai falar com você/).parentElement).toHaveTextContent('Marina Duarte')
    expect(m.getByRole('button', { name: 'Terça, 22/12, às 16h00 · Continuar' })).toBeInTheDocument()
  })

  it('o horário encheu enquanto a pessoa preenchia: avisa e volta para os horários', async () => {
    const api = fakeApi({ marcar: vi.fn(async () => ({ ok: false as const, erro: 'horario_ocupado', mensagem: 'Esse horário acabou de ser preenchido. Escolha outro, por favor.' })) })
    const m = await abrir(api)
    await userEvent.click(m.getByRole('button', { name: 'Continuar' }))
    await userEvent.type(m.getByLabelText('O seu nome'), 'Ju')
    await userEvent.type(m.getByLabelText('O seu e-mail'), 'ju@x.com')
    await userEvent.type(m.getByLabelText('O seu WhatsApp'), '31900000000')
    await userEvent.click(m.getByRole('button', { name: 'Continuar' }))
    await userEvent.click(m.getByRole('button', { name: 'Pular as perguntas' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Esse horário acabou de ser preenchido')
    expect(screen.getByRole('radiogroup', { name: 'Sugestões de horário' })).toBeInTheDocument()
    expect(api.horarios).toHaveBeenCalledTimes(2)
  })

  it('chegou pelo link do representante: pede os horários dele', async () => {
    localStorage.setItem('atlas.representante', 'marina')
    const api = fakeApi()
    render(<AgendarConversa api={api} hoje="2026-12-14" fuso="America/Sao_Paulo" />)
    await userEvent.click(await screen.findByRole('button', { name: /Agendar uma conversa/ }))
    expect(api.horarios).toHaveBeenCalledWith('marina')
    localStorage.clear()
  })
})

describe('o link do e-mail: trocar ou desmarcar', () => {
  beforeEach(() => window.history.replaceState(null, '', '/conversa#t=token-do-email-0123456789'))
  it('mostra a conversa com quem e as duas escolhas', async () => {
    render(<GerenciarConversa fuso="America/Sao_Paulo" hoje="2026-12-14" api={fakeApi()} />)
    expect(await screen.findByRole('heading', { name: 'Oi, Juliana. O que você precisa?' })).toBeInTheDocument()
    expect(screen.getByText(/Segunda, 14\/12, às 15h00/)).toBeInTheDocument()
    expect(screen.getByText(/Marina Duarte/)).toBeInTheDocument()
    expect(window.location.hash).toBe('')
  })
  it('trocar com a mesma pessoa: deixa claro de quem são os horários; troca e confirma', async () => {
    const api = fakeApi()
    render(<GerenciarConversa fuso="America/Sao_Paulo" hoje="2026-12-14" api={api} />)
    await userEvent.click(await screen.findByRole('button', { name: /Trocar o horário/ }))
    expect(await screen.findByText('Você está vendo os horários de')).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Marina Duarte', selected: true })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('radio', { name: /O mais cedo/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Trocar para Terça, 15/12, às 9h00' }))
    expect(api.trocar).toHaveBeenCalledWith('token-do-email-0123456789', HS[1].inicio, 'marina')
    expect(await screen.findByRole('heading', { name: 'Horário trocado' })).toBeInTheDocument()
    expect(screen.getByText('Marina Duarte').closest('p')).toHaveTextContent('Com Marina Duarte, por vídeo.')
  })
  it('outros representantes: cada horário diz com quem; ao escolher, avisa que a conversa passa a ser com ele', async () => {
    const api = fakeApi()
    render(<GerenciarConversa fuso="America/Sao_Paulo" hoje="2026-12-14" api={api} />)
    await userEvent.click(await screen.findByRole('button', { name: /Trocar o horário/ }))
    await userEvent.click(await screen.findByRole('tab', { name: 'Outros representantes' }))
    expect(await screen.findByText('A sua conversa hoje é com Marina Duarte.')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('radio', { name: /Caio Figueiredo/ }))
    expect(screen.getByText(/A conversa passa a ser com/)).toHaveTextContent('A conversa passa a ser com Caio Figueiredo. Marina é avisada.')
  })
  it('desmarcar pede confirmação e oferece marcar de novo', async () => {
    const api = fakeApi()
    render(<GerenciarConversa fuso="America/Sao_Paulo" hoje="2026-12-14" api={api} />)
    await userEvent.click(await screen.findByRole('button', { name: /Desmarcar a conversa/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Sim, desmarcar' }))
    expect(api.desmarcar).toHaveBeenCalledWith('token-do-email-0123456789')
    expect(await screen.findByRole('heading', { name: 'Conversa desmarcada' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Marcar outro dia' })).toHaveAttribute('href', '/#conversar')
  })
  it('link vencido: explica e oferece marcar uma nova', async () => {
    render(<GerenciarConversa fuso="America/Sao_Paulo" hoje="2026-12-14" api={fakeApi({ ver: vi.fn(async () => ({ ok: false as const, erro: 'link_vencido', mensagem: 'Este link não vale mais. Se quiser, marque uma conversa nova no site.' })) })} />)
    expect(await screen.findByRole('alert')).toHaveTextContent('Este link não vale mais')
    expect(screen.getByRole('link', { name: 'Marcar uma conversa' })).toHaveAttribute('href', '/#conversar')
  })
})

describe('internacional (Luiz, 13/12/2026: tudo também em inglês)', () => {
  it('em inglês: textos em inglês e horários no fuso de quem vê (Lisboa)', async () => {
    const api = fakeApi()
    render(<AgendarConversa api={api} en hoje="2026-12-14" fuso="Europe/Lisbon" />)
    expect(screen.getByRole('heading', { name: 'Want to talk to a person before you subscribe?' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /Book a call/ }))
    const m = within(await screen.findByRole('dialog', { name: 'When works best for you?' }))
    expect(m.getAllByRole('radio')[0]).toHaveTextContent('Monday, Dec 14, at 6:00 PM') // 15h00 em Brasília = 18h00 em Lisboa
    expect(m.getByText(/Times in your local time/)).toBeInTheDocument()
    await userEvent.click(m.getByRole('button', { name: 'Continue' }))
    await userEvent.type(m.getByLabelText('Your name'), 'Ann')
    await userEvent.type(m.getByLabelText('Your email'), 'ann@x.com')
    await userEvent.type(m.getByLabelText('Your WhatsApp'), '+351 910 000 000')
    await userEvent.click(m.getByRole('button', { name: 'Continue' }))
    await userEvent.click(m.getByRole('button', { name: 'Skip the questions' }))
    expect(api.marcar).toHaveBeenCalledWith(expect.objectContaining({ idioma: 'en', fuso: 'Europe/Lisbon' }))
    expect(await screen.findByRole('dialog', { name: 'Call booked' })).toHaveTextContent('Who will talk to you: Marina Duarte, Atlas representative.')
  })
  it('no português, quem está em outro fuso do Brasil vê "no seu horário"', async () => {
    render(<AgendarConversa api={fakeApi()} hoje="2026-12-14" fuso="America/Manaus" />)
    await userEvent.click(screen.getByRole('button', { name: /Agendar uma conversa/ }))
    const m = within(await screen.findByRole('dialog', { name: /Quando fica melhor/ }))
    expect(m.getAllByRole('radio')[0]).toHaveTextContent('Segunda, 14/12, às 14h00')
    expect(m.getByText(/No seu horário/)).toBeInTheDocument()
  })
  it('o link do e-mail abre no idioma de quem marcou', async () => {
    window.history.replaceState(null, '', '/conversa#t=token-do-email-0123456789')
    render(<GerenciarConversa fuso="America/Sao_Paulo" hoje="2026-12-14" api={fakeApi({ ver: vi.fn(async () => ({ ok: true as const, nome: 'Ann', quando: HS[0].inicio, dia: '2026-12-14', semana_dia: 'Seg', hora: '15h00', representante: MARINA, situacao: 'marcada', idioma: 'en' as const })) })} />)
    expect(await screen.findByRole('heading', { name: 'Hi, Ann. What do you need?' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Change the time/ })).toBeInTheDocument()
  })
})
