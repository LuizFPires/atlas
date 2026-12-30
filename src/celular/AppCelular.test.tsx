// M33 — o app do Atlas no celular: o projeto inteiro e o acompanhamento da obra, com o notebook do escritório trabalhando.
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { AppCelular } from './AppCelular'
import { lerMomento, lerNotebook, comChaves, criarApiCelularFixture } from './api'
import type { MomentoCelular, NotebookCelular } from '../app/celular-remoto'
import { criarChaveDoNotebook } from '../app/cifra-celular'

/** Luiz (25/12/2026, opção A): dentro da obra, cada parte tem a sua aba na barra de baixo. */
const irAba = async (nome: 'Obra' | 'Pedidos' | 'Usar' | 'Ajustes') => userEvent.click(within(await screen.findByRole('tablist', { name: 'Partes da obra' })).getByRole('tab', { name: new RegExp(`^${nome}`) }))
/** As abas de Pedidos (Luiz, 27/12/2026 14h09): uma por etapa, com a quantidade em cima. */
const abaPedidos = (nome: 'Desenho' | 'Aprovar' | 'Em obra' | 'Publicar' | 'No ar') => within(screen.getByRole('group', { name: 'Etapas dos pedidos' })).getByRole('button', { name: new RegExp(`^\\d+ ${nome}$`) })
const irEtapa = (nome: 'Desenho' | 'Aprovar' | 'Em obra' | 'Publicar' | 'No ar') => userEvent.click(abaPedidos(nome))

const relato = 'Tenho uma barbearia com 3 cadeiras e a agenda vive dando horário duplicado.'

test('entrar com o e-mail da compra e o código que chegou no e-mail', async () => {
  const api = criarApiCelularFixture({ logado: false })
  render(<AppCelular api={api} intervalo={20} />)
  await userEvent.type(screen.getByLabelText('E-mail da sua compra'), 'ze@barbearia.com')
  await userEvent.click(screen.getByRole('button', { name: 'Receber o código' }))
  await userEvent.type(await screen.findByLabelText('Código que chegou no e-mail'), '482071')
  await userEvent.click(screen.getByRole('button', { name: 'Entrar' }))
  expect(await screen.findByRole('heading', { name: 'Minhas obras' })).toBeInTheDocument()
})

// Guilherme, 24/11/2026: o e-mail chegou com um código de 8 números e o botão Entrar não aceitava ("pede um código de 6").
// O tamanho do código é o que o e-mail trouxer (6 a 8 números); a tela não promete um número de dígitos.
test('código de 8 números (o que chegou no e-mail) também entra', async () => {
  const api = criarApiCelularFixture({ logado: false })
  render(<AppCelular api={api} intervalo={20} />)
  await userEvent.type(screen.getByLabelText('E-mail da sua compra'), 'guilherme@amplaconstrutora.com.br')
  await userEvent.click(screen.getByRole('button', { name: 'Receber o código' }))
  expect(screen.queryByText(/6 números/)).toBeNull()
  await userEvent.type(await screen.findByLabelText('Código que chegou no e-mail'), '67056795')
  await userEvent.click(screen.getByRole('button', { name: 'Entrar' }))
  expect(await screen.findByRole('heading', { name: 'Minhas obras' })).toBeInTheDocument()
})

test('Minhas obras: estado do notebook e as abas Em andamento, Concluídas, Paradas e Excluídas', async () => {
  render(<AppCelular api={criarApiCelularFixture()} intervalo={20} />)
  expect(await screen.findByText(/Ligado · Atlas aberto/)).toBeInTheDocument()
  expect(await screen.findByText('Agenda da Barbearia')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('tab', { name: /Concluídas/ }))
  expect(screen.getByText('Orçamentos rápidos')).toBeInTheDocument()
  expect(screen.queryByText('Agenda da Barbearia')).toBeNull()
  await userEvent.click(screen.getByRole('tab', { name: /Paradas/ }))
  expect(screen.getByText(/Nenhuma obra parada/)).toBeInTheDocument()
  await userEvent.click(screen.getByRole('tab', { name: /Excluídas/ }))
  expect(screen.getByText(/Nenhuma obra excluída/)).toBeInTheDocument()
})

// Luiz (14/12/2026): pelo celular a obra nova também passa pelas perguntas que mudam a construção, uma por tela.
test('do celular: faltou decidir — perguntas com respostas prontas, as decisões vão para o notebook e ele desenha', async () => {
  const perguntas = [
    { assunto: 'ver', pergunta: 'Os barbeiros veem a agenda de todo mundo?', porque: 'Define quem vê o quê.', opcoes: [{ titulo: 'Cada barbeiro vê a sua', detalhe: 'Você vê tudo' }, { titulo: 'Todo mundo vê tudo' }], recomendada: 0, varias: false },
    { assunto: 'regras', pergunta: 'Até quando o cliente pode cancelar?', porque: 'O sistema obedece.', opcoes: [{ titulo: 'Até 2 horas antes' }, { titulo: 'A qualquer hora' }], recomendada: 0, varias: false },
  ]
  const api = criarApiCelularFixture({ perguntas })
  render(<AppCelular api={api} intervalo={20} />)
  await userEvent.click(await screen.findByRole('button', { name: /Começar uma obra nova/ }))
  await userEvent.click(screen.getByRole('button', { name: 'Escrever' }))
  await userEvent.type(screen.getByLabelText(/O que o Atlas escreveu/), relato)
  await userEvent.click(screen.getByRole('button', { name: 'Continuar' }))
  await userEvent.click(screen.getByRole('button', { name: /Ver os 10 jeitos/ }))
  expect(await screen.findByRole('heading', { name: 'Só faltaram 2 perguntas.' }, { timeout: 3000 })).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Começar as perguntas' }))
  expect(screen.getByText('1 DE 2')).toBeInTheDocument()
  expect(screen.getByRole('heading', { name: perguntas[0].pergunta })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Próxima' })).toBeDisabled()
  await userEvent.click(screen.getByRole('button', { name: /Todo mundo vê tudo/ }))
  await userEvent.click(screen.getByRole('button', { name: 'Próxima' }))
  await userEvent.click(screen.getByRole('button', { name: 'Deixa o Atlas decidir' }))
  await userEvent.click(screen.getByRole('button', { name: 'Ver as minhas decisões' }))
  const dec = screen.getByRole('list', { name: 'Suas decisões' })
  expect(within(dec).getByText('Todo mundo vê tudo')).toBeInTheDocument()
  expect(within(dec).getByText('Até 2 horas antes')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Está certo, mandar desenhar' }))
  expect(api.pedidos[1]).toMatchObject({ tipo: 'decisoes', dados: { linhas: ['- Os barbeiros veem a agenda de todo mundo? Todo mundo vê tudo', '- Até quando o cliente pode cancelar? O cliente deixou o Atlas decidir. Recomendado: Até 2 horas antes.'] } })
  expect(await screen.findByRole('heading', { name: /10 jeitos/ }, { timeout: 3000 })).toBeInTheDocument()
})

test('do celular: "Pular: o Atlas decide tudo" manda as decisões recomendadas de uma vez', async () => {
  const api = criarApiCelularFixture({ perguntas: [{ pergunta: 'Qual é a regra?', porque: 'p' }] })
  render(<AppCelular api={api} intervalo={20} />)
  await userEvent.click(await screen.findByRole('button', { name: /Começar uma obra nova/ }))
  await userEvent.click(screen.getByRole('button', { name: 'Escrever' }))
  await userEvent.type(screen.getByLabelText(/O que o Atlas escreveu/), relato)
  await userEvent.click(screen.getByRole('button', { name: 'Continuar' }))
  await userEvent.click(screen.getByRole('button', { name: /Ver os 10 jeitos/ }))
  await userEvent.click(await screen.findByRole('button', { name: 'Pular: o Atlas decide tudo' }, { timeout: 3000 }))
  await userEvent.click(screen.getByRole('button', { name: 'Está certo, mandar desenhar' }))
  expect(api.pedidos[1]).toMatchObject({ tipo: 'decisoes', dados: { linhas: ['- Qual é a regra? O cliente deixou o Atlas decidir: escolha o mais simples.'] } })
})

test('do celular: ideia, visual, telas surgindo, ajuste, nome e deixar o Atlas construir', async () => {
  const api = criarApiCelularFixture()
  render(<AppCelular api={api} intervalo={20} />)
  await userEvent.click(await screen.findByRole('button', { name: /Começar uma obra nova/ }))
  // Etapa 1: a ideia (falada ou escrita).
  expect(screen.getByText(/Etapa 1 de 3/)).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Escrever' }))
  await userEvent.type(screen.getByLabelText(/O que o Atlas escreveu/), relato)
  await userEvent.click(screen.getByRole('button', { name: 'Continuar' }))
  // Etapa 2: o visual.
  expect(screen.getByText(/Etapa 2 de 3/)).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: /Ver os 10 jeitos/ }))
  expect(api.pedidos[0]).toMatchObject({ tipo: 'obra_nova', dados: { relato, visual: { modo: 'computador' } } })
  // Luiz (18/12/2026 06h16): o visual se escolhe no computador; quando ele escolhe, o protótipo fica pronto e se navega aqui.
  expect(await screen.findByRole('heading', { name: /10 jeitos/ }, { timeout: 3000 })).toBeInTheDocument()
  api.computadorEscolheuVisual()
  // O notebook desenha: o mapa de telas aparece e as telas ficam prontas.
  // O notebook de mentira desenha em milésimos: com a máquina carregada a tela "desenhando" já passou (falhou 2x no GitHub, 14/12/2026).
  await waitFor(() => expect(screen.queryByRole('heading', { name: /desenhando as telas/ }) ?? screen.queryByTitle(/Protótipo/)).toBeTruthy())
  expect(await screen.findByTitle(/Protótipo/, {}, { timeout: 3000 })).toBeInTheDocument()
  // Ajuste (grupo D2): o botão flutuante "Pedir mudança" abre a gaveta; escrito aqui (no app de verdade, falado também).
  await userEvent.click(screen.getByRole('button', { name: 'Pedir mudança' }))
  await userEvent.type(screen.getByRole('textbox', { name: 'O que você quer mudar?' }), 'deixa o botão de marcar maior')
  await userEvent.click(screen.getByRole('button', { name: 'Enviar pedido' }))
  expect(api.pedidos[1]).toMatchObject({ tipo: 'ajuste', dados: { texto: 'deixa o botão de marcar maior' } })
  // Aprovar as telas: o notebook pensa em 3 nomes.
  await userEvent.click(await screen.findByRole('button', { name: 'Aprovar' }, { timeout: 3000 }))
  expect(await screen.findByText(/Etapa 3 de 3/, {}, { timeout: 3000 })).toBeInTheDocument()
  await userEvent.click(await screen.findByRole('button', { name: /^Navalha/ }, { timeout: 3000 }))
  await userEvent.click(screen.getByRole('button', { name: 'Usar “Navalha”' }))
  expect(api.pedidos[3]).toMatchObject({ tipo: 'nome', dados: { nome: 'Navalha' } })
  // Deixar o Atlas construir.
  await userEvent.click(await screen.findByRole('button', { name: /Deixar o Atlas construir/ }, { timeout: 3000 }))
  expect(api.pedidos[4]).toMatchObject({ tipo: 'construir', dados: { modo: 'auto' } })
  // Luiz (25/12/2026 16h39): o botão grande da obra é "Falar com o Atlas"; o Pausar mora em Ajustes.
  expect(await screen.findByRole('button', { name: 'Falar com o Atlas' })).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Pausar' })).toBeNull()
})

test('notebook desligado: o celular avisa, guarda o pedido e explica como voltar', async () => {
  const api = criarApiCelularFixture({ ligado: false })
  render(<AppCelular api={api} intervalo={20} />)
  const aviso = await screen.findByRole('button', { name: /Notebook do escritório/ })
  expect(within(aviso).getByText(/Desligado/)).toBeInTheDocument()
  await userEvent.click(aviso)
  expect(screen.getByRole('heading', { name: /está desligado/ })).toBeInTheDocument()
  expect(screen.getByText(/Abra o Atlas pelo ícone/)).toBeInTheDocument()
})

// Luiz (27/12/2026 14h34): "Qual deveria ser a função dessa setinha? Hoje não funciona para nada."
test('notebook ligado: a setinha abre "Seu notebook" com o que ele faz, a versão, as contas e a tampa', async () => {
  const conta = (ligado: boolean) => ({ ligado, usuario: null })
  const notebook: NotebookCelular = { contas: { github: conta(true), hosp: conta(true), supabase: conta(false) }, login: null, loginErro: null, chave: null, tampa: false, tampaPeloCelular: true, versao: '0.1.1439', versaoNova: '0.1.1441' }
  const api = criarApiCelularFixture({ notebook })
  render(<AppCelular api={api} intervalo={20} />)
  await userEvent.click(await screen.findByRole('button', { name: /Notebook do escritório/ }))
  expect(await screen.findByRole('heading', { name: 'Notebook do escritório' })).toBeInTheDocument()
  const contas = screen.getByRole('region', { name: 'Contas ligadas' })
  expect(within(contas).getAllByRole('listitem').map((x) => x.textContent)).toEqual(['GitHubLigada', 'SupabaseFalta ligar', 'VercelLigada'])
  const versao = screen.getByRole('region', { name: 'Versão do Atlas' })
  expect(within(versao).getByText('0.1.1439')).toBeInTheDocument()
  await userEvent.click(within(versao).getByRole('button', { name: 'Atualizar agora' }))
  expect(api.pedidos.at(-1)).toEqual({ tipo: 'atualizar', obra_id: '_notebook', dados: {} })
  await userEvent.click(screen.getByRole('button', { name: 'Trabalhar com a tampa fechada' }))
  expect(api.pedidos.at(-1)).toEqual({ tipo: 'tampa', obra_id: '_notebook', dados: {} })
  expect(await screen.findByText(/ajusta em até 20 segundos/)).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Ver as contas' }))
  expect(screen.getByRole('dialog', { name: 'Suas contas' })).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Fechar as contas' }))
  const fazendo = screen.getByRole('region', { name: 'Fazendo agora' })
  await userEvent.click(within(fazendo).getAllByRole('button')[0])
  expect(await screen.findByRole('tablist', { name: 'Partes da obra' })).toBeInTheDocument()
})

// João (14/12/2026): falou a ideia com o notebook desligado, não viu em lugar nenhum e repetiu 3 vezes (viraram 3 obras).
test('ideia mandada com o notebook desligado aparece em Minhas obras, esperando o notebook ligar', async () => {
  const api = criarApiCelularFixture({ ligado: false })
  render(<AppCelular api={api} intervalo={20} />)
  await userEvent.click(await screen.findByRole('button', { name: /Começar uma obra nova/ }))
  await userEvent.click(screen.getByRole('button', { name: 'Escrever' }))
  await userEvent.type(screen.getByLabelText(/O que o Atlas escreveu/), relato)
  await userEvent.click(screen.getByRole('button', { name: 'Continuar' }))
  await userEvent.click(screen.getByRole('button', { name: /Ver os 10 jeitos/ }))
  await userEvent.click((await screen.findAllByRole('button', { name: 'Voltar para Minhas obras' }))[0])
  expect(await screen.findByText('Esperando o notebook ligar')).toBeInTheDocument()
  expect(screen.getByText('Ideia nova')).toBeInTheDocument()
})

// Luiz (21/12/2026 17h59): "uma ideia precisa ir como uma ideia". Com uma ideia esperando, começar outra pergunta antes se é a mesma.
test('ideia esperando o notebook: começar outra obra pergunta se é a mesma ideia antes de criar outra', async () => {
  const api = criarApiCelularFixture({ ligado: false })
  render(<AppCelular api={api} intervalo={20} />)
  await userEvent.click(await screen.findByRole('button', { name: /Começar uma obra nova/ }))
  await userEvent.click(screen.getByRole('button', { name: 'Escrever' }))
  await userEvent.type(screen.getByLabelText(/O que o Atlas escreveu/), relato)
  await userEvent.click(screen.getByRole('button', { name: 'Continuar' }))
  await userEvent.click(screen.getByRole('button', { name: /Ver os 10 jeitos/ }))
  await userEvent.click((await screen.findAllByRole('button', { name: 'Voltar para Minhas obras' }))[0])
  await userEvent.click(await screen.findByRole('button', { name: /Começar uma obra nova/ }))
  expect(await screen.findByRole('heading', { name: /já tem uma ideia esperando o notebook/ })).toBeInTheDocument()
  expect(screen.getByText(/barbearia/i)).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: /É a mesma ideia/ }))
  expect(api.pedidos.filter((p) => p.tipo === 'obra_nova')).toHaveLength(1)
  await userEvent.click((await screen.findAllByRole('button', { name: 'Voltar para Minhas obras' }))[0])
  await userEvent.click(await screen.findByRole('button', { name: /Começar uma obra nova/ }))
  await userEvent.click(await screen.findByRole('button', { name: /É outra ideia/ }))
  expect(screen.getByText(/Etapa 1 de 3/)).toBeInTheDocument()
})

test('acompanhar a obra e pausar pelo celular', async () => {
  const api = criarApiCelularFixture()
  render(<AppCelular api={api} intervalo={20} />)
  await userEvent.click(await screen.findByRole('button', { name: /Agenda da Barbearia/ }))
  // Luiz, 26/11/2026: o número do celular com 2 casas, igual ao notebook (62,00%).
  expect(screen.getByText('62,00%')).toBeInTheDocument()
  // Luiz, 11/12/2026 (B com C): anel de avanço e a linha do tempo com o andar atual aberto (etapa 4 de 7 = 3 prontos).
  expect(screen.getByRole('progressbar', { name: 'Avanço da obra' })).toHaveAttribute('aria-valuenow', '62')
  expect(screen.getByText(/^3 de 7 andares prontos/)).toBeInTheDocument()
  expect(within(screen.getByRole('list', { name: 'Andares da obra' })).getByRole('listitem', { current: 'step' })).toHaveTextContent('Andar 4 · Marcação pelo cliente')
  // Luiz (25/12/2026, opção A): o Pausar mora na aba Ajustes.
  await irAba('Ajustes')
  const menu = screen.getByRole('tabpanel', { name: 'Ajustes' })
  expect(menu).toHaveTextContent(/guardar a cota do Claude ou os minutos do GitHub/)
  await userEvent.click(within(menu).getByRole('button', { name: /Pausar a obra/ }))
  expect(api.pedidos[0]).toMatchObject({ tipo: 'pausar', obra_id: 'o1' })
  // Achado em 26/11/2026 (Eduardo pausou pelo celular e o notebook seguiu): o celular diz o que aconteceu com o pedido.
  expect(await screen.findByText(/Pedido de pausa enviado\. O notebook para em até 1 minuto/)).toBeInTheDocument()
})

test('pausa que o notebook não conseguiu fazer: o celular mostra o motivo e o que fazer', async () => {
  const api = criarApiCelularFixture()
  api.falharPedido('pausar', 'Essa obra não está neste notebook. Abra o Atlas no computador onde ela foi criada.')
  render(<AppCelular api={api} intervalo={20} />)
  await userEvent.click(await screen.findByRole('button', { name: /Agenda da Barbearia/ }))
  await irAba('Ajustes')
  await userEvent.click(screen.getByRole('button', { name: /Pausar a obra/ }))
  expect(await screen.findByRole('alert')).toHaveTextContent('O notebook não conseguiu pausar: Essa obra não está neste notebook.')
  // Luiz, 11/12/2026 08h45: o celular nunca manda a pessoa "fazer pelo Atlas no notebook".
  expect(screen.getByRole('alert')).not.toHaveTextContent(/faça pelo Atlas no notebook/)
})

// Luiz, 11/12/2026 17h59 (protótipo aprovado): pedir mudança com a obra andando, sem parar a obra.
// Luiz (25/12/2026 16h39, protótipo aprovado): o botão do meio é "Falar com o Atlas"; a obra segue sem parar.
test('falar com o Atlas com a obra construindo: a mensagem vai para a conversa e a obra segue', async () => {
  const api = criarApiCelularFixture()
  render(<AppCelular api={api} intervalo={20} />)
  await userEvent.click(await screen.findByRole('button', { name: /Agenda da Barbearia/ }))
  await userEvent.click(screen.getByRole('button', { name: 'Falar com o Atlas' }))
  const folha = screen.getByRole('dialog', { name: 'Falar com o Atlas' })
  expect(folha).toHaveTextContent('O que você precisa?')
  await userEvent.type(within(folha).getByLabelText('Sua mensagem para o Atlas'), 'Quero o relatório também em PDF')
  await userEvent.click(within(folha).getByRole('button', { name: 'Enviar' }))
  expect(api.pedidos[0]).toMatchObject({ tipo: 'ajuda', obra_id: 'o1', dados: { mensagem: 'Quero o relatório também em PDF' } })
  expect(api.pedidos.some((p) => p.tipo === 'pausar')).toBe(false)
})

// M52 (protótipo M09b/M10/M11 aprovado em 25/11/2026): Face ID para abrir o app.
function faceFalso(o: { ligado?: boolean; reconhece?: boolean[] } = {}) {
  let ligado = !!o.ligado, destravado = false
  const respostas = [...(o.reconhece ?? [true])]
  return {
    disponivel: async () => true, ligado: () => ligado, destravado: () => destravado,
    ligar: vi.fn(async () => { ligado = true; destravado = true; return true }),
    conferir: vi.fn(async () => { const ok = respostas.shift() ?? true; if (ok) destravado = true; return ok }),
    desligar: vi.fn(() => { ligado = false; destravado = false }),
  }
}

test('depois do primeiro código, oferece ligar o Face ID', async () => {
  const api = criarApiCelularFixture({ logado: false })
  const face = faceFalso()
  render(<AppCelular api={api} intervalo={20} faceId={face} />)
  await userEvent.type(screen.getByLabelText('E-mail da sua compra'), 'ze@barbearia.com')
  await userEvent.click(screen.getByRole('button', { name: 'Receber o código' }))
  await userEvent.type(await screen.findByLabelText('Código que chegou no e-mail'), '482071')
  await userEvent.click(screen.getByRole('button', { name: 'Entrar' }))
  expect(await screen.findByRole('heading', { name: 'Da próxima vez, é só olhar para o celular' })).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Ligar o Face ID' }))
  expect(face.ligar).toHaveBeenCalledWith('ze@barbearia.com', expect.any(String))
  expect(await screen.findByRole('heading', { name: 'Minhas obras' })).toBeInTheDocument()
})

test('com o Face ID ligado, abrir o app pede o rosto; não reconheceu oferece tentar de novo ou o código', async () => {
  const api = criarApiCelularFixture({ logado: true })
  const face = faceFalso({ ligado: true, reconhece: [false, true] })
  render(<AppCelular api={api} intervalo={20} faceId={face} />)
  await userEvent.click(screen.getByRole('button', { name: 'Entrar com o Face ID' }))
  expect(await screen.findByRole('heading', { name: 'Não reconheci' })).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }))
  expect(await screen.findByRole('heading', { name: 'Minhas obras' })).toBeInTheDocument()
})

test('"Entrar com o código do e-mail" sai e desliga o Face ID deste aparelho', async () => {
  const api = criarApiCelularFixture({ logado: true })
  const face = faceFalso({ ligado: true })
  render(<AppCelular api={api} intervalo={20} faceId={face} />)
  await userEvent.click(screen.getByRole('button', { name: 'Entrar com o código do e-mail' }))
  expect(face.desligar).toHaveBeenCalled()
  expect(screen.getByLabelText('E-mail da sua compra')).toBeInTheDocument()
})

// M58: "Chamar o Claude" aceita a foto tirada no celular (ex.: a tela do computador com o erro).
test('Foto para a Ajuda: tira a foto e ela vai para a Ajuda do Atlas no computador', async () => {
  const api = criarApiCelularFixture()
  render(<AppCelular api={api} intervalo={20} />)
  await screen.findByRole('heading', { name: 'Minhas obras' })
  await userEvent.click(within(screen.getByRole('navigation', { name: 'Menu' })).getByRole('button', { name: 'Claude' })) // a foto mora dentro da aba Claude
  const entrada = screen.getByLabelText('Foto para o Claude')
  const arq = new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3])], 'tela.jpg', { type: 'image/jpeg' })
  await userEvent.upload(entrada, arq)
  expect(await screen.findByText(/A foto foi para o Claude no computador/, {}, { timeout: 5000 })).toBeInTheDocument()
  expect(api.pedidos.at(-1)).toEqual(expect.objectContaining({ tipo: 'foto_ajuda', obra_id: 'ajuda' }))
})

// Luiz, 26/11/2026: "assim que o usuário abrir o app, já pega a atualização do avanço; fechou e abriu, atualiza de novo".
test('abrir o app (ou voltar para ele) busca o andamento na hora, sem esperar a próxima conferência', async () => {
  const api = criarApiCelularFixture()
  const obras = vi.spyOn(api, 'obras')
  render(<AppCelular api={api} intervalo={600_000} />)
  await screen.findByRole('button', { name: /Agenda da Barbearia/ })
  const antes = obras.mock.calls.length
  expect(antes).toBeGreaterThanOrEqual(1)
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' })
  document.dispatchEvent(new Event('visibilitychange'))
  await waitFor(() => expect(obras.mock.calls.length).toBeGreaterThan(antes))
})

// Achado em 26/11/2026 (Eduardo): entre uma parte e outra, o celular dizia "Parada". Agora a obra que o notebook segue sozinho
// aparece "em andamento", sem o botão "Continuar a obra" (que dava erro, porque ninguém tinha pausado).
test('obra em andamento sem ninguém trabalhando neste instante: não aparece como parada', async () => {
  const api = criarApiCelularFixture()
  const obras = await api.obras()
  vi.spyOn(api, 'obras').mockResolvedValue(obras.map((o) => (o.id === 'o1' ? { ...o, ativa_agora: false, ultima_noticia: 'Entre uma parte e outra. O Atlas religa sozinho; você não precisa fazer nada.' } : o)))
  render(<AppCelular api={api} intervalo={600_000} />)
  await userEvent.click(await screen.findByRole('button', { name: /Agenda da Barbearia/ }))
  expect(screen.getByText('Em andamento no notebook')).toBeInTheDocument()
  expect(screen.queryByText('Parada')).toBeNull()
  expect(screen.getByRole('button', { name: 'Falar com o Atlas' })).toBeInTheDocument()
})

// Testar a ideia no celular (protótipo aprovado pelo Luiz em 28/11/2026).
test('na obra, o cartão mostra o último teste da ideia e abre o relatório, com o aviso de que são agentes de IA', async () => {
  const api = criarApiCelularFixture()
  render(<AppCelular api={api} intervalo={20} />)
  await userEvent.click(await screen.findByRole('button', { name: /Agenda da Barbearia/ }))
  await irAba('Usar')
  const cartao = await screen.findByRole('button', { name: /Testar a ideia · teste 1/ })
  expect(within(cartao).getByText('63%')).toBeInTheDocument()
  await userEvent.click(cartao)
  await userEvent.click(await screen.findByRole('button', { name: 'Abrir relatório' }))
  expect(await screen.findByText('Isto é um termômetro, não uma pesquisa de mercado.')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Voltar para a obra' }))
  expect(await screen.findByRole('button', { name: /Testar a ideia · teste 1/ })).toBeInTheDocument()
})

test('notebook desligado: a tela do teste avisa que o teste novo começa quando ele ligar', async () => {
  const api = criarApiCelularFixture({ ligado: false })
  render(<AppCelular api={api} intervalo={20} />)
  await userEvent.click(await screen.findByRole('button', { name: /Agenda da Barbearia/ }))
  await irAba('Usar')
  await userEvent.click(await screen.findByRole('button', { name: /Testar a ideia · teste 1/ }))
  expect(await screen.findByText(/um teste novo ou uma entrevista começam quando ele ligar/)).toBeInTheDocument()
})

// Luiz, 11/12/2026 18h57: "Só fazer funcionar mesmo com o computador desligado". Com a nuvem ligada na obra, o teste roda lá: a tela
// é a mesma de sempre, sem o aviso de "começa quando ele ligar" e sem o teste parado.
test('notebook desligado com a nuvem ligada na obra: a tela do teste é a de sempre (o teste roda na nuvem)', async () => {
  const api = criarApiCelularFixture({ ligado: false, nuvem: { o1: { com: null, desde: null } } })
  render(<AppCelular api={api} intervalo={20} />)
  await userEvent.click(await screen.findByRole('button', { name: /Agenda da Barbearia/ }))
  await irAba('Usar')
  await userEvent.click(await screen.findByRole('button', { name: /Testar a ideia · teste 1/ }))
  await screen.findByRole('button', { name: 'Abrir relatório' })
  expect(screen.queryByText(/começam quando ele ligar/)).toBeNull()
})

// Luiz (07/12/2026, prints e opção A): o menu tinha 6 itens, nomes que quebravam ("Apps prontos", "Foto para a Ajuda") e um
// "Sair" solto. Agora são 4, de uma ou duas palavras; o resto fica um toque para dentro.
test('menu de baixo: 4 itens (Obras, Nova obra, Claude, Conta), sem "Sair" nem foto soltos', async () => {
  render(<AppCelular api={criarApiCelularFixture()} intervalo={20} />)
  await screen.findByRole('heading', { name: 'Minhas obras' })
  const menu = screen.getByRole('navigation', { name: 'Menu' })
  expect(within(menu).getAllByRole('button').map((b) => b.textContent)).toEqual(['Obras', 'Nova obra', 'Claude', 'Conta'])
  expect(within(menu).queryByLabelText('Foto para o Claude')).toBeNull()
  expect(within(menu).queryByText('Sair')).toBeNull()
})

// Um celular que aceita avisos (o jsdom não tem): sem isso o cartão dos avisos nem aparece e o teste não prova nada.
const comAvisos = () => {
  Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: { ready: new Promise(() => {}) } })
  Object.defineProperty(window, 'PushManager', { configurable: true, value: function PushManager() {} })
  Object.defineProperty(window, 'Notification', { configurable: true, value: Object.assign(function Notification() {}, { permission: 'default', requestPermission: async () => 'default' }) })
  return () => { delete (navigator as unknown as Record<string, unknown>).serviceWorker; delete (window as unknown as Record<string, unknown>).PushManager; delete (window as unknown as Record<string, unknown>).Notification }
}

test('Conta: plano e computadores, contas do notebook, avisos neste celular e Sair', async () => {
  const tirar = comAvisos()
  try {
  const api = { ...criarApiCelularFixture(), avisos: { chave: async () => 'k', assinar: async () => {} } }
  const sair = vi.spyOn(api, 'sair')
  render(<AppCelular api={api} intervalo={20} />)
  await screen.findByRole('heading', { name: 'Minhas obras' })
  await userEvent.click(within(screen.getByRole('navigation', { name: 'Menu' })).getByRole('button', { name: 'Conta' }))
  const folha = screen.getByRole('dialog', { name: 'Conta' })
  expect(within(folha).getByRole('link', { name: /Plano e computadores/ })).toHaveAttribute('href', '/conta')
  expect(within(folha).getByRole('region', { name: 'Avisos da obra neste celular' })).toBeInTheDocument()
  await userEvent.click(within(folha).getByRole('button', { name: /Suas contas/ }))
  expect(screen.getByRole('dialog', { name: 'Suas contas' })).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Fechar as contas' }))
  await userEvent.click(within(screen.getByRole('navigation', { name: 'Menu' })).getByRole('button', { name: 'Conta' }))
  await userEvent.click(within(screen.getByRole('dialog', { name: 'Conta' })).getByRole('button', { name: /Sair/ }))
  expect(sair).toHaveBeenCalled()
  } finally { tirar() }
})

// Luiz, 07/12/2026: "Avisos da obra não dá pra clicar e não dispara nenhuma ação… não era para ativar ou desativar?"
test('Conta: os avisos têm um botão de liga e desliga que funciona nos dois sentidos', async () => {
  const cancelar = vi.fn(async () => true)
  let assinado: { endpoint: string; unsubscribe: () => Promise<boolean>; toJSON: () => unknown } | null = { endpoint: 'https://fcm.googleapis.com/x', unsubscribe: async () => { assinado = null; return cancelar() }, toJSON: () => ({}) }
  const pm = { getSubscription: async () => assinado, subscribe: async () => { assinado = { endpoint: 'https://fcm.googleapis.com/y', unsubscribe: async () => true, toJSON: () => ({ endpoint: 'https://fcm.googleapis.com/y' }) }; return assinado } }
  Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: { ready: Promise.resolve({ pushManager: pm }) } })
  Object.defineProperty(window, 'PushManager', { configurable: true, value: function PushManager() {} })
  Object.defineProperty(window, 'Notification', { configurable: true, value: Object.assign(function Notification() {}, { permission: 'granted', requestPermission: async () => 'granted' }) })
  try {
    const desligar = vi.fn(async () => {})
    const assinar = vi.fn(async () => {})
    render(<AppCelular api={{ ...criarApiCelularFixture(), avisos: { chave: async () => 'BEgqxOVo6YHskBhALNtMgaDLDmpZVM4DqB8cg-a8Ami4szNXncTmbEvSercIhdZZZQwgRGRs-NbS6BlUDKazaz0', assinar, desligar } }} intervalo={20} />)
    await screen.findByRole('heading', { name: 'Minhas obras' })
    await userEvent.click(within(screen.getByRole('navigation', { name: 'Menu' })).getByRole('button', { name: 'Conta' }))
    const chave = await screen.findByRole('switch', { name: 'Avisos da obra' })
    await waitFor(() => expect(chave).toHaveAttribute('aria-checked', 'true'))
    await userEvent.click(chave)
    await waitFor(() => expect(chave).toHaveAttribute('aria-checked', 'false'))
    expect(cancelar).toHaveBeenCalled()
    expect(desligar).toHaveBeenCalledWith('https://fcm.googleapis.com/x')
    expect(screen.getByText('Desligados')).toBeInTheDocument()
    await userEvent.click(chave)
    await waitFor(() => expect(chave).toHaveAttribute('aria-checked', 'true'))
    expect(assinar).toHaveBeenCalledWith({ endpoint: 'https://fcm.googleapis.com/y' })
  } finally { delete (navigator as unknown as Record<string, unknown>).serviceWorker; delete (window as unknown as Record<string, unknown>).PushManager; delete (window as unknown as Record<string, unknown>).Notification }
})

// Luiz, 08/12/2026: "Plano e computadores" abria o site sem voltar para o app; agora é uma tela do app.
test('Conta › Plano e computadores abre a tela do app e o Voltar volta para as obras', async () => {
  const conta = { perfil: { nome: 'Ana', empresa: '', email: 'a@b.com' }, licenca: { status: 'ativa', comprada_em: null, mensalidade_valor: 297, mensalidade_ativa: true, mensalidade_encerra_em: null, proxima_cobranca_em: null, arrependimento_ate: null, pode_cancelar_compra: false, pode_cancelar_mensalidade: false, pode_mudar_pagamento: false }, computador: null, computadores: [], plano: { plano: 'team', ciclo: 'mensal', valor: 297, computadores: 2, pendente: null, pode_trocar: true }, troca: { pode_agora: true, proxima_troca_em: null }, pagamentos: [] }
  const plano = { conta: async () => conta, previa: vi.fn(), trocar: vi.fn(), desfazer: vi.fn(), formaPagamento: vi.fn(), assinar: vi.fn() }
  render(<AppCelular api={{ ...criarApiCelularFixture(), plano: plano as never }} intervalo={20} />)
  await screen.findByRole('heading', { name: 'Minhas obras' })
  await userEvent.click(within(screen.getByRole('navigation', { name: 'Menu' })).getByRole('button', { name: 'Conta' }))
  await userEvent.click(within(screen.getByRole('dialog', { name: 'Conta' })).getByRole('button', { name: /Plano e computadores/ }))
  expect(await screen.findByText('Plano Team · mensal')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Voltar' }))
  expect(await screen.findByRole('heading', { name: 'Minhas obras' })).toBeInTheDocument()
})

test('início: os avisos saem da tela inicial (moram em Conta) e os apps prontos viram um link embaixo de "Começar uma obra nova"', async () => {
  const tirar = comAvisos()
  try {
    render(<AppCelular api={{ ...criarApiCelularFixture(), avisos: { chave: async () => 'k', assinar: async () => {} } }} intervalo={20} />)
    await screen.findByRole('heading', { name: 'Minhas obras' })
    expect(screen.queryByRole('region', { name: 'Avisos da obra neste celular' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Ou comece de um app pronto' })).toBeInTheDocument()
  } finally { tirar() }
})

// Rafael (28/11/2026): "A obra parou… Abra o Atlas no notebook" e não dava para seguir pelo celular.
test('obra travada: o celular mostra o motivo de verdade e o "tentar de novo" manda o notebook religar', async () => {
  const api = criarApiCelularFixture({ travada: true })
  render(<AppCelular api={api} intervalo={20} />)
  await userEvent.click(await screen.findByRole('button', { name: /Agenda da Barbearia/ }))
  const cartao = await screen.findByRole('region', { name: 'O que a obra precisa' })
  expect(within(cartao).getByText(/Os testes da etapa 10 não passaram/)).toBeInTheDocument()
  expect(within(cartao).getByText('Testes da etapa')).toBeInTheDocument()
  expect(screen.queryByText(/Abra o Atlas no notebook/)).toBeNull()
  // 22/12/2026: o destaque é "Resolver com o Claude"; tentar de novo fica discreto, ainda a um toque.
  await userEvent.click(within(cartao).getByRole('button', { name: 'ou tentar de novo' }))
  expect(api.pedidos.at(-1)).toEqual({ tipo: 'continuar', obra_id: 'o1', dados: {} })
  // o notebook (simulado) religou: o cartão some e a obra volta a andar
  await waitFor(() => expect(screen.queryByRole('region', { name: 'O que a obra precisa' })).toBeNull())
})

test('obra travada: a Ajuda do Atlas responde pelo celular (a mesma do computador, pelo notebook)', async () => {
  const api = criarApiCelularFixture({ travada: true })
  render(<AppCelular api={api} intervalo={20} />)
  await userEvent.click(await screen.findByRole('button', { name: /Agenda da Barbearia/ }))
  await userEvent.click(await screen.findByRole('button', { name: 'Resolver com o Claude' }))
  const folha = screen.getByRole('dialog', { name: 'Claude' })
  await userEvent.type(within(folha).getByLabelText('Sua mensagem para o Claude'), 'Por que a obra parou?')
  await userEvent.click(within(folha).getByRole('button', { name: 'Enviar' }))
  expect(api.pedidos.at(-1)).toEqual({ tipo: 'ajuda', obra_id: 'o1', dados: { mensagem: 'Por que a obra parou?' } })
  expect(await within(folha).findByText(/Eu já corrigi o teste/)).toBeInTheDocument()
  expect(within(folha).getByText('Toque em Tentar de novo.')).toBeInTheDocument()
})

// Luiz (01/12/2026): o Atlas corrige na obra o que a Ajuda achou; pelo celular, um toque em "Pode corrigir".
test('Ajuda pelo celular: "Pode corrigir" manda só o OK; o notebook começa a correção', async () => {
  const api = criarApiCelularFixture({ travada: true })
  render(<AppCelular api={api} intervalo={20} />)
  await userEvent.click(await screen.findByRole('button', { name: /Agenda da Barbearia/ }))
  await userEvent.click(await screen.findByRole('button', { name: 'Resolver com o Claude' }))
  const folha = screen.getByRole('dialog', { name: 'Claude' })
  await userEvent.type(within(folha).getByLabelText('Sua mensagem para o Claude'), 'O que eu faço agora?{Enter}')
  await userEvent.click(await within(folha).findByRole('button', { name: 'Pode corrigir' }))
  expect(api.pedidos.at(-1)).toEqual({ tipo: 'ajuda', obra_id: 'o1', dados: { acao: 'corrigir' } })
  expect(await within(folha).findByText(/já está corrigindo/)).toBeInTheDocument()
})

test('lerMomento guarda "corrigir" só como sim ou não', () => {
  const r = lerMomento({ obra_id: 'o1', nivel: 'defeito', titulo: 'Parou', acoes: [], ajuda: [{ de: 'atlas', texto: 'oi', corrigir: 'sim' }, { de: 'atlas', texto: 'ok', corrigir: true }] })!
  expect(r[1].ajuda).toEqual([{ de: 'atlas', texto: 'oi' }, { de: 'atlas', texto: 'ok', corrigir: true }])
})

test('lerMomento deixa passar a origem "vistoria" e descarta a desconhecida', () => {
  const ped = (origem: string) => ({ id: 'p1', nome: 'x', status: 'em-andamento', fila: 'agora', podeCancelar: true, podeDescartar: false, origem })
  const r = lerMomento({ obra_id: 'o1', nivel: 'trabalhando', titulo: 'x', acoes: [], ajuda: [], mudanca: { plano: null, pedidos: [ped('vistoria'), ped('outra')] } })!
  expect(r[1].mudanca!.pedidos.map((p) => p.origem)).toEqual(['vistoria', undefined])
})

test('lerMomento descarta o que não confere (link que não é https, ação desconhecida)', () => {
  const r = lerMomento({ obra_id: 'o1', nivel: 'defeito', titulo: 'Parou', acoes: ['tentar', 'apagar_tudo'], ajuda: [{ de: 'atlas', texto: 'oi', pagina: 'javascript:alert(1)' }, { de: 'hacker', texto: 'x' }] })!
  expect(r[1].acoes).toEqual(['tentar'])
  expect(r[1].ajuda).toEqual([{ de: 'atlas', texto: 'oi' }])
  expect(lerMomento({ obra_id: 'o1', nivel: 'qualquer', titulo: 'x' })).toBeNull()
})

// Luiz (28/11/2026): "o telefone precisa ser uma forma do usuário fazer a obra andar" — tudo que faz a obra andar, também daqui.
describe('tudo pelo celular', () => {
  async function nb(extra: Partial<NotebookCelular> = {}): Promise<NotebookCelular> {
    const par = await criarChaveDoNotebook()
    return { contas: { github: { ligado: false, usuario: null }, hosp: { ligado: true, usuario: 'ze' }, supabase: { ligado: false, usuario: null } }, login: null, loginErro: null, chave: par.publica, tampa: false, ...extra }
  }
  const pronta = (extra: Partial<MomentoCelular> = {}): MomentoCelular => ({ nivel: 'pronta', selo: 'Obra concluída', rotulo: 'OBRA PRONTA', titulo: 'A obra está pronta.', texto: '', acoes: ['teste'], ajuda: [], ...extra })
  const noarParado = { fase: 'parado' as const, nome: null, endereco: null, novidade: false, sugestao: 'orcamentos-rapidos', passos: [], achados: [], erro: null, aviso: null }

  // Luiz, 08/12/2026: dizer QUAL conta caiu (e não só "falta ligar uma conta").
  test('contas: o aviso da tela inicial diz qual conta falta', async () => {
    const api = criarApiCelularFixture({ notebook: await nb({ contas: { github: { ligado: true, usuario: 'luiz' }, hosp: { ligado: false, usuario: null }, supabase: { ligado: true, usuario: null } } }) })
    render(<AppCelular api={api} intervalo={20} />)
    expect(await screen.findByText(/Falta ligar a Vercel neste notebook/)).toBeInTheDocument()
  })

  // Luiz (03/12/2026): pelo celular também não se cria chave do Supabase: entrar no site e digitar o código curto.
  test('contas: Supabase sem chave pelo celular (entrar no site, digitar o código); notebook antigo continua com a chave', async () => {
    const api = criarApiCelularFixture({ notebook: await nb({ entrarSupabase: true }) })
    const { unmount } = render(<AppCelular api={api} intervalo={20} />)
    await userEvent.click(await screen.findByRole('button', { name: /Suas contas/ }))
    const folha = screen.getByRole('dialog', { name: 'Suas contas' })
    expect(within(folha).queryByLabelText('Chave do Supabase')).not.toBeInTheDocument()
    await userEvent.click(within(folha).getByRole('button', { name: 'Ligar o Supabase' }))
    expect(api.pedidos.at(-1)).toEqual({ tipo: 'chave_conta', obra_id: '_notebook', dados: { conta: 'supabase', etapa: 'entrar' } })
    unmount()
    const URL_ENTRAR = 'https://supabase.com/dashboard/cli/login?session_id=11111111-2222-4333-8444-555555555555&token_name=atlas_x_1&public_key=04ab'
    const api2 = criarApiCelularFixture({ notebook: await nb({ entrarSupabase: true, supabase: { url: URL_ENTRAR } }) })
    render(<AppCelular api={api2} intervalo={20} />)
    await userEvent.click(await screen.findByRole('button', { name: /Suas contas/ }))
    const f2 = screen.getByRole('dialog', { name: 'Suas contas' })
    expect(within(f2).getByRole('link', { name: /Entrar no Supabase/ })).toHaveAttribute('href', URL_ENTRAR)
    await userEvent.type(within(f2).getByLabelText('Código do Supabase'), 'ab12cd34')
    await userEvent.click(within(f2).getByRole('button', { name: 'Mandar o código' }))
    expect(api2.pedidos.at(-1)).toEqual({ tipo: 'chave_conta', obra_id: '_notebook', dados: { conta: 'supabase', etapa: 'codigo', codigo: 'ab12cd34' } })
  })

  test('contas: o celular liga o GitHub pelo código e manda a chave do Supabase trancada (o servidor não vê a chave)', async () => {
    const api = criarApiCelularFixture({ notebook: await nb() })
    render(<AppCelular api={api} intervalo={20} />)
    await userEvent.click(await screen.findByRole('button', { name: /Suas contas/ }))
    const folha = screen.getByRole('dialog', { name: 'Suas contas' })
    await userEvent.click(within(folha).getByRole('button', { name: 'Ligar o GitHub' }))
    expect(api.pedidos.at(-1)).toEqual({ tipo: 'ligar_conta', obra_id: '_notebook', dados: { conta: 'github' } })
    await userEvent.type(within(folha).getByLabelText('Chave do Supabase'), 'sbp_' + 'a'.repeat(40))
    await userEvent.click(within(folha).getByRole('button', { name: 'Mandar a chave para o notebook' }))
    await waitFor(() => expect(api.pedidos.at(-1)!.tipo).toBe('chave_conta'))
    const dados = api.pedidos.at(-1)!.dados as { conta: string; cifra: { k: string; iv: string; c: string } }
    expect(dados.conta).toBe('supabase')
    expect(JSON.stringify(dados)).not.toContain('sbp_')
  })

  test('contas: com o login começado, o código aparece grande com o site oficial para confirmar', async () => {
    const api = criarApiCelularFixture({ notebook: await nb({ login: { conta: 'github', codigo: '4F2A-9C1B' } }) })
    render(<AppCelular api={api} intervalo={20} />)
    await userEvent.click(await screen.findByRole('button', { name: /Suas contas/ }))
    const folha = screen.getByRole('dialog', { name: 'Suas contas' })
    expect(within(folha).getByLabelText('Código: 4F2A-9C1B')).toBeInTheDocument()
    expect(within(folha).getAllByRole('link', { name: /Abrir o site/ })[0]).toHaveAttribute('href', 'https://github.com/login/device')
  })

  test('obra pronta: coloca no ar pelo celular com o nome sugerido', async () => {
    const api = criarApiCelularFixture({ notebook: await nb(), momentos: { o2: pronta({ noar: noarParado, mudanca: { plano: null, pedidos: [] } }) } })
    render(<AppCelular api={api} intervalo={20} />)
    await userEvent.click(await screen.findByRole('tab', { name: /Concluídas/ }))
    await userEvent.click(await screen.findByRole('button', { name: /Orçamentos rápidos/ }))
    await irAba('Usar')
    // Luiz, 11/12/2026 18h16: obra pronta fora do ar = 1 toque, com o endereço sugerido pelo nome.
    const cartao = await screen.findByRole('region', { name: 'Usar o Orçamentos rápidos' })
    expect(cartao).toHaveTextContent('Falta 1 passo para usar')
    expect(screen.queryByRole('region', { name: 'Onde a obra está trabalhando' })).toBeNull()
    await userEvent.click(within(cartao).getByRole('button', { name: 'Colocar no ar' }))
    expect(api.pedidos.at(-1)).toEqual({ tipo: 'publicar', obra_id: 'o2', dados: { acao: 'colocar', nome: 'orcamentos-rapidos' } })
  })

  // Guilherme (02/12/2026): "pelo app não tem a função publicar, só a tentar novamente". No computador, obra já publicada tem
  // sempre o "Publicar agora ↑"; o celular agora também, mesmo sem mudança pronta para conferir.
  test('obra já no ar, sem novidade nem mudança pronta: "Publicar agora" também pelo celular', async () => {
    const noar = { ...noarParado, fase: 'noar' as const, nome: 'ponto', endereco: 'https://ponto.vercel.app', novidade: false }
    const api = criarApiCelularFixture({ notebook: await nb(), momentos: { o2: pronta({ noar, mudanca: { plano: null, pedidos: [] } }) } })
    render(<AppCelular api={api} intervalo={20} />)
    await userEvent.click(await screen.findByRole('tab', { name: /Concluídas/ }))
    await userEvent.click(await screen.findByRole('button', { name: /Orçamentos rápidos/ }))
    await irAba('Usar')
    // Luiz, 11/12/2026 18h16: no ar, o cartão é o "Usar" (abrir, instalar, mandar o link) e o "Publicar agora" segue nele.
    const cartao = await screen.findByRole('region', { name: 'Usar o Orçamentos rápidos' })
    expect(within(cartao).getByRole('link', { name: /Abrir o Orçamentos rápidos/ })).toHaveAttribute('href', 'https://ponto.vercel.app')
    await userEvent.click(within(cartao).getByRole('button', { name: 'Publicar agora' }))
    expect(api.pedidos.at(-1)).toEqual({ tipo: 'publicar', obra_id: 'o2', dados: { acao: 'agora' } })
  })

  test('nuvem: minutos acabando na obra; a escolha vai ao servidor com a obra certa; Conta troca o jeito de trabalhar', async () => {
    const api = criarApiCelularFixture({ notebook: await nb(), momentos: { o2: pronta() }, nuvem: { o2: { com: null, desde: null, minutos: { total: 2000, sobrando: 40, renova: '2027-01-01', estimado: false } } } })
    const { unmount } = render(<AppCelular api={api} intervalo={20} />)
    await userEvent.click(await screen.findByRole('tab', { name: /Concluídas/ }))
    await userEvent.click(await screen.findByRole('button', { name: /Orçamentos rápidos/ }))
    await irAba('Ajustes')
    const c = await screen.findByRole('region', { name: 'Os minutos grátis do GitHub estão acabando' })
    await userEvent.click(within(c).getByRole('button', { name: 'Confirmar' }))
    expect(api.acoesNuvem.at(-1)).toEqual({ acao: 'escolher', escolha: 'esperar-computador', obra_id: 'o2' })
    unmount()
    render(<AppCelular api={api} intervalo={20} />)
    await userEvent.click(await screen.findByRole('button', { name: 'Conta' }))
    await userEvent.click(await screen.findByRole('switch', { name: 'Nuvem quando desligar' }))
    expect(api.acoesNuvem.at(-1)).toEqual({ acao: 'jeito', jeito: 'computador' })
  })

  test('melhoria no login: a obra pronta que manda link por e-mail mostra o cartão; "Aplicar" pede a mudança daquela obra', async () => {
    const api = criarApiCelularFixture({ notebook: await nb(), momentos: { o2: pronta({ melhoriaLogin: { texto: 'Troque o link por um código de 6 números.' } }) } })
    render(<AppCelular api={api} intervalo={20} />)
    await userEvent.click(await screen.findByRole('tab', { name: /Concluídas/ }))
    await userEvent.click(await screen.findByRole('button', { name: /Orçamentos rápidos/ }))
    const c = await screen.findByRole('region', { name: 'Melhoria no login' })
    await userEvent.click(within(c).getByRole('button', { name: 'Aplicar' }))
    expect(api.pedidos.at(-1)).toEqual({ tipo: 'mudanca', obra_id: 'o2', dados: { etapa: 'entender', texto: 'Troque o link por um código de 6 números.' } })
  })

  test('no ar com versão nova: "Publicar a versão nova"; pedir mudança mostra o que o Atlas entendeu e "Pode fazer"', async () => {
    const noar = { ...noarParado, fase: 'noar' as const, nome: 'orcamentos', endereco: 'https://orcamentos.vercel.app', novidade: true }
    const api = criarApiCelularFixture({ notebook: await nb(), momentos: { o2: pronta({ noar, mudanca: { plano: { entendi: 'Você quer bloquear a agenda nos feriados.', passos: ['Marcar os feriados'], minutos: 20, bloqueado: null }, pedidos: [{ id: 'p1', nome: 'Botão maior', status: 'para-conferir', fila: null, podeCancelar: false, podeDescartar: true }] } }) } })
    render(<AppCelular api={api} intervalo={20} />)
    await userEvent.click(await screen.findByRole('tab', { name: /Concluídas/ }))
    await userEvent.click(await screen.findByRole('button', { name: /Orçamentos rápidos/ }))
    await irAba('Usar')
    await userEvent.click(await screen.findByRole('button', { name: 'Publicar a versão nova' }))
    expect(api.pedidos.at(-1)).toEqual({ tipo: 'publicar', obra_id: 'o2', dados: { acao: 'colocar', nome: 'orcamentos' } })
    await irAba('Pedidos')
    const mud = screen.getByRole('region', { name: 'Mudanças' })
    expect(within(mud).getByText('Você quer bloquear a agenda nos feriados.')).toBeInTheDocument()
    await userEvent.click(within(mud).getByRole('button', { name: 'Pode fazer' }))
    expect(api.pedidos.at(-1)).toEqual({ tipo: 'mudanca', obra_id: 'o2', dados: { etapa: 'fazer' } })
    // Luiz (24/12/2026 20h45): depois do toque, o botão some e a tela diz que foi (nada de tocar de novo e fazer a mudança 3 vezes).
    expect(within(mud).queryByRole('button', { name: 'Pode fazer' })).not.toBeInTheDocument()
    expect(within(mud).getByText(/Autorizado: o notebook começa em até 20 segundos/)).toBeInTheDocument()
    await userEvent.click(within(mud).getByRole('button', { name: /Pedir mudança/ }))
    const pedir = screen.getByRole('dialog', { name: 'Pedir mudança' })
    await userEvent.type(within(pedir).getByLabelText('O que você quer mudar'), 'Mudar a cor do botão')
    await userEvent.click(within(pedir).getByRole('button', { name: 'Mandar o pedido' }))
    expect(api.pedidos.at(-1)).toEqual({ tipo: 'mudanca', obra_id: 'o2', dados: { etapa: 'entender', texto: 'Mudar a cor do botão' } })
    expect(screen.queryByRole('dialog', { name: 'Pedir mudança' })).not.toBeInTheDocument()
    await irEtapa('Publicar')
    await userEvent.click(within(mud).getByRole('button', { name: /Botão maior/ }))
    const det = screen.getByRole('dialog', { name: 'Botão maior' })
    await userEvent.click(within(det).getByRole('button', { name: 'Descartar' }))
    expect(api.pedidos.at(-1)).not.toEqual({ tipo: 'mudanca', obra_id: 'o2', dados: { etapa: 'descartar', id: 'p1' } })
    await userEvent.click(within(det).getByRole('button', { name: 'Sim, descartar' }))
    expect(api.pedidos.at(-1)).toEqual({ tipo: 'mudanca', obra_id: 'o2', dados: { etapa: 'descartar', id: 'p1' } })
    await userEvent.click(within(mud).getByRole('button', { name: 'Publicar sem testar' }))
    expect(api.pedidos.at(-1)).toEqual({ tipo: 'publicar', obra_id: 'o2', dados: { acao: 'agora' } })
  })

  // Luiz (10/12/2026, 07h45): pedido feito com o notebook desligado: só aparecia uma frase que sumia. Agora fica à vista.
  test('pedido de mudança esperando o notebook: aparece em Mudanças com o texto e a hora', async () => {
    const noar = { ...noarParado, fase: 'noar' as const, nome: 'orcamentos', endereco: 'https://orcamentos.vercel.app', novidade: false }
    const api = criarApiCelularFixture({ ligado: false, notebook: await nb(), momentos: { o2: pronta({ noar, mudanca: { plano: null, pedidos: [] } }) } })
    render(<AppCelular api={api} intervalo={20} />)
    await userEvent.click(await screen.findByRole('tab', { name: /Concluídas/ }))
    await userEvent.click(await screen.findByRole('button', { name: /Orçamentos rápidos/ }))
    await irAba('Pedidos')
    await userEvent.click(within(screen.getByRole('region', { name: 'Mudanças' })).getByRole('button', { name: /Pedir mudança/ }))
    const pedir = screen.getByRole('dialog', { name: 'Pedir mudança' })
    await userEvent.type(within(pedir).getByLabelText('O que você quer mudar'), 'Telas em cinza e castanho')
    await userEvent.click(within(pedir).getByRole('button', { name: 'Mandar o pedido' }))
    const esp = await screen.findByRole('group', { name: 'Pedido esperando o notebook' }, { timeout: 2000 })
    expect(esp).toHaveTextContent('Telas em cinza e castanho')
    expect(esp).toHaveTextContent('Esperando o notebook ligar')
  })

  // Luiz (27/12/2026 16h23, print): mandou só o arquivo e nada apareceu por mais de um minuto. "o usuário não achar que houve algum erro".
  test('pedido só com arquivo: o cartão aparece na hora do toque, com o nome do arquivo, e continua até o notebook ler', async () => {
    const noar = { ...noarParado, fase: 'noar' as const, nome: 'orcamentos', endereco: 'https://orcamentos.vercel.app', novidade: false }
    const api = criarApiCelularFixture({ notebook: await nb(), momentos: { o2: pronta({ noar, mudanca: { plano: null, pedidos: [] } }) } })
    let soltar = () => {}
    const pedirDeVerdade = api.pedir.bind(api)
    api.pedir = async (...a) => { await new Promise<void>((r) => { soltar = r }); return pedirDeVerdade(...a) }
    render(<AppCelular api={api} intervalo={20} />)
    await userEvent.click(await screen.findByRole('tab', { name: /Concluídas/ }))
    await userEvent.click(await screen.findByRole('button', { name: /Orçamentos rápidos/ }))
    await irAba('Pedidos')
    await userEvent.click(within(screen.getByRole('region', { name: 'Mudanças' })).getByRole('button', { name: /Pedir mudança/ }))
    const pedir = screen.getByRole('dialog', { name: 'Pedir mudança' })
    await userEvent.upload(within(pedir).getByLabelText('Mandar um arquivo (.md, PDF, Word…)'), new File(['# x'], 'fio-resumo-no-grupo.md', { type: 'text/markdown' }))
    await within(pedir).findByText(/fio-resumo-no-grupo\.md/)
    await userEvent.click(within(pedir).getByRole('button', { name: 'Mandar o pedido' }))
    // O servidor ainda nem respondeu: o cartão já está na tela, na aba Em obra, e a conta já soma.
    const esp = screen.getByRole('group', { name: 'Pedido esperando o notebook' })
    expect(esp).toHaveTextContent('fio-resumo-no-grupo.md')
    expect(abaPedidos('Desenho')).toHaveTextContent('1')
    soltar()
    await waitFor(() => expect(api.pedidos.at(-1)?.tipo).toBe('mudanca'))
    await new Promise((r) => setTimeout(r, 80))
    expect(screen.getAllByRole('group', { name: 'Pedido esperando o notebook' })).toHaveLength(1)
  })

  test('o pedido não foi: o cartão sai, o motivo aparece e o texto volta para mandar de novo', async () => {
    const noar = { ...noarParado, fase: 'noar' as const, nome: 'orcamentos', endereco: 'https://orcamentos.vercel.app', novidade: false }
    const api = criarApiCelularFixture({ notebook: await nb(), momentos: { o2: pronta({ noar, mudanca: { plano: null, pedidos: [] } }) } })
    api.pedir = async () => { throw new Error('Sem internet agora. Tente de novo.') }
    render(<AppCelular api={api} intervalo={20} />)
    await userEvent.click(await screen.findByRole('tab', { name: /Concluídas/ }))
    await userEvent.click(await screen.findByRole('button', { name: /Orçamentos rápidos/ }))
    await irAba('Pedidos')
    const mud = screen.getByRole('region', { name: 'Mudanças' })
    await userEvent.click(within(mud).getByRole('button', { name: /Pedir mudança/ }))
    await userEvent.type(within(screen.getByRole('dialog', { name: 'Pedir mudança' })).getByLabelText('O que você quer mudar'), 'Botão azul')
    await userEvent.click(within(screen.getByRole('dialog', { name: 'Pedir mudança' })).getByRole('button', { name: 'Mandar o pedido' }))
    expect(await screen.findByText('Sem internet agora. Tente de novo.')).toBeInTheDocument()
    expect(screen.queryByRole('group', { name: 'Pedido esperando o notebook' })).toBeNull()
    await userEvent.click(within(mud).getByRole('button', { name: /Pedir mudança/ }))
    expect(within(screen.getByRole('dialog', { name: 'Pedir mudança' })).getByLabelText('O que você quer mudar')).toHaveValue('Botão azul')
  })

  // Luiz (27/12/2026 16h22): o pedido foi mandado enquanto o Atlas se atualizava; levou 82 segundos e nada explicava.
  test('Atlas se atualizando: o pedido esperando diz que ele lê assim que voltar', async () => {
    const noar = { ...noarParado, fase: 'noar' as const, nome: 'orcamentos', endereco: 'https://orcamentos.vercel.app', novidade: false }
    const api = criarApiCelularFixture({ notebook: await nb(), momentos: { o2: pronta({ noar, mudanca: { plano: null, pedidos: [] } }) } })
    const de = api.estado.bind(api)
    api.estado = async () => { const e = await de(); return { ...e, computador: { ...e.computador, visto_em: new Date(Date.now() - 40_000).toISOString() }, pedidos: [
      { id: 'a'.repeat(32), tipo: 'mudanca' as const, obra_id: 'o2', estado: 'pendente' as const, mensagem: '', criado_em: new Date().toISOString(), texto: 'Botão azul' },
      { id: 'b'.repeat(32), tipo: 'atualizar' as const, obra_id: '_notebook', estado: 'feito' as const, mensagem: '', criado_em: new Date(Date.now() - 50_000).toISOString() }] } }
    render(<AppCelular api={api} intervalo={20} />)
    await userEvent.click(await screen.findByRole('tab', { name: /Concluídas/ }))
    await userEvent.click(await screen.findByRole('button', { name: /Orçamentos rápidos/ }))
    await irAba('Pedidos')
    await irEtapa('Desenho')
    expect(screen.getByRole('group', { name: 'Pedido esperando o notebook' })).toHaveTextContent('O Atlas está se atualizando no notebook. Ele lê o seu pedido assim que voltar, em uns 2 minutos.')
  })

  // Luiz (27/12/2026 13h29): a publicação pedida pelo celular foi recusada e a tela não disse nada.
  test('publicação recusada pelo notebook: o motivo aparece junto do botão de publicar', async () => {
    const noar = { ...noarParado, fase: 'noar' as const, nome: 'orcamentos', endereco: 'https://orcamentos.vercel.app', novidade: true }
    const pedidos = [{ id: 'p1', nome: 'Filtros', status: 'para-conferir' as const, fila: null, podeCancelar: false, podeDescartar: true, prova: 'vista' as const }]
    const api = criarApiCelularFixture({ notebook: await nb(), momentos: { o2: pronta({ noar, mudanca: { plano: null, pedidos } }) } })
    api.falharPedido('publicar', 'O GitHub não respondeu.')
    render(<AppCelular api={api} intervalo={20} />)
    await userEvent.click(await screen.findByRole('tab', { name: /Concluídas/ }))
    await userEvent.click(await screen.findByRole('button', { name: /Orçamentos rápidos/ }))
    await irAba('Pedidos')
    const mud = screen.getByRole('region', { name: 'Mudanças' })
    const cartao = within(mud).getByRole('group', { name: 'Publicar 1 mudança' })
    expect(within(cartao).queryByRole('alert')).not.toBeInTheDocument()
    await userEvent.click(within(cartao).getByRole('button', { name: /Publicar/ }))
    expect(await within(cartao).findByRole('alert')).toHaveTextContent(/^A publicação das \d\dh\d\d não começou: O GitHub não respondeu\.$/)
  })

  // Luiz (27/12/2026 15h31, prints): publicou, e a tela continuou com o botão "Publicar", como se nada tivesse acontecido.
  test('publicando: o passo aparece no lugar do botão, e o pedido em obra diz que está pausado', async () => {
    const passos = [{ titulo: 'Vistoria final', estado: 'feito' as const }, { titulo: 'Banco de dados', estado: 'agora' as const }, { titulo: 'Teste de verdade no endereço', estado: 'falta' as const }]
    const noar = { ...noarParado, fase: 'rodando' as const, nome: 'orcamentos', passos }
    const pedidos = [
      { id: 'p1', nome: 'Filtros', status: 'para-conferir' as const, fila: null, podeCancelar: false, podeDescartar: true, prova: 'vista' as const },
      { id: 'p2', nome: 'Cadastro', status: 'em-andamento' as const, fila: 'agora' as const, podeCancelar: false, podeDescartar: false, pct: 23, andamento: 'publicando' as const },
    ]
    const api = criarApiCelularFixture({ notebook: await nb(), momentos: { o2: pronta({ noar, mudanca: { plano: null, pedidos } }) } })
    render(<AppCelular api={api} intervalo={20} />)
    await userEvent.click(await screen.findByRole('tab', { name: /Concluídas/ }))
    await userEvent.click(await screen.findByRole('button', { name: /Orçamentos rápidos/ }))
    await irAba('Pedidos')
    const mud = screen.getByRole('region', { name: 'Mudanças' })
    await irEtapa('Publicar')
    expect(within(mud).getByRole('status', { name: 'Publicando agora' })).toHaveTextContent('Passo 2 de 3: Banco de dados')
    expect(within(mud).queryByRole('button', { name: /^Publicar$/ })).toBeNull()
    expect(within(mud).getByText('Filtros')).toBeInTheDocument()
    await irEtapa('Em obra')
    expect(within(mud).getByText('Pausado enquanto publica · 23%')).toBeInTheDocument()
    expect(within(mud).getByText(/Continua sozinho quando a publicação terminar/)).toBeInTheDocument()
    expect(within(mud).queryByText(/da fila/)).toBeNull()
  })

  // Luiz (28/12/2026 19h38, prints): a aba dizia "Publicando agora · 5 minutos" com a publicação parada, e o achado da vistoria parecia pedido dele.
  test('a vistoria achou algo: Publicar diz que espera a correção, e o pedido em obra diz que foi o Atlas que achou', async () => {
    const noar = { ...noarParado, fase: 'corrigindo' as const, nome: 'orcamentos', passos: [{ titulo: 'Vistoria final', estado: 'atencao' as const }] }
    const pedidos = [
      { id: 'p1', nome: 'Filtros', status: 'para-conferir' as const, fila: null, podeCancelar: false, podeDescartar: true, prova: 'vista' as const },
      { id: 'p2', nome: 'x', titulo: 'Corrigir a página de privacidade', origem: 'vistoria' as const, status: 'em-andamento' as const, fila: 'agora' as const, podeCancelar: true, podeDescartar: false, pct: 31 },
    ]
    const api = criarApiCelularFixture({ notebook: await nb(), momentos: { o2: pronta({ noar, mudanca: { plano: null, pedidos } }) } })
    render(<AppCelular api={api} intervalo={20} />)
    await userEvent.click(await screen.findByRole('tab', { name: /Concluídas/ }))
    await userEvent.click(await screen.findByRole('button', { name: /Orçamentos rápidos/ }))
    await irAba('Pedidos')
    const mud = screen.getByRole('region', { name: 'Mudanças' })
    await irEtapa('Publicar')
    expect(within(mud).getByRole('status', { name: 'Esperando uma correção' })).toHaveTextContent('ele publica sozinho')
    expect(within(mud).queryByText('Publicando agora')).toBeNull()
    expect(within(mud).queryByText(/uns 5 minutos/)).toBeNull()
    await irEtapa('Em obra')
    expect(within(mud).getByText('Corrigir a página de privacidade')).toBeInTheDocument()
    expect(within(mud).getByText('Achado pelo Atlas')).toBeInTheDocument()
    expect(within(mud).getByText('O Atlas achou isto antes de publicar. Quando a correção terminar, ele publica sozinho.')).toBeInTheDocument()
  })

  // Luiz (27/12/2026 18h52, print): a fila vinha de cabeça para baixo e o "No ar" diminuía a cada pedido novo.
  test('em obra: o de agora em cima e a fila na ordem; "No ar" conta todas, não só as que vieram', async () => {
    const noar = { ...noarParado, fase: 'noar' as const, nome: 'orcamentos', endereco: 'https://orcamentos.vercel.app', novidade: false }
    const x = { podeCancelar: true, podeDescartar: false, status: 'em-andamento' as const }
    const pedidos = [
      { id: 'f2', nome: 'Terceiro', fila: 'fila' as const, posicao: 2, ...x }, { id: 'f1', nome: 'Segundo', fila: 'fila' as const, posicao: 1, ...x }, { id: 'p9', nome: 'Primeiro', fila: 'agora' as const, pct: 32, ...x },
      { id: 'p1', nome: 'Velho', status: 'no-ar' as const, fila: null, podeCancelar: false, podeDescartar: false },
    ]
    const api = criarApiCelularFixture({ notebook: await nb(), momentos: { o2: pronta({ noar, mudanca: { plano: null, pedidos, noAr: 27 } }) } })
    render(<AppCelular api={api} intervalo={20} />)
    await userEvent.click(await screen.findByRole('tab', { name: /Concluídas/ }))
    await userEvent.click(await screen.findByRole('button', { name: /Orçamentos rápidos/ }))
    await irAba('Pedidos')
    await irEtapa('Em obra')
    expect(screen.getByRole('group', { name: 'Fazendo agora · 3' }).textContent).toMatch(/Primeiro.*Segundo.*Terceiro/)
    expect(abaPedidos('No ar')).toHaveTextContent('27')
    await irEtapa('No ar')
    expect(screen.getByText('As 1 mais novas, de 27.')).toBeInTheDocument()
  })

  // Luiz (27/12/2026 17h21, print): aprovou outro pedido durante a publicação e ele dizia "quando a anterior terminar", sem anterior nenhuma.
  test('publicando, sem nada em obra: o próximo da fila diz que começa quando a publicação terminar', async () => {
    const noar = { ...noarParado, fase: 'rodando' as const, nome: 'orcamentos' }
    const pedidos = [{ id: 'p2', nome: 'Conserto', status: 'em-andamento' as const, fila: 'fila' as const, posicao: 1, podeCancelar: true, podeDescartar: false }]
    const api = criarApiCelularFixture({ notebook: await nb(), momentos: { o2: pronta({ noar, mudanca: { plano: null, pedidos } }) } })
    render(<AppCelular api={api} intervalo={20} />)
    await userEvent.click(await screen.findByRole('tab', { name: /Concluídas/ }))
    await userEvent.click(await screen.findByRole('button', { name: /Orçamentos rápidos/ }))
    await irAba('Pedidos')
    await irEtapa('Em obra')
    expect(screen.getByText('1ª da fila: começa sozinha quando a publicação terminar')).toBeInTheDocument()
  })

  test('tocou em Publicar: o botão dá lugar a "Começando a publicação" enquanto o notebook não começa', async () => {
    const noar = { ...noarParado, fase: 'noar' as const, nome: 'orcamentos', endereco: 'https://orcamentos.vercel.app', novidade: true }
    const pedidos = [{ id: 'p1', nome: 'Filtros', status: 'para-conferir' as const, fila: null, podeCancelar: false, podeDescartar: true, prova: 'vista' as const }]
    const api = criarApiCelularFixture({ notebook: await nb(), momentos: { o2: pronta({ noar, mudanca: { plano: null, pedidos } }) } })
    render(<AppCelular api={api} intervalo={20} />)
    await userEvent.click(await screen.findByRole('tab', { name: /Concluídas/ }))
    await userEvent.click(await screen.findByRole('button', { name: /Orçamentos rápidos/ }))
    await irAba('Pedidos')
    const cartao = within(screen.getByRole('region', { name: 'Mudanças' })).getByRole('group', { name: 'Publicar 1 mudança' })
    await userEvent.click(within(cartao).getByRole('button', { name: 'Publicar' }))
    expect(api.pedidos.at(-1)).toEqual({ tipo: 'publicar', obra_id: 'o2', dados: { acao: 'agora' } })
    expect(await within(cartao).findByText('Começando a publicação')).toBeInTheDocument()
    expect(within(cartao).queryByRole('button', { name: 'Publicar' })).toBeNull()
  })

  // Luiz (27/12/2026 11h39, prints): "Com o Atlas 1 pedido" sem nenhum embaixo, e o texto longo cortado sem aviso.
  test('pedido longo esperando o notebook: fica na aba "Desenho", com "Ver tudo" para ler inteiro', async () => {
    const noar = { ...noarParado, fase: 'noar' as const, nome: 'orcamentos', endereco: 'https://orcamentos.vercel.app', novidade: false }
    const api = criarApiCelularFixture({ ligado: false, notebook: await nb(), momentos: { o2: pronta({ noar, mudanca: { plano: null, pedidos: [] } }) } })
    render(<AppCelular api={api} intervalo={20} />)
    await userEvent.click(await screen.findByRole('tab', { name: /Concluídas/ }))
    await userEvent.click(await screen.findByRole('button', { name: /Orçamentos rápidos/ }))
    await irAba('Pedidos')
    const mud = screen.getByRole('region', { name: 'Mudanças' })
    await userEvent.click(within(mud).getByRole('button', { name: /Pedir mudança/ }))
    const pedir = screen.getByRole('dialog', { name: 'Pedir mudança' })
    fireEvent.change(within(pedir).getByLabelText('O que você quer mudar'), { target: { value: `${'Filtros soltos na aba Custos. '.repeat(12)}Fim do pedido.` } })
    await userEvent.click(within(pedir).getByRole('button', { name: 'Mandar o pedido' }))
    const esp = await screen.findByRole('group', { name: 'Pedido esperando o notebook' }, { timeout: 2000 })
    expect(abaPedidos('Desenho')).toHaveTextContent('1')
    expect(abaPedidos('Desenho')).toHaveAttribute('aria-pressed', 'true')
    expect(esp).not.toHaveTextContent('Fim do pedido.')
    expect(esp).toHaveTextContent('…')
    await userEvent.click(within(esp).getByRole('button', { name: 'Ver tudo' }))
    expect(esp).toHaveTextContent('Fim do pedido.')
    expect(within(esp).getByRole('button', { name: 'Ver menos' })).toBeInTheDocument()
  })

  // Luiz (09/12/2026, pedido do Rafael que se perdeu): no celular, o pedido guardado aparece com "Continuar" e "Descartar".
  test('pedido guardado no celular: aparece em Mudanças com Continuar de onde parou e Descartar', async () => {
    const noar = { ...noarParado, fase: 'noar' as const, nome: 'orcamentos', endereco: 'https://orcamentos.vercel.app', novidade: false }
    const api = criarApiCelularFixture({ notebook: await nb(), momentos: { o2: pronta({ noar, mudanca: { plano: null, pedidos: [], guardado: { texto: 'Bloquear a agenda nos feriados', criadoEm: '2026-12-09T21:40:00.000Z' } } }) } })
    render(<AppCelular api={api} intervalo={20} />)
    await userEvent.click(await screen.findByRole('tab', { name: /Concluídas/ }))
    await userEvent.click(await screen.findByRole('button', { name: /Orçamentos rápidos/ }))
    await irAba('Pedidos')
    const g = await screen.findByRole('group', { name: 'Pedido guardado' })
    expect(g).toHaveTextContent('Bloquear a agenda nos feriados')
    await userEvent.click(within(g).getByRole('button', { name: 'Continuar de onde parou' }))
    expect(api.pedidos.at(-1)).toEqual({ tipo: 'mudanca', obra_id: 'o2', dados: { etapa: 'continuar_guardado' } })
    await userEvent.click(within(g).getByRole('button', { name: 'Descartar' }))
    expect(api.pedidos.at(-1)).toEqual({ tipo: 'mudanca', obra_id: 'o2', dados: { etapa: 'descartar_guardado' } })
  })

  // Lista de pedidos (Luiz, 10/12/2026 20h45): no celular também, com o andamento de cada pedido.
  test('lista de pedidos no celular: andamento de cada um; ver como vai ficar, aprovar, pedir ajuste, tirar e implementar', async () => {
    const lista = [
      { id: 'l-000000000a', titulo: 'Logo no Entrar', texto: 'Logo no Entrar', estado: 'pronto' as const, desde: '2026-12-10T23:50:00.000Z', ajustes: 0 },
      { id: 'l-000000000b', titulo: 'Botão verde', texto: 'Botão verde', estado: 'desenhando' as const, desde: '2026-12-10T23:55:00.000Z', ajustes: 0 },
      { id: 'l-000000000c', titulo: 'Erro some', texto: 'Erro some', estado: 'aprovado' as const, desde: '2026-12-10T23:40:00.000Z', ajustes: 1 },
    ]
    const api = criarApiCelularFixture({ notebook: await nb(), momentos: { o2: pronta({ noar: { ...noarParado, fase: 'noar' as const, nome: 'orcamentos', endereco: 'https://orcamentos.vercel.app', novidade: false }, mudanca: { plano: null, pedidos: [], lista } }) } })
    render(<AppCelular api={api} intervalo={20} />)
    await userEvent.click(await screen.findByRole('tab', { name: /Concluídas/ }))
    await userEvent.click(await screen.findByRole('button', { name: /Orçamentos rápidos/ }))
    await irAba('Pedidos')
    const mud = await screen.findByRole('region', { name: 'Mudanças' })
    // Dois lados (26/12/2026): o que espera a pessoa e o que está com o Atlas.
    const l = within(mud).getByRole('list', { name: 'Seus pedidos' })
    expect(within(l).getByText('Pronto para você ver')).toBeInTheDocument()
    // Luiz (27/12/2026 17h17): da esquerda para a direita, na ordem em que acontece. O que está sendo desenhado vem antes da obra.
    expect(within(mud).queryByRole('list', { name: 'Pedidos sendo desenhados' })).toBeNull()
    await irEtapa('Desenho')
    expect(within(within(mud).getByRole('list', { name: 'Pedidos sendo desenhados' })).getByText('Desenhando')).toBeInTheDocument()
    expect(screen.getAllByRole('group', { name: 'Etapas dos pedidos' })[0].textContent).toMatch(/Desenho.*Aprovar.*Em obra.*Publicar.*No ar/)
    expect(abaPedidos('Aprovar').className).toContain('--vez')
    expect(abaPedidos('Desenho').className).not.toContain('--vez')
    expect(abaPedidos('Em obra')).toHaveTextContent('0')
    await irEtapa('Aprovar')
    await userEvent.click(within(within(mud).getByRole('list', { name: 'Seus pedidos' })).getByRole('button', { name: /Logo no Entrar/ }))
    // Aprovar tela por tela (26/12/2026): as telas vêm do computador e abrem sozinhas (ver TelasCelular.test.tsx).
    await userEvent.click(within(mud).getByRole('button', { name: 'Ver e aprovar tela por tela' }))
    expect(api.pedidos.at(-1)).toEqual({ tipo: 'mudanca', obra_id: 'o2', dados: { etapa: 'lista_ver', id: 'l-000000000a' } })
    expect(within(mud).getByText(/abrem aqui sozinhas/)).toBeInTheDocument()
    expect(within(mud).queryByRole('button', { name: 'Aprovar' })).toBeNull()
    await userEvent.click(within(within(mud).getByRole('list', { name: 'Seus pedidos' })).getByRole('button', { name: /Erro some/ }))
    await userEvent.type(within(mud).getByLabelText('O que mudar no desenho'), 'logo menor')
    await userEvent.click(within(mud).getByRole('button', { name: 'Redesenhar' }))
    expect(api.pedidos.at(-1)).toEqual({ tipo: 'mudanca', obra_id: 'o2', dados: { etapa: 'lista_ajustar', id: 'l-000000000c', texto: 'logo menor' } })
    await userEvent.click(within(mud).getByRole('button', { name: 'Implementar 1 aprovado' }))
    expect(api.pedidos.at(-1)).toEqual({ tipo: 'mudanca', obra_id: 'o2', dados: { etapa: 'lista_implementar' } })
  })

  // Luiz (FIO, 26/12/2026 17h52): construída, mas só dá para testar no ar: o celular diz e publica dali.
  test('mudança construída esperando publicar: o celular mostra e o botão publica o que está pronto', async () => {
    const pedidos = [{ id: 'p013', nome: 'Conversa do FIO', status: 'em-andamento' as const, fila: null, podeCancelar: false, podeDescartar: false, andamento: 'publicar' as const }]
    const api = criarApiCelularFixture({ notebook: await nb(), momentos: { o2: pronta({ noar: { ...noarParado, fase: 'noar' as const, nome: 'orcamentos', endereco: 'https://orcamentos.vercel.app', novidade: false }, mudanca: { plano: null, pedidos, lista: [] } }) } })
    render(<AppCelular api={api} intervalo={20} />)
    await userEvent.click(await screen.findByRole('tab', { name: /Concluídas/ }))
    await userEvent.click(await screen.findByRole('button', { name: /Orçamentos rápidos/ }))
    await irAba('Pedidos')
    expect(await screen.findByText(/falta você publicar/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Publicar agora' }))
    expect(api.pedidos.at(-1)).toEqual({ tipo: 'publicar', obra_id: 'o2', dados: { acao: 'agora' } })
  })

  // Luiz (26/12/2026 12h49): a versão nova do mesmo arquivo virou um 2º pedido, sem ninguém avisar.
  test('versão nova do mesmo arquivo: a tela avisa e tira o pedido antigo com um toque', async () => {
    const x = { texto: 'x', estado: 'pronto' as const, desde: '2026-12-26T00:40:00.000Z', ajustes: 0 }
    const lista = [{ id: 'l-000000000a', titulo: 'Conversa antiga', ...x }, { id: 'l-000000000b', titulo: 'Conversa nova', versaoNovaDe: { id: 'l-000000000a', titulo: 'Conversa antiga' }, ...x }]
    const api = criarApiCelularFixture({ notebook: await nb(), momentos: { o2: pronta({ noar: { ...noarParado, fase: 'noar' as const, nome: 'orcamentos', endereco: 'https://orcamentos.vercel.app', novidade: false }, mudanca: { plano: null, pedidos: [], lista } }) } })
    render(<AppCelular api={api} intervalo={20} />)
    await userEvent.click(await screen.findByRole('tab', { name: /Concluídas/ }))
    await userEvent.click(await screen.findByRole('button', { name: /Orçamentos rápidos/ }))
    await irAba('Pedidos')
    const aviso = await screen.findByRole('group', { name: 'Versão nova do mesmo arquivo' })
    await userEvent.click(within(aviso).getByRole('button', { name: 'Ficar só com este' }))
    expect(api.pedidos.at(-1)).toEqual({ tipo: 'mudanca', obra_id: 'o2', dados: { etapa: 'lista_tirar', id: 'l-000000000a' } })
    expect(screen.queryByRole('group', { name: 'Versão nova do mesmo arquivo' })).toBeNull()
  })

  // Luiz (26/12/2026 12h44): "disparar a mudança pelo celular mesmo sem ver e aprovar tela a tela."
  test('"Construir sem ver as telas": um toque e o pedido vai para a obra; computador com Atlas antigo não mostra o botão', async () => {
    const item = { id: 'l-000000000b', titulo: 'Conversa do FIO', texto: 'x', estado: 'pronto' as const, desde: '2026-12-26T00:40:00.000Z', ajustes: 0 }
    const montar = async (semVer: boolean) => {
      const api = criarApiCelularFixture({ notebook: await nb(), momentos: { o2: pronta({ noar: { ...noarParado, fase: 'noar' as const, nome: 'orcamentos', endereco: 'https://orcamentos.vercel.app', novidade: false }, mudanca: { plano: null, pedidos: [], lista: [item], ...(semVer ? { semVer } : {}) } }) } })
      const tela = render(<AppCelular api={api} intervalo={20} />)
      await userEvent.click(await screen.findByRole('tab', { name: /Concluídas/ }))
      await userEvent.click(await screen.findByRole('button', { name: /Orçamentos rápidos/ }))
      await irAba('Pedidos')
      await userEvent.click(within(await screen.findByRole('region', { name: 'Mudanças' })).getByRole('button', { name: /Conversa do FIO/ }))
      return { api, tela }
    }
    const antigo = await montar(false)
    expect(screen.queryByRole('button', { name: 'Construir' })).toBeNull()
    antigo.tela.unmount()
    const { api } = await montar(true)
    await userEvent.click(screen.getByRole('button', { name: 'Construir' }))
    expect(api.pedidos.at(-1)).toEqual({ tipo: 'mudanca', obra_id: 'o2', dados: { etapa: 'lista_construir', id: 'l-000000000b' } })
    // Luiz (29/12/2026 21h04): o toque mostra na hora que valeu, na aba "Em obra", e o botão some.
    const recebido = await screen.findByRole('group', { name: 'Recebido: Conversa do FIO' })
    expect(await within(recebido).findByText('Recebido. Começando a construir…')).toBeInTheDocument()
    expect(screen.queryByText(/faz em até 20 segundos/)).toBeNull() // um recado só, sem dois tempos diferentes
    expect(screen.getByRole('button', { name: /1 Em obra/ })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.queryByRole('button', { name: 'Construir' })).toBeNull()
  })

  test('o computador diz que recebeu: reabrindo o app, o pedido continua em "Em obra", sem o botão de construir', async () => {
    const item = { id: 'l-000000000b', titulo: 'Conversa do FIO', texto: 'x', estado: 'desenhando' as const, desde: '2026-12-26T00:40:00.000Z', ajustes: 0, indo: true, andamento: { txt: 'Lendo o seu pedido', pct: 4 } }
    const api = criarApiCelularFixture({ notebook: await nb(), momentos: { o2: pronta({ noar: { ...noarParado, fase: 'noar' as const, nome: 'orcamentos', endereco: 'https://orcamentos.vercel.app', novidade: false }, mudanca: { plano: null, pedidos: [], lista: [item], semVer: true } }) } })
    render(<AppCelular api={api} intervalo={20} />)
    await userEvent.click(await screen.findByRole('tab', { name: /Concluídas/ }))
    await userEvent.click(await screen.findByRole('button', { name: /Orçamentos rápidos/ }))
    await irAba('Pedidos')
    expect(await screen.findByRole('group', { name: 'Recebido: Conversa do FIO' })).toHaveTextContent('Recebido. Começando a construir…')
    expect(screen.queryByText(/Desenhando/)).toBeNull()
  })

  // Luiz (28/12/2026 15h46): tocou em "Construir" com o Atlas ainda desenhando, a internet do celular oscilou e só apareceu um erro.
  test('ainda desenhando: o botão diz que pula o desenho; com a internet oscilando, a tela avisa que o pedido vai sozinho', async () => {
    const item = { id: 'l-000000000b', titulo: 'Conversa do FIO', texto: 'x', estado: 'desenhando' as const, desde: '2026-12-26T00:40:00.000Z', ajustes: 0 }
    const api = criarApiCelularFixture({ notebook: await nb(), momentos: { o2: pronta({ noar: { ...noarParado, fase: 'noar' as const, nome: 'orcamentos', endereco: 'https://orcamentos.vercel.app', novidade: false }, mudanca: { plano: null, pedidos: [], lista: [item], semVer: true } }) } })
    const original = api.pedir
    api.pedir = async (...a) => { await new Promise((r) => setTimeout(r, 4_600)); return original(...a) }
    render(<AppCelular api={api} intervalo={20} />)
    await userEvent.click(await screen.findByRole('tab', { name: /Concluídas/ }))
    await userEvent.click(await screen.findByRole('button', { name: /Orçamentos rápidos/ }))
    await irAba('Pedidos')
    await userEvent.click(within(await screen.findByRole('region', { name: 'Mudanças' })).getByRole('button', { name: /Conversa do FIO/ }))
    expect(screen.getByText(/O Atlas pula o desenho e já constrói/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Construir sem esperar o desenho' }))
    expect(screen.getByRole('group', { name: 'Recebido: Conversa do FIO' })).toHaveTextContent('Mandando para a obra…') // responde na hora
    expect(await screen.findByText(/Seu pedido está guardado aqui e vai sozinho/, {}, { timeout: 4_500 })).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByText(/Seu pedido está guardado aqui e vai sozinho/)).toBeNull(), { timeout: 3_000 })
    expect(api.pedidos.at(-1)).toMatchObject({ dados: { etapa: 'lista_construir' } })
  }, 15_000)

  test('pedido só por dentro: sem telas para ver, aprova direto pelo celular', async () => {
    const item = { id: 'l-000000000c', titulo: 'FIO volta a entender', texto: 'x', estado: 'pronto' as const, desde: '2026-12-26T00:40:00.000Z', ajustes: 0, semTela: true }
      const api = criarApiCelularFixture({ notebook: await nb(), momentos: { o2: pronta({ noar: { ...noarParado, fase: 'noar' as const, nome: 'orcamentos', endereco: 'https://orcamentos.vercel.app', novidade: false }, mudanca: { plano: null, pedidos: [], lista: [item], semVer: true } }) } })
    render(<AppCelular api={api} intervalo={20} />)
    await userEvent.click(await screen.findByRole('tab', { name: /Concluídas/ }))
    await userEvent.click(await screen.findByRole('button', { name: /Orçamentos rápidos/ }))
    await irAba('Pedidos')
    await userEvent.click(within(await screen.findByRole('region', { name: 'Mudanças' })).getByRole('button', { name: /Aprovar: FIO volta a entender/ }))
    expect(screen.queryByRole('button', { name: 'Ver e aprovar tela por tela' })).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Aprovar' }))
    expect(api.pedidos.at(-1)).toEqual({ tipo: 'mudanca', obra_id: 'o2', dados: { etapa: 'lista_aprovar', id: 'l-000000000c' } })
  })

  test('agente de sucesso pelo celular: conta o objetivo, testa e responde; "não funcionou" chama o Claude', async () => {
    const obj = { texto: '', provadoEm: null, mudouDepois: false, falhouEm: null, publicadoEm: '2026-12-27T06:57:00.000Z' }
    const passos = [{ nome: 'Colocar no ar', feito: true, agora: false }, { nome: 'Testar de verdade', feito: false, agora: true }]
    const montar = async (sucesso: unknown) => {
      const api = criarApiCelularFixture({ notebook: await nb(), momentos: { o2: { ...pronta({ noar: { ...noarParado, fase: 'noar' as const, nome: 'orcamentos', endereco: 'https://orcamentos.vercel.app', novidade: false } }), sucesso } as never } })
      const tela = render(<AppCelular api={api} intervalo={20} />)
      await userEvent.click(await screen.findByRole('tab', { name: /Concluídas/ })); await userEvent.click(await screen.findByRole('button', { name: /Orçamentos rápidos/ }))
      return { api, tela, cartao: await screen.findByRole('region', { name: 'Próximo passo da obra' }) }
    }
    const a = await montar({ caminho: { modo: 'cartao', tom: 'voce', titulo: 'Quando você vai dizer “funcionou”?', texto: 'x', acao: 'objetivo', botao: 'É isso', passos }, objetivo: obj })
    await userEvent.type(within(a.cartao).getByLabelText('O que o sistema precisa fazer'), 'anotar sozinho'); await userEvent.click(within(a.cartao).getByRole('button', { name: 'É isso' }))
    expect(a.api.pedidos.at(-1)).toEqual({ tipo: 'mudanca', obra_id: 'o2', dados: { etapa: 'objetivo', texto: 'anotar sozinho' } }); a.tela.unmount()
    const b = await montar({ caminho: { modo: 'cartao', tom: 'voce', titulo: 'Falta a prova de verdade', texto: 'x', acao: 'testar', botao: 'Funcionou', passos }, objetivo: { ...obj, texto: 'anotar sozinho' } })
    await userEvent.click(within(b.cartao).getByRole('button', { name: 'Não funcionou' }))
    expect(b.api.pedidos.slice(-2).map((x) => [x.tipo, x.dados])).toEqual([['mudanca', { etapa: 'objetivo_prova', funcionou: false }], ['ajuda', { mensagem: expect.stringContaining('anotar sozinho') }]])
  })

  test('serviço de fora pelo celular: vê o custo e escolhe configurar depois; servidor recebe só o id', async () => {
    const item = { id: 'l-000000000d', titulo: 'FIO com o Claude', texto: 'x', estado: 'servico' as const, desde: '2026-12-26T00:40:00.000Z', ajustes: 0, servicos: [{ id: 'anthropic', nome: 'Anthropic (Claude)', curto: 'x', para: 'entender as mensagens', custo: { reais: 15, premissa: 'x' }, aParte: 'y', site: 'https://platform.claude.com', situacao: 'falta' as const }] }
      const api = criarApiCelularFixture({ notebook: await nb(), momentos: { o2: pronta({ noar: { ...noarParado, fase: 'noar' as const, nome: 'orcamentos', endereco: 'https://orcamentos.vercel.app', novidade: false }, mudanca: { plano: null, pedidos: [], lista: [item], semVer: true } }) } })
    render(<AppCelular api={api} intervalo={20} />)
    await userEvent.click(await screen.findByRole('tab', { name: /Concluídas/ }))
    await userEvent.click(await screen.findByRole('button', { name: /Orçamentos rápidos/ }))
    await irAba('Pedidos')
    const cartao = await screen.findByRole('region', { name: 'Esta mudança precisa de um serviço de fora' })
    expect(within(cartao).getByText('R$ 15 por mês')).toBeInTheDocument()
    await userEvent.click(within(cartao).getByRole('button', { name: 'Construir e configurar depois' }))
    expect(api.pedidos.at(-1)).toEqual({ tipo: 'mudanca', obra_id: 'o2', dados: { etapa: 'lista_servico_depois', id: 'l-000000000d' } })
  })

  // Luiz (26/12/2026 06h23, FIO): "Quando a gente clica no pedido, não aparece nada" (só "Você pediu: “”" de lado) e não dava para
  // tirar o pedido "Desenhando". Agora o toque mostra o pedido inteiro (texto e arquivos) embaixo do cartão, e dá para tirar o pedido
  // em qualquer estado: deslizando o cartão para a esquerda ou pelo botão, sempre com confirmação.
  test('pedido da lista: toque mostra tudo o que foi pedido; deslizar para a esquerda mostra Tirar; tirar pede confirmação', async () => {
    const longo = 'Revisão de UX do FIO: um botão principal por tela. ' + 'Detalhe. '.repeat(120) + 'FIM DO PEDIDO'
    const lista = [{ id: 'l-000000000b', titulo: 'Mudança', texto: longo, arquivos: ['FIO-REVISAO-UX.md'], estado: 'desenhando' as const, desde: '2026-12-26T00:40:00.000Z', ajustes: 0 }]
    const api = criarApiCelularFixture({ notebook: await nb(), momentos: { o2: pronta({ noar: { ...noarParado, fase: 'noar' as const, nome: 'orcamentos', endereco: 'https://orcamentos.vercel.app', novidade: false }, mudanca: { plano: null, pedidos: [], lista } }) } })
    render(<AppCelular api={api} intervalo={20} />)
    await userEvent.click(await screen.findByRole('tab', { name: /Concluídas/ }))
    await userEvent.click(await screen.findByRole('button', { name: /Orçamentos rápidos/ }))
    await irAba('Pedidos')
    const mud = await screen.findByRole('region', { name: 'Mudanças' })
    const cartao = within(mud).getByRole('button', { name: /^Mudança/ })
    // Deslizar para a esquerda revela o Tirar.
    fireEvent.pointerDown(cartao, { clientX: 300, pointerId: 1 })
    fireEvent.pointerMove(cartao, { clientX: 180, pointerId: 1 })
    fireEvent.pointerUp(cartao, { clientX: 180, pointerId: 1 })
    expect(within(mud).getByRole('button', { name: 'Tirar o pedido Mudança da lista' })).toBeVisible()
    // Tocar no cartão deslizado só o fecha (como no iPhone); tocar de novo abre o pedido inteiro, embaixo.
    await userEvent.click(cartao)
    expect(within(mud).queryByRole('region', { name: 'O que você pediu' })).toBeNull()
    await userEvent.click(cartao)
    const det = within(mud).getByRole('region', { name: 'O que você pediu' })
    expect(det).toHaveTextContent('FIM DO PEDIDO')
    expect(det).toHaveTextContent('FIO-REVISAO-UX.md')
    await userEvent.click(within(mud).getByRole('button', { name: 'Tirar da lista' }))
    const conf = within(mud).getByRole('alertdialog', { name: 'Tirar este pedido?' })
    await userEvent.click(within(conf).getByRole('button', { name: 'Sim, tirar' }))
    expect(api.pedidos.at(-1)).toEqual({ tipo: 'mudanca', obra_id: 'o2', dados: { etapa: 'lista_tirar', id: 'l-000000000b' } })
  })

  // Luiz (26/12/2026 06h00, FIO): "Está assim desde ontem 'desenhando' e nada aconteceu". O notebook estava desligado desde as
  // 21h42: quem desenha e constrói é ele. Com o notebook desligado, o celular diz isso em vez de "Desenhando" e de hora de começar.
  test('notebook desligado: a lista e a fila dizem que esperam o notebook ligar, sem "Desenhando" nem hora velha', async () => {
    const lista = [{ id: 'l-000000000b', titulo: 'Mudança', texto: 'Revisão de UX', estado: 'desenhando' as const, desde: '2026-12-26T00:40:00.000Z', ajustes: 0 }]
    const pedidos = [{ id: 'p011', nome: 'FIO volta a responder', status: 'em-andamento' as const, fila: 'fila' as const, posicao: 5, comecaEm: '2026-12-26T02:30:00.000Z', podeCancelar: true, podeDescartar: false }]
    const api = criarApiCelularFixture({ ligado: false, notebook: await nb(), momentos: { o2: pronta({ noar: { ...noarParado, fase: 'noar' as const, nome: 'orcamentos', endereco: 'https://orcamentos.vercel.app', novidade: false }, mudanca: { plano: null, pedidos, lista } }) } })
    render(<AppCelular api={api} intervalo={20} />)
    await userEvent.click(await screen.findByRole('tab', { name: /Concluídas/ }))
    await userEvent.click(await screen.findByRole('button', { name: /Orçamentos rápidos/ }))
    await irAba('Pedidos')
    const mud = await screen.findByRole('region', { name: 'Mudanças' })
    expect(within(mud).queryByText('Desenhando')).toBeNull()
    expect(within(within(mud).getByRole('list', { name: 'Pedidos sendo desenhados' })).getByText('Espera o notebook ligar')).toBeInTheDocument()
    expect(within(mud).getByText(/O notebook está desligado: quem desenha e constrói é ele/)).toBeInTheDocument()
    await irEtapa('Em obra')
    expect(within(mud).getByText(/5ª da fila: começa quando o notebook ligar/)).toBeInTheDocument()
    expect(within(mud).queryByText(/por volta das/)).toBeNull()
  })

  // Luiz (01/12/2026): o desenho de como vai ficar e o "Não ficou assim" também pelo celular.
  test('mudança com desenho: ajustar o desenho, desistir, pode construir; e "Não ficou assim" na que está para conferir', async () => {
    const noar = { ...noarParado, fase: 'noar' as const, nome: 'orcamentos', endereco: 'https://orcamentos.vercel.app', novidade: false }
    const api = criarApiCelularFixture({ notebook: await nb(), momentos: { o2: pronta({ noar, mudanca: { plano: { entendi: 'Você quer ver as fotos grandes ao tocar. Vou:', passos: ['Abrir a foto grande'], minutos: 40, bloqueado: null }, previa: { desenho: 2, telas: ['Fotos do serviço'] }, pedidos: [{ id: 'p1', nome: 'Botão maior', status: 'para-conferir', fila: null, podeCancelar: false, podeDescartar: true }] } }) } })
    render(<AppCelular api={api} intervalo={20} />)
    await userEvent.click(await screen.findByRole('tab', { name: /Concluídas/ }))
    await userEvent.click(await screen.findByRole('button', { name: /Orçamentos rápidos/ }))
    await irAba('Pedidos')
    const mud = await screen.findByRole('region', { name: 'Mudanças' })
    expect(within(mud).getByText(/Desenho 2 · Fotos do serviço/)).toBeInTheDocument()
    expect(within(mud).queryByRole('button', { name: 'Pode fazer' })).not.toBeInTheDocument()
    await userEvent.type(within(mud).getByLabelText('O que mudar no desenho'), 'setas maiores')
    await userEvent.click(within(mud).getByRole('button', { name: 'Redesenhar' }))
    expect(api.pedidos.at(-1)).toEqual({ tipo: 'mudanca', obra_id: 'o2', dados: { etapa: 'desenho_ajustar', texto: 'setas maiores' } })
    await userEvent.click(within(mud).getByRole('button', { name: /Está assim, pode construir/ }))
    expect(api.pedidos.at(-1)).toEqual({ tipo: 'mudanca', obra_id: 'o2', dados: { etapa: 'fazer' } })
    await userEvent.click(within(mud).getByRole('button', { name: 'Desistir' }))
    expect(api.pedidos.at(-1)).toEqual({ tipo: 'mudanca', obra_id: 'o2', dados: { etapa: 'desistir' } })
    await irEtapa('Publicar')
    await userEvent.click(within(mud).getByRole('button', { name: /Botão maior/ }))
    const det = screen.getByRole('dialog', { name: 'Botão maior' })
    await userEvent.click(within(det).getByRole('button', { name: 'Não ficou assim' }))
    await userEvent.type(within(det).getByLabelText('O que ficou diferente'), 'o botão ficou pequeno')
    await userEvent.click(within(det).getByRole('button', { name: /Ajustar esta mudança/ }))
    expect(api.pedidos.at(-1)).toEqual({ tipo: 'mudanca', obra_id: 'o2', dados: { etapa: 'nao_ficou', id: 'p1', texto: 'o botão ficou pequeno' } })
  })

  // Luiz (03/12/2026, protótipo "Mudanças no celular" aprovado): a lista era uma pilha de botões espremidos e títulos cortados.
  test('mudanças separadas por situação, com título curto, origem, andamento e um só botão principal', async () => {
    const noar = { ...noarParado, fase: 'noar' as const, nome: 'orcamentos', endereco: 'https://orcamentos.vercel.app', novidade: false }
    const pedidos = [
      { id: 'p5', nome: 'Pedido feito na Ajuda do Atlas. O client', titulo: 'Preços automáticos do orçamento', origem: 'ajuda' as const, status: 'em-andamento' as const, fila: 'agora' as const, podeCancelar: true, podeDescartar: false, pct: 75 },
      { id: 'p4', nome: 'Muitos itens do orçamento ficaram, sem p', titulo: 'Itens do orçamento sem preço', origem: 'pedido' as const, status: 'para-conferir' as const, fila: null, podeCancelar: false, podeDescartar: true, prontoEm: new Date().toISOString(), texto: 'Muitos itens ficaram sem preço', combinado: ['Você quer os itens com preço. Vou:', 'Buscar o preço na tabela'] },
      { id: 'p3', nome: 'Mudança pelo print', origem: 'print' as const, status: 'para-conferir' as const, fila: null, podeCancelar: false, podeDescartar: true },
      { id: 'p2', nome: 'Na hora de enviar a planta', status: 'no-ar' as const, fila: null, podeCancelar: false, podeDescartar: false },
      { id: 'p1', nome: 'Antiga', status: 'descartada' as const, fila: null, podeCancelar: false, podeDescartar: false },
    ]
    const api = criarApiCelularFixture({ notebook: await nb(), momentos: { o2: pronta({ noar, mudanca: { plano: null, pedidos } }) } })
    render(<AppCelular api={api} intervalo={20} />)
    await userEvent.click(await screen.findByRole('tab', { name: /Concluídas/ }))
    await userEvent.click(await screen.findByRole('button', { name: /Orçamentos rápidos/ }))
    await irAba('Pedidos')
    const mud = await screen.findByRole('region', { name: 'Mudanças' })
    // Abre na etapa que espera ele, e cada etapa mostra só o que é dela.
    expect(abaPedidos('Publicar')).toHaveAttribute('aria-pressed', 'true')
    expect(['Desenho', 'Aprovar', 'Em obra', 'Publicar', 'No ar'].map((n) => abaPedidos(n as 'Desenho').textContent)).toEqual(['0 Desenho', '0 Aprovar', '1 Em obra', '2 Publicar', '1 No ar'])
    expect(within(mud).queryByText('Preços automáticos do orçamento')).not.toBeInTheDocument()
    await irEtapa('Desenho')
    expect(within(mud).getByText('Nada sendo desenhado agora.')).toBeInTheDocument()
    await irEtapa('Publicar')
    await userEvent.click(within(mud).getByRole('button', { name: 'Testar as 2 agora' }))
    expect(api.pedidos.at(-1)).toEqual({ tipo: 'mudanca', obra_id: 'o2', dados: { etapa: 'testar_prontas' } })
    await irEtapa('Em obra')
    const fazendo = within(mud).getByRole('group', { name: 'Fazendo agora · 1' })
    expect(within(fazendo).getByText('Preços automáticos do orçamento')).toBeInTheDocument()
    expect(within(fazendo).getByText('Pela Ajuda')).toBeInTheDocument()
    expect(within(fazendo).getByText(/75%/)).toBeInTheDocument()
    expect(within(mud).queryByText(/Pedido feito na Ajuda do Atlas/)).not.toBeInTheDocument()
    await userEvent.click(within(fazendo).getByRole('button', { name: 'Cancelar' }))
    expect(api.pedidos.at(-1)).toEqual({ tipo: 'mudanca', obra_id: 'o2', dados: { etapa: 'cancelar', id: 'p5' } })
    // Luiz (26/12/2026 20h20): depois do toque o cartão ficava igual, com o botão, e parecia que não tinha cancelado.
    expect(await within(fazendo).findByText('Cancelando… some daqui em alguns segundos.')).toBeInTheDocument()
    expect(within(fazendo).queryByRole('button', { name: 'Cancelar' })).toBeNull()
    await irEtapa('Publicar')
    const prontas = within(mud).getByRole('group', { name: 'Publicar 2 mudanças' })
    expect(within(prontas).getByText('Pelo print')).toBeInTheDocument()
    expect(within(prontas).queryByRole('button', { name: 'Descartar' })).not.toBeInTheDocument()
    expect(within(mud).queryByText('Na hora de enviar a planta')).not.toBeInTheDocument()
    expect(within(mud).queryByText('Antiga')).not.toBeInTheDocument()
    await userEvent.click(within(prontas).getByRole('button', { name: /Itens do orçamento sem preço/ }))
    const det = screen.getByRole('dialog', { name: 'Itens do orçamento sem preço' })
    expect(within(det).getByText(/Pronta hoje/)).toBeInTheDocument()
    expect(within(det).getByText(/Muitos itens ficaram sem preço/)).toBeInTheDocument()
    expect(within(det).getByText('Buscar o preço na tabela')).toBeInTheDocument()
    await userEvent.click(within(det).getByRole('button', { name: 'Voltar para as mudanças' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  // Luiz (26/12/2026 11h24): publicar uma a uma, também pelo celular.
  test('publicar só as marcadas pelo celular; o texto do teste abre no toque', async () => {
    const noar = { ...noarParado, fase: 'noar' as const, nome: 'orcamentos', endereco: 'https://orcamentos.vercel.app', novidade: false }
    const x = { status: 'para-conferir' as const, fila: null, podeCancelar: false, podeDescartar: true }
    const pedidos = [{ id: 'p012', nome: 'Selo', prova: 'abriu' as const, respostaTeste: 'Só dá para ver no ar.', ...x }, { id: 'p010', nome: 'Z-API', prova: 'vista' as const, ...x }, { id: 'p013', nome: 'Nova', ...x }]
    const api = criarApiCelularFixture({ notebook: await nb(), momentos: { o2: pronta({ noar, mudanca: { plano: null, pedidos } }) } })
    render(<AppCelular api={api} intervalo={20} />)
    await userEvent.click(await screen.findByRole('tab', { name: /Concluídas/ }))
    await userEvent.click(await screen.findByRole('button', { name: /Orçamentos rápidos/ }))
    await irAba('Pedidos')
    const mud = await screen.findByRole('region', { name: 'Mudanças' })
    // Protótipo A (27/12/2026): na lista fica só o resultado curto; o texto do teste abre no toque.
    expect(within(mud).queryByText('Só dá para ver no ar.')).not.toBeInTheDocument()
    await userEvent.click(within(mud).getByRole('button', { name: /Selo/ }))
    expect(within(screen.getByRole('dialog', { name: 'Selo' })).getByText('Só dá para ver no ar.')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Voltar para as mudanças' }))
    await userEvent.click(within(mud).getByRole('checkbox', { name: 'Publicar: Nova' }))
    expect(within(mud).getByRole('button', { name: 'Publicar as 3' })).toBeInTheDocument()
    await userEvent.click(within(mud).getByRole('checkbox', { name: 'Publicar: Nova' }))
    await userEvent.click(within(mud).getByRole('button', { name: 'Publicar as 2 marcadas' }))
    expect(api.pedidos.at(-1)).toEqual({ tipo: 'publicar', obra_id: 'o2', dados: { acao: 'escolhidas', ids: ['p012', 'p010'] } })
  })

  test('hora prevista, "Ver como ficou" e pedido com print (os 3 itens que faltavam do protótipo)', async () => {
    const noar = { ...noarParado, fase: 'noar' as const, nome: 'orcamentos', endereco: 'https://orcamentos.vercel.app', novidade: false }
    const pedidos = [
      { id: 'p5', nome: 'x', titulo: 'Preços automáticos', status: 'em-andamento' as const, fila: 'agora' as const, podeCancelar: true, podeDescartar: false, pct: 75, terminaEm: '2026-12-04T00:20:00Z' },
      { id: 'p4', nome: 'x', titulo: 'Itens sem preço', status: 'para-conferir' as const, fila: null, podeCancelar: false, podeDescartar: true, temPrint: true },
      { id: 'p3', nome: 'x', titulo: 'Sem print', status: 'para-conferir' as const, fila: null, podeCancelar: false, podeDescartar: true },
    ]
    const api = criarApiCelularFixture({ notebook: await nb(), momentos: { o2: pronta({ noar, mudanca: { plano: null, pedidos } }) } })
    render(<AppCelular api={api} intervalo={20} />)
    await userEvent.click(await screen.findByRole('tab', { name: /Concluídas/ }))
    await userEvent.click(await screen.findByRole('button', { name: /Orçamentos rápidos/ }))
    await irAba('Pedidos')
    const mud = await screen.findByRole('region', { name: 'Mudanças' })
    await irEtapa('Em obra')
    expect(within(mud).getByText(/75% · termina por volta das 21h20/)).toBeInTheDocument()
    await irEtapa('Publicar')
    await userEvent.click(within(mud).getByRole('button', { name: /Sem print/ }))
    expect(within(screen.getByRole('dialog', { name: 'Sem print' })).queryByRole('button', { name: 'Ver como ficou' })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Voltar para as mudanças' }))
    await userEvent.click(within(mud).getByRole('button', { name: /Itens sem preço/ }))
    await userEvent.click(within(screen.getByRole('dialog', { name: 'Itens sem preço' })).getByRole('button', { name: 'Ver como ficou' }))
    expect(api.pedidos.at(-1)).toEqual({ tipo: 'mudanca', obra_id: 'o2', dados: { etapa: 'ver', id: 'p4' } })
    await userEvent.click(screen.getByRole('button', { name: 'Voltar para as mudanças' }))
    await userEvent.click(within(mud).getByRole('button', { name: /Pedir mudança/ }))
    const pedir = screen.getByRole('dialog', { name: 'Pedir mudança' })
    await userEvent.upload(within(pedir).getByLabelText('Mandar um print'), new File([new Uint8Array([0xff, 0xd8, 0xff])], 'print.jpg', { type: 'image/jpeg' }))
    expect(await within(pedir).findByText(/1 print vai junto/, {}, { timeout: 5000 })).toBeInTheDocument()
    await userEvent.click(within(pedir).getByRole('button', { name: 'Mandar o pedido' }))
    expect(api.pedidos.at(-1)).toEqual({ tipo: 'mudanca', obra_id: 'o2', dados: { etapa: 'entender', texto: '', referencias: [expect.any(String)] } })
  })

  test('proposta 3: o detalhe da mudança pronta diz se o Atlas conferiu de verdade; valor estranho do servidor não passa', async () => {
    const noar = { ...noarParado, fase: 'noar' as const, nome: 'orcamentos', endereco: 'https://orcamentos.vercel.app', novidade: false }
    const pedidos = [
      { id: 'p4', nome: 'x', titulo: 'Conferida', status: 'para-conferir' as const, fila: null, podeCancelar: false, podeDescartar: true, prova: 'vista' as const },
      { id: 'p3', nome: 'x', titulo: 'Sem conferir', status: 'para-conferir' as const, fila: null, podeCancelar: false, podeDescartar: true, prova: 'sem-prova' as const },
    ]
    const api = criarApiCelularFixture({ notebook: await nb(), momentos: { o2: pronta({ noar, mudanca: { plano: null, pedidos } }) } })
    render(<AppCelular api={api} intervalo={20} />)
    await userEvent.click(await screen.findByRole('tab', { name: /Concluídas/ }))
    await userEvent.click(await screen.findByRole('button', { name: /Orçamentos rápidos/ }))
    await irAba('Pedidos')
    const mud = await screen.findByRole('region', { name: 'Mudanças' })
    await userEvent.click(within(mud).getByRole('button', { name: /Sem conferir/ }))
    expect(within(screen.getByRole('dialog', { name: 'Sem conferir' })).getByText(/^Falta testar$/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Voltar para as mudanças' }))
    await userEvent.click(within(mud).getByRole('button', { name: /Conferida/ }))
    expect(within(screen.getByRole('dialog', { name: 'Conferida' })).getByText('Testada')).toBeInTheDocument()
    const [, m] = lerMomento({ obra_id: 'o1', nivel: 'pronta', titulo: 'Pronta', mudanca: { plano: null, pedidos: [{ id: 'a', nome: 'n', status: 'para-conferir', prova: 'vista' }, { id: 'b', nome: 'n', status: 'para-conferir', prova: '<b>ok</b>' }] } })!
    expect(m.mudanca!.pedidos.map((q) => q.prova)).toEqual(['vista', undefined])
  })

  test('proposta 4: a mudança que parou no meio diz isso na lista (e não mostra hora prevista)', async () => {
    const noar = { ...noarParado, fase: 'noar' as const, nome: 'orcamentos', endereco: 'https://orcamentos.vercel.app', novidade: false }
    const pedidos = [{ id: 'p5', nome: 'x', titulo: 'Preços automáticos', status: 'em-andamento' as const, fila: 'agora' as const, podeCancelar: true, podeDescartar: false, pct: 40, andamento: 'parada' as const }]
    const api = criarApiCelularFixture({ notebook: await nb(), momentos: { o2: pronta({ noar, mudanca: { plano: null, pedidos } }) } })
    render(<AppCelular api={api} intervalo={20} />)
    await userEvent.click(await screen.findByRole('tab', { name: /Concluídas/ }))
    await userEvent.click(await screen.findByRole('button', { name: /Orçamentos rápidos/ }))
    await irAba('Pedidos')
    const mud = await screen.findByRole('region', { name: 'Mudanças' })
    expect(within(mud).getByText(/parou antes de terminar/)).toBeInTheDocument()
    expect(within(mud).queryByText(/termina por volta/)).not.toBeInTheDocument()
    const [, m] = lerMomento({ obra_id: 'o1', nivel: 'pronta', titulo: 'Pronta', mudanca: { plano: null, pedidos: [{ id: 'a', nome: 'n', status: 'em-andamento', andamento: 'cota' }, { id: 'b', nome: 'n', status: 'em-andamento', andamento: 'xx' }] } })!
    expect(m.mudanca!.pedidos.map((q) => q.andamento)).toEqual(['cota', undefined])
  })

  test('proposta 5: a mudança na fila diz a posição e por volta de que horas começa', async () => {
    const noar = { ...noarParado, fase: 'noar' as const, nome: 'orcamentos', endereco: 'https://orcamentos.vercel.app', novidade: false }
    const pedidos = [{ id: 'fila-1', nome: 'x', titulo: 'Exportar em PDF', status: 'em-andamento' as const, fila: 'fila' as const, podeCancelar: false, podeDescartar: false, posicao: 1, comecaEm: '2026-12-04T00:20:00Z' }]
    const api = criarApiCelularFixture({ notebook: await nb(), momentos: { o2: pronta({ noar, mudanca: { plano: null, pedidos } }) } })
    render(<AppCelular api={api} intervalo={20} />)
    await userEvent.click(await screen.findByRole('tab', { name: /Concluídas/ }))
    await userEvent.click(await screen.findByRole('button', { name: /Orçamentos rápidos/ }))
    await irAba('Pedidos')
    expect(within(await screen.findByRole('region', { name: 'Mudanças' })).getByText(/1ª da fila: começa sozinha por volta das 21h20/)).toBeInTheDocument()
  })

  test('lerMomento: hora prevista, temPrint e o print pronto (comoFicou) passam limpos', () => {
    const [, m] = lerMomento({ obra_id: 'o1', nivel: 'pronta', titulo: 'Pronta', mudanca: { plano: null, comoFicou: 'p4', pedidos: [{ id: 'p4', nome: 'n', status: 'para-conferir', temPrint: true, terminaEm: 'já já' }, { id: 'p5', nome: 'n', status: 'em-andamento', terminaEm: '2026-12-04T00:20:00.000Z', temPrint: 'sim' }] } })!
    expect(m.mudanca!.comoFicou).toBe('p4')
    expect(m.mudanca!.pedidos[0]).toEqual(expect.objectContaining({ temPrint: true })); expect(m.mudanca!.pedidos[0].terminaEm).toBeUndefined()
    expect(m.mudanca!.pedidos[1].terminaEm).toBe('2026-12-04T00:20:00.000Z'); expect(m.mudanca!.pedidos[1].temPrint).toBeUndefined()
    expect(lerMomento({ obra_id: 'o1', nivel: 'pronta', titulo: 'P', mudanca: { plano: null, comoFicou: '../x', pedidos: [] } })![1].mudanca!.comoFicou).toBeUndefined()
  })

  test('lerMomento leva título, origem, andamento e o combinado da mudança (limpos) até o celular', () => {
    const [, m] = lerMomento({ obra_id: 'o1', nivel: 'pronta', titulo: 'Pronta', mudanca: { plano: null, pedidos: [{ id: 'p1', nome: 'n', status: 'para-conferir', titulo: 't'.repeat(200), origem: 'ajuda', pct: 250, prontoEm: '2026-12-03T22:40:00Z', combinado: ['a', 2, 'c'.repeat(500)] }, { id: 'p2', nome: 'n', status: 'no-ar', origem: 'hack', prontoEm: 'ontem' }] } })!
    const [a, b] = m.mudanca!.pedidos
    expect(a.titulo!.length).toBeLessThanOrEqual(80)
    expect(a.origem).toBe('ajuda'); expect(a.pct).toBe(100); expect(a.prontoEm).toBe('2026-12-03T22:40:00Z')
    expect(a.combinado).toEqual(['a', 'c'.repeat(200)])
    expect(b.origem).toBeUndefined(); expect(b.prontoEm).toBeUndefined()
  })

  test('lerMomento leva o desenho da mudança (curto) até o celular', () => {
    const [, m] = lerMomento({ obra_id: 'o1', nivel: 'pronta', titulo: 'Pronta', mudanca: { plano: null, previa: { desenho: 3, telas: ['Fotos', 'x'.repeat(300)] }, pedidos: [] } })!
    expect(m.mudanca!.previa!.desenho).toBe(3)
    expect(m.mudanca!.previa!.telas[1].length).toBeLessThanOrEqual(60)
  })

  // Luiz (01/12/2026): no celular, tocar no pedido mostra o texto inteiro.
  test('pedido de mudança: tocar mostra o texto inteiro do cliente', async () => {
    const noar = { ...noarParado, fase: 'noar' as const, nome: 'orcamentos', endereco: 'https://orcamentos.vercel.app', novidade: false }
    const longo = 'a pré visualização das imagens não está aparecendo quando eu faço a pesquisa, quero igual ao Google Imagens'
    const api = criarApiCelularFixture({ notebook: await nb(), momentos: { o2: pronta({ noar, mudanca: { plano: null, pedidos: [{ id: 'p1', nome: 'a pré visualização das imagens não', status: 'no-ar', fila: null, podeCancelar: false, podeDescartar: false, texto: longo }] } }) } })
    render(<AppCelular api={api} intervalo={20} />)
    await userEvent.click(await screen.findByRole('tab', { name: /Concluídas/ }))
    await userEvent.click(await screen.findByRole('button', { name: /Orçamentos rápidos/ }))
    await irAba('Pedidos')
    const mud = await screen.findByRole('region', { name: 'Mudanças' })
    expect(screen.queryByText(new RegExp(longo))).not.toBeInTheDocument()
    await irEtapa('No ar')
    await userEvent.click(within(mud).getByRole('button', { name: /a pré visualização das imagens não/ }))
    const det = screen.getByRole('dialog', { name: 'a pré visualização das imagens não' })
    expect(within(det).getByText(new RegExp(longo))).toBeInTheDocument()
    expect(within(det).getByRole('button', { name: 'Não ficou assim' })).toBeInTheDocument()
    expect(within(det).queryByRole('button', { name: 'Descartar' })).not.toBeInTheDocument()
  })

  test('ocorrência: o passo a passo aparece e a chave vai trancada; "Fazer depois" adia', async () => {
    const ocorrencia = { id: 2, titulo: 'Conecte o WhatsApp da barbearia', motivo: 'Só você pode criar a chave.', minutos: 5, passos: [{ titulo: 'Abra o Meta Business', desc: '' }], campo: { rotulo: 'Chave do WhatsApp', dica: 'Começa com EAA' } }
    const api = criarApiCelularFixture({ notebook: await nb(), momentos: { o1: { nivel: 'precisa', selo: 'Precisa de você', rotulo: 'PRECISA DE VOCÊ', titulo: 'A obra precisa de uma coisa que só você pode fazer.', texto: '', acoes: ['ajuda'], ajuda: [], ocorrencia } } })
    render(<AppCelular api={api} intervalo={20} />)
    await userEvent.click(await screen.findByRole('button', { name: /Agenda da Barbearia/ }))
    const cartao = await screen.findByRole('region', { name: 'Só você pode fazer' })
    expect(within(cartao).getByText('Abra o Meta Business')).toBeInTheDocument()
    await userEvent.type(within(cartao).getByLabelText('Chave do WhatsApp'), 'EAAsegredo123')
    await userEvent.click(within(cartao).getByRole('button', { name: 'Mandar e continuar' }))
    await waitFor(() => expect(api.pedidos.at(-1)!.tipo).toBe('ocorrencia'))
    expect(api.pedidos.at(-1)!.dados).toEqual(expect.objectContaining({ id: 2, acao: 'resolver', cifra: expect.objectContaining({ k: expect.any(String) }) }))
    expect(JSON.stringify(api.pedidos.at(-1))).not.toContain('EAAsegredo')
    await userEvent.click(within(cartao).getByRole('button', { name: 'Fazer depois' }))
    expect(api.pedidos.at(-1)).toEqual({ tipo: 'ocorrencia', obra_id: 'o1', dados: { id: 2, acao: 'adiar' } })
  })

  // Luiz (25/12/2026 22h01, FIO): colou um documento .md inteiro (11 mil letras) e o celular respondeu "Pedido inválido.". Agora dá
  // para mandar o arquivo junto do pedido (vai trancado) e o texto longo colado vira um arquivo trancado sozinho, sem erro.
  test('pedir mudança: manda um arquivo .md junto, trancado; o campo abre vazio, sem texto de exemplo', async () => {
    const api = criarApiCelularFixture({ notebook: await nb(), momentos: { o2: pronta({ noar: noarParado, mudanca: { plano: null, pedidos: [] } }) } })
    render(<AppCelular api={api} intervalo={20} />)
    await userEvent.click(await screen.findByRole('tab', { name: /Concluídas/ }))
    await userEvent.click(await screen.findByRole('button', { name: /Orçamentos rápidos/ }))
    await irAba('Pedidos')
    await userEvent.click(within(screen.getByRole('region', { name: 'Mudanças' })).getByRole('button', { name: /Pedir mudança/ }))
    const pedir = screen.getByRole('dialog', { name: 'Pedir mudança' })
    expect(within(pedir).getByLabelText('O que você quer mudar')).not.toHaveAttribute('placeholder')
    await userEvent.upload(within(pedir).getByLabelText('Mandar um arquivo (.md, PDF, Word…)'), new File(['# Revisão de UX\n- botão azul\n'], 'FIO-REVISAO-UX.md', { type: 'text/markdown' }))
    expect(await within(pedir).findByText(/FIO-REVISAO-UX\.md/)).toBeInTheDocument()
    expect(api.arquivosEnviados).toHaveLength(1)
    expect(JSON.stringify(api.arquivosEnviados)).not.toContain(btoa('# Revis'))
    await userEvent.click(within(pedir).getByRole('button', { name: 'Mandar o pedido' }))
    await waitFor(() => expect(api.pedidos.at(-1)!.tipo).toBe('mudanca'))
    expect(api.pedidos.at(-1)!.dados).toEqual({ etapa: 'entender', texto: '', arquivos: [{ ref: expect.stringMatching(/^[0-9a-f]{32}$/), nome: 'FIO-REVISAO-UX.md' }] })
  })

  test('pedir mudança: texto colado muito longo vira arquivo trancado e vai sem "Pedido inválido"', async () => {
    const api = criarApiCelularFixture({ notebook: await nb(), momentos: { o2: pronta({ noar: noarParado, mudanca: { plano: null, pedidos: [] } }) } })
    render(<AppCelular api={api} intervalo={20} />)
    await userEvent.click(await screen.findByRole('tab', { name: /Concluídas/ }))
    await userEvent.click(await screen.findByRole('button', { name: /Orçamentos rápidos/ }))
    await irAba('Pedidos')
    await userEvent.click(within(screen.getByRole('region', { name: 'Mudanças' })).getByRole('button', { name: /Pedir mudança/ }))
    const pedir = screen.getByRole('dialog', { name: 'Pedir mudança' })
    const longo = 'Revisão de UX do FIO. '.repeat(500)
    fireEvent.change(within(pedir).getByLabelText('O que você quer mudar'), { target: { value: longo } })
    expect(within(pedir).getByText(/vai como arquivo/)).toBeInTheDocument()
    await userEvent.click(within(pedir).getByRole('button', { name: 'Mandar o pedido' }))
    await waitFor(() => expect(api.pedidos.at(-1)!.tipo).toBe('mudanca'))
    expect(api.arquivosEnviados).toHaveLength(1)
    expect(api.pedidos.at(-1)!.dados).toEqual({ etapa: 'entender', texto: '', arquivos: [{ ref: expect.stringMatching(/^[0-9a-f]{32}$/), nome: 'pedido.md' }] })
  })

  // Pendência (Luiz, 04/12/2026): planilha e PDF pelo celular numa parada. O arquivo sobe trancado; o pedido leva só id e nome.
  test('ocorrência: dá para mandar planilha ou PDF pelo celular; vai trancado e o botão vira "Já mandei o arquivo: continuar"', async () => {
    const ocorrencia = { id: 2, titulo: 'A obra precisa da tabela de preços', motivo: 'O Atlas não conseguiu baixar a tabela sozinho.', minutos: 5, passos: [], campo: null }
    const api = criarApiCelularFixture({ notebook: await nb(), momentos: { o1: { nivel: 'precisa', selo: 'Precisa de você', rotulo: 'PRECISA DE VOCÊ', titulo: 'A obra precisa de uma coisa que só você pode fazer.', texto: '', acoes: ['ajuda'], ajuda: [], ocorrencia } } })
    render(<AppCelular api={api} intervalo={20} />)
    await userEvent.click(await screen.findByRole('button', { name: /Agenda da Barbearia/ }))
    const cartao = await screen.findByRole('region', { name: 'Só você pode fazer' })
    expect(within(cartao).queryByRole('button', { name: 'Já mandei o arquivo: continuar' })).not.toBeInTheDocument()
    const campo = within(cartao).getByLabelText('Mandar planilha, PDF ou outro arquivo')
    await userEvent.upload(campo, new File(['nome;preco\ncorte;40\n'], 'Tabela DER-MG.csv', { type: 'text/csv' }))
    expect(await within(cartao).findByText(/Tabela DER-MG\.csv/)).toBeInTheDocument()
    expect(api.arquivosEnviados).toHaveLength(1)
    expect(JSON.stringify(api.arquivosEnviados)).not.toContain(btoa('nome;preco'))
    await userEvent.click(within(cartao).getByRole('button', { name: 'Já mandei o arquivo: continuar' }))
    await waitFor(() => expect(api.pedidos.at(-1)!.tipo).toBe('ocorrencia'))
    expect(api.pedidos.at(-1)!.dados).toEqual({ id: 2, acao: 'resolver', arquivos: [{ ref: expect.stringMatching(/^[0-9a-f]{32}$/), nome: 'Tabela DER-MG.csv' }] })
  })

  test('ocorrência: arquivo de tipo que não serve ou maior que 5 MB não sobe, e o celular explica', async () => {
    const ocorrencia = { id: 2, titulo: 'A obra precisa da tabela de preços', motivo: '', minutos: 5, passos: [], campo: null }
    const api = criarApiCelularFixture({ notebook: await nb(), momentos: { o1: { nivel: 'precisa', selo: 'Precisa de você', rotulo: 'PRECISA DE VOCÊ', titulo: 'x', texto: '', acoes: ['ajuda'], ajuda: [], ocorrencia } } })
    render(<AppCelular api={api} intervalo={20} />)
    await userEvent.click(await screen.findByRole('button', { name: /Agenda da Barbearia/ }))
    const cartao = await screen.findByRole('region', { name: 'Só você pode fazer' })
    const campo = within(cartao).getByLabelText('Mandar planilha, PDF ou outro arquivo')
    await userEvent.upload(campo, new File(['x'], 'programa.exe'), { applyAccept: false })
    expect(await within(cartao).findByText(/não aceita esse tipo de arquivo/)).toBeInTheDocument()
    await userEvent.upload(campo, new File([new Uint8Array(5 * 1024 * 1024 + 1)], 'grande.pdf'), { applyAccept: false })
    expect(await within(cartao).findByText(/passou de 5 MB/)).toBeInTheDocument()
    expect(api.arquivosEnviados).toHaveLength(0)
  })

  test('trava do GitHub: o site abre no celular e "deixar público" só vai depois de confirmar', async () => {
    const api = criarApiCelularFixture({ notebook: await nb(), momentos: { o1: { nivel: 'trabalhando', selo: 'Trabalhando', rotulo: 'AGORA', titulo: 'Construindo', texto: '', acoes: ['diario'], ajuda: [], trava: { id: 7, tipo: 'github-minutos', servico: 'GitHub', liberaEm: null } } } })
    render(<AppCelular api={api} intervalo={20} />)
    await userEvent.click(await screen.findByRole('button', { name: /Agenda da Barbearia/ }))
    const cartao = await screen.findByRole('region', { name: 'Aviso de uma conta' })
    expect(within(cartao).getByRole('link', { name: /Aumentar o limite no GitHub/ })).toHaveAttribute('href', 'https://github.com/settings/billing/spending_limit')
    await userEvent.click(within(cartao).getByRole('button', { name: /Deixar o projeto público/ }))
    expect(api.pedidos.some((p) => p.tipo === 'trava')).toBe(false)
    await userEvent.click(within(cartao).getByRole('button', { name: 'Deixar público' }))
    expect(api.pedidos.at(-1)).toEqual({ tipo: 'trava', obra_id: 'o1', dados: { id: 7, acao: 'publico' } })
  })

  // Luiz (26/12/2026 06h56): projeto já público não é mais aviso.
  test('trava do GitHub com o projeto público: nenhum cartão de aviso no celular', async () => {
    const api = criarApiCelularFixture({ notebook: await nb(), momentos: { o1: { nivel: 'trabalhando', selo: 'Trabalhando', rotulo: 'AGORA', titulo: 'Construindo', texto: '', acoes: ['diario'], ajuda: [], trava: { id: 7, tipo: 'github-minutos', servico: 'GitHub', liberaEm: null, publico: true } } } })
    render(<AppCelular api={api} intervalo={20} />)
    await userEvent.click(await screen.findByRole('button', { name: /Agenda da Barbearia/ }))
    expect(await screen.findByText('Construindo agora no notebook')).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Aviso de uma conta' })).toBeNull()
  })

  test('conta que saiu no meio da obra: o cartão abre as contas no celular', async () => {
    const api = criarApiCelularFixture({ notebook: await nb(), momentos: { o1: { nivel: 'precisa', selo: 'Precisa de você', rotulo: 'PRECISA DE VOCÊ', titulo: 'O GitHub saiu deste computador.', texto: '', conta: 'GitHub', acoes: ['contas', 'ajuda'], ajuda: [] } } })
    render(<AppCelular api={api} intervalo={20} />)
    await userEvent.click(await screen.findByRole('button', { name: /Agenda da Barbearia/ }))
    await userEvent.click(await screen.findByRole('button', { name: 'Ligar o GitHub pelo celular' }))
    expect(screen.getByRole('dialog', { name: 'Suas contas' })).toBeInTheDocument()
  })

  test('aprovar pelo celular: avisa das contas que faltam e manda construir com a tampa ajustada', async () => {
    const api = criarApiCelularFixture({ notebook: await nb(), projetoPronto: true })
    render(<AppCelular api={api} intervalo={20} />)
    await userEvent.click(await screen.findByRole('button', { name: /Navalha/ }))
    expect(await screen.findByText('Falta ligar 2 contas')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Ligar as contas pelo celular' }))
    expect(screen.getByRole('dialog', { name: 'Suas contas' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Fechar as contas' }))
    expect(screen.getByRole('checkbox', { name: /Trabalhar com a tampa fechada/ })).toBeChecked()
    await userEvent.click(screen.getByRole('button', { name: 'Deixar o Atlas construir' }))
    expect(api.pedidos.at(-1)).toEqual({ tipo: 'construir', obra_id: 'c8', dados: { modo: 'auto', tampa: true } })
  })

  test('modo da obra: troca para etapa por etapa pelo celular', async () => {
    const api = criarApiCelularFixture({ notebook: await nb(), momentos: { o1: { nivel: 'trabalhando', selo: 'Trabalhando', rotulo: 'AGORA', titulo: 'Construindo', texto: '', acoes: ['diario'], ajuda: [], modo: 'auto' } } })
    render(<AppCelular api={api} intervalo={20} />)
    await userEvent.click(await screen.findByRole('button', { name: /Agenda da Barbearia/ }))
    await irAba('Ajustes')
    const grupo = await screen.findByRole('group', { name: 'Como acompanhar a obra' })
    await userEvent.click(within(grupo).getByRole('button', { name: /Etapa por etapa/ }))
    expect(api.pedidos.at(-1)).toEqual({ tipo: 'modo', obra_id: 'o1', dados: { modo: 'passo' } })
  })

  test('notebook com Atlas antigo (sem o motivo): o celular não manda abrir o notebook e oferece "Tentar de novo"', async () => {
    const api = criarApiCelularFixture()
    const obras = await api.obras()
    api.obras = async () => obras.map((o) => (o.id === 'o1' ? { ...o, estado: 'aguardando_aprovacao' as const, ultima_noticia: 'A obra parou. O Atlas não conseguiu continuar sozinho. Abra o Atlas no notebook para ver o que fazer.' } : o))
    render(<AppCelular api={api} intervalo={20} />)
    await userEvent.click(await screen.findByRole('button', { name: /Agenda da Barbearia/ }))
    const cartao = await screen.findByRole('region', { name: 'O que a obra precisa' })
    expect(within(cartao).getByText('A obra parou. O Atlas não conseguiu continuar sozinho.')).toBeInTheDocument()
    expect(within(cartao).queryByText(/Abra o Atlas no notebook/)).toBeNull()
    await userEvent.click(within(cartao).getByRole('button', { name: 'Tentar de novo' }))
    expect(api.pedidos.at(-1)).toEqual({ tipo: 'continuar', obra_id: 'o1', dados: {} })
  })

  test('versão nova do Atlas já no notebook: "Atualizar agora" pelo celular', async () => {
    const api = criarApiCelularFixture({ notebook: await nb({ versao: '0.1.800', versaoNova: '0.1.900' }) })
    render(<AppCelular api={api} intervalo={20} />)
    const cartao = await screen.findByRole('region', { name: 'Versão nova do Atlas' })
    await userEvent.click(within(cartao).getByRole('button', { name: 'Atualizar agora' }))
    expect(api.pedidos.at(-1)).toEqual({ tipo: 'atualizar', obra_id: '_notebook', dados: {} })
  })

  test('projeto com erro: "Tentar de novo" pede para o notebook repetir, sem mandar abrir o notebook', async () => {
    const api = criarApiCelularFixture({ projetoComErro: true })
    render(<AppCelular api={api} intervalo={20} />)
    await userEvent.click(await screen.findByRole('button', { name: /Agenda nova/ }))
    expect(await screen.findByText('O Claude não respondeu a tempo.')).toBeInTheDocument()
    expect(screen.queryByText(/Abra o Atlas no notebook/)).toBeNull()
    // 22/12/2026 ("um problema, um botão"): um destaque só (Resolver com o Claude); tentar de novo fica discreto; sem "Depois".
    const destaques = screen.getAllByRole('button').filter((b) => b.classList.contains('cel-botao') && !b.classList.contains('cel-botao--sec')).map((b) => b.textContent)
    expect(destaques).toEqual(['Resolver com o Claude'])
    expect(screen.queryByRole('button', { name: 'Depois' })).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'ou tentar de novo' }))
    expect(api.pedidos.at(-1)).toEqual({ tipo: 'repetir', obra_id: 'c9', dados: {} })
  })

  test('lerNotebook e lerMomento conferem o que veio (código esquisito e endereço que não é https caem fora)', () => {
    expect(lerNotebook({ contas: { github: { ligado: true, usuario: 'ze' } }, login: { conta: 'github', codigo: '<script>' }, chave: { n: 'x', e: 'AQAB' }, tampa: true })).toEqual(expect.objectContaining({ login: null, chave: null, tampa: true }))
    const m = lerMomento({ obra_id: 'o2', nivel: 'pronta', titulo: 'Pronta', acoes: [], noar: { fase: 'noar', endereco: 'javascript:alert(1)', nome: 'BAD NAME' }, trava: { id: 1, tipo: 'outra', servico: 'GitHub' } })![1]
    expect(m.noar).toEqual(expect.objectContaining({ endereco: null, nome: null }))
    expect(m.trava).toBeUndefined()
  })
})

test('chave só vai com o notebook ligado (a fechadura dele muda quando o Atlas reabre)', async () => {
  const par = await criarChaveDoNotebook()
  const notebook: NotebookCelular = { contas: { github: { ligado: true, usuario: 'ze' }, hosp: { ligado: true, usuario: 'ze' }, supabase: { ligado: false, usuario: null } }, login: null, loginErro: null, chave: par.publica, tampa: null }
  const api = criarApiCelularFixture({ ligado: false, notebook })
  render(<AppCelular api={api} intervalo={20} />)
  await userEvent.click(await screen.findByRole('button', { name: /Suas contas/ }))
  const folha = screen.getByRole('dialog', { name: 'Suas contas' })
  await userEvent.type(within(folha).getByLabelText('Chave do Supabase'), 'sbp_' + 'a'.repeat(40))
  expect(within(folha).getByRole('button', { name: 'Mandar a chave para o notebook' })).toBeDisabled()
  expect(within(folha).getByText(/O notebook está desligado/)).toBeInTheDocument()
  expect(api.pedidos.some((p) => p.tipo === 'chave_conta')).toBe(false)
})

// M82 (Luiz, 28/11/2026): apps prontos também pelo celular — ver, pegar o incluso, comprar e pedir ao notebook para montar.
test('Apps prontos pelo celular: pega o incluso e pede ao notebook para montar como obra', async () => {
  const api = criarApiCelularFixture()
  render(<AppCelular api={api} intervalo={20} />)
  await userEvent.click(await screen.findByRole('button', { name: 'Ou comece de um app pronto' })) // opção A: link embaixo de "Começar uma obra nova"
  expect(await screen.findAllByText('App + Web')).toHaveLength(4)
  await userEvent.click(screen.getByRole('button', { name: 'Pegar o meu: Academia' }))
  await userEvent.click(await screen.findByRole('button', { name: 'Montar como obra: Academia' }))
  await userEvent.type(screen.getByLabelText(/Como se chama o seu negócio/), 'Corpo em Dia')
  await userEvent.click(screen.getByRole('button', { name: 'Montar' }))
  await waitFor(() => expect(api.pedidos.at(-1)).toEqual({ tipo: 'app_pronto', obra_id: '_notebook', dados: { segmento: 'academia', nome: 'Corpo em Dia' } }))
  expect(await screen.findByText(/O notebook vai montar/)).toBeInTheDocument()
})

// Vercel por chave pelo celular (Luiz, 11/12/2026): a chave serve ao notebook e à nuvem; a validade em destaque verde-limão.
describe('Vercel por chave pelo celular', () => {
  afterEach(() => vi.unstubAllGlobals())
  test('o notebook aceita chave: passos, validade em destaque e a chave vai trancada', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{"user":{"username":"ze"}}', { status: 200 }))) // nunca a Vercel de verdade
    const par = await criarChaveDoNotebook()
    const api = criarApiCelularFixture({ notebook: { contas: { github: { ligado: true, usuario: 'ze' }, hosp: { ligado: false, usuario: null }, supabase: { ligado: true, usuario: null } }, login: null, loginErro: null, chave: par.publica, tampa: false, vercelChave: true } })
    render(<AppCelular api={api} intervalo={20} />)
    await userEvent.click(await screen.findByRole('button', { name: /Suas contas/ }))
    const folha = screen.getByRole('dialog', { name: 'Suas contas' })
    expect(within(folha).getByRole('link', { name: /Abrir o site da Vercel/ })).toHaveAttribute('href', 'https://vercel.com/account/settings/tokens')
    expect(within(folha).getByRole('note', { name: 'Atenção à validade da chave' })).toHaveTextContent(/No expiration/)
    await userEvent.type(within(folha).getByLabelText('Chave da Vercel'), 'b'.repeat(24))
    await userEvent.click(within(folha).getByRole('button', { name: 'Ligar a Vercel com esta chave' }))
    await waitFor(() => expect(api.pedidos.at(-1)!.tipo).toBe('chave_conta'))
    const dados = api.pedidos.at(-1)!.dados as { conta: string }
    expect(dados.conta).toBe('vercel')
    expect(JSON.stringify(dados)).not.toContain('b'.repeat(24))
  })
})

// Igor (26/12/2026 11h58): "pedindo para ligar o computador para ligar as contas". Agora vai com ele desligado.
describe('ligar as contas com o computador desligado', () => {
  afterEach(() => vi.unstubAllGlobals())
  const nbOff = async (x: Partial<NotebookCelular> = {}): Promise<NotebookCelular> => ({ contas: { github: { ligado: false, usuario: null }, hosp: { ligado: false, usuario: null }, supabase: { ligado: true, usuario: null } }, login: null, loginErro: null, chave: (await criarChaveDoNotebook()).publica, tampa: false, vercelChave: true, githubChave: true, fechaduraFixa: true, ...x })
  const abrir = async (n: NotebookCelular) => {
    const api = criarApiCelularFixture({ ligado: false, notebook: n })
    render(<AppCelular api={api} intervalo={20} />)
    await userEvent.click(await screen.findByRole('button', { name: /Suas contas/ }))
    return { api, folha: screen.getByRole('dialog', { name: 'Suas contas' }) }
  }
  test('GitHub: o celular confere a chave no próprio GitHub, diz de quem é, tranca e guarda', async () => {
    const buscar = vi.fn<(u: string, o?: RequestInit) => Promise<Response>>(async () => new Response('{"login":"igorfgomes84-bot"}', { status: 200, headers: { 'x-oauth-scopes': 'repo, workflow, read:org' } }))
    vi.stubGlobal('fetch', buscar)
    const { api, folha } = await abrir(await nbOff())
    expect(within(folha).getByRole('link', { name: /Abrir o site do GitHub/ }).getAttribute('href')).toContain('scopes=repo,workflow,read:org,gist')
    const chave = 'ghp_' + 'c'.repeat(36)
    await userEvent.type(within(folha).getByLabelText('Chave do GitHub'), chave)
    await userEvent.click(within(folha).getByRole('button', { name: 'Ligar o GitHub com esta chave' }))
    await waitFor(() => expect(api.pedidos.at(-1)?.dados).toEqual(expect.objectContaining({ conta: 'github' })))
    expect(JSON.stringify(api.pedidos)).not.toContain(chave)
    expect(buscar.mock.calls[0][0]).toBe('https://api.github.com/user')
    expect(await within(folha).findByText('igorfgomes84-bot')).toBeInTheDocument()
    expect(within(folha).getByText(/O computador termina de ligar sozinho quando abrir o Atlas/)).toBeInTheDocument()
  })
  test('chave recusada pelo GitHub não é mandada; e a que já foi aparece guardada ao voltar', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 401 })))
    const { api, folha } = await abrir(await nbOff({ chavesEsperando: ['vercel'] }))
    expect(within(folha).getByText(/A chave está guardada e trancada/)).toBeInTheDocument()
    await userEvent.type(within(folha).getByLabelText('Chave do GitHub'), 'ghp_' + 'd'.repeat(36))
    await userEvent.click(within(folha).getByRole('button', { name: 'Ligar o GitHub com esta chave' }))
    expect(await within(folha).findByText(/O GitHub não aceitou essa chave/)).toBeInTheDocument()
    expect(api.pedidos).toEqual([])
  })
  test('Atlas antigo no computador: explica, sem botão que não faz nada', async () => {
    const { folha } = await abrir(await nbOff({ githubChave: undefined, fechaduraFixa: undefined }))
    expect(within(folha).queryByRole('button', { name: 'Ligar o GitHub' })).toBeNull()
    expect(within(folha).getByText(/ainda não liga esta conta assim/)).toBeInTheDocument()
  })
  test('os avisos do computador chegam ao celular, e a chave com erro diz o motivo', () => {
    const n = lerNotebook({ contas: {}, vercelChave: true, githubChave: true, fechaduraFixa: true, noarPergunta: true })
    expect(n).toEqual(expect.objectContaining({ vercelChave: true, githubChave: true, fechaduraFixa: true, noarPergunta: true }))
    const p = (id: string, estado: 'pendente' | 'erro', conta: string, criado_em: string, mensagem = '') => ({ id, tipo: 'chave_conta' as const, obra_id: '_notebook', estado, mensagem, criado_em, conta })
    expect(comChaves(n, [p('1', 'pendente', 'github', '2026-12-26T10:00:00Z'), p('2', 'erro', 'github', '2026-12-26T11:00:00Z', 'O GitHub recusou.'), p('3', 'pendente', 'vercel', '2026-12-26T11:00:00Z')])).toEqual(expect.objectContaining({ chavesEsperando: ['vercel'], chavesErro: { github: 'O GitHub recusou.' } }))
  })
})

// Fly.io pelo celular (Luiz, 29/11/2026: "tudo que faz a obra andar, também pelo celular").
describe('Fly.io pelo celular', () => {
  const nbFly = async (extra: Partial<NotebookCelular> = {}): Promise<NotebookCelular> => {
    const par = await criarChaveDoNotebook()
    return { contas: { github: { ligado: true, usuario: 'ze' }, hosp: { ligado: true, usuario: 'ze' }, supabase: { ligado: true, usuario: null }, fly: { ligado: false, usuario: null } }, login: null, loginErro: null, chave: par.publica, tampa: false, pedidas: ['fly'], ...extra }
  }
  test('a obra pediu o Fly.io: aparece em Suas contas e a chave vai trancada', async () => {
    const api = criarApiCelularFixture({ notebook: await nbFly() })
    render(<AppCelular api={api} intervalo={20} />)
    await userEvent.click(await screen.findByRole('button', { name: /Suas contas/ }))
    const folha = screen.getByRole('dialog', { name: 'Suas contas' })
    expect(within(folha).getByRole('link', { name: /Abrir o site do Fly\.io/ })).toHaveAttribute('href', 'https://fly.io/app/sign-up')
    expect(within(folha).getByText(/US\$ 5 de uso por mês/)).toBeInTheDocument()
    await userEvent.type(within(folha).getByLabelText('Chave do Fly.io'), 'FlyV1 fm2_' + 'a'.repeat(60))
    await userEvent.click(within(folha).getByRole('button', { name: 'Mandar a chave' }))
    await waitFor(() => expect(api.pedidos.at(-1)!.tipo).toBe('chave_conta'))
    const dados = api.pedidos.at(-1)!.dados as { conta: string }
    expect(dados.conta).toBe('fly')
    expect(JSON.stringify(dados)).not.toContain('fm2_')
  })
  test('nenhuma obra pediu o Fly.io: ele não aparece', async () => {
    const api = criarApiCelularFixture({ notebook: await nbFly({ pedidas: [], contas: { github: { ligado: false, usuario: null }, hosp: { ligado: true, usuario: 'ze' }, supabase: { ligado: true, usuario: null }, fly: { ligado: false, usuario: null } } }) })
    render(<AppCelular api={api} intervalo={20} />)
    await userEvent.click(await screen.findByRole('button', { name: /Suas contas/ }))
    expect(screen.queryByText(/Fly\.io/)).not.toBeInTheDocument()
  })
})

test('lerNotebook: passa o Fly.io e as contas pedidas (só nomes conhecidos)', () => {
  const n = lerNotebook({ contas: { github: { ligado: true }, fly: { ligado: true, usuario: null } }, pedidas: ['fly', 'aws', 3] })!
  expect(n.contas!.fly).toEqual({ ligado: true, usuario: null })
  expect(n.pedidas).toEqual(['fly'])
  expect(lerNotebook({ contas: {} })!.pedidas).toEqual([])
})

// Pagamento da obra pelo celular (30/11/2026): a chave do Asaas ou do Stripe vai trancada para o notebook.
describe('conta do pagamento pelo celular', () => {
  test('a obra cobra: "Suas contas" mostra os dois sites e manda a chave trancada', async () => {
    const par = await criarChaveDoNotebook()
    const nb: NotebookCelular = { contas: { github: { ligado: true, usuario: 'ze' }, hosp: { ligado: true, usuario: 'ze' }, supabase: { ligado: true, usuario: null }, pagamento: { ligado: false, usuario: null, gateway: null, teste: false } }, login: null, loginErro: null, chave: par.publica, tampa: false, pedidas: ['pagamento'], pedidasPor: { pagamento: ['FIO'] } }
    const api = criarApiCelularFixture({ notebook: nb })
    render(<AppCelular api={api} intervalo={20} />)
    // Luiz (10/12/2026, 05h45, "Suas contas?"): a cobrança é ligada quando o dono quiser (no ar sem cobrança vale);
    // ela não vira aviso laranja em Minhas obras. Fica em Conta → Suas contas.
    await screen.findByRole('heading', { name: 'Minhas obras' })
    expect(screen.queryByRole('button', { name: /Falta ligar o pagamento/ })).not.toBeInTheDocument()
    await userEvent.click(within(screen.getByRole('navigation', { name: 'Menu' })).getByRole('button', { name: 'Conta' }))
    await userEvent.click(within(screen.getByRole('dialog', { name: 'Conta' })).getByRole('button', { name: /Suas contas/ }))
    const folha = screen.getByRole('dialog', { name: 'Suas contas' })
    // Luiz (10/12/2026): a cobrança é de uma obra: o nome dela aparece.
    expect(within(folha).getByRole('region', { name: 'Cobrança · FIO' })).toHaveTextContent('FIO pode cobrar online')
    expect(within(folha).getByRole('link', { name: /Abrir o site do Asaas/ })).toHaveAttribute('href', 'https://www.asaas.com/onboarding/createAccount')
    expect(within(folha).getByRole('link', { name: /Abrir o site do Stripe/ })).toHaveAttribute('href', 'https://dashboard.stripe.com/register')
    await userEvent.type(within(folha).getByLabelText('Chave do pagamento'), '$aact_prod_' + 'a'.repeat(60))
    await userEvent.click(within(folha).getByRole('button', { name: 'Mandar a chave' }))
    await waitFor(() => expect(api.pedidos.at(-1)!.tipo).toBe('chave_conta'))
    expect((api.pedidos.at(-1)!.dados as { conta: string }).conta).toBe('pagamento')
    expect(JSON.stringify(api.pedidos.at(-1)!.dados)).not.toContain('aact_')
  })
  test('lerNotebook: passa a conta do pagamento e o pedido', () => {
    const n = lerNotebook({ contas: { github: { ligado: true }, pagamento: { ligado: true, gateway: 'asaas', teste: true } }, pedidas: ['pagamento', 'x'] })!
    expect(n.contas!.pagamento).toEqual({ ligado: true, usuario: null, gateway: 'asaas', teste: true })
    expect(n.pedidas).toEqual(['pagamento'])
  })
})

// M31: licença em inglês → o app do celular em inglês (a tela inteira e o lang da página). Lembra para a próxima abertura,
// assim a tela de entrar também já sai em inglês.
test('licença em inglês: o celular abre em inglês e lembra na próxima vez', async () => {
  localStorage.clear()
  const api = criarApiCelularFixture({ idioma: 'en' })
  const { unmount } = render(<AppCelular api={api} intervalo={20} />)
  expect(await screen.findByRole('heading', { name: 'My projects' })).toBeInTheDocument()
  expect(document.documentElement.lang).toBe('en')
  unmount()
  api.sair()
  render(<AppCelular api={api} intervalo={20} />)
  expect(await screen.findByLabelText('Email used for your purchase')).toBeInTheDocument()
  localStorage.clear(); document.documentElement.lang = 'pt-BR'
})

// Luiz (01/12/2026): no celular, cada opção também mostra o tempo e o consumo estimados.
test('lerMomento leva o tempo e o consumo de cada opção (curtos) até o celular', () => {
  const [, m] = lerMomento({ obra_id: 'o1', nivel: 'precisa', titulo: 'Escolha', opcoes: [{ rotulo: 'Refazer', explica: 'x', tempo: '≈ 25 min', consumo: '≈ 120 mil tokens', recomendada: true }, { rotulo: 'Seguir', tempo: 'y'.repeat(300) }] })!
  expect(m.opcoes![0]).toMatchObject({ tempo: '≈ 25 min', consumo: '≈ 120 mil tokens' })
  expect((m.opcoes![1].tempo ?? '').length).toBeLessThanOrEqual(40)
})


// Luiz (07/12/2026, prints do celular): "Prefiro colar uma chave" usava o estilo do botão redondo de voltar (44 px de largura) e
// quebrava uma palavra por linha; o "Conta" do menu ficava verde como se estivesse aberto, porque ".cel a" pinta todo link de verde.
test('celular: "Prefiro colar uma chave" é um link de texto, não o botão redondo de voltar', async () => {
  const fs = await import('node:fs')
  const src = fs.readFileSync('src/celular/TudoCelular.tsx', 'utf8')
  const linha = src.split('\n').find((l) => l.includes('>Prefiro colar uma chave<')) || ''
  expect(linha).toMatch(/className="cel-link"/)
})

test('celular: o "Conta" do menu tem a mesma cor dos outros itens (a regra do menu vence a dos links)', async () => {
  const fs = await import('node:fs')
  const css = fs.readFileSync('src/celular/celular.css', 'utf8')
  expect(css).toMatch(/\.cel \.cel-menu__link\s*\{[^}]*color:\s*var\(--mute\)/)
  expect(css).toMatch(/\.cel \.cel-menu__link\[aria-current='page'\]\s*\{[^}]*color:\s*var\(--lime\)/)
})

// Luiz, 09/12/2026 ("Faça as 2"): a aba "Claude" no celular, a um toque, olhando a obra inteira, com pedidos prontos.
test('aba Claude: mostra o que ele vê, deixa escolher a obra e manda o pedido pronto para o notebook', async () => {
  const api = criarApiCelularFixture()
  render(<AppCelular api={api} intervalo={20} />)
  await screen.findByRole('heading', { name: 'Minhas obras' })
  await userEvent.click(within(screen.getByRole('navigation', { name: 'Menu' })).getByRole('button', { name: 'Claude' }))
  const folha = screen.getByRole('dialog', { name: 'Claude' })
  expect(within(folha).getByText(/com a sua conta do Claude/)).toBeInTheDocument()
  // Luiz (09/12/2026, 19h00): sem menus rápidos nem lista do que ele vê; a conversa é como no WhatsApp.
  expect(within(folha).queryByRole('list', { name: 'O que ele está vendo agora' })).toBeNull()
  expect(within(folha).queryByText('Mandar uma foto')).toBeNull()
  expect(within(folha).getByLabelText('Foto para o Claude')).toBeInTheDocument()
  expect(within(folha).getByLabelText('Obra que o Claude está olhando')).toHaveDisplayValue('Agenda da Barbearia')
  await userEvent.type(within(folha).getByLabelText('Sua mensagem para o Claude'), 'Analise o sistema inteiro e me diga o que melhorar')
  await userEvent.click(within(folha).getByRole('button', { name: 'Enviar' }))
  expect(api.pedidos.at(-1)).toEqual({ tipo: 'ajuda', obra_id: 'o1', dados: { mensagem: 'Analise o sistema inteiro e me diga o que melhorar' } })
})

test('cartão da parada no celular: "Depois" guarda numa faixa com o botão para resolver', async () => {
  const api = criarApiCelularFixture({ travada: true })
  render(<AppCelular api={api} intervalo={20} />)
  await userEvent.click(await screen.findByRole('button', { name: /Agenda da Barbearia/ }))
  const cartao = await screen.findByRole('region', { name: 'O que a obra precisa' })
  await userEvent.click(within(cartao).getByRole('button', { name: 'Depois' }))
  expect(screen.queryByRole('region', { name: 'O que a obra precisa' })).toBeNull()
  const faixa = screen.getByRole('region', { name: 'Coisa esperando você' })
  await userEvent.click(within(faixa).getByRole('button', { name: 'Resolver agora' }))
  expect(screen.getByRole('region', { name: 'O que a obra precisa' })).toBeInTheDocument()
})

// Luiz (09/12/2026, 22h27): o app do celular ficou na versão velha (o iPhone volta o app de onde parou, sem recarregar).
// Voltando depois de 30 min fora, o app recarrega e pega a versão nova.
test('voltando ao app depois de 30 min fora, ele recarrega para pegar a versão nova; antes disso, não', async () => {
  const recarregar = vi.fn()
  render(<AppCelular api={criarApiCelularFixture()} intervalo={20} recarregar={recarregar} />)
  await screen.findByRole('heading', { name: 'Minhas obras' })
  const agora = vi.spyOn(Date, 'now').mockReturnValue(1_000_000)
  const visivel = (v: 'visible' | 'hidden') => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => v }); document.dispatchEvent(new Event('visibilitychange')) }
  visivel('hidden'); agora.mockReturnValue(1_000_000 + 10 * 60_000); visivel('visible')
  expect(recarregar).not.toHaveBeenCalled()
  visivel('hidden'); agora.mockReturnValue(1_000_000 + 10 * 60_000 + 31 * 60_000); visivel('visible')
  expect(recarregar).toHaveBeenCalledTimes(1)
  agora.mockRestore()
})


// Luiz (10/12/2026, 05h45): o FIO (pronto e no ar) aparecia em "Em andamento" como "Projeto · pronto para construir · 20%".
// O registro do desenho feito pelo celular ficava para trás depois que virou obra.
test('desenho que já virou obra não aparece de novo como "Projeto · pronto para construir"', async () => {
  const api = criarApiCelularFixture({ projetos: [{ obra_id: 'o2', nome: 'orcamentos', fase: 'pronto_para_construir', progresso: { feitas: 6, total: 6, atual: '', telas: [] }, nomes: [], mensagem: '', telas_token: null, atualizado_em: new Date().toISOString() }] })
  render(<AppCelular api={api} intervalo={20} />)
  await screen.findByRole('heading', { name: 'Minhas obras' })
  await screen.findByRole('button', { name: /Agenda da Barbearia/ })
  expect(screen.queryByText('Projeto · pronto para construir')).not.toBeInTheDocument()
})

// Luiz, 11/12/2026 13h56: o celular mostra, ao vivo, cada ação da obra; e não diz "Construindo agora" com o notebook desligado.
test('obra aberta: avisa que está olhando e mostra as últimas ações ao vivo, a mais nova em cima', async () => {
  const agora = Date.now()
  const linhas = [
    { t: new Date(agora - 6000).toISOString(), ic: 'ler', txt: 'Lendo os arquivos da obra', arq: 'PLAN.md' },
    { t: new Date(agora - 3000).toISOString(), ic: 'escrever', txt: 'Escrevendo o código', arq: 'src/telas/Reuniao.tsx' },
  ]
  const api = criarApiCelularFixture({ atividades: { o1: { linhas, em: new Date(agora).toISOString() } } })
  render(<AppCelular api={api} intervalo={20} />)
  await userEvent.click(await screen.findByRole('button', { name: /Agenda da Barbearia/ }))
  const feed = await screen.findByRole('list', { name: 'Agora na obra, ao vivo' })
  const itens = within(feed).getAllByRole('listitem')
  expect(itens[0]).toHaveTextContent('Escrevendo o código')
  expect(itens[0]).toHaveTextContent('src/telas/Reuniao.tsx')
  expect(itens[1]).toHaveTextContent('Lendo os arquivos da obra')
  await waitFor(() => expect(api.assistindo).toContain('o1'))
})

test('notebook desligado: o topo da obra não diz "Construindo agora", diz desde quando está sem sinal', async () => {
  const api = criarApiCelularFixture({ ligado: false })
  render(<AppCelular api={api} intervalo={20} />)
  await userEvent.click(await screen.findByRole('button', { name: /Agenda da Barbearia/ }))
  expect(screen.queryByText('Construindo agora no notebook')).toBeNull()
  // Luiz, 29/12/2026: o celular só sabe que o sinal parou; dizer "desligado" com o notebook ligado confunde.
  expect(screen.getByText(/^Sem sinal do notebook/)).toBeInTheDocument()
})

// Luiz, 11/12/2026 20h24: quem já usa a nuvem libera o colocar no ar também pelo celular, com um toque.
describe('colocar no ar pela nuvem, pelo celular', () => {
  test('o notebook avisa que falta responder: o aviso aparece em Suas contas e "Liberar" manda o pedido', async () => {
    const par = await criarChaveDoNotebook()
    const api = criarApiCelularFixture({ notebook: { contas: { github: { ligado: true, usuario: 'ze' }, hosp: { ligado: false, usuario: null }, supabase: { ligado: true, usuario: null } }, login: null, loginErro: null, chave: par.publica, tampa: false, noarPergunta: true } })
    render(<AppCelular api={api} intervalo={20} />)
    await userEvent.click(await screen.findByRole('button', { name: /Suas contas/ }))
    const aviso = within(screen.getByRole('dialog', { name: 'Suas contas' })).getByRole('region', { name: 'A nuvem agora também coloca no ar' })
    expect(aviso).toHaveTextContent(/nunca passam pelo servidor do Atlas/)
    await userEvent.click(within(aviso).getByRole('button', { name: 'Liberar' }))
    await waitFor(() => expect(api.pedidos.at(-1)).toMatchObject({ tipo: 'chave_conta', dados: { conta: 'noar', sim: true } }))
  })
})

// Luiz, 11/12/2026 21h49: pedir a cidade a quem ainda não disse, toda vez que entrar (também pelo celular).
describe('cidade de quem ainda não disse', () => {
  test('sem cidade: o celular pergunta ao entrar e, salvando, não pergunta mais', async () => {
    const api = criarApiCelularFixture({ faltaCidade: true })
    render(<AppCelular api={api} intervalo={20} />)
    const d = await screen.findByRole('dialog', { name: 'De qual cidade você é?' })
    await userEvent.type(within(d).getByRole('combobox', { name: /De qual cidade/ }), 'Contage')
    await userEvent.click(await within(d).findByRole('option', { name: /Contagem – MG/ }))
    await userEvent.click(within(d).getByRole('button', { name: 'Salvar' }))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'De qual cidade você é?' })).toBeNull())
    expect(api.cidadeGuardada).toEqual({ cidade: 'Contagem', uf: 'MG', pais: 'BR' })
  })
  test('com cidade: nada aparece', async () => {
    const api = criarApiCelularFixture()
    render(<AppCelular api={api} intervalo={20} />)
    await act(async () => { await new Promise((r) => setTimeout(r, 60)) })
    expect(screen.queryByRole('dialog', { name: 'De qual cidade você é?' })).toBeNull()
  })
})

// Luiz (16/12/2026 15h46): "quero que o usuário abra o protótipo da sua aplicação pelo celular": a qualquer hora (obra em
// construção ou pronta) e em tela cheia, como se fosse o aplicativo de verdade.
const DOC_PROTO = '<!doctype html><meta http-equiv="Content-Security-Policy" content="default-src \'none\'"><section id="tela-inicio">Agenda</section>'
test('obra em construção: "Ver o protótipo" abre as telas em tela cheia, e "Fechar" volta para a obra', async () => {
  const api = criarApiCelularFixture({ prototipos: { o1: { token: 'p'.repeat(43), doc: DOC_PROTO } } })
  render(<AppCelular api={api} intervalo={20} />)
  await userEvent.click(await screen.findByRole('button', { name: /Agenda da Barbearia/ }))
  await irAba('Usar')
  await userEvent.click(await screen.findByRole('button', { name: /Ver o protótipo/ }))
  const cheio = await screen.findByRole('dialog', { name: 'Protótipo · Agenda da Barbearia' })
  const quadro = await within(cheio).findByTitle('Protótipo · Agenda da Barbearia')
  expect(quadro).toHaveAttribute('sandbox', '')
  expect(quadro).toHaveAttribute('srcdoc', DOC_PROTO)
  expect(cheio).toHaveClass('cel-cheio')
  await userEvent.click(within(cheio).getByRole('button', { name: 'Fechar o protótipo' }))
  expect(screen.queryByRole('dialog')).toBeNull()
  // Volta para a mesma aba da obra (Usar), com o botão do protótipo.
  expect(screen.getByRole('button', { name: /Ver o protótipo/ })).toBeInTheDocument()
})

test('obra pronta também abre o protótipo; obra sem protótipo publicado não mostra o botão', async () => {
  const api = criarApiCelularFixture({ prototipos: { o2: { token: 'q'.repeat(43), doc: DOC_PROTO } } })
  render(<AppCelular api={api} intervalo={20} />)
  await userEvent.click(await screen.findByRole('tab', { name: /Concluídas/ }))
  await userEvent.click(await screen.findByRole('button', { name: /Orçamentos rápidos/ }))
  await irAba('Usar')
  expect(await screen.findByRole('button', { name: /Ver o protótipo/ })).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Voltar para Minhas obras' }))
  await userEvent.click(await screen.findByRole('tab', { name: /andamento/i }))
  await userEvent.click(await screen.findByRole('button', { name: /Agenda da Barbearia/ }))
  await screen.findByRole('progressbar', { name: 'Avanço da obra' })
  expect(screen.queryByRole('button', { name: /Ver o protótipo/ })).toBeNull()
})

test('se as telas não abrirem, a tela cheia diz isso com calma e deixa fechar', async () => {
  const api = criarApiCelularFixture({ prototipos: { o1: { token: 'p'.repeat(43), doc: '<script>alert(1)</script>' } } })
  render(<AppCelular api={api} intervalo={20} />)
  await userEvent.click(await screen.findByRole('button', { name: /Agenda da Barbearia/ }))
  await irAba('Usar')
  await userEvent.click(await screen.findByRole('button', { name: /Ver o protótipo/ }))
  const cheio = await screen.findByRole('dialog')
  expect(await within(cheio).findByRole('status')).toHaveTextContent('Essas telas não abriram agora')
  expect(within(cheio).queryByTitle(/Protótipo/)).toBeNull()
  await userEvent.click(within(cheio).getByRole('button', { name: 'Fechar o protótipo' }))
  expect(screen.queryByRole('dialog')).toBeNull()
})

test('na etapa das telas, o protótipo já ocupa o telefone inteiro, sem borda, com o botão flutuante de pedir mudança', async () => {
  const api = criarApiCelularFixture()
  render(<AppCelular api={api} intervalo={20} />)
  await userEvent.click(await screen.findByRole('button', { name: /Começar uma obra nova/ }))
  await userEvent.click(screen.getByRole('button', { name: 'Escrever' }))
  await userEvent.type(screen.getByLabelText(/O que o Atlas escreveu/), relato)
  await userEvent.click(screen.getByRole('button', { name: 'Continuar' }))
  await userEvent.click(screen.getByRole('button', { name: /Ver os 10 jeitos/ }))
  api.computadorEscolheuVisual()
  const quadro = await screen.findByTitle(/^Protótipo/, {}, { timeout: 4000 })
  expect(quadro).toHaveAttribute('sandbox', '')
  expect(quadro).toHaveClass('cel-protocheio__quadro')
  expect(screen.queryByRole('button', { name: 'Tela cheia' })).toBeNull()
  expect(screen.getByRole('button', { name: 'Pedir mudança' })).toHaveClass('cel-protocheio__pedir')
  expect(screen.queryByLabelText('Peça um ajuste')).toBeNull()
})

test('pedir mudança no celular: campo vazio sem texto de exemplo; o pedido aparece em Seus pedidos e a gaveta fecha', async () => {
  const api = criarApiCelularFixture()
  render(<AppCelular api={api} intervalo={20} />)
  await userEvent.click(await screen.findByRole('button', { name: /Começar uma obra nova/ }))
  await userEvent.click(screen.getByRole('button', { name: 'Escrever' }))
  await userEvent.type(screen.getByLabelText(/O que o Atlas escreveu/), relato)
  await userEvent.click(screen.getByRole('button', { name: 'Continuar' }))
  await userEvent.click(screen.getByRole('button', { name: /Ver os 10 jeitos/ }))
  api.computadorEscolheuVisual()
  await screen.findByTitle(/^Protótipo/, {}, { timeout: 4000 })
  await userEvent.click(screen.getByRole('button', { name: 'Pedir mudança' }))
  const gaveta = screen.getByRole('dialog', { name: 'Pedir mudança' })
  const campo = within(gaveta).getByRole('textbox', { name: 'O que você quer mudar?' })
  expect(campo).not.toHaveAttribute('placeholder')
  expect(within(gaveta).getByRole('button', { name: 'Enviar pedido' })).toBeDisabled()
  await userEvent.type(campo, 'Total do dia em cima')
  await userEvent.click(within(gaveta).getByRole('button', { name: 'Enviar pedido' }))
  expect(screen.queryByRole('dialog', { name: 'Pedir mudança' })).toBeNull()
  expect(api.pedidos.at(-1)).toMatchObject({ tipo: 'ajuste', dados: { texto: 'Total do dia em cima' } })
  await userEvent.click(screen.getByRole('button', { name: 'Pedir mudança' }))
  expect(within(screen.getByRole('region', { name: 'Seus pedidos' })).getByText('Total do dia em cima')).toBeInTheDocument()
})

// Luiz (17/12/2026, teste da ZOE CLINIC): no celular também, falar e escrever com o mesmo peso, lado a lado.
test('a ideia no celular: Falar e Escrever lado a lado; Escrever abre o campo já com o cursor', async () => {
  render(<AppCelular api={criarApiCelularFixture()} intervalo={20} />)
  await userEvent.click(await screen.findByRole('button', { name: /Começar uma obra nova/ }))
  const jeitos = screen.getByRole('group', { name: 'Como você quer contar' })
  expect(within(jeitos).getByRole('button', { name: 'Falar' })).toBeInTheDocument()
  await userEvent.click(within(jeitos).getByRole('button', { name: 'Escrever' }))
  expect(screen.getByLabelText(/O que o Atlas escreveu/)).toHaveFocus()
})

// Luiz (18/12/2026 06h16): pelo celular, o visual se escolhe no computador (os 10 jeitos), e nada do que a pessoa fez se perde.
describe('visual no computador e rascunho', () => {
  beforeEach(() => { try { localStorage.clear() } catch { /* sem armazenamento */ } })
  const contar = async (texto: string) => {
    await userEvent.click(await screen.findByRole('button', { name: /Começar uma obra nova/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Escrever' }))
    await userEvent.type(screen.getByLabelText(/O que o Atlas escreveu/), texto)
  }

  test('a etapa 2 diz que o visual se escolhe no computador e manda a ideia para lá', async () => {
    const api = criarApiCelularFixture()
    render(<AppCelular api={api} intervalo={20} />)
    await contar(relato)
    await userEvent.click(screen.getByRole('button', { name: 'Continuar' }))
    expect(screen.getByRole('heading', { name: 'Agora, o jeito do seu sistema' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /O Atlas sugere 3 estilos/ })).toBeNull()
    expect(screen.getByText('SUA IDEIA ESTÁ GUARDADA')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /Ver os 10 jeitos/ }))
    expect(api.pedidos[0]).toMatchObject({ tipo: 'obra_nova', dados: { relato, visual: { modo: 'computador' } } })
    expect(await screen.findByRole('heading', { name: /10 jeitos/ })).toBeInTheDocument()
    expect(screen.queryByText(/está desenhando as telas/)).toBeNull()
  })

  test('com o computador desligado: a etapa 2 avisa e a obra mostra "Ligue o computador", nunca "está desenhando"', async () => {
    const api = criarApiCelularFixture({ ligado: false })
    render(<AppCelular api={api} intervalo={20} />)
    await contar(relato)
    await userEvent.click(screen.getByRole('button', { name: 'Continuar' }))
    expect(await screen.findByText('Seu computador está desligado')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /Ver os 10 jeitos/ }))
    expect(await screen.findByRole('heading', { name: 'Ligue o computador para ver os 10 jeitos' })).toBeInTheDocument()
    expect(screen.queryByText(/está desenhando as telas/)).toBeNull()
  })

  test('a ideia fica guardada: voltar para Minhas obras mostra o rascunho e "Continuar de onde parei" traz o texto', async () => {
    const api = criarApiCelularFixture()
    const { unmount } = render(<AppCelular api={api} intervalo={20} />)
    await contar('quero um app para a minha mesa de bolsa')
    unmount()
    // Fechou o app: abrindo de novo, o rascunho está lá.
    render(<AppCelular api={api} intervalo={20} />)
    const cartao = await screen.findByRole('article', { name: /Rascunho/ })
    expect(within(cartao).getByText('RASCUNHO')).toBeInTheDocument()
    await userEvent.click(within(cartao).getByRole('button', { name: 'Continuar de onde parei' }))
    expect(screen.getByLabelText(/O que o Atlas escreveu/)).toHaveValue('quero um app para a minha mesa de bolsa')
  })

  test('"Nova obra" com rascunho pergunta: continuar a ideia de antes ou começar outra', async () => {
    const api = criarApiCelularFixture()
    const { unmount } = render(<AppCelular api={api} intervalo={20} />)
    await contar('ideia de antes')
    unmount()
    render(<AppCelular api={api} intervalo={20} />)
    await userEvent.click(await screen.findByRole('button', { name: /Começar uma obra nova/ }))
    expect(screen.getByRole('heading', { name: 'Você tem uma ideia guardada' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Começar outra' }))
    await userEvent.click(screen.getByRole('button', { name: 'Escrever' }))
    expect(screen.getByLabelText(/O que o Atlas escreveu/)).toHaveValue('')
  })

  test('mandou para o computador: o rascunho sai de Minhas obras', async () => {
    const api = criarApiCelularFixture()
    render(<AppCelular api={api} intervalo={20} />)
    await contar(relato)
    await userEvent.click(screen.getByRole('button', { name: 'Continuar' }))
    await userEvent.click(screen.getByRole('button', { name: /Ver os 10 jeitos/ }))
    await screen.findByRole('heading', { name: /10 jeitos/ })
    await userEvent.click(screen.getByRole('button', { name: 'Ir para Minhas obras' }))
    await screen.findByRole('heading', { name: 'Minhas obras' })
    expect(screen.queryByRole('article', { name: /Rascunho/ })).toBeNull()
    expect(await screen.findByText('No computador')).toBeInTheDocument()
  })
})


// Luiz, 18/12/2026 19h07 ("vamos já fazer isso no celular também"): enquanto o notebook desenha, o celular convida a ir ligando
// as contas, pela mesma folha "Suas contas" de sempre. "Prefere depois?" segue o caminho de antes.
test('celular: enquanto desenha, convida a ligar as contas e "Ligar agora" abre a folha Suas contas', async () => {
  localStorage.clear()
  const par = await criarChaveDoNotebook()
  const notebook = { contas: { github: { ligado: true, usuario: 'ze' }, hosp: { ligado: false, usuario: null }, supabase: { ligado: false, usuario: null } }, login: null, loginErro: null, chave: par.publica, tampa: false }
  const api = criarApiCelularFixture({ notebook, projetos: [{ obra_id: 'p9', nome: 'mesas da pizzaria', fase: 'desenhando', progresso: { feitas: 1, total: 200, atual: 'Agenda', telas: [] }, nomes: [], mensagem: '', telas_token: null, atualizado_em: new Date().toISOString() }] })
  render(<AppCelular api={api} intervalo={20} />)
  await userEvent.click(await screen.findByRole('button', { name: /mesas da pizzaria/ }))
  const card = await screen.findByRole('region', { name: 'Vamos ligando as contas enquanto o Atlas constrói as suas telas' })
  expect(card).toHaveTextContent('As telas continuam sendo desenhadas enquanto isso.')
  expect(card).toHaveTextContent('1. GitHub · onde fica o código')
  expect(card).toHaveTextContent('2. Supabase · onde ficam os dados')
  expect(card).toHaveTextContent('3. Vercel · onde o sistema fica no ar')
  await userEvent.click(within(card).getByRole('button', { name: 'Ligar agora' }))
  expect(screen.getByRole('dialog', { name: 'Suas contas' })).toBeInTheDocument()
})

test('celular: "Prefere depois?" esconde o convite das contas nesta obra', async () => {
  localStorage.clear()
  const par = await criarChaveDoNotebook()
  const notebook = { contas: { github: { ligado: false, usuario: null }, hosp: { ligado: false, usuario: null }, supabase: { ligado: false, usuario: null } }, login: null, loginErro: null, chave: par.publica, tampa: false }
  const api = criarApiCelularFixture({ notebook, projetos: [{ obra_id: 'p8', nome: 'reservas', fase: 'desenhando', progresso: { feitas: 1, total: 200, atual: '', telas: [] }, nomes: [], mensagem: '', telas_token: null, atualizado_em: new Date().toISOString() }] })
  render(<AppCelular api={api} intervalo={20} />)
  await userEvent.click(await screen.findByRole('button', { name: /reservas/ }))
  await userEvent.click(await screen.findByRole('button', { name: 'Ligo depois de aprovar as telas' }))
  expect(screen.queryByRole('region', { name: /Vamos ligando as contas/ })).toBeNull()
})

// M154 (Luiz, 19/12/2026, opção B): a obra na fase "jeitos" abre a escolha dos 10 jeitos no próprio celular.
test('obra na fase "jeitos": o celular mostra os 10 jeitos e "Quero este" manda o pedido do jeito', async () => {
  const { FRASES } = await import('../app/jeitos/moldes')
  const api = criarApiCelularFixture({ projetos: [{ obra_id: 'p7', nome: 'clínica da ana', fase: 'jeitos', jeitos: { frases: [...FRASES], tema: 'saude' }, progresso: { feitas: 0, total: 0, atual: '', telas: [] }, nomes: [], mensagem: '', telas_token: null, atualizado_em: new Date().toISOString() }] })
  render(<AppCelular api={api} intervalo={20} />)
  await userEvent.click(await screen.findByRole('button', { name: /clínica da ana/ }))
  expect(await screen.findByRole('heading', { name: 'Como o seu sistema vai parecer?' })).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Quero este' }))
  expect(api.pedidos.at(-1)).toMatchObject({ tipo: 'jeito', obra_id: 'p7', dados: { k: 1 } })
})
