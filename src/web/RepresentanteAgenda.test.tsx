import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { TemaProvider } from '../tema/tema'
import { Representante } from './Representante'
import { criarRepresentanteFixture } from './representante-fixture'

// M92 (telas r1, r2 e r3 aprovadas pelo Luiz em 04/12/2026): a agenda do representante e a conversa marcada.
describe('agenda do representante', () => {
  beforeEach(() => { sessionStorage.clear(); localStorage.clear(); window.history.replaceState(null, '', '/representante') })
  const entrar = async (api = criarRepresentanteFixture()) => {
    render(<TemaProvider><Representante api={api} /></TemaProvider>)
    await userEvent.type(await screen.findByLabelText('Seu e-mail'), 'marina@exemplo.com.br')
    await userEvent.type(screen.getByLabelText('Senha'), 'senha-de-teste')
    await userEvent.click(screen.getByRole('button', { name: /^Entrar/ }))
    await screen.findByRole('heading', { name: /Olá, Marina/ })
    await userEvent.click(screen.getByRole('link', { name: 'Agenda' }))
    await screen.findByRole('heading', { name: 'A sua agenda de conversas' })
    return api
  }

  it('mostra "Estou disponível agora", as próximas conversas, a semana com a legenda e os dois botões', async () => {
    await entrar()
    expect(screen.getByRole('switch', { name: 'Estou disponível agora' })).toHaveAttribute('aria-checked', 'false')
    const proximas = screen.getByRole('region', { name: 'Próximas conversas' })
    expect(within(proximas).getByRole('button', { name: /Juliana Reis/ })).toBeInTheDocument()
    const semana = screen.getByRole('region', { name: 'Esta semana' })
    expect(within(semana).getByText(/Juliana/, { selector: '.ag-slot--marcada' })).toBeInTheDocument()
    expect(within(semana).getByText(/Verde: conversa marcada/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Travar horário ou dia' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Meus horários' })).toBeInTheDocument()
    expect(screen.getByText(/Hoje: segunda a sexta, das 9h00 às 17h00/)).toBeInTheDocument()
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
    await screen.findByRole('heading', { name: 'A sua agenda de conversas' })
    expect(screen.getByText(/Hoje: segunda a quinta e sábado, das 13h00 às 17h00/)).toBeInTheDocument()
  })

  it('travar vários dias com conversa marcada: pede para decidir; "Passar para outro representante" trava e conta', async () => {
    await entrar()
    await userEvent.click(screen.getByRole('button', { name: 'Travar horário ou dia' }))
    await screen.findByRole('heading', { name: 'Travar a agenda' })
    await userEvent.click(screen.getByRole('radio', { name: /Vários dias seguidos/ }))
    const hoje = new Date()
    const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    await userEvent.type(screen.getByLabelText('Do dia'), iso(hoje))
    await userEvent.type(screen.getByLabelText('Até o dia'), iso(new Date(hoje.getTime() + 20 * 86_400_000)))
    await userEvent.click(screen.getByRole('button', { name: /^Travar/ }))
    const aviso = await screen.findByRole('group', { name: /conversas? marcadas? nesses dias/ })
    expect(within(aviso).getByText(/Juliana Reis/)).toBeInTheDocument()
    await userEvent.click(within(aviso).getByRole('radio', { name: /Passar para outro representante/ }))
    await userEvent.click(screen.getByRole('button', { name: /^Travar/ }))
    expect(await screen.findByRole('status')).toHaveTextContent(/Travado\..*(passou|passaram) para outro representante/)
  })

  it('travar um horário de um dia e destravar', async () => {
    await entrar()
    await userEvent.click(screen.getByRole('button', { name: 'Travar horário ou dia' }))
    await userEvent.click(await screen.findByRole('radio', { name: /Um horário/ }))
    const amanha = new Date(Date.now() + 25 * 86_400_000) // longe das conversas de exemplo (senão pede para decidir)
    const iso = `${amanha.getFullYear()}-${String(amanha.getMonth() + 1).padStart(2, '0')}-${String(amanha.getDate()).padStart(2, '0')}`
    await userEvent.type(screen.getByLabelText('Dia'), iso)
    await userEvent.selectOptions(screen.getByLabelText('Das'), '14:00')
    await userEvent.selectOptions(screen.getByLabelText('Até'), '16:00')
    await userEvent.click(screen.getByRole('button', { name: /^Travar/ }))
    await screen.findByRole('heading', { name: 'A sua agenda de conversas' })
    const travas = screen.getByRole('region', { name: 'Horários travados' })
    await userEvent.click(within(travas).getAllByRole('button', { name: /Destravar/ }).at(-1)!)
    expect(await screen.findByRole('status')).toHaveTextContent('Destravado.')
  })

  it('a conversa marcada: resumo, WhatsApp com a mensagem pronta, link de venda, aviso da carteira, Propostas e "Não consigo atender"', async () => {
    await entrar()
    await userEvent.click(within(screen.getByRole('region', { name: 'Próximas conversas' })).getByRole('button', { name: /Juliana Reis/ }))
    await screen.findByRole('heading', { name: 'Juliana Reis' })
    expect(screen.getByText(/Resumo que a Juliana passou/)).toBeInTheDocument()
    expect(screen.getByText('loja de roupas')).toBeInTheDocument()
    const zap = screen.getByRole('link', { name: 'Chamar no WhatsApp' })
    expect(zap.getAttribute('href')).toMatch(/^https:\/\/wa\.me\/5531900000000\?text=Oi%2C%20Juliana/)
    expect(screen.getByRole('link', { name: 'Mandar o meu link de venda' }).getAttribute('href')).toContain(encodeURIComponent('atlas-ia.app.br/r/marina'))
    expect(screen.getByText(/A venda só é sua pelo seu link/)).toBeInTheDocument()
    expect(screen.getByText(/coluna Conversa marcada/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Não consigo atender' }))
    const confirma = screen.getByRole('alertdialog', { name: 'Passar a conversa?' })
    await userEvent.click(within(confirma).getByRole('button', { name: 'Sim, passar' }))
    expect(await screen.findByRole('status')).toHaveTextContent('A conversa com Juliana passou para Caio.')
  })

  it('"Trocar o horário": escolhe um horário livre e a conversa muda', async () => {
    await entrar()
    await userEvent.click(within(screen.getByRole('region', { name: 'Próximas conversas' })).getByRole('button', { name: /Juliana Reis/ }))
    await userEvent.click(await screen.findByRole('button', { name: 'Trocar o horário' }))
    const lista = await screen.findByRole('group', { name: 'Escolha o novo horário' })
    const primeiro = within(lista).getAllByRole('button')[0]
    const rotulo = primeiro.textContent ?? ''
    await userEvent.click(primeiro)
    expect(await screen.findByRole('status')).toHaveTextContent(`Horário trocado para ${rotulo}. A Juliana recebe um aviso por e-mail.`)
  })
})

// Luiz, 13/12/2026: até 3 pessoas por horário, juntas numa chamada de vídeo do representante.
describe('agenda: sala de vídeo e até 3 pessoas por horário', () => {
  beforeEach(() => { sessionStorage.clear(); localStorage.clear(); window.history.replaceState(null, '', '/representante') })
  const entrar = async () => {
    render(<TemaProvider><Representante api={criarRepresentanteFixture()} /></TemaProvider>)
    await userEvent.type(await screen.findByLabelText('Seu e-mail'), 'marina@exemplo.com.br')
    await userEvent.type(screen.getByLabelText('Senha'), 'senha-de-teste')
    await userEvent.click(screen.getByRole('button', { name: /^Entrar/ }))
    await screen.findByRole('heading', { name: /Olá, Marina/ })
    await userEvent.click(screen.getByRole('link', { name: 'Agenda' }))
    await screen.findByRole('heading', { name: 'A sua agenda de conversas' })
  }
  it('sem sala salva: aviso em destaque; salvando em "Meus horários", o aviso some', async () => {
    await entrar()
    const aviso = screen.getByRole('region', { name: 'Falta a sua sala de vídeo' })
    expect(aviso).toHaveTextContent('Sem ela, o site não marca conversas com você.')
    await userEvent.click(within(aviso).getByRole('button', { name: 'Salvar a minha sala' }))
    await screen.findByRole('heading', { name: 'Meus horários' })
    await userEvent.type(screen.getByLabelText('Link da sua sala de vídeo'), 'https://meet.google.com/abc-defg-hij')
    await userEvent.click(screen.getByRole('button', { name: 'Salvar meus horários' }))
    await screen.findByRole('heading', { name: 'A sua agenda de conversas' })
    expect(screen.queryByRole('region', { name: 'Falta a sua sala de vídeo' })).toBeNull()
  })
  it('o horário com 2 pessoas mostra "Juliana +1 (2 de 3)"', async () => {
    await entrar()
    expect(within(screen.getByRole('region', { name: 'Esta semana' })).getByText('15h00 · Juliana +1 (2 de 3)')).toBeInTheDocument()
  })
  it('a conversa mostra quem mais está no horário e o botão de entrar na sala', async () => {
    await entrar()
    await userEvent.click(within(screen.getByRole('region', { name: 'Próximas conversas' })).getByRole('button', { name: /Juliana Reis/ }))
    const juntos = await screen.findByRole('region', { name: 'Também nesta chamada' })
    expect(juntos).toHaveTextContent('Renata Lopes')
    expect(screen.getByText(/Até 3 pessoas na mesma chamada de vídeo/)).toBeInTheDocument()
  })
})
