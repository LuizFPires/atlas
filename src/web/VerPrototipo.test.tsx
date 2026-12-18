import { render, screen } from '@testing-library/react'
import { VerPrototipo } from './VerPrototipo'

const DOC = '<!doctype html><meta http-equiv="Content-Security-Policy" content="default-src \'none\'"><section id="tela-a">oi</section>'
const T = 'A'.repeat(43)
const resp = (status: number, corpo: unknown) => async () => new Response(JSON.stringify(corpo), { status })

test('mostra o protótipo em tela cheia, protegido (sandbox vazio), com o nome e até quando vale', async () => {
  render(<VerPrototipo token={T} api="https://api.test" buscar={resp(200, { nome: 'Colore', documento: DOC, expira_em: '2026-11-30T03:00:00.000Z' })} />)
  const quadro = await screen.findByTitle('Protótipo do Colore')
  expect(quadro).toHaveAttribute('sandbox', '')
  expect(quadro).toHaveAttribute('srcdoc', DOC)
  expect(screen.getByText(/Colore/)).toBeInTheDocument()
  expect(screen.getByText(/vale até 30\/11/)).toBeInTheDocument()
})

test('link vencido: recado claro, sem protótipo', async () => {
  render(<VerPrototipo token={T} api="https://api.test" buscar={resp(410, { erro: 'link_vencido', mensagem: 'Esse link venceu (ele vale 7 dias). Peça um link novo no Atlas.' })} />)
  expect(await screen.findByText(/Esse link venceu/)).toBeInTheDocument()
  expect(screen.queryByTitle(/Protótipo/)).toBeNull()
})

test('documento sem a proteção do Atlas nunca é mostrado', async () => {
  render(<VerPrototipo token={T} api="https://api.test" buscar={resp(200, { nome: 'X', documento: '<script>alert(1)</script>', expira_em: '2026-11-30T03:00:00.000Z' })} />)
  expect(await screen.findByText(/não pôde ser aberto/)).toBeInTheDocument()
  expect(screen.queryByTitle(/Protótipo/)).toBeNull()
})

// Grupo A2 (Luiz, 17/12/2026, opção A): quem recebeu o link comenta; o comentário vai para quem fez o protótipo.
import userEvent from '@testing-library/user-event'
const DOC2 = '<!doctype html><meta http-equiv="Content-Security-Policy" content="default-src \'none\'"><section id="tela-agenda-do-dia">a</section><section id="tela-caixa">b</section>'
function servidor(comentar: boolean, statusComentar = 200) {
  const chamadas: { url: string; corpo: Record<string, unknown> }[] = []
  const buscar = (async (url: string, init?: RequestInit) => {
    const corpo = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>
    chamadas.push({ url, corpo })
    if (url.endsWith('/prototipo/ver')) return new Response(JSON.stringify({ nome: 'Colore', documento: DOC2, expira_em: '2026-11-30T03:00:00.000Z', comentar }), { status: 200 })
    return new Response(JSON.stringify(statusComentar === 200 ? { ok: true } : { mensagem: 'Muitos comentários agora há pouco. Espere um pouco e mande de novo.' }), { status: statusComentar })
  }) as unknown as typeof fetch
  return { buscar, chamadas }
}

test('link que aceita comentário: a pessoa escreve o nome, escolhe a tela e manda', async () => {
  const user = userEvent.setup()
  const s = servidor(true)
  render(<VerPrototipo token={T} api="https://api.test" buscar={s.buscar} />)
  await user.click(await screen.findByRole('button', { name: 'Comentar' }))
  await user.type(screen.getByLabelText('Seu nome'), 'Bia')
  await user.selectOptions(screen.getByLabelText('Sobre qual tela'), 'Agenda do dia')
  await user.type(screen.getByLabelText('Seu comentário'), 'Falta o horário de almoço')
  await user.click(screen.getByRole('button', { name: 'Mandar comentário' }))
  expect(await screen.findByText(/Comentário enviado/)).toBeInTheDocument()
  const c = s.chamadas.find((x) => x.url.endsWith('/prototipo/comentar'))!
  expect(c.corpo).toEqual({ token: T, nome: 'Bia', tela: 'Agenda do dia', texto: 'Falta o horário de almoço' })
  expect(screen.getByLabelText('Seu comentário')).toHaveValue('')
  expect(screen.getByLabelText('Seu nome')).toHaveValue('Bia')
})

test('campos vazios, sem texto de exemplo; sem nome ou sem comentário o botão não manda', async () => {
  const user = userEvent.setup()
  const s = servidor(true)
  render(<VerPrototipo token={T} api="https://api.test" buscar={s.buscar} />)
  await user.click(await screen.findByRole('button', { name: 'Comentar' }))
  expect(screen.getByLabelText('Seu nome')).not.toHaveAttribute('placeholder')
  expect(screen.getByLabelText('Seu comentário')).not.toHaveAttribute('placeholder')
  expect(screen.getByRole('button', { name: 'Mandar comentário' })).toBeDisabled()
})

test('servidor recusou (limite): mostra o recado e guarda o texto', async () => {
  const user = userEvent.setup()
  render(<VerPrototipo token={T} api="https://api.test" buscar={servidor(true, 429).buscar} />)
  await user.click(await screen.findByRole('button', { name: 'Comentar' }))
  await user.type(screen.getByLabelText('Seu nome'), 'Bia')
  await user.type(screen.getByLabelText('Seu comentário'), 'oi')
  await user.click(screen.getByRole('button', { name: 'Mandar comentário' }))
  expect(await screen.findByText(/Muitos comentários agora há pouco/)).toBeInTheDocument()
  expect(screen.getByLabelText('Seu comentário')).toHaveValue('oi')
})

test('link antigo (sem comentário): só as telas, sem o botão Comentar', async () => {
  render(<VerPrototipo token={T} api="https://api.test" buscar={servidor(false).buscar} />)
  await screen.findByTitle('Protótipo do Colore')
  expect(screen.queryByRole('button', { name: 'Comentar' })).toBeNull()
})
