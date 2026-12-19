import userEvent from '@testing-library/user-event'
import { render, screen, waitFor, within } from '@testing-library/react'
import { TemaProvider } from '../tema/tema'
import { AppDesktop } from './AppDesktop'
import { Retomar } from './Retomar'
import { CHAVE_COFRE } from './ativacao-api'
import { criarCofreMemoria, criarPonteFixture } from './ponte'
import { criarPainelFixture } from './ponte-painel'
import { criarCotaFixture } from './ponte-cota'
import { OBRA_PARADA_EXEMPLO, criarRetomarFixture, type PonteRetomar } from './ponte-retomar'

const ativado = (argv: string[] = []) => criarPonteFixture(argv, criarCofreMemoria({ [CHAVE_COFRE]: JSON.stringify({ token: 't', email: 'a@b.co', nome: 'Zé' }) }))
const api = { pedirCodigo: async () => ({ ok: true as const }), confirmar: async () => ({ ok: true as const, nome: 'Zé' }) }
const parada = { ...OBRA_PARADA_EXEMPLO, paradaEm: new Date(2026, 10, 17, 22, 14).toISOString() }

const abrir = (retomar: PonteRetomar, ponte = ativado(), painel = criarPainelFixture()) => {
  render(<TemaProvider><AppDesktop ponte={ponte} api={api} painel={painel} retomar={retomar} cota={criarCotaFixture()} /></TemaProvider>)
  return painel
}

test('ativado com obra em andamento: o Atlas abre em Retomar (F12), não em Minhas obras', async () => {
  abrir(criarRetomarFixture(parada))
  expect(await screen.findByRole('button', { name: 'Continuar obra' })).toBeInTheDocument()
  expect(screen.queryByRole('heading', { name: /O que você quer construir/ })).toBeNull()
})

test('ativado sem obra em andamento: abre em Minhas obras (F05)', async () => {
  abrir(criarRetomarFixture(null))
  expect(await screen.findByRole('heading', { name: /O que você quer construir, Zé\?/ })).toBeInTheDocument()
})

test('--tela=F12 sem obra em andamento cai em Minhas obras (nada para retomar)', async () => {
  abrir(criarRetomarFixture(null), ativado(['--tela=F12']))
  expect(await screen.findByRole('heading', { name: /O que você quer construir, Zé\?/ })).toBeInTheDocument()
})

test('não ativado: ativação primeiro, mesmo com obra em andamento', async () => {
  abrir(criarRetomarFixture(parada), criarPonteFixture())
  expect(await screen.findByRole('heading', { name: /Vamos ativar/ })).toBeInTheDocument()
})

test('Continuar obra: 1 clique religa a linha e chega ao painel da obra', async () => {
  const painel = criarPainelFixture()
  const retomar = criarRetomarFixture(parada, { painel })
  abrir(retomar, ativado(), painel)
  await userEvent.click(await screen.findByRole('button', { name: 'Continuar obra' }))
  await waitFor(() => expect(retomar.chamadas).toContain(`continuar:${parada.pasta}`))
  // Chegou ao painel da obra (F09) com a obra certa: dois cliques no máximo (aqui, um).
  expect(await screen.findByRole('heading', { level: 1, name: parada.nome })).toBeInTheDocument()
  expect(await screen.findByRole('region', { name: 'Avanço da obra' })).toBeInTheDocument()
  expect(painel.chamadas).toContain('continuar')
})

test('Continuar obra religa a linha pelas portas do painel (tira a pausa)', async () => {
  const painel = criarPainelFixture()
  await painel.pausar(parada.pasta)
  const retomar = criarRetomarFixture(parada, { painel })
  render(<TemaProvider><Retomar obra={parada} nome="Zé" retomar={retomar} onContinuou={() => {}} onAgoraNao={() => {}} /></TemaProvider>)
  await userEvent.click(screen.getByRole('button', { name: 'Continuar obra' }))
  await waitFor(() => expect(painel.chamadas).toContain('continuar'))
  expect((await painel.ler(parada.pasta)).pausadaPorVoce).toBe(false)
})

test('"Agora não" vai a Minhas obras sem religar nada', async () => {
  const retomar = criarRetomarFixture(parada)
  abrir(retomar)
  await userEvent.click(await screen.findByRole('button', { name: 'Agora não' }))
  expect(await screen.findByRole('heading', { name: /O que você quer construir, Zé\?/ })).toBeInTheDocument()
  expect(retomar.chamadas.some((c) => c.startsWith('continuar'))).toBe(false)
})

test('se religar falhar, a tela fica, avisa com calma e deixa tentar de novo', async () => {
  const onContinuou = vi.fn()
  let vez = 0
  const retomar: PonteRetomar = { obraEmAndamento: async () => parada, continuar: async () => { if (vez++ === 0) throw new Error('kit-indisponivel') } }
  render(<TemaProvider><Retomar obra={parada} retomar={retomar} onContinuou={onContinuou} onAgoraNao={() => {}} /></TemaProvider>)
  await userEvent.click(screen.getByRole('button', { name: 'Continuar obra' }))
  expect(await screen.findByRole('status')).toHaveTextContent(/Não consegui religar a obra\. O servidor do Atlas não entregou.*Tente de novo em alguns minutos.*código: kit-indisponivel/)
  expect(onContinuou).not.toHaveBeenCalled()
  await userEvent.click(screen.getByRole('button', { name: 'Continuar obra' }))
  await waitFor(() => expect(onContinuou).toHaveBeenCalledTimes(1))
})

// Luiz, 11/12/2026 05h25: a obra com a nuvem não é erro. A tela diz o que está acontecendo, mostra a espera e entra sozinha.
test('obra com a nuvem: sem erro, mostra a espera e continua sozinha quando a vez volta', async () => {
  const onContinuou = vi.fn()
  let vez = 0
  const retomar: PonteRetomar = { obraEmAndamento: async () => parada, continuar: async () => { if (vez++ < 2) throw new Error('obra-na-nuvem') } }
  render(<TemaProvider><Retomar obra={parada} retomar={retomar} onContinuou={onContinuou} onAgoraNao={() => {}} esperaNuvemMs={20} /></TemaProvider>)
  await userEvent.click(screen.getByRole('button', { name: 'Continuar obra' }))
  expect(await screen.findByRole('status')).toHaveTextContent(/A nuvem do seu GitHub está terminando um passo desta obra.*continua aqui sozinha/)
  expect(screen.queryByText(/Não consegui/)).toBeNull()
  expect(screen.getByRole('progressbar', { name: 'Esperando a nuvem terminar o passo' })).toBeInTheDocument()
  await waitFor(() => expect(onContinuou).toHaveBeenCalledTimes(1))
  expect(vez).toBe(3)
})

test('mostra quando parou, a obra, o progresso e o aviso do auto-início', () => {
  render(<TemaProvider><Retomar obra={parada} nome="Zé" retomar={criarRetomarFixture(parada)} onContinuou={() => {}} onAgoraNao={() => {}} agora={() => new Date(2026, 10, 18, 8, 0)} /></TemaProvider>)
  expect(screen.getByText('BOM DIA, ZÉ')).toBeInTheDocument()
  expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Sua obra parou ontem às 22h14, quando o computador foi desligado.')
  const item = screen.getByRole('listitem')
  expect(item).toHaveTextContent('Agenda da Barbearia do Zé')
  expect(item).toHaveTextContent('62%')
  expect(item).toHaveTextContent('Parou no M5 · Confirmação por WhatsApp')
  expect(screen.getByText(/Ela continua quando você abre o Atlas pelo ícone/)).toBeInTheDocument()
})

test('duas obras paradas: o aviso diz quantas, lista as duas e "Continuar todas" religa cada uma', async () => {
  const outra = { nome: 'Estoque da Loja', pasta: 'estoque-da-loja', pct: 41, etapa: null, paradaEm: parada.paradaEm }
  const painel = criarPainelFixture()
  const base = criarRetomarFixture(parada, { painel })
  const retomar: PonteRetomar = { ...base, paradas: async () => [parada, outra] }
  abrir(retomar, ativado(), painel)
  expect(await screen.findByRole('heading', { name: /Suas 2 obras pararam/ })).toBeInTheDocument()
  expect(screen.getByText('Estoque da Loja')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Continuar todas' }))
  await waitFor(() => expect(base.chamadas).toEqual(expect.arrayContaining([`continuar:${parada.pasta}`, `continuar:${outra.pasta}`])))
  expect(await screen.findByRole('heading', { level: 1, name: parada.nome })).toBeInTheDocument()
})

// Luiz, 18/12/2026 05h18: a ZOE CLINIC travou ao trazer o que a nuvem fez e o "Continuar todas" nunca chegava à Carta Viva.
test('Continuar todas: uma obra que não volta agora não segura as outras; quem pôde, continua', async () => {
  const outra = { nome: 'Carta Viva', pasta: 'carta-viva', pct: 27, etapa: null, paradaEm: parada.paradaEm }
  const continuadas: string[] = []
  const onContinuou = vi.fn()
  const retomar: PonteRetomar = { obraEmAndamento: async () => parada, continuar: async (o) => { if (o.pasta === parada.pasta) throw new Error('main-atrasada'); continuadas.push(o.pasta) } }
  render(<TemaProvider><Retomar obra={parada} outras={[outra]} retomar={retomar} onContinuou={onContinuou} onAgoraNao={() => {}} esperaNuvemMs={60_000} /></TemaProvider>)
  await userEvent.click(screen.getByRole('button', { name: 'Continuar todas' }))
  await waitFor(() => expect(onContinuou).toHaveBeenCalledWith(outra))
  expect(continuadas).toEqual(['carta-viva'])
})

test('obra que não conseguiu trazer o que a nuvem fez: diz isso (não "a nuvem está terminando") e o que fazer', async () => {
  const retomar: PonteRetomar = { obraEmAndamento: async () => parada, continuar: async () => { throw new Error('main-atrasada') } }
  render(<TemaProvider><Retomar obra={parada} retomar={retomar} onContinuou={() => {}} onAgoraNao={() => {}} esperaNuvemMs={60_000} /></TemaProvider>)
  await userEvent.click(screen.getByRole('button', { name: 'Continuar obra' }))
  expect(await screen.findByText(/não conseguiu trazer isso para este computador/)).toBeInTheDocument()
  expect(screen.queryByText(/está terminando um passo/)).toBeNull()
})

test('a nuvem andou sem o computador: o aviso diz que ela seguiu e mostra até onde chegou', () => {
  const zoe = { ...parada, nome: 'ZOE CLINIC', pct: 0, nuvem: { pct: 72, etapa: { n: 8, nome: 'Financeiro da clínica' } } }
  render(<TemaProvider><Retomar obra={zoe} retomar={criarRetomarFixture(zoe)} onContinuou={() => {}} onAgoraNao={() => {}} agora={() => new Date(2026, 10, 18, 8, 0)} /></TemaProvider>)
  expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('A ZOE CLINIC seguiu na nuvem do seu GitHub enquanto o computador estava desligado.')
  const item = screen.getByRole('listitem')
  expect(item).toHaveTextContent('72%')
  expect(item).toHaveTextContent('Na nuvem: chegou ao M8 · Financeiro da clínica')
})

// Luiz (18/12/2026 06h54): "aqui não está bonito". Cada obra numa linha limpa: o nome, a porcentagem, onde está e uma barrinha.
test('várias obras: cada uma com nome, porcentagem, onde parou (ou até onde a nuvem chegou) e a barra', () => {
  const zoe = { ...parada, nome: 'ZOE CLINIC', pct: 0, nuvem: { pct: 62, etapa: { n: 8, nome: 'Financeiro da clínica' } } }
  const carta = { nome: 'Carta Viva', pasta: 'carta-viva', pct: 27, etapa: { n: 4, nome: 'Pedido de orçamento' }, paradaEm: parada.paradaEm }
  render(<TemaProvider><Retomar obra={zoe} outras={[carta]} retomar={criarRetomarFixture(zoe)} onContinuou={() => {}} onAgoraNao={() => {}} /></TemaProvider>)
  const lista = screen.getByRole('list', { name: 'As obras' })
  const [a, b] = within(lista).getAllByRole('listitem')
  expect(within(a).getByText('ZOE CLINIC')).toBeInTheDocument()
  expect(within(a).getByText('62%')).toBeInTheDocument()
  expect(a).toHaveTextContent('Na nuvem: chegou ao M8 · Financeiro da clínica')
  expect(within(a).getByRole('progressbar')).toHaveAttribute('aria-valuenow', '62')
  expect(within(b).getByText('27%')).toBeInTheDocument()
  expect(b).toHaveTextContent('Parou no M4 · Pedido de orçamento')
})

// Luiz, 18/12/2026 19h15 (opção A): a nuvem está trabalhando na obra agora. Em vez de pedir de volta e esperar até 10 minutos,
// o primeiro botão deixa a nuvem seguir (sem esperar nada); trazer para o computador vira a segunda opção, com a espera dita.
test('nuvem trabalhando agora: diz isso, oferece deixar na nuvem primeiro e trazer para o computador depois', async () => {
  const onDeixarNaNuvem = vi.fn()
  const continuar = vi.fn(async () => {})
  const obra = { ...parada, nome: 'Carta Viva', naNuvemAgora: true }
  render(<TemaProvider><Retomar obra={obra} retomar={{ obraEmAndamento: async () => obra, continuar }} onContinuou={() => {}} onAgoraNao={() => {}} onDeixarNaNuvem={onDeixarNaNuvem} /></TemaProvider>)
  expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('A Carta Viva está andando agora na nuvem do seu GitHub.')
  expect(screen.queryByText(/quando o computador foi desligado/)).toBeNull()
  const botoes = screen.getAllByRole('button').map((b) => b.textContent)
  expect(botoes.indexOf('Deixar na nuvem')).toBeLessThan(botoes.indexOf('Trazer para o computador (até 10 minutos)'))
  await userEvent.click(screen.getByRole('button', { name: 'Deixar na nuvem' }))
  expect(onDeixarNaNuvem).toHaveBeenCalledWith(obra)
  expect(continuar).not.toHaveBeenCalled()
})

test('esperando a nuvem devolver: diz até que horas (no máximo 10 minutos)', async () => {
  const retomar: PonteRetomar = { obraEmAndamento: async () => parada, continuar: async () => { throw new Error('obra-na-nuvem') } }
  render(<TemaProvider><Retomar obra={parada} retomar={retomar} onContinuou={() => {}} onAgoraNao={() => {}} esperaNuvemMs={60_000} /></TemaProvider>)
  await userEvent.click(screen.getByRole('button', { name: 'Continuar obra' }))
  const fim = new Date(Date.now() + 10 * 60_000)
  const hora = `${fim.getHours()}h${String(fim.getMinutes()).padStart(2, '0')}`
  expect(await screen.findByRole('status')).toHaveTextContent(new RegExp(`no máximo até as ${hora}`))
})
