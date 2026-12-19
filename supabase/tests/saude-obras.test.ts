// @vitest-environment node
// Luiz, 18/12/2026 (canvas AdminSaude e AdminFunil, aprovado; "SIM" 19/12 05h54): no admin, a saúde das obras (o que travou em
// silêncio, antes de o cliente reclamar) e onde o cliente trava (de cada 100 obras que começam, quantas chegam a cada etapa).
// O computador manda um retrato de cada obra (etapas com a hora e os alertas por regra fixa); o servidor junta com o que já sabe.
import { describe, expect, it } from 'vitest'
import { lerEmailsAdmin } from '../functions/_shared/admin.ts'
import { tratar } from '../functions/_shared/http.ts'
import { H2, TOKEN } from './helpers.ts'
import { chamar, comDoisClientes } from './helpers-portal.ts'

const JWT_LUIZ = 'jwt-luiz'
const DIA = 24 * 3600_000

async function montar() {
  const m = await comDoisClientes()
  m.sessoes.set(JWT_LUIZ, { auth_user_id: 'auth-luiz', email: 'luiz@atlas.com' })
  const admin = { ...m.deps, emailsAdmin: lerEmailsAdmin('luiz@atlas.com') }
  const ctx = () => m.ctx({ admin })
  const enviar = (corpo: Record<string, unknown>, h: Record<string, string> = { 'X-Atlas-Dispositivo': TOKEN }) =>
    tratar(ctx(), new Request('https://x.test/functions/v1/status-obras/saude', { method: 'POST', headers: h, body: JSON.stringify({ email: 'ana@loja.com', computador_hash: 'a'.repeat(64), ...corpo }) }))
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const post = async (rota: string, corpo: object = {}): Promise<any> => (await chamar(ctx(), rota, JWT_LUIZ, corpo)).json()
  const agora = m.deps.agora()
  const ha = (ms: number) => new Date(agora.getTime() - ms).toISOString()
  return { ...m, enviar, post, ha, agora }
}

describe('/status-obras/saude — o computador manda o retrato das obras', () => {
  it('só o computador ativo da licença; formato errado recusa tudo; etapa ou alerta desconhecido é ignorado', async () => {
    const m = await montar()
    const obra = { obra_id: 'o1', obra_nome: 'Agenda', etapas: { ideia: m.ha(3 * DIA), estilo: m.ha(2 * DIA), voar: m.ha(DIA) }, alertas: [{ tipo: 'esperando-dono', desde: m.ha(DIA) }, { tipo: 'outro', desde: m.ha(DIA) }] }
    expect((await m.enviar({ versao: '0.1.1252', obras: [obra] }, {})).status).toBe(403)
    expect((await m.enviar({ versao: '0.1.1252', obras: [obra] }, { 'X-Atlas-Dispositivo': TOKEN })).status).toBe(200)
    const s = m.store.saudeObras[0]
    expect(Object.keys(s.etapas)).toEqual(['ideia', 'estilo'])
    expect(s.alertas.map((a: { tipo: string }) => a.tipo)).toEqual(['esperando-dono'])
    expect(s.versao).toBe('0.1.1252')
    expect((await m.enviar({ versao: '0.1.1252', obras: [{ ...obra, obra_id: '../x' }] })).status).toBe(400)
    expect((await m.enviar({ versao: 'x; drop', obras: [obra] })).status).toBe(400)
    expect((await m.enviar({ versao: '0.1.1252', obras: [obra] }, { 'X-Atlas-Dispositivo': TOKEN })).status).toBe(200)
    expect(m.store.saudeObras).toHaveLength(1) // a mesma obra substitui
    void H2
  })
})

describe('/admin/saude — o que travou em silêncio', () => {
  it('lista por gravidade com o cliente, o que o vigia achou e desde quando; conta as saudáveis', async () => {
    const m = await montar()
    await m.enviar({ versao: '0.1.1252', obras: [
      { obra_id: 'apv', obra_nome: 'APV', etapas: { ideia: m.ha(5 * DIA) }, alertas: [{ tipo: 'nuvem-nao-ligou', desde: m.ha(2 * DIA) }] },
      { obra_id: 'zoe', obra_nome: 'Zoe Clinic', etapas: { ideia: m.ha(5 * DIA) }, alertas: [{ tipo: 'nuvem-falhou', desde: m.ha(5 * 3600_000), detalhe: 'nuvem-segredo' }] },
      { obra_id: 'carta', obra_nome: 'Carta Viva', etapas: { ideia: m.ha(9 * DIA) }, alertas: [{ tipo: 'esperando-dono', desde: m.ha(3 * DIA) }] },
      { obra_id: 'boa', obra_nome: 'Boa', etapas: { ideia: m.ha(9 * DIA) }, alertas: [] },
    ] })
    m.store.travas.push(...[1, 2, 3, 4].map((i) => ({ licenca_id: 'l1', obra_id: 'boa', obra_nome: 'Boa', tipo: 'parada' as const, texto: 'A cota do seu plano do Claude acabou.', em: new Date(m.agora.getTime() - i * 3600_000) })))
    const r = await m.post('/admin/saude')
    expect(r.resumo).toEqual({ atencao: 3, vigiar: 1, saudaveis: 0, ativas: 4 })
    expect(r.obras.map((o: { obra_nome: string; tipo: string; gravidade: string }) => `${o.obra_nome}:${o.tipo}:${o.gravidade}`)).toEqual(['Carta Viva:esperando-dono:atencao', 'APV:nuvem-nao-ligou:atencao', 'Zoe Clinic:nuvem-falhou:atencao', 'Boa:cota:vigiar'])
    expect(r.obras[2].detalhe).toMatch(/GitHub/)
    expect(r.obras[3].texto).toBe('A cota acabou 4 vezes nesta semana')
    expect(r.obras[0].cliente).toBeTruthy()
  })
  it('sem sinal do computador há mais de 24 h e versão do Atlas mais velha que a dos outros', async () => {
    const m = await montar()
    m.store.saudeObras.push(
      { licenca_id: 'l1', obra_id: 'velha', obra_nome: 'Velha', etapas: { ideia: m.ha(9 * DIA), construcao: m.ha(4 * DIA) }, alertas: [], versao: '0.1.1140', atualizado_em: new Date(m.agora.getTime() - 26 * 3600_000) },
      { licenca_id: 'l2', obra_id: 'nova', obra_nome: 'Nova', etapas: { ideia: m.ha(DIA) }, alertas: [], versao: '0.1.1252', atualizado_em: m.agora },
    )
    const r = await m.post('/admin/saude')
    expect(r.obras.map((o: { tipo: string }) => o.tipo).sort()).toEqual(['sem-sinal', 'versao-antiga'])
    expect(r.obras.find((o: { tipo: string }) => o.tipo === 'versao-antiga').texto).toBe('Versão do Atlas antiga (0.1.1140)')
    expect(r.resumo.saudaveis).toBe(1)
  })
  it('só o admin', async () => {
    const m = await montar()
    expect((await chamar(m.ctx({ admin: { ...m.deps, emailsAdmin: lerEmailsAdmin('luiz@atlas.com') } }), '/admin/saude', 'jwt-ana', {})).status).toBeGreaterThanOrEqual(401)
  })
})

describe('/admin/funil — onde o cliente trava', () => {
  it('de cada 100 obras que começaram no período: quantas chegaram a cada etapa, o tempo médio e onde mais param', async () => {
    const m = await montar()
    const h = (d: number) => m.ha(d * DIA)
    const obras = [
      { obra_id: 'a', etapas: { ideia: h(20), estilo: h(19.9), nome: h(19.8), telas: h(19), comecar: h(18), construcao: h(17), noar: h(15) } },
      { obra_id: 'b', etapas: { ideia: h(20), estilo: h(19.9), nome: h(19.8), telas: h(19), comecar: h(18), construcao: h(17) } },
      { obra_id: 'c', etapas: { ideia: h(20), estilo: h(19.9), nome: h(19.8), telas: h(19) } },
      { obra_id: 'd', etapas: { ideia: h(20), estilo: h(19.9), nome: h(19.8), telas: h(19) } },
      { obra_id: 'e', etapas: { ideia: h(60) } }, // começou antes dos 30 dias: fora
    ].map((o) => ({ ...o, obra_nome: o.obra_id, alertas: [] }))
    await m.enviar({ versao: '0.1.1252', obras })
    const r = await m.post('/admin/funil', { dias: 30 })
    expect(r.total).toBe(4)
    expect(r.etapas.map((e: { id: string; pct: number }) => `${e.id}:${e.pct}`)).toEqual(['ideia:100', 'estilo:100', 'nome:100', 'telas:100', 'comecar:50', 'construcao:50', 'noar:25'])
    expect(r.etapas.find((e: { id: string }) => e.id === 'telas').tempo_medio_ms).toBe(DIA)
    expect(r.etapas.find((e: { id: string }) => e.id === 'noar').tempo_medio_ms).toBeNull()
    expect(r.mais_param).toEqual({ id: 'comecar', de_cada_100: 50 })
    expect(r.mais_demora.id).toBe('construcao')
    expect(r.desistencias).toBe(2) // c e d: pararam nas telas há mais de 7 dias
    expect((await m.post('/admin/funil', { dias: 90 })).total).toBe(5)
  })
})
