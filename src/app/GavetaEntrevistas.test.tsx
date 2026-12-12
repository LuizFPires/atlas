// Luiz, 11/12/2026 21h26: "a gente tem que pensar uma forma talvez ali do input da escrita ficar melhor. Vamos fazer bem similar
// ao WhatsApp". E a espera: com o computador desligado, a resposta vem da nuvem e a primeira demora um pouco — a tela diz isso.
import { act, fireEvent, render, screen } from '@testing-library/react'
import { GavetaEntrevistas } from './GavetaEntrevistas'
import { criarTestarFixture, type AgenteNaCena } from './ponte-testar'

const wagner: AgenteNaCena = { id: 'a0012', nome: 'Wagner', idade: 68, tracos: { Cidade: 'Capital', 'Profissão': 'Vendedor' }, r: 'nao', fala: 'Eu nem sei onde clica', mudou: false }
const montar = (entrevistar: (p: string, n: number, id: string, q: string) => Promise<{ resposta: string }>) => {
  const ponte = { ...criarTestarFixture(), entrevistas: async () => ({}), entrevistar }
  render(<GavetaEntrevistas pasta="p" n={1} ponte={ponte} agentes={[wagner]} aberto="a0012" onFechar={() => {}} />)
}

test('barra de escrever como no WhatsApp: campo arredondado, botão redondo de enviar só com texto, bolhas com a hora', async () => {
  let responder: (r: { resposta: string }) => void = () => {}
  montar(() => new Promise((r) => { responder = r }))
  expect(screen.queryByRole('button', { name: 'Enviar pergunta' })?.hasAttribute('disabled') ?? true).toBe(true)
  const campo = screen.getByLabelText('Sua pergunta')
  expect(campo).toHaveAttribute('placeholder', 'Mensagem')
  fireEvent.change(campo, { target: { value: 'Quanto pagaria?' } })
  fireEvent.click(screen.getByRole('button', { name: 'Enviar pergunta' }))
  // A pergunta aparece na hora (como no WhatsApp), antes da resposta.
  expect(screen.getByText('Quanto pagaria?').closest('.ti-msg')).toHaveClass('eu')
  expect(screen.getByText(/Wagner está digitando/)).toBeInTheDocument()
  await act(async () => { responder({ resposta: 'Uns 20 reais.' }) })
  expect(screen.getByText('Uns 20 reais.')).toBeInTheDocument()
  expect(screen.getAllByText(/^\d{2}:\d{2}$/).length).toBeGreaterThanOrEqual(2)
})

test('perguntas prontas funcionam e a espera longa explica que a resposta pode vir da nuvem', async () => {
  vi.useFakeTimers()
  try {
    const entrevistar = vi.fn(() => new Promise<{ resposta: string }>(() => {}))
    montar(entrevistar)
    fireEvent.click(screen.getByRole('button', { name: 'Por que você não usaria?' }))
    expect(entrevistar).toHaveBeenCalledWith('p', 1, 'a0012', 'Por que você não usaria?')
    expect(screen.queryByText(/1 a 2 minutos/)).toBeNull()
    await act(async () => { vi.advanceTimersByTime(16_000) })
    expect(screen.getByText(/1 a 2 minutos/)).toBeInTheDocument()
  } finally { vi.useRealTimers() }
})
