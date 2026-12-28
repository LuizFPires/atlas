import userEvent from '@testing-library/user-event'
import { render, screen, waitFor, within } from '@testing-library/react'
import { TemaProvider } from '../tema/tema'
import { ColocarNoAr } from './ColocarNoAr'
import { criarNoArFixture, explicarErro, noArIndisponivel, type EstadoNoAr, type IdPassoNoAr, type PonteNoAr } from './ponte-no-ar'
import { criarDominioFixture } from './ponte-dominio'

const obra = { nome: 'Ponto', pasta: 'ponto' }
const montar = (noAr: PonteNoAr, p: Partial<React.ComponentProps<typeof ColocarNoAr>> = {}) =>
  render(<TemaProvider><ColocarNoAr obra={obra} noAr={noAr} extra="ampla" intervaloMs={30} {...p} /></TemaProvider>)

test('obra pronta: endereço já escolhido, contas ligadas, custo zero e um botão só', async () => {
  montar(criarNoArFixture({ passoMs: 5 }))
  expect(await screen.findByText(/pontoampla\.vercel\.app/)).toBeInTheDocument()
  expect(screen.getByText('✓ GitHub · Vercel · Supabase')).toBeInTheDocument()
  expect(screen.getByText('R$ 0 (planos grátis)')).toBeInTheDocument()
  expect(screen.getByText('só este clique')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Colocar no ar →' })).toBeEnabled()
  expect(screen.queryByText(/Cartaz/)).not.toBeInTheDocument()
})

test('um clique: os passos andam sozinhos até no ar, com QR e WhatsApp', async () => {
  const user = userEvent.setup()
  montar(criarNoArFixture({ passoMs: 5 }), { onDominio: () => {}, onLojas: () => {} })
  await user.click(await screen.findByRole('button', { name: 'Colocar no ar →' }))
  await waitFor(() => expect(screen.getByText('ESTÁ NO AR · ENTREGA DAS CHAVES')).toBeInTheDocument(), { timeout: 2000 })
  const qr = screen.getByRole('img', { name: /QR code/ })
  expect(qr).toHaveAttribute('data-endereco', 'https://pontoampla.vercel.app')
  expect(screen.getByRole('link', { name: 'Mandar pelo WhatsApp' }).getAttribute('href')).toMatch(/^https:\/\/wa\.me\/\?text=.*pontoampla\.vercel\.app/)
  expect(screen.getByRole('button', { name: /Usar meu domínio/ })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: /App Store e no Google Play/ })).toBeInTheDocument()
})

test('trocar o nome: confere se está livre e mostra os livres para escolher', async () => {
  const user = userEvent.setup()
  montar(criarNoArFixture({ passoMs: 5 }))
  await user.click(await screen.findByRole('button', { name: 'trocar' }))
  const campo = screen.getByRole('textbox', { name: 'Nome do endereço' })
  await user.clear(campo)
  await user.type(campo, 'ponto')
  expect(await screen.findByText('✗ já é de outra pessoa')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: /Usar ponto e colocar no ar/ })).toBeDisabled()
  await user.click(screen.getByRole('button', { name: /ponto-equipe/ }))
  expect(await screen.findByText('✓ livre', { selector: '#noar-situacao' })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: /Usar ponto-equipe e colocar no ar/ })).toBeEnabled()
})

test('vistoria achou pontos: mostra em português e "Corrigir e continuar" segue sozinho até no ar', async () => {
  const user = userEvent.setup()
  montar(criarNoArFixture({ passoMs: 5, reprovar: true }))
  await user.click(await screen.findByRole('button', { name: 'Colocar no ar →' }))
  expect(await screen.findByText(/A VISTORIA ACHOU 2 PONTOS/)).toBeInTheDocument()
  expect(screen.getByText(/Falta a página de privacidade/)).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Corrigir e continuar →' }))
  await waitFor(() => expect(screen.getByText('ESTÁ NO AR · ENTREGA DAS CHAVES')).toBeInTheDocument(), { timeout: 3000 })
})

// Luiz (22/12/2026, protótipo "Um problema, um botão" aprovado): um destaque por vez. Conta desligada → "Religar a conta do X";
// depois de religar, o destaque vira "Já religuei: continuar". "Chamar o Claude" vira link pequeno, e a Ajuda não abre sozinha quando o conserto já está na tela.
const erroEm = (motivo: string, passo: IdPassoNoAr = 'banco'): EstadoNoAr => ({ fase: 'erro', nome: 'pontoampla', passos: [{ id: 'vistoria', estado: 'feito' }, { id: passo, estado: 'erro' }], achados: [], endereco: null, erro: { passo, motivo }, avisos: [] })
const destaques = () => screen.getAllByRole('button').filter((b) => b.classList.contains('at-noar__prim')).map((b) => b.textContent)

test('erro num passo: diz onde parou, um destaque só (religar), depois "Já religuei: continuar"', async () => {
  const user = userEvent.setup()
  const erro = erroEm('sem-conta-supabase')
  const iniciados: string[] = []
  const ponte: PonteNoAr = { ...criarNoArFixture(), estado: async () => erro, iniciar: async (_p, n) => { iniciados.push(n); return erro } }
  const ligar = vi.fn()
  const ajuda = vi.fn()
  montar(ponte, { onLigarContas: ligar, onAjuda: ajuda })
  expect(await screen.findByText(/PAROU NO PASSO: BANCO DE DADOS/)).toBeInTheDocument()
  expect(screen.getByText(explicarErro('sem-conta-supabase').frase)).toBeInTheDocument()
  expect(destaques()).toEqual(['Religar a conta do Supabase →'])
  expect(screen.queryByRole('button', { name: /Tentar de novo/ })).toBeNull()
  expect(ajuda).not.toHaveBeenCalled()
  await user.click(screen.getByRole('button', { name: 'Religar a conta do Supabase →' }))
  expect(ligar).toHaveBeenCalled()
  expect(destaques()).toEqual(['Já religuei: continuar →'])
  await user.click(screen.getByRole('button', { name: 'Já religuei: continuar →' }))
  expect(iniciados).toEqual(['pontoampla'])
  await user.click(screen.getByRole('button', { name: 'Não entendeu? Fale com o Claude' }))
  expect(ajuda).toHaveBeenCalledWith({ onde: 'colocar no ar', erro: 'sem-conta-supabase' })
})

test('erro sem conserto conhecido: só "Tentar de novo" em destaque e a Ajuda abre sozinha, como antes', async () => {
  const ajuda = vi.fn()
  montar({ ...criarNoArFixture(), estado: async () => erroEm('teste-timeout', 'teste') }, { onAjuda: ajuda, onLigarContas: vi.fn() })
  await screen.findByText(/PAROU NO PASSO/)
  expect(destaques()).toEqual(['Tentar de novo →'])
  expect(screen.getByRole('button', { name: 'Não deu? Fale com o Claude' })).toBeInTheDocument()
  await waitFor(() => expect(ajuda).toHaveBeenCalledWith({ onde: 'colocar no ar', erro: 'teste-timeout' }))
})

test('erro que o Atlas corrige: só "Corrigir e continuar", sem "Tentar de novo" (que repetiria o mesmo erro)', async () => {
  const ajuda = vi.fn()
  montar({ ...criarNoArFixture(), estado: async () => erroEm('vercel-build', 'publicar') }, { onAjuda: ajuda })
  await screen.findByText(/PAROU NO PASSO/)
  expect(destaques()).toEqual(['Corrigir e continuar →'])
  expect(screen.queryByRole('button', { name: /Tentar de novo/ })).toBeNull()
  expect(ajuda).not.toHaveBeenCalled()
})

test('limite grátis do Supabase: só "Mudar o plano" em destaque; depois, "Já mudei: continuar"', async () => {
  const user = userEvent.setup()
  montar({ ...criarNoArFixture(), estado: async () => erroEm('supabase-limite-gratis') }, { onGuiaSupabasePlano: vi.fn(), onAjuda: vi.fn() })
  await screen.findByText(/PAROU NO PASSO/)
  expect(destaques()).toEqual(['Mudar o plano do Supabase (passo a passo) →'])
  await user.click(screen.getByRole('button', { name: /Mudar o plano do Supabase/ }))
  expect(destaques()).toEqual(['Já mudei: continuar →'])
})

test('cobrança desligada: o destaque é ligar o Asaas; o Stripe fica como escolha discreta', async () => {
  montar({ ...criarNoArFixture(), estado: async () => erroEm('pagamento-desligado', 'publicar') }, { onLigarConta: vi.fn(), onAjuda: vi.fn() })
  await screen.findByText(/PAROU NO PASSO/)
  expect(destaques()).toEqual(['Criar e ligar o Asaas →'])
  expect(screen.getByRole('button', { name: 'Prefiro o Stripe →' })).toBeInTheDocument()
})

test('sem adaptador: não finge que publicou', async () => {
  montar(noArIndisponivel)
  expect(await screen.findByText(/não está ligada neste computador/)).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Colocar no ar →' })).toBeDisabled()
})

test('explicarErro: conta certa para religar', () => {
  expect(explicarErro('vercel-deploy').conta).toBe('vercel')
  expect(explicarErro('teste-falhou').frase).toMatch(/não diz que está no ar/)
})

test('domínio próprio (M57): abre ao lado do prédio e, no ar, o QR e o WhatsApp passam para o endereço novo', async () => {
  const user = userEvent.setup()
  montar(criarNoArFixture({ passoMs: 5 }), { dominio: criarDominioFixture({ passoMs: 5 }), abrirRegistro: async () => {} })
  await user.click(await screen.findByRole('button', { name: 'Colocar no ar →' }))
  await user.click(await screen.findByRole('button', { name: /Usar meu domínio/ }, { timeout: 2000 }))
  await user.type(screen.getByRole('textbox', { name: 'Seu domínio' }), 'pontoampla.com.br')
  await user.click(screen.getByRole('button', { name: /Conferir e ligar/ }))
  await user.click(await screen.findByRole('button', { name: 'Voltar' }, { timeout: 3000 }))
  await waitFor(() => expect(screen.getByRole('img', { name: /QR code/ })).toHaveAttribute('data-endereco', 'https://pontoampla.com.br'))
  expect(screen.getByRole('link', { name: 'Mandar pelo WhatsApp' }).getAttribute('href')).toMatch(/pontoampla\.com\.br/)
})

test('"Corrigir e continuar" falhou: diz o motivo de verdade, não um "tente de novo" genérico', async () => {
  const casos: [string, RegExp][] = [
    ['sem-licenca', /licença/i],
    ['plan-invalido', /plano de construção da obra/i],
    ['obra-com-config-suspeita', /arquivo de configuração que o Atlas não criou/i],
    ['kit-indisponivel', /servidor do Atlas não entregou/i],
  ]
  for (const [codigo, texto] of casos) {
    const user = userEvent.setup()
    const base = criarNoArFixture({ passoMs: 5, reprovar: true })
    const { unmount } = montar({ ...base, corrigir: async () => { throw new Error(codigo) } })
    await user.click(await screen.findByRole('button', { name: 'Colocar no ar →' }))
    await user.click(await screen.findByRole('button', { name: 'Corrigir e continuar →' }))
    expect(await screen.findByText(texto)).toBeInTheDocument()
    expect(screen.queryByText(/Tente de novo em instantes/)).not.toBeInTheDocument()
    unmount()
  }
})

test('correção travou porque outra obra está trabalhando: espera a vez e corrige sozinho, sem novo clique', async () => {
  const user = userEvent.setup()
  const base = criarNoArFixture({ passoMs: 5, reprovar: true })
  let tentativas = 0
  montar({ ...base, corrigir: async (p) => { tentativas++; if (tentativas < 3) throw new Error('ja-rodando'); return base.corrigir(p) } })
  await user.click(await screen.findByRole('button', { name: 'Colocar no ar →' }))
  await user.click(await screen.findByRole('button', { name: 'Corrigir e continuar →' }))
  expect(await screen.findByText(/Assim que ela terminar, o Atlas corrige sozinho/)).toBeInTheDocument()
  await waitFor(() => expect(screen.getByText('ESTÁ NO AR · ENTREGA DAS CHAVES')).toBeInTheDocument(), { timeout: 3000 })
  expect(tentativas).toBe(3)
})

test('correção travou porque a obra está num passo na nuvem do GitHub: espera a nuvem devolver e corrige sozinho (Guilherme, 14/12/2026)', async () => {
  const user = userEvent.setup()
  const base = criarNoArFixture({ passoMs: 5, reprovar: true })
  let tentativas = 0
  montar({ ...base, corrigir: async (p) => { tentativas++; if (tentativas < 2) throw new Error('obra-na-nuvem'); return base.corrigir(p) } }, { intervaloMs: 10 })
  await user.click(await screen.findByRole('button', { name: 'Colocar no ar →' }))
  await user.click(await screen.findByRole('button', { name: 'Corrigir e continuar →' }))
  expect(await screen.findByText(/terminando um passo na nuvem do seu GitHub\. Assim que ela devolver, o Atlas corrige sozinho/)).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Tentar de novo' })).not.toBeInTheDocument()
  await waitFor(() => expect(screen.getByText('ESTÁ NO AR · ENTREGA DAS CHAVES')).toBeInTheDocument(), { timeout: 3000 })
  expect(tentativas).toBe(2)
})

test('correção travou de outro jeito: o cliente destrava pelo app (tentar de novo ou pedir ao Atlas), sem esperar versão nova', async () => {
  const user = userEvent.setup()
  const base = criarNoArFixture({ passoMs: 5, reprovar: true })
  const ajudas: { onde: string; erro?: string }[] = []
  let falhar = true
  montar({ ...base, corrigir: async (p) => { if (falhar) throw new Error('claude-falhou'); return base.corrigir(p) } }, { onAjuda: (c) => ajudas.push(c) })
  await user.click(await screen.findByRole('button', { name: 'Colocar no ar →' }))
  await user.click(await screen.findByRole('button', { name: 'Corrigir e continuar →' }))
  await user.click(await screen.findByRole('button', { name: 'Pedir ao Atlas para destravar' }))
  expect(ajudas).toEqual([{ onde: 'a correção que a vistoria pediu antes de publicar', erro: 'claude-falhou' }])
  falhar = false
  await user.click(screen.getByRole('button', { name: 'ou tentar de novo' }))
  await waitFor(() => expect(screen.getByText('ESTÁ NO AR · ENTREGA DAS CHAVES')).toBeInTheDocument(), { timeout: 3000 })
})

test('"Colocar no ar" travou no começo: motivo real e "Pedir ao Atlas para destravar"', async () => {
  const user = userEvent.setup()
  const base = criarNoArFixture({ passoMs: 5 })
  const ajudas: { onde: string; erro?: string }[] = []
  montar({ ...base, iniciar: async () => { throw new Error('sem-licenca') } }, { onAjuda: (c) => ajudas.push(c) })
  await user.click(await screen.findByRole('button', { name: 'Colocar no ar →' }))
  expect(await screen.findByText(/licença deste computador/)).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Pedir ao Atlas para destravar' }))
  expect(ajudas).toEqual([{ onde: 'o começo da publicação', erro: 'sem-licenca' }])
})

test('banco parou: cada motivo do Supabase vira a frase certa e o código aparece (26/11/2026, Ponto: "não terminou de preparar" escondia a causa)', () => {
  expect(explicarErro('supabase-limite-gratis').frase).toMatch(/2 bancos/)
  expect(explicarErro('supabase-401').conta).toBe('supabase')
  expect(explicarErro('supabase-403').conta).toBe('supabase')
  expect(explicarErro('supabase-migrations').frase).toMatch(/tabelas/)
  expect(explicarErro('supabase-link').frase).toMatch(/conectar/)
  expect(explicarErro('supabase-funcoes').frase).toMatch(/funções/)
  expect(explicarErro('supabase-demorou').frase).toMatch(/demor/)
  expect(explicarErro('supabase-429').fazer).toMatch(/minuto/)
})

test('erro num passo mostra o código técnico pequeno, para o Atlas saber exatamente o que houve', async () => {
  const erro: EstadoNoAr = { fase: 'erro', nome: 'ponto', passos: [{ id: 'vistoria', estado: 'feito' }, { id: 'banco', estado: 'erro' }, { id: 'publicar', estado: 'falta' }, { id: 'github', estado: 'falta' }, { id: 'teste', estado: 'falta' }, { id: 'celular', estado: 'falta' }], achados: [], endereco: null, erro: { passo: 'banco', motivo: 'supabase-migrations' }, avisos: [] }
  montar({ ...criarNoArFixture(), estado: async () => erro })
  expect(await screen.findByText('código: supabase-migrations')).toBeInTheDocument()
})

test('antes de colocar no ar: a conta do Supabase já tem 2 bancos ativos → avisa na tela o limite grátis e o que fazer, antes de travar', async () => {
  montar({ ...criarNoArFixture(), conferirAntes: async () => ({ precisaBanco: true, bancoNovo: true, contaLigada: true, bancosAtivos: 2 }) })
  const aviso = await screen.findByRole('alert')
  expect(aviso).toHaveTextContent(/já tem 2 bancos ativos/)
  expect(aviso).toHaveTextContent(/conta grátis.*limite é 2/)
  expect(aviso).toHaveTextContent(/mude a sua conta do Supabase para o plano pago/)
})

// Luiz (21/12/2026 17h48): no limite grátis, o Atlas avisa que é preciso mudar de plano e mostra o passo a passo.
test('limite grátis do Supabase: o botão abre o passo a passo para mudar o plano', async () => {
  const guia = vi.fn()
  montar({ ...criarNoArFixture(), conferirAntes: async () => ({ precisaBanco: true, bancoNovo: true, contaLigada: true, bancosAtivos: 2 }) }, { onGuiaSupabasePlano: guia })
  await userEvent.click(await screen.findByRole('button', { name: /Mudar o plano do Supabase/ }))
  expect(guia).toHaveBeenCalled()
})

// Luiz, 08/12/2026: 20 bancos numa organização paga do Supabase e o Atlas dizia "limite grátis = 2".
test('antes de colocar no ar: organização paga do Supabase não trava nem fala em limite grátis', async () => {
  montar({ ...criarNoArFixture(), conferirAntes: async () => ({ precisaBanco: true, bancoNovo: true, contaLigada: true, bancosAtivos: 20, supabasePago: true }) })
  expect(await screen.findByText(/A sua organização do Supabase é paga: este sistema cria mais 1 banco nela/)).toBeInTheDocument()
  expect(screen.queryByRole('alert')).toBeNull()
  expect(screen.queryByText(/conta grátis/)).toBeNull()
})

test('antes de colocar no ar: conta do Supabase não ligada → diz e oferece religar; com folga → mostra quantos bancos usa', async () => {
  const user = userEvent.setup()
  const ligar = vi.fn()
  const { unmount } = montar({ ...criarNoArFixture(), conferirAntes: async () => ({ precisaBanco: true, bancoNovo: true, contaLigada: false, bancosAtivos: null }) }, { onLigarContas: ligar })
  expect(await screen.findByText(/precisa de um banco de dados na sua conta do Supabase, e ela não está ligada/)).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Ligar a conta do Supabase' }))
  expect(ligar).toHaveBeenCalled()
  unmount()
  montar({ ...criarNoArFixture(), conferirAntes: async () => ({ precisaBanco: true, bancoNovo: true, contaLigada: true, bancosAtivos: 1 }) })
  expect(await screen.findByText(/Você usa 1 de 2 bancos da conta grátis do Supabase/)).toBeInTheDocument()
})

test('conta do Supabase não ligada: a linha "Contas" não mostra ✓ (não diz que está tudo ligado quando não está)', async () => {
  montar({ ...criarNoArFixture(), conferirAntes: async () => ({ precisaBanco: true, bancoNovo: true, contaLigada: false, bancosAtivos: null }) })
  expect(await screen.findByText('GitHub · Vercel · Supabase (falta ligar)')).toBeInTheDocument()
  expect(screen.queryByText('✓ GitHub · Vercel · Supabase')).not.toBeInTheDocument()
})

test('erro num passo: o que houve no título e o que fazer logo abaixo', async () => {
  const erro: EstadoNoAr = { fase: 'erro', nome: 'ponto', passos: [{ id: 'vistoria', estado: 'feito' }, { id: 'banco', estado: 'erro' }, { id: 'publicar', estado: 'falta' }, { id: 'github', estado: 'falta' }, { id: 'teste', estado: 'falta' }, { id: 'celular', estado: 'falta' }], achados: [], endereco: null, erro: { passo: 'banco', motivo: 'supabase-limite-gratis' }, avisos: [] }
  montar({ ...criarNoArFixture(), estado: async () => erro })
  expect(await screen.findByText('A sua conta grátis do Supabase já tem 2 bancos ativos, e o limite do plano grátis é 2.')).toBeInTheDocument()
  expect(screen.getByText(/mude a sua conta do Supabase para o plano pago/)).toBeInTheDocument()
})

test('erro que é defeito da obra (tabelas do banco): botão "Corrigir e continuar" manda para a linha, e o erro técnico fica à mão', async () => {
  const user = userEvent.setup()
  const erro: EstadoNoAr = { fase: 'erro', nome: 'ponto', passos: [{ id: 'vistoria', estado: 'feito' }, { id: 'banco', estado: 'erro' }, { id: 'publicar', estado: 'falta' }, { id: 'github', estado: 'falta' }, { id: 'teste', estado: 'falta' }, { id: 'celular', estado: 'falta' }], achados: [], endereco: null, erro: { passo: 'banco', motivo: 'supabase-migrations', detalhe: 'ERROR: relation "public.funcionarios" does not exist (SQLSTATE 42P01)' }, avisos: [] }
  let corrigiu = 0
  montar({ ...criarNoArFixture(), estado: async () => (corrigiu ? { ...erro, fase: 'corrigindo', erro: null } : erro), corrigir: async () => { corrigiu++; return { ...erro, fase: 'corrigindo', erro: null } } })
  await user.click(await screen.findByText('Ver o erro técnico'))
  expect(screen.getByText(/relation "public\.funcionarios" does not exist/)).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Corrigir e continuar →' }))
  expect(corrigiu).toBe(1)
})

// Achado em 26/11/2026 (Guilherme sem cota do Claude): a tela dizia "defeito do Atlas". Agora diz o que houve e que continua sozinho.
test('cota do Claude acabou durante a publicação: a tela diz que está esperando a cota e que continua sozinho', async () => {
  const passos: EstadoNoAr['passos'] = [{ id: 'vistoria', estado: 'agora' }, { id: 'banco', estado: 'falta' }, { id: 'publicar', estado: 'falta' }, { id: 'github', estado: 'falta' }, { id: 'teste', estado: 'falta' }, { id: 'celular', estado: 'falta' }]
  const esperando: EstadoNoAr = { fase: 'rodando', nome: 'ponto', passos, achados: [], endereco: null, erro: null, avisos: [], esperandoCota: true }
  montar({ ...criarNoArFixture(), estado: async () => esperando })
  expect(await screen.findByText(/A cota do seu plano do Claude acabou por agora/)).toBeInTheDocument()
  expect(screen.getByText(/continua sozinho de onde parou quando a cota renovar/)).toBeInTheDocument()
})

test('cota do Claude que não renovou no prazo: erro explicado (não "defeito do Atlas")', async () => {
  const erro: EstadoNoAr = { fase: 'erro', nome: 'ponto', passos: [{ id: 'vistoria', estado: 'erro' }, { id: 'banco', estado: 'falta' }, { id: 'publicar', estado: 'falta' }, { id: 'github', estado: 'falta' }, { id: 'teste', estado: 'falta' }, { id: 'celular', estado: 'falta' }], achados: [], endereco: null, erro: { passo: 'vistoria', motivo: 'claude-cota' }, avisos: [] }
  montar({ ...criarNoArFixture(), estado: async () => erro })
  expect(await screen.findByText('A cota do seu plano do Claude acabou por agora.')).toBeInTheDocument()
  expect(screen.queryByText(/defeito do Atlas/)).not.toBeInTheDocument()
})

test('publicando: sem bolinha girando; a etapa de agora tem anel, barra com o que faz e %, avanço total, diário e o painel grande opcional', async () => {
  const T = Date.now()
  const estado: EstadoNoAr = {
    fase: 'rodando', nome: 'pontoampla', achados: [], endereco: null, erro: null, avisos: [],
    passos: [{ id: 'vistoria', estado: 'feito' }, { id: 'banco', estado: 'feito' }, { id: 'publicar', estado: 'agora' }, { id: 'github', estado: 'falta' }, { id: 'teste', estado: 'falta' }, { id: 'acesso', estado: 'falta' }, { id: 'celular', estado: 'falta' }],
    sub: { texto: 'Gravando o endereço do banco · 1 de 2', pct: 10, costume: null, inicio: T - 5000, noticia: T - 2000 },
    duracoes: { vistoria: 108_000, banco: 125_000 },
    diario: [{ hora: '2026-11-27T08:40:31Z', texto: 'Banco pronto.' }, { hora: '2026-11-27T08:40:58Z', texto: 'Endereço do banco gravado na Vercel.' }],
  }
  const noAr: PonteNoAr = { ...criarNoArFixture(), estado: async () => structuredClone(estado) }
  const user = userEvent.setup()
  const { container } = montar(noAr)
  expect(await screen.findByRole('progressbar', { name: 'Publicando na sua conta Vercel' })).toHaveAttribute('aria-valuenow', '10')
  expect(screen.getByText('Gravando o endereço do banco · 1 de 2')).toBeInTheDocument()
  expect(screen.getByText(/Última notícia da Vercel há/)).toBeInTheDocument()
  expect(screen.getByText('1 MIN 48 S')).toBeInTheDocument()
  expect(screen.getByRole('progressbar', { name: 'Avanço total' })).toHaveAttribute('aria-valuenow', '30') // 2 de 7 etapas + 10% da terceira
  expect(screen.getByText('05:40:58')).toBeInTheDocument()
  expect(container.querySelector('[class*="gira"]')).toBeNull()
  await user.click(screen.getByRole('button', { name: 'Painel de acompanhamento' }))
  const painel = screen.getByRole('region', { name: 'Painel de acompanhamento' })
  expect(painel).toHaveTextContent('Banco pronto.')
  expect(painel).toHaveTextContent('Endereço do banco gravado na Vercel.')
  await user.click(screen.getByRole('button', { name: '← Voltar para a obra' }))
  expect(screen.queryByRole('region', { name: 'Painel de acompanhamento' })).not.toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Painel de acompanhamento' })).toBeInTheDocument()
})

// Guilherme, 28/11/2026: "não funcionou o reset de senha". A senha do dono é criada aqui, sem e-mail.
test('no ar: o dono cria a senha no próprio Atlas (8 letras, as duas iguais) e vê "Senha criada" com o botão para abrir o sistema', async () => {
  const user = userEvent.setup()
  const noar: EstadoNoAr = { fase: 'noar', nome: 'pontoampla', passos: [], achados: [], endereco: 'https://pontoampla.vercel.app', erro: null, avisos: [], acesso: { email: 'gui@exemplo.com', novo: true, senha: false } }
  const senhas: string[] = []
  montar({ ...criarNoArFixture(), estado: async () => noar, definirSenha: async (_p: string, s: string) => { senhas.push(s); return { ok: true as const } } })
  const card = await screen.findByRole('region', { name: 'Seu acesso' })
  expect(card).toHaveTextContent('gui@exemplo.com')
  expect(card).not.toHaveTextContent('Esqueci minha senha')
  const salvar = within(card).getByRole('button', { name: 'Salvar senha' })
  await user.type(within(card).getByLabelText('Senha'), 'curta')
  expect(salvar).toBeDisabled()
  await user.clear(within(card).getByLabelText('Senha'))
  await user.type(within(card).getByLabelText('Senha'), 'pontodaampla26')
  await user.type(within(card).getByLabelText('Repita a senha'), 'pontodaampla2')
  expect(salvar).toBeDisabled()
  await user.type(within(card).getByLabelText('Repita a senha'), '6')
  await user.click(salvar)
  expect(senhas).toEqual(['pontodaampla26'])
  const ok = await screen.findByRole('region', { name: 'Seu acesso' })
  expect(ok).toHaveTextContent('Senha criada.')
  expect(within(ok).getByRole('link', { name: 'Abrir o sistema ↗' })).toHaveAttribute('href', 'https://pontoampla.vercel.app')
  await user.click(within(ok).getByRole('button', { name: 'Trocar a senha' }))
  expect(screen.getByText('Escolha a nova senha.')).toBeInTheDocument()
})

test('no ar com a senha já criada: mostra direto "Senha criada"; erro ao salvar é explicado', async () => {
  const noar: EstadoNoAr = { fase: 'noar', nome: 'pontoampla', passos: [], achados: [], endereco: 'https://pontoampla.vercel.app', erro: null, avisos: [], acesso: { email: 'gui@exemplo.com', novo: true, senha: true } }
  montar({ ...criarNoArFixture(), estado: async () => noar, definirSenha: async () => { throw new Error('supabase-sem-chave') } })
  const card = await screen.findByRole('region', { name: 'Seu acesso' })
  expect(card).toHaveTextContent('Senha criada.')
  const user = userEvent.setup()
  await user.click(within(card).getByRole('button', { name: 'Trocar a senha' }))
  const c2 = screen.getByRole('region', { name: 'Seu acesso' })
  await user.type(within(c2).getByLabelText('Senha'), 'pontodaampla26')
  await user.type(within(c2).getByLabelText('Repita a senha'), 'pontodaampla26')
  await user.click(within(c2).getByRole('button', { name: 'Salvar senha' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('Supabase não está ligada')
})

test('a Vercel bloqueou pelo autor das mudanças: explica sem mandar mexer no GitHub', () => {
  const e = explicarErro('vercel-bloqueado')
  expect(e.frase).toMatch(/não reconheceu quem assinou/)
  expect(e.fazer).toMatch(/não precisa mexer no GitHub/)
})

test('no ar: o cartão "E-mails do sistema" diz que está limitado e oferece ligar o Resend; ligado mostra o remetente', async () => {
  const user = userEvent.setup()
  const onLigarContas = vi.fn()
  const base: EstadoNoAr = { fase: 'noar', nome: 'p', passos: [], achados: [], endereco: 'https://p.vercel.app', erro: null, avisos: [], acesso: { email: 'gui@exemplo.com', novo: true, senha: true } }
  const { unmount } = montar({ ...criarNoArFixture(), estado: async () => base }, { onLigarContas })
  const card = await screen.findByRole('region', { name: 'E-mails do sistema' })
  expect(card).toHaveTextContent('LIMITADO')
  await user.click(within(card).getByRole('button', { name: 'Ligar o Resend →' }))
  expect(onLigarContas).toHaveBeenCalled()
  unmount()
  montar({ ...criarNoArFixture(), estado: async () => ({ ...base, email: { dominio: 'ampla.com.br' } }) })
  expect(await screen.findByRole('region', { name: 'E-mails do sistema' })).toHaveTextContent('nao-responda@ampla.com.br')
})

// Guilherme (28/11/2026): obra já publicada, pronta de novo com mudanças; "Publicar" dizia que já estava no ar.
describe('obra já publicada com versão nova', () => {
  const o = { nome: 'Ponto', pasta: 'ponto' }
  test('oferece publicar a versão nova em vez de pular para "Usar o sistema"', async () => {
    const noAr = criarNoArFixture({ passoMs: 1, noArCom: { pasta: 'ponto', endereco: 'https://ponto.vercel.app', novidade: true } })
    const iniciar = vi.spyOn(noAr, 'iniciar')
    const onPronto = vi.fn()
    render(<TemaProvider><ColocarNoAr obra={o} noAr={noAr} onVoltar={vi.fn()} onPronto={onPronto} intervaloMs={5} /></TemaProvider>)
    const card = await screen.findByRole('region', { name: 'Versão nova para publicar' })
    expect(within(card).getByText(/ponto\.vercel\.app é a versão anterior/)).toBeInTheDocument()
    expect(onPronto).not.toHaveBeenCalled()
    await userEvent.click(within(card).getByRole('button', { name: 'Publicar a versão nova →' }))
    expect(iniciar).toHaveBeenCalledWith('ponto', 'ponto')
    await waitFor(() => expect(onPronto).toHaveBeenCalled(), { timeout: 3000 }) // publicou: agora sim vai para "Usar o sistema"
  })

  test('sem versão nova: vai direto para "Usar o sistema", como antes', async () => {
    const noAr = criarNoArFixture({ noArCom: { pasta: 'ponto', endereco: 'https://ponto.vercel.app', novidade: false } })
    const onPronto = vi.fn()
    render(<TemaProvider><ColocarNoAr obra={o} noAr={noAr} onVoltar={vi.fn()} onPronto={onPronto} /></TemaProvider>)
    await waitFor(() => expect(onPronto).toHaveBeenCalled())
    expect(screen.queryByRole('region', { name: 'Versão nova para publicar' })).toBeNull()
  })
})

// O robô (Fly.io, o funcionário dos fundos; Luiz, 29/11/2026, quadro FlyNoAr).
describe('o robô no Fly.io', () => {
  test('obra sem robô: o passo do Fly.io não aparece', async () => {
    const user = userEvent.setup()
    montar(criarNoArFixture({ passoMs: 5 }))
    await user.click(await screen.findByRole('button', { name: 'Colocar no ar →' }))
    expect(screen.queryByText('O robô na sua conta do Fly.io')).not.toBeInTheDocument()
  })
  test('obra com robô e o Fly.io não ligado: avisa antes e oferece criar e ligar só o Fly.io', async () => {
    const user = userEvent.setup()
    const onLigarConta = vi.fn()
    montar({ ...criarNoArFixture(), conferirAntes: async () => ({ precisaBanco: false, bancoNovo: false, contaLigada: true, bancosAtivos: null, precisaRobo: true, roboLigado: false }) }, { onLigarConta })
    const aviso = await screen.findByRole('alert')
    expect(aviso).toHaveTextContent(/robô.*Fly\.io/)
    await user.click(within(aviso).getByRole('button', { name: 'Criar e ligar o Fly.io →' }))
    expect(onLigarConta).toHaveBeenCalledWith('fly')
  })
  test('parou porque o Fly.io não está ligado: explica e oferece criar e ligar', async () => {
    const user = userEvent.setup()
    const onLigarConta = vi.fn()
    const erro: EstadoNoAr = { fase: 'erro', nome: 'ponto', passos: [{ id: 'robo', estado: 'erro' }], achados: [], endereco: null, erro: { passo: 'robo', motivo: 'fly-desligado' }, avisos: [] }
    montar({ ...criarNoArFixture(), estado: async () => erro }, { onLigarConta })
    expect(await screen.findByText(/PAROU NO PASSO: O ROBÔ NA SUA CONTA DO FLY\.IO/)).toBeInTheDocument()
    expect(screen.getByText(explicarErro('fly-desligado').frase)).toBeInTheDocument()
    expect(screen.getByRole('listitem', { name: /O robô na sua conta do Fly\.io: parou aqui/ })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Criar e ligar o Fly.io →' }))
    expect(onLigarConta).toHaveBeenCalledWith('fly')
  })
  // Luiz (26/12/2026 21h44, FIO): "já criei a conta no fly.io, já coloquei o token e ainda fica assim". Voltando das contas, a tela
  // mostrava o erro velho e só oferecia ligar de novo.
  test('voltou das contas com o Fly.io ligado: diz que está ligado e o botão continua a publicação', async () => {
    const erro: EstadoNoAr = { fase: 'erro', nome: 'ponto', passos: [{ id: 'robo', estado: 'erro' }], achados: [], endereco: null, erro: { passo: 'robo', motivo: 'fly-desligado' }, avisos: [] }
    const iniciar = vi.fn(async () => erro)
    montar({ ...criarNoArFixture(), estado: async () => erro, iniciar, conferirAntes: async () => ({ precisaBanco: false, bancoNovo: false, contaLigada: true, bancosAtivos: null, precisaRobo: true, roboLigado: true }) }, { onLigarConta: vi.fn() })
    expect(await screen.findByText('O Fly.io já está ligado. Falta só continuar.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Criar e ligar o Fly.io →' })).toBeNull(); expect(screen.queryByText(/código:/)).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Já liguei: continuar →' }))
    expect(iniciar).toHaveBeenCalled()
  })
})

// Pagamento da obra (30/11/2026): a conta (Asaas ou Stripe) só aparece quando a obra cobra.
describe('a conta do pagamento', () => {
  // Luiz, 08/12/2026: todo sistema começa grátis (fase de teste com a equipe); a cobrança se liga depois, quando ele quiser.
  test('obra que cobra e a conta não ligada: vai ao ar sem cobrança (não trava) e deixa ligar a cobrança se quiser', async () => {
    const user = userEvent.setup()
    const onLigarConta = vi.fn()
    montar({ ...criarNoArFixture(), conferirAntes: async () => ({ precisaBanco: true, bancoNovo: false, contaLigada: true, bancosAtivos: null, precisaPagamento: true, pagamentoLigado: false }) }, { onLigarConta })
    const cobranca = await screen.findByRole('region', { name: 'Cobrança' })
    expect(cobranca).toHaveTextContent('Começa sem cobrança: o sistema vai ao ar de graça para você testar com a sua equipe.')
    expect(cobranca).toHaveTextContent('Quando estiver pronto para vender, ligue a cobrança e coloque no ar de novo.')
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.getByRole('button', { name: /Colocar no ar/ })).toBeEnabled()
    await user.click(within(cobranca).getByRole('button', { name: 'Ligar a cobrança agora (Asaas) →' }))
    expect(onLigarConta).toHaveBeenCalledWith('asaas')
    await user.click(within(cobranca).getByRole('button', { name: 'Prefiro o Stripe →' }))
    expect(onLigarConta).toHaveBeenLastCalledWith('stripe')
  })
  test('parou porque a conta do pagamento não está ligada: explica e oferece ligar', async () => {
    const onLigarConta = vi.fn()
    const erro: EstadoNoAr = { fase: 'erro', nome: 'ponto', passos: [{ id: 'banco', estado: 'erro' }], achados: [], endereco: null, erro: { passo: 'banco', motivo: 'pagamento-desligado' }, avisos: [] }
    montar({ ...criarNoArFixture(), estado: async () => erro }, { onLigarConta })
    expect(await screen.findByText(explicarErro('pagamento-desligado').frase)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Criar e ligar o Asaas →' }))
    expect(onLigarConta).toHaveBeenCalledWith('asaas')
  })
})

test('pagamento ligado em modo de teste: diz isso e deixa trocar a chave', async () => {
  const user = userEvent.setup()
  const onLigarConta = vi.fn()
  montar({ ...criarNoArFixture(), conferirAntes: async () => ({ precisaBanco: true, bancoNovo: false, contaLigada: true, bancosAtivos: null, precisaPagamento: true, pagamentoLigado: true, pagamentoGateway: 'stripe', pagamentoTeste: true }) }, { onLigarConta })
  expect(await screen.findByText(/sua conta do Stripe está ligada, em modo de teste/)).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Trocar a chave do pagamento' }))
  expect(onLigarConta).toHaveBeenCalledWith('stripe')
})

// Luiz (04/12/2026): publicou e deu problema: o Atlas conserta sozinho e diz isso em palavras simples.
test('conserto sozinho: a tela diz que deu problema, que o Atlas já está consertando e que a pessoa não precisa fazer nada', async () => {
  const base = await criarNoArFixture().estado('ponto')
  montar({ ...criarNoArFixture(), estado: async () => ({ ...base, fase: 'corrigindo', sozinho: true, erro: null }) })
  expect(await screen.findByText(/A publicação deu problema\. O Atlas já está consertando e publica de novo quando terminar: você não precisa fazer nada\./)).toBeInTheDocument()
  expect(screen.getByText('DEU PROBLEMA · O ATLAS JÁ ESTÁ CONSERTANDO')).toBeInTheDocument()
})

// Luiz, 19/12/2026 04h24: "Vamos deixar por default o colocar no ar com o computador desligado. Não precisa ter o clique."
test('na nuvem por padrão: diz que pode fechar o Atlas e desligar o computador; sem nuvem, diz em uma linha por que vai pelo computador', async () => {
  const f = criarNoArFixture({ passoMs: 5 })
  const comNuvem = (nuvem: Partial<EstadoNoAr>): PonteNoAr => ({ ...f, async estado(p) { return { ...(await f.estado(p)), fase: 'rodando', ...nuvem } } })
  const antes = montar(comNuvem({ nuvem: true }))
  expect(await screen.findByText('Ainda não feche o Atlas. A nuvem do seu GitHub está ligando (até 5 minutos). Se ela não começar, este computador publica sozinho.')).toBeInTheDocument()
  expect(screen.queryByText(/Pode fechar o Atlas/)).toBeNull()
  // O agente de sucesso fala dentro da coluna, antes das etapas, sem cobrir nada (Luiz, 28/12/2026).
  const vaga = document.querySelector('[data-agente]')
  expect(vaga).not.toBeNull()
  expect(vaga!.compareDocumentPosition(screen.getByText('Vistoria final')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  antes.unmount()
  const { unmount } = montar(comNuvem({ nuvem: true, nuvemComecou: true }))
  expect(await screen.findByText('COLOCANDO NO AR · NA NUVEM DO SEU GITHUB')).toBeInTheDocument()
  expect(screen.getByText('Pode fechar o Atlas e até desligar o computador. A nuvem do seu GitHub termina sozinha e o aviso chega no celular.')).toBeInTheDocument()
  unmount()
  montar(comNuvem({ porQueNoComputador: 'nuvem-cobranca' }))
  expect(await screen.findByText('COLOCANDO NO AR · O ATLAS FAZ SOZINHO')).toBeInTheDocument()
  expect(screen.getByText('Esta vai pelo computador porque o sistema tem cobrança online. Deixe o Atlas aberto até terminar.')).toBeInTheDocument()
})

// Luiz (22/12/2026 06h54): no máximo UMA ação em destaque. Enquanto falta algo que trava a publicação, o destaque é o que falta.
describe('uma ação em destaque antes de colocar no ar', () => {
  const destaque = () => screen.getAllByRole('button').filter((b) => b.classList.contains('at-noar__prim')).map((b) => b.textContent)
  test('falta ligar o Supabase: o destaque é "Ligar a conta do Supabase", não "Colocar no ar"', async () => {
    montar({ ...criarNoArFixture(), conferirAntes: async () => ({ precisaBanco: true, bancoNovo: true, contaLigada: false, bancosAtivos: null }) }, { onLigarContas: vi.fn() })
    await screen.findByRole('button', { name: 'Ligar a conta do Supabase' })
    expect(destaque()).toEqual(['Ligar a conta do Supabase'])
    expect(screen.getByRole('button', { name: /Colocar no ar mesmo assim/ })).toBeInTheDocument()
  })
  test('banco cheio: o destaque é mudar o plano', async () => {
    montar({ ...criarNoArFixture(), conferirAntes: async () => ({ precisaBanco: true, bancoNovo: true, contaLigada: true, bancosAtivos: 2 }) }, { onGuiaSupabasePlano: vi.fn() })
    await screen.findByRole('button', { name: /Mudar o plano do Supabase/ })
    expect(destaque()).toEqual(['Mudar o plano do Supabase (passo a passo) →'])
  })
  test('nada travando: o único destaque é "Colocar no ar"', async () => {
    montar(criarNoArFixture())
    await screen.findByRole('button', { name: 'Colocar no ar →' })
    expect(destaque()).toEqual(['Colocar no ar →'])
  })
  test('correção travou: só "Pedir ao Atlas para destravar" em destaque, sem dois botões que fazem a mesma coisa', async () => {
    const user = userEvent.setup()
    const base = criarNoArFixture({ passoMs: 5, reprovar: true })
    montar({ ...base, corrigir: async () => { throw new Error('claude-falhou') } }, { onAjuda: vi.fn() })
    await user.click(await screen.findByRole('button', { name: 'Colocar no ar →' }))
    await user.click(await screen.findByRole('button', { name: 'Corrigir e continuar →' }))
    await screen.findByRole('button', { name: 'Pedir ao Atlas para destravar' })
    expect(destaque()).toEqual(['Pedir ao Atlas para destravar'])
    expect(screen.queryByRole('button', { name: 'Corrigir e continuar →' })).toBeNull()
    expect(screen.getAllByRole('button', { name: /tentar de novo/i })).toHaveLength(1)
  })
})
