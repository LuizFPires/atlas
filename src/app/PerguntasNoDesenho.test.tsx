import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { TemaProvider } from '../tema/tema'
import { PerguntasNoDesenho } from './PerguntasNoDesenho'
import type { PerguntasDasRegras } from './ponte-prototipo'

// Luiz, 18/12/2026 (canvas EsperaPerguntas, aprovado): enquanto o Atlas desenha, as perguntas das regras do negócio, uma por vez,
// com opções, "Ou fale do seu jeito", "Pular esta" e "Próxima". As respostas vão para as regras da obra.

const BASE: PerguntasDasRegras = {
  perguntas: [
    { id: 'r1', pergunta: 'Quem pode aprovar uma compra?', opcoes: ['Só o dono', 'O dono e o gerente'] },
    { id: 'r2', pergunta: 'Até que valor sem aprovar?', opcoes: ['Nenhum', 'R$ 500'] },
  ],
  respostas: {},
}

function montar(inicio: PerguntasDasRegras = BASE, falha = false) {
  let estado = { ...inicio, respostas: { ...inicio.respostas } }
  const responder = vi.fn(async (_p: string, id: string, r: string) => { estado = { ...estado, respostas: { ...estado.respostas, [id]: r } }; return estado })
  const carregar = vi.fn(async () => { if (falha) throw new Error('perguntas-invalidas'); return estado })
  render(<TemaProvider><PerguntasNoDesenho pasta="compras" carregar={carregar} responder={responder} passo="2 DE 2" /></TemaProvider>)
  return { responder, carregar }
}

test('mostra uma pergunta por vez, com o porquê, e a escolha vai para as regras da obra', async () => {
  const { responder } = montar()
  const card = await screen.findByRole('region', { name: 'Quem pode aprovar uma compra?' })
  expect(card).toHaveTextContent('ENQUANTO O ATLAS DESENHA · 2 DE 2 · PERGUNTA 1 DE 2')
  expect(card).toHaveTextContent('Respondendo agora, ela não para no meio para perguntar.')
  expect(screen.getByRole('button', { name: 'Próxima' })).toBeDisabled()
  await userEvent.click(screen.getByRole('button', { name: 'O dono e o gerente' }))
  await userEvent.click(screen.getByRole('button', { name: 'Próxima' }))
  expect(responder).toHaveBeenCalledWith('compras', 'r1', 'O dono e o gerente')
  expect(await screen.findByRole('region', { name: 'Até que valor sem aprovar?' })).toHaveTextContent('PERGUNTA 2 DE 2')
})

test('dá para responder do seu jeito (o campo vem vazio) e pular; no fim, diz quantas foram guardadas e deixa rever', async () => {
  const { responder } = montar()
  await screen.findByRole('region', { name: 'Quem pode aprovar uma compra?' })
  const campo = screen.getByLabelText('Ou fale do seu jeito')
  expect(campo).toHaveValue('')
  expect(campo).not.toHaveAttribute('placeholder')
  await userEvent.type(campo, 'Só o dono, acima de mil reais')
  await userEvent.click(screen.getByRole('button', { name: 'Próxima' }))
  expect(responder).toHaveBeenCalledWith('compras', 'r1', 'Só o dono, acima de mil reais')
  await screen.findByRole('region', { name: 'Até que valor sem aprovar?' })
  await userEvent.click(screen.getByRole('button', { name: 'Pular esta' }))
  expect(responder).toHaveBeenCalledTimes(1)
  const fim = await screen.findByRole('status', { name: 'Regras guardadas' })
  expect(fim).toHaveTextContent('1 de 2 respondidas')
  await userEvent.click(screen.getByRole('button', { name: 'Rever respostas' }))
  expect(await screen.findByRole('region', { name: 'Quem pode aprovar uma compra?' })).toBeInTheDocument()
  expect(screen.getByLabelText('Ou fale do seu jeito')).toHaveValue('Só o dono, acima de mil reais')
})

test('já respondidas antes: começa na primeira sem resposta', async () => {
  montar({ ...BASE, respostas: { r1: 'Só o dono' } })
  expect(await screen.findByRole('region', { name: 'Até que valor sem aprovar?' })).toHaveTextContent('PERGUNTA 2 DE 2')
})

test('se as perguntas não vierem, explica que a construção pergunta depois e deixa tentar de novo', async () => {
  const { carregar } = montar(BASE, true)
  const aviso = await screen.findByRole('status', { name: 'Perguntas das regras' })
  expect(aviso).toHaveTextContent('quando a construção precisar saber uma regra, ela pergunta')
  await userEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }))
  expect(carregar).toHaveBeenCalledTimes(2)
})
