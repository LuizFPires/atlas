// M33 — o notebook executando os pedidos que vêm do celular (o Claude é sempre o do cliente, aqui no computador).
import { criarForcaFixture } from './ponte-forca'
import { FRASES } from './jeitos/moldes'
import { type MomentoCelular, type NotebookCelular, criarExecutorRemoto, momentoQueCabe, MAX_MOMENTO_BYTES, criarMemoriaRemotoFixture, type CanalRemoto, type PedidoRemoto, type ProjetoRemoto } from './celular-remoto'
import { criarObrasFixture } from './ponte-obras'
import { criarPrototipoFixture } from './ponte-prototipo'
import { criarEstiloFixture } from './ponte-estilo'
import { criarBatismoFixture } from './ponte-batismo'
import { criarConstrucaoFixture, criarModoObraFixture } from './ponte-construcao'
import { criarPainelFixture } from './ponte-painel'
import { criarArquivosFixture } from './ponte-arquivos'
import type { ObraStatus } from '../web/obras-status'
import { criarTestarFixture } from './ponte-testar'
import { criarAjudaFixture } from './ponte-ajuda'
import type { ResumoTesteCelular } from './teste-celular'
import { criarLigarContasFixture } from './ponte-ligar-contas'
import { criarOcorrenciasFixture, OCORRENCIA_EXEMPLO } from './ponte-ocorrencia'
import { criarTravasFixture } from './ponte-travas'
import { criarNoArFixture } from './ponte-no-ar'
import { criarLicencaFixture, criarPosObraFixture, type PedidoPosObra } from './ponte-posobra'
import { chaveDoCofre, cifrarBytesParaNotebook, cifrarParaNotebook, criarChaveDoNotebook } from './cifra-celular'

const JPG = 'data:image/jpeg;base64,/9j/4AAQ'
const relato = 'Tenho uma barbearia com 3 cadeiras e a agenda vive dando horário duplicado no caderno.'

function montar(fila: PedidoRemoto[][] = []) {
  const respostas: Array<{ id: string; estado: string; mensagem: string }> = []
  const projetos: Array<{ obra: string; p: ProjetoRemoto; documento?: string }> = []
  const status: ObraStatus[][] = []
  const sinais: Array<string | null> = []
  const canal: CanalRemoto = {
    async sinal(ocupado) { sinais.push(ocupado); return fila.shift() ?? [] },
    async responder(id, estado, mensagem) { respostas.push({ id, estado, mensagem }) },
    async projeto(obra, p, documento) { projetos.push({ obra, p: structuredClone(p), documento }) },
    async referencia() { return JPG },
    async status(obras) { status.push(obras) },
  }
  const modos = criarModoObraFixture()
  const imagens: Array<{ pasta: string; nome: string }> = []
  const arquivos = { ...criarArquivosFixture(), async guardarImagem(pasta: string, nome: string) { imagens.push({ pasta, nome }); return { nome: `${nome}.jpg`, caminho: 'x' } } }
  const pontes = {
    obras: criarObrasFixture(), prototipo: criarPrototipoFixture(), estilo: criarEstiloFixture(), batismo: criarBatismoFixture(),
    construcao: criarConstrucaoFixture(modos), modos, painel: criarPainelFixture(), arquivos,
  }
  const memoria = criarMemoriaRemotoFixture()
  const ex = criarExecutorRemoto(pontes, canal, memoria, { intervaloProgressoMs: 5 })
  return { ex, canal, respostas, projetos, status, sinais, pontes, memoria, imagens }
}

const pedido = (p: Partial<PedidoRemoto> & Pick<PedidoRemoto, 'tipo'>): PedidoRemoto => ({ id: 'a'.repeat(32), obra_id: 'c0123456789abcdef', dados: {}, criado_em: '2026-11-23T10:00:00Z', ...p })
const obraNova = (extra: Record<string, unknown> = {}) => pedido({ tipo: 'obra_nova', dados: { relato, visual: { modo: 'sugere', observacao: 'azul e dourado', cores: ['#10233B'], referencias: [] }, ...extra } })

test('obra nova: cria a pasta, escolhe o estilo, desenha a partir do relato e publica as telas navegáveis', async () => {
  const { ex, respostas, projetos, memoria, pontes } = montar([[obraNova()]])
  await ex.batida()
  await ex.ocioso()
  const ligada = memoria.ler()['c0123456789abcdef']
  expect(ligada.pasta).toBeTruthy()
  expect((await pontes.prototipo.estado(ligada.pasta)).versoes).toHaveLength(1)
  const fases = projetos.map((p) => p.p.fase)
  expect(fases[0]).toBe('desenhando')
  expect(fases[fases.length - 1]).toBe('telas_prontas')
  const final = projetos[projetos.length - 1]
  expect(final.documento).toMatch(/^<!doctype html><meta http-equiv="Content-Security-Policy" content="default-src 'none'/)
  expect(final.p.progresso.telas.every((t) => t.pronta)).toBe(true)
  expect(respostas).toEqual([{ id: 'a'.repeat(32), estado: 'feito', mensagem: '' }])
})

// Luiz (14/12/2026): pelo celular a obra nova também passa pelas perguntas que mudam a construção. O notebook confere o relato
// com o Claude; faltou decidir: publica as perguntas e espera. As decisões chegam e a obra segue com elas no relato.
test('obra nova com perguntas: publica a fase "perguntas" e não desenha; as decisões entram no relato e a obra segue', async () => {
  const id = (n: number) => String(n).repeat(32)
  const { ex, respostas, projetos, pontes, memoria } = montar([[obraNova()], [pedido({ id: id(1), tipo: 'decisoes', dados: { linhas: ['- Os barbeiros veem a agenda de todo mundo? Todo mundo vê tudo'] } })]])
  const faltam = [{ assunto: 'ver', pergunta: 'Os barbeiros veem a agenda de todo mundo?', porque: 'Define quem vê o quê.', opcoes: [{ titulo: 'Cada um vê a sua' }, { titulo: 'Todo mundo vê tudo' }], recomendada: 0, varias: false }]
  const conferir = vi.fn(async () => ({ cobertos: [], faltam }))
  const desenhar = vi.spyOn(pontes.prototipo, 'desenhar')
  Object.assign(pontes, { ideia: { conferir } })
  await ex.batida(); await ex.ocioso()
  expect(conferir).toHaveBeenCalledWith(relato, true)
  expect(projetos[projetos.length - 1].p).toEqual(expect.objectContaining({ fase: 'perguntas', perguntas: faltam }))
  expect(desenhar).not.toHaveBeenCalled()
  expect(respostas[0].estado).toBe('feito')
  await ex.batida(); await ex.ocioso()
  expect(desenhar).toHaveBeenCalledTimes(1)
  expect(desenhar.mock.calls[0][3]).toBe(`${relato}\n\n## Decisões do dono (o cliente já respondeu; não pergunte de novo)\n- Os barbeiros veem a agenda de todo mundo? Todo mundo vê tudo`)
  expect(projetos[projetos.length - 1].p.fase).toBe('telas_prontas')
  expect(respostas.map((r) => r.estado)).toEqual(['feito', 'feito'])
  expect(memoria.ler()['c0123456789abcdef'].pendente).toBeUndefined()
})

test('obra nova: contou tudo (sem perguntas) ou o Claude não respondeu a conferência: desenha direto', async () => {
  for (const conferir of [vi.fn(async () => ({ cobertos: [], faltam: [] })), vi.fn(async () => { throw new Error('claude-falhou') })]) {
    const { ex, projetos, pontes } = montar([[obraNova()]])
    Object.assign(pontes, { ideia: { conferir } })
    await ex.batida(); await ex.ocioso()
    expect(projetos.some((p) => p.p.fase === 'perguntas')).toBe(false)
    expect(projetos[projetos.length - 1].p.fase).toBe('telas_prontas')
  }
})

// Luiz (18/12/2026 06h16): pelo celular, o visual se escolhe no computador (os 10 jeitos). A obra nasce com a ideia guardada, sem
// desenhar nada, e o celular vê "no computador". Quando o computador escolhe o visual e o protótipo fica pronto, o celular navega.
// M154 (Luiz, 19/12/2026, opção B): o visual também se escolhe pelo celular. A obra nasce com a ideia guardada, o notebook adapta as
// frases dos 10 jeitos à ideia e publica a fase "jeitos"; o computador continua podendo escolher também.
test('obra nova com o visual no computador: guarda a ideia, não desenha e publica os 10 jeitos com as frases da ideia', async () => {
  const { ex, projetos, pontes, memoria, respostas } = montar([[obraNova({ visual: { modo: 'computador' } })]])
  const desenhar = vi.spyOn(pontes.prototipo, 'desenhar')
  const propor = vi.spyOn(pontes.estilo, 'propor')
  const mapear = vi.fn(async () => [])
  Object.assign(pontes.prototipo, { mapear })
  Object.assign(pontes.estilo, { adaptarFrases: vi.fn(async (_p: string, f: readonly string[]) => ({ frases: f.map((x) => (x === 'Barbearia do Zé' ? 'Clínica da Ana' : x)), tema: 'saude', cores: 'frias' })) })
  await ex.batida(); await ex.ocioso()
  const ligada = memoria.ler()['c0123456789abcdef']
  expect(mapear).toHaveBeenCalledWith(ligada.pasta, ligada.nome, relato)
  expect(desenhar).not.toHaveBeenCalled()
  expect(propor).not.toHaveBeenCalled()
  const ultimo = projetos[projetos.length - 1].p
  expect(ultimo.fase).toBe('jeitos')
  expect(ultimo.jeitos).toEqual(expect.objectContaining({ tema: 'saude', cores: 'frias' }))
  expect(ultimo.jeitos!.frases).toHaveLength(FRASES.length)
  expect(ultimo.jeitos!.frases).toContain('Clínica da Ana')
  expect(ligada.visualNoComputador).toBe(true)
  expect(respostas[0].estado).toBe('feito')
})

test('jeitos sem o Claude: o celular recebe os 10 jeitos com as frases de exemplo (barbearia), como no computador', async () => {
  const { ex, projetos, pontes } = montar([[obraNova({ visual: { modo: 'computador' } })]])
  Object.assign(pontes.prototipo, { mapear: vi.fn(async () => []) })
  Object.assign(pontes.estilo, { adaptarFrases: vi.fn(async () => { throw new Error('claude-nao-logado') }) })
  await ex.batida(); await ex.ocioso()
  expect(projetos[projetos.length - 1].p).toEqual(expect.objectContaining({ fase: 'jeitos', jeitos: { frases: [...FRASES], tema: 'barbearia' } }))
})

test('jeito escolhido no celular: guarda o visual na obra, desenha o protótipo e manda as telas', async () => {
  const id = (n: number) => String(n).repeat(32)
  const trio = { a: '#F4F7FB', b: '#DFE8F5', c: '#2F6BFF' }
  const { ex, projetos, pontes, memoria, respostas } = montar([[obraNova({ visual: { modo: 'computador' } })], [pedido({ id: id(2), tipo: 'jeito', dados: { k: 3, trio } })]])
  Object.assign(pontes.prototipo, { mapear: vi.fn(async () => []) })
  const materializar = vi.spyOn(pontes.estilo, 'materializar')
  const desenhar = vi.spyOn(pontes.prototipo, 'desenhar')
  await ex.batida(); await ex.ocioso()
  await ex.batida(); await ex.ocioso()
  expect(materializar).toHaveBeenCalledWith(memoria.ler()['c0123456789abcdef'].pasta, expect.objectContaining({ tipo: 'jeito', jeito: { k: 3 } }))
  expect(desenhar).toHaveBeenCalledTimes(1)
  expect(desenhar.mock.calls[0][2]).toEqual(expect.objectContaining({ id: 'jeito-3', nome: 'Linha do tempo' }))
  expect(projetos.map((x) => x.p.fase)).toContain('desenhando')
  expect(projetos[projetos.length - 1].p.fase).toBe('telas_prontas')
  expect(memoria.ler()['c0123456789abcdef'].visualNoComputador).toBeUndefined()
  expect(respostas.map((r) => r.estado)).toEqual(['feito', 'feito'])
})

test('jeito escolhido no celular depois que o computador já escolheu: não refaz nada e avisa', async () => {
  const id = (n: number) => String(n).repeat(32)
  const { ex, pontes, memoria, respostas } = montar([[obraNova({ visual: { modo: 'computador' } })], [pedido({ id: id(2), tipo: 'jeito', dados: { k: 3, trio: { a: '#F4F7FB', b: '#DFE8F5', c: '#2F6BFF' } } })]])
  Object.assign(pontes.prototipo, { mapear: vi.fn(async () => []) })
  await ex.batida(); await ex.ocioso()
  const o = memoria.ler()['c0123456789abcdef']
  memoria.gravar({ 'c0123456789abcdef': { pasta: o.pasta, nome: o.nome } })
  const desenhar = vi.spyOn(pontes.prototipo, 'desenhar')
  await ex.batida(); await ex.ocioso()
  expect(desenhar).not.toHaveBeenCalled()
  expect(respostas[1]).toEqual(expect.objectContaining({ estado: 'erro', mensagem: expect.stringMatching(/já foi escolhido/) }))
})

test('jeito com ajuste pelo celular: o Atlas cria o jeito ajustado a partir do escolhido e desenha com ele', async () => {
  const id = (n: number) => String(n).repeat(32)
  const trio = { a: '#F4F7FB', b: '#DFE8F5', c: '#2F6BFF' }
  const { ex, projetos, pontes } = montar([[obraNova({ visual: { modo: 'computador' } })], [pedido({ id: id(2), tipo: 'jeito', dados: { k: 3, trio, ajuste: 'Menu embaixo, letras maiores' } })]])
  Object.assign(pontes.prototipo, { mapear: vi.fn(async () => []) })
  const novoJeito = vi.fn(async () => ({ base: 3, nome: 'Linha do tempo · maior', de: 'Letras maiores e o menu embaixo.', a: '#ffffff', b: '#e6e8ec', c: '#2563eb' }))
  Object.assign(pontes.estilo, { novoJeito })
  const desenhar = vi.spyOn(pontes.prototipo, 'desenhar')
  await ex.batida(); await ex.ocioso()
  await ex.batida(); await ex.ocioso()
  expect(novoJeito).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({ ajuste: { base: 3, texto: 'Menu embaixo, letras maiores' } }))
  expect(desenhar.mock.calls[0][2]).toEqual(expect.objectContaining({ nome: 'Linha do tempo · maior' }))
  expect(projetos[projetos.length - 1].p.fase).toBe('telas_prontas')
})

test('visual no computador: escolhido o visual, o celular vê "desenhando"; com o protótipo pronto, as telas vão para o celular', async () => {
  const { ex, projetos, pontes, memoria } = montar([[obraNova({ visual: { modo: 'computador' } })]])
  Object.assign(pontes.prototipo, { mapear: vi.fn(async () => []) })
  let sit = { estilo: false, prototipo: false, marca: false, plano: false }
  Object.assign(pontes.obras, { situacao: async () => sit })
  await ex.batida(); await ex.ocioso()
  const ligada = memoria.ler()['c0123456789abcdef']
  sit = { ...sit, estilo: true }
  await ex.batida(); await ex.ocioso()
  expect(projetos[projetos.length - 1].p.fase).toBe('desenhando')
  await pontes.prototipo.desenhar(ligada.pasta, ligada.nome, null, relato)
  sit = { ...sit, prototipo: true }
  await ex.batida(); await ex.ocioso()
  const ultimo = projetos[projetos.length - 1]
  expect(ultimo.p.fase).toBe('telas_prontas')
  expect(ultimo.documento).toMatch(/^<!doctype html>/)
  expect(memoria.ler()['c0123456789abcdef'].visualNoComputador).toBeUndefined()
})

test('decisões de uma obra que não está esperando perguntas: erro, nada é desenhado', async () => {
  const { ex, respostas, pontes } = montar([[pedido({ tipo: 'decisoes', dados: { linhas: ['- a b'] } })]])
  const desenhar = vi.spyOn(pontes.prototipo, 'desenhar')
  await ex.batida(); await ex.ocioso()
  expect(respostas[0].estado).toBe('erro')
  expect(desenhar).not.toHaveBeenCalled()
})

// Luiz (14/12/2026): "Já tenho a minha marca" no celular: as fotos vão para estilo/identidade (onde o design system lê) e a
// primeira é a logomarca, que entra nas telas do protótipo.
test('obra nova com a marca do celular: fotos em estilo/identidade e a primeira vira a logo', async () => {
  const { ex, pontes } = montar([[obraNova({ visual: { modo: 'marca', observacao: '', cores: ['#10233B'], referencias: ['b'.repeat(32), 'c'.repeat(32)] } })]])
  const destinos: string[] = []
  const guardar = pontes.arquivos.guardarImagem
  Object.assign(pontes.arquivos, { guardarImagem: async (pasta: string, nome: string, _d: string, destino?: string) => { destinos.push(String(destino)); return guardar(pasta, nome) } })
  const materializar = vi.spyOn(pontes.estilo, 'materializar')
  await ex.batida(); await ex.ocioso()
  expect(destinos).toEqual(['estilo/identidade', 'estilo/identidade'])
  expect(materializar.mock.calls[0][1]).toMatchObject({ tipo: 'identidade', identidade: { arquivos: ['celular-1.jpg', 'celular-2.jpg'], logo: 'celular-1.jpg' } })
})

test('obra nova com fotos do celular: baixa cada foto para a pasta da obra antes de pedir o estilo', async () => {
  const { ex, imagens, respostas } = montar([[obraNova({ visual: { modo: 'prints', observacao: 'gostei da agenda', cores: [], referencias: ['b'.repeat(32), 'c'.repeat(32)] } })]])
  await ex.batida(); await ex.ocioso()
  expect(imagens.map((i) => i.nome)).toEqual(['celular-1', 'celular-2'])
  expect(respostas[0].estado).toBe('feito')
})

test('ajuste falado vira versão nova; aprovar as telas traz 3 nomes; o nome escolhido batiza; construir começa a obra', async () => {
  const id = (n: number) => String(n).repeat(32)
  const { ex, respostas, projetos, pontes, memoria } = montar([
    [obraNova()],
    [pedido({ id: id(1), tipo: 'ajuste', dados: { texto: 'deixa o botão de marcar maior' } })],
    [pedido({ id: id(2), tipo: 'aprovar_telas' })],
    [pedido({ id: id(3), tipo: 'nome', dados: { nome: 'Navalha' } })],
    [pedido({ id: id(4), tipo: 'construir', dados: { modo: 'auto' } })],
  ])
  for (let i = 0; i < 5; i++) { await ex.batida(); await ex.ocioso() }
  expect(respostas.map((r) => r.estado)).toEqual(['feito', 'feito', 'feito', 'feito', 'feito'])
  const pasta = memoria.ler()['c0123456789abcdef'].pasta
  expect((await pontes.prototipo.estado(pasta)).versoes).toHaveLength(2)
  const comNomes = projetos.find((p) => p.p.fase === 'nomes_prontos')!
  expect(comNomes.p.nomes).toHaveLength(3)
  expect(projetos.some((p) => p.p.fase === 'pronto_para_construir' && p.p.nome === 'Navalha')).toBe(true)
  expect(projetos[projetos.length - 1].p.fase).toBe('construindo')
  expect(await pontes.modos.ler(pasta)).toBe('automatico')
})

test('pausar e continuar a obra pelo celular', async () => {
  const id = (n: number) => String(n).repeat(32)
  const { ex, respostas, pontes, memoria } = montar([[pedido({ id: id(5), tipo: 'pausar' })], [pedido({ id: id(6), tipo: 'continuar' })]])
  memoria.gravar({ c0123456789abcdef: { pasta: 'barbearia', nome: 'Barbearia' } })
  await ex.batida(); await ex.ocioso(); await ex.batida(); await ex.ocioso()
  expect(respostas.map((r) => r.estado)).toEqual(['feito', 'feito'])
  expect(pontes.painel.chamadas).toEqual(['pausar', 'continuar'])
})

// Luiz, 11/12/2026 08h45: "Continuar" pelo celular com a nuvem terminando um passo não é erro: o pedido fica guardado
// (o notebook pega a obra sozinho quando a nuvem entregar) e o celular não vê "faça pelo Atlas no notebook".
test('continuar pelo celular com a obra na nuvem: feito (fica esperando a vez), sem erro', async () => {
  const id = (n: number) => String(n).repeat(32)
  const { ex, respostas, pontes, memoria } = montar([[pedido({ id: id(6), tipo: 'continuar' })]])
  memoria.gravar({ c0123456789abcdef: { pasta: 'barbearia', nome: 'Barbearia' } })
  pontes.painel.continuar = async () => { throw new Error('obra-na-nuvem') }
  await ex.batida(); await ex.ocioso()
  expect(respostas.map((r) => r.estado)).toEqual(['feito'])
})

// Achado em 26/11/2026 (Eduardo): obra criada no notebook aparece no celular com o id = nome da pasta. "Pausar" pelo celular
// caía em "não está neste notebook" e a obra continuava trabalhando, sem aviso.
test('pausar e continuar pelo celular uma obra criada no notebook (o id é a pasta)', async () => {
  const id = (n: number) => String(n).repeat(32)
  const { ex, respostas, pontes } = montar([[pedido({ id: id(5), tipo: 'pausar', obra_id: 'orcamento-de-obra' })], [pedido({ id: id(6), tipo: 'continuar', obra_id: 'orcamento-de-obra' })]])
  await pontes.obras.criarSubpasta('orcamento de obra')
  await ex.batida(); await ex.ocioso(); await ex.batida(); await ex.ocioso()
  expect(respostas.map((r) => r.estado)).toEqual(['feito', 'feito'])
  expect(pontes.painel.chamadas).toEqual(['pausar', 'continuar'])
})

test('o celular recebe o andamento logo que muda (a cada 30 s), sem reenviar o que não mudou', async () => {
  const { STATUS_MS } = await import('./celular-remoto')
  expect(STATUS_MS).toBeLessThanOrEqual(30_000)
  const { ex, status, pontes } = montar()
  await pontes.obras.criarSubpasta('barbearia')
  await ex.publicarStatus()
  await ex.publicarStatus()
  expect(status.length).toBe(1)
})

test('o andamento vai para o celular com 2 casas decimais (igual ao notebook)', async () => {
  const { ex, status, pontes } = montar()
  await pontes.obras.criarSubpasta('barbearia')
  const ler = pontes.painel.ler.bind(pontes.painel)
  pontes.painel.ler = async (pasta: string) => ({ ...(await ler(pasta)), pct: 2.7234 })
  await ex.publicarStatus()
  expect(status[0][0].percentual).toBe(2.72)
})

test('pedido de uma obra que este notebook não conhece: responde erro em palavras simples, sem travar a fila', async () => {
  const { ex, respostas } = montar([[pedido({ id: '1'.repeat(32), tipo: 'ajuste', obra_id: 'c9999999999999999', dados: { texto: 'x' } }), pedido({ id: '2'.repeat(32), tipo: 'pausar', obra_id: 'c9999999999999999' })]])
  await ex.batida(); await ex.ocioso()
  expect(respostas).toEqual([
    { id: '1'.repeat(32), estado: 'erro', mensagem: expect.stringContaining('não está neste notebook') },
    { id: '2'.repeat(32), estado: 'erro', mensagem: expect.stringContaining('não está neste notebook') },
  ])
})

test('o mesmo pedido entregue de novo (reentrega do servidor) não roda duas vezes', async () => {
  const p = obraNova()
  const { ex, respostas } = montar([[p], [p]])
  await ex.batida(); await ex.batida(); await ex.ocioso()
  expect(respostas).toHaveLength(1)
})

test('enquanto trabalha, o sinal avisa o celular do que está fazendo', async () => {
  const { ex, sinais } = montar([[obraNova()]])
  await ex.batida()
  await ex.batida()
  await ex.ocioso()
  await ex.batida()
  expect(sinais[0]).toBeNull()
  expect(sinais[1]).toBe('Desenhando as telas')
  expect(sinais[2]).toBeNull()
})

test('status das obras: publica um resumo de cada obra com PLAN (sem caminho nem código)', async () => {
  const { ex, status, memoria, pontes } = montar()
  const { pasta } = await pontes.obras.criarSubpasta('Agenda da Barbearia')
  memoria.gravar({ c0123456789abcdef: { pasta, nome: 'Navalha' } })
  await ex.publicarStatus()
  expect(status).toHaveLength(1)
  const o = status[0][0]
  expect(o).toMatchObject({ id: 'c0123456789abcdef', nome: 'Navalha', estado: expect.stringMatching(/construindo|pausada|aguardando_aprovacao|pronta/) })
  expect(o.percentual).toBeGreaterThanOrEqual(0)
  expect(JSON.stringify(o)).not.toMatch(/Users|\\\\|Obras/)
})

// Achado em 26/11/2026 (Eduardo): entre uma parte e outra, por um instante, ninguém está trabalhando, e o celular dizia "Parada"
// com "Continuar a obra" enquanto o notebook seguia sozinho. "Parada" é só quando a pessoa pausou.
test('ninguém trabalhando por um instante (o Atlas religa sozinho): o celular vê "construindo", não "parada"', async () => {
  const { ex, status, pontes } = montar()
  await pontes.obras.criarSubpasta('barbearia')
  pontes.painel.simular.semNinguem()
  await ex.publicarStatus()
  expect(status[0][0]).toMatchObject({ estado: 'construindo', ativa_agora: false })
  expect(status[0][0].ultima_noticia).toMatch(/religa sozinho/)
})

test('pausada pela pessoa: aí sim o celular vê "pausada"', async () => {
  const { ex, status, pontes } = montar()
  await pontes.obras.criarSubpasta('barbearia')
  await pontes.painel.pausar('barbearia')
  await ex.publicarStatus()
  expect(status[0][0].estado).toBe('pausada')
})

// M58: a foto do celular para a Ajuda: o notebook baixa a foto e entrega à Ajuda; o pedido responde "feito".
test('foto_ajuda: baixa a foto e entrega à Ajuda do notebook', async () => {
  const { ex, respostas, pontes } = montar([[pedido({ tipo: 'foto_ajuda', obra_id: 'ajuda', dados: { referencia: 'b'.repeat(32) } })]])
  const recebidas: string[] = []
  ;(pontes as { aoFotoAjuda?: (d: string) => void }).aoFotoAjuda = (d) => { recebidas.push(d) }
  await ex.batida()
  await ex.ocioso()
  await new Promise((r) => setTimeout(r, 20))
  expect(recebidas).toEqual([JPG])
  expect(respostas.at(-1)).toEqual(expect.objectContaining({ estado: 'feito' }))
})

// Testar a ideia pelo celular (Luiz, 28/11/2026).
describe('testar a ideia pelo celular', () => {
  async function comTeste(fila: PedidoRemoto[][]) {
    const m = montar(fila)
    const testar = criarTestarFixture()
    const testes: Array<{ obra: string; r: ResumoTesteCelular }> = []
    m.canal.teste = async (obra, r) => { testes.push({ obra, r: structuredClone(r) }) }
    const pasta = (await m.pontes.obras.criarSubpasta('Ponto')).pasta
    const ex = criarExecutorRemoto({ ...m.pontes, testar }, m.canal, m.memoria, { intervaloProgressoMs: 5 })
    return { ...m, ex, testar, testes, pasta }
  }

  test('testar: começa o teste na obra do computador com os mesmos agentes do último e publica o resumo', async () => {
    const t = await comTeste([])
    const ini = vi.spyOn(t.testar, 'iniciar')
    const ex = criarExecutorRemoto({ ...t.pontes, testar: t.testar }, { ...t.canal, sinal: (() => { let v = true; return async () => (v ? (v = false, [pedido({ tipo: 'testar', obra_id: t.pasta, dados: { quantidade: 250, mesmos: true } })]) : []) })() }, t.memoria)
    await ex.batida(); await ex.ocioso()
    expect(ini).toHaveBeenCalledWith(t.pasta, { quantidade: 250, mesmosDe: 1, versao: null })
    expect(t.respostas).toEqual([{ id: 'a'.repeat(32), estado: 'feito', mensagem: '' }])
    expect(t.testes.at(-1)!.obra).toBe(t.pasta)
    expect(t.testes.at(-1)!.r.testes.map((x) => x.n)).toEqual([2, 1])
  })

  test('testar com um teste já rodando (dois toques ou reentrega): não começa outro', async () => {
    const t = await comTeste([])
    await t.testar.iniciar(t.pasta, { quantidade: 100 })
    const ini = vi.spyOn(t.testar, 'iniciar')
    const ex = criarExecutorRemoto({ ...t.pontes, testar: t.testar }, { ...t.canal, sinal: async () => [pedido({ tipo: 'testar', obra_id: t.pasta, dados: { quantidade: 500, mesmos: false } })] }, t.memoria)
    await ex.batida(); await ex.ocioso()
    expect(ini).not.toHaveBeenCalled()
  })

  test('entrevistar: pergunta ao agente, publica a resposta e deixa a batida rápida por uns minutos', async () => {
    const t = await comTeste([])
    const ex = criarExecutorRemoto({ ...t.pontes, testar: t.testar }, { ...t.canal, sinal: (() => { let v = true; return async () => (v ? (v = false, [pedido({ tipo: 'entrevistar', obra_id: t.pasta, dados: { teste: 1, agente: 'a3', pergunta: 'Por que não usaria?' } })]) : []) })() }, t.memoria)
    expect(ex.rapido()).toBe(false)
    await ex.batida(); await ex.ocioso()
    expect(ex.rapido()).toBe(true)
    const ultimo = t.testes.at(-1)!.r
    expect(ultimo.entrevistas['1'].a3.map((m) => m.de)).toEqual(['voce', 'agente'])
    expect(ultimo.cenas['1'].agentes.some((a) => a.id === 'a3')).toBe(true) // quem foi entrevistado sempre vai na amostra
  })

  test('sem o teste neste notebook: responde com frase de leigo', async () => {
    const m = montar([[pedido({ tipo: 'testar', obra_id: 'ponto', dados: { quantidade: 100 } })]])
    await m.ex.batida(); await m.ex.ocioso()
    expect(m.respostas[0]).toEqual({ id: 'a'.repeat(32), estado: 'erro', mensagem: 'Este notebook ainda não tem o teste da ideia. Atualize o Atlas no computador.' })
  })

  test('ideias do teste numa obra do computador: só cria a versão nova do protótipo e responde com ela', async () => {
    const t = await comTeste([])
    await t.pontes.prototipo.desenhar(t.pasta, 'Ponto', null, 'relato')
    const ex = criarExecutorRemoto({ ...t.pontes, testar: t.testar }, { ...t.canal, sinal: (() => { let v = true; return async () => (v ? (v = false, [pedido({ tipo: 'ajuste', obra_id: t.pasta, dados: { texto: '- Bater ponto sem internet' } })]) : []) })() }, t.memoria)
    await ex.batida(); await ex.ocioso()
    expect(t.respostas.at(-1)).toEqual({ id: 'a'.repeat(32), estado: 'feito', mensagem: 'versao:2' })
    expect(t.projetos).toEqual([]) // obra do computador não vira "projeto" no celular
  })

  test('publicarTestes: sobe só as obras com teste e não repete o que não mudou', async () => {
    const t = await comTeste([])
    await t.ex.publicarTestes()
    await t.ex.publicarTestes()
    expect(t.testes.map((x) => x.obra)).toEqual([t.pasta])
  })
})

test('entrevista que falha no notebook (cota do Claude): o celular recebe o código para explicar do mesmo jeito do computador', async () => {
  const m = montar([[pedido({ tipo: 'entrevistar', obra_id: 'ponto', dados: { teste: 1, agente: 'a3', pergunta: 'oi' } })]])
  const testar = { ...criarTestarFixture(), entrevistar: async () => { throw new Error('claude-cota') } }
  await m.pontes.obras.criarSubpasta('ponto')
  const ex = criarExecutorRemoto({ ...m.pontes, testar }, m.canal, m.memoria)
  await ex.batida(); await ex.ocioso()
  expect(m.respostas[0]).toEqual({ id: 'a'.repeat(32), estado: 'erro', mensagem: 'codigo:claude-cota' })
})

// Destravar pelo celular (Luiz, 28/11/2026: o Rafael viu "A obra parou… Abra o Atlas no notebook" e não conseguia seguir).
describe('destravar a obra pelo celular', () => {
  async function travada(fila: PedidoRemoto[][] = []) {
    const m = montar(fila)
    const momentos: Array<{ obra: string; m: MomentoCelular }> = []
    m.canal.momento = async (obra, x) => { momentos.push({ obra, m: structuredClone(x) }) }
    const ajuda = criarAjudaFixture()
    const ex = criarExecutorRemoto({ ...m.pontes, ajuda }, m.canal, m.memoria)
    const pasta = (await m.pontes.obras.criarSubpasta('barbearia')).pasta
    return { ...m, ex, momentos, ajuda, pasta }
  }

  test('obra com defeito: o celular recebe o motivo de verdade e os botões do painel, e a notícia não manda abrir o notebook', async () => {
    const t = await travada()
    t.pontes.painel.simular.vigia({ situacao: 'precisa-voce', tentativa: 3, de: 3, motivo: 'Os testes da etapa 10 falharam.' })
    await t.ex.publicarStatus()
    const m = t.momentos.at(-1)!
    expect(m.obra).toBe(t.pasta)
    expect(m.m).toEqual(expect.objectContaining({ nivel: 'defeito', texto: expect.stringContaining('Os testes da etapa 10 falharam.'), acoes: ['ajuda', 'tentar', 'diario'], ajuda: [] }))
    expect(t.status.at(-1)![0].ultima_noticia).not.toMatch(/Abra o Atlas no notebook/)
  })

  test('"Pode seguir" e a opção escolhida chegam ao painel do notebook', async () => {
    const t = await travada([[pedido({ id: '1'.repeat(32), tipo: 'aprovar_etapa', obra_id: 'barbearia' }), pedido({ id: '2'.repeat(32), tipo: 'decidir', obra_id: 'barbearia', dados: { opcao: 'Login com Google' } })]])
    await t.ex.batida(); await t.ex.ocioso()
    expect(t.pontes.painel.chamadas).toEqual(['aprovarEtapa', 'decidir:Login com Google'])
    expect(t.respostas.map((r) => r.estado)).toEqual(['feito', 'feito'])
  })

  test('Ajuda pelo celular: a mensagem vai para a mesma Ajuda do computador, com o motivo da parada, e a resposta volta no momento', async () => {
    const t = await travada()
    t.pontes.painel.simular.vigia({ situacao: 'precisa-voce', tentativa: 3, de: 3, motivo: 'Os testes da etapa 10 falharam.' })
    await t.ex.publicarStatus()
    const conversar = vi.spyOn(t.ajuda, 'conversar')
    const ex = criarExecutorRemoto({ ...t.pontes, ajuda: t.ajuda }, { ...t.canal, sinal: (() => { let v = true; return async () => (v ? (v = false, [pedido({ tipo: 'ajuda', obra_id: 'barbearia', dados: { mensagem: 'Por que parou?' } })]) : []) })() }, t.memoria)
    await ex.publicarStatus()
    await ex.batida(); await ex.ocioso()
    expect(conversar).toHaveBeenCalledWith(expect.objectContaining({ pasta: t.pasta, erro: expect.objectContaining({ detalhe: expect.stringContaining('Os testes da etapa 10 falharam.') }) }), [], 'Por que parou?')
    expect(t.momentos.at(-1)!.m.ajuda.map((x) => x.de)).toEqual(['cliente', 'atlas'])
  })
})

// Luiz (01/12/2026): o que a Ajuda não resolve conversando, o Atlas corrige na obra; pelo celular também ("Pode corrigir").
test('Ajuda pelo celular: resposta com correção marca "pode corrigir"; o OK do celular começa a correção na obra', async () => {
  const id = (n: number) => String(n).repeat(32)
  const m = montar([[pedido({ id: id(1), tipo: 'ajuda', obra_id: 'barbearia', dados: { mensagem: 'as fotos não aparecem' } })], [pedido({ id: id(2), tipo: 'ajuda', obra_id: 'barbearia', dados: { acao: 'corrigir' } })]])
  const momentos: MomentoCelular[] = []
  m.canal.momento = async (_o, x) => { momentos.push(structuredClone(x)) }
  const ajuda = { ...criarAjudaFixture(), conversar: async () => ({ texto: 'Achei a causa: o proxy recusa o endereço das fotos.', corrigir: 'Aceitar o outro endereço no proxy.' }) }
  const posobra = criarPosObraFixture()
  const executar = vi.spyOn(posobra, 'executar')
  const ex = criarExecutorRemoto({ ...m.pontes, ajuda, posobra, licenca: criarLicencaFixture() }, m.canal, m.memoria)
  await m.pontes.obras.criarSubpasta('barbearia')
  await ex.batida(); await ex.ocioso()
  expect(momentos.at(-1)!.ajuda.at(-1)).toMatchObject({ de: 'atlas', corrigir: true })
  await ex.batida(); await ex.ocioso()
  expect(executar.mock.calls[0][2]).toMatchObject({ correcao: true })
  expect(executar.mock.calls[0][1].texto).toContain('Aceitar o outro endereço no proxy.')
  const ultima = momentos.at(-1)!.ajuda.at(-1)!
  expect(ultima.texto).toMatch(/já está corrigindo/)
  expect(ultima.corrigir).toBeUndefined()
  expect(m.respostas.map((r) => r.estado)).toEqual(['feito', 'feito'])
})

// Força total pelo celular (Luiz, 02/01/2027): o Claude abre no telefone; o computador pausa a obra e, na volta, confere o que mudou.
test('Força total pelo celular: abriu pausa a obra, voltou com mudança manda conferir, voltou sem mudança só devolve', async () => {
  const id = (n: number) => String(n).repeat(32)
  const ped = (n: number, acao: string) => [pedido({ id: id(n), tipo: 'ajuda', obra_id: 'barbearia', dados: { acao } })]
  for (const mudou of [true, false]) {
    const m = montar([ped(1, 'forca_abriu'), ped(2, 'forca_voltou')])
    const momentos: MomentoCelular[] = []
    m.canal.momento = async (_o, x) => { momentos.push(structuredClone(x)) }
    const forca = criarForcaFixture({ fase: 'construcao', repo: 'ana/ponto' })
    const abrir = vi.spyOn(forca, 'abrir'); vi.spyOn(forca, 'voltou').mockResolvedValue({ mudou, commit: null, ramos: [] })
    const posobra = criarPosObraFixture(); const executar = vi.spyOn(posobra, 'executar')
    const ex = criarExecutorRemoto({ ...m.pontes, ajuda: criarAjudaFixture(), forca, posobra, licenca: criarLicencaFixture() }, m.canal, m.memoria)
    await m.pontes.obras.criarSubpasta('barbearia')
    await ex.batida(); await ex.ocioso()
    expect(abrir).toHaveBeenCalledWith('barbearia', { onde: 'celular' })
    expect(momentos.at(-1)!.forca).toMatchObject({ repo: 'ana/ponto', fase: 'construcao' })
    await ex.batida(); await ex.ocioso()
    expect(m.respostas.map((r) => r.estado)).toEqual(['feito', 'feito'])
    expect(executar).toHaveBeenCalledTimes(mudou ? 1 : 0)
    if (mudou) expect(executar.mock.calls[0][1].texto).toContain('NÃO refaça do zero')
    expect(momentos.at(-1)!.ajuda.at(-1)!.texto).toMatch(mudou ? /está conferindo tudo/ : /Não vi nenhuma mudança/)
  }
})

test('Ajuda pelo celular: obra ainda no protótipo (sem plano), não oferece "Pode corrigir"', async () => {
  const m = montar([[pedido({ id: '1'.repeat(32), tipo: 'ajuda', obra_id: 'barbearia', dados: { mensagem: 'não aparece' } })]])
  const momentos: MomentoCelular[] = []
  m.canal.momento = async (_o, x) => { momentos.push(structuredClone(x)) }
  const ajuda = { ...criarAjudaFixture(), conversar: async () => ({ texto: 'Achei.', corrigir: 'Trocar x.', depois: 'Ainda não mudou nada: toque em "Pode corrigir" para o Atlas começar.' }) }
  const ler = m.pontes.painel.ler.bind(m.pontes.painel)
  m.pontes.painel.ler = async (pasta: string) => ({ ...(await ler(pasta)), tarefas: 0 })
  const ex = criarExecutorRemoto({ ...m.pontes, ajuda, posobra: criarPosObraFixture(), licenca: criarLicencaFixture() }, m.canal, m.memoria)
  await m.pontes.obras.criarSubpasta('barbearia')
  await ex.batida(); await ex.ocioso()
  expect(momentos.at(-1)!.ajuda.at(-1)!.corrigir).toBeUndefined()
  expect(momentos.at(-1)!.ajuda.at(-1)!.texto).toBe('Achei.') // sem o botão, o texto não manda tocar nele
})

describe('tudo pelo celular (contas, ocorrência, trava, no ar, mudança, teste, repetir)', () => {
  async function completo(fila: PedidoRemoto[][] = [], { lista = false } = {}) {
    const m = montar(fila)
    const momentos: Array<{ obra: string; m: MomentoCelular }> = []
    const notebooks: NotebookCelular[] = []
    m.canal.momento = async (obra, x) => { momentos.push({ obra, m: structuredClone(x) }) }
    m.canal.notebook = async (n) => { notebooks.push(structuredClone(n)) }
    const contas = criarLigarContasFixture()
    const aposLigar = vi.fn(async () => ({ servicos: ['github'], continuou: true }))
    const ocorrencias = criarOcorrenciasFixture()
    const travas = criarTravasFixture()
    const noAr = criarNoArFixture({ passoMs: 1 })
    const posobra = criarPosObraFixture()
    // Os testes antigos são do caminho "o Atlas explica e você dá o OK"; a lista de pedidos (10/12/2026) tem os seus.
    if (!lista) for (const k of ['listaPedidos', 'adicionarPedido', 'verPedido', 'aprovarPedido', 'ajustarPedido', 'tirarPedido', 'implementarAprovados']) delete (posobra as unknown as Record<string, unknown>)[k]
    const licenca = criarLicencaFixture()
    const tampa = { ajustada: vi.fn(async () => false), ajustar: vi.fn(async () => ({ ok: true as const })) }
    const par = await criarChaveDoNotebook()
    const ex = criarExecutorRemoto({ ...m.pontes, testar: criarTestarFixture(), contas: { ...contas, aposLigar }, ocorrencias, travas, noAr, posobra, licenca, tampa, chave: async () => par }, m.canal, m.memoria)
    const pasta = (await m.pontes.obras.criarSubpasta('barbearia')).pasta
    return { ...m, ex, momentos, notebooks, contas, aposLigar, ocorrencias, travas, noAr, posobra, licenca, tampa, par, pasta }
  }
  const ped = (n: number, tipo: PedidoRemoto['tipo'], dados: Record<string, unknown> = {}, obra_id = 'barbearia') => pedido({ id: String(n).repeat(32), tipo, obra_id, dados, criado_em: new Date().toISOString() })

  // Luiz, 11/12/2026 09h26: a obra andando no celular. O notebook manda a equipe de agora, o último sinal, os andares e o que falta.
  test('o momento da obra leva o "ao vivo": equipe, sinal, andares com as tarefas e quanto falta', async () => {
    const t = await completo()
    const e = await t.pontes.painel.ler(t.pasta)
    t.pontes.painel.ler = async () => ({ ...e, agora: [{ sigla: 'PE', quem: 'Pedreiro', oque: 'Escrevendo a tela de entrada', tom: 'ativo' }], sinal: '2026-12-11T12:00:06Z', restante: '≈ 6 h' })
    await t.ex.publicarStatus(true)
    const viva = t.momentos.filter((x) => x.obra === t.pasta).at(-1)!.m.viva!
    expect(viva.equipe).toEqual([{ sigla: 'PE', quem: 'Pedreiro', oque: 'Escrevendo a tela de entrada', tom: 'ativo' }])
    expect(viva.sinal).toBe('2026-12-11T12:00:06Z')
    expect(viva.restante).toBe('≈ 6 h')
    expect(viva.etapas.length).toBe(e.etapas.length)
    expect(viva.etapas[0]).toEqual({ n: e.etapas[0].n, nome: e.etapas[0].nome, feitas: e.etapas[0].feitas, total: e.etapas[0].total })
  })

  // Luiz, 11/12/2026 13h56: a atividade ao vivo. Sem ninguém olhando, manda de vez em quando (para saber se alguém abriu);
  // com o celular olhando, manda a cada mudança.
  test('atividade ao vivo: só manda o que mudou; com o celular olhando, manda a cada mudança; sem ninguém, a cada 10 s no máximo', async () => {
    const t = await completo()
    let linhas: Array<{ t: string; ic: string; txt: string; arq?: string }> = [{ t: '2026-12-11T16:40:01.000Z', ic: 'escrever', txt: 'Escrevendo o código', arq: 'src/a.ts' }]
    t.pontes.painel.atividade = async () => linhas
    const enviados: unknown[] = []
    let olhando = false
    t.canal.atividade = async (id: string, l: unknown) => { enviados.push([id, l]); return { assistindo: olhando } }
    let agora = 0
    await t.ex.publicarAtividade(() => agora)
    expect(enviados).toEqual([[t.pasta, linhas]])
    await t.ex.publicarAtividade(() => agora) // nada mudou
    linhas = [...linhas, { t: '2026-12-11T16:40:04.000Z', ic: 'testar', txt: 'Testando o que foi feito' }]
    agora = 3_000; await t.ex.publicarAtividade(() => agora) // mudou, mas sem ninguém olhando: espera 10 s
    expect(enviados).toHaveLength(1)
    olhando = true
    agora = 10_000; await t.ex.publicarAtividade(() => agora)
    expect(enviados).toHaveLength(2)
    linhas = [...linhas, { t: '2026-12-11T16:40:12.000Z', ic: 'guardar', txt: 'Guardando o que foi feito' }]
    agora = 12_000; await t.ex.publicarAtividade(() => agora) // olhando: manda já
    expect(enviados).toHaveLength(3)
    // Obra sem ninguém trabalhando (sem linhas): não manda nada.
    t.pontes.painel.atividade = async () => []
    agora = 60_000; await t.ex.publicarAtividade(() => agora)
    expect(enviados).toHaveLength(3)
  })

  test('o notebook publica as contas e a chave pública; ligar o GitHub pelo celular mostra o código e, confirmado, a obra continua', async () => {
    const t = await completo([[ped(1, 'ligar_conta', { conta: 'github' })], []])
    await t.ex.publicarStatus()
    expect(t.notebooks.at(-1)).toEqual(expect.objectContaining({ contas: expect.objectContaining({ github: { ligado: false, usuario: null } }), login: null, chave: t.par.publica }))
    await t.ex.batida(); await t.ex.ocioso()
    expect(t.notebooks.at(-1)!.login).toEqual({ conta: 'github', codigo: '4F2A-9C1B' })
    t.contas.confirmar('github')
    await t.ex.batida()
    expect(t.notebooks.at(-1)!.login).toBeNull()
    expect(t.notebooks.at(-1)!.contas!.github.ligado).toBe(true)
    expect(t.aposLigar).toHaveBeenCalledWith(t.pasta)
  })

  test('chave do Supabase chega cifrada: o notebook abre e guarda; cifrada para outro par (Atlas reaberto), pede para mandar de novo', async () => {
    const t = await completo()
    const certa = await cifrarParaNotebook(t.par.publica, 'sbp_' + 'b'.repeat(40))
    const errada = await cifrarParaNotebook((await criarChaveDoNotebook()).publica, 'sbp_' + 'c'.repeat(40))
    const fila = [[ped(1, 'chave_conta', { conta: 'supabase', cifra: errada })], [ped(2, 'chave_conta', { conta: 'supabase', cifra: certa })]]
    const ex = criarExecutorRemoto({ ...t.pontes, contas: { ...t.contas, aposLigar: t.aposLigar }, chave: async () => t.par }, { ...t.canal, sinal: async () => fila.shift() ?? [] }, t.memoria)
    await ex.batida(); await ex.ocioso()
    expect(t.respostas.at(-1)).toEqual(expect.objectContaining({ estado: 'erro', mensagem: expect.stringMatching(/Mande de novo/) }))
    expect((await t.contas.situacao()).supabase.ligado).toBe(false)
    await ex.batida(); await ex.ocioso()
    expect(t.respostas.at(-1)!.estado).toBe('feito')
    expect((await t.contas.situacao()).supabase.ligado).toBe(true)
    expect(t.aposLigar).toHaveBeenCalledWith(t.pasta)
  })

  // Luiz (03/12/2026): Supabase sem criar chave, também pelo celular: o notebook manda o endereço de entrada, a pessoa entra no
  // site pelo próprio celular e digita o código curto; o notebook confere e guarda a chave.
  test('Supabase pelo celular sem chave: "entrar" publica o endereço; código errado vira frase de leigo; código certo liga', async () => {
    const t = await completo()
    const URL_ENTRAR = 'https://supabase.com/dashboard/cli/login?session_id=11111111-2222-4333-8444-555555555555&token_name=atlas_x_1&public_key=04ab'
    const contas = { ...t.contas, aposLigar: t.aposLigar, supabaseEndereco: async () => URL_ENTRAR, supabaseCodigo: async (c: string) => (c === 'ab12cd34' ? (await t.contas.chaveSupabase('sbp_' + 'a'.repeat(40)), { ok: true as const }) : { ok: false as const, motivo: 'codigo' as const }) }
    const fila = [[ped(1, 'chave_conta', { conta: 'supabase', etapa: 'entrar' })], [ped(2, 'chave_conta', { conta: 'supabase', etapa: 'codigo', codigo: 'errado00' })], [ped(3, 'chave_conta', { conta: 'supabase', etapa: 'codigo', codigo: 'ab12cd34' })]]
    const ex = criarExecutorRemoto({ ...t.pontes, contas }, { ...t.canal, sinal: async () => fila.shift() ?? [] }, t.memoria)
    await ex.batida(); await ex.ocioso()
    expect(t.respostas.at(-1)!.estado).toBe('feito')
    expect(t.notebooks.at(-1)!.supabase).toEqual({ url: URL_ENTRAR })
    await ex.batida(); await ex.ocioso()
    expect(t.respostas.at(-1)).toEqual(expect.objectContaining({ estado: 'erro', mensagem: expect.stringMatching(/não reconheceu esse código/) }))
    await ex.batida(); await ex.ocioso()
    expect(t.respostas.at(-1)!.estado).toBe('feito')
    expect((await t.contas.situacao()).supabase.ligado).toBe(true)
    await ex.publicarNotebook(true)
    expect(t.notebooks.at(-1)!.supabase).toBeUndefined()
  })

  // Auditoria "afirma sem conferir" (Luiz, 03/12/2026): o envio do momento falhava calado (foi assim que o celular do Eduardo
  // ficou dias só com "Tentar de novo" e ninguém soube). Três recusas seguidas viram um caso no painel do Luiz, uma vez só.
  test('o servidor recusa o momento 3 vezes seguidas: o caso vai para o painel do admin, com o motivo, uma vez só', async () => {
    const t = await completo()
    const enviadas: Array<{ obra_id: string; tipo: string; texto: string }> = []
    t.canal.momento = async () => { throw new Error('servidor-400') }
    t.canal.travas = async (e) => { enviadas.push(...e) }
    for (let i = 0; i < 5; i++) await t.ex.publicarStatus(true)
    const casos = enviadas.filter((x) => /celular não recebeu/i.test(x.texto))
    expect(casos).toHaveLength(1)
    expect(casos[0]).toMatchObject({ obra_id: 'barbearia', tipo: 'defeito' })
    expect(casos[0].texto).toMatch(/servidor-400/)
  })

  test('Fly.io pelo celular (29/11/2026): a chave chega cifrada e liga; o notebook conta ao celular que a obra pediu o Fly.io até ligar', async () => {
    localStorage.setItem('atlas.contas.pedidas', JSON.stringify(['fly']))
    const t = await completo()
    await t.ex.publicarNotebook(true)
    expect(t.notebooks.at(-1)!.pedidas).toEqual(['fly'])
    const certa = await cifrarParaNotebook(t.par.publica, 'FlyV1 fm2_' + 'a'.repeat(60))
    const fila = [[ped(1, 'chave_conta', { conta: 'fly', cifra: certa })]]
    const ex = criarExecutorRemoto({ ...t.pontes, contas: { ...t.contas, aposLigar: t.aposLigar }, chave: async () => t.par }, { ...t.canal, sinal: async () => fila.shift() ?? [] }, t.memoria)
    await ex.batida(); await ex.ocioso()
    expect(t.respostas.at(-1)!.estado).toBe('feito')
    expect((await t.contas.situacao()).fly?.ligado).toBe(true)
    expect(t.notebooks.at(-1)!.pedidas).toEqual([])
    localStorage.clear()
  })

  // Igor (26/12/2026 11h58): ligar o GitHub pelo celular com o computador desligado.
  test('GitHub por chave: mandada com o computador desligado, abre depois de o Atlas fechar e abrir (a fechadura mora no cofre)', async () => {
    const m = new Map<string, string>()
    const cofre = { ler: async (c: string) => m.get(c) ?? null, guardar: async (c: string, v: string) => { m.set(c, v) } }
    const antes = await chaveDoCofre(cofre)
    expect(antes.fixa).toBe(true)
    const cifra = await cifrarParaNotebook(antes.publica, 'ghp_' + 'a'.repeat(36))
    const t = await completo()
    const fila = [[ped(1, 'chave_conta', { conta: 'github', cifra })]]
    const notebooks: NotebookCelular[] = []
    const ex = criarExecutorRemoto({ ...t.pontes, contas: { ...t.contas, aposLigar: t.aposLigar }, chave: () => chaveDoCofre(cofre) }, { ...t.canal, notebook: async (n) => { notebooks.push(n) }, sinal: async () => fila.shift() ?? [] }, t.memoria)
    await ex.batida(); await ex.ocioso()
    expect(t.respostas.at(-1)!.estado).toBe('feito')
    expect((await t.contas.situacao()).github.ligado).toBe(true)
    expect(notebooks.at(-1)).toEqual(expect.objectContaining({ githubChave: true, fechaduraFixa: true }))
    expect(JSON.stringify(notebooks)).not.toContain('"d"')
  })
  test('cofre indisponível: fechadura só da memória, sem prometer que dá com o computador desligado', async () => {
    const par = await chaveDoCofre({ ler: async () => { throw new Error('cofre-indisponivel') }, guardar: async () => {} })
    expect(par.fixa).toBeUndefined()
    expect(await par.abrir(await cifrarParaNotebook(par.publica, 'oi'))).toBe('oi')
  })
  test('pedido velho de "Ligar o GitHub" (o computador estava desligado) não começa login nenhum', async () => {
    const t = await completo([[pedido({ id: '9'.repeat(32), tipo: 'ligar_conta', obra_id: '_notebook', dados: { conta: 'github' }, criado_em: new Date(Date.now() - 3600_000).toISOString() })], []])
    const ligar = vi.spyOn(t.contas, 'ligar')
    const ex = criarExecutorRemoto({ ...t.pontes, contas: t.contas, chave: async () => t.par }, t.canal, t.memoria)
    await ex.batida(); await ex.ocioso()
    expect(ligar).not.toHaveBeenCalled()
    expect(t.respostas.at(-1)).toEqual(expect.objectContaining({ estado: 'erro', mensagem: expect.stringMatching(/ficou velho/) }))
  })

  test('Vercel por chave (Luiz, 11/12/2026): a chave colada no celular vai cifrada e liga a Vercel no notebook', async () => {
    const t = await completo()
    const certa = await cifrarParaNotebook(t.par.publica, 'a'.repeat(24))
    const errada = await cifrarParaNotebook(t.par.publica, 'curta')
    const fila = [[ped(1, 'chave_conta', { conta: 'vercel', cifra: errada })], [ped(2, 'chave_conta', { conta: 'vercel', cifra: certa })]]
    const ex = criarExecutorRemoto({ ...t.pontes, contas: { ...t.contas, aposLigar: t.aposLigar }, chave: async () => t.par }, { ...t.canal, sinal: async () => fila.shift() ?? [] }, t.memoria)
    await ex.batida(); await ex.ocioso()
    expect(t.respostas.at(-1)).toEqual(expect.objectContaining({ estado: 'erro', mensagem: expect.stringMatching(/não parece a chave da Vercel/) }))
    await ex.batida(); await ex.ocioso()
    expect(t.respostas.at(-1)!.estado).toBe('feito')
    expect((await t.contas.situacao()).hosp.ligado).toBe(true)
  })

  // Luiz, 11/12/2026 20h24: quem já usa a nuvem libera o colocar no ar também pelo celular (Liberar / Agora não).
  test('colocar no ar pela nuvem: o notebook avisa o celular que falta responder; "Liberar" pelo celular libera', async () => {
    const t = await completo()
    const { criarNuvemFixture } = await import('./ponte-nuvem')
    const nuvem = criarNuvemFixture({ escolha: 'nuvem', ligada: true, claudeAutorizado: true })
    const fila = [[ped(1, 'chave_conta', { conta: 'noar', sim: true })]]
    const ex = criarExecutorRemoto({ ...t.pontes, nuvem }, { ...t.canal, sinal: async () => fila.shift() ?? [] }, t.memoria)
    await ex.publicarNotebook(true)
    expect(t.notebooks.at(-1)!.noarPergunta).toBe(true)
    await ex.batida(); await ex.ocioso()
    expect(t.respostas.at(-1)!.estado).toBe('feito')
    expect((await nuvem.config()).noar).toBe(true)
    await ex.publicarNotebook(true)
    expect(t.notebooks.at(-1)!.noarPergunta).toBeUndefined()
  })

  test('ocorrência: o celular vê o passo a passo e resolve com a chave cifrada; "Fazer depois" adia', async () => {
    const t = await completo()
    t.ocorrencias.simular.abrir(OCORRENCIA_EXEMPLO)
    t.pontes.painel.simular.pararPor('voce')
    await t.ex.publicarStatus()
    expect(t.momentos.at(-1)!.m.ocorrencia).toEqual(expect.objectContaining({ id: OCORRENCIA_EXEMPLO.id, titulo: OCORRENCIA_EXEMPLO.titulo, passos: expect.arrayContaining([expect.objectContaining({ titulo: 'Abra o Meta Business' })]) }))
    const cifra = await cifrarParaNotebook(t.par.publica, 'EAAchave')
    const ex = criarExecutorRemoto({ ...t.pontes, ocorrencias: t.ocorrencias, chave: async () => t.par }, { ...t.canal, sinal: (() => { let v = true; return async () => (v ? (v = false, [ped(1, 'ocorrencia', { id: OCORRENCIA_EXEMPLO.id, acao: 'resolver', cifra })]) : []) })() }, t.memoria)
    await ex.batida(); await ex.ocioso()
    expect(t.ocorrencias.chamadas).toContain('resolver')
    expect(t.ocorrencias.segredosEntregues).toBe(1)
  })

  // Pendência (Luiz, 04/12/2026): planilha e PDF pelo celular numa parada. O arquivo chega trancado e só o notebook abre.
  test('ocorrência com arquivo pelo celular: o notebook baixa, destranca, guarda na pasta da obra e a obra continua sabendo o nome', async () => {
    const t = await completo()
    t.ocorrencias.simular.abrir(OCORRENCIA_EXEMPLO)
    const conteudo = new TextEncoder().encode('nome;preco\ncorte;40\n')
    const cifra = await cifrarBytesParaNotebook(t.par.publica, conteudo)
    const guardados: Array<[string, string, string]> = []
    const resolvidos: Array<string[] | undefined> = []
    const baixados: string[] = []
    const ex = criarExecutorRemoto({
      ...t.pontes, chave: async () => t.par,
      arquivos: { ...t.pontes.arquivos, guardarDocumento: async (pasta, nome, b64) => { guardados.push([pasta, nome, b64]); return { nome: 'tabela-der-mg.csv', caminho: 'x' } } },
      ocorrencias: { ...t.ocorrencias, resolver: async (pp, id, seg, arqs) => { resolvidos.push(arqs); return t.ocorrencias.resolver(pp, id, seg, arqs) } },
    }, { ...t.canal, arquivo: async (id) => { baixados.push(id); return cifra }, sinal: (() => { let v = true; return async () => (v ? (v = false, [ped(1, 'ocorrencia', { id: OCORRENCIA_EXEMPLO.id, acao: 'resolver', arquivos: [{ ref: 'd'.repeat(32), nome: 'Tabela DER-MG.csv' }] })]) : []) })() }, t.memoria)
    await ex.batida(); await ex.ocioso()
    expect(baixados).toEqual(['d'.repeat(32)])
    expect(guardados).toEqual([[t.pasta, 'Tabela DER-MG.csv', btoa('nome;preco\ncorte;40\n')]])
    expect(resolvidos).toEqual([['tabela-der-mg.csv']])
    expect(t.respostas.at(-1)).toEqual(expect.objectContaining({ estado: 'feito' }))
  })

  test('ocorrência com arquivo que o notebook não consegue abrir (Atlas reaberto): não resolve a parada e pede para mandar de novo', async () => {
    const t = await completo()
    t.ocorrencias.simular.abrir(OCORRENCIA_EXEMPLO)
    const outro = await criarChaveDoNotebook()
    const cifra = await cifrarBytesParaNotebook(outro.publica, new Uint8Array([1, 2, 3]))
    const ex = criarExecutorRemoto({ ...t.pontes, chave: async () => t.par, ocorrencias: t.ocorrencias, arquivos: { ...t.pontes.arquivos, guardarDocumento: async () => ({ nome: 'x.pdf', caminho: 'x' }) } },
      { ...t.canal, arquivo: async () => cifra, sinal: (() => { let v = true; return async () => (v ? (v = false, [ped(1, 'ocorrencia', { id: OCORRENCIA_EXEMPLO.id, acao: 'resolver', arquivos: [{ ref: 'd'.repeat(32), nome: 'a.pdf' }] })]) : []) })() }, t.memoria)
    await ex.batida(); await ex.ocioso()
    expect(t.ocorrencias.chamadas).not.toContain('resolver')
    expect(t.respostas.at(-1)).toEqual(expect.objectContaining({ estado: 'erro', mensagem: expect.stringMatching(/Mande o arquivo de novo/) }))
  })

  test('trava do GitHub: o celular recebe a trava e "deixar público" chega ao notebook', async () => {
    const t = await completo([[ped(1, 'trava', { id: 9, acao: 'publico' })]])
    const ler = t.pontes.painel.ler.bind(t.pontes.painel)
    t.pontes.painel.ler = async (p: string) => ({ ...(await ler(p)), trava: { id: 9, tipo: 'github-minutos', servico: 'GitHub', liberaEm: null } })
    const ex = criarExecutorRemoto({ ...t.pontes, travas: t.travas }, { ...t.canal, momento: t.canal.momento, sinal: (() => { let v = true; return async () => (v ? (v = false, [ped(1, 'trava', { id: 9, acao: 'publico' })]) : []) })() }, t.memoria)
    await ex.publicarStatus()
    expect(t.momentos.at(-1)!.m.trava).toEqual(expect.objectContaining({ tipo: 'github-minutos' }))
    await ex.batida(); await ex.ocioso()
    expect(t.travas.publicas).toEqual([t.pasta])
  })

  // Luiz, 11/12/2026 18h26: "precisamos instruir o usuário com login e senha para o primeiro acesso".
  test('obra no ar: o celular recebe o login do dono e se a senha já foi criada (nunca a senha)', async () => {
    const t = await completo([])
    t.pontes.painel.simular.concluirObra()
    const est = await t.noAr.estado(t.pasta)
    vi.spyOn(t.noAr, 'estado').mockResolvedValue({ ...est, fase: 'noar', nome: 'barbearia', endereco: 'https://barbearia.vercel.app', acesso: { email: 'ze@barbearia.com', novo: true, senha: false } })
    await t.ex.publicarStatus()
    expect(t.momentos.at(-1)!.m.noar).toEqual(expect.objectContaining({ fase: 'noar', acesso: { email: 'ze@barbearia.com', senha: false } }))
  })

  test('obra pronta: o celular recebe o nome sugerido e coloca no ar; nome ocupado vira frase de leigo', async () => {
    const t = await completo([[ped(1, 'publicar', { acao: 'colocar', nome: 'barbearia-do-ze' })]])
    t.pontes.painel.simular.concluirObra()
    await t.ex.publicarStatus()
    expect(t.momentos.at(-1)!.m.noar).toEqual(expect.objectContaining({ fase: 'parado', endereco: null }))
    const iniciar = vi.spyOn(t.noAr, 'iniciar')
    await t.ex.batida(); await t.ex.ocioso()
    expect(iniciar).toHaveBeenCalledWith(t.pasta, 'barbearia-do-ze')
    expect(t.respostas.at(-1)!.estado).toBe('feito')
    iniciar.mockRejectedValueOnce(new Error('nome-ocupado'))
    const ex = criarExecutorRemoto({ ...t.pontes, noAr: t.noAr }, { ...t.canal, sinal: (() => { let v = true; return async () => (v ? (v = false, [ped(2, 'publicar', { acao: 'colocar', nome: 'ocupado' })]) : []) })() }, t.memoria)
    await ex.batida(); await ex.ocioso()
    expect(t.respostas.at(-1)).toEqual(expect.objectContaining({ estado: 'erro', mensagem: 'Esse endereço já é de outra pessoa. Escolha outro nome.' }))
  })

  test('mudança depois de pronta: entender mostra o plano no celular; "Pode fazer" executa com a licença conferida', async () => {
    const t = await completo([[ped(1, 'mudanca', { etapa: 'entender', texto: 'Bloquear a agenda nos feriados' })], [ped(2, 'mudanca', { etapa: 'fazer' })]])
    t.pontes.painel.simular.concluirObra()
    await t.ex.batida(); await t.ex.ocioso()
    expect(t.momentos.at(-1)!.m.mudanca!.plano).toEqual(expect.objectContaining({ entendi: expect.any(String), passos: expect.any(Array) }))
    await t.ex.batida(); await t.ex.ocioso()
    expect(t.licenca.chamadas).toBe(1)
    expect(t.posobra.executados.map((p) => p.texto)).toEqual(['Bloquear a agenda nos feriados'])
    expect(t.momentos.at(-1)!.m.mudanca!.plano).toBeNull()
  })

  // Luiz (09/12/2026, pedido do Rafael que se perdeu): o pedido feito pelo celular fica guardado no computador. Atlas reaberto
  // (o executor novo não tem nada na memória) e o "Pode fazer" ainda funciona.
  test('pedido guardado: Atlas reaberto entre o entender e o "Pode fazer" não perde o pedido do celular', async () => {
    const t = await completo([[ped(1, 'mudanca', { etapa: 'entender', texto: 'Bloquear a agenda nos feriados' })]])
    t.pontes.painel.simular.concluirObra()
    await t.ex.batida(); await t.ex.ocioso()
    const momentos: MomentoCelular[] = []
    const ex2 = criarExecutorRemoto({ ...t.pontes, posobra: t.posobra, licenca: t.licenca }, { ...t.canal, momento: async (_o, x) => { momentos.push(structuredClone(x)) }, sinal: (() => { let v = true; return async () => (v ? (v = false, [ped(2, 'mudanca', { etapa: 'fazer' })]) : []) })() }, t.memoria)
    await ex2.publicarStatus()
    expect(momentos.at(-1)!.mudanca!.plano).toEqual(expect.objectContaining({ entendi: expect.any(String) }))
    await ex2.batida(); await ex2.ocioso()
    expect(t.posobra.executados.map((p) => p.texto)).toEqual(['Bloquear a agenda nos feriados'])
    expect(t.respostas.at(-1)!.estado).toBe('feito')
  })

  // Luiz (24/12/2026 19h01, FIO): "Pode corrigir" na Ajuda do computador já começou a correção, mas o celular e o painel seguiram
  // mostrando o plano antigo com "Pode fazer", como se faltasse aprovar. O disco é quem manda: sem pedido guardado, sem plano.
  test('plano que já foi feito (o pedido guardado saiu do disco) não fica pedindo "Pode fazer"', async () => {
    const t = await completo([[ped(1, 'mudanca', { etapa: 'entender', texto: 'Ligar a Z-API' })]])
    t.pontes.painel.simular.concluirObra()
    await t.ex.batida(); await t.ex.ocioso()
    expect(t.momentos.at(-1)!.m.mudanca!.plano).not.toBeNull()
    t.posobra.guardado = vi.fn(async () => null)
    await t.ex.publicarStatus()
    expect(t.momentos.at(-1)!.m.mudanca!.plano).toBeNull()
  })

  // Luiz (24/12/2026 20h45, FIO): tocou "Pode fazer" no celular, nada parecia acontecer, tocou de novo; o notebook fez a mesma mudança 3 vezes (p006–p008).
  test('"Pode fazer" tocado três vezes: a mudança é feita uma vez só e nenhum toque volta como erro', async () => {
    const t = await completo([[ped(1, 'mudanca', { etapa: 'entender', texto: 'Ligar a Z-API' })], [ped(2, 'mudanca', { etapa: 'fazer' }), ped(3, 'mudanca', { etapa: 'fazer' }), ped(4, 'mudanca', { etapa: 'fazer' })]])
    t.pontes.painel.simular.concluirObra()
    await t.ex.batida(); await t.ex.ocioso()
    const executar = vi.spyOn(t.posobra, 'executar')
    await t.ex.batida(); await t.ex.ocioso()
    expect(executar).toHaveBeenCalledTimes(1)
    expect(t.respostas.slice(-3).map((r) => r.estado)).toEqual(['feito', 'feito', 'feito'])
  })

  // Luiz (24/12/2026 20h44): pediu uma mudança nova pelo celular (vai para a lista) e o celular seguiu mostrando o plano antigo com "Pode fazer".
  test('mudança nova pela lista tira o plano antigo da tela e o "Pode fazer" não refaz o plano antigo', async () => {
    const fila = [[ped(1, 'mudanca', { etapa: 'entender', texto: 'Ligar a Z-API' })]]
    const t = await completo(fila)
    t.pontes.painel.simular.concluirObra()
    await t.ex.batida(); await t.ex.ocioso()
    expect(t.momentos.at(-1)!.m.mudanca!.plano).not.toBeNull()
    ;(t.posobra as unknown as Record<string, unknown>).adicionarPedido = vi.fn(async () => undefined)
    fila.push([ped(2, 'mudanca', { etapa: 'entender', texto: 'Client-Token opcional' })], [ped(3, 'mudanca', { etapa: 'fazer' })])
    const executar = vi.spyOn(t.posobra, 'executar')
    await t.ex.batida(); await t.ex.ocioso()
    expect(t.momentos.at(-1)!.m.mudanca!.plano).toBeNull()
    await t.ex.batida(); await t.ex.ocioso()
    expect(executar).not.toHaveBeenCalled()
  })

  test('pedido guardado só "recebido" (o Claude não terminou de ler): o celular mostra e "Continuar" lê de novo', async () => {
    const t = await completo([[ped(1, 'mudanca', { etapa: 'continuar_guardado' })], [ped(2, 'mudanca', { etapa: 'descartar_guardado' })]])
    t.pontes.painel.simular.concluirObra()
    t.posobra.guardado = vi.fn(async () => ({ pedido: { tipo: 'mudar' as const, texto: 'Bloquear a agenda nos feriados', prints: [] }, etapa: 'recebido' as const, criadoEm: '2026-12-09T21:40:00.000Z' }))
    await t.ex.publicarStatus()
    expect(t.momentos.at(-1)!.m.mudanca!.guardado).toEqual({ texto: 'Bloquear a agenda nos feriados', criadoEm: '2026-12-09T21:40:00.000Z' })
    const entender = vi.spyOn(t.posobra, 'entender')
    await t.ex.batida(); await t.ex.ocioso()
    expect(entender.mock.calls[0][1]).toMatchObject({ texto: 'Bloquear a agenda nos feriados' })
    const descartar = vi.spyOn(t.posobra, 'descartarGuardado')
    await t.ex.batida(); await t.ex.ocioso()
    expect(descartar).toHaveBeenCalled()
  })

  // Lista de pedidos (Luiz, 10/12/2026 20h45): o pedido do celular entra na lista; o celular vê, aprova, ajusta, tira e implementa.
  test('lista de pedidos pelo celular: pedir entra na lista, ver põe o desenho no visor, aprovar e implementar', async () => {
    const fila = [[ped(1, 'mudanca', { etapa: 'entender', texto: 'Logo no Entrar' })]]
    const t = await completo(fila, { lista: true })
    t.pontes.painel.simular.concluirObra()
    const entender = vi.spyOn(t.posobra, 'entender')
    await t.ex.batida(); await t.ex.ocioso()
    expect(entender).not.toHaveBeenCalled()
    let lista = t.momentos.at(-1)!.m.mudanca!.lista!
    expect(lista).toHaveLength(1)
    expect(lista[0]).toMatchObject({ titulo: 'Logo no Entrar', estado: expect.stringMatching(/fila|desenhando/) })
    await t.posobra.listaPedidos!(t.pasta); await t.posobra.listaPedidos!(t.pasta) // o fixture anda: fila → desenhando → pronto
    const id = lista[0].id
    fila.push([ped(2, 'mudanca', { etapa: 'lista_ver', id })], [ped(3, 'mudanca', { etapa: 'lista_aprovar', id })], [ped(4, 'mudanca', { etapa: 'lista_implementar' })])
    const projeto = vi.spyOn(t.canal, 'projeto')
    await t.ex.batida(); await t.ex.ocioso()
    expect(projeto).toHaveBeenCalled()
    expect(t.momentos.at(-1)!.m.mudanca!.listaNoVisor).toBe(id)
    await t.ex.batida(); await t.ex.ocioso()
    lista = t.momentos.at(-1)!.m.mudanca!.lista!
    expect(lista[0].estado).toBe('aprovado')
    await t.ex.batida(); await t.ex.ocioso()
    expect(t.posobra.executados).toHaveLength(1)
    expect(t.momentos.at(-1)!.m.mudanca!.lista).toEqual([])
  })

  // Luiz (29/12/2026 21h04): "Construir" tocado com o Atlas ainda lendo o pedido: o computador diz ao celular que recebeu.
  test('pedido indo para a obra: o celular recebe a marca, para mostrar "Recebido"', async () => {
    const t = await completo([[ped(1, 'mudanca', { etapa: 'entender', texto: 'Logo no Entrar' })]], { lista: true })
    t.pontes.painel.simular.concluirObra()
    const ler = t.posobra.listaPedidos!
    t.posobra.listaPedidos = async (p) => (await ler(p)).map((x) => ({ ...x, estado: 'desenhando' as const, semVer: true }))
    await t.ex.batida(); await t.ex.ocioso()
    expect(t.momentos.at(-1)!.m.mudanca!.lista![0]).toMatchObject({ titulo: 'Logo no Entrar', indo: true })
  })

  // Luiz (26/12/2026 09h00): aprovar tela por tela também pelo celular; as decisões chegam juntas.
  test('tela por tela pelo celular: as telas vão com o visor; as decisões aprovam ou mandam redesenhar', async () => {
    const fila = [[ped(1, 'mudanca', { etapa: 'entender', texto: 'Logo no Entrar' })]]
    const t = await completo(fila, { lista: true })
    t.pontes.painel.simular.concluirObra()
    await t.ex.batida(); await t.ex.ocioso()
    const id = t.momentos.at(-1)!.m.mudanca!.lista![0].id
    await t.posobra.listaPedidos!(t.pasta); await t.posobra.listaPedidos!(t.pasta)
    t.posobra.listaPedidos = vi.fn(t.posobra.listaPedidos!)
    fila.push([ped(2, 'mudanca', { etapa: 'lista_ver', id })])
    await t.ex.batida(); await t.ex.ocioso()
    const m = t.momentos.at(-1)!.m.mudanca!
    expect(m.visor!.telas.map((x) => [x.id, x.tipo])).toEqual([['fotos', 'desenho']])
    expect(t.projetos.at(-1)!.documento).toMatch(/tela-fotos-hoje[\s\S]*tela-fotos-depois/)
    fila.push([ped(3, 'mudanca', { etapa: 'lista_decidir', id, telas: [{ tela: 'fotos', d: 'ajustar', quer: 'logo menor' }] })])
    const ajustar = vi.spyOn(t.posobra, 'ajustarPedido')
    await t.ex.batida(); await t.ex.ocioso()
    expect(ajustar).toHaveBeenCalledWith(t.pasta, id, '')
    expect(t.momentos.at(-1)!.m.mudanca!.visor).toBeUndefined()
    for (let i = 0; i < 3; i++) await t.posobra.listaPedidos!(t.pasta)
    fila.push([ped(4, 'mudanca', { etapa: 'lista_decidir', id, telas: [{ tela: 'fotos', d: 'aprovada' }] })])
    await t.ex.batida(); await t.ex.ocioso()
    expect(t.momentos.at(-1)!.m.mudanca!.lista![0].estado).toBe('aprovado')
  })

  // Luiz (25/12/2026 22h01, FIO): o documento .md mandado pelo celular no pedido de mudança. O notebook baixa, destranca, guarda
  // em arquivos-do-cliente e o pedido entra na lista com o arquivo junto.
  test('pedido de mudança com arquivo pelo celular: o notebook guarda o arquivo e o pedido entra na lista com ele', async () => {
    const t = await completo([], { lista: true })
    t.pontes.painel.simular.concluirObra()
    const cifra = await cifrarBytesParaNotebook(t.par.publica, new TextEncoder().encode('# Revisão de UX\n- botão azul\n'))
    const guardados: Array<[string, string, string]> = []
    const adicionados: PedidoPosObra[] = []
    const adicionar = t.posobra.adicionarPedido!.bind(t.posobra)
    const ex = criarExecutorRemoto({
      ...t.pontes, chave: async () => t.par, posobra: { ...t.posobra, adicionarPedido: async (pp, pd) => { adicionados.push(pd); return adicionar(pp, pd) } }, licenca: t.licenca,
      arquivos: { ...t.pontes.arquivos, guardarDocumento: async (pasta, nome, b) => { guardados.push([pasta, nome, b]); return { nome: 'fio-revisao-ux.md', caminho: 'x' } } },
    }, { ...t.canal, arquivo: async () => cifra, sinal: (() => { let v = true; return async () => (v ? (v = false, [ped(1, 'mudanca', { etapa: 'entender', texto: '', arquivos: [{ ref: 'e'.repeat(32), nome: 'FIO-REVISAO-UX.md' }] })]) : []) })() }, t.memoria)
    await ex.batida(); await ex.ocioso()
    expect(guardados.map((g) => g[1])).toEqual(['FIO-REVISAO-UX.md'])
    expect(adicionados).toEqual([expect.objectContaining({ arquivos: ['fio-revisao-ux.md'] })])
    expect(adicionados[0].texto).toMatch(/arquivo/)
    expect(t.respostas.at(-1)).toEqual(expect.objectContaining({ estado: 'feito' }))
  })

  test('lista pelo celular: pedir ajuste volta para a fila e tirar some com o pedido', async () => {
    const fila = [[ped(1, 'mudanca', { etapa: 'entender', texto: 'Botão verde' })]]
    const t = await completo(fila, { lista: true })
    t.pontes.painel.simular.concluirObra()
    await t.ex.batida(); await t.ex.ocioso()
    await t.posobra.listaPedidos!(t.pasta); await t.posobra.listaPedidos!(t.pasta)
    const id = t.momentos.at(-1)!.m.mudanca!.lista![0].id
    fila.push([ped(2, 'mudanca', { etapa: 'lista_ajustar', id, texto: 'verde mais escuro' })], [ped(3, 'mudanca', { etapa: 'lista_tirar', id })])
    const ajustar = vi.spyOn(t.posobra, 'ajustarPedido')
    await t.ex.batida(); await t.ex.ocioso()
    expect(ajustar).toHaveBeenCalledWith(t.pasta, id, 'verde mais escuro')
    await t.ex.batida(); await t.ex.ocioso()
    expect(t.momentos.at(-1)!.m.mudanca!.lista).toEqual([])
  })

  // Itens que faltavam do protótipo de Mudanças no celular (Luiz, 03/12/2026).
  test('pedir mudança com print pelo celular: a foto vai para os prints do pedido', async () => {
    const t = await completo([[ped(1, 'mudanca', { etapa: 'entender', texto: 'Quero o botão igual ao do print', referencias: ['c'.repeat(32)] })], [ped(2, 'mudanca', { etapa: 'fazer' })]])
    t.pontes.painel.simular.concluirObra()
    const guardar = vi.spyOn(t.pontes.arquivos, 'guardarImagem')
    await t.ex.batida(); await t.ex.ocioso()
    expect(guardar).toHaveBeenCalledWith(t.pasta, 'celular-1', expect.stringMatching(/^data:image\//), 'posobra/prints')
    await t.ex.batida(); await t.ex.ocioso()
    expect(t.posobra.executados.at(-1)!.prints).toHaveLength(1)
  })

  test('"Ver como ficou" pelo celular: o notebook manda o print da mudança para o visor e avisa qual é; sem print, frase de leigo', async () => {
    const t = await completo([[ped(1, 'mudanca', { etapa: 'ver', id: 'h3' })], [ped(2, 'mudanca', { etapa: 'ver', id: 'h1' })]])
    t.pontes.painel.simular.concluirObra()
    t.posobra.comoFicou = async (_p: string, id: string) => (id === 'h3' ? { imagem: 'data:image/png;base64,iVBORw0KGgo=', celular: true } : null)
    await t.ex.batida(); await t.ex.ocioso()
    expect(t.respostas.at(-1)!.estado).toBe('feito')
    expect(t.projetos.at(-1)!.documento).toContain('data:image/png;base64,iVBORw0KGgo=')
    await t.ex.publicarStatus()
    expect(t.momentos.at(-1)!.m.mudanca!.comoFicou).toBe('h3')
    await t.ex.batida(); await t.ex.ocioso()
    expect(t.respostas.at(-1)).toEqual(expect.objectContaining({ estado: 'erro', mensagem: expect.stringMatching(/não tem um print/) }))
  })

  // Luiz (01/12/2026): mudança que mexe na tela é desenhada antes, também pelo celular; ajustar, desistir e "Não ficou assim".
  test('mudança que mexe na tela: o celular recebe o desenho, pede ajuste e só depois manda construir igual a ele', async () => {
    const t = await completo([[ped(1, 'mudanca', { etapa: 'entender', texto: 'Abrir as fotos grandes, igual o Google Imagens' })], [ped(2, 'mudanca', { etapa: 'desenho_ajustar', texto: 'setas maiores' })], [ped(3, 'mudanca', { etapa: 'fazer' })]])
    t.pontes.painel.simular.concluirObra()
    const previa = vi.spyOn(t.posobra, 'previa')
    await t.ex.batida(); await t.ex.ocioso()
    expect(t.momentos.at(-1)!.m.mudanca!.previa).toEqual({ desenho: 1, telas: ['Fotos do serviço'], visor: { telas: [{ id: 'fotos', nome: 'Fotos do serviço', tipo: 'desenho', muda: '', quando: '' }], amostra: false, faltaram: [] } })
    expect(t.projetos.at(-1)).toEqual(expect.objectContaining({ p: expect.objectContaining({ fase: 'construindo' }), documento: expect.stringContaining('Foto 3 de 12') }))
    await t.ex.batida(); await t.ex.ocioso()
    expect(previa).toHaveBeenLastCalledWith(t.pasta, expect.anything(), expect.anything(), 'setas maiores')
    expect(t.momentos.at(-1)!.m.mudanca!.previa!.desenho).toBe(2)
    const executar = vi.spyOn(t.posobra, 'executar')
    await t.ex.batida(); await t.ex.ocioso()
    expect(executar.mock.calls[0][2]).toEqual(expect.objectContaining({ previa: { versao: 3 } }))
    expect(t.momentos.at(-1)!.m.mudanca!.previa).toBeNull()
  })

  // Luiz (02/12/2026): com o sistema no ar, o celular vê os PRINTS de verdade (como está e como vai ficar), não um desenho.
  test('prévia real: o celular recebe os dois prints no visor e o resumo do que muda', async () => {
    const t = await completo([[ped(1, 'mudanca', { etapa: 'entender', texto: 'Abrir as fotos grandes, igual o Google Imagens' })]])
    t.pontes.painel.simular.concluirObra()
    const png = (x: string) => 'data:image/png;base64,' + btoa(x)
    vi.spyOn(t.posobra, 'previa').mockResolvedValue({ base: 0, versao: 1, telas: [], real: { telas: [{ id: 't1', nome: 'Fotos', tipo: 'existe', aparelho: 'celular', muda: 'Abrem grandes.', tiradaEm: '2026-12-26T11:52:00Z', antes: png('A'), depois: png('D') }], faltaram: [], amostra: true, resumo: 'As fotos abrem grandes.', endereco: 'https://x.app/', pasta: 'posobra/previas/r1' } })
    await t.ex.batida(); await t.ex.ocioso()
    expect(t.momentos.at(-1)!.m.mudanca!.previa).toEqual({ desenho: 1, telas: ['Fotos'], real: true, resumo: 'As fotos abrem grandes.', visor: { telas: [{ id: 't1', nome: 'Fotos', tipo: 'existe', muda: 'Abrem grandes.', quando: '26/12 às 08h52' }], amostra: true, faltaram: [] } })
    const doc = t.projetos.at(-1)!.documento!
    expect(doc).toMatch(/id="tela-t1-hoje"/)
    expect(doc).toContain(`src="${png('A')}"`)
    expect(doc).toMatch(/id="tela-t1-depois"/)
    expect(doc).toContain(`src="${png('D')}"`)
  })

  test('"Não ficou assim" pelo celular ajusta a mesma mudança pronta para conferir', async () => {
    const t = await completo([[ped(1, 'mudanca', { etapa: 'nao_ficou', id: 'h3', texto: 'falta a comissão do sábado' })]])
    t.pontes.painel.simular.concluirObra()
    await t.ex.batida(); await t.ex.ocioso()
    expect(t.respostas.at(-1)!.estado).toBe('feito')
    expect((await t.posobra.historico('x'))[0].nome).toMatch(/^Ajuste: Relatório de comissão/)
  })

  test('sem licença em dia, a mudança não roda e o celular recebe o recado', async () => {
    const t = await completo([[ped(1, 'mudanca', { etapa: 'entender', texto: 'Mudar a cor do botão' }), ped(2, 'mudanca', { etapa: 'fazer' })]])
    t.licenca.motivo = 'atrasada'
    await t.ex.batida(); await t.ex.ocioso()
    expect(t.respostas.at(-1)!.estado).toBe('erro')
    expect(t.posobra.executados).toHaveLength(0)
  })

  test('olhar (agente de sucesso no celular): investiga sem segurar os outros pedidos e responde pelo notebook', async () => {
    const t = await completo()
    const investigar = vi.fn(async () => ({ titulo: 'O GitHub saiu', texto: 'Nada se perdeu.', passos: [], acao: 'cel-contas' as const }))
    const fila = [[ped(1, 'olhar', { sinal: 'parado', tela: 'contas', texto: 'Ligue o GitHub', detalhe: '' }, '_notebook')]]
    const ex = criarExecutorRemoto({ ...t.pontes, sucesso: { investigar } }, { ...t.canal, sinal: async () => fila.shift() ?? [] }, t.memoria)
    await ex.batida(); await ex.ocioso()
    await vi.waitFor(() => expect(t.notebooks.at(-1)).toMatchObject({ olha: true, percebeu: { aviso: { acao: 'cel-contas' } } }))
    expect(investigar).toHaveBeenCalledWith(expect.objectContaining({ sinal: 'parado', tela: 'celular:contas' }))
  })
  test('construir pelo celular ajusta a tampa quando a pessoa pede; "Tentar de novo" religa a linha', async () => {
    const t = await completo()
    t.memoria.gravar({ c1: { pasta: t.pasta, nome: 'Barbearia' } })
    const fila = [[ped(1, 'construir', { modo: 'auto', tampa: true }, 'c1')], [ped(2, 'continuar', {}, 'c1')]]
    const ex = criarExecutorRemoto({ ...t.pontes, tampa: t.tampa }, { ...t.canal, sinal: async () => fila.shift() ?? [] }, t.memoria)
    await ex.batida(); await ex.ocioso(); await ex.batida(); await ex.ocioso()
    expect(t.tampa.ajustar).toHaveBeenCalledTimes(1)
    expect(t.pontes.painel.chamadas).toContain('continuar')
    expect(t.respostas.map((r) => r.estado)).toEqual(['feito', 'feito'])
  })

  test('modo: o celular troca para etapa por etapa e o momento diz o modo atual', async () => {
    const t = await completo([[ped(1, 'modo', { modo: 'passo' })]])
    await t.ex.batida(); await t.ex.ocioso()
    expect(await t.pontes.modos.ler(t.pasta)).toBe('passo-a-passo')
    expect(t.pontes.painel.modoAplicado).toBe('passo-a-passo')
    expect(t.momentos.at(-1)!.m.modo).toBe('passo')
  })

  test('atualizar pelo celular: lembra as obras que andavam, instala e, ao reabrir, religa sozinho', async () => {
    const t = await completo()
    const instalar = vi.fn(async () => true)
    const atualizacao = { pronta: async () => '0.1.900', instalar, situacao: async () => ({ versaoAtual: '0.1.800' }) }
    const notebooks: NotebookCelular[] = []
    const fila = [[ped(1, 'atualizar', {}, '_notebook')]]
    const ex = criarExecutorRemoto({ ...t.pontes, atualizacao }, { ...t.canal, notebook: async (n) => { notebooks.push(n) }, sinal: async () => fila.shift() ?? [] }, t.memoria)
    await ex.publicarNotebook(true)
    expect(notebooks.at(-1)).toEqual(expect.objectContaining({ versao: '0.1.800', versaoNova: '0.1.900' }))
    await ex.batida(); await ex.ocioso()
    expect(instalar).toHaveBeenCalled()
    expect(t.respostas.at(-1)).toEqual(expect.objectContaining({ estado: 'feito', mensagem: expect.stringMatching(/continuam sozinhas/) }))
    // o Atlas reabriu: um executor novo, com a mesma memória
    const depois = criarExecutorRemoto(t.pontes, t.canal, t.memoria)
    expect(await depois.religarDepoisDeAtualizar()).toEqual([t.pasta])
    expect(t.pontes.painel.chamadas).toContain('continuar')
    expect(await depois.religarDepoisDeAtualizar()).toEqual([])
  })

  test('tampa pelo celular: ajusta e responde; se o Windows não deixar, diz o que fazer', async () => {
    const t = await completo()
    const fila = [[ped(1, 'tampa', {}, '_notebook')], [ped(2, 'tampa', {}, '_notebook')]]
    const ex = criarExecutorRemoto({ ...t.pontes, tampa: t.tampa }, { ...t.canal, sinal: async () => fila.shift() ?? [] }, t.memoria)
    await ex.batida(); await ex.ocioso()
    expect(t.tampa.ajustar).toHaveBeenCalledTimes(1)
    expect(t.respostas.at(-1)).toEqual(expect.objectContaining({ estado: 'feito', mensagem: expect.stringMatching(/tampa fechada/) }))
    t.tampa.ajustar.mockRejectedValueOnce(new Error('powercfg'))
    await ex.batida(); await ex.ocioso()
    expect(t.respostas.at(-1)).toEqual(expect.objectContaining({ estado: 'erro', mensagem: expect.stringMatching(/tampa aberta/) }))
  })

  test('atualizar sem a versão nova baixada: explica e não fecha o Atlas', async () => {
    const t = await completo()
    const instalar = vi.fn(async () => true)
    const fila = [[ped(1, 'atualizar', {}, '_notebook')]]
    const ex = criarExecutorRemoto({ ...t.pontes, atualizacao: { pronta: async () => null, instalar } }, { ...t.canal, sinal: async () => fila.shift() ?? [] }, t.memoria)
    await ex.batida(); await ex.ocioso()
    expect(instalar).not.toHaveBeenCalled()
    expect(t.respostas.at(-1)).toEqual(expect.objectContaining({ estado: 'erro', mensagem: expect.stringMatching(/ainda está chegando/) }))
  })

  test('o teste da ideia pausa pelo celular', async () => {
    const t = await completo([[ped(1, 'teste_pausa', { teste: 1, pausar: true })]])
    const testar = criarTestarFixture()
    await testar.iniciar(t.pasta, { quantidade: 100 })
    const pausar = vi.spyOn(testar, 'pausar')
    const ex = criarExecutorRemoto({ ...t.pontes, testar }, { ...t.canal, sinal: (() => { let v = true; return async () => (v ? (v = false, [ped(1, 'teste_pausa', { teste: 2, pausar: true })]) : []) })() }, t.memoria)
    await ex.batida(); await ex.ocioso()
    expect(pausar).toHaveBeenCalledWith(t.pasta, 2)
  })

  test('"Tentar de novo" roda outra vez o último pedido que deu erro nesta obra', async () => {
    const t = await completo([[ped(1, 'trava', { id: 1, acao: 'publico' })], [ped(2, 'repetir')]])
    let falhar = true
    const travas = { deixarPublico: vi.fn(async () => { if (falhar) { falhar = false; throw new Error('x') } return { ok: true as const } }) }
    const fila = [[ped(1, 'trava', { id: 1, acao: 'publico' })], [ped(2, 'repetir')]]
    const ex = criarExecutorRemoto({ ...t.pontes, travas }, { ...t.canal, sinal: async () => fila.shift() ?? [] }, t.memoria)
    await ex.batida(); await ex.ocioso()
    await ex.batida(); await ex.ocioso()
    expect(travas.deixarPublico).toHaveBeenCalledTimes(2)
    expect(t.respostas.map((r) => r.estado)).toEqual(['erro', 'feito'])
  })

  test('obra começada no computador, com telas e sem construção: aparece no celular para aprovar', async () => {
    const t = await completo()
    await t.pontes.prototipo.desenhar(t.pasta, 'Barbearia', null, 'agenda')
    const situacao = vi.fn(async () => ({ estilo: true, prototipo: true, marca: false, plano: false }))
    const ler = t.pontes.painel.ler.bind(t.pontes.painel)
    const painel = { ...t.pontes.painel, ler: async (p: string) => ({ ...(await ler(p)), tarefas: 0 }) }
    const ex = criarExecutorRemoto({ ...t.pontes, painel, obras: { ...t.pontes.obras, situacao } }, t.canal, t.memoria)
    await ex.publicarStatus()
    expect(t.projetos.at(-1)).toEqual(expect.objectContaining({ obra: t.pasta, p: expect.objectContaining({ fase: 'telas_prontas' }) }))
    expect(t.memoria.ler()[t.pasta]).toEqual(expect.objectContaining({ pasta: t.pasta, doNotebook: true }))
    await ex.publicarStatus()
    expect(t.projetos.filter((p) => p.obra === t.pasta)).toHaveLength(1)
  })

  test('app pronto pelo celular: o notebook monta como obra nova e avisa; sem a ponte, pede para atualizar', async () => {
    const t = await completo()
    const montar = vi.fn(async (segmento: string, nome: string) => ({ pasta: 'cantina-da-rosa', nome: `${nome} (${segmento})` }))
    const fila = [[ped(1, 'app_pronto', { segmento: 'restaurante', nome: 'Cantina da Rosa' }, '_notebook')]]
    const ex = criarExecutorRemoto({ ...t.pontes, appsProntos: { montar } }, { ...t.canal, sinal: async () => fila.shift() ?? [] }, t.memoria)
    await ex.batida(); await ex.ocioso()
    expect(montar).toHaveBeenCalledWith('restaurante', 'Cantina da Rosa')
    expect(t.respostas.at(-1)).toEqual(expect.objectContaining({ estado: 'feito', mensagem: expect.stringMatching(/Cantina da Rosa.*pronto/) }))
    const fila2 = [[ped(2, 'app_pronto', { segmento: 'restaurante', nome: 'X' }, '_notebook')]]
    const sem = criarExecutorRemoto(t.pontes, { ...t.canal, sinal: async () => fila2.shift() ?? [] }, t.memoria)
    await sem.batida(); await sem.ocioso()
    expect(t.respostas.at(-1)).toEqual(expect.objectContaining({ estado: 'erro' }))
  })
})

// Travas recentes no admin (Luiz, 01/12/2026): as paradas do diário vão para o painel do Luiz, uma vez cada, sem o detalhe técnico.
test('manda as paradas do diário da obra para o servidor, uma vez cada, só as dos últimos 7 dias e sem o detalhe', async () => {
  const { ex, pontes, canal } = montar()
  const enviadas: Array<Array<Record<string, unknown>>> = []
  canal.travas = async (ev) => { enviadas.push(ev as unknown as Array<Record<string, unknown>>) }
  await pontes.obras.criarSubpasta('barbearia')
  const agora = Date.now()
  const ha = (min: number) => new Date(agora - min * 60_000).toISOString()
  pontes.painel.diario = async () => [
    { em: ha(60 * 24 * 9), tipo: 'parada', texto: 'velha' },
    { em: ha(30), tipo: 'trabalho', texto: 'trabalhando' },
    { em: ha(20), tipo: 'parada', texto: 'Parou sem conseguir avançar.', detalhe: 'C:\\Users\\edu\\log.txt' },
    { em: ha(10), tipo: 'defeito', texto: 'O Atlas tentou 3 vezes.' },
  ]
  await ex.publicarStatus()
  await ex.publicarStatus(true)
  expect(enviadas).toHaveLength(1)
  expect(enviadas[0].map((e) => e.tipo)).toEqual(['parada', 'defeito'])
  expect(enviadas[0][0]).toEqual({ obra_id: 'barbearia', obra_nome: 'barbearia', tipo: 'parada', texto: 'Parou sem conseguir avançar.', em: ha(20) })
})

// Consumo no admin (Luiz, 01/12/2026): os números de cada rodada vão para o painel do Luiz, uma vez cada, só os dos últimos 7 dias.
test('manda o consumo da obra (só números) para o servidor, uma vez cada', async () => {
  const { ex, pontes, canal } = montar()
  const enviados: Array<Array<Record<string, unknown>>> = []
  canal.consumo = async (r) => { enviados.push(r as unknown as Array<Record<string, unknown>>) }
  await pontes.obras.criarSubpasta('barbearia')
  const agora = Date.now()
  const ha = (min: number) => new Date(agora - min * 60_000).toISOString()
  const r = (min: number, tipo: string) => ({ fim: ha(min), tipo, motivo: null, custo: 1, passos: 1, entrada: 1, saida: 1, cache_lido: 1, cache_criado: 1, duracao_ms: 1 })
  pontes.painel.consumo = async () => [r(60 * 24 * 9, 'linha'), r(30, 'linha'), r(10, 'ajuda')]
  await ex.publicarStatus()
  await ex.publicarStatus(true)
  expect(enviados).toHaveLength(1)
  expect(enviados[0].map((e) => e.tipo)).toEqual(['linha', 'ajuda'])
  expect(enviados[0][0]).toMatchObject({ obra_id: 'barbearia', obra_nome: 'barbearia', fim: ha(30) })
})

// Luiz (03/12/2026, obra com 7 correções pela Ajuda): o celular mostrava "o Atlas do notebook está numa versão antiga" e nenhuma
// opção. O servidor recusa momento acima de 30 KB e a conversa da Ajuda (12 falas de até 1.200 letras) passava disso: o celular
// ficava sem o motivo e sem os botões. O momento sempre cabe: a conversa encolhe (das mais antigas), as opções nunca saem.
describe('o momento sempre cabe no limite do servidor', () => {
  const longo = (n: number) => 'ação útil é já '.repeat(Math.ceil(n / 15)).slice(0, n)
  const base = {
    nivel: 'precisa' as const, selo: 'Precisa de você', rotulo: 'ESCOLHA COMO SEGUIR', titulo: 'A obra precisa que você escolha como seguir.', texto: 'Toque numa das opções.',
    fala: longo(1200), acoes: ['ajuda', 'diario'] as MomentoCelular['acoes'],
    opcoes: [{ rotulo: 'Autorizar acesso aos sites', explica: longo(200), tempo: '≈ 30–60 min', consumo: '≈ 300 mil tokens', recomendada: true }, { rotulo: 'Enviar as duas planilhas', explica: longo(200), recomendada: false }],
    ajuda: Array.from({ length: 12 }, (_, i) => ({ de: (i % 2 ? 'atlas' : 'cliente') as 'atlas' | 'cliente', texto: `${i}:${longo(1199)}`, passos: [longo(220), longo(220), longo(220), longo(220)] })),
  }
  const bytes = (x: unknown) => new TextEncoder().encode(JSON.stringify(x)).length

  test('conversa longa encolhe das mais antigas; opções, fala e a última mensagem ficam', () => {
    expect(bytes(base)).toBeGreaterThan(30_000) // o caso real passava do limite
    const m = momentoQueCabe(base)
    expect(bytes(m)).toBeLessThanOrEqual(MAX_MOMENTO_BYTES)
    expect(m.opcoes).toEqual(base.opcoes)
    expect(m.fala).toBe(base.fala)
    expect(m.ajuda.at(-1)!.texto).toBe(base.ajuda.at(-1)!.texto)
    expect(m.ajuda.length).toBeLessThan(12)
  })

  test('momento pequeno passa igual', () => {
    const pequeno = { ...base, ajuda: base.ajuda.slice(-1) }
    expect(momentoQueCabe(pequeno)).toEqual(pequeno)
  })
})

// Revisão geral pelo celular (Luiz, 07/12/2026: protótipo aprovado nas telas do celular).
describe('revisão geral pelo celular', () => {
  async function comRevisao(fila: PedidoRemoto[][] = [], inicial?: Partial<import('./ponte-revisao').EstadoRevisao>) {
    const m = montar(fila)
    const momentos: Array<{ obra: string; m: MomentoCelular }> = []
    m.canal.momento = async (obra, x) => { momentos.push({ obra, m: structuredClone(x) }) }
    const { criarRevisaoFixture } = await import('./ponte-revisao')
    const revisao = criarRevisaoFixture(inicial)
    const pasta = (await m.pontes.obras.criarSubpasta('barbearia')).pasta
    const ex = criarExecutorRemoto({ ...m.pontes, revisao }, m.canal, m.memoria)
    return { ...m, ex, momentos, revisao, pasta }
  }

  test('"Fazer a revisão geral", "Consertar" e "Agora não" pelo celular chegam ao notebook', async () => {
    const id = (n: number) => String(n).repeat(32)
    const t = await comRevisao([[
      pedido({ id: id(1), tipo: 'revisao_geral', obra_id: 'barbearia', dados: { acao: 'dispensar' } }),
      pedido({ id: id(2), tipo: 'revisao_geral', obra_id: 'barbearia', dados: { acao: 'iniciar' } }),
      pedido({ id: id(3), tipo: 'revisao_geral', obra_id: 'barbearia', dados: { acao: 'consertar', ids: ['r1', 'r2'] } }),
      pedido({ id: id(4), tipo: 'revisao_geral', obra_id: 'barbearia', dados: { acao: 'consertar', ids: 'todos' } }),
    ]])
    await t.ex.batida(); await t.ex.ocioso()
    expect(t.revisao.chamadas).toEqual([`dispensar:${t.pasta}`, `iniciar:${t.pasta}`, `consertar:${t.pasta}:r1,r2`, `consertar:${t.pasta}:todos`])
    expect(t.respostas.every((r) => r.estado === 'feito')).toBe(true)
  })

  test('ação que não existe ou ids estranhos são recusados sem chamar nada', async () => {
    const t = await comRevisao([[pedido({ tipo: 'revisao_geral', obra_id: 'barbearia', dados: { acao: 'apagar' } }), pedido({ id: 'b'.repeat(32), tipo: 'revisao_geral', obra_id: 'barbearia', dados: { acao: 'consertar', ids: ['../x'] } })]])
    await t.ex.batida(); await t.ex.ocioso()
    expect(t.revisao.chamadas).toEqual([])
    expect(t.respostas.map((r) => r.estado)).toEqual(['erro', 'erro'])
  })

  test('o momento da obra leva a revisão: situação, avanço, achados (texto curto) e o convite', async () => {
    const { RESULTADO_EXEMPLO } = await import('./ponte-revisao')
    const t = await comRevisao([], { situacao: 'pronta', ultima: RESULTADO_EXEMPLO, mudancasDesde: 2, convite: false })
    await t.ex.publicarStatus()
    const r = t.momentos.at(-1)!.m.revisao!
    expect(r.situacao).toBe('pronta')
    expect(r.mudancasDesde).toBe(2)
    expect(r.ultima!.achados.map((a) => a.id)).toEqual(['r1', 'r2', 'r3'])
    expect(r.ultima!.achados.every((a) => a.explica.length <= 160)).toBe(true)
  })
})

// Luiz (09/12/2026, 19h10): pedido de design pelo celular é PROPOSTA ("Ver a proposta"): o Atlas entende o pedido como mudança,
// desenha "Como vai ficar" e só mexe depois do OK. Nada roda na obra no toque.
test('Ajuda pelo celular: pedido de mudança vira "Ver a proposta"; o toque monta a proposta, sem mexer na obra', async () => {
  const id = (n: number) => String(n).repeat(32)
  const m = montar([[pedido({ id: id(1), tipo: 'ajuda', obra_id: 'barbearia', dados: { mensagem: 'quero um design cinza e castanho' } })], [pedido({ id: id(2), tipo: 'ajuda', obra_id: 'barbearia', dados: { acao: 'propor' } })]])
  const momentos: MomentoCelular[] = []
  m.canal.momento = async (_o, x) => { momentos.push(structuredClone(x)) }
  const ajuda = { ...criarAjudaFixture(), conversar: async () => ({ texto: 'Dá para fazer: fundo cinza e detalhes castanhos.', mudar: 'Redesenhar as telas em cinza com detalhes castanhos.' }) }
  const posobra = criarPosObraFixture()
  const entender = vi.spyOn(posobra, 'entender')
  const executar = vi.spyOn(posobra, 'executar')
  const ex = criarExecutorRemoto({ ...m.pontes, ajuda, posobra, licenca: criarLicencaFixture() }, m.canal, m.memoria)
  await m.pontes.obras.criarSubpasta('barbearia')
  await ex.batida(); await ex.ocioso()
  expect(momentos.at(-1)!.ajuda.at(-1)).toMatchObject({ de: 'atlas', propor: true })
  expect(momentos.at(-1)!.ajuda.at(-1)!.corrigir).toBeUndefined()
  await ex.batida(); await ex.ocioso()
  expect(entender.mock.calls[0][1]).toMatchObject({ tipo: 'mudar', texto: 'Redesenhar as telas em cinza com detalhes castanhos.' })
  expect(executar).not.toHaveBeenCalled()
  const ultima = momentos.at(-1)!.ajuda.at(-1)!
  expect(ultima.texto).toMatch(/Como vai ficar/)
  expect(ultima.propor).toBeUndefined()
  expect(m.respostas.map((r) => r.estado)).toEqual(['feito', 'feito'])
})

// Luiz (16/12/2026 15h46): o dono abre o protótipo da obra pelo celular a qualquer hora, também com a obra em construção ou pronta.
describe('protótipo da obra no celular, a qualquer hora', () => {
  const comProtos = () => {
    const t = montar()
    const protos: Array<{ obra: string; nome: string; documento: string }> = []
    t.canal.prototipo = async (obra, nome, documento) => { protos.push({ obra, nome, documento }) }
    return { ...t, protos }
  }
  test('publica o protótipo navegável de cada obra que tem telas, uma vez; de novo só quando as telas mudam', async () => {
    const t = comProtos()
    const { pasta } = await t.pontes.obras.criarSubpasta('Agenda da Barbearia')
    await t.pontes.obras.criarSubpasta('Sem telas ainda')
    await t.pontes.prototipo.desenhar(pasta, 'Agenda da Barbearia', null, relato)
    await t.ex.publicarPrototipos()
    await t.ex.publicarPrototipos()
    expect(t.protos.map((x) => x.obra)).toEqual([pasta])
    expect(t.protos[0].documento.startsWith('<!doctype html><meta http-equiv="Content-Security-Policy"')).toBe(true)
    await t.pontes.prototipo.ajustar(pasta, 'botão maior')
    await t.ex.publicarPrototipos()
    expect(t.protos).toHaveLength(2)
    expect(t.projetos).toEqual([]) // não mexe no projeto do celular
  })
  // Luiz (17/12/2026, fluidez do protótipo): no celular também dá para navegar nas primeiras telas enquanto o resto é desenhado.
  test('navegar já: com as telas sendo desenhadas, publica as prontas (na ordem do mapa) e de novo quando chegam mais', async () => {
    const t = comProtos()
    await t.pontes.obras.criarSubpasta('Zoe Clinic')
    const mapa = [{ id: 'inicio', nome: 'Início' }, { id: 'agenda', nome: 'Agenda' }, { id: 'caixa', nome: 'Caixa' }]
    let telas = [{ id: 'agenda', nome: 'Agenda', html: '<div>AGENDA-PRONTA</div>' }, { id: 'inicio', nome: 'Início', html: '<div>INICIO-PRONTO</div>' }]
    t.pontes.prototipo.progresso = async () => ({ fase: 'pintando', mapa, telas })
    await t.ex.publicarPrototipos()
    expect(t.protos).toHaveLength(1)
    const doc = t.protos[0].documento
    expect(doc.indexOf('INICIO-PRONTO')).toBeGreaterThan(-1)
    expect(doc.indexOf('INICIO-PRONTO')).toBeLessThan(doc.indexOf('AGENDA-PRONTA'))
    await t.ex.publicarPrototipos()
    expect(t.protos).toHaveLength(1) // nada novo: não manda de novo
    telas = [...telas, { id: 'caixa', nome: 'Caixa', html: '<div>CAIXA-PRONTA</div>' }]
    await t.ex.publicarPrototipos()
    expect(t.protos).toHaveLength(2)
    expect(t.protos[1].documento).toContain('CAIXA-PRONTA')
  })
  test('renova sozinho depois de 7 dias (o endereço do celular não vence com a obra parada)', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    try {
      const t = comProtos()
      const { pasta } = await t.pontes.obras.criarSubpasta('Agenda da Barbearia')
      await t.pontes.prototipo.desenhar(pasta, 'Agenda da Barbearia', null, relato)
      await t.ex.publicarPrototipos()
      vi.setSystemTime(Date.now() + 6 * 24 * 60 * 60_000)
      await t.ex.publicarPrototipos()
      expect(t.protos).toHaveLength(1)
      vi.setSystemTime(Date.now() + 2 * 24 * 60 * 60_000)
      await t.ex.publicarPrototipos()
      expect(t.protos).toHaveLength(2)
    } finally { vi.useRealTimers() }
  })
  test('servidor fora do ar: tenta de novo na próxima vez, sem derrubar o resto', async () => {
    const t = comProtos()
    const { pasta } = await t.pontes.obras.criarSubpasta('Agenda da Barbearia')
    await t.pontes.prototipo.desenhar(pasta, 'Agenda da Barbearia', null, relato)
    let cai = true
    const real = t.canal.prototipo!
    t.canal.prototipo = async (obra, nome, doc) => { if (cai) throw new Error('servidor-503'); return real(obra, nome, doc) }
    await expect(t.ex.publicarPrototipos()).resolves.toBeUndefined()
    cai = false
    await t.ex.publicarPrototipos()
    expect(t.protos).toHaveLength(1)
  })
})

// Luiz (17/12/2026 14h17): "tenho 4 obras em andamento, mas no aplicativo está marcando 7". O notebook diz ao servidor quais obras
// ainda existem nele (a pasta, e o id do celular ligado a ela); o servidor tira as outras do celular.
describe('obras que saíram do computador somem do celular', () => {
  const comPoda = () => {
    const t = montar()
    const enviadas: string[][] = []
    t.canal.obrasVivas = async (vivas) => { enviadas.push([...vivas].sort()) }
    return { ...t, enviadas }
  }
  test('manda as pastas que existem e o id do celular ligado a cada uma; obra que sumiu da pasta não vai', async () => {
    const t = comPoda()
    const { pasta } = await t.pontes.obras.criarSubpasta('Agenda da Barbearia')
    await t.pontes.obras.criarSubpasta('Prateleira')
    t.memoria.gravar({ c0123456789abcdef: { pasta, nome: 'Agenda' }, cfedcba9876543210: { pasta: 'pasta-que-saiu', nome: 'Sinal Verde' } })
    await t.ex.publicarObrasVivas()
    expect(t.enviadas).toEqual([[pasta, 'c0123456789abcdef', 'prateleira'].sort()])
    // Sem mudança, não manda de novo; depois de excluir uma, manda a lista nova.
    await t.ex.publicarObrasVivas()
    expect(t.enviadas).toHaveLength(1)
    const criadas = (t.pontes.obras as unknown as { criadas: string[] }).criadas
    criadas.splice(criadas.indexOf('prateleira'), 1)
    await t.ex.publicarObrasVivas()
    expect(t.enviadas.at(-1)).toEqual([pasta, 'c0123456789abcdef'].sort())
  })
  test('obra que o celular pediu e o computador ainda está criando continua na lista', async () => {
    const t = comPoda()
    await t.pontes.obras.criarSubpasta('Prateleira')
    t.memoria.gravar({ c0123456789abcdef: { pasta: '', nome: 'Nova', pendente: { relato: 'x' } } as never })
    await t.ex.publicarObrasVivas()
    expect(t.enviadas[0]).toContain('c0123456789abcdef')
  })
  test('se não der para ler as obras do computador (ou não houver nenhuma), não manda nada: nada some do celular por engano', async () => {
    const t = comPoda()
    await t.ex.publicarObrasVivas()
    t.pontes.obras.listar = async () => { throw new Error('EPERM') }
    await t.ex.publicarObrasVivas()
    expect(t.enviadas).toEqual([])
  })
})

// Grupo D2 (Luiz, 17/12/2026): no celular, só as telas de celular, encaixadas na largura do telefone.
test('as telas que sobem para o celular são só as de celular, sem rolar para o lado', async () => {
  const { ex, projetos, pontes } = montar([[obraNova()]])
  const desenhar = pontes.prototipo.desenhar.bind(pontes.prototipo)
  pontes.prototipo.desenhar = async (...a: Parameters<typeof desenhar>) => {
    const e = await desenhar(...a)
    const v = e.versoes[e.versoes.length - 1]
    v.telas = [...v.telas, { id: 'painel-do-dono', nome: 'Painel do dono', aparelho: 'computador', html: '<div>painel</div>' }]
    return e
  }
  const estado = pontes.prototipo.estado.bind(pontes.prototipo)
  let ultimo: Awaited<ReturnType<typeof estado>> | null = null
  pontes.prototipo.estado = async (p: string) => { const e = await estado(p); if (ultimo) return ultimo; const v = e.versoes.at(-1); if (v && !v.telas.some((t) => t.id === 'painel-do-dono')) v.telas = [...v.telas, { id: 'painel-do-dono', nome: 'Painel do dono', aparelho: 'computador', html: '<div>painel</div>' }]; ultimo = e.versoes.length ? e : null; return e }
  await ex.batida()
  await ex.ocioso()
  const doc = projetos.map((p) => p.documento).filter(Boolean).at(-1)!
  expect(doc).toBeTruthy()
  expect(doc).not.toContain('tela-painel-do-dono')
  expect(doc).toContain('overflow-x:hidden')
})

// Luiz, 18/12/2026 (canvas AdminSaude e AdminFunil; "SIM" 19/12 05h54): o retrato de cada obra vai ao admin (saúde das obras e
// onde o cliente trava). Todas as obras da pasta, também as que ainda não começaram; "esperando o dono" sai do painel.
test('saúde das obras: manda o retrato de todas as obras (etapas, alertas e versão), no máximo a cada meia hora', async () => {
  const { ex, canal, pontes } = montar()
  const enviados: Array<{ obras: unknown[]; versao: string }> = []
  canal.saude = async (obras, versao) => { enviados.push({ obras, versao }) }
  const pedidos: Array<[string, string | null]> = []
  pontes.obras.retrato = async (pasta: string, esperandoDesde: string | null) => { pedidos.push([pasta, esperandoDesde]); return { etapas: { ideia: '2026-12-18T10:00:00.000Z' }, alertas: [], versao: '0.1.1252' } }
  await pontes.obras.criarSubpasta('barbearia')
  await pontes.obras.criarSubpasta('ideia nova')
  await ex.publicarSaude()
  expect(enviados).toHaveLength(1)
  expect(enviados[0].versao).toBe('0.1.1252')
  expect(enviados[0].obras).toEqual([
    { obra_id: 'barbearia', obra_nome: 'barbearia', etapas: { ideia: '2026-12-18T10:00:00.000Z' }, alertas: [] },
    { obra_id: 'ideia-nova', obra_nome: 'ideia nova', etapas: { ideia: '2026-12-18T10:00:00.000Z' }, alertas: [] },
  ])
  await ex.publicarSaude()
  expect(enviados).toHaveLength(1) // meia hora
  await ex.publicarSaude(true)
  expect(enviados).toHaveLength(2)
})

// Luiz (21/12/2026 20h38): a obra que nasce de uma ideia do celular guarda de onde veio e quando (o cartão do Canteiro mostra).
test('obra nova pelo celular: a pasta nasce marcada como "do celular", com a hora do pedido', async () => {
  const { ex, memoria, pontes } = montar([[obraNova({}) as PedidoRemoto]])
  const criar = vi.spyOn(pontes.obras, 'criarSubpasta')
  await ex.batida()
  await ex.ocioso()
  expect(memoria.ler()['c0123456789abcdef'].pasta).toBeTruthy()
  expect(criar).toHaveBeenCalledWith(expect.any(String), { origem: { de: 'celular', em: '2026-11-23T10:00:00Z' } })
})
