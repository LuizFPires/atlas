// @vitest-environment node
// Consumo no admin (Luiz, 01/12/2026: "o que mais podemos otimizar... economia de tokens"). O computador manda os números de cada
// rodada do Claude (sem texto da conversa); o painel do Luiz mostra onde a cota vai, por obra e por tipo de trabalho.
import { describe, expect, it } from 'vitest'
import { lerEmailsAdmin } from '../functions/_shared/admin.ts'
import { tratar } from '../functions/_shared/http.ts'
import { TOKEN } from './helpers.ts'
import { chamar, comDoisClientes, JWT_ANA } from './helpers-portal.ts'

const JWT_LUIZ = 'jwt-luiz'
const rodada = (extra: Record<string, unknown> = {}) => ({ obra_id: 'o1', obra_nome: 'Orçamento de obra', tipo: 'linha', fim: '2026-11-17T13:00:00.000Z', custo: 1.25, passos: 40, entrada: 1000, saida: 5000, cache_lido: 90000, cache_criado: 9000, duracao_ms: 600000, motivo: 'concluiu', ...extra })

async function montar() {
  const m = await comDoisClientes()
  m.sessoes.set(JWT_LUIZ, { auth_user_id: 'auth-luiz', email: 'luiz@atlas.com' })
  const admin = { ...m.deps, emailsAdmin: lerEmailsAdmin('luiz@atlas.com') }
  const ctx = () => m.ctx({ admin })
  const enviar = (rodadas: unknown, h: Record<string, string> = { 'X-Atlas-Dispositivo': TOKEN }) =>
    tratar(ctx(), new Request('https://x.test/functions/v1/status-obras/consumo', { method: 'POST', headers: h, body: JSON.stringify({ email: 'ana@loja.com', computador_hash: 'a'.repeat(64), rodadas }) }))
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const post = async (rota: string): Promise<any> => (await chamar(ctx(), rota, JWT_LUIZ, {})).json()
  return { ...m, ctx, enviar, post }
}

describe('/status-obras/consumo — o computador manda os números', () => {
  it('só o computador ativo da licença', async () => {
    const m = await montar()
    expect((await m.enviar([rodada()], {})).status).toBe(403)
    expect(m.store.consumos).toHaveLength(0)
  })
  it('grava os números (sem texto), normaliza o tipo e não repete a mesma rodada', async () => {
    const m = await montar()
    expect((await m.enviar([rodada(), rodada({ tipo: 'qualquer coisa', fim: '2026-11-17T14:00:00.000Z' })])).status).toBe(200)
    await m.enviar([rodada()])
    expect(m.store.consumos.map((c) => c.tipo)).toEqual(['linha', 'outro'])
    expect(m.store.consumos[0]).toMatchObject({ licenca_id: 'l1', custo: 1.25, cache_lido: 90000 })
  })
  it('número fora do formato recusa o lote', async () => {
    const m = await montar()
    expect((await m.enviar([rodada({ custo: -1 })])).status).toBe(400)
    expect((await m.enviar([rodada({ entrada: 'muito' })])).status).toBe(400)
    expect(m.store.consumos).toHaveLength(0)
  })
})

describe('POST /admin/consumo — onde a cota vai', () => {
  it('só admin', async () => {
    const m = await montar()
    expect((await chamar(m.ctx(), '/admin/consumo', JWT_ANA)).status).toBe(403)
  })
  it('soma por obra e por tipo nos últimos 7 dias, com o aproveitamento do cache e as religadas sem avanço', async () => {
    const m = await montar()
    const agora = m.deps.agora().getTime()
    const ha = (h: number) => new Date(agora - h * 3_600_000).toISOString()
    await m.enviar([
      rodada({ fim: ha(1), custo: 2, motivo: 'concluiu' }),
      rodada({ fim: ha(2), custo: 1, motivo: 'sem-avanco' }),
      rodada({ fim: ha(3), tipo: 'ajuda', custo: 0.5, motivo: null }),
      rodada({ fim: ha(24 * 10), custo: 99 }),
    ])
    const r = await m.post('/admin/consumo')
    expect(r.total_7d).toBeCloseTo(3.5)
    expect(r.por_tipo).toEqual([{ tipo: 'linha', custo: 3, rodadas: 2 }, { tipo: 'ajuda', custo: 0.5, rodadas: 1 }])
    const o = r.obras[0]
    expect(o).toMatchObject({ obra_id: 'o1', obra_nome: 'Orçamento de obra', rodadas: 3, sem_avanco: 1 })
    expect(o.custo).toBeCloseTo(3.5)
    expect(o.cache_pct).toBe(90)
  })
  it('separa por agente (soma de todas as obras) e mostra os 3 que mais gastam em cada obra', async () => {
    const m = await montar()
    const agora = m.deps.agora().getTime()
    const ha = (h: number) => new Date(agora - h * 3_600_000).toISOString()
    const ag = (c: number, i: number, q: number) => ({ coordenador: { custo: c, saida: 1, cache_lido: 1, chamadas: 0 }, implementador: { custo: i, saida: 1, cache_lido: 1, chamadas: 1 }, qa: { custo: q, saida: 1, cache_lido: 1, chamadas: 1 } })
    await m.enviar([rodada({ fim: ha(1), custo: 6, agentes: ag(1, 4, 1) }), rodada({ fim: ha(2), custo: 3, agentes: ag(0.5, 2, 0.5) })])
    const r = await m.post('/admin/consumo')
    expect(r.por_agente).toEqual([{ agente: 'implementador', custo: 6, chamadas: 2 }, { agente: 'coordenador', custo: 1.5, chamadas: 0 }, { agente: 'qa', custo: 1.5, chamadas: 2 }])
    expect(r.obras[0].agentes[0]).toEqual({ agente: 'implementador', custo: 6 })
  })
  it('agente com nome fora do formato recusa o lote', async () => {
    const m = await montar()
    expect((await m.enviar([rodada({ agentes: { 'Nome Ruim': { custo: 1, saida: 1, cache_lido: 1, chamadas: 1 } } })])).status).toBe(400)
  })
})
