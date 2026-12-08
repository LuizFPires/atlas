// @vitest-environment node
// M96 partes 6 a 9 — minutos do GitHub (telas 2 e 4), código aberto por um tempo (tela 5), devolver ao computador (tela 6) e o
// jeito de trabalhar trocado em Conta (computador ou celular).
import { generateKeyPairSync } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { tratar } from '../functions/_shared/http.ts'
import { criarCanalCelularMemoria, criarCanalNuvemMemoria, criarCanalVezMemoria } from '../functions/_shared/memoria.ts'
import { MINUTOS_PARAR, fimDoAberto, podeDarPartida } from '../functions/_shared/nuvem-minutos.ts'
import { TOKEN } from './helpers.ts'
import { chamar, comDoisClientes, JWT_ANA } from './helpers-portal.ts'

const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 })
const PEM = privateKey.export({ type: 'pkcs1', format: 'pem' }) as string

async function preparar() {
  const m = await comDoisClientes()
  const nuvem = criarCanalNuvemMemoria(); const vez = criarCanalVezMemoria(); const celular = criarCanalCelularMemoria()
  const github: { url: string; metodo: string; corpo: string | null }[] = []
  const app = { id: '123', nome: 'atlas-ia', chave: PEM, buscar: async (url: string, init?: RequestInit) => {
    github.push({ url, metodo: init?.method ?? 'GET', corpo: (init?.body as string) ?? null })
    if (url.endsWith('/installation')) return new Response(JSON.stringify({ id: 99 }), { status: 200 })
    if (url.endsWith('/access_tokens')) return new Response(JSON.stringify({ token: 'ghs_curta' }), { status: 201 })
    if (init?.method === 'PATCH') return new Response('{}', { status: 200 })
    return new Response(null, { status: 204 })
  } }
  let agora = m.deps.agora()
  const c = m.ctx({ nuvem, vez, celular, githubApp: app, deps: { ...m.deps, agora: () => agora } })
  const pc = async (rota: string, corpo: object = {}) => tratar(c, new Request(`https://x.test/functions/v1/api${rota}`, { method: 'POST', headers: { 'X-Atlas-Dispositivo': TOKEN }, body: JSON.stringify({ email: 'ana@loja.com', computador_hash: 'a'.repeat(64), ...corpo }) }))
  const { chave, obra_id } = await (await pc('/nuvem/ligar', { repo: 'ana/agenda', obra_celular: 'agenda' })).json()
  const maquina = (rota: string, corpo: object = {}) => tratar(c, new Request(`https://x.test/functions/v1/api${rota}`, { method: 'POST', headers: { 'X-Atlas-Nuvem': chave }, body: JSON.stringify(corpo) }))
  const cel = (rota: string, corpo?: object) => chamar(c, rota, JWT_ANA, corpo)
  const dispatches = () => github.filter((g) => g.url.endsWith('/dispatches')).map((g) => JSON.parse(g.corpo!).event_type)
  const visibilidade = () => github.filter((g) => g.metodo === 'PATCH').map((g) => JSON.parse(g.corpo!).private)
  return { m, nuvem, pc, maquina, cel, obra_id, dispatches, visibilidade, mudarAgora: (ms: number) => { agora = new Date(agora.getTime() + ms) }, agora: () => agora }
}
const noCelular = async (cel: (r: string, c?: object) => Promise<Response>) => ((await (await cel('/portal/celular')).json()).nuvem ?? [])[0]

describe('regra dos minutos (pura)', () => {
  const base = { licenca_id: 'l1', obra_id: 'g' + '0'.repeat(32), repo: 'ana/agenda', chave_hash: 'x', ligada_em: new Date() }
  const agora = new Date('2026-12-20T12:00:00Z')
  it('sem saber os minutos, ou com minutos sobrando: pode dar a partida', () => {
    expect(podeDarPartida(base, agora)).toEqual({ ok: true })
    expect(podeDarPartida({ ...base, minutos_sobrando: 500 }, agora)).toEqual({ ok: true })
  })
  it(`com menos de ${MINUTOS_PARAR} minutos: espera, a não ser que o dono tenha comprado minutos ou aberto o código`, () => {
    expect(podeDarPartida({ ...base, minutos_sobrando: 10 }, agora)).toEqual({ ok: false, motivo: 'sem-minutos' })
    expect(podeDarPartida({ ...base, minutos_sobrando: 10, escolha: 'esperar-renovar' }, agora)).toEqual({ ok: false, motivo: 'sem-minutos' })
    expect(podeDarPartida({ ...base, minutos_sobrando: 10, escolha: 'comprar' }, agora)).toEqual({ ok: true })
    expect(podeDarPartida({ ...base, minutos_sobrando: 10, aberto_ate: new Date('2027-01-01T03:00:00Z') }, agora)).toEqual({ ok: true })
  })
  it('"só com o computador": nunca dá a partida', () => {
    expect(podeDarPartida({ ...base, pausada: true }, agora)).toEqual({ ok: false, motivo: 'pausada' })
  })
  it('o código aberto fecha dia 1º (meia-noite de Brasília) do mês que os minutos renovam', () => {
    expect(fimDoAberto('2027-01-01', agora).toISOString()).toBe('2027-01-01T03:00:00.000Z')
    expect(fimDoAberto(null, agora).toISOString()).toBe('2027-01-01T03:00:00.000Z')
  })
})

describe('minutos do GitHub (o computador conta e o celular vê)', () => {
  it('o computador manda o saldo; o celular recebe os minutos de cada obra', async () => {
    const { pc, cel, obra_id } = await preparar()
    expect(await (await pc('/nuvem/minutos', { obra_id, sobrando: 1420, total: 2000, renova: '2027-01-01', estimado: false })).json()).toEqual({ ok: true, pausada: false })
    expect(await noCelular(cel)).toMatchObject({ obra_id: 'agenda', minutos: { sobrando: 1420, total: 2000, renova: '2027-01-01', estimado: false } })
  })
  it('números absurdos não entram', async () => {
    const { pc, obra_id } = await preparar()
    expect((await pc('/nuvem/minutos', { obra_id, sobrando: -5, total: 2000, renova: '2027-01-01' })).status).toBe(400)
    expect((await pc('/nuvem/minutos', { obra_id, sobrando: 10, total: 2000, renova: 'amanhã' })).status).toBe(400)
  })
  it('acabando e sem escolha: o pedido do celular NÃO dá a partida (espera o computador, o recomendado)', async () => {
    const { pc, cel, obra_id, dispatches } = await preparar()
    await pc('/nuvem/minutos', { obra_id, sobrando: 10, total: 2000, renova: '2027-01-01' })
    expect(await (await cel('/portal/celular/pedido', { tipo: 'continuar', obra_id: 'agenda', dados: {} })).json()).not.toHaveProperty('nuvem')
    expect(dispatches()).toEqual([])
  })
  it('"Comprar minutos no GitHub": a nuvem volta a dar a partida', async () => {
    const { pc, cel, obra_id, dispatches } = await preparar()
    await pc('/nuvem/minutos', { obra_id, sobrando: 10, total: 2000, renova: '2027-01-01' })
    expect((await cel('/portal/celular/nuvem', { obra_id: 'agenda', acao: 'escolher', escolha: 'comprar' })).status).toBe(200)
    expect(await noCelular(cel)).toMatchObject({ escolha: 'comprar' })
    expect(await (await cel('/portal/celular/pedido', { tipo: 'continuar', obra_id: 'agenda', dados: {} })).json()).toMatchObject({ nuvem: 'partida' })
    expect(dispatches()).toEqual(['atlas-nuvem'])
  })
  it('escolha desconhecida ou obra de outro dono: recusado', async () => {
    const { cel } = await preparar()
    expect((await cel('/portal/celular/nuvem', { obra_id: 'agenda', acao: 'escolher', escolha: 'apagar' })).status).toBe(400)
    expect((await cel('/portal/celular/nuvem', { obra_id: 'outra', acao: 'escolher', escolha: 'comprar' })).status).toBe(404)
  })
})

describe('código aberto por um tempo (tela 5)', () => {
  it('sem o "Entendi": não abre', async () => {
    const { cel, dispatches } = await preparar()
    expect((await cel('/portal/celular/nuvem', { obra_id: 'agenda', acao: 'abrir' })).status).toBe(400)
    expect(dispatches()).toEqual([])
  })
  it('com o "Entendi": a nuvem confere as senhas primeiro; limpo, o repositório fica público até dia 1º', async () => {
    const { pc, cel, maquina, obra_id, dispatches, visibilidade } = await preparar()
    await pc('/nuvem/minutos', { obra_id, sobrando: 0, total: 2000, renova: '2027-01-01' })
    expect(await (await cel('/portal/celular/nuvem', { obra_id: 'agenda', acao: 'abrir', entendi: true })).json()).toMatchObject({ conferindo: true })
    expect(dispatches()).toEqual(['atlas-nuvem-abrir'])
    expect(await noCelular(cel)).toMatchObject({ aberto: { conferindo: true } })
    const r = await (await maquina('/nuvem/maquina/abrir', { limpo: true })).json()
    expect(r).toEqual({ aberto_ate: '2027-01-01T03:00:00.000Z' })
    expect(visibilidade()).toEqual([false])
    expect(await noCelular(cel)).toMatchObject({ aberto: { ate: '2027-01-01T03:00:00.000Z' } })
    // Aberto: código público não gasta minutos, então a partida volta a valer mesmo com 0 minutos.
    await cel('/portal/celular/pedido', { tipo: 'continuar', obra_id: 'agenda', dados: {} })
    expect(dispatches()).toEqual(['atlas-nuvem-abrir', 'atlas-nuvem'])
  })
  it('achou senha no código: não abre e o celular diz por quê', async () => {
    const { cel, maquina, visibilidade } = await preparar()
    await cel('/portal/celular/nuvem', { obra_id: 'agenda', acao: 'abrir', entendi: true })
    await maquina('/nuvem/maquina/abrir', { limpo: false })
    expect(visibilidade()).toEqual([])
    expect(await noCelular(cel)).toMatchObject({ aberto: { bloqueado: true } })
  })
  it('a máquina não abre o que o dono não pediu', async () => {
    const { maquina, visibilidade } = await preparar()
    expect((await maquina('/nuvem/maquina/abrir', { limpo: true })).status).toBe(409)
    expect(visibilidade()).toEqual([])
  })
  it('fecha: pelo botão, quando o computador liga ou quando chega o dia 1º', async () => {
    const { pc, cel, maquina, obra_id, visibilidade, mudarAgora } = await preparar()
    const abrir = async () => { await cel('/portal/celular/nuvem', { obra_id: 'agenda', acao: 'abrir', entendi: true }); await maquina('/nuvem/maquina/abrir', { limpo: true }) }
    await abrir()
    await cel('/portal/celular/nuvem', { obra_id: 'agenda', acao: 'fechar' })
    expect(visibilidade()).toEqual([false, true])
    expect(await noCelular(cel)).not.toHaveProperty('aberto')
    await abrir()
    await pc('/nuvem/vez/pegar', { obra_id, lugar: 'computador' })
    expect(visibilidade()).toEqual([false, true, false, true])
    await abrir()
    mudarAgora(40 * 24 * 60 * 60_000)
    await cel('/portal/celular')
    expect(visibilidade()).toEqual([false, true, false, true, false, true])
  })
})

describe('devolver ao computador (tela 6)', () => {
  it('a nuvem com a obra e o computador liga: o celular vê "voltando para o computador"', async () => {
    const { pc, cel, maquina, obra_id } = await preparar()
    await maquina('/nuvem/maquina/vez/pegar')
    await pc('/nuvem/vez/pegar', { obra_id, lugar: 'computador' })
    expect(await noCelular(cel)).toMatchObject({ com: 'nuvem', devolvendo: true })
    expect(await (await pc('/nuvem/vez/ver', { obra_id, lugar: 'computador' })).json()).toMatchObject({ com: 'nuvem', devolvendo: true })
  })
})

describe('o jeito de trabalhar (Conta, no computador e no celular)', () => {
  it('"Só com o computador ligado": o celular não dá a partida; voltar para a nuvem libera', async () => {
    const { cel, dispatches } = await preparar()
    expect((await cel('/portal/celular/nuvem', { acao: 'jeito', jeito: 'computador' })).status).toBe(200)
    expect(await noCelular(cel)).toMatchObject({ pausada: true })
    await cel('/portal/celular/pedido', { tipo: 'continuar', obra_id: 'agenda', dados: {} })
    expect(dispatches()).toEqual([])
    await cel('/portal/celular/nuvem', { acao: 'jeito', jeito: 'nuvem' })
    await cel('/portal/celular/pedido', { tipo: 'continuar', obra_id: 'agenda', dados: {} })
    expect(dispatches()).toEqual(['atlas-nuvem'])
  })
  it('obra ligada depois do "só com o computador" nasce do mesmo jeito', async () => {
    const { pc, cel } = await preparar()
    await cel('/portal/celular/nuvem', { acao: 'jeito', jeito: 'computador' })
    await pc('/nuvem/ligar', { repo: 'ana/loja', obra_celular: 'loja' })
    const e = await (await cel('/portal/celular')).json()
    expect(e.nuvem.find((n: { obra_id: string }) => n.obra_id === 'loja')).toMatchObject({ pausada: true })
  })
  it('o computador também troca (mesma regra)', async () => {
    const { pc, cel } = await preparar()
    expect((await pc('/nuvem/jeito', { jeito: 'computador' })).status).toBe(200)
    expect(await noCelular(cel)).toMatchObject({ pausada: true })
    // O computador fica sabendo na próxima conta dos minutos.
    expect(await (await pc('/nuvem/minutos', { obra_id: (await (await pc('/nuvem/ligar', { repo: 'ana/agenda', obra_celular: 'agenda' })).json()).obra_id, sobrando: 9, total: 2000, renova: '2027-01-01' })).json()).toEqual({ ok: true, pausada: true })
  })
})
