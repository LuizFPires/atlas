// @vitest-environment node
// M96 — a vez da obra: só um lugar trabalha por vez (o computador do dono ou a nuvem do GitHub dele).
// O servidor guarda só QUEM está com a obra e desde quando; o código nunca passa por aqui.
import { describe, expect, it } from 'vitest'
import { tratar } from '../functions/_shared/http.ts'
import { criarCanalVezMemoria } from '../functions/_shared/memoria.ts'
import { decidirPegar, VEZ_VALIDA_MS } from '../functions/_shared/vez.ts'
import { TOKEN } from './helpers.ts'
import { comDoisClientes } from './helpers-portal.ts'

const OBRA = 'c0123456789abcdef'

async function preparar() {
  const m = await comDoisClientes()
  const vez = criarCanalVezMemoria()
  let agora = m.deps.agora()
  const c = m.ctx({ vez, deps: { ...m.deps, agora: () => agora } })
  const pc = (rota: string, corpo: object = {}, h: Record<string, string> = { 'X-Atlas-Dispositivo': TOKEN }) =>
    tratar(c, new Request(`https://x.test/functions/v1/api${rota}`, { method: 'POST', headers: h, body: JSON.stringify({ email: 'ana@loja.com', computador_hash: 'a'.repeat(64), obra_id: OBRA, ...corpo }) }))
  const passar = (ms: number) => { agora = new Date(agora.getTime() + ms) }
  return { m, vez, pc, passar, agoraFn: () => agora }
}

describe('decidirPegar (regra pura)', () => {
  const t0 = new Date('2026-12-07T12:00:00Z')
  const daqui = (ms: number) => new Date(t0.getTime() + ms)
  it('ninguém com a obra: quem pede pega', () => {
    expect(decidirPegar(null, 'computador', t0)).toEqual({ pega: true, vez: { lugar: 'computador', desde: t0, batida: t0, devolver: false } })
  })
  it('o mesmo lugar pedindo de novo continua com a obra (mantém o "desde")', () => {
    const atual = { lugar: 'nuvem' as const, desde: t0, batida: t0, devolver: false }
    expect(decidirPegar(atual, 'nuvem', daqui(60_000))).toEqual({ pega: true, vez: { lugar: 'nuvem', desde: t0, batida: daqui(60_000), devolver: false } })
  })
  it('a nuvem com a obra e o computador pede: não pega, e a nuvem fica avisada para devolver no fim do passo', () => {
    const atual = { lugar: 'nuvem' as const, desde: t0, batida: t0, devolver: false }
    expect(decidirPegar(atual, 'computador', daqui(30_000))).toEqual({ pega: false, com: 'nuvem', vez: { ...atual, devolver: true } })
  })
  it('o computador com a obra e a nuvem pede: não pega e nada muda', () => {
    const atual = { lugar: 'computador' as const, desde: t0, batida: t0, devolver: false }
    expect(decidirPegar(atual, 'nuvem', daqui(30_000))).toEqual({ pega: false, com: 'computador', vez: atual })
  })
  it('quem estava com a obra sumiu (sem bater o ponto) por mais que o limite: o outro pega', () => {
    const atual = { lugar: 'computador' as const, desde: t0, batida: t0, devolver: false }
    expect(decidirPegar(atual, 'nuvem', daqui(VEZ_VALIDA_MS + 1))).toMatchObject({ pega: true, vez: { lugar: 'nuvem' } })
  })
})

describe('rotas da vez (computador)', () => {
  it('pegar, bater o ponto e soltar', async () => {
    const { pc } = await preparar()
    expect(await (await pc('/nuvem/vez/pegar', { lugar: 'computador' })).json()).toEqual({ pega: true, com: 'computador', devolver: false })
    expect(await (await pc('/nuvem/vez/bater', { lugar: 'computador' })).json()).toEqual({ com_a_obra: true, devolver: false })
    expect(await (await pc('/nuvem/vez/soltar', { lugar: 'computador' })).json()).toEqual({ ok: true })
    expect(await (await pc('/nuvem/vez/bater', { lugar: 'computador' })).json()).toEqual({ com_a_obra: false, devolver: false })
  })
  it('com a nuvem trabalhando, o computador espera e a nuvem fica sabendo que deve devolver', async () => {
    const { vez, pc, m } = await preparar()
    const lic = m.store.licencas[0].id
    vez.dados.set(`${lic}:${OBRA}`, { lugar: 'nuvem', desde: m.deps.agora(), batida: m.deps.agora(), devolver: false })
    expect(await (await pc('/nuvem/vez/pegar', { lugar: 'computador' })).json()).toEqual({ pega: false, com: 'nuvem', devolver: true })
    expect(vez.dados.get(`${lic}:${OBRA}`)?.devolver).toBe(true)
  })
  it('soltar só vale para quem está com a obra', async () => {
    const { vez, pc, m } = await preparar()
    const lic = m.store.licencas[0].id
    vez.dados.set(`${lic}:${OBRA}`, { lugar: 'nuvem', desde: m.deps.agora(), batida: m.deps.agora(), devolver: false })
    await pc('/nuvem/vez/soltar', { lugar: 'computador' })
    expect(vez.dados.get(`${lic}:${OBRA}`)?.lugar).toBe('nuvem')
  })
  it('recusa lugar ou obra inválidos e computador sem licença', async () => {
    const { pc } = await preparar()
    expect((await pc('/nuvem/vez/pegar', { lugar: 'marte' })).status).toBe(400)
    expect((await pc('/nuvem/vez/pegar', { lugar: 'computador', obra_id: '../x' })).status).toBe(400)
    expect((await pc('/nuvem/vez/pegar', { lugar: 'computador' }, {})).status).toBeGreaterThanOrEqual(400)
  })
  it('a vez de um dono não mexe na do outro', async () => {
    const { vez, pc, m } = await preparar()
    const beto = m.store.licencas[1].id
    vez.dados.set(`${beto}:${OBRA}`, { lugar: 'nuvem', desde: m.deps.agora(), batida: m.deps.agora(), devolver: false })
    expect(await (await pc('/nuvem/vez/pegar', { lugar: 'computador' })).json()).toMatchObject({ pega: true })
    expect(vez.dados.get(`${beto}:${OBRA}`)?.devolver).toBe(false)
  })
  it('sem o canal ligado no servidor: 503 com aviso calmo', async () => {
    const m = await comDoisClientes()
    const r = await tratar(m.ctx({}), new Request('https://x.test/functions/v1/api/nuvem/vez/pegar', { method: 'POST', headers: { 'X-Atlas-Dispositivo': TOKEN }, body: JSON.stringify({ email: 'ana@loja.com', computador_hash: 'a'.repeat(64), obra_id: OBRA, lugar: 'computador' }) }))
    expect(r.status).toBe(503)
  })
})

describe('ver a vez (sem pegar)', () => {
  it('diz quem está com a obra, sem mudar nada', async () => {
    const { vez, pc, m } = await preparar()
    expect(await (await pc('/nuvem/vez/ver', { lugar: 'computador' })).json()).toEqual({ com: null })
    const lic = m.store.licencas[0].id
    vez.dados.set(`${lic}:${OBRA}`, { lugar: 'nuvem', desde: m.deps.agora(), batida: m.deps.agora(), devolver: false })
    expect(await (await pc('/nuvem/vez/ver', { lugar: 'computador' })).json()).toEqual({ com: 'nuvem' })
    expect(vez.dados.get(`${lic}:${OBRA}`)?.devolver).toBe(false)
  })
})
