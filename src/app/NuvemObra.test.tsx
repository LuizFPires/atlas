// M96 partes 6, 7 e 9 no computador: onde a obra trabalha, minutos do GitHub, voltando para o computador e o jeito de trabalhar.
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { CartaoOndeTrabalha, ConfirmacaoNuvem, SeloNuvem } from './Nuvem'
import { textoMinutos, pctUsado } from './nuvem-textos'
import type { NuvemDaObra } from './ponte-nuvem'

const minutos = { total: 2000, sobrando: 1420, renova: '2027-01-01', estimado: false }

test('textos dos minutos: "1.420 de 2.000 minutos sobrando · dá para ~23 h de obra · renova dia 1º"', () => {
  expect(textoMinutos(minutos)).toBe('1.420 de 2.000 minutos sobrando · dá para ~23 h de obra · renova dia 1º')
  expect(pctUsado(minutos)).toBe(29)
  expect(textoMinutos({ ...minutos, sobrando: 40, estimado: true })).toBe('40 de 2.000 minutos sobrando · menos de 1 hora de obra · renova dia 1º · estimado')
})

test('tela 2: trabalhando agora neste computador, a chave da nuvem ligada e os minutos do GitHub', () => {
  const n: NuvemDaObra = { com: 'computador', devolvendo: false, minutos, pausada: false }
  render(<CartaoOndeTrabalha nuvem={n} onJeito={vi.fn()} />)
  const c = screen.getByRole('region', { name: 'Onde a obra está trabalhando' })
  expect(c).toHaveTextContent('Trabalhando agora: neste computador')
  expect(within(c).getByRole('switch', { name: 'Continuar na nuvem quando eu desligar' })).toHaveAttribute('aria-checked', 'true')
  expect(c).toHaveTextContent('Ligada. Com o computador desligado ou parado por 20 minutos, a nuvem do seu GitHub assume.')
  expect(c).toHaveTextContent('Você não precisa fazer nada. Pode desligar o computador quando quiser.')
  const m = screen.getByRole('region', { name: 'Minutos grátis do GitHub' })
  expect(within(m).getByRole('progressbar')).toHaveAttribute('aria-valuenow', '29')
  expect(m).toHaveTextContent('1.420 de 2.000 minutos sobrando')
})

test('na nuvem e ninguém trabalhando: a linha de cima diz onde está', () => {
  const { rerender } = render(<CartaoOndeTrabalha nuvem={{ com: 'nuvem', devolvendo: false, minutos: null, pausada: false }} onJeito={vi.fn()} />)
  expect(screen.getByRole('region', { name: 'Onde a obra está trabalhando' })).toHaveTextContent('Trabalhando agora: na nuvem do seu GitHub')
  rerender(<CartaoOndeTrabalha nuvem={{ com: null, devolvendo: false, minutos: null, pausada: false }} onJeito={vi.fn()} />)
  expect(screen.getByRole('region', { name: 'Onde a obra está trabalhando' })).toHaveTextContent('Ninguém trabalhando agora')
})

test('tela 6 no computador: a nuvem está devolvendo a obra', () => {
  render(<CartaoOndeTrabalha nuvem={{ com: 'nuvem', devolvendo: true, minutos, pausada: false }} onJeito={vi.fn()} />)
  const c = screen.getByRole('region', { name: 'Onde a obra está trabalhando' })
  expect(c).toHaveTextContent(/voltando para o computador/i)
  expect(c).toHaveTextContent('A nuvem termina a etapa que estava fazendo, guarda no GitHub e entrega a obra.')
})

test('jeito de trabalhar: a chave desliga a nuvem e liga de novo', async () => {
  const onJeito = vi.fn()
  const { rerender } = render(<CartaoOndeTrabalha nuvem={{ com: null, devolvendo: false, minutos: null, pausada: false }} onJeito={onJeito} />)
  await userEvent.click(screen.getByRole('switch', { name: 'Continuar na nuvem quando eu desligar' }))
  expect(onJeito).toHaveBeenCalledWith('computador')
  rerender(<CartaoOndeTrabalha nuvem={{ com: null, devolvendo: false, minutos: null, pausada: true }} onJeito={onJeito} />)
  const c = screen.getByRole('region', { name: 'Onde a obra está trabalhando' })
  expect(within(c).getByRole('switch', { name: 'Continuar na nuvem quando eu desligar' })).toHaveAttribute('aria-checked', 'false')
  expect(c).toHaveTextContent('Desligada. Desligou o computador, a obra espera ele ligar.')
  await userEvent.click(within(c).getByRole('switch', { name: 'Continuar na nuvem quando eu desligar' }))
  expect(onJeito).toHaveBeenLastCalledWith('nuvem')
  expect(screen.queryByRole('region', { name: 'Minutos grátis do GitHub' })).toBeNull()
})

// M156 (Luiz, 12/12/2026, 15h30): o Guilherme autorizou o GitHub e ficou "imaginando" que a nuvem estava rodando. Depois de
// autorizar, o Atlas diz com todas as letras que a nuvem está ligada na obra, e avisa quando a obra está pausada.
describe('confirmação: a nuvem está ligada nesta obra', () => {
  const base = { claude: true, github: true as boolean | null, chaves: true, onde: { com: 'computador' as const, devolvendo: false, minutos: null, pausada: false }, pausada: false }
  const abrir = (p: Partial<Parameters<typeof ConfirmacaoNuvem>[0]> = {}) => {
    const onEntendi = vi.fn(), onContinuar = vi.fn(), onLiberarGithub = vi.fn()
    render(<ConfirmacaoNuvem {...base} onEntendi={onEntendi} onContinuar={onContinuar} onLiberarGithub={onLiberarGithub} {...p} />)
    return { onEntendi, onContinuar, onLiberarGithub, c: screen.getByRole('region', { name: 'A nuvem está ligada nesta obra' }) }
  }

  test('diz que está pronto, o que isso quer dizer, o que foi conferido e onde a obra trabalha agora', async () => {
    const { c, onEntendi } = abrir()
    expect(within(c).getByRole('heading', { name: 'Pronto: a nuvem está ligada nesta obra' })).toBeInTheDocument()
    expect(c).toHaveTextContent('Pode desligar o computador quando quiser. Em 1 a 2 minutos a obra continua numa máquina do seu GitHub, e volta para cá sozinha quando você ligar de novo.')
    expect(within(within(c).getByRole('list', { name: 'O que já está pronto' })).getAllByRole('listitem').map((l) => l.textContent)).toEqual(['Claude autorizado', 'Atlas liberado no seu GitHub', 'Chaves guardadas no cofre do GitHub'])
    expect(c).toHaveTextContent('Trabalhando agora: neste computador')
    expect(c).toHaveTextContent('A nuvem só entra quando ele desligar')
    await userEvent.click(within(c).getByRole('button', { name: 'Entendi' }))
    expect(onEntendi).toHaveBeenCalledTimes(1)
  })

  test('obra pausada: avisa que pausada ela não anda nem aqui nem na nuvem e oferece continuar', async () => {
    const { c, onContinuar, onEntendi } = abrir({ pausada: true })
    expect(within(c).getByRole('alert')).toHaveTextContent('Esta obra está pausada. Pausada, ela não anda nem aqui nem na nuvem.')
    expect(c).not.toHaveTextContent('Trabalhando agora')
    await userEvent.click(within(c).getByRole('button', { name: 'Continuar a obra' }))
    expect(onContinuar).toHaveBeenCalledTimes(1)
    await userEvent.click(within(c).getByRole('button', { name: 'Deixar pausada' }))
    expect(onEntendi).toHaveBeenCalledTimes(1)
  })

  test('só marca como pronto o que está pronto: sem o Atlas liberado no GitHub, diz o que falta e dá o botão', async () => {
    const { c, onLiberarGithub } = abrir({ github: false, chaves: false })
    expect(within(c).getByRole('heading', { name: 'Falta um passo para a nuvem ligar nesta obra' })).toBeInTheDocument()
    expect(within(within(c).getByRole('list', { name: 'O que já está pronto' })).getAllByRole('listitem').map((l) => l.textContent)).toEqual(['Claude autorizado'])
    expect(c).not.toHaveTextContent('Pode desligar o computador quando quiser')
    await userEvent.click(within(c).getByRole('button', { name: 'Liberar o Atlas no meu GitHub' }))
    expect(onLiberarGithub).toHaveBeenCalledTimes(1)
  })

  test('quando não dá para saber do GitHub agora, não afirma nem nega: só não lista', () => {
    const { c } = abrir({ github: null })
    expect(within(c).getByRole('heading', { name: 'Pronto: a nuvem está ligada nesta obra' })).toBeInTheDocument()
    expect(c).not.toHaveTextContent('Atlas liberado no seu GitHub')
  })

  test('o selo "Nuvem ligada" é um aviso de situação, não um botão', () => {
    render(<SeloNuvem />)
    expect(screen.getByRole('status', { name: 'Nuvem ligada nesta obra' })).toHaveTextContent('Nuvem ligada')
  })
})

// Luiz (16/12/2026 17h29): o usuário precisa saber que deixar o computador ligado não acelera a obra. Só vale dizer isso com a
// obra em construção e a nuvem ligada: antes da construção (telas, nome) e sem a nuvem, o computador desligado faz a obra esperar.
const VELOCIDADE = 'Pode desligar o computador. Depois que a construção começa, a obra anda na mesma velocidade com ele ligado ou desligado: quem constrói é o Claude da sua assinatura.'
test('obra em construção com a nuvem ligada: avisa que o computador ligado não acelera a obra', () => {
  render(<CartaoOndeTrabalha nuvem={{ com: 'computador', devolvendo: false, minutos: null, pausada: false }} onJeito={vi.fn()} construindo />)
  expect(screen.getByRole('note', { name: 'Sobre a velocidade da obra' })).toHaveTextContent(VELOCIDADE)
})
test('sem a nuvem, com a nuvem devolvendo ou com a obra pronta: o aviso da velocidade não aparece', () => {
  const { rerender } = render(<CartaoOndeTrabalha nuvem={{ com: 'computador', devolvendo: false, minutos: null, pausada: true }} onJeito={vi.fn()} construindo />)
  expect(screen.queryByRole('note')).toBeNull()
  rerender(<CartaoOndeTrabalha nuvem={{ com: 'nuvem', devolvendo: true, minutos: null, pausada: false }} onJeito={vi.fn()} construindo />)
  expect(screen.queryByRole('note')).toBeNull()
  rerender(<CartaoOndeTrabalha nuvem={{ com: 'computador', devolvendo: false, minutos: null, pausada: false }} onJeito={vi.fn()} />)
  expect(screen.queryByRole('note')).toBeNull()
})
