// @vitest-environment node
// M33 — canal celular ↔ computador: o celular deixa pedidos, o notebook do cliente busca, executa e publica o resultado.
import { describe, expect, it } from 'vitest'
import { limparJson } from '../functions/_shared/celular.ts'
import { tratar } from '../functions/_shared/http.ts'
import { criarCanalCelularMemoria } from '../functions/_shared/memoria.ts'
import type { ArmazemPrototipos } from '../functions/_shared/prototipo-link.ts'
import { TOKEN } from './helpers.ts'
import { chamar, comDoisClientes, JWT_ANA, JWT_BETO } from './helpers-portal.ts'

const DOC = '<!doctype html><meta http-equiv="Content-Security-Policy" content="default-src \'none\'"><section id="tela-inicio">oi</section>'
const PNG = 'data:image/jpeg;base64,' + btoa('\xff\xd8\xff\xe0' + 'x'.repeat(200))

async function preparar() {
  const m = await comDoisClientes()
  const canal = criarCanalCelularMemoria()
  const guardados = new Map<string, unknown>()
  const prototipos: ArmazemPrototipos = { guardar: async (t, v) => { guardados.set(t, v) }, ler: async (t) => (guardados.get(t) as never) ?? null }
  const c = m.ctx({ celular: canal, prototipos })
  const pc = (rota: string, corpo: object = {}, h: Record<string, string> = { 'X-Atlas-Dispositivo': TOKEN }) =>
    tratar(c, new Request(`https://x.test/functions/v1/api${rota}`, { method: 'POST', headers: h, body: JSON.stringify({ email: 'ana@loja.com', computador_hash: 'a'.repeat(64), ...corpo }) }))
  const cel = (rota: string, corpo: object = {}, jwt = JWT_ANA) => chamar(c, rota, jwt, corpo)
  const relato = 'Tenho uma barbearia com 3 cadeiras e a agenda vive dando horário duplicado.'
  const obraNova = (extra: object = {}) => ({ tipo: 'obra_nova', dados: { relato, visual: { modo: 'sugere', observacao: '', cores: ['#10233B', '#E8C27A'], referencias: [] }, ...extra } })
  return { m, c, canal, guardados, pc, cel, obraNova }
}

// Luiz, 29/12/2026 08h11: "Notebook está ligado e olha a mensagem no celular". O computador construía e mandava o andamento, mas
// o aviso de "estou ligado" atrasou seis minutos. Qualquer recado do computador vale como sinal de vida.
describe('celular → o computador está ligado?', () => {
  const recados: [string, object][] = [
    ['/celular/momento', { obra_id: 'fio', momento: { rotulo: 'AGORA NA OBRA' } }],
    ['/celular/atividade', { obra_id: 'fio', linhas: [] }],
    ['/celular/teste', { obra_id: 'fio', teste: { testes: [] } }],
  ]
  it.each(recados)('%s conta como sinal de vida, sem mexer no que ele está fazendo', async (rota, corpo) => {
    const { m, pc, cel } = await preparar()
    await pc('/celular/sinal', { ocupado: 'Desenhando as telas' })
    m.avancar(3 * 60_000)
    expect((await (await cel('/portal/celular')).json()).computador.ligado).toBe(false)
    expect((await pc(rota, corpo)).status).toBe(200)
    const { computador } = await (await cel('/portal/celular')).json()
    expect(computador).toMatchObject({ ligado: true, ocupado: 'Desenhando as telas' })
  })
  it('recado de um computador que não é o da licença não acende o sinal', async () => {
    const { m, pc, cel } = await preparar()
    await pc('/celular/sinal', { ocupado: null })
    m.avancar(3 * 60_000)
    expect((await pc('/celular/momento', recados[0][1], { 'X-Atlas-Dispositivo': 'outro' })).status).toBeGreaterThanOrEqual(400)
    expect((await (await cel('/portal/celular')).json()).computador.ligado).toBe(false)
  })
  // 29/12/2026 11h45: a janela do Atlas ficou muda e o motor avisa por ela. Ele não executa pedidos, então não pode levá-los.
  it('sinal só de vida (do motor): acende, conta os pedidos que esperam e não leva nenhum', async () => {
    const { m, pc, cel, obraNova } = await preparar()
    await pc('/celular/sinal', { ocupado: 'Desenhando as telas' })
    await cel('/portal/celular/pedido', obraNova())
    m.avancar(3 * 60_000)
    expect(await (await pc('/celular/sinal', { ocupado: null, vida: true })).json()).toEqual({ pedidos: [], esperando: 1 })
    expect((await (await cel('/portal/celular')).json()).computador).toMatchObject({ ligado: true, ocupado: 'Desenhando as telas' })
    expect((await (await pc('/celular/sinal', { ocupado: null })).json()).pedidos).toHaveLength(1)
  })
  // A mesma manhã: uma obra com 43 telas era recusada (o limite era 40) e o computador repetia o envio a cada volta, para sempre.
  it('obra com mais de 40 telas chega ao celular', async () => {
    const { pc, cel } = await preparar()
    const telas = Array.from({ length: 43 }, (_, i) => ({ nome: `Tela ${i + 1}`, pronta: true }))
    const r = await pc('/celular/projeto', { obra_id: 'feed', projeto: { nome: 'Feed', fase: 'telas_prontas', progresso: { feitas: 43, total: 43, atual: '', telas }, nomes: [], mensagem: '' } })
    expect(r.status).toBe(200)
    const { projetos } = await (await cel('/portal/celular')).json()
    expect(projetos[0].progresso.telas).toHaveLength(43)
  })
})

describe('celular → pedidos', () => {
  it('obra nova: o servidor cria o id da obra, guarda o pedido e o notebook recebe na próxima batida', async () => {
    const { pc, cel, obraNova } = await preparar()
    const r = await cel('/portal/celular/pedido', obraNova())
    expect(r.status).toBe(200)
    const { id, obra_id } = await r.json()
    expect(obra_id).toMatch(/^c[0-9a-f]{16}$/)
    const s = await (await pc('/celular/sinal', { ocupado: null })).json()
    expect(s.pedidos).toEqual([expect.objectContaining({ id, tipo: 'obra_nova', obra_id, dados: expect.objectContaining({ relato: expect.stringContaining('barbearia') }) })])
    // Entregue: não vem de novo na batida seguinte.
    expect((await (await pc('/celular/sinal')).json()).pedidos).toEqual([])
  })
  // Furo achado em 19/12/2026: desde 18/12 o celular manda a obra nova com o visual "no computador" (os 10 jeitos) e o servidor recusava.
  it('obra nova com o visual no computador (modo do app desde 18/12) é aceita', async () => {
    const { cel } = await preparar()
    const r = await cel('/portal/celular/pedido', { tipo: 'obra_nova', dados: { relato: 'Tenho uma barbearia com 3 cadeiras e a agenda vive dando horário duplicado.', visual: { modo: 'computador' } } })
    expect(r.status).toBe(200)
  })
  // Luiz (21/12/2026 17h59): várias ideias DIFERENTES podem esperar o notebook; a mesma ideia repetida não vira outra obra.
  // Luiz, 28/12/2026 15h46: a internet do celular oscilou. Ele manda de novo com a mesma chave; o pedido entra uma vez só.
  it('o mesmo pedido mandado de novo (a resposta se perdeu na rede) não duplica; chave estranha é ignorada', async () => {
    const { cel } = await preparar()
    const chave = 'ab'.repeat(16)
    const corpo = { tipo: 'mudanca', obra_id: 'fio', dados: { etapa: 'lista_construir', id: 'l-0123456789' }, chave }
    const a = await (await cel('/portal/celular/pedido', corpo)).json()
    const b = await (await cel('/portal/celular/pedido', corpo)).json()
    expect(a.id).toBe(chave)
    expect(b).toEqual({ id: chave, obra_id: 'fio', repetida: true })
    const c = await (await cel('/portal/celular/pedido', { ...corpo, chave: '<x>' })).json()
    expect(c.id).toMatch(/^[0-9a-f]{32}$/); expect(c.id).not.toBe(chave)
  })

  it('ideias diferentes entram na fila esperando o notebook; a mesma ideia repetida devolve a obra que já está esperando', async () => {
    const { cel, obraNova } = await preparar()
    const primeira = await (await cel('/portal/celular/pedido', obraNova())).json()
    const outra = await cel('/portal/celular/pedido', obraNova({ relato: 'Quero um sistema para aprovar pedidos de compra da empresa.' }))
    expect(outra.status).toBe(200)
    expect((await outra.json()).obra_id).not.toBe(primeira.obra_id)
    // a mesma ideia de novo (só mudou pontuação e maiúsculas): não cria outra obra
    const repetida = await cel('/portal/celular/pedido', obraNova({ relato: 'tenho uma barbearia com 3 cadeiras, e a agenda vive dando horario duplicado' }))
    expect(repetida.status).toBe(200)
    const r = await repetida.json()
    expect(r.obra_id).toBe(primeira.obra_id)
    expect(r.repetida).toBe(true)
  })
  // Luiz (10/12/2026, 07h45): o pedido de mudança que espera o notebook volta para o celular com o texto (é do próprio dono).
  it('mudança esperando o notebook: o estado do celular traz o texto do pedido', async () => {
    const { cel } = await preparar()
    await cel('/portal/celular/pedido', { tipo: 'mudanca', obra_id: 'c0123456789abcdef', dados: { etapa: 'entender', texto: 'Telas em cinza e castanho' } })
    const est = await (await cel('/portal/celular')).json()
    expect(est.pedidos[0]).toEqual(expect.objectContaining({ tipo: 'mudanca', estado: 'pendente', texto: 'Telas em cinza e castanho' }))
  })

  // Luiz (27/12/2026 11h39, print): o texto longo aparecia cortado em 300 letras, sem aviso, e parecia que o pedido tinha se perdido.
  it('mudança longa esperando o notebook: o texto volta inteiro, sem cortar', async () => {
    const { cel } = await preparar()
    const texto = `${'Na aba Custos, os filtros não ficam presos no topo. '.repeat(20)}Fim do pedido.`
    await cel('/portal/celular/pedido', { tipo: 'mudanca', obra_id: 'c0123456789abcdef', dados: { etapa: 'entender', texto } })
    const est = await (await cel('/portal/celular')).json()
    expect(est.pedidos[0].texto).toBe(texto)
  })

  it('sem login, licença de outro ou tipo/dados inválidos: recusa e nada entra na fila', async () => {
    const { canal, cel, obraNova } = await preparar()
    expect((await cel('/portal/celular/pedido', obraNova(), '')).status).toBe(401)
    for (const ruim of [
      { tipo: 'apagar_tudo', dados: {} },
      obraNova({ relato: 'curto' }),
      obraNova({ relato: 'x'.repeat(20_001) }),
      obraNova({ visual: { modo: 'sugere', cores: ['vermelho'], referencias: [] } }),
      obraNova({ visual: { modo: 'qualquer', cores: [], referencias: [] } }),
      { tipo: 'ajuste', obra_id: '../x', dados: { texto: 'maior' } },
      { tipo: 'ajuste', obra_id: 'c0123456789abcdef', dados: { texto: '' } },
      { tipo: 'construir', obra_id: 'c0123456789abcdef', dados: { modo: 'turbo' } },
    ]) expect((await cel('/portal/celular/pedido', ruim)).status).toBe(400)
    expect(canal.pedidos).toHaveLength(0)
  })
  it('um dono não vê nem recebe os pedidos do outro', async () => {
    const { m, c, pc, cel, obraNova } = await preparar()
    await cel('/portal/celular/pedido', obraNova(), JWT_BETO)
    expect((await (await pc('/celular/sinal')).json()).pedidos).toEqual([])
    const estadoAna = await (await cel('/portal/celular')).json()
    expect(estadoAna.pedidos).toEqual([])
    void m; void c
  })
  it('cortesia vencida não pede nada', async () => {
    const { m, cel, obraNova } = await preparar()
    Object.assign(m.store.licencas[0], { tipo: 'cortesia', validade_em: new Date(m.deps.agora().getTime() - 1000) })
    const r = await cel('/portal/celular/pedido', obraNova())
    expect(r.status).toBe(403)
    expect((await r.json()).erro).toBe('licenca_inativa')
  })
  it('limita a fila: no máximo 20 pedidos esperando', async () => {
    const { cel } = await preparar()
    let ultimo = 200
    for (let i = 0; i < 21; i++) ultimo = (await cel('/portal/celular/pedido', { tipo: 'ajuste', obra_id: 'c0123456789abcdef', dados: { texto: `ajuste ${i}` } })).status
    expect(ultimo).toBe(429)
  })
  it('pedido entregue e sem resposta há mais de 10 minutos volta a ser entregue (o notebook pode ter desligado no meio)', async () => {
    const { m, pc, cel } = await preparar()
    await cel('/portal/celular/pedido', { tipo: 'pausar', obra_id: 'c0123456789abcdef', dados: {} })
    expect((await (await pc('/celular/sinal')).json()).pedidos).toHaveLength(1)
    m.avancar(11 * 60_000)
    expect((await (await pc('/celular/sinal')).json()).pedidos).toHaveLength(1)
  })
})

describe('notebook → sinal, resposta e projeto', () => {
  // M154 (Luiz, 19/12/2026, opção B): escolher o jeito pelo celular. O notebook publica as frases da ideia; o celular escolhe.
  it('jeitos: o notebook publica as frases, o tema e as cores; o celular escolhe um jeito, com ou sem ajuste', async () => {
    const { pc, cel } = await preparar()
    const base = { nome: 'Agenda', fase: 'jeitos', progresso: { feitas: 0, total: 0, atual: '', telas: [] }, nomes: [], mensagem: '' }
    const jeitos = { frases: ['Clínica da Ana', 'Pacientes', '<b>R$ 120</b>'], tema: 'saude', cores: 'frias' }
    expect((await pc('/celular/projeto', { obra_id: 'c0123456789abcdef', projeto: { ...base, jeitos } })).status).toBe(200)
    const e = await (await cel('/portal/celular')).json()
    expect(e.projetos[0]).toEqual(expect.objectContaining({ fase: 'jeitos', jeitos: { frases: ['Clínica da Ana', 'Pacientes', 'bR$ 120/b'], tema: 'saude', cores: 'frias' } }))
    for (const ruim of [{ ...jeitos, frases: Array.from({ length: 501 }, () => 'a') }, { ...jeitos, tema: '../x' }, { ...jeitos, cores: 'mornas' }, { ...jeitos, frases: 'oi' }])
      expect((await pc('/celular/projeto', { obra_id: 'c0123456789abcdef', projeto: { ...base, jeitos: ruim } })).status).toBe(400)
    // O celular escolhe: o jeito (1 a 10), as três cores e, se quiser, um ajuste.
    const trio = { a: '#F4F7FB', b: '#DFE8F5', c: '#2F6BFF' }
    expect((await cel('/portal/celular/pedido', { tipo: 'jeito', obra_id: 'c0123456789abcdef', dados: { k: 3, trio } })).status).toBe(200)
    expect((await cel('/portal/celular/pedido', { tipo: 'jeito', obra_id: 'c0123456789abcdef', dados: { k: 3, trio, ajuste: 'Menu embaixo' } })).status).toBe(200)
    const s = await (await pc('/celular/sinal')).json()
    expect(s.pedidos.map((x: { dados: unknown }) => x.dados)).toEqual([{ k: 3, trio }, { k: 3, trio, ajuste: 'Menu embaixo' }])
    for (const dados of [{ k: 11, trio }, { k: 3, trio: { ...trio, c: 'red' } }, { k: 3, trio, ajuste: 'x'.repeat(601) }, { k: 3 }])
      expect((await cel('/portal/celular/pedido', { tipo: 'jeito', obra_id: 'c0123456789abcdef', dados })).status).toBe(400)
  })
  // Luiz (14/12/2026): a obra nova pelo celular também passa pelas perguntas que mudam a construção.
  it('perguntas: o notebook publica até 7, limpas; o celular lê e responde com as decisões', async () => {
    const { pc, cel } = await preparar()
    const op = [{ titulo: 'Cada barbeiro vê a sua', detalhe: 'Você vê tudo' }, { titulo: 'Todo mundo vê tudo' }]
    const perguntas = [
      { assunto: 'ver', pergunta: 'Os barbeiros veem a agenda de todo mundo?', porque: 'Define quem vê o quê.', opcoes: op, recomendada: 0, varias: false },
      { pergunta: 'Qual é a regra de cancelamento?', porque: 'O sistema obedece.', lixo: '<script>' },
    ]
    const base = { nome: 'Agenda', fase: 'perguntas', progresso: { feitas: 0, total: 0, atual: '', telas: [] }, nomes: [], mensagem: '' }
    expect((await pc('/celular/projeto', { obra_id: 'c0123456789abcdef', projeto: { ...base, perguntas } })).status).toBe(200)
    const e = await (await cel('/portal/celular')).json()
    expect(e.projetos[0]).toEqual(expect.objectContaining({ fase: 'perguntas', perguntas: [perguntas[0], { pergunta: 'Qual é a regra de cancelamento?', porque: 'O sistema obedece.' }] }))
    // Fora dos limites: recusa.
    for (const ruim of [Array.from({ length: 8 }, () => perguntas[1]), [{ ...perguntas[0], opcoes: Array.from({ length: 5 }, () => op[0]) }], [{ ...perguntas[0], recomendada: 7 }], [{ ...perguntas[0], assunto: '../x' }]])
      expect((await pc('/celular/projeto', { obra_id: 'c0123456789abcdef', projeto: { ...base, perguntas: ruim } })).status).toBe(400)
    // O celular manda as decisões; o notebook recebe as linhas.
    const r = await cel('/portal/celular/pedido', { tipo: 'decisoes', obra_id: 'c0123456789abcdef', dados: { linhas: ['- Os barbeiros veem a agenda de todo mundo? Todo mundo vê tudo'] } })
    expect(r.status).toBe(200)
    const s = await (await pc('/celular/sinal')).json()
    expect(s.pedidos).toEqual([expect.objectContaining({ tipo: 'decisoes', dados: { linhas: ['- Os barbeiros veem a agenda de todo mundo? Todo mundo vê tudo'] } })])
    for (const dados of [{ linhas: [] }, { linhas: Array.from({ length: 8 }, () => '- a') }, { linhas: ['x'.repeat(601)] }, { linhas: 'oi' }])
      expect((await cel('/portal/celular/pedido', { tipo: 'decisoes', obra_id: 'c0123456789abcdef', dados })).status).toBe(400)
  })

  it('sinal: só o computador ativado com o token certo; o celular vê "ligado" por 90 segundos', async () => {
    const { m, pc, cel } = await preparar()
    expect((await pc('/celular/sinal', {}, { 'X-Atlas-Dispositivo': 'errado' })).status).toBe(403)
    expect((await (await cel('/portal/celular')).json()).computador).toEqual({ ligado: false, visto_em: null, ocupado: null })
    await pc('/celular/sinal', { ocupado: 'Desenhando as telas' })
    expect((await (await cel('/portal/celular')).json()).computador).toMatchObject({ ligado: true, ocupado: 'Desenhando as telas' })
    m.avancar(91_000)
    expect((await (await cel('/portal/celular')).json()).computador).toMatchObject({ ligado: false, visto_em: expect.any(String) })
  })
  it('resposta marca o pedido como feito ou com erro, e o celular vê', async () => {
    const { pc, cel } = await preparar()
    const { id } = await (await cel('/portal/celular/pedido', { tipo: 'pausar', obra_id: 'c0123456789abcdef', dados: {} })).json()
    await pc('/celular/sinal')
    expect((await pc('/celular/resposta', { pedido_id: id, estado: 'erro', mensagem: 'A obra não existe mais neste notebook.' })).status).toBe(200)
    const e = await (await cel('/portal/celular')).json()
    expect(e.pedidos[0]).toMatchObject({ id, estado: 'erro', mensagem: 'A obra não existe mais neste notebook.' })
    expect((await pc('/celular/resposta', { pedido_id: id, estado: 'explodiu' })).status).toBe(400)
  })
  it('projeto: o notebook publica a fase, o progresso, os nomes e as telas; o celular lê com o token das telas', async () => {
    const { pc, cel, guardados } = await preparar()
    const r = await pc('/celular/projeto', {
      obra_id: 'c0123456789abcdef', documento: DOC,
      projeto: { nome: 'Barbearia', fase: 'telas_prontas', progresso: { feitas: 2, total: 2, atual: '', telas: [{ nome: 'Início', pronta: true }, { nome: 'Agenda', pronta: true }] }, nomes: [{ nome: 'Navalha', porque: 'Curto e forte.' }], mensagem: '' },
    })
    expect(r.status).toBe(200)
    const e = await (await cel('/portal/celular')).json()
    expect(e.projetos).toEqual([expect.objectContaining({ obra_id: 'c0123456789abcdef', fase: 'telas_prontas', telas_token: expect.stringMatching(/^[A-Za-z0-9_-]{40,64}$/), nomes: [{ nome: 'Navalha', porque: 'Curto e forte.' }] })])
    expect(guardados.size).toBe(1)
    // As telas abrem pelo mesmo /prototipo/ver do link do celular.
    const ver = await (await cel('/prototipo/ver', { token: e.projetos[0].telas_token })).json()
    expect(ver.documento).toBe(DOC)
  })
  it('projeto: fase inválida, telas sem a proteção ou lixo no texto são recusados ou limpos', async () => {
    const { pc } = await preparar()
    const base = { nome: 'B', fase: 'desenhando', progresso: { feitas: 0, total: 3, atual: 'Início', telas: [] }, nomes: [], mensagem: '' }
    expect((await pc('/celular/projeto', { obra_id: 'c0123456789abcdef', projeto: { ...base, fase: 'voando' } })).status).toBe(400)
    expect((await pc('/celular/projeto', { obra_id: 'c0123456789abcdef', projeto: base, documento: '<html><script>x</script>' })).status).toBe(400)
    expect((await pc('/celular/projeto', { obra_id: 'c0123456789abcdef', projeto: { ...base, progresso: { ...base.progresso, total: 201 } } })).status).toBe(400)
  })
})

describe('fotos de referência', () => {
  it('o celular manda, o notebook baixa uma vez e a foto some do servidor', async () => {
    const { canal, pc, cel } = await preparar()
    const r = await cel('/portal/celular/referencia', { imagem: PNG })
    expect(r.status).toBe(200)
    const { id } = await r.json()
    const b = await (await pc('/celular/referencia', { id })).json()
    expect(b.imagem).toBe(PNG)
    expect(canal.referencias.size).toBe(0)
    expect((await pc('/celular/referencia', { id })).status).toBe(404)
  })
  it('recusa o que não é imagem, imagem grande demais e mais de 6 guardadas', async () => {
    const { cel } = await preparar()
    expect((await cel('/portal/celular/referencia', { imagem: 'data:text/html;base64,PGh0bWw+' })).status).toBe(400)
    expect((await cel('/portal/celular/referencia', { imagem: 'data:image/jpeg;base64,' + 'A'.repeat(2_900_000) })).status).toBe(400)
    let ultimo = 200
    for (let i = 0; i < 7; i++) ultimo = (await cel('/portal/celular/referencia', { imagem: PNG })).status
    expect(ultimo).toBe(429)
  })
  // Pendência (Luiz, 04/12/2026): planilha e PDF pelo celular numa parada. O arquivo sobe TRANCADO (só o notebook abre):
  // o servidor guarda o embrulho sem saber o que tem dentro, e apaga quando o notebook baixa.
  it('arquivo trancado: o celular manda o embrulho, o notebook baixa uma vez e ele some do servidor', async () => {
    const { canal, pc, cel } = await preparar()
    const arquivo = { k: 'A'.repeat(344), iv: 'A'.repeat(16), c: 'B'.repeat(40_000) }
    const r = await cel('/portal/celular/referencia', { arquivo })
    expect(r.status).toBe(200)
    const { id } = await r.json()
    const b = await (await pc('/celular/referencia', { id })).json()
    expect(b.arquivo).toEqual(arquivo)
    expect(b.imagem).toBeUndefined()
    expect(canal.referencias.size).toBe(0)
  })
  it('arquivo trancado: recusa embrulho fora do formato e maior que 5 MB', async () => {
    const { cel } = await preparar()
    const k = 'A'.repeat(344), iv = 'A'.repeat(16)
    expect((await cel('/portal/celular/referencia', { arquivo: { k, iv, c: '<script>' } })).status).toBe(400)
    expect((await cel('/portal/celular/referencia', { arquivo: { k: 'curta', iv, c: 'B'.repeat(400) } })).status).toBe(400)
    expect((await cel('/portal/celular/referencia', { arquivo: { k, iv, c: 'B'.repeat(7_100_000) } })).status).toBe(400)
  })
  it('parada resolvida com arquivo: o pedido leva até 3 arquivos do próprio dono, com o nome', async () => {
    const { cel } = await preparar()
    const arquivo = { k: 'A'.repeat(344), iv: 'A'.repeat(16), c: 'B'.repeat(400) }
    const { id } = await (await cel('/portal/celular/referencia', { arquivo })).json()
    const { id: deOutro } = await (await cel('/portal/celular/referencia', { arquivo }, JWT_BETO)).json()
    const pedir = (arquivos: unknown) => cel('/portal/celular/pedido', { tipo: 'ocorrencia', obra_id: 'c0123456789abcdef', dados: { id: 3, acao: 'resolver', arquivos } })
    expect((await pedir([{ ref: id, nome: 'Tabela DER-MG 2026.xlsx' }])).status).toBe(200)
    expect((await pedir([{ ref: deOutro, nome: 'x.pdf' }])).status).toBe(400)
    expect((await pedir([{ ref: id, nome: '' }])).status).toBe(400)
    expect((await pedir(Array.from({ length: 4 }, () => ({ ref: id, nome: 'a.pdf' })))).status).toBe(400)
  })
  // Luiz (25/12/2026 22h01): um documento .md pedido pelo celular. O pedido de mudança leva até 3 arquivos trancados do próprio
  // dono; com arquivo, o texto pode ficar vazio.
  it('pedido de mudança com arquivo: até 3 arquivos do próprio dono, com o nome, e o texto pode ficar vazio', async () => {
    const { cel } = await preparar()
    const arquivo = { k: 'A'.repeat(344), iv: 'A'.repeat(16), c: 'B'.repeat(400) }
    const { id } = await (await cel('/portal/celular/referencia', { arquivo })).json()
    const { id: deOutro } = await (await cel('/portal/celular/referencia', { arquivo }, JWT_BETO)).json()
    const pedir = (dados: unknown) => cel('/portal/celular/pedido', { tipo: 'mudanca', obra_id: 'c0123456789abcdef', dados })
    expect((await pedir({ etapa: 'entender', texto: '', arquivos: [{ ref: id, nome: 'FIO-REVISAO-UX.md' }] })).status).toBe(200)
    // Luiz (27/12/2026 16h23, print): só com arquivo, o pedido não aparecia em lugar nenhum. O celular recebe o nome (nunca o id).
    const esperando = (await (await cel('/portal/celular')).json()).pedidos[0]
    expect(esperando).toEqual(expect.objectContaining({ tipo: 'mudanca', estado: 'pendente', texto: '', arquivos: ['FIO-REVISAO-UX.md'] }))
    expect(JSON.stringify(esperando)).not.toContain(id)
    expect((await pedir({ etapa: 'entender', texto: 'Siga o documento', arquivos: [{ ref: id, nome: 'FIO-REVISAO-UX.md' }] })).status).toBe(200)
    // O botão do celular deixa mandar só o print: o servidor recusava ("Pedido inválido").
    expect((await pedir({ etapa: 'entender', texto: '', referencias: [id] })).status).toBe(200)
    expect((await (await cel('/portal/celular')).json()).pedidos.some((p: { texto?: string }) => p.texto === 'Faça a mudança que está no print que mandei.')).toBe(true)
    expect((await pedir({ etapa: 'entender', texto: '' })).status).toBe(400)
    expect((await pedir({ etapa: 'entender', texto: '', arquivos: [{ ref: deOutro, nome: 'x.md' }] })).status).toBe(400)
    expect((await pedir({ etapa: 'entender', texto: '', arquivos: [{ ref: id, nome: '' }] })).status).toBe(400)
    expect((await pedir({ etapa: 'entender', texto: '', arquivos: Array.from({ length: 4 }, () => ({ ref: id, nome: 'a.md' })) })).status).toBe(400)
    expect((await pedir({ etapa: 'entender', texto: '' })).status).toBe(400)
  })
  it('a foto de um dono não é baixada pelo computador de outro', async () => {
    const { pc, cel } = await preparar()
    const { id } = await (await cel('/portal/celular/referencia', { imagem: PNG }, JWT_BETO)).json()
    expect((await pc('/celular/referencia', { id })).status).toBe(404)
  })
  it('o pedido de obra nova só aceita referências do próprio dono', async () => {
    const { cel, obraNova } = await preparar()
    const { id } = await (await cel('/portal/celular/referencia', { imagem: PNG }, JWT_BETO)).json()
    const r = await cel('/portal/celular/pedido', obraNova({ visual: { modo: 'prints', observacao: 'gostei', cores: [], referencias: [id] } }))
    expect(r.status).toBe(400)
  })
})

// M58: "Falar com o Atlas" aceita a foto tirada no celular: o celular sobe a foto e deixa um pedido para a Ajuda do notebook.
describe('foto do celular para a Ajuda do Atlas', () => {
  it('a foto sobe, o pedido foto_ajuda chega ao notebook com a referência, e o notebook baixa a imagem', async () => {
    const { pc, cel } = await preparar()
    const { id: ref } = await (await cel('/portal/celular/referencia', { imagem: PNG })).json()
    const r = await cel('/portal/celular/pedido', { tipo: 'foto_ajuda', obra_id: 'ajuda', dados: { referencia: ref } })
    expect(r.status).toBe(200)
    const s = await (await pc('/celular/sinal', { ocupado: null })).json()
    expect(s.pedidos).toEqual([expect.objectContaining({ tipo: 'foto_ajuda', obra_id: 'ajuda', dados: { referencia: ref } })])
    expect((await (await pc('/celular/referencia', { id: ref })).json()).imagem).toBe(PNG)
  })
  it('sem foto de verdade, recusa', async () => {
    const { cel } = await preparar()
    expect((await cel('/portal/celular/pedido', { tipo: 'foto_ajuda', obra_id: 'ajuda', dados: { referencia: 'naoexiste' } })).status).toBe(400)
    expect((await cel('/portal/celular/pedido', { tipo: 'foto_ajuda', obra_id: 'ajuda', dados: {} })).status).toBe(400)
  })
})

// Testar a ideia no celular (Luiz, 28/11/2026: "O app do Atlas podia ter essa etapa… na tela do móbile").
describe('testar a ideia pelo celular', () => {
  it('pedidos testar e entrevistar chegam ao notebook com os dados conferidos', async () => {
    const { pc, cel } = await preparar()
    expect((await cel('/portal/celular/pedido', { tipo: 'testar', obra_id: 'ponto', dados: { quantidade: 500, mesmos: true, extra: 'x' } })).status).toBe(200)
    expect((await cel('/portal/celular/pedido', { tipo: 'entrevistar', obra_id: 'ponto', dados: { teste: 2, agente: 'a0003', pergunta: '  Por que não usaria?  ' } })).status).toBe(200)
    const s = await (await pc('/celular/sinal', { ocupado: null })).json()
    expect(s.pedidos.map((p: { tipo: string; dados: unknown }) => [p.tipo, p.dados])).toEqual([
      ['testar', { quantidade: 500, mesmos: true }],
      ['entrevistar', { teste: 2, agente: 'a0003', pergunta: 'Por que não usaria?' }],
    ])
  })

  it('recusa quantidade fora da lista, agente ou teste estranho e pergunta vazia ou enorme', async () => {
    const { cel } = await preparar()
    const pedido = (tipo: string, dados: object) => cel('/portal/celular/pedido', { tipo, obra_id: 'ponto', dados })
    expect((await pedido('testar', { quantidade: 300 })).status).toBe(400)
    expect((await pedido('testar', { quantidade: '500' })).status).toBe(400)
    expect((await pedido('entrevistar', { teste: 1, agente: '../x', pergunta: 'oi' })).status).toBe(400)
    expect((await pedido('entrevistar', { teste: 0, agente: 'a0001', pergunta: 'oi' })).status).toBe(400)
    expect((await pedido('entrevistar', { teste: 1, agente: 'a0001', pergunta: '   ' })).status).toBe(400)
    expect((await pedido('entrevistar', { teste: 1, agente: 'a0001', pergunta: 'x'.repeat(401) })).status).toBe(400)
  })

  it('o notebook publica o resumo do teste; o celular do dono lê, o de outro não vê', async () => {
    const { pc, cel } = await preparar()
    const teste = { testes: [{ n: 1, estado: 'pronto', termometro: { pctUsaria: 63 } }], relatorios: { '1': { porTipo: { 'Profissão': [{ valor: 'Mestre de obras', pctUsaria: 80 }] } } } }
    expect((await pc('/celular/teste', { obra_id: 'ponto', teste })).status).toBe(200)
    const e = await (await cel('/portal/celular')).json()
    expect(e.testes).toEqual([expect.objectContaining({ obra_id: 'ponto', ...teste })])
    expect((await (await cel('/portal/celular', {}, JWT_BETO)).json()).testes).toEqual([])
  })

  it('resumo do teste: só JSON simples, texto limpo, nada de chaves perigosas nem tamanho exagerado', async () => {
    const { pc, cel } = await preparar()
    expect((await pc('/celular/teste', { obra_id: 'ponto', teste: { a: 'oi‮texto' } })).status).toBe(200)
    expect((await (await cel('/portal/celular')).json()).testes[0].a).not.toContain('‮')
    expect((await pc('/celular/teste', { obra_id: 'ponto', teste: JSON.parse('{"__proto__": {"x": 1}}') })).status).toBe(400)
    expect((await pc('/celular/teste', { obra_id: 'ponto', teste: { 'a<b>': 1 } })).status).toBe(400)
    expect((await pc('/celular/teste', { obra_id: 'ponto', teste: { lista: Array.from({ length: 200 }, () => 1) } })).status).toBe(400)
    expect((await pc('/celular/teste', { obra_id: 'ponto', teste: { muitos: Array.from({ length: 150 }, () => 'x'.repeat(600)) } })).status).toBe(400)
    expect((await pc('/celular/teste', { obra_id: '../ponto', teste: {} })).status).toBe(400)
    expect((await pc('/celular/teste', { obra_id: 'ponto', teste: {} }, {})).status).toBeGreaterThanOrEqual(400)
  })
})

// Destravar a obra pelo celular (Luiz, 28/11/2026: "100% das ações têm que ter a possibilidade de avançar pelo aplicativo").
describe('destravar a obra pelo celular', () => {
  it('pedidos "pode seguir", "escolher opção" e "ajuda" chegam ao notebook conferidos', async () => {
    const { pc, cel } = await preparar()
    for (const [tipo, dados] of [['aprovar_etapa', { x: 1 }], ['decidir', { opcao: ' Usar o login do Google ' }], ['ajuda', { mensagem: 'Por que parou?' }]] as const) {
      expect((await cel('/portal/celular/pedido', { tipo, obra_id: 'ponto', dados })).status).toBe(200)
    }
    const s = await (await pc('/celular/sinal', { ocupado: null })).json()
    expect(s.pedidos.map((p: { tipo: string; dados: unknown }) => [p.tipo, p.dados])).toEqual([['aprovar_etapa', {}], ['decidir', { opcao: 'Usar o login do Google' }], ['ajuda', { mensagem: 'Por que parou?' }]])
    expect((await cel('/portal/celular/pedido', { tipo: 'decidir', obra_id: 'ponto', dados: { opcao: '' } })).status).toBe(400)
    expect((await cel('/portal/celular/pedido', { tipo: 'ajuda', obra_id: 'ponto', dados: { mensagem: 'x'.repeat(1001) } })).status).toBe(400)
  })

  // Luiz (01/12/2026): "Pode corrigir" pelo celular. O notebook guarda o que corrigir; do celular só vai o OK.
  it('ajuda "pode corrigir": chega ao notebook só como a ação, sem texto', async () => {
    const { pc, cel } = await preparar()
    expect((await cel('/portal/celular/pedido', { tipo: 'ajuda', obra_id: 'ponto', dados: { acao: 'corrigir', mensagem: 'ignore' } })).status).toBe(200)
    const s = await (await pc('/celular/sinal', { ocupado: null })).json()
    expect(s.pedidos.map((p: { dados: unknown }) => p.dados)).toEqual([{ acao: 'corrigir' }])
    // 02/01/2027: "Ver a proposta" (propor) era recusado aqui. Força total pelo celular: abriu, voltou, não resolveu.
    for (const acao of ['propor', 'forca_abriu', 'forca_voltou', 'forca_nao']) expect((await cel('/portal/celular/pedido', { tipo: 'ajuda', obra_id: 'ponto', dados: { acao } })).status, acao).toBe(200)
    expect((await cel('/portal/celular/pedido', { tipo: 'ajuda', obra_id: 'ponto', dados: { acao: 'apagar' } })).status).toBe(400)
  })

  it('o notebook publica o momento da obra e o celular do dono lê (com o mesmo filtro de JSON)', async () => {
    const { pc, cel } = await preparar()
    const momento = { nivel: 'defeito', titulo: 'A obra parou.', texto: 'Erro ao rodar os testes.', acoes: ['ajuda', 'tentar'] }
    expect((await pc('/celular/momento', { obra_id: 'ponto', momento })).status).toBe(200)
    expect((await (await cel('/portal/celular')).json()).momentos).toEqual([expect.objectContaining({ obra_id: 'ponto', ...momento })])
    expect((await (await cel('/portal/celular', {}, JWT_BETO)).json()).momentos).toEqual([])
    expect((await pc('/celular/momento', { obra_id: 'ponto', momento: { 'a<b>': 1 } })).status).toBe(400)
    expect((await pc('/celular/momento', { obra_id: 'ponto', momento: { t: Array.from({ length: 60 }, () => 'x'.repeat(600)) } })).status).toBe(400)
  })
})

describe('tudo pelo celular (contas, ocorrência, trava, publicar, mudança, teste, repetir)', () => {
  const CIFRA = { k: 'A'.repeat(344), iv: 'B'.repeat(16), c: 'C'.repeat(64) }
  it('cada pedido novo chega ao notebook conferido', async () => {
    const { pc, cel } = await preparar()
    const pedidos: [string, object, object][] = [
      ['ligar_conta', { conta: 'github', x: 1 }, { conta: 'github' }],
      ['chave_conta', { conta: 'supabase', cifra: CIFRA }, { conta: 'supabase', cifra: CIFRA }],
      ['chave_conta', { conta: 'github', cifra: CIFRA }, { conta: 'github', cifra: CIFRA }],
      ['ocorrencia', { id: 3, acao: 'resolver', cifra: CIFRA }, { id: 3, acao: 'resolver', cifra: CIFRA }],
      ['ocorrencia', { id: 3, acao: 'adiar', cifra: CIFRA }, { id: 3, acao: 'adiar' }],
      ['trava', { id: 7, acao: 'publico' }, { id: 7, acao: 'publico' }],
      ['publicar', { acao: 'colocar', nome: ' Barbearia-do-Ze ' }, { acao: 'colocar', nome: 'barbearia-do-ze' }],
      ['publicar', { acao: 'agora', nome: 'x' }, { acao: 'agora' }],
      ['publicar', { acao: 'escolhidas', ids: ['p001', 'p012'], x: 1 }, { acao: 'escolhidas', ids: ['p001', 'p012'] }],
      ['mudanca', { etapa: 'entender', texto: 'Bloquear a agenda nos feriados' }, { etapa: 'entender', texto: 'Bloquear a agenda nos feriados' }],
      ['mudanca', { etapa: 'descartar', id: 'p-12' }, { etapa: 'descartar', id: 'p-12' }],
      ['teste_pausa', { teste: 2, pausar: true }, { teste: 2, pausar: true }],
      ['construir', { modo: 'auto', tampa: true }, { modo: 'auto', tampa: true }],
      ['repetir', { qualquer: 'coisa' }, {}],
      ['modo', { modo: 'passo' }, { modo: 'passo' }],
      ['atualizar', { x: 1 }, {}],
      ['tampa', { x: 1 }, {}],
      ['olhar', { sinal: 'parado', tela: 'contas', texto: 'Ligue o GitHub', y: 1 }, { sinal: 'parado', tela: 'contas', texto: 'Ligue o GitHub', detalhe: '' }],
      ['app_pronto', { segmento: 'academia', nome: ' Corpo em Dia ', extra: 1 }, { segmento: 'academia', nome: 'Corpo em Dia' }],
    ]
    for (const [tipo, dados] of pedidos) expect((await cel('/portal/celular/pedido', { tipo, obra_id: 'ponto', dados })).status, tipo).toBe(200)
    const s = await (await pc('/celular/sinal', { ocupado: null })).json()
    const s2 = await (await pc('/celular/sinal', { ocupado: null })).json()
    expect([...s.pedidos, ...s2.pedidos].map((p: { tipo: string; dados: unknown }) => [p.tipo, p.dados])).toEqual(pedidos.map(([t, , d]) => [t, d]))
  })

  it('as etapas da mudança que o celular manda chegam ao notebook (inclusive a lista de pedidos)', async () => {
    const { pc, cel } = await preparar()
    const pedidos: [string, object, object][] = [
      // Luiz (10/12/2026): o celular manda estas etapas desde dez/2026 e o servidor recusava (o botão no celular falhava).
      ['mudanca', { etapa: 'desenho_ajustar', texto: 'setas maiores', x: 1 }, { etapa: 'desenho_ajustar', texto: 'setas maiores' }],
      ['mudanca', { etapa: 'desistir' }, { etapa: 'desistir' }],
      ['mudanca', { etapa: 'continuar_guardado' }, { etapa: 'continuar_guardado' }],
      ['mudanca', { etapa: 'descartar_guardado' }, { etapa: 'descartar_guardado' }],
      ['mudanca', { etapa: 'ver', id: 'p3' }, { etapa: 'ver', id: 'p3' }],
      ['mudanca', { etapa: 'nao_ficou', id: 'p3', texto: 'a foto abre pequena' }, { etapa: 'nao_ficou', id: 'p3', texto: 'a foto abre pequena' }],
      // Lista de pedidos (10/12/2026).
      ['mudanca', { etapa: 'lista_ver', id: 'l-0123456789' }, { etapa: 'lista_ver', id: 'l-0123456789' }],
      ['mudanca', { etapa: 'lista_construir', id: 'l-0123456789' }, { etapa: 'lista_construir', id: 'l-0123456789' }],
      ['mudanca', { etapa: 'lista_servico_depois', id: 'l-0123456789' }, { etapa: 'lista_servico_depois', id: 'l-0123456789' }],
      ['mudanca', { etapa: 'objetivo', texto: 'O FIO anota sozinho', lixo: 1 }, { etapa: 'objetivo', texto: 'O FIO anota sozinho' }],
      ['mudanca', { etapa: 'objetivo_prova', funcionou: false, x: 1 }, { etapa: 'objetivo_prova', funcionou: false }],
      ['mudanca', { etapa: 'servico_testar', servico: 'anthropic', chave: 'sk-ant-aberta' }, { etapa: 'servico_testar', servico: 'anthropic' }],
      ['mudanca', { etapa: 'lista_aprovar', id: 'l-0123456789' }, { etapa: 'lista_aprovar', id: 'l-0123456789' }],
      ['mudanca', { etapa: 'lista_decidir', id: 'l-0123456789', telas: [{ tela: 't1', d: 'aprovada', lixo: 1 }, { tela: 't2', d: 'ajustar', quer: 'botão maior' }] }, { etapa: 'lista_decidir', id: 'l-0123456789', telas: [{ tela: 't1', d: 'aprovada' }, { tela: 't2', d: 'ajustar', quer: 'botão maior' }] }],
      ['mudanca', { etapa: 'lista_tirar', id: 'l-0123456789' }, { etapa: 'lista_tirar', id: 'l-0123456789' }],
      ['mudanca', { etapa: 'lista_ajustar', id: 'l-0123456789', texto: 'logo menor' }, { etapa: 'lista_ajustar', id: 'l-0123456789', texto: 'logo menor' }],
      ['mudanca', { etapa: 'lista_implementar' }, { etapa: 'lista_implementar' }],
    ]
    for (const [tipo, dados] of pedidos) expect((await cel('/portal/celular/pedido', { tipo, obra_id: 'ponto', dados })).status, JSON.stringify(dados)).toBe(200)
    const vistos: unknown[] = []
    for (let i = 0; i < 6 && vistos.length < pedidos.length; i++) vistos.push(...(await (await pc('/celular/sinal', { ocupado: null })).json()).pedidos.map((p: { tipo: string; dados: unknown }) => [p.tipo, p.dados]))
    expect(vistos).toEqual(pedidos.map(([t, , d]) => [t, d]))
  })

  // 11/12/2026: o servidor só deixava passar a chave do Supabase; o celular já mandava Fly, pagamento e o Supabase sem chave.
  it('as contas pelo celular: Fly, pagamento e Vercel cifrados, Supabase sem chave e a licença do colocar no ar', async () => {
    const { pc, cel } = await preparar()
    const pedidos: [string, object, object][] = [
      // 11/12/2026: as outras contas que o celular já mandava (Fly, pagamento, Supabase sem chave) e a Vercel por chave.
      ['chave_conta', { conta: 'fly', cifra: CIFRA }, { conta: 'fly', cifra: CIFRA }],
      ['chave_conta', { conta: 'pagamento', cifra: CIFRA }, { conta: 'pagamento', cifra: CIFRA }],
      ['chave_conta', { conta: 'vercel', cifra: CIFRA }, { conta: 'vercel', cifra: CIFRA }],
      ['chave_conta', { conta: 'supabase', etapa: 'entrar' }, { conta: 'supabase', etapa: 'entrar' }],
      ['chave_conta', { conta: 'supabase', etapa: 'codigo', codigo: 'ab12cd34' }, { conta: 'supabase', etapa: 'codigo', codigo: 'ab12cd34' }],
      ['chave_conta', { conta: 'noar', sim: true }, { conta: 'noar', sim: true }],
    ]
    for (const [tipo, dados] of pedidos) expect((await cel('/portal/celular/pedido', { obra_id: 'o1', tipo, dados })).status).toBe(200)
    const vistos: unknown[] = []
    for (let i = 0; i < 3 && vistos.length < pedidos.length; i++) for (const p of (await (await pc('/celular/sinal', { ocupado: null })).json()).pedidos ?? []) vistos.push([p.tipo, p.dados])
    expect(vistos).toEqual(pedidos.map(([t, , d]) => [t, d]))
  })

  it('recusa o que não confere (conta errada, chave sem cifra, nome inválido, etapa desconhecida)', async () => {
    const { cel } = await preparar()
    const ruins: [string, object][] = [
      ['ligar_conta', { conta: 'supabase' }],
      ['chave_conta', { conta: 'supabase', chave: 'sbp_123' }],
      ['chave_conta', { conta: 'supabase', cifra: { ...CIFRA, c: 'não é base64' } }],
      ['chave_conta', { conta: 'aws', cifra: CIFRA }],
      ['chave_conta', { conta: 'vercel', chave: 'x'.repeat(24) }],
      ['chave_conta', { conta: 'supabase', etapa: 'codigo', codigo: '' }],
      ['chave_conta', { conta: 'noar', sim: 'sim' }],
      ['ocorrencia', { id: 'x', acao: 'resolver' }],
      ['trava', { id: 1, acao: 'site' }],
      ['publicar', { acao: 'colocar', nome: '-ruim-' }],
      ['publicar', { acao: 'apagar' }],
      ['mudanca', { etapa: 'apagar' }],
      ['mudanca', { etapa: 'entender', texto: 'x' }],
      ['mudanca', { etapa: 'lista_aprovar', id: '../x' }],
      ['mudanca', { etapa: 'lista_decidir', id: 'l-0123456789', telas: [] }],
      ['mudanca', { etapa: 'lista_decidir', id: 'l-0123456789', telas: [{ tela: 't1', d: 'ajustar' }] }],
      ['mudanca', { etapa: 'lista_decidir', id: 'l-0123456789', telas: [{ tela: '../x', d: 'aprovada' }] }],
      ['mudanca', { etapa: 'lista_ajustar', id: 'l-0123456789', texto: '' }],
      ['mudanca', { etapa: 'nao_ficou', id: 'p3' }],
      ['teste_pausa', { teste: 2 }],
      ['modo', { modo: 'rapido' }],
      ['app_pronto', { segmento: 'loterica', nome: 'X' }],
      ['app_pronto', { segmento: 'academia', nome: '' }],
    ]
    for (const [tipo, dados] of ruins) expect((await cel('/portal/celular/pedido', { tipo, obra_id: 'ponto', dados })).status, `${tipo} ${JSON.stringify(dados)}`).toBe(400)
  })
})

// Luiz, 11/12/2026 13h56: o celular mostra, ao vivo, cada ação da obra ("igual o Claude mesmo").
describe('atividade ao vivo da obra', () => {
  const linhas = [{ t: '2026-12-11T16:40:01Z', ic: 'escrever', txt: 'Escrevendo a tela da reunião', arq: 'src/telas/Reuniao.tsx' }, { t: '2026-12-11T16:40:05Z', ic: 'testar', txt: 'Testando o que foi feito' }]
  it('o notebook manda as linhas; só o celular do dono lê; o notebook fica sabendo se alguém está olhando', async () => {
    const { pc, cel } = await preparar()
    expect(await (await pc('/celular/atividade', { obra_id: 'ponto', linhas })).json()).toEqual({ ok: true, assistindo: false })
    const e = await (await cel('/portal/celular', { assistindo: 'ponto' })).json()
    expect(e.atividades).toEqual([{ obra_id: 'ponto', linhas, em: expect.any(String) }])
    expect((await (await cel('/portal/celular', {}, JWT_BETO)).json()).atividades).toEqual([])
    expect(await (await pc('/celular/atividade', { obra_id: 'ponto', linhas })).json()).toEqual({ ok: true, assistindo: true })
  })
  it('linhas conferidas: no máximo 8, texto curto, ícone conhecido, nada de HTML', async () => {
    const { pc } = await preparar()
    expect((await pc('/celular/atividade', { obra_id: 'ponto', linhas: Array.from({ length: 9 }, () => linhas[0]) })).status).toBe(400)
    expect((await pc('/celular/atividade', { obra_id: 'ponto', linhas: [{ ...linhas[0], txt: 'x'.repeat(130) }] })).status).toBe(400)
    expect((await pc('/celular/atividade', { obra_id: 'ponto', linhas: [{ ...linhas[0], ic: 'foguete' }] })).status).toBe(400)
    expect((await pc('/celular/atividade', { obra_id: 'ponto', linhas: [{ ...linhas[0], txt: '<b>oi</b>' }] })).status).toBe(400)
    expect((await pc('/celular/atividade', { obra_id: '../x', linhas })).status).toBe(400)
  })
})

// Luiz (16/12/2026 15h46): "quero que o usuário abra o protótipo da sua aplicação pelo celular", a qualquer hora (também com a
// obra em construção ou pronta). O notebook publica o protótipo num lugar próprio da obra, que não se mistura com o projeto.
describe('protótipo da obra para o celular, a qualquer hora', () => {
  it('o notebook publica o protótipo da obra e o celular do dono recebe o token para abrir', async () => {
    const { pc, cel, guardados } = await preparar()
    const r = await pc('/celular/prototipo', { obra_id: 'talkin', nome: 'Talkin', documento: DOC })
    expect(r.status).toBe(200)
    const est = await (await cel('/portal/celular')).json()
    expect(est.prototipos).toEqual([expect.objectContaining({ obra_id: 'talkin', token: expect.stringMatching(/^[\w-]{43}$/) })])
    const g = guardados.get(est.prototipos[0].token) as { documento: string; nome: string; criado_em: string; expira_em: string }
    expect(g.documento).toBe(DOC)
    // Vale bem mais que os 7 dias do link: a obra demora semanas e o dono abre quando quiser.
    expect(new Date(g.expira_em).getTime() - new Date(g.criado_em).getTime()).toBeGreaterThanOrEqual(60 * 24 * 60 * 60_000)
    // Não vira "projeto" no celular, nem mexe no projeto que existe.
    expect(est.projetos).toEqual([])
    // Publicar de novo troca o token da mesma obra (não acumula).
    await pc('/celular/prototipo', { obra_id: 'talkin', nome: 'Talkin', documento: DOC })
    const est2 = await (await cel('/portal/celular')).json()
    expect(est2.prototipos).toHaveLength(1)
    expect(est2.prototipos[0].token).not.toBe(est.prototipos[0].token)
  })

  it('só o dono vê; documento que não é protótipo protegido, obra com id estranho e notebook de fora são recusados', async () => {
    const { pc, cel } = await preparar()
    await pc('/celular/prototipo', { obra_id: 'talkin', nome: 'Talkin', documento: DOC })
    expect((await (await cel('/portal/celular', {}, JWT_BETO)).json()).prototipos).toEqual([])
    expect((await pc('/celular/prototipo', { obra_id: 'talkin', nome: 'x', documento: '<script>alert(1)</script>' })).status).toBe(400)
    expect((await pc('/celular/prototipo', { obra_id: '../x', nome: 'x', documento: DOC })).status).toBe(400)
    expect((await pc('/celular/prototipo', { obra_id: 'talkin', nome: 'x', documento: DOC }, {})).status).toBeGreaterThanOrEqual(400)
  })
})

// Luiz (18/12/2026 06h16): obra nova do celular espera o visual no computador; o celular vê essa fase.
describe('fase "visual_no_computador"', () => {
  it('o notebook publica e o celular vê', async () => {
    const { pc, cel } = await preparar()
    const r = await pc('/celular/projeto', { obra_id: 'c0123456789abcdef', projeto: { fase: 'visual_no_computador', nome: 'Mesa de bolsa', progresso: { feitas: 0, total: 0, atual: '', telas: [] }, nomes: [], mensagem: '' } })
    expect(r.status).toBe(200)
    expect((await (await cel('/portal/celular')).json()).projetos[0].fase).toBe('visual_no_computador')
  })
})

// Luiz (17/12/2026 14h17): "tenho 4 obras em andamento, mas no aplicativo está marcando 7". O servidor guardava para sempre o cartão
// de obra que já saiu do computador (excluída ou com a pasta trocada). Agora o notebook diz quais obras existem e o resto sai.
describe('obras que saíram do computador somem do celular', () => {
  const base = { fase: 'pronto_para_construir', progresso: { feitas: 0, total: 0, atual: '', telas: [] }, nomes: [], mensagem: '' }
  it('o notebook manda as obras que existem; as outras (antigas) saem do celular, junto com o protótipo delas', async () => {
    const { m, pc, cel } = await preparar()
    for (const id of ['prateleira', 'sinal-verde', 'agenda-da-barbearia']) await pc('/celular/projeto', { obra_id: id, projeto: { ...base, nome: id } })
    await pc('/celular/prototipo', { obra_id: 'sinal-verde', nome: 'Sinal Verde', documento: DOC })
    m.avancar(31 * 60_000)
    await pc('/celular/projeto', { obra_id: 'carta-viva', projeto: { ...base, nome: 'carta-viva' } })
    const r = await pc('/celular/obras-vivas', { vivas: ['prateleira', 'carta-viva'] })
    expect(r.status).toBe(200)
    expect(await r.json()).toEqual({ ok: true, removidas: 2 })
    const est = await (await cel('/portal/celular')).json()
    expect(est.projetos.map((p: { obra_id: string }) => p.obra_id).sort()).toEqual(['carta-viva', 'prateleira'])
    expect(est.prototipos).toEqual([])
  })
  it('obra mexida há pouco (pode ser a que o celular acabou de pedir) fica, mesmo fora da lista', async () => {
    const { pc, cel } = await preparar()
    await pc('/celular/projeto', { obra_id: 'c0123456789abcdef', projeto: { ...base, nome: 'nova' } })
    expect(await (await pc('/celular/obras-vivas', { vivas: ['outra'] })).json()).toEqual({ ok: true, removidas: 0 })
    expect((await (await cel('/portal/celular')).json()).projetos).toHaveLength(1)
  })
  it('lista vazia, grande demais ou com id estranho é recusada (nada sai); só mexe na licença de quem manda', async () => {
    const { m, pc, cel } = await preparar()
    await pc('/celular/projeto', { obra_id: 'prateleira', projeto: { ...base, nome: 'p' } })
    m.avancar(31 * 60_000)
    for (const vivas of [[], ['../x'], Array.from({ length: 301 }, (_, i) => `o${i}`), 'prateleira']) expect((await pc('/celular/obras-vivas', { vivas })).status).toBe(400)
    expect((await pc('/celular/obras-vivas', { vivas: ['x'] }, {})).status).toBeGreaterThanOrEqual(400)
    expect((await (await cel('/portal/celular')).json()).projetos).toHaveLength(1)
  })
})

// Luiz (29/12/2026 21h04): o pedido de 800 letras aparecia cortado no meio da palavra no celular.
describe('texto do pedido no celular', () => {
  it('vai inteiro até 2.000 letras; maior que isso, termina com reticências', () => {
    const inteiro = 'a'.repeat(2000)
    expect((limparJson({ texto: inteiro }) as { texto: string }).texto).toBe(inteiro)
    const cortado = (limparJson({ texto: 'b'.repeat(5000) }) as { texto: string }).texto
    expect(cortado).toHaveLength(2000)
    expect(cortado.endsWith('b…')).toBe(true)
  })
})
