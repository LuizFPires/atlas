import userEvent from '@testing-library/user-event'
import { render, screen, waitFor, within } from '@testing-library/react'
import { TemaProvider } from '../tema/tema'
import { UsarOSistema } from './UsarOSistema'
import { AbasDaObra } from './AbasDaObra'
import { ColocarNoAr } from './ColocarNoAr'
import { criarNoArFixture, type EstadoNoAr, type PessoaDaEquipe, type PonteNoAr } from './ponte-no-ar'

const obra = { nome: 'Ponto', pasta: 'ponto' }
const noArBase: EstadoNoAr = { fase: 'noar', nome: 'ponto-sistema', passos: [], achados: [], endereco: 'https://ponto-sistema.vercel.app', erro: null, avisos: [], acesso: { email: 'gui@ampla.com.br', novo: true, senha: true } }
const DONO: PessoaDaEquipe = { id: '11111111-2222-3333-4444-555555555555', email: 'gui@ampla.com.br', nome: '', papel: 'dono', voce: true, bloqueado: false, trocarSenha: false }

function ponte(extra: Partial<PonteNoAr> = {}): PonteNoAr {
  const base = criarNoArFixture()
  let equipe: PessoaDaEquipe[] = [DONO]
  return {
    ...base,
    estado: async () => structuredClone(noArBase),
    definirSenha: async () => ({ ok: true as const }),
    papeis: async () => [{ id: 'dono', nome: 'Dono', descricao: 'vê e muda tudo' }, { id: 'gerente', nome: 'Gerente', descricao: 'cuida da agenda' }, { id: 'profissional', nome: 'Profissional', descricao: 'vê os próprios horários' }],
    pessoas: async () => equipe.map((p) => ({ ...p })),
    colocarPessoa: async (_pasta, p) => {
      equipe = [...equipe, { id: 'aaaaaaaa-2222-3333-4444-555555555555', email: p.email.toLowerCase(), nome: p.nome, papel: p.papel, voce: false, bloqueado: false, trocarSenha: true }]
      return { ok: true as const, id: 'aaaaaaaa-2222-3333-4444-555555555555', senha: 'ponte-azul-farol-47' }
    },
    novaSenha: async () => ({ ok: true as const, senha: 'trilha-verde-ilha-12' }),
    tirarAcesso: async (_pasta, id) => { equipe = equipe.map((p) => (p.id === id ? { ...p, bloqueado: true } : p)); return { ok: true as const } },
    ...extra,
  }
}
const montar = (noAr: PonteNoAr, p: Partial<React.ComponentProps<typeof UsarOSistema>> = {}) =>
  render(<TemaProvider><UsarOSistema obra={obra} noAr={noAr} {...p} /></TemaProvider>)

test('duas metades: usando agora (grátis, endereço, QR, WhatsApp) e abrir para clientes (só se quiser)', async () => {
  const dominio = vi.fn()
  montar(ponte(), { onDominio: dominio, onEmails: () => {}, onLojas: () => {}, onVender: () => {} })
  const agora = await screen.findByRole('region', { name: 'Usando agora' })
  expect(within(agora).getByText('R$ 0 POR MÊS')).toBeInTheDocument()
  expect(within(agora).getByText('Seu sistema já está funcionando.')).toBeInTheDocument()
  expect(within(agora).getByText(/Não precisa pagar nada nem comprar domínio/)).toBeInTheDocument()
  expect(await within(agora).findByText('ponto-sistema.vercel.app')).toBeInTheDocument()
  expect(within(agora).getByRole('img', { name: /QR code/ })).toHaveAttribute('data-endereco', 'https://ponto-sistema.vercel.app')
  expect(within(agora).getByRole('link', { name: 'Mandar pelo WhatsApp' }).getAttribute('href')).toMatch(/^https:\/\/wa\.me\//)
  const clientes = screen.getByRole('region', { name: 'Abrir para clientes' })
  expect(within(clientes).getByText('SÓ SE VOCÊ QUISER')).toBeInTheDocument()
  expect(within(clientes).getAllByText(/nunca ao Atlas/).length).toBeGreaterThan(0)
  for (const t of ['Usar meu domínio', 'E-mails para qualquer pessoa', 'App Store e Google Play', 'Vender o Ponto para outras empresas']) expect(within(clientes).getByText(t)).toBeInTheDocument()
  expect(within(clientes).getAllByText(/Você pode fazer do seu jeito, por fora do Atlas/)).toHaveLength(4)
  const guiaDominio = within(clientes).getByText('Usar meu domínio').closest('details') as HTMLElement
  expect(within(guiaDominio).getAllByText(/Registro\.br/).length).toBeGreaterThan(0)
  await userEvent.setup().click(within(guiaDominio).getByRole('button', { name: 'Fazer pelo Atlas →' }))
  expect(dominio).toHaveBeenCalled()
  expect(screen.queryByText(/LIMITADO/)).not.toBeInTheDocument()
})

test('abrir para clientes: no ar, só aparece o que existe nesta versão', async () => {
  montar(ponte(), { onEmails: () => {} })
  await screen.findByRole('region', { name: 'Usando agora' })
  const clientes = screen.getByRole('region', { name: 'Abrir para clientes' })
  expect(within(clientes).getAllByRole('button')).toHaveLength(1)
})

test('antes de ficar pronta: explica o que vai acontecer (grátis), a equipe fica para depois e os guias já ensinam a fazer por fora', async () => {
  const emails = vi.fn()
  const pessoas = vi.fn(async () => [])
  montar(ponte({ estado: async (): Promise<EstadoNoAr> => ({ ...structuredClone(noArBase), fase: 'parado', endereco: null, acesso: undefined }), pessoas }), { lerPct: async () => 62.4, onDominio: () => {}, onEmails: emails, onLojas: () => {}, onVender: () => {} })
  const antes = await screen.findByRole('region', { name: 'Quando a obra ficar pronta' })
  expect(await within(antes).findByText('62% CONSTRUÍDO')).toBeInTheDocument()
  expect(within(antes).getByText('O seu sistema vai funcionar de graça.')).toBeInTheDocument()
  expect(within(antes).getByText('Colocar no ar')).toBeInTheDocument()
  expect(within(antes).getByText('QUANDO ESTIVER NO AR')).toBeInTheDocument()
  expect(pessoas).not.toHaveBeenCalled()
  expect(screen.queryByRole('region', { name: 'Usando agora' })).not.toBeInTheDocument()
  const clientes = screen.getByRole('region', { name: 'Abrir para clientes' })
  expect(within(clientes).getAllByText(/O Atlas ajuda nisso assim que o sistema estiver no ar/)).toHaveLength(3)
  expect(within(clientes).getAllByRole('button')).toHaveLength(1)
  await userEvent.setup().click(within(clientes).getByRole('button', { name: 'Ligar o Resend pelo Atlas →' }))
  expect(emails).toHaveBeenCalled()
})

test('pessoas da equipe na tela: o dono primeiro, marcado, com Trocar senha; sem ninguém, explica como colocar', async () => {
  montar(ponte())
  expect(await screen.findByText('Você (você)')).toBeInTheDocument()
  expect(screen.getByText('PESSOAS DA EQUIPE · 1')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Trocar senha' })).toBeInTheDocument()
  expect(screen.getByText(/Ainda só você/)).toBeInTheDocument()
})

test('dono sem senha: o cartão de criar a senha aparece em cima da equipe', async () => {
  montar(ponte({ estado: async () => ({ ...structuredClone(noArBase), acesso: { email: 'gui@ampla.com.br', novo: true, senha: false } }) }))
  expect(await screen.findByLabelText('Senha')).toBeInTheDocument()
})

test('colocar uma pessoa: papéis da obra, senha inicial mostrada uma vez e recado pronto para o WhatsApp', async () => {
  const user = userEvent.setup()
  const p = ponte()
  const colocar = vi.fn(p.colocarPessoa!)
  montar({ ...p, colocarPessoa: colocar })
  await user.click(await screen.findByRole('button', { name: '+ Colocar uma pessoa' }))
  expect(screen.getByRole('heading', { name: 'Pessoas da equipe' })).toBeInTheDocument()
  const papeis = await screen.findByRole('radiogroup', { name: 'Papel' })
  expect(within(papeis).getAllByRole('radio').map((r) => r.textContent)).toEqual(['Donovê e muda tudo', 'Gerentecuida da agenda', 'Profissionalvê os próprios horários'])
  expect(within(papeis).getByRole('radio', { name: /Gerente/ })).toHaveAttribute('aria-checked', 'true')
  const criar = screen.getByRole('button', { name: 'Criar acesso' })
  expect(criar).toBeDisabled()
  await user.type(screen.getByLabelText('Nome'), 'Rafael Souza')
  await user.type(screen.getByLabelText('E-mail'), 'rafael@ampla.com.br')
  await user.click(within(papeis).getByRole('radio', { name: /Profissional/ }))
  await user.click(criar)
  expect(colocar).toHaveBeenCalledWith('ponto', { nome: 'Rafael Souza', email: 'rafael@ampla.com.br', papel: 'profissional' })
  expect(await screen.findByText('Rafael já pode entrar.')).toBeInTheDocument()
  expect(screen.getByText('ponte-azul-farol-47')).toBeInTheDocument()
  const wpp = screen.getByRole('link', { name: 'Mandar pelo WhatsApp' }).getAttribute('href') ?? ''
  expect(decodeURIComponent(wpp)).toMatch(/Oi Rafael! Seu acesso ao Ponto: ponto-sistema\.vercel\.app · login rafael@ampla\.com\.br · senha ponte-azul-farol-47/)
  expect(screen.getByText(/mostra a senha só agora e não guarda/)).toBeInTheDocument()
  const lista = screen.getByLabelText('Quem já entra')
  await waitFor(() => expect(within(lista).getByText('Rafael Souza')).toBeInTheDocument())
  expect(within(lista).getByText('PROFISSIONAL')).toBeInTheDocument()
  expect(within(lista).getByText(/ainda vai trocar a senha/)).toBeInTheDocument()
})

test('erro ao colocar: explica em português (e-mail que já tem conta)', async () => {
  const user = userEvent.setup()
  montar(ponte({ colocarPessoa: async () => { throw new Error('pessoa-ja-existe') } }), { inicio: 'pessoas' })
  await user.type(await screen.findByLabelText('Nome'), 'Ana')
  await user.type(screen.getByLabelText('E-mail'), 'ana@x.com')
  await user.click(screen.getByRole('button', { name: 'Criar acesso' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('Esse e-mail já tem conta no seu sistema.')
})

test('nova senha e tirar acesso (com confirmação); o dono não tem esses botões', async () => {
  const user = userEvent.setup()
  const p = ponte()
  await p.colocarPessoa!('ponto', { nome: 'Eduardo', email: 'edu@ampla.com.br', papel: 'gerente' })
  const tirar = vi.fn(p.tirarAcesso!)
  montar({ ...p, tirarAcesso: tirar }, { inicio: 'pessoas' })
  const lista = await screen.findByLabelText('Quem já entra')
  await within(lista).findByText('Eduardo')
  expect(within(lista).getAllByRole('button', { name: 'Nova senha' })).toHaveLength(1)
  await user.click(within(lista).getByRole('button', { name: 'Nova senha' }))
  expect(await screen.findByText('Nova senha para Eduardo.')).toBeInTheDocument()
  expect(screen.getByText('trilha-verde-ilha-12')).toBeInTheDocument()
  await user.click(within(lista).getByRole('button', { name: 'Tirar acesso' }))
  expect(tirar).not.toHaveBeenCalled()
  await user.click(within(lista).getByRole('button', { name: 'Sim, tirar' }))
  expect(tirar).toHaveBeenCalledWith('ponto', 'aaaaaaaa-2222-3333-4444-555555555555')
  expect(await within(lista).findByText('SEM ACESSO')).toBeInTheDocument()
})

test('aba "Usar o sistema" com a obra pronta; o pontinho fica verde quando está no ar', () => {
  const { rerender } = render(<AbasDaObra nome="Ponto" atual="obra" onIr={() => {}} onCanteiro={() => {}} so="abas" pronta />)
  expect(screen.getByRole('tab', { name: /Usar o sistema/ }).querySelector('.at-abobra__pto--off')).not.toBeNull()
  rerender(<AbasDaObra nome="Ponto" atual="obra" onIr={() => {}} onCanteiro={() => {}} so="abas" comUsar />)
  expect(screen.getByRole('tab', { name: /Usar o sistema/ }).querySelector('.at-abobra__pto--off')).toBeNull()
})

test('colocar no ar: quando fica no ar, leva o cliente para "Usar o sistema"', async () => {
  const pronto = vi.fn()
  render(<TemaProvider><ColocarNoAr obra={obra} noAr={ponte()} intervaloMs={30} onPronto={pronto} /></TemaProvider>)
  await waitFor(() => expect(pronto).toHaveBeenCalled())
})

// Avisos no celular (quadro AvisosUsar, aprovado pelo Luiz em 29/11/2026).
describe('avisos aos clientes', () => {
  test('obra com avisos: o cartão mostra quantos aceitaram e abre a tela dos avisos', async () => {
    const { criarAvisosFixture } = await import('./ponte-avisos')
    const user = userEvent.setup()
    render(<TemaProvider><UsarOSistema obra={obra} noAr={ponte()} avisos={criarAvisosFixture()} /></TemaProvider>)
    const cartao = await screen.findByRole('region', { name: 'Avisos aos seus clientes' })
    expect(within(cartao).getByText(/32 aceitaram · 9 enviados hoje/)).toBeInTheDocument()
    await user.click(within(cartao).getByRole('button', { name: 'Ver e mudar os avisos' }))
    expect(await screen.findByRole('heading', { name: 'Avisos' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '← Voltar' }))
    expect(await screen.findByText('Seu sistema já está funcionando.')).toBeInTheDocument()
  })
  test('obra sem avisos: nenhum cartão de avisos', async () => {
    const { criarAvisosFixture } = await import('./ponte-avisos')
    render(<TemaProvider><UsarOSistema obra={obra} noAr={ponte()} avisos={criarAvisosFixture({ ativo: false })} /></TemaProvider>)
    await screen.findByText('Seu sistema já está funcionando.')
    expect(screen.queryByRole('region', { name: 'Avisos aos seus clientes' })).not.toBeInTheDocument()
  })
})

// Quadro CapUsar (aprovado pelo Luiz em 29/11/2026): o que o sistema tem e "Quero isso" para o que falta.
describe('o que o seu sistema tem', () => {
  test('mostra o que tem e abre o Pedir mudança já escrito para o que falta', async () => {
    const onPedir = vi.fn()
    render(<TemaProvider><UsarOSistema obra={obra} noAr={ponte()} capacidades={async () => ({ tem: ['login-usuarios', 'notificacoes', 'lgpd-basico'] })} onPedir={onPedir} /></TemaProvider>)
    const cartao = await screen.findByRole('region', { name: 'O que o seu sistema tem' })
    expect(within(within(cartao).getByRole('group', { name: 'Entrada das pessoas' })).getByText('TEM')).toBeInTheDocument()
    expect(within(within(cartao).getByRole('group', { name: 'Privacidade (LGPD)' })).getByText('TEM')).toBeInTheDocument()
    await userEvent.click(within(within(cartao).getByRole('group', { name: 'Pagamento online' })).getByRole('button', { name: 'Quero isso →' }))
    expect(onPedir).toHaveBeenCalledWith(expect.stringMatching(/Pix ou cartão/))
  })
  test('obra de antes desta escolha: o cartão não aparece', async () => {
    render(<TemaProvider><UsarOSistema obra={obra} noAr={ponte()} capacidades={async () => null} onPedir={vi.fn()} /></TemaProvider>)
    await screen.findByRole('region', { name: 'Usando agora' })
    expect(screen.queryByRole('region', { name: 'O que o seu sistema tem' })).not.toBeInTheDocument()
  })
})

// Luiz, 18/12/2026 19h39 ("é só informativo?"): com a obra a 100% e ainda fora do ar, o lado esquerdo vira AÇÃO.
test('obra pronta e fora do ar: "A obra está pronta" com o botão Colocar no ar', async () => {
  const colocar = vi.fn()
  montar(ponte({ estado: async () => ({ ...structuredClone(noArBase), fase: 'parado', endereco: null }) }), { lerPct: async () => 100, onColocarNoAr: colocar })
  const lado = await screen.findByRole('region', { name: 'A obra está pronta' })
  expect(within(lado).queryByText('Quando a obra ficar pronta')).toBeNull()
  await userEvent.click(within(lado).getByRole('button', { name: 'Colocar no ar →' }))
  expect(colocar).toHaveBeenCalled()
})
