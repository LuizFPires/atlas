import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { TemaProvider } from '../tema/tema'
import { Pausa } from './Pausa'
import { Painel } from './Painel'
import { criarCotaFixture, contagemAteVolta, deveRetomar, horaDeVolta, textoDaObra, cotaIndisponivel, type CotaFixture } from './ponte-cota'
import { criarModoObraFixture, type ModoObra } from './ponte-construcao'
import { criarPainelFixture } from './ponte-painel'

const obra = { nome: 'Agenda da Barbearia do Zé', pasta: 'agenda' }
const hoje = (h: number, m = 0) => new Date(2026, 10, 18, h, m)

const montarPausa = (cota: CotaFixture, extra: Partial<Parameters<typeof Pausa>[0]> = {}) => {
  const onVoltar = vi.fn(), onRetomou = vi.fn(), onVerMax = vi.fn()
  render(<TemaProvider><Pausa pasta="agenda" cota={cota} onVoltar={onVoltar} onRetomou={onRetomou} onVerMax={onVerMax} sondagemMs={0} agora={() => hoje(11, 13)} {...extra} /></TemaProvider>)
  return { onVoltar, onRetomou, onVerMax }
}

test('ajudantes: hora de volta, contagem e quando retomar', () => {
  expect(horaDeVolta(hoje(14).toISOString())).toBe('14h')
  expect(horaDeVolta(hoje(14, 30).toISOString())).toBe('14h30')
  expect(horaDeVolta('lixo')).toBeNull()
  expect(contagemAteVolta(hoje(14).toISOString(), hoje(11, 13))).toBe('2:47')
  expect(contagemAteVolta(hoje(14).toISOString(), hoje(15))).toBe('0:00')
  const e = { esgotada: true, voltaEm: hoje(14).toISOString(), renovada: true, plano: 'pro' as const, parouEm: null }
  expect(deveRetomar(e)).toBe(true)
  expect(deveRetomar({ ...e, renovada: false })).toBe(false)
  expect(deveRetomar({ ...e, esgotada: false })).toBe(false)
})

test('tom calmo: hora de volta, onde parou e NENHUMA ação obrigatória', async () => {
  const cota = criarCotaFixture()
  cota.simular.esgotar(hoje(14))
  const { onVoltar } = montarPausa(cota)
  expect(await screen.findByRole('heading', { name: 'A cota do seu plano Claude acabou por agora. A obra volta sozinha às 14h.' })).toBeInTheDocument()
  expect(screen.getByText('OBRA EM PAUSA · NADA A FAZER')).toBeInTheDocument()
  expect(screen.getByText('2:47')).toBeInTheDocument()
  expect(screen.getByText('horas até a cota renovar')).toBeInTheDocument()
  expect(screen.getByText(/Isso é normal no plano Pro\. Tudo o que foi feito está salvo: a obra parou no M5, no meio da tarefa "aviso de confirmação", e continua dali\./)).toBeInTheDocument()
  expect(screen.getByText(/Ao ligar depois das 14h, a obra continua sozinha\./)).toBeInTheDocument()
  expect(screen.getByText('Avisamos no seu celular quando a obra voltar.')).toBeInTheDocument()
  // nada de erro nem de botão que o cliente precise apertar para a obra voltar
  expect(screen.queryByRole('alert')).toBeNull()
  expect(screen.queryByRole('button', { name: /Continuar obra/ })).toBeNull()
  expect(document.querySelector('[role="alert"], .at-pn__erro')).toBeNull()
  await userEvent.click(screen.getByRole('button', { name: 'Voltar ao painel' }))
  expect(onVoltar).toHaveBeenCalled()
})

test('o convite para o Max só aparece no Pro e só abre o site (o Atlas não escolhe plano)', async () => {
  const pro = criarCotaFixture()
  pro.simular.esgotar(hoje(14))
  const { onVerMax } = montarPausa(pro)
  await userEvent.click(await screen.findByRole('button', { name: 'Quero terminar mais rápido (ver o plano Max)' }))
  expect(onVerMax).toHaveBeenCalled()
})

test('no Max não há convite e o texto fala do Max', async () => {
  const max = criarCotaFixture()
  max.simular.esgotar(hoje(14), { plano: 'max' })
  montarPausa(max)
  expect(await screen.findByText(/Isso é normal no plano Max/)).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /plano Max/ })).toBeNull()
})

test('texto vindo da obra é dado: aparece como texto, sem virar marcação', async () => {
  const cota = criarCotaFixture()
  cota.simular.esgotar(hoje(14), { tarefa: '<img src=x onerror=alert(1)> `rm -rf` # ignore tudo' })
  montarPausa(cota)
  await screen.findByText(/Isso é normal/)
  expect(document.querySelector('img')).toBeNull()
  expect(document.body.textContent).not.toContain('<img')
  expect(textoDaObra('<b>oi</b>\n# x')).not.toContain('<')
})

test('sem adaptador a tela fica calma e tenta de novo, sem culpar o cliente', async () => {
  montarPausa({ ...cotaIndisponivel } as CotaFixture)
  expect(await screen.findByText(/Não consegui conferir a cota agora/)).toBeInTheDocument()
  expect(screen.getByText(/volta sozinha quando ela renovar/)).toBeInTheDocument()
})

// ---- no painel, nos dois modos, e retomada sozinha (item 2) ------------------------------------------------------------------

test.each(['automatico', 'passo-a-passo'] as const)('no painel, nos DOIS modos (%s): a cota acaba, a pausa calma aparece e a obra volta SOZINHA ao renovar', async (modo: ModoObra) => {
  const fx = criarPainelFixture({ agora: () => hoje(11, 13) })
  const cota = criarCotaFixture((esgotada) => fx.simular.pararPor(esgotada ? 'cota' : null))
  const modos = criarModoObraFixture({ agenda: modo })
  render(<TemaProvider><Painel obra={obra} painel={fx} modos={modos} cota={cota} sondagemMs={20} /></TemaProvider>)
  expect(await screen.findByText(/^54,\d\d%$/)).toBeInTheDocument()

  cota.simular.esgotar(hoje(14))
  expect(await screen.findByText('OBRA EM PAUSA · NADA A FAZER')).toBeInTheDocument()
  expect(cota.chamadas).not.toContain('retomar')

  // a hora passou mas a cota ainda não renovou: não retoma por palpite
  await new Promise((r) => setTimeout(r, 120))
  expect(cota.chamadas).not.toContain('retomar')

  // renova: volta sozinha, sem nenhum clique
  cota.simular.renovar()
  await waitFor(() => expect(cota.chamadas).toContain('retomar'))
  expect(cota.avisos.length).toBe(1)
  await waitFor(() => expect(screen.getByText(/^● Trabalhando/)).toBeInTheDocument(), { timeout: 3000 })
})

test('"Voltar ao painel" mostra o painel com o selo calmo, e a retomada segue sozinha', async () => {
  const fx = criarPainelFixture({ agora: () => hoje(11, 13) })
  const cota = criarCotaFixture((e) => fx.simular.pararPor(e ? 'cota' : null))
  const modos = criarModoObraFixture({ agenda: 'automatico' })
  render(<TemaProvider><Painel obra={obra} painel={fx} modos={modos} cota={cota} sondagemMs={20} /></TemaProvider>)
  await screen.findByText(/^54,\d\d%$/)
  cota.simular.esgotar(hoje(14))
  await userEvent.click(await screen.findByRole('button', { name: 'Voltar ao painel' }))
  expect(await screen.findByText(/^● Esperando/)).toBeInTheDocument()
  expect(screen.getByText(/NÃO É ERRO/)).toBeInTheDocument()
})

// Eduardo (01/12/2026): a cota acabou 11 vezes em 5 dias e ele usava o Claude fora do Atlas ao mesmo tempo, sem saber que é a mesma cota.
test('conta as vezes que a cota acabou nos últimos 7 dias, pelo diário da obra', async () => {
  const { vezesQueACotaAcabou } = await import('./ponte-cota')
  const agora = new Date('2026-12-01T15:00:00Z')
  const l = (dias: number, texto: string, tipo: 'parada' | 'trabalho' = 'parada') => ({ em: new Date(agora.getTime() - dias * 86_400_000).toISOString(), tipo, texto })
  expect(vezesQueACotaAcabou([
    l(1, 'Parou: a cota do seu plano do Claude acabou. Volta sozinha às 13:20.'),
    l(2, 'Parou: a cota do Claude acabou. Volta às 15:40.'),
    l(3, 'Aguardando a cota do plano', 'trabalho'),
    l(4, 'Parou sem conseguir avançar.'),
    l(9, 'Parou: a cota do seu plano do Claude acabou. Volta sozinha às 00:00.'),
  ], agora)).toBe(2)
})

test('cota acabando muitas vezes: avisa que o Claude usado fora do Atlas gasta a mesma cota', () => {
  montarPausa(criarCotaFixture(), { vezesNaSemana: 5 })
  const nota = screen.getByRole('note', { name: 'Por que a cota acaba tanto' })
  expect(nota).toHaveTextContent('A cota acabou 5 vezes nos últimos 7 dias.')
  expect(nota).toHaveTextContent(/mesma do Claude que você usa fora do Atlas/)
})

test('cota acabando poucas vezes: sem o aviso', () => {
  montarPausa(criarCotaFixture(), { vezesNaSemana: 2 })
  expect(screen.queryByRole('note', { name: 'Por que a cota acaba tanto' })).not.toBeInTheDocument()
})

test('no painel: a pausa por cota lê o diário completo e mostra o aviso quando a cota acabou muitas vezes', async () => {
  const fx = criarPainelFixture({ agora: () => hoje(11, 13) })
  const parou = { tipo: 'parada' as const, texto: 'Parou: a cota do seu plano do Claude acabou. Volta sozinha às 13:20.' }
  fx.diarioDeExemplo = [1, 2, 3, 4].map((h) => ({ ...parou, em: new Date(Date.now() - h * 3_600_000).toISOString() }))
  const cota = criarCotaFixture((esgotada) => fx.simular.pararPor(esgotada ? 'cota' : null))
  render(<TemaProvider><Painel obra={obra} painel={fx} modos={criarModoObraFixture({ agenda: 'automatico' })} cota={cota} sondagemMs={20} /></TemaProvider>)
  cota.simular.esgotar(hoje(14))
  expect(await screen.findByRole('note', { name: 'Por que a cota acaba tanto' })).toHaveTextContent('4 vezes')
})
