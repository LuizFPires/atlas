import { criarObjetivoFixture } from './ponte-objetivo'
import { textoHoras } from './Aprovar'
import { criarArquivosFixture, type PonteArquivos } from './ponte-arquivos'
import { criarMelhoriaFixture, type PonteMelhoria } from './ponte-melhoria'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { TemaProvider } from '../tema/tema'
import { Painel } from './Painel'
import { criarModoObraFixture, type ModoObra, type PonteModoObra } from './ponte-construcao'
import { criarPainelFixture, painelIndisponivel, type PontePainel } from './ponte-painel'
import { criarRevisaoFixture, RESULTADO_EXEMPLO, type PonteRevisao } from './ponte-revisao'

const obra = { nome: 'Agenda da Barbearia do Zé', pasta: 'agenda' }
const agora = () => new Date(2026, 10, 18, 14, 40)
const PCT = /^54,\d\d%$/

const montar = (modo: ModoObra | null = 'automatico', opcoes: { arquivos?: PonteArquivos; painel?: PontePainel; modos?: PonteModoObra; endereco?: string | null; sondagemMs?: number; onPedirAjuda?: (c?: { pedido?: string; erro?: string; onde?: string }) => void; onLigarContas?: () => void; onVerMax?: () => void; onVerCronograma?: () => void; onPedirMudanca?: () => void; onVerDesempenho?: () => void; revisao?: PonteRevisao; melhoria?: PonteMelhoria; onAplicarMelhoria?: (t: string) => void } = {}) => {
  const fx = criarPainelFixture({ agora, endereco: opcoes.endereco })
  const painel = opcoes.painel ?? fx
  const modos = opcoes.modos ?? criarModoObraFixture(modo ? { [obra.pasta]: modo } : {})
  const onPublicar = vi.fn()
  const user = userEvent.setup()
  render(<TemaProvider><Painel obra={obra} painel={painel} modos={modos} onPublicar={onPublicar} onPedirAjuda={opcoes.onPedirAjuda} onLigarContas={opcoes.onLigarContas} onVerMax={opcoes.onVerMax} onVerCronograma={opcoes.onVerCronograma} onPedirMudanca={opcoes.onPedirMudanca} onVerDesempenho={opcoes.onVerDesempenho} revisao={opcoes.revisao} melhoria={opcoes.melhoria} onAplicarMelhoria={opcoes.onAplicarMelhoria} arquivos={opcoes.arquivos} sondagemMs={opcoes.sondagemMs ?? 0} /></TemaProvider>)
  return { fx, user, onPublicar, modos }
}

// M43 (PalcoObra aprovado pelo Luiz em 24/11/2026): o prédio é o palco; os números flutuam por cima dele.
test('o palco: o % ponderado, a etapa, quanto falta e quando termina, por cima do canteiro', async () => {
  montar()
  const palco = await screen.findByRole('region', { name: 'Palco da obra' })
  expect(await within(palco).findByText(PCT)).toBeInTheDocument()
  expect(within(palco).getByText('Etapa M5 de 8 · Confirmação por WhatsApp')).toBeInTheDocument() // M50: como no PalcoObra, sem a contagem de tarefas
  expect(within(palco).queryByRole('progressbar')).toBeNull()
  expect(within(palco).getByText(/≈ 2 h 12/)).toBeInTheDocument()
  expect(within(palco).getByText('Hoje, ~17h')).toBeInTheDocument()
  expect(within(palco).getByRole('img', { name: /Canteiro em 3D/ })).toBeInTheDocument()
  // Opção A (07/12/2026): a frase do momento saiu de cima do prédio e foi para a coluna da direita.
  expect(within(screen.getByRole('region', { name: 'Palco da obra' })).getByRole('status', { name: 'O que está acontecendo agora' })).toHaveTextContent('Construindo a etapa Confirmação por WhatsApp')
  expect(screen.getByRole('heading', { name: 'Agenda da Barbearia do Zé' })).toBeInTheDocument()
  expect(screen.getByText(/^● Trabalhando/)).toBeInTheDocument()
})

test('o canteiro é 3D: sem canteiro vivo mostra a imagem 3D; com canteiro vivo, a cena real em iframe com sandbox', async () => {
  const a = montar()
  expect(await screen.findByRole('img', { name: /Canteiro em 3D/ })).toBeInTheDocument()
  expect(screen.getByText('CANTEIRO 3D · ARRASTE PARA GIRAR')).toBeInTheDocument()
  expect(document.querySelector('iframe')).toBeNull()
  a.fx.chamadas.length = 0
})

test('com canteiro vivo a cena real entra num iframe com sandbox', async () => {
  montar('automatico', { endereco: 'http://127.0.0.1:4747/?obra=agenda' })
  const frame = await screen.findByTitle(/Canteiro em 3D/)
  expect(frame.getAttribute('src')).toBe('http://127.0.0.1:4747/?obra=agenda&modo=3d&baloes=0&cena=1')
  expect(frame.getAttribute('sandbox')).toBe('allow-scripts allow-same-origin')
  expect(screen.queryByRole('img', { name: /Canteiro em 3D/ })).toBeNull()
})

// Luiz, 18/12/2026 12h13–12h24 (protótipo aprovado): as ações viram ícones no canto de cima; o canteiro ocupa a tela.
test('barra da obra: as ações em ícones no topo, com o nome e uma frase de cada uma (a explicação do hover)', async () => {
  const onPedirMudanca = vi.fn()
  const { user } = montar('automatico', { onPedirMudanca, onLigarContas: () => {} })
  const barra = await screen.findByRole('toolbar', { name: 'Ações da obra' })
  const nomes = (await within(barra).findAllByRole('button')).map((b) => b.getAttribute('aria-label'))
  expect(nomes).toEqual(expect.arrayContaining(['Pausar obra', 'Diário completo', 'Pedidos', 'Contas ligadas']))
  expect(within(barra).getByRole('button', { name: 'Pausar obra' })).toHaveAccessibleDescription(/Nada se perde/)
  await user.click(within(barra).getByRole('button', { name: 'Pedidos' }))
  expect(onPedirMudanca).toHaveBeenCalled()
  expect(document.querySelector('.at-pn__lado')).toBeNull() // a coluna da direita saiu
  expect(screen.queryByRole('group', { name: 'O que você pode fazer' })).toBeNull()
})

test('barra da obra: as duas chaves explicam as duas opções só no hover, sem o ícone i', async () => {
  const { criarNuvemFixture } = await import('./ponte-nuvem')
  render(<TemaProvider><Painel obra={obra} painel={criarPainelFixture({ agora })} modos={criarModoObraFixture({ [obra.pasta]: 'automatico' })} nuvem={criarNuvemFixture({ escolha: 'nuvem', ligada: true })} sondagemMs={0} /></TemaProvider>)
  const modo = await screen.findByRole('switch', { name: 'Automático ou passo a passo' })
  expect(modo).toHaveAccessibleDescription(/Automático \(robô\): segue etapa após etapa.*Passo a passo \(mão\): para no fim de cada etapa/)
  const onde = await screen.findByRole('switch', { name: 'Computador ou nuvem' })
  await waitFor(() => expect(onde).toHaveAccessibleDescription(/Computador: a obra anda só com ele ligado.*Nuvem: quando o computador desliga/))
  expect(screen.queryByRole('button', { name: 'Entender os modos' })).toBeNull()
})

test('endereço de canteiro que não é o servidor local nunca vira iframe', async () => {
  montar('automatico', { endereco: 'http://evil.com/' })
  expect(await screen.findByRole('img', { name: /Canteiro em 3D/ })).toBeInTheDocument()
  expect(document.querySelector('iframe')).toBeNull()
})

test('chip "Andares": a gaveta mostra cada etapa como um andar, de baixo para cima, e leva ao cronograma', async () => {
  const verCrono = vi.fn()
  const { user } = montar('automatico', { onVerCronograma: verCrono })
  await screen.findByText(PCT)
  expect(screen.queryByRole('dialog', { name: 'Os andares da obra' })).toBeNull()
  await user.click(screen.getByRole('button', { name: /Andares · 4 de 8 prontos/ }))
  const gaveta = screen.getByRole('dialog', { name: 'Os andares da obra' })
  const andares = within(gaveta).getAllByRole('listitem')
  expect(andares).toHaveLength(8)
  expect(andares[7]).toHaveTextContent('M1') // térreo embaixo
  expect(andares[7]).toHaveTextContent('Entregue')
  expect(andares[3]).toHaveTextContent('M5')
  expect(andares[3]).toHaveTextContent('Em obra agora')
  expect(andares[0]).toHaveTextContent('Ainda não começou')
  await user.click(within(gaveta).getByRole('button', { name: 'Ver no cronograma' }))
  expect(verCrono).toHaveBeenCalled()
})

test('AUTOMÁTICO: ao fim da etapa o painel libera sozinho e nunca pede aprovação', async () => {
  const { fx } = montar('automatico', { sondagemMs: 20 })
  await screen.findByText(PCT)
  fx.simular.concluirEtapa()
  await waitFor(() => expect(fx.chamadas).toContain('aprovarEtapa'))
  expect(screen.queryByRole('button', { name: 'Pode seguir' })).toBeNull()
  expect(screen.getByText(/^● Trabalhando/)).toBeInTheDocument()
})

test('PASSO A PASSO: ao fim da etapa o painel para e pede o OK; só segue quando o cliente diz', async () => {
  const { fx, user } = montar('passo-a-passo', { sondagemMs: 20 })
  await screen.findByText(PCT)
  fx.simular.concluirEtapa()
  expect(await screen.findByText(/^● Precisa de você/)).toBeInTheDocument()
  expect(screen.getAllByText(/Ficou pronta a etapa M5/)[0]).toBeInTheDocument()
  await new Promise((r) => setTimeout(r, 80))
  expect(fx.chamadas).not.toContain('aprovarEtapa')
  await user.click(screen.getByRole('button', { name: 'Pode seguir' }))
  expect(fx.chamadas).toContain('aprovarEtapa')
  await waitFor(() => expect(screen.queryByRole('button', { name: 'Pode seguir' })).toBeNull())
  expect(screen.getByText(/^● Trabalhando/)).toBeInTheDocument()
})

test.each(['automatico', 'passo-a-passo'] as const)('parada real (cota) vale no modo %s, com tom calmo', async (modo) => {
  {
    const { fx, user } = montar(modo)
    await screen.findByText(PCT)
    fx.simular.pararPor('cota')
    await user.click(screen.getByRole('button', { name: 'Pausar obra' }))
    expect(await screen.findByText(/^● Esperando/)).toBeInTheDocument()
    expect(screen.getByText(/NÃO É ERRO/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Pausar obra' })).toBeNull()
  }
})

test('o modo é uma chave sempre à vista: robô (automático) ↔ mão (passo a passo); regrava o modo.json e a linha de produção', async () => {
  const { fx, user, modos } = montar('automatico')
  const chave = await screen.findByRole('switch', { name: 'Automático ou passo a passo' })
  await waitFor(() => expect(chave).toHaveAttribute('aria-checked', 'false'))
  await user.click(chave)
  await waitFor(async () => expect(await modos.ler(obra.pasta)).toBe('passo-a-passo'))
  expect(fx.modoAplicado).toBe('passo-a-passo')
  expect(chave).toHaveAttribute('aria-checked', 'true')
  expect(screen.getByText(/Pronto: ao fim de cada etapa/)).toBeInTheDocument()
})

test('trocar para o automático com uma etapa esperando o OK libera a obra', async () => {
  const { fx, user } = montar('passo-a-passo')
  await screen.findByText(PCT)
  fx.simular.concluirEtapa()
  await user.click(screen.getByRole('button', { name: 'Pausar obra' }))
  await user.click(screen.getByRole('button', { name: 'Continuar obra' }))
  expect(await screen.findByRole('button', { name: 'Pode seguir' })).toBeInTheDocument()
  await user.click(screen.getByRole('switch', { name: 'Automático ou passo a passo' }))
  await waitFor(() => expect(fx.chamadas).toContain('aprovarEtapa'))
  await waitFor(() => expect(screen.queryByRole('button', { name: 'Pode seguir' })).toBeNull())
})

test('sem modo guardado o painel não adivinha: espera o OK e pede a escolha', async () => {
  const { fx, user } = montar(null)
  await screen.findByText(PCT)
  expect(await screen.findByText(/porque você ainda não escolheu o modo/)).toBeInTheDocument()
  fx.simular.concluirEtapa()
  await user.click(screen.getByRole('button', { name: 'Pausar obra' }))
  await user.click(screen.getByRole('button', { name: 'Continuar obra' }))
  expect(await screen.findByRole('button', { name: 'Pode seguir' })).toBeInTheDocument()
})

test('pausar e continuar a obra', async () => {
  const { fx, user } = montar()
  await user.click(await screen.findByRole('button', { name: 'Pausar obra' }))
  expect(await screen.findByText(/^● Pausada por você/)).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Continuar obra' }))
  expect(await screen.findByText(/^● Trabalhando/)).toBeInTheDocument()
  expect(fx.chamadas).toEqual(['pausar', 'continuar'])
})

test('ao concluir (100%) aparece "Publicar o sistema"; antes disso não aparece', async () => {
  const { fx, user, onPublicar } = montar('automatico', { sondagemMs: 20 })
  await screen.findByText(PCT)
  expect(screen.queryByRole('button', { name: /Publicar o sistema/ })).toBeNull()
  fx.simular.concluirObra()
  expect(await screen.findByText('Obra pronta! Falta só escolher onde o seu sistema vai morar.')).toBeInTheDocument()
  expect(screen.getByText('100%')).toBeInTheDocument()
  expect(screen.getByText('● Obra concluída')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Publicar o sistema →' }))
  expect(onPublicar).toHaveBeenCalled()
  expect(screen.getByRole('button', { name: /Ver como ficou/ })).toBeInTheDocument()
})

test('sem adaptador real não finge andamento: recado calmo', async () => {
  montar('automatico', { painel: painelIndisponivel })
  expect(await screen.findByRole('alert')).toHaveTextContent('Quem acompanha a obra ainda não está ligado')
})

describe('vigia (bug de 24/11): a obra nunca fica parada em silêncio', () => {
  test('tentando de novo: o painel avisa na hora, com a tentativa, sem "Tentar agora" (o Atlas já está tentando)', async () => {
    const { fx, user } = montar('automatico', { sondagemMs: 30 })
    fx.simular.vigia({ situacao: 'tentando', tentativa: 0, de: 3, motivo: 'A linha de produção ligou, mas não conseguiu trabalhar e parou em seguida.', proximaEm: '2026-11-24T10:05:00.000Z' })
    const aviso = (await screen.findByText(/O Atlas já está cuidando disso/, { selector: '.at-pn__faixa b' })).closest('section')!
    expect(aviso).toHaveAttribute('aria-label', 'O que está acontecendo agora')
    expect(aviso).toHaveTextContent(/tentativa 1 de 3/)
    expect(screen.queryByText(/a obra está pronta/)).toBeNull()
    expect(within(aviso).queryByRole('button', { name: 'Tentar agora' })).toBeNull()
    void user
  })

  test('depois de 3 tentativas: alerta honesto (o Atlas não conseguiu sozinho), com o motivo e a Ajuda', async () => {
    const ajuda = vi.fn()
    const { fx, user } = montar('automatico', { onPedirAjuda: ajuda, sondagemMs: 30 })
    fx.simular.vigia({ situacao: 'precisa-voce', tentativa: 3, de: 3, motivo: 'O Claude deste computador saiu da conta: é preciso entrar de novo.' })
    const alerta = await screen.findByRole('alert', { name: 'O que está acontecendo agora' })
    expect(alerta).toHaveTextContent(/O Claude viu um problema que a obra não resolveu sozinha/)
    expect(alerta).not.toHaveTextContent(/precisa de você/)
    expect(alerta).toHaveTextContent(/saiu da conta/)
    expect(screen.getByText(/^● Com defeito/)).toBeInTheDocument()
    await user.click(within(alerta).getByRole('button', { name: 'Resolver agora' }))
    expect(ajuda).toHaveBeenCalledWith({ pedido: 'Ache a causa deste problema e resolva.' })
  })

  test('"a obra está pronta" só com a obra pronta de verdade', async () => {
    const { fx } = montar('automatico', { sondagemMs: 30 })
    fx.simular.semNinguem()
    expect(await screen.findByText('Ninguém trabalhando agora.', { selector: '.at-pn__faixa b' })).toBeInTheDocument()
    expect(screen.queryByText(/a obra está pronta/)).toBeNull()
  })
})

test('vigia: a linha esperando a pessoa mostra o que ela disse e o botão da conta certa (obra do Guilherme, 24/11)', async () => {
  const ligar = vi.fn()
  const { fx, user } = montar('automatico', { onLigarContas: ligar, sondagemMs: 30 })
  fx.simular.vigia({ situacao: 'precisa-voce', tentativa: 0, de: 3, motivo: 'A obra está esperando uma coisa que só você pode fazer.', fala: 'Ligue o GitHub na tela As contas do Atlas (botão Ligar).', conta: 'GitHub' })
  const alerta = await screen.findByRole('alert', { name: 'O que está acontecendo agora' })
  expect(alerta).toHaveTextContent('A obra está esperando uma coisa que só você pode fazer.')
  expect(alerta).toHaveTextContent('“Ligue o GitHub na tela As contas do Atlas (botão Ligar).”')
  expect(alerta).not.toHaveTextContent(/tentou/)
  await user.click(within(alerta).getByRole('button', { name: 'Ligar o GitHub' }))
  expect(ligar).toHaveBeenCalled()
})

test('as contas da obra têm entrada fixa no painel (Guilherme, 24/11: "Onde fica essa tela? Não encontrei")', async () => {
  const ligar = vi.fn()
  const { user } = montar('automatico', { onLigarContas: ligar })
  await user.click(await screen.findByRole('button', { name: 'Contas ligadas' }))
  expect(ligar).toHaveBeenCalled()
})

// M41 (O1–O5 aprovados em 24/11/2026): o diário sempre à vista, a gaveta completa com filtros e a cota com "Ver planos do Claude".
test('diário: últimas linhas na obra e o completo na gaveta, com filtro de paradas', async () => {
  const { user } = montar('automatico')
  const faixa = await screen.findByRole('status', { name: 'O que está acontecendo agora' })
  expect(faixa).toBeInTheDocument()
  expect(within(screen.getByRole('region', { name: 'Diário da obra' })).getByText(/Escrevendo o código/)).toBeInTheDocument() // opção A: as últimas linhas moram no diário, embaixo do prédio
  await user.click(within(screen.getByRole('toolbar', { name: 'Ações da obra' })).getByRole('button', { name: 'Diário completo' })) // 18/12: o completo abre pelo livro, lá em cima
  const gaveta = await screen.findByRole('dialog', { name: 'Diário completo da obra' })
  expect(within(gaveta).getByText('Terminou a etapa Agenda do dia')).toBeInTheDocument()
  await user.click(within(gaveta).getByRole('button', { name: 'Paradas' }))
  expect(within(gaveta).queryByText('Terminou a etapa Agenda do dia')).toBeNull()
  expect(within(gaveta).getByText(/Parou sem conseguir avançar/)).toBeInTheDocument()
  await user.click(within(gaveta).getByRole('button', { name: 'Fechar o diário' }))
  expect(screen.queryByRole('dialog', { name: 'Diário completo da obra' })).toBeNull()
})

test('cota: a faixa diz que não é erro e oferece "Ver planos do Claude" (o Atlas não troca o plano)', async () => {
  const verMax = vi.fn()
  const { fx, user } = montar('automatico', { onVerMax: verMax, sondagemMs: 30 })
  await screen.findByText(PCT)
  fx.simular.pararPor('cota')
  const faixa = (await screen.findByText(/A cota do seu plano do Claude acabou/, { selector: '.at-pn__faixa b' })).closest('section')!
  expect(faixa).toHaveTextContent(/NÃO É ERRO/)
  expect(faixa).toHaveTextContent(/A troca é feita no site do Claude, na sua conta/)
  await user.click(within(faixa).getByRole('button', { name: 'Ver planos do Claude' }))
  expect(verMax).toHaveBeenCalled()
})

// Opção A (07/12/2026): o balão "Mestre de obras" repetia a frase da faixa; saiu. A frase mora na coluna e o diário embaixo do prédio.
test('sem o balão repetido: a frase do momento aparece uma vez só', async () => {
  montar('automatico')
  await screen.findByRole('status', { name: 'O que está acontecendo agora' })
  expect(screen.queryByRole('note', { name: 'O que está acontecendo no canteiro' })).toBeNull()
  expect(screen.getAllByText('Construindo a etapa Confirmação por WhatsApp')).toHaveLength(1)
})

// M50 (Luiz, 25/11/2026: "com menos interferência visual"): o balão só aparece com a equipe trabalhando; parada, quem fala é a faixa.
test('pausada: sem balão por cima do prédio; o aviso diz que pausou e o ▶ do topo continua', async () => {
  const { user } = montar('automatico', { sondagemMs: 30 })
  await screen.findByText(PCT)
  expect(screen.getByRole('status', { name: 'O que está acontecendo agora' }).className).toMatch(/at-pn__agora/)
  await user.click(screen.getByRole('button', { name: 'Pausar obra' }))
  await screen.findByText('Você pausou a obra.', { selector: '.at-pn__faixa b' })
  expect(screen.queryByRole('note', { name: 'O que está acontecendo no canteiro' })).toBeNull()
  expect(screen.getAllByRole('button', { name: 'Continuar obra' })).toHaveLength(1)
})


test('com defeito: a faixa mostra o que o Atlas conferiu (✓ e ✗ com a dica)', async () => {
  const { fx } = montar('automatico', { sondagemMs: 30 })
  fx.simular.vigia({ situacao: 'precisa-voce', tentativa: 3, de: 3, motivo: 'A linha de produção parou com um erro.', checagens: [{ nome: 'Internet', ok: true }, { nome: 'Trabalho da etapa', ok: false, dica: 'O teste da tela de relatórios falhou.' }] })
  const lista = await screen.findByRole('list', { name: 'O que o Atlas conferiu' })
  expect(within(lista).getByText('Internet').closest('li')).toHaveAttribute('data-ok', 'sim')
  const ruim = within(lista).getByText('Trabalho da etapa').closest('li')!
  expect(ruim).toHaveAttribute('data-ok', 'nao')
  expect(ruim).toHaveTextContent('O teste da tela de relatórios falhou.')
})

// Guilherme (24/11/2026): "Pede para escolher como seguir, mas não aparece as opções para escolher".
test('escolher como seguir: as opções aparecem como botões claros, a recomendada em destaque, e a escolha vai para a linha', async () => {
  const { fx, user } = montar('automatico', { sondagemMs: 30 })
  fx.simular.vigia({ situacao: 'precisa-voce', tentativa: 0, de: 3, motivo: 'A obra precisa que você escolha como seguir.', fala: 'O Milestone 2 está parado e preciso que você escolha como seguir.', opcoes: [
    { rotulo: 'Corrigir e revisar de novo', explica: 'A equipe corrige o que os revisores apontaram.', recomendada: true },
    { rotulo: 'Seguir para a próxima etapa', explica: 'O que falta fica anotado e a obra segue.', recomendada: false },
  ] })
  const grupo = await screen.findByRole('group', { name: 'Escolha como seguir' })
  const botoes = within(grupo).getAllByRole('button')
  expect(botoes).toHaveLength(2)
  expect(botoes[0]).toHaveTextContent('Corrigir e revisar de novo')
  expect(botoes[0]).toHaveTextContent('Recomendado')
  expect(botoes[0]).toHaveTextContent('A equipe corrige o que os revisores apontaram.')
  await user.click(botoes[1])
  expect(fx.chamadas).toContain('decidir:Seguir para a próxima etapa')
})

// Luiz (25/12/2026 19h18): "cliquei em 'Fiz, mas deu erro'. Não tem lugar de colar mensagem nenhuma." A escolha vai para a linha e a
// Ajuda abre ao lado, já sabendo qual passo deu erro, para a pessoa escrever ou falar o que apareceu.
test('"Fiz, mas deu erro": além de avisar a linha, abre a Ajuda com o passo que deu erro para a pessoa contar o que houve', async () => {
  const ajuda = vi.fn()
  const { fx, user } = montar('automatico', { sondagemMs: 30, onPedirAjuda: ajuda })
  fx.simular.vigia({ situacao: 'precisa-voce', tentativa: 0, de: 3, motivo: 'Só falta uma coisa que só você pode fazer.', fala: 'Toque em Colocar no ar para publicar a versão nova.', opcoes: [
    { rotulo: 'Pronto, já fiz e funcionou', explica: 'A obra segue.', recomendada: true },
    { rotulo: 'Fiz, mas deu erro', explica: 'O Atlas procura a causa.', recomendada: false },
  ] })
  const grupo = await screen.findByRole('group', { name: 'Escolha como seguir' })
  await user.click(within(grupo).getByRole('button', { name: /Fiz, mas deu erro/ }))
  expect(fx.chamadas).toContain('decidir:Fiz, mas deu erro')
  expect(ajuda).toHaveBeenCalledWith(expect.objectContaining({ erro: expect.stringContaining('Toque em Colocar no ar') }))
  expect(ajuda.mock.calls[0][0].pedido).toBeUndefined() // a pessoa escreve: nada é mandado no lugar dela
})

// Eduardo (01/12/2026): o Atlas pedia o zip do SINAPI (o site da Caixa barrava o robô) e ele não tinha onde entregar.
test('precisa de você: dá para enviar um arquivo para a obra ali mesmo, e o Atlas confirma o que recebeu', async () => {
  const arquivos = criarArquivosFixture()
  arquivos.fila.push({ nome: 'SINAPI_MG.zip', tamanho: 5000 })
  const { fx, user } = montar('automatico', { sondagemMs: 30, arquivos })
  fx.simular.vigia({ situacao: 'precisa-voce', tentativa: 0, de: 3, motivo: 'Só falta uma coisa que só você pode fazer.', fala: 'Baixe a tabela do SINAPI de MG no site da Caixa e envie o zip pelo botão Enviar arquivo.', opcoes: [
    { rotulo: 'Pronto, já fiz e funcionou', explica: 'A obra segue.', recomendada: true },
    { rotulo: 'Fiz, mas deu erro', explica: 'O Atlas olha o que houve.', recomendada: false },
  ] })
  await user.click(await screen.findByRole('button', { name: 'Enviar arquivo' }))
  expect(await screen.findByText(/Recebido: sinapi-mg\.zip/)).toBeInTheDocument()
  expect(arquivos.guardados[0]).toMatch(/arquivos-do-cliente.sinapi-mg\.zip$/)
})

// M54 (Guilherme, 25/11/2026): "Continuar" com outra obra trabalhando respondia "Não consegui fazer isso agora".
test('continuar com outra obra trabalhando: oferece fila, ao mesmo tempo ou esta primeiro', async () => {
  const { criarConstrucaoFixture, criarModoObraFixture: cm } = await import('./ponte-construcao')
  const fx = criarPainelFixture({ agora })
  const painel = { ...fx, continuar: async () => { throw new Error('ja-rodando') } }
  const filaObras = criarConstrucaoFixture(cm(), undefined, [{ pasta: 'ponto', nome: 'Ponto', restanteMin: 300 }])
  const user = userEvent.setup()
  render(<TemaProvider><Painel obra={obra} painel={painel} modos={cm({ agenda: 'automatico' })} sondagemMs={0} filaObras={filaObras} /></TemaProvider>)
  await screen.findByText(PCT)
  await user.click(screen.getByRole('button', { name: 'Pausar obra' }))
  await user.click(await screen.findByRole('button', { name: 'Continuar obra' }))
  const dialogo = await screen.findByRole('dialog', { name: 'Como começar esta obra' })
  expect(dialogo).toHaveTextContent('TRABALHANDO NA OBRA PONTO')
  await user.click(within(dialogo).getByRole('button', { name: 'Colocar na fila →' }))
  expect(filaObras.naFila).toEqual([{ pasta: 'agenda', depoisDe: 'ponto' }])
})

test('avanço da obra travou: diz o motivo de verdade e oferece "Pedir ao Atlas para destravar" no próprio app', async () => {
  const fx = criarPainelFixture({ agora })
  const ajuda = vi.fn()
  const { user } = montar('automatico', { painel: { ...fx, ler: async () => { throw new Error('kit-faltando') } }, onPedirAjuda: ajuda })
  expect(await screen.findByText(/instruções de construção do Atlas não chegaram/)).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Pedir ao Atlas para destravar' }))
  expect(ajuda).toHaveBeenCalledTimes(1)
})

// 27/11/2026 (Guilherme): conta religada => faixa verde; obra publicada => "Publicar agora ↑".
test('conta religada: a faixa diz que a obra continuou sozinha; "Publicar agora ↑" aparece quando a obra já foi publicada', async () => {
  const onPublicarAgora = vi.fn()
  const onFechar = vi.fn()
  const user = userEvent.setup()
  render(<TemaProvider><Painel obra={obra} painel={criarPainelFixture({ agora })} modos={criarModoObraFixture({ [obra.pasta]: 'automatico' })} sondagemMs={0} onPublicarAgora={onPublicarAgora} contaVoltou={{ servicos: ['Supabase'], continuou: true }} onFecharContaVoltou={onFechar} /></TemaProvider>)
  expect(await screen.findByText('Supabase ligado de novo. A obra continuou sozinha.')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Entendi' }))
  expect(onFechar).toHaveBeenCalled()
  await user.click(screen.getByRole('button', { name: /Publicar agora/ }))
  expect(onPublicarAgora).toHaveBeenCalled()
})

// Luiz (01/12/2026): cada opção mostra o tempo e o consumo estimados.
test('escolher como seguir: cada opção mostra o tempo e o consumo estimados', async () => {
  const { fx } = montar('automatico', { sondagemMs: 30 })
  fx.simular.vigia({ situacao: 'precisa-voce', tentativa: 0, de: 3, motivo: 'A obra precisa que você escolha como seguir.', opcoes: [
    { rotulo: 'Refazer o login', explica: 'Fica como o protótipo.', tempo: '≈ 25 min', consumo: '≈ 120 mil tokens', recomendada: true },
    { rotulo: 'Manter só e-mail', explica: 'Mais rápido.', recomendada: false },
  ] })
  const grupo = await screen.findByRole('group', { name: 'Escolha como seguir' })
  const botoes = within(grupo).getAllByRole('button')
  expect(botoes[0]).toHaveTextContent('Tempo: ≈ 25 min · Consumo: ≈ 120 mil tokens')
  expect(botoes[1]).not.toHaveTextContent('Tempo:')
})

// Guilherme (03/12/2026): a Vercel recusou publicar sozinha (TEAM_ACCESS_REQUIRED) e a tela só dizia "o Atlas já está cuidando".
test('vigia: Vercel recusou pelo autor dos commits — a causa em palavras simples e o botão "Publicar agora" no próprio aviso', async () => {
  const { fx, user, onPublicar } = montar('automatico', { sondagemMs: 30 })
  fx.simular.vigia({ situacao: 'precisa-voce', tentativa: 0, de: 3, motivo: 'A obra precisa que você escolha como seguir.', fala: 'O deploy da main segue bloqueado com TEAM_ACCESS_REQUIRED.', opcoes: [{ rotulo: 'Liberar o Atlas na Vercel', explica: 'x', recomendada: true }] })
  const alerta = await screen.findByRole('alert', { name: 'O que está acontecendo agora' })
  expect(alerta).toHaveTextContent('A Vercel não publicou sozinha a versão nova do seu sistema.')
  expect(within(alerta).queryByRole('button', { name: /Liberar o Atlas na Vercel/ })).toBeNull()
  await user.click(within(alerta).getByRole('button', { name: /Publicar agora/ }))
  expect(onPublicar).toHaveBeenCalled()
})

test('vigia tentando de novo: a causa aparece, não só "o Atlas já está cuidando"', async () => {
  const { fx } = montar('automatico', { sondagemMs: 30 })
  fx.simular.vigia({ situacao: 'tentando', tentativa: 0, de: 3, motivo: 'A linha parou.', proximaEm: new Date(Date.now() + 5 * 60_000).toISOString(), fala: 'Os testes da etapa M25 falharam: a tela de entrar não abre.' })
  expect(await screen.findByText('O Claude viu um problema. O motivo está abaixo.', { selector: '.at-pn__faixa b' })).toBeInTheDocument()
  const aviso = screen.getByRole('status', { name: 'O que está acontecendo agora' })
  expect(aviso).toHaveTextContent('“Os testes da etapa M25 falharam: a tela de entrar não abre.”')
})

// Projeto da obra no painel (protótipo aprovado pelo Luiz em 05/12/2026, 18h43): o dono vê se quiser; nunca precisa aprovar.
const PROJETO_EX = { estado: 'escrito' as const, dados: 2, papeis: 2, regras: 1, partes: [
  { titulo: 'O que o sistema guarda', linhas: [{ forte: 'Produtos', texto: 'nome, tamanho, cor' }, { forte: 'Vendas', texto: 'quem vendeu, quando' }] },
  { titulo: 'Quem pode ver e mudar', linhas: [{ forte: 'Dono', texto: 'vê e muda tudo' }, { forte: 'Quem não entrou', texto: 'não vê nada' }] },
  { titulo: 'Regras', linhas: [{ forte: 'R1.', texto: 'O estoque nunca fica abaixo de zero.' }] },
] }

test('projeto escrito: um botão discreto no palco abre a gaveta com as partes, em português simples', async () => {
  const fx = criarPainelFixture({ agora })
  const onPedirAjuda = vi.fn()
  const { user } = montar('automatico', { painel: { ...fx, enderecoCanteiro: fx.enderecoCanteiro, projeto: async () => PROJETO_EX }, onPedirAjuda })
  const botao = await screen.findByRole('button', { name: 'Ver o projeto da obra: 2 tipos de dado e 1 regra' })
  await user.click(botao)
  const gaveta = screen.getByRole('dialog', { name: 'Projeto da obra' })
  expect(within(gaveta).getByText(/O Atlas escreveu sozinho quando a obra começou\. Você não precisa ler nem aprovar\./)).toBeInTheDocument()
  expect(within(gaveta).getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual(['O que o sistema guarda', 'Quem pode ver e mudar', 'Regras'])
  expect(within(gaveta).getByText('nome, tamanho, cor')).toBeInTheDocument()
  expect(within(gaveta).getByText('R1.')).toBeInTheDocument()
  await user.click(within(gaveta).getByRole('button', { name: 'Algo está errado? Chamar o Claude' }))
  expect(onPedirAjuda).toHaveBeenCalled()
  await user.click(within(gaveta).getByRole('button', { name: 'Fechar o projeto' }))
  expect(screen.queryByRole('dialog', { name: 'Projeto da obra' })).not.toBeInTheDocument()
})

test('projeto sendo escrito: o palco avisa, sem botão e sem pedir nada', async () => {
  const fx = criarPainelFixture({ agora })
  montar('automatico', { painel: { ...fx, enderecoCanteiro: fx.enderecoCanteiro, projeto: async () => ({ estado: 'escrevendo' as const }) } })
  expect(await screen.findByText('Escrevendo o projeto da obra…')).toHaveAttribute('role', 'status')
  expect(screen.queryByRole('button', { name: /Ver o projeto da obra/ })).not.toBeInTheDocument()
})

test('obra de antes do projeto (ou Atlas antigo): nada aparece', async () => {
  const fx = criarPainelFixture({ agora })
  montar('automatico', { painel: { ...fx, enderecoCanteiro: fx.enderecoCanteiro, projeto: async () => null } })
  await screen.findByRole('region', { name: 'Palco da obra' })
  await new Promise((r) => setTimeout(r, 30))
  expect(screen.queryByText(/projeto da obra/i)).not.toBeInTheDocument()
})

test('projeto: o que o Atlas supôs aparece marcado, com o convite para corrigir falando (sem pedir aprovação)', async () => {
  const fx = criarPainelFixture({ agora })
  const comSuposicao = { ...PROJETO_EX, suposicoes: 1, partes: [PROJETO_EX.partes[0], { titulo: 'Quem pode ver e mudar', linhas: [{ forte: 'Dono', texto: 'vê e muda tudo' }, { forte: 'Vendedora', texto: 'vê só as vendas dela', suposicao: true }] }] }
  const { user } = montar('automatico', { painel: { ...fx, enderecoCanteiro: fx.enderecoCanteiro, projeto: async () => comSuposicao }, onPedirAjuda: vi.fn() })
  await user.click(await screen.findByRole('button', { name: /Ver o projeto da obra/ }))
  const gaveta = screen.getByRole('dialog', { name: 'Projeto da obra' })
  expect(within(gaveta).getByText(/Em 1 ponto o Atlas supôs o mais simples, porque você não tinha contado\. Se estiver errado, é só falar\./)).toBeInTheDocument()
  const linha = within(gaveta).getByText('vê só as vendas dela').closest('li') as HTMLElement
  expect(within(linha).getByText('suposição do Atlas')).toBeInTheDocument()
  expect(within(within(gaveta).getByText('vê e muda tudo').closest('li') as HTMLElement).queryByText('suposição do Atlas')).not.toBeInTheDocument()
})

// Luiz (07/12/2026, 06h41: "Vamos de opção A"): o prédio à esquerda; à direita, o que precisa do dono, a situação e o que ele
// pode fazer. Nada de botões soltos no topo.
// Luiz, 15/12/2026 06h30 ("não tem botão de pausar"): o Pausar obra morava num link pequeno no fim da coluna. Protótipo aprovado
// às 08h13: ele fica no cartão "Agora na obra", ao lado de "Ver o diário completo", e o link do fim sai.
test('trabalhando: "Agora na obra" é uma faixa por cima do canteiro; "Pausar obra" mora só no ícone do topo', async () => {
  const { fx, user } = montar('automatico', { onLigarContas: () => {} })
  const faixa = await screen.findByRole('status', { name: 'O que está acontecendo agora' })
  expect(within(faixa).getByText('AGORA NA OBRA')).toBeInTheDocument()
  expect(within(screen.getByRole('region', { name: 'Palco da obra' })).getByRole('status', { name: 'O que está acontecendo agora' })).toBe(faixa)
  expect(within(faixa).queryAllByRole('button')).toHaveLength(0)
  expect(screen.getAllByRole('button', { name: 'Pausar obra' })).toHaveLength(1)
  await user.click(screen.getByRole('button', { name: 'Pausar obra' }))
  expect(fx.chamadas).toContain('pausar')
})

test('opção A: modo ainda não escolhido aparece primeiro, como "Precisa de você", e um toque resolve', async () => {
  const { user, modos } = montar(null)
  const lado = await screen.findByRole('complementary', { name: 'Situação e ações da obra' })
  const precisa = await within(lado).findByRole('region', { name: 'Precisa de você' })
  expect(precisa).toHaveTextContent(/ainda não escolheu/)
  await user.click(within(precisa).getByRole('button', { name: 'Seguir sozinha' }))
  await waitFor(async () => expect(await modos.ler(obra.pasta)).toBe('automatico'))
  await waitFor(() => expect(within(lado).queryByRole('region', { name: 'Precisa de você' })).toBeNull())
})

test('modo já escolhido: nada de "Precisa de você"; só a chave no topo', async () => {
  montar('automatico')
  await screen.findByRole('switch', { name: 'Automático ou passo a passo' })
  expect(screen.queryByRole('region', { name: 'Precisa de você' })).toBeNull()
})

// Luiz, 19/12/2026 07h07: Cronograma e Gasto da cota sobem para os ícones do topo; ordem: diário, cronograma, gasto da cota,
// ver como está ficando, pedir mudança, revisão, contas, as chaves e, por último, pausar.
test('cronograma e gasto da cota são ícones do topo, na ordem pedida, e pausar fica por último', async () => {
  const onVerCronograma = vi.fn()
  const onVerDesempenho = vi.fn()
  const { user } = montar('automatico', { onVerCronograma, onVerDesempenho, onPedirMudanca: () => {} })
  const diario = await screen.findByRole('region', { name: 'Diário da obra' })
  expect(within(diario).queryByRole('button', { name: 'Cronograma' })).toBeNull()
  const barra = screen.getByRole('toolbar', { name: 'Ações da obra' })
  await user.click(within(barra).getByRole('button', { name: 'Cronograma' }))
  expect(onVerCronograma).toHaveBeenCalled()
  await user.click(within(barra).getByRole('button', { name: 'Gasto da cota' }))
  expect(onVerDesempenho).toHaveBeenCalled()
  const nomes = Array.from(barra.querySelectorAll('button')).map((b) => b.getAttribute('aria-label'))
  expect(nomes.slice(0, 3)).toEqual(['Diário completo', 'Cronograma', 'Gasto da cota'])
  expect(nomes.indexOf('Pedidos')).toBeGreaterThan(2)
  expect(nomes.indexOf('Automático ou passo a passo')).toBeGreaterThan(nomes.indexOf('Pedidos'))
  const pausa = nomes.findIndex((n) => n === 'Pausar obra' || n === 'Continuar obra')
  if (pausa >= 0) expect(pausa).toBe(nomes.length - 1)
  expect(within(screen.getByRole('region', { name: 'Palco da obra' })).getByRole('region', { name: 'Diário da obra' })).toBe(diario)
})

// Revisão geral (Luiz, 07/12/2026: protótipo aprovado com a revisão permanente, "pronto para todos").
test('revisão geral: fica na coluna, sempre; em obra de antes das melhorias, o convite aparece uma vez', async () => {
  const revisao = criarRevisaoFixture()
  const { user } = montar('automatico', { revisao })
  const lado = await screen.findByRole('complementary', { name: 'Situação e ações da obra' })
  const convite = await within(lado).findByRole('region', { name: 'Convite para a revisão geral' })
  expect(convite).toHaveTextContent('Quer que os especialistas do Atlas confiram o seu sistema inteiro, do começo ao fim?')
  await user.click(within(convite).getByRole('button', { name: 'Agora não' }))
  expect(revisao.chamadas).toEqual(['dispensar:agenda'])
  await waitFor(() => expect(within(lado).queryByRole('region', { name: 'Convite para a revisão geral' })).toBeNull())
  expect(within(screen.getByRole('toolbar', { name: 'Ações da obra' })).getByRole('button', { name: 'Revisão geral' })).toBeInTheDocument()
})

test('revisão geral: a gaveta começa a revisão e mostra os passos enquanto os especialistas conferem', async () => {
  const revisao = criarRevisaoFixture({ convite: false })
  const { user } = montar('automatico', { revisao })
  await user.click(await screen.findByRole('button', { name: /Revisão geral/ }))
  const gaveta = await screen.findByRole('dialog', { name: 'Revisão geral' })
  await user.click(within(gaveta).getByRole('button', { name: 'Fazer a revisão geral' }))
  expect(revisao.chamadas).toEqual(['iniciar:agenda'])
  expect(await within(gaveta).findByRole('progressbar', { name: 'Avanço da revisão geral' })).toBeInTheDocument()
  expect(within(gaveta).getByRole('list', { name: 'Passos da revisão' })).toHaveTextContent('Segurança')
})

test('revisão geral: o resultado, "Consertar tudo" e escolher só alguns', async () => {
  const revisao = criarRevisaoFixture({ situacao: 'pronta', convite: false, mudancasDesde: 2, ultima: RESULTADO_EXEMPLO })
  const { user } = montar('automatico', { revisao })
  await user.click(await screen.findByRole('button', { name: /Revisão geral/ }))
  const gaveta = await screen.findByRole('dialog', { name: 'Revisão geral' })
  expect(gaveta).toHaveTextContent('3 pontos para acertar: 2 para consertar e 1 que vale melhorar.')
  expect(gaveta).toHaveTextContent('CONFERIDO E CERTO')
  await user.click(within(gaveta).getByRole('button', { name: 'Escolher o que consertar' }))
  await user.click(within(gaveta).getByRole('checkbox', { name: /A lista de produtos fica lenta/ }))
  await user.click(within(gaveta).getByRole('button', { name: 'Consertar os escolhidos' }))
  expect(revisao.chamadas.at(-1)).toBe('consertar:agenda:r3')
  await user.click(within(gaveta).getByRole('button', { name: 'Consertar tudo' }))
  expect(revisao.chamadas.at(-1)).toBe('consertar:agenda:todos')
})

test('revisão geral em dia: não oferece rodar de novo', async () => {
  const revisao = criarRevisaoFixture({ situacao: 'em-dia', convite: false, mudancasDesde: 0, ultima: RESULTADO_EXEMPLO })
  const { user } = montar('automatico', { revisao })
  await user.click(await screen.findByRole('button', { name: /Revisão geral/ }))
  const gaveta = await screen.findByRole('dialog', { name: 'Revisão geral' })
  expect(gaveta).toHaveTextContent('Não precisa gastar a sua cota de novo.')
  expect(within(gaveta).queryByRole('button', { name: 'Fazer a revisão geral' })).toBeNull()
})

// Melhoria no login (Luiz, 07/12/2026, caminho 2): obra que manda link por e-mail ganha o cartão com o pedido já escrito.
test('melhoria no login: "Aplicar" abre o pedido de mudança já escrito; "Agora não" esconde', async () => {
  const melhoria = criarMelhoriaFixture()
  const onAplicarMelhoria = vi.fn()
  const { user } = montar('automatico', { melhoria, onAplicarMelhoria })
  const cartao = await screen.findByRole('region', { name: 'Melhoria no login' })
  expect(cartao).toHaveTextContent('pode chegar vencido')
  await user.click(within(cartao).getByRole('button', { name: 'Aplicar' }))
  expect(onAplicarMelhoria).toHaveBeenCalledWith(expect.stringContaining('código de 6 números'))
  await user.click(within(cartao).getByRole('button', { name: 'Agora não' }))
  await waitFor(() => expect(screen.queryByRole('region', { name: 'Melhoria no login' })).toBeNull())
  expect(melhoria.dispensadas).toEqual([obra.pasta])
})

test('melhoria no login: obra que já entra por código não mostra nada', async () => {
  montar('automatico', { melhoria: criarMelhoriaFixture(false), onAplicarMelhoria: vi.fn() })
  await screen.findByRole('complementary', { name: 'Situação e ações da obra' })
  expect(screen.queryByRole('region', { name: 'Melhoria no login' })).toBeNull()
})

// M96 partes 6, 7 e 9 + 18/12/2026: a chave computador ↔ nuvem; o hover diz onde a obra trabalha agora e os minutos.
test('nuvem: a chave do topo diz onde a obra trabalha e os minutos; um toque volta para só o computador', async () => {
  const { criarNuvemFixture } = await import('./ponte-nuvem')
  const nuvem = criarNuvemFixture({ escolha: 'nuvem', ligada: true })
  render(<TemaProvider><Painel obra={obra} painel={criarPainelFixture({ agora })} modos={criarModoObraFixture({ [obra.pasta]: 'automatico' })} nuvem={nuvem} sondagemMs={0} /></TemaProvider>)
  const c = await screen.findByRole('switch', { name: 'Computador ou nuvem' })
  await waitFor(() => expect(c).toHaveAttribute('aria-checked', 'true'))
  expect(c).toHaveAccessibleDescription(/1\.420 de 2\.000/)
  await userEvent.click(c)
  await waitFor(() => expect(nuvem.pausada).toBe(true))
  await waitFor(() => expect(screen.getByRole('switch', { name: 'Computador ou nuvem' })).toHaveAttribute('aria-checked', 'false'))
})

// Luiz, 11/12/2026 20h24: quem já usa a nuvem libera o colocar no ar com um toque; respondido, não aparece de novo.
test('nuvem: o aviso "A nuvem agora também coloca no ar" aparece uma vez para quem já usa a nuvem', async () => {
  const { criarNuvemFixture } = await import('./ponte-nuvem')
  const nuvem = criarNuvemFixture({ escolha: 'nuvem', ligada: true })
  const { unmount } = render(<TemaProvider><Painel obra={obra} painel={criarPainelFixture({ agora })} modos={criarModoObraFixture({ [obra.pasta]: 'automatico' })} nuvem={nuvem} sondagemMs={0} /></TemaProvider>)
  const aviso = await screen.findByRole('region', { name: 'A nuvem agora também coloca no ar' })
  await userEvent.click(within(aviso).getByRole('button', { name: 'Agora não' }))
  await waitFor(() => expect(screen.queryByRole('region', { name: 'A nuvem agora também coloca no ar' })).toBeNull())
  unmount()
  render(<TemaProvider><Painel obra={obra} painel={criarPainelFixture({ agora })} modos={criarModoObraFixture({ [obra.pasta]: 'automatico' })} nuvem={nuvem} sondagemMs={0} /></TemaProvider>)
  await waitFor(() => expect(screen.getByRole('switch', { name: 'Computador ou nuvem' })).toHaveAttribute('aria-checked', 'true'))
  expect(screen.queryByRole('region', { name: 'A nuvem agora também coloca no ar' })).toBeNull()
})

test('nuvem: obra fora da nuvem não mostra nada', async () => {
  const { criarNuvemFixture } = await import('./ponte-nuvem')
  render(<TemaProvider><Painel obra={obra} painel={criarPainelFixture({ agora })} modos={criarModoObraFixture({ [obra.pasta]: 'automatico' })} nuvem={criarNuvemFixture()} sondagemMs={0} /></TemaProvider>)
  expect(await screen.findByRole('switch', { name: 'Computador ou nuvem' })).toHaveAttribute('aria-checked', 'false')
})

test('nuvem: quem não escolheu a nuvem (ainda não escolheu ou ficou só no computador) vê o convite para ligar; quem escolheu a nuvem não vê', async () => {
  const { criarNuvemFixture } = await import('./ponte-nuvem')
  const onLigarNuvem = vi.fn()
  const { unmount } = render(<TemaProvider><Painel obra={obra} painel={criarPainelFixture({ agora })} modos={criarModoObraFixture({ [obra.pasta]: 'automatico' })} nuvem={criarNuvemFixture()} onLigarNuvem={onLigarNuvem} sondagemMs={0} /></TemaProvider>)
  const c = await screen.findByRole('region', { name: 'Trabalhar com o computador desligado' })
  // Luiz, 16/12/2026: a nuvem é o padrão; o cartão diz o que falta, não oferece uma novidade.
  expect(c).toHaveTextContent('A obra ainda para quando o computador desliga')
  expect(c).not.toHaveTextContent('Novo no Atlas')
  await userEvent.click(within(c).getByRole('button', { name: 'Ligar agora (1 minuto)' }))
  expect(onLigarNuvem).toHaveBeenCalled()
  unmount()
  // Luiz, 18/12/2026 12h05 (obra APV do João): quem marcou "só no computador" no cadastro não tinha por onde ligar depois.
  const u2 = render(<TemaProvider><Painel obra={obra} painel={criarPainelFixture({ agora })} modos={criarModoObraFixture({ [obra.pasta]: 'automatico' })} nuvem={criarNuvemFixture({ escolha: 'computador' })} onLigarNuvem={onLigarNuvem} sondagemMs={0} /></TemaProvider>)
  const c2 = await screen.findByRole('region', { name: 'Trabalhar com o computador desligado' })
  await userEvent.click(within(c2).getByRole('button', { name: 'Ligar agora (1 minuto)' }))
  expect(onLigarNuvem).toHaveBeenCalledTimes(2)
  u2.unmount()
  render(<TemaProvider><Painel obra={obra} painel={criarPainelFixture({ agora })} modos={criarModoObraFixture({ [obra.pasta]: 'automatico' })} nuvem={criarNuvemFixture({ escolha: 'nuvem', ligada: true, claudeAutorizado: true })} onLigarNuvem={onLigarNuvem} sondagemMs={0} /></TemaProvider>)
  await screen.findByRole('complementary', { name: 'Situação e ações da obra' })
  expect(screen.queryByRole('region', { name: 'Trabalhar com o computador desligado' })).toBeNull()
})

// O selo "Nuvem ligada" no título só aparece quando ESTA obra está mesmo ligada à nuvem (antes bastava ter escolhido a nuvem).
test('nuvem: o selo "Nuvem ligada" só aparece com a obra ligada de verdade', async () => {
  const { criarNuvemFixture } = await import('./ponte-nuvem')
  const nuvem = Object.assign(criarNuvemFixture({ escolha: 'nuvem', ligada: true, claudeAutorizado: true }), { obra: async () => null })
  render(<TemaProvider><Painel obra={obra} painel={criarPainelFixture({ agora })} modos={criarModoObraFixture({ [obra.pasta]: 'automatico' })} nuvem={nuvem} sondagemMs={0} /></TemaProvider>)
  await screen.findByRole('complementary', { name: 'Situação e ações da obra' })
  await new Promise((r) => setTimeout(r, 30))
  expect(screen.queryByText('Nuvem ligada')).toBeNull()
})

// Luiz, 08/12/2026 (14h55): "estou achando muito lento… esse cálculo". Antes do 1º avanço medido, mostra a previsão do plano.
test('prazo: antes do 1º avanço medido, mostra a previsão do plano (e diz que ajusta depois)', async () => {
  const fx = criarPainelFixture({ agora })
  const painel: PontePainel = { ...fx, ler: async (p: string) => ({ ...(await fx.ler(p)), previsao: null, restante: null }) }
  render(<TemaProvider><Painel obra={obra} painel={painel} modos={criarModoObraFixture({ [obra.pasta]: 'automatico' })} onPublicar={() => {}} plano="max" sondagemMs={0} /></TemaProvider>)
  const prazo = await screen.findByRole('region', { name: 'Prazo da obra' })
  // Luiz (10/12/2026 21h04): "9 horas" na tela anterior e "2 dias" aqui. A MESMA conta e o MESMO jeito de dizer da tela do plano.
  const etapas = (await fx.ler(obra.pasta)).etapas.length
  await waitFor(() => expect(prazo).toHaveTextContent(textoHoras(Math.max(1, Math.round((etapas * 45) / 60)))))
  expect(prazo).not.toHaveTextContent(/dias?\b/)
  expect(prazo).toHaveTextContent('previsão do plano · fica exata depois da 1ª etapa')
  expect(prazo).not.toHaveTextContent('Calculando')
})

// Luiz, 08/12/2026 (FIO): as etapas originais prontas e só faltando os consertos (Pós-obra/Correção pela Ajuda), que precisam do
// sistema no ar para testar. Sem publicar, a obra ficava presa: o botão só aparecia em 100%.
test('só faltam etapas de conserto: "Publicar o sistema" aparece (os consertos são testados depois, no ar)', async () => {
  const fx = criarPainelFixture({ agora })
  const etapas = [
    { n: 1, nome: 'Base', feitas: 3, total: 3, pct: 100 },
    { n: 2, nome: 'Pós-obra p001', feitas: 2, total: 4, pct: 50 },
    { n: 3, nome: 'Correção pela Ajuda p002', feitas: 3, total: 4, pct: 75 },
  ]
  const painel: PontePainel = { ...fx, ler: async (p: string) => ({ ...(await fx.ler(p)), pct: 95, etapas, etapa: { n: 2, nome: 'Pós-obra p001' } }) }
  const onPublicar = vi.fn()
  render(<TemaProvider><Painel obra={obra} painel={painel} modos={criarModoObraFixture({ [obra.pasta]: 'automatico' })} onPublicar={onPublicar} sondagemMs={0} /></TemaProvider>)
  expect(await screen.findByText('As etapas da obra estão prontas. Os consertos que faltam são testados com o sistema no ar.')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Publicar o sistema →' }))
  expect(onPublicar).toHaveBeenCalled()
  // Ainda falta etapa original: não aparece.
  cleanup()
  const painel2: PontePainel = { ...fx, ler: async (p: string) => ({ ...(await fx.ler(p)), pct: 60, etapas: [{ ...etapas[0], pct: 60, feitas: 2 }, etapas[1]] }) }
  render(<TemaProvider><Painel obra={obra} painel={painel2} modos={criarModoObraFixture({ [obra.pasta]: 'automatico' })} onPublicar={onPublicar} sondagemMs={0} /></TemaProvider>)
  await screen.findByRole('region', { name: 'Prazo da obra' })
  expect(screen.queryByRole('button', { name: /Publicar o sistema/ })).toBeNull()
})

test('parou esperando a publicação (FIO): o cartão do "parou" tem o botão de publicar e o de falar com o Atlas', async () => {
  const fx = criarPainelFixture({ agora })
  const fala = 'As tarefas que faltam precisam que as funções do sistema estejam publicadas no Supabase.'
  const painel: PontePainel = { ...fx, ler: async (p: string) => ({ ...(await fx.ler(p)), agora: [], vigia: { situacao: 'tentando', tentativa: 0, de: 3, motivo: 'A linha parou.', fala } }) }
  const onPublicar = vi.fn(), onPedirAjuda = vi.fn()
  render(<TemaProvider><Painel obra={obra} painel={painel} modos={criarModoObraFixture({ [obra.pasta]: 'automatico' })} onPublicar={onPublicar} onPedirAjuda={onPedirAjuda} sondagemMs={0} /></TemaProvider>)
  // Opção C (09/12/2026): "Resolver agora" publica (é isso que falta); "Me explica" chama o Claude.
  await userEvent.click(await screen.findByRole('button', { name: 'Resolver agora' }))
  expect(onPublicar).toHaveBeenCalled()
  await userEvent.click(screen.getByRole('button', { name: 'Outras opções' }))
  await userEvent.click(screen.getByRole('button', { name: 'Me explica' }))
  expect(onPedirAjuda).toHaveBeenCalledWith({ pedido: 'Me explica o que aconteceu, de um jeito simples.', erro: fala })
})

test('O Claude viu um problema: "Resolver agora" abre o Claude já pedindo para resolver; "Me explica" pede a explicação', async () => {
  const fx = criarPainelFixture({ agora })
  const fala = 'Os testes da etapa falharam três vezes: a tela de entrar não abre.'
  const painel: PontePainel = { ...fx, ler: async (p: string) => ({ ...(await fx.ler(p)), agora: [], vigia: { situacao: 'tentando', tentativa: 0, de: 3, motivo: 'A linha parou.', fala } }) }
  const onPedirAjuda = vi.fn()
  render(<TemaProvider><Painel obra={obra} painel={painel} modos={criarModoObraFixture({ [obra.pasta]: 'automatico' })} onPublicar={vi.fn()} onPedirAjuda={onPedirAjuda} sondagemMs={0} /></TemaProvider>)
  expect(await screen.findByText('O Claude viu um problema. O motivo está abaixo.', { selector: '.at-pn__faixa b' })).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Resolver agora' }))
  expect(onPedirAjuda).toHaveBeenLastCalledWith({ pedido: 'Ache a causa deste problema e resolva.', erro: fala })
  await userEvent.click(screen.getByRole('button', { name: 'Outras opções' }))
  await userEvent.click(screen.getByRole('button', { name: 'Me explica' }))
  expect(onPedirAjuda).toHaveBeenLastCalledWith({ pedido: 'Me explica o que aconteceu, de um jeito simples.', erro: fala })
})

// Luiz (22/12/2026, "um problema, um botão" aprovado): no aviso, só "Resolver agora" à vista; o resto fica em "Outras opções"
// (fechado) e "Depois" vira o × no canto.
test('aviso do Claude: um botão só à vista, o resto em "Outras opções", "Depois" no ×', async () => {
  const fx = criarPainelFixture({ agora })
  const fala = 'Os testes da etapa falharam três vezes: a tela de entrar não abre.'
  const painel: PontePainel = { ...fx, ler: async (p: string) => ({ ...(await fx.ler(p)), agora: [], vigia: { situacao: 'tentando', tentativa: 0, de: 3, motivo: 'A linha parou.', fala } }) }
  render(<TemaProvider><Painel obra={obra} painel={painel} modos={criarModoObraFixture({ [obra.pasta]: 'automatico' })} onPublicar={vi.fn()} onPedirAjuda={vi.fn()} sondagemMs={0} /></TemaProvider>)
  const faixa = (await screen.findByText('O Claude viu um problema. O motivo está abaixo.', { selector: '.at-pn__faixa b' })).closest('section')!
  const acoes = faixa.querySelector('.at-pn__faixa-acoes')!
  expect(within(acoes as HTMLElement).getAllByRole('button').map((b) => b.textContent)).toEqual(['Resolver agora', 'Outras opções'])
  expect(within(faixa).getByRole('button', { name: 'Depois' })).toHaveTextContent('×')
  expect(within(faixa).queryByRole('button', { name: 'Me explica' })).toBeNull()
  await userEvent.click(within(faixa).getByRole('button', { name: 'Outras opções' }))
  expect(within(faixa).getByRole('button', { name: 'Me explica' })).toBeInTheDocument()
  expect(within(faixa).getByRole('button', { name: 'Ver o diário completo' })).toBeInTheDocument()
})

// Luiz, 09/12/2026 ("Faça as 2"): "Depois" fecha o aviso, mas a obra nunca fica sem botão: vira a faixa "1 coisa esperando você".
test('O Claude viu um problema: "Depois" guarda o aviso numa faixa com "Resolver agora" sempre à vista', async () => {
  const fx = criarPainelFixture({ agora })
  const fala = 'Os testes da etapa falharam três vezes: a tela de entrar não abre.'
  const painel: PontePainel = { ...fx, ler: async (p: string) => ({ ...(await fx.ler(p)), agora: [], vigia: { situacao: 'tentando', tentativa: 0, de: 3, motivo: 'A linha parou.', fala } }) }
  const onPedirAjuda = vi.fn()
  render(<TemaProvider><Painel obra={obra} painel={painel} modos={criarModoObraFixture({ [obra.pasta]: 'automatico' })} onPublicar={vi.fn()} onPedirAjuda={onPedirAjuda} sondagemMs={0} /></TemaProvider>)
  await userEvent.click(await screen.findByRole('button', { name: 'Depois' }))
  expect(screen.queryByText('O Claude viu um problema. O motivo está abaixo.', { selector: '.at-pn__faixa b' })).toBeNull()
  const faixa = screen.getByRole('status', { name: 'Coisa esperando você' })
  expect(within(faixa).getByText('1 coisa esperando você')).toBeInTheDocument()
  await userEvent.click(within(faixa).getByRole('button', { name: 'Resolver agora' }))
  expect(onPedirAjuda).toHaveBeenLastCalledWith({ pedido: 'Ache a causa deste problema e resolva.', erro: fala })
})

// Luiz, 09/12/2026 (FIO no ar e no celular, mas o Atlas mostrava "Trabalhando · 95,31%"): sistema já publicado e só faltando
// conferir consertos = "No ar · funcionando", com o que o Atlas ainda confere.
test('já no ar e só faltando conferir consertos: mostra "No ar · funcionando", não "Trabalhando · 95%"', async () => {
  const fx = criarPainelFixture({ agora })
  const etapas = [
    { n: 1, nome: 'Base', feitas: 3, total: 3, pct: 100 },
    { n: 2, nome: 'Pós-obra p001', feitas: 2, total: 4, pct: 50 },
    { n: 3, nome: 'Pós-obra p002', feitas: 3, total: 4, pct: 75 },
  ]
  const painel: PontePainel = { ...fx, ler: async (p: string) => ({ ...(await fx.ler(p)), pct: 95.31, etapas, etapa: { n: 2, nome: 'Pós-obra p001' } }) }
  render(<TemaProvider><Painel obra={obra} painel={painel} modos={criarModoObraFixture({ [obra.pasta]: 'automatico' })} onPublicar={vi.fn()} onPublicarAgora={vi.fn()} sondagemMs={0} /></TemaProvider>)
  expect(await screen.findByRole('status', { name: 'Situação da obra: No ar · funcionando' })).toBeInTheDocument()
  expect(screen.getByText(`O ${obra.nome} está no ar.`)).toBeInTheDocument()
  expect(screen.getByText('O Atlas está conferindo 2 consertos no sistema no ar. Quando terminar, a obra vai a 100%. Você já pode usar o sistema.')).toBeInTheDocument()
  expect(screen.queryByText(/95,31%/)).toBeNull()
  expect(screen.queryByRole('button', { name: /Publicar o sistema/ })).toBeNull()
})

// Luiz (24/12/2026 19h29, FIO): o topo dizia "o Atlas está conferindo 1 conserto" e o cartão do lado "Ninguém trabalhando". Os dois
// falam da mesma coisa: o topo segue o que está acontecendo de verdade.
test('no ar com conserto e ninguém trabalhando: o topo não diz "está conferindo"; combina com o cartão do lado', async () => {
  const fx = criarPainelFixture({ agora })
  const etapas = [{ n: 1, nome: 'Base', feitas: 3, total: 3, pct: 100 }, { n: 2, nome: 'Pós-obra p005', feitas: 3, total: 4, pct: 75 }]
  const painel: PontePainel = { ...fx, ler: async (p: string) => ({ ...(await fx.ler(p)), pct: 97, etapas, etapa: { n: 2, nome: 'Pós-obra p005' }, agora: [] }) }
  render(<TemaProvider><Painel obra={obra} painel={painel} modos={criarModoObraFixture({ [obra.pasta]: 'automatico' })} onPublicar={vi.fn()} onPublicarAgora={vi.fn()} sondagemMs={0} /></TemaProvider>)
  expect(await screen.findByText(`O ${obra.nome} está no ar.`)).toBeInTheDocument()
  expect(screen.queryByText(/O Atlas está conferindo/)).toBeNull()
  expect(screen.getByText('Falta conferir 1 conserto. A equipe não está trabalhando nele agora: o Atlas religa sozinho (toque no aviso, embaixo à esquerda). Você já pode usar o sistema.')).toBeInTheDocument()
  expect(screen.queryByText(/^Conferindo 1 conserto/)).toBeNull()
})

// Agente de sucesso (Luiz, 27/12/2026, FIO): a faixa dizia "no ar e funcionando" com o sistema sem entender nenhuma mensagem.
test('com o objetivo: 100% e no ar ainda é "Falta provar"; depois do teste do dono vira "Funcionando"', async () => {
  const fx = criarPainelFixture({ agora }); fx.simular.concluirObra(); const usar = vi.fn()
  render(<TemaProvider><Painel obra={obra} painel={fx} modos={criarModoObraFixture({ [obra.pasta]: 'automatico' })} onPublicar={vi.fn()} onPublicarAgora={vi.fn()} sistema={{ nome: 'x', abrir: usar }} objetivos={criarObjetivoFixture({ texto: 'O FIO anota sozinho' })} sondagemMs={0} /></TemaProvider>)
  const topo = await screen.findByRole('region', { name: 'Próximo passo da obra' })
  expect(within(topo).getByText('Falta a prova de verdade')).toBeInTheDocument(); expect(screen.getByText('Falta provar')).toBeInTheDocument(); expect(screen.queryByText(/está pronto e no ar/)).toBeNull()
  await userEvent.click(within(topo).getByRole('button', { name: 'Abrir o sistema para testar' })); expect(usar).toHaveBeenCalled()
  await userEvent.click(within(topo).getByRole('button', { name: 'Funcionou' }))
  expect(await screen.findByText('Funcionando')).toBeInTheDocument(); expect(screen.queryByText('Falta provar')).toBeNull()
})

// Luiz, 09/12/2026 18h57 (FIO a 100% e já no ar, mas a faixa dizia "Falta só escolher onde o seu sistema vai morar").
test('100% e já no ar: a faixa diz que está pronto e no ar, sem "Publicar o sistema"', async () => {
  const fx = criarPainelFixture({ agora })
  fx.simular.concluirObra()
  render(<TemaProvider><Painel obra={obra} painel={fx} modos={criarModoObraFixture({ [obra.pasta]: 'automatico' })} onPublicar={vi.fn()} onPublicarAgora={vi.fn()} sondagemMs={0} /></TemaProvider>)
  expect(await screen.findByText(`O ${obra.nome} está pronto e no ar.`)).toBeInTheDocument()
  expect(screen.queryByText(/Falta só escolher onde o seu sistema vai morar/)).toBeNull()
  expect(screen.queryByRole('button', { name: 'Publicar o sistema →' })).toBeNull()
})

// M156 (Luiz, 12/12/2026, 15h30): depois de ligar a nuvem, a obra confirma com todas as letras e guarda o selo.
describe('nuvem ligada: confirmação uma vez e selo sempre', () => {
  const abrir = async (config: Record<string, unknown>, painel = criarPainelFixture({ agora })) => {
    const { criarNuvemFixture } = await import('./ponte-nuvem')
    const nuvem = criarNuvemFixture(config, { appInstalado: true })
    render(<TemaProvider><Painel obra={obra} painel={painel} modos={criarModoObraFixture({ [obra.pasta]: 'automatico' })} nuvem={nuvem} sondagemMs={0} /></TemaProvider>)
    return { nuvem, painel }
  }
  afterEach(() => localStorage.clear())

  test('logo depois de ligar: o cartão aparece; "Entendi" fecha e ele não volta, mas o selo fica', async () => {
    localStorage.setItem('atlas:nuvem:confirmar', '1')
    await abrir({ escolha: 'nuvem', ligada: true, claudeAutorizado: true, noar: true, noarPerguntado: true })
    const c = await screen.findByRole('region', { name: 'A nuvem está ligada nesta obra' })
    expect(within(c).getByRole('list', { name: 'O que já está pronto' })).toHaveTextContent('Atlas liberado no seu GitHub')
    expect(screen.getByRole('status', { name: 'Nuvem ligada nesta obra' })).toBeInTheDocument()
    await userEvent.click(within(c).getByRole('button', { name: 'Entendi' }))
    expect(screen.queryByRole('region', { name: 'A nuvem está ligada nesta obra' })).toBeNull()
    expect(localStorage.getItem('atlas:nuvem:confirmar')).toBeNull()
    expect(screen.getByRole('status', { name: 'Nuvem ligada nesta obra' })).toBeInTheDocument()
  })

  test('quem já usava a nuvem não vê o cartão de novo, só o selo', async () => {
    await abrir({ escolha: 'nuvem', ligada: true, claudeAutorizado: true, noarPerguntado: true })
    expect(await screen.findByRole('status', { name: 'Nuvem ligada nesta obra' })).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'A nuvem está ligada nesta obra' })).toBeNull()
  })

  test('sem a nuvem ligada: nem cartão nem selo', async () => {
    localStorage.setItem('atlas:nuvem:confirmar', '1')
    await abrir({ escolha: 'computador', ligada: false })
    await screen.findByRole('region', { name: 'Palco da obra' })
    expect(screen.queryByRole('status', { name: 'Nuvem ligada nesta obra' })).toBeNull()
    expect(screen.queryByRole('region', { name: 'A nuvem está ligada nesta obra' })).toBeNull()
  })

  test('obra pausada: o cartão avisa e "Continuar a obra" religa a obra', async () => {
    localStorage.setItem('atlas:nuvem:confirmar', '1')
    const painel = criarPainelFixture({ agora })
    await painel.pausar(obra.pasta)
    await abrir({ escolha: 'nuvem', ligada: true, claudeAutorizado: true, noarPerguntado: true }, painel)
    const c = await screen.findByRole('region', { name: 'A nuvem está ligada nesta obra' })
    expect(await within(c).findByRole('alert')).toHaveTextContent('Esta obra está pausada.')
    await userEvent.click(within(c).getByRole('button', { name: 'Continuar a obra' }))
    await waitFor(() => expect(painel.chamadas).toContain('continuar'))
  })
})

// Luiz (18/12/2026 11h06, obra APV do João): a nuvem escolhida e a obra nunca ligada, sem ninguém saber. Agora o painel avisa,
// explica para que serve a nuvem (a construção segue com o computador desligado) e mostra o botão certo para o que falta.
test('nuvem escolhida e obra não ligada: o painel avisa, explica a vantagem e o botão resolve o que falta', async () => {
  const agora = () => new Date(2026, 10, 18, 14, 40)
  const { criarNuvemFixture } = await import('./ponte-nuvem')
  const nuvem = criarNuvemFixture({ escolha: 'nuvem', ligada: true, claudeAutorizado: false })
  let situacao: 'sem-claude' | 'ligada' = 'sem-claude'
  const ligarAgora = vi.fn(async () => { situacao = 'ligada'; return { situacao } })
  Object.assign(nuvem, { ligacao: async () => ({ situacao }), ligarAgora, obra: async () => null })
  render(<TemaProvider><Painel obra={obra} painel={criarPainelFixture({ agora })} modos={criarModoObraFixture({ [obra.pasta]: 'automatico' })} nuvem={nuvem} sondagemMs={0} /></TemaProvider>)
  const aviso = await screen.findByRole('region', { name: 'Esta obra ainda não está ligada à nuvem' })
  expect(aviso).toHaveTextContent('mesmo com o computador desligado')
  expect(aviso).toHaveTextContent('Falta autorizar o Claude')
  await userEvent.click(within(aviso).getByRole('button', { name: 'Autorizar o Claude e ligar' }))
  await waitFor(() => expect(ligarAgora).toHaveBeenCalledWith(obra.pasta))
  await waitFor(() => expect(screen.queryByRole('region', { name: 'Esta obra ainda não está ligada à nuvem' })).toBeNull())
})

test('nuvem escolhida e a ligação falhou: mostra o motivo em palavras simples e "Ligar agora"', async () => {
  const agora = () => new Date(2026, 10, 18, 14, 40)
  const { criarNuvemFixture } = await import('./ponte-nuvem')
  const nuvem = criarNuvemFixture({ escolha: 'nuvem', ligada: true, claudeAutorizado: true })
  const ligarAgora = vi.fn(async () => ({ situacao: 'falhou' as const, erro: 'servidor-indisponivel' }))
  Object.assign(nuvem, { ligacao: async () => ({ situacao: 'falhou', erro: 'servidor-indisponivel' }), ligarAgora, obra: async () => null })
  render(<TemaProvider><Painel obra={obra} painel={criarPainelFixture({ agora })} modos={criarModoObraFixture({ [obra.pasta]: 'automatico' })} nuvem={nuvem} sondagemMs={0} /></TemaProvider>)
  const aviso = await screen.findByRole('region', { name: 'Esta obra ainda não está ligada à nuvem' })
  expect(aviso).toHaveTextContent('não conseguiu falar com o servidor do Atlas')
  await userEvent.click(within(aviso).getByRole('button', { name: 'Ligar agora' }))
  expect(ligarAgora).toHaveBeenCalledWith(obra.pasta)
})

test('só com o computador (ou já ligada): nenhum aviso de ligação', async () => {
  const agora = () => new Date(2026, 10, 18, 14, 40)
  const { criarNuvemFixture } = await import('./ponte-nuvem')
  for (const situacao of ['so-computador', 'ligada'] as const) {
    const nuvem = criarNuvemFixture({ escolha: 'nuvem', ligada: true, claudeAutorizado: true })
    Object.assign(nuvem, { ligacao: async () => ({ situacao }) })
    const { unmount } = render(<TemaProvider><Painel obra={obra} painel={criarPainelFixture({ agora })} modos={criarModoObraFixture({ [obra.pasta]: 'automatico' })} nuvem={nuvem} sondagemMs={0} /></TemaProvider>)
    await screen.findByRole('complementary', { name: 'Situação e ações da obra' })
    expect(screen.queryByRole('region', { name: 'Esta obra ainda não está ligada à nuvem' })).toBeNull()
    unmount()
  }
})

// Luiz (25/12/2026 16h55): os pedidos não ficam em destaque no topo da obra; ficam acumulados em "Pedidos" (o ícone do topo,
// com o número dos que estão andando), como no celular.
test('tela da obra: sem o cartão "Em andamento" no topo; o ícone Pedidos mostra quantos estão andando', async () => {
  const fx = criarPainelFixture({ agora })
  const mudancas = vi.fn(async () => [
    { id: 'p005', nome: 'Pedido', titulo: 'Ligar a Z-API', data: '24/12', status: 'em-andamento' as const, fila: 'agora' as const, pct: 40 },
    { id: 'p008', nome: 'Pedido', titulo: 'Outro', data: '24/12', status: 'em-andamento' as const, fila: 'fila' as const, posicao: 1 },
    { id: 'p003', nome: 'Visual', data: '10/12', status: 'no-ar' as const },
  ])
  const onPedirMudanca = vi.fn()
  render(<TemaProvider><Painel obra={obra} painel={fx} modos={criarModoObraFixture({ [obra.pasta]: 'automatico' })} onPublicar={vi.fn()} sondagemMs={0} mudancas={mudancas} onPedirMudanca={onPedirMudanca} /></TemaProvider>)
  const barra = await screen.findByRole('toolbar', { name: 'Ações da obra' })
  const pedidos = within(barra).getByRole('button', { name: 'Pedidos' })
  await waitFor(() => expect(within(barra).getByText('2')).toBeInTheDocument())
  expect(screen.queryByRole('region', { name: 'Mudanças em andamento' })).toBeNull()
  expect(screen.queryByText('Ligar a Z-API')).toBeNull()
  await userEvent.click(pedidos)
  expect(onPedirMudanca).toHaveBeenCalled()
})

// Luiz (24/12/2026 19h30): o término do topo e o do pedido em andamento são o mesmo número (hora e "faltam" coerentes).
test('com pedido em andamento, o término esperado usa a previsão do pedido', async () => {
  const fx = criarPainelFixture({ agora })
  const fim = new Date(Date.now() + 25 * 60_000).toISOString()
  const mudancas = vi.fn(async () => [{ id: 'p005', nome: 'Pedido', data: '24/12', status: 'em-andamento' as const, fila: 'agora' as const, pct: 50, terminaEm: fim }])
  const painel: PontePainel = { ...fx, ler: async (p: string) => ({ ...(await fx.ler(p)), previsao: 'Hoje, ~20h', restante: '≈ 3 min' }) }
  render(<TemaProvider><Painel obra={obra} painel={painel} modos={criarModoObraFixture({ [obra.pasta]: 'automatico' })} onPublicar={vi.fn()} sondagemMs={0} mudancas={mudancas} /></TemaProvider>)
  const prazo = await screen.findByRole('region', { name: 'Prazo da obra' })
  await waitFor(() => expect(prazo).toHaveTextContent(/faltam ≈ 2[45] min de trabalho/))
  const hhmm = new Date(fim).toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' }).replace(':', 'h').replace(/^0/, '')
  expect(prazo).toHaveTextContent(`~${hhmm}`)
  expect(prazo).not.toHaveTextContent('~20h ')
})

// Luiz (25/12/2026 17h42, protótipo "Aviso do GitHub sem ocupar a obra" aprovado): aviso que não pede nada de você não ocupa o
// topo da obra. Primeira vez: faixa de uma linha; "Entendi" vira um selo ao lado do nome; o selo abre os detalhes ao lado.
test('trava que não precisa de você: faixa de uma linha, depois selo; os detalhes abrem ao lado', async () => {
  try { localStorage.clear() } catch { /* sem armazenamento */ }
  const { criarTravasFixture } = await import('./ponte-travas')
  const fx = criarPainelFixture({ agora })
  const painel: PontePainel = { ...fx, ler: async (p: string) => ({ ...(await fx.ler(p)), trava: { id: 7, tipo: 'github-minutos' as const, servico: 'GitHub' as const, liberaEm: null } }) }
  const user = userEvent.setup()
  render(<TemaProvider><Painel obra={obra} painel={painel} modos={criarModoObraFixture({ [obra.pasta]: 'automatico' })} travas={criarTravasFixture()} sondagemMs={0} /></TemaProvider>)
  const faixa = await screen.findByRole('status', { name: 'Aviso do GitHub' })
  expect(faixa).toHaveTextContent(/O GitHub parou de conferir o seu código até dia 1º\. O Atlas confere aqui/)
  expect(screen.queryByText('O QUE ACONTECEU')).toBeNull()
  await user.click(within(faixa).getByRole('button', { name: 'Entendi' }))
  expect(screen.queryByRole('status', { name: 'Aviso do GitHub' })).toBeNull()
  const selo = screen.getByRole('button', { name: /GitHub sem minutos até dia 1º/ })
  await user.click(selo)
  const gaveta = screen.getByRole('dialog', { name: 'Detalhes do aviso do GitHub' })
  expect(within(gaveta).getByText('O QUE ACONTECEU')).toBeInTheDocument()
  await user.click(within(gaveta).getByRole('button', { name: 'Fechar os detalhes' }))
  expect(screen.queryByRole('dialog', { name: 'Detalhes do aviso do GitHub' })).toBeNull()
})

// Luiz (26/12/2026 06h56): com o projeto público o problema está resolvido; sobra só um selo calmo, sem faixa.
test('GitHub público: sem faixa de alerta, só o selo; os detalhes dizem que volta para privado', async () => {
  try { localStorage.clear() } catch { /* sem armazenamento */ }
  const { criarTravasFixture } = await import('./ponte-travas')
  const fx = criarPainelFixture({ agora })
  const painel: PontePainel = { ...fx, ler: async (p: string) => ({ ...(await fx.ler(p)), trava: { id: 7, tipo: 'github-minutos' as const, servico: 'GitHub' as const, liberaEm: null, publico: true } }) }
  const user = userEvent.setup()
  render(<TemaProvider><Painel obra={obra} painel={painel} modos={criarModoObraFixture({ [obra.pasta]: 'automatico' })} travas={criarTravasFixture()} sondagemMs={0} /></TemaProvider>)
  const selo = await screen.findByRole('button', { name: /Projeto público até dia 1º/ })
  expect(screen.queryByRole('status', { name: 'Aviso do GitHub' })).toBeNull()
  await user.click(selo)
  const gaveta = screen.getByRole('dialog', { name: 'Detalhes do aviso do GitHub' })
  expect(within(gaveta).getByText(/volta para privado sozinho/)).toBeInTheDocument()
  expect(within(gaveta).queryByText(/parou de conferir/)).toBeNull()
  expect(within(gaveta).queryByText('O QUE VOCÊ PODE FAZER AGORA')).toBeNull()
})

test('trava que precisa de você continua com o cartão grande no topo', async () => {
  const { criarTravasFixture } = await import('./ponte-travas')
  const fx = criarPainelFixture({ agora })
  const painel: PontePainel = { ...fx, ler: async (p: string) => ({ ...(await fx.ler(p)), trava: { id: 3, tipo: 'supabase-dormindo' as const, servico: 'Supabase' as const, liberaEm: null } }) }
  render(<TemaProvider><Painel obra={obra} painel={painel} modos={criarModoObraFixture({ [obra.pasta]: 'automatico' })} travas={criarTravasFixture()} sondagemMs={0} /></TemaProvider>)
  expect(await screen.findByRole('heading', { name: /O caderno do seu sistema dormiu/ })).toBeInTheDocument()
  expect(screen.queryByRole('status', { name: /Aviso do/ })).toBeNull()
})

// Luiz (29/12/2026 16h11, protótipo aprovado): "essa janela podia ser um alerta só na obra, que o usuário clica e abriria um drawer
// lateral direita… e o diário poderia ocupar toda a altura".
describe('alerta do canteiro e gaveta de avisos', () => {
  const comEscolha = async () => {
    const fx = criarPainelFixture({ agora })
    const decidir = vi.fn(async () => {})
    let vigia: unknown = { situacao: 'precisa-voce', tentativa: 0, de: 3, motivo: 'x', fala: 'Como fazer o último teste?', opcoes: [{ rotulo: 'Rodar a prova', explica: 'De verdade', recomendada: true }, { rotulo: 'Concluir assim', explica: 'Sem a prova', recomendada: false }] }
    const painel: PontePainel = { ...fx, decidir: async (p, r) => { await decidir(); expect([p, r]).toEqual([obra.pasta, 'Rodar a prova']); vigia = null }, ler: async (p) => ({ ...(await fx.ler(p)), ...(vigia ? { agora: [], vigia } : {}) } as Awaited<ReturnType<PontePainel['ler']>>) }
    render(<TemaProvider><Painel obra={obra} painel={painel} modos={criarModoObraFixture({ [obra.pasta]: 'automatico' })} sondagemMs={0} /></TemaProvider>)
    return { decidir, alerta: await screen.findByRole('button', { name: /A obra espera a sua escolha/ }) }
  }
  const gaveta = () => screen.queryByRole('dialog', { name: 'O que a obra precisa' })

  test('o alerta fica no canteiro; a gaveta só abre no toque, fecha no × e no Esc, e o alerta continua', async () => {
    const { alerta } = await comEscolha()
    expect(within(screen.getByRole('region', { name: 'Palco da obra' })).getByRole('button', { name: /A obra espera a sua escolha/ })).toBe(alerta)
    expect(gaveta()).toBeNull()
    expect(document.querySelector('.at-pn__gaveta-avisos--fechada')).not.toBeNull()
    await userEvent.click(alerta)
    expect(within(gaveta()!).getByRole('button', { name: /Rodar a prova/ })).toBeInTheDocument()
    await userEvent.click(within(gaveta()!).getByRole('button', { name: 'Fechar os avisos' }))
    expect(gaveta()).toBeNull()
    await userEvent.click(alerta)
    await userEvent.keyboard('{Escape}')
    expect(gaveta()).toBeNull()
    expect(alerta).toHaveFocus()
    expect(screen.getByText(/tem uma pendência sua/)).toBeInTheDocument() // o rodapé não se contradiz mais
  })
  test('escolheu: a gaveta fecha e o alerta some', async () => {
    const { alerta, decidir } = await comEscolha()
    await userEvent.click(alerta)
    await userEvent.click(within(gaveta()!).getByRole('button', { name: /Rodar a prova/ }))
    expect(decidir).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(screen.queryByRole('button', { name: /A obra espera a sua escolha/ })).toBeNull())
    expect(gaveta()).toBeNull()
  })
  test('trabalhando e sem pendência: nenhum alerta; o término mora no quadro do avanço e o diário começa pelo mais novo', async () => {
    montar('automatico')
    const avanco = await screen.findByRole('region', { name: 'Avanço da obra' })
    expect(within(avanco).getByRole('region', { name: 'Prazo da obra' })).toBeInTheDocument()
    expect(document.querySelector('.at-pn__alerta')).toBeNull()
    const horas = Array.from(screen.getByRole('region', { name: 'Diário da obra' }).querySelectorAll('.at-pn__diario-hora')).map((x) => x.textContent!)
    expect(horas.length).toBeGreaterThan(4)
    expect(horas).toEqual([...horas].sort().reverse())
  })
})
