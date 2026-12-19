// M96: onde a obra está trabalhando, no celular (telas 3 e 6 do protótipo aprovado em 07/12/2026).
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { CartaoNuvem, rotuloDoLugar } from './NuvemCelular'
import { lerEstado } from './api'

const AGORA = new Date('2026-12-07T12:00:00Z')

test('tela 3: computador desligado e a obra na nuvem — diz desde quando, em linguagem simples', () => {
  render(<CartaoNuvem nuvem={{ com: 'nuvem', desde: '2026-12-07T01:14:00Z' }} ligado={false} />)
  const c = screen.getByRole('status', { name: 'Onde a obra está trabalhando' })
  // Luiz, 11/12/2026 16h15: o que mais importa é que a obra segue normalmente; título em verde-limão como o "Testar a ideia".
  expect(c).toHaveTextContent('Obra rodando na nuvem')
  expect(screen.getByText('Obra rodando na nuvem').getAttribute('style')).toContain('var(--lime)')
  expect(c).toHaveTextContent('A obra segue andando normalmente')
  expect(c).toHaveTextContent(/Mesmo com o computador desligado, a nuvem do seu GitHub assumiu às \d{2}:\d{2}/)
  expect(c).not.toHaveTextContent('Seu computador está desligado')
})

test('tela 6: o computador ligou com a obra na nuvem — a nuvem termina o passo e devolve', () => {
  render(<CartaoNuvem nuvem={{ com: 'nuvem', desde: '2026-12-07T01:14:00Z' }} ligado />)
  const c = screen.getByRole('status', { name: 'Onde a obra está trabalhando' })
  expect(c).toHaveTextContent('Voltando para o computador')
  expect(c).toHaveTextContent('Os dois nunca trabalham ao mesmo tempo')
})

// Luiz, 11/12/2026 06h32 (protótipo aprovado): no celular, a obra no computador mostra onde está e a chave da nuvem.
test('obra no computador: diz onde trabalha agora e a chave "Nuvem quando desligar" liga e desliga', async () => {
  const acao = vi.fn(async () => {})
  render(<CartaoNuvem nuvem={{ com: 'computador', desde: null, pausada: false }} ligado acao={acao} />)
  const c = screen.getByRole('region', { name: 'Onde a obra trabalha' })
  expect(c).toHaveTextContent('Agora: no computador')
  const chave = screen.getByRole('switch', { name: 'Nuvem quando desligar' })
  expect(chave).toHaveAttribute('aria-checked', 'true')
  expect(c).toHaveTextContent('Ligada')
  await userEvent.click(chave)
  expect(acao).toHaveBeenCalledWith({ acao: 'jeito', jeito: 'computador' })
  expect(await screen.findByRole('switch', { name: 'Nuvem quando desligar' })).toHaveAttribute('aria-checked', 'false')
})

// Luiz, 11/12/2026 08h18: o cartão ficou desorganizado e dizia "ninguém trabalhando" com o topo dizendo "no notebook".
test('obra sem ninguém com a vez: só a chave (o resto da tela já diz o andamento)', () => {
  render(<CartaoNuvem nuvem={{ com: null, desde: null, pausada: false }} ligado acao={vi.fn(async () => {})} />)
  const c = screen.getByRole('region', { name: 'Onde a obra trabalha' })
  expect(c).not.toHaveTextContent('Agora:')
  expect(screen.getByRole('switch', { name: 'Nuvem quando desligar' })).toHaveAttribute('aria-checked', 'true')
  expect(screen.getByRole('switch', { name: 'Nuvem quando desligar' })).not.toHaveClass('cel-cartao')
})

test('sem a nuvem: nada aparece', () => {
  render(<CartaoNuvem nuvem={null} ligado={false} />)
  expect(screen.queryByRole('status')).toBeNull()
  expect(screen.queryByRole('switch')).toBeNull()
})

test('rótulo do topo da obra: "na nuvem" quando é a nuvem que trabalha', () => {
  expect(rotuloDoLugar({ com: 'nuvem', desde: null }, 'Construindo agora no notebook')).toBe('Trabalhando na nuvem')
  expect(rotuloDoLugar(null, 'Construindo agora no notebook')).toBe('Construindo agora no notebook')
  void AGORA
})

test('lerEstado: guarda onde cada obra trabalha e descarta o que vier estranho', () => {
  const e = lerEstado({ computador: {}, nuvem: [{ obra_id: 'agenda', com: 'nuvem', desde: '2026-12-07T01:14:00Z' }, { obra_id: 'x', com: 'marte' }, 'lixo'] })
  expect(e.nuvem).toEqual({ agenda: { com: 'nuvem', desde: '2026-12-07T01:14:00Z' }, x: { com: null, desde: null } })
})

// Luiz (16/12/2026 17h29): no celular também: computador ligado não acelera a obra (só com a obra em construção e a nuvem ligada).
const VELOCIDADE = 'Pode desligar o computador. Depois que a construção começa, a obra anda na mesma velocidade com ele ligado ou desligado: quem constrói é o Claude da sua assinatura.'
test('obra em construção: o aviso da velocidade aparece com a obra na nuvem e com a nuvem ligada no computador', () => {
  const { unmount } = render(<CartaoNuvem nuvem={{ com: 'nuvem', desde: '2026-12-07T01:14:00Z' }} ligado={false} />)
  expect(screen.getByRole('note', { name: 'Sobre a velocidade da obra' })).toHaveTextContent(VELOCIDADE)
  unmount()
  render(<CartaoNuvem nuvem={{ com: 'computador', desde: null }} ligado />)
  expect(screen.getByRole('note', { name: 'Sobre a velocidade da obra' })).toHaveTextContent(VELOCIDADE)
})
test('obra pronta ou com a nuvem desligada: sem o aviso da velocidade', () => {
  const { unmount } = render(<CartaoNuvem nuvem={{ com: 'nuvem', desde: '2026-12-07T01:14:00Z' }} ligado={false} pronta />)
  expect(screen.queryByRole('note')).toBeNull()
  unmount()
  render(<CartaoNuvem nuvem={{ com: 'computador', desde: null, pausada: true }} ligado />)
  expect(screen.queryByRole('note')).toBeNull()
})

// M156 item 4 (Luiz, 12/12/2026): a mesma confirmação do computador no app do celular, uma vez, depois de ligar a nuvem.
test('ligar a nuvem pelo celular: a obra confirma "Pronto: a nuvem está ligada nesta obra" e "Entendi" fecha', async () => {
  const acao = vi.fn(async () => {})
  const user = userEvent.setup()
  render(<CartaoNuvem nuvem={{ com: 'computador', desde: null, pausada: true }} ligado acao={acao} />)
  expect(screen.queryByRole('region', { name: 'A nuvem está ligada nesta obra' })).toBeNull()
  await user.click(screen.getByRole('switch', { name: 'Nuvem quando desligar' }))
  const conf = screen.getByRole('region', { name: 'A nuvem está ligada nesta obra' })
  expect(conf).toHaveTextContent('Pronto: a nuvem está ligada nesta obra')
  expect(conf).toHaveTextContent('Trabalhando agora: no computador')
  await user.click(within(conf).getByRole('button', { name: 'Entendi' }))
  expect(screen.queryByRole('region', { name: 'A nuvem está ligada nesta obra' })).toBeNull()
})
test('obra parada com a nuvem ligada: a confirmação avisa e oferece "Continuar a obra"', async () => {
  const onContinuar = vi.fn()
  const user = userEvent.setup()
  render(<CartaoNuvem nuvem={{ com: 'computador', desde: null, pausada: true }} ligado acao={vi.fn(async () => {})} obraParada onContinuar={onContinuar} />)
  await user.click(screen.getByRole('switch', { name: 'Nuvem quando desligar' }))
  const conf = screen.getByRole('region', { name: 'A nuvem está ligada nesta obra' })
  expect(conf).toHaveTextContent('Parada, ela não anda nem no computador nem na nuvem.')
  await user.click(within(conf).getByRole('button', { name: 'Continuar a obra' }))
  expect(onContinuar).toHaveBeenCalled()
})
