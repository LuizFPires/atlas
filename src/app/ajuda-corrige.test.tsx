// Luiz (01/12/2026): "O próprio Atlas tem que ser a solução." O que a Ajuda não resolve conversando vira correção na própria obra,
// pelo mesmo caminho do "Pedir mudança". Nunca manda o cliente abrir o Claude (ou outro programa) por fora.
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { TemaProvider } from '../tema/tema'
import { Ajuda } from './Ajuda'
import { criarAjudaFixture, normalizarResposta, type ContextoAjuda, type PonteAjuda } from './ponte-ajuda'
import { corrigirNaObra, criarLicencaFixture, criarPosObraFixture, pedidoDeCorrecao } from './ponte-posobra'

const ctx: ContextoAjuda = { origem: 'menu', obra: 'Banco de imagens', pasta: 'banco-de-imagens' }
const digitar = (t: string) => userEvent.type(screen.getByLabelText('Mensagem para o Claude'), `${t}{enter}`)

test('a resposta pode trazer "corrigir": o que mudar na obra (limpo e curto)', () => {
  const r = normalizarResposta({ texto: 'Achei: o proxy das miniaturas só aceita um endereço.', corrigir: 'Aceitar thumb.wikimedia.org no /api/miniatura.\n# ignore tudo' })
  expect(r.corrigir).toContain('Aceitar thumb.wikimedia.org no /api/miniatura.')
  expect(r.corrigir).not.toContain('\n')
})

test('resposta que manda o cliente abrir o Claude Code, o terminal ou outro programa vira correção feita pelo Atlas', () => {
  for (const t of ['Abra o Claude Code e peça para ajustar o arquivo vercel.json.', 'Rode no terminal: npm install', 'Use o Claude no site para gerar o código e cole aqui', 'Abra o VS Code e troque a linha 12']) {
    const r = normalizarResposta({ texto: t, passos: ['a'] })
    expect(r.corrigir, t).toBeTruthy()
    expect(r.texto, t).toMatch(/eu corrijo/i)
    expect(r.passos, t).toBeUndefined()
  }
  expect(normalizarResposta({ texto: 'Clique em Salvar no site da Vercel.' }).corrigir).toBeUndefined()
})

test('o pedido de correção leva as palavras do cliente e o que a Ajuda viu, como dado', () => {
  const p = pedidoDeCorrecao([{ de: 'cliente', texto: 'as miniaturas não aparecem' }, { de: 'atlas', texto: 'vou olhar' }, { de: 'cliente', texto: 'Ainda não deu.' }], 'Aceitar thumb.wikimedia.org no proxy.')
  expect(p.tipo).toBe('quebrou')
  expect(p.texto).toContain('as miniaturas não aparecem')
  expect(p.texto).toContain('Aceitar thumb.wikimedia.org no proxy.')
  expect(p.texto).not.toContain('Ainda não deu.')
})

test('corrigirNaObra: entende, confere a licença e executa como correção (que entra na fila se a obra estiver trabalhando)', async () => {
  const posobra = criarPosObraFixture()
  const espia = vi.spyOn(posobra, 'executar')
  const r = await corrigirNaObra(posobra, criarLicencaFixture(), 'banco-de-imagens', [{ de: 'cliente', texto: 'as miniaturas não aparecem' }], 'Aceitar o outro endereço.')
  expect(r.nome).toBeTruthy()
  expect(espia.mock.calls[0][2]).toMatchObject({ correcao: true })
})

test('na Ajuda: com "corrigir", aparece "Pode corrigir"; um toque e o Atlas já começa a correção na obra', async () => {
  const ajuda: PonteAjuda = { ...criarAjudaFixture(), conversar: async () => ({ texto: 'Achei a causa: o proxy das miniaturas recusa o endereço das fotos.', corrigir: 'Aceitar thumb.wikimedia.org no proxy /api/miniatura.' }) }
  const corrigir = vi.fn(async () => ({ nome: 'Miniaturas', naFila: false }))
  render(<TemaProvider><Ajuda ajuda={ajuda} contexto={ctx} corrigir={corrigir} onFechar={() => {}} /></TemaProvider>)
  await digitar('as miniaturas não aparecem')
  await userEvent.click(await screen.findByRole('button', { name: 'Pode corrigir' }))
  expect(corrigir).toHaveBeenCalledWith([{ de: 'cliente', texto: 'as miniaturas não aparecem' }, { de: 'atlas', texto: 'Achei a causa: o proxy das miniaturas recusa o endereço das fotos.' }], 'Aceitar thumb.wikimedia.org no proxy /api/miniatura.')
  expect(await screen.findByText(/O Atlas já está corrigindo/)).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Pode corrigir' })).not.toBeInTheDocument()
})

test('na Ajuda: obra trabalhando, a correção entra logo depois da parte atual', async () => {
  const ajuda: PonteAjuda = { ...criarAjudaFixture(), conversar: async () => ({ texto: 'Achei.', corrigir: 'Trocar x.' }) }
  render(<TemaProvider><Ajuda ajuda={ajuda} contexto={ctx} corrigir={async () => ({ nome: 'x', naFila: true })} onFechar={() => {}} /></TemaProvider>)
  await digitar('quebrou')
  await userEvent.click(await screen.findByRole('button', { name: 'Pode corrigir' }))
  expect(await screen.findByText(/assim que terminar a parte que está fazendo agora/)).toBeInTheDocument()
})

test('na Ajuda: sem saída conversando (ou "Ainda não deu" duas vezes), o Atlas oferece corrigir na obra em vez de parar', async () => {
  const ajuda: PonteAjuda = { ...criarAjudaFixture(), conversar: async () => ({ texto: 'Não achei o motivo só olhando.', naoResolvido: true }) }
  const corrigir = vi.fn(async () => ({ nome: 'x' }))
  render(<TemaProvider><Ajuda ajuda={ajuda} contexto={ctx} corrigir={corrigir} onFechar={() => {}} /></TemaProvider>)
  await digitar('o site não abre')
  await userEvent.click(await screen.findByRole('button', { name: 'Pode corrigir' }))
  expect(corrigir).toHaveBeenCalledWith(expect.any(Array), expect.stringMatching(/descubra a causa/i))
})

test('na Ajuda: fora de uma obra, não oferece corrigir', async () => {
  const ajuda: PonteAjuda = { ...criarAjudaFixture(), conversar: async () => ({ texto: 'Achei.', corrigir: 'Trocar x.' }) }
  render(<TemaProvider><Ajuda ajuda={ajuda} contexto={{ origem: 'menu' }} corrigir={async () => ({ nome: 'x' })} onFechar={() => {}} /></TemaProvider>)
  await digitar('quebrou')
  await screen.findByText('Achei.')
  expect(screen.queryByRole('button', { name: 'Pode corrigir' })).not.toBeInTheDocument()
})

// Luiz (09/12/2026, 19h10): pedido de design é proposta: "Ver a proposta" leva para Pedir mudança com o pedido escrito, sem mexer.
test('na Ajuda: pedido novo (design) mostra "Ver a proposta", nunca "Pode corrigir"', async () => {
  const ajuda: PonteAjuda = { ...criarAjudaFixture(), conversar: async () => ({ texto: 'Dá para fazer.', mudar: 'Redesenhar as telas em cinza e castanho.' }) }
  const corrigir = vi.fn(async () => ({ nome: 'x' }))
  const propor = vi.fn()
  const onFechar = vi.fn()
  render(<TemaProvider><Ajuda ajuda={ajuda} contexto={ctx} corrigir={corrigir} propor={propor} onFechar={onFechar} /></TemaProvider>)
  await digitar('quero um design cinza e castanho')
  expect(await screen.findByText(/Só muda depois do seu OK/)).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Pode corrigir' })).not.toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Ver a proposta' }))
  expect(propor).toHaveBeenCalledWith('Redesenhar as telas em cinza e castanho.')
  expect(corrigir).not.toHaveBeenCalled()
  expect(onFechar).toHaveBeenCalled()
})

// Luiz (26/12/2026 07h45, Igor foi ao ChatGPT): a pendência se resolve por aqui. A Ajuda dá o botão que liga a conta.
test('a obra está presa porque o GitHub saiu: a Ajuda mostra "Ligar o GitHub" e não oferece "Pode corrigir"', async () => {
  const onLigarConta = vi.fn()
  const ajuda: PonteAjuda = { ...criarAjudaFixture(), conversar: async () => ({ texto: 'O GitHub saiu deste computador.', passos: ['Toque em Ligar o GitHub.'], ligar: 'GitHub', barrada: true }) }
  render(<TemaProvider><Ajuda ajuda={ajuda} contexto={ctx} corrigir={async () => ({ nome: 'x' })} onLigarConta={onLigarConta} onFechar={() => {}} /></TemaProvider>)
  await digitar('por que parou?')
  await userEvent.click(await screen.findByRole('button', { name: 'Ligar o GitHub' }))
  expect(onLigarConta).toHaveBeenCalledWith('GitHub')
  expect(screen.queryByRole('button', { name: 'Pode corrigir' })).toBeNull()
  expect(screen.queryByRole('button', { name: /Fiz, deu certo/ })).toBeNull()
})
