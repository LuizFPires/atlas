// Luiz (28/12/2026 15h46): a internet do celular caiu por meio minuto bem na hora do toque em "Construir", e o pedido se perdeu.
import { criarPortalApi } from './portal-api'

const cfg = { api: 'https://x.test/api', authUrl: 'https://x.test/auth', anonKey: 'k' }
const ok = () => new Response(JSON.stringify({ id: 'a', obra_id: 'fio' }), { status: 200 })
beforeEach(() => { sessionStorage.setItem('atlas.portal.sessao', 'jwt') })

test('a internet caiu na hora: o pedido vai sozinho quando ela volta, com a mesma chave (o servidor não duplica)', async () => {
  const chaves: string[] = []; const esperas: number[] = []
  let n = 0
  const f = vi.fn(async (_u: unknown, init?: RequestInit) => { chaves.push(JSON.parse(String(init!.body)).chave); if (++n < 4) throw new TypeError('Load failed'); return ok() }) as unknown as typeof fetch
  const p = criarPortalApi(cfg, f, { esperar: async (ms) => { esperas.push(ms) } })
  expect(await p.pedirCelular!('mudanca', 'fio', { etapa: 'lista_construir', id: 'l-0123456789' })).toMatchObject({ ok: true, id: 'a' })
  expect(new Set(chaves).size).toBe(1)
  expect(chaves[0]).toMatch(/^[0-9a-f]{32}$/)
  expect(esperas).toHaveLength(3)
})

test('a internet não voltou em cerca de 1 minuto: diz que o pedido não foi', async () => {
  let total = 0
  const p = criarPortalApi(cfg, (async () => { throw new TypeError('Load failed') }) as unknown as typeof fetch, { esperar: async (ms) => { total += ms } })
  const r = await p.pedirCelular!('mudanca', 'fio', {})
  expect(r).toEqual({ ok: false, mensagem: 'A internet do celular caiu e o pedido não foi. Quando ela voltar, toque de novo.' })
  expect(total).toBeGreaterThanOrEqual(45_000); expect(total).toBeLessThanOrEqual(75_000)
})

test('o servidor respondeu que não pode: não insiste', async () => {
  const f = vi.fn(async () => new Response(JSON.stringify({ mensagem: 'Pedido inválido.' }), { status: 400 })) as unknown as typeof fetch
  expect(await criarPortalApi(cfg, f, { esperar: async () => {} }).pedirCelular!('mudanca', 'fio', {})).toEqual({ ok: false, mensagem: 'Pedido inválido.' })
  expect(f).toHaveBeenCalledTimes(1)
})
