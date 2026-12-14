// @vitest-environment node
// Travas recentes no admin (Luiz, 01/12/2026, diário do Eduardo: 4 horas religando a obra e a cota acabando 11 vezes em 5 dias,
// sem ninguém ver). O computador manda as PARADAS do diário da obra (resumidas, sem código nem segredo); o painel do Luiz lista.
import { describe, expect, it } from 'vitest'
import { lerEmailsAdmin } from '../functions/_shared/admin.ts'
import { tratar } from '../functions/_shared/http.ts'
import { H2, TOKEN } from './helpers.ts'
import { chamar, comDoisClientes, JWT_ANA } from './helpers-portal.ts'

const JWT_LUIZ = 'jwt-luiz'
const ev = (extra: Record<string, unknown> = {}) => ({ obra_id: 'o1', obra_nome: 'Orçamento de obra', tipo: 'parada', texto: 'Parou sem conseguir avançar. O Atlas vai tentar de novo sozinho.', em: '2026-11-17T13:52:55.420Z', ...extra })

async function montar() {
  const m = await comDoisClientes()
  m.sessoes.set(JWT_LUIZ, { auth_user_id: 'auth-luiz', email: 'luiz@atlas.com' })
  const admin = { ...m.deps, emailsAdmin: lerEmailsAdmin('luiz@atlas.com') }
  const ctx = () => m.ctx({ admin })
  const enviar = (eventos: unknown, h: Record<string, string> = { 'X-Atlas-Dispositivo': TOKEN }, extra: object = {}) =>
    tratar(ctx(), new Request('https://x.test/functions/v1/status-obras/travas', { method: 'POST', headers: h, body: JSON.stringify({ email: 'ana@loja.com', computador_hash: 'a'.repeat(64), eventos, ...extra }) }))
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const post = async (rota: string, corpo: object = {}): Promise<any> => (await chamar(ctx(), rota, JWT_LUIZ, corpo)).json()
  return { ...m, ctx, enviar, post }
}

describe('/status-obras/travas — o computador manda as paradas', () => {
  it('só o computador ativo da licença: sem dispositivo, token, computador ou e-mail certos, 403 e nada gravado', async () => {
    const m = await montar()
    expect((await m.enviar([ev()], {})).status).toBe(403)
    expect((await m.enviar([ev()], { 'X-Atlas-Dispositivo': 'errado' })).status).toBe(403)
    expect((await m.enviar([ev()], undefined, { computador_hash: H2 })).status).toBe(403)
    expect((await m.enviar([ev()], undefined, { email: 'x@y.com' })).status).toBe(403)
    expect(m.store.travas).toHaveLength(0)
  })
  it('grava só parada, defeito, pedido e retomada; limpa segredo, link e caminho; não repete o mesmo evento', async () => {
    const m = await montar()
    const r = await m.enviar([ev(), ev({ tipo: 'trabalho' }), ev({ tipo: 'defeito', em: '2026-11-17T17:13:23.943Z', texto: 'O Atlas tentou 3 vezes. token: sk-live_ABCDEFGH12345678 em C:\\Users\\edu\\Atlas https://x.com' })])
    expect(r.status).toBe(200)
    expect(m.store.travas.map((t) => t.tipo)).toEqual(['parada', 'defeito'])
    const d = m.store.travas[1]
    expect(d.texto).not.toMatch(/sk-live|C:\\|https:/)
    expect(d.licenca_id).toBe('l1')
    await m.enviar([ev()])
    expect(m.store.travas).toHaveLength(2)
  })
  it('publicação (entrega) também é gravada: começou, ficou no ar ou parou (Matheus, 11/12/2026)', async () => {
    const m = await montar()
    await m.enviar([ev({ tipo: 'entrega', texto: 'Colocar no ar começou.' })])
    expect(m.store.travas.map((t) => t.tipo)).toEqual(['entrega'])
  })
  it('as travas com mais de 30 dias daquela licença são apagadas a cada envio', async () => {
    const m = await montar()
    m.store.travas.push({ licenca_id: 'l1', obra_id: 'o1', obra_nome: 'x', tipo: 'parada', texto: 'velha', em: new Date('2025-01-01T00:00:00Z') })
    await m.enviar([ev()])
    expect(m.store.travas.map((t) => t.texto)).not.toContain('velha')
  })
  it('lote grande ou evento fora do formato é recusado inteiro', async () => {
    const m = await montar()
    expect((await m.enviar(Array.from({ length: 101 }, (_, i) => ev({ em: new Date(Date.UTC(2026, 10, 17, 0, i)).toISOString() })))).status).toBe(400)
    expect((await m.enviar([ev({ obra_id: '../x' })])).status).toBe(400)
    expect((await m.enviar([ev({ em: 'ontem' })])).status).toBe(400)
    expect(m.store.travas).toHaveLength(0)
  })
})

describe('POST /admin/travas — o painel do Luiz', () => {
  it('só admin', async () => {
    const m = await montar()
    expect((await chamar(m.ctx(), '/admin/travas', JWT_ANA)).status).toBe(403)
    expect((await chamar(m.ctx(), '/admin/travas', null)).status).toBe(401)
  })
  it('agrupa por obra dos últimos 7 dias: quem, quantas paradas, defeitos, pedidos, cota e "sem avançar", e as últimas falas', async () => {
    const m = await montar()
    const agora = m.deps.agora().getTime()
    const ha = (min: number) => new Date(agora - min * 60_000).toISOString()
    await m.enviar([
      ev({ em: ha(300) }), ev({ em: ha(290) }),
      ev({ em: ha(200), texto: 'Parou: a cota do seu plano do Claude acabou. Volta sozinha às 13:30.' }),
      ev({ em: ha(100), tipo: 'defeito', texto: 'O Atlas tentou 3 vezes e não conseguiu continuar sozinho.' }),
      ev({ em: ha(50), tipo: 'pedido', texto: 'Pediu a você: falta testar logado no site.' }),
      ev({ em: ha(60 * 24 * 9) }), // velho: fora
    ])
    const r = await m.post('/admin/travas')
    expect(r.obras).toHaveLength(1)
    const o = r.obras[0]
    expect(o).toMatchObject({ cliente: expect.any(String), obra_id: 'o1', obra_nome: 'Orçamento de obra', paradas: 3, sem_avanco: 2, cota: 1, defeitos: 1, pedidos: 1 })
    expect(o.ultimas[0].tipo).toBe('pedido')
    expect(o.ultimas.length).toBeLessThanOrEqual(8)
    expect(r.total_7d).toBe(5)
  })
})
