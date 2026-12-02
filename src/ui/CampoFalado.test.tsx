import { act, render, screen } from '@testing-library/react'
import { CampoFalado } from './CampoFalado'
import { definirEstadoVoz, usarMotorDeVoz, type Gravacao, type Transcritor } from './voz-motor'
import userEvent from '@testing-library/user-event'

afterEach(() => { usarMotorDeVoz(null, undefined, { forcar: false }); definirEstadoVoz({ fase: 'livre' }) })

// Luiz (02/12/2026): nas perguntas do "Só faltou", as palavras ouvidas aparecem em cinza junto do campo de quem está falando.
test('campo falado: enquanto ouve, as palavras ouvidas aparecem em cinza junto deste campo (e só dele)', async () => {
  const t: Transcritor = { preparar: async () => {}, transcrever: () => new Promise<string>(() => {}) }
  const g = async (): Promise<Gravacao> => ({ parar: () => new Promise(() => {}), cancelar: () => {}, parcial: async () => new Float32Array(0) })
  usarMotorDeVoz(t, g, { forcar: true })
  render(<><CampoFalado rotulo="Quem vai usar?" valor="" onChange={() => {}} /><CampoFalado rotulo="O que não pode faltar?" valor="" onChange={() => {}} /></>)
  await userEvent.click(screen.getAllByRole('button', { name: 'Falar' })[0])
  act(() => definirEstadoVoz({ fase: 'ouvindo', rascunho: 'a equipe e os clientes' }))
  const cinzas = document.querySelectorAll('.at-campo-cinza')
  expect(cinzas).toHaveLength(1)
  expect(cinzas[0]).toHaveTextContent('a equipe e os clientes')
})
