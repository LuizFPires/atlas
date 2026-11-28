// @vitest-environment node
// Regra B (Luiz, 28/11/2026): parou de pagar o Atlas, o sistema construído continua para os clientes do dono; a área do dono
// mostra um aviso fixo e, depois de 30 dias, fica limitada. A obra só pergunta "assinatura ativa ou não" (sem dado pessoal).
import { describe, expect, it } from 'vitest'
import { assinaturaDaObra, registrarObraPublicada } from '../functions/_shared/obras-assinatura.ts'
import { H1, H2, montar, TOKEN } from './helpers.ts'

const cred = (h = H1, t = TOKEN) => ({ email: 'ana@loja.com', computador_hash: h, token_dispositivo: t })
const DIA = 86_400_000
const AGORA = Date.parse('2026-11-18T12:00:00Z') // relógio do montar()

describe('registrar a obra publicada', () => {
  it('o computador ativado registra a obra e recebe uma chave; registrar de novo devolve a mesma', async () => {
    const m = montar(); await m.ativar()
    const a = await registrarObraPublicada(m.deps, { ...cred(), obra_id: 'barbearia-do-ze' })
    expect(a.chave).toMatch(/^[a-f0-9]{32}$/)
    expect((await registrarObraPublicada(m.deps, { ...cred(), obra_id: 'barbearia-do-ze' })).chave).toBe(a.chave)
    expect((await registrarObraPublicada(m.deps, { ...cred(), obra_id: 'outra' })).chave).not.toBe(a.chave)
  })
  it('computador não ativado ou obra com nome estranho: recusa', async () => {
    const m = montar(); await m.ativar()
    await expect(registrarObraPublicada(m.deps, { ...cred(H2), obra_id: 'x' })).rejects.toMatchObject({ codigo: 'negado' })
    await expect(registrarObraPublicada(m.deps, { ...cred(), obra_id: '../x' })).rejects.toMatchObject({ codigo: 'obra_invalida' })
  })
})

describe('a obra pergunta se a assinatura está ativa', () => {
  async function comObra(extra: Record<string, unknown> = {}) {
    const m = montar(); await m.ativar()
    Object.assign(m.store.licencas[0], { tipo: 'paga', ...extra })
    const { chave } = await registrarObraPublicada(m.deps, { ...cred(), obra_id: 'barbearia' })
    return { m, chave }
  }
  it('em dia: ativa, sem aviso', async () => {
    const { m, chave } = await comObra()
    expect(await assinaturaDaObra(m.deps, chave)).toEqual({ ativa: true, limitar: false, parada_desde: null })
  })
  it('atrasada ainda conta como ativa (a cobrança está tentando)', async () => {
    const { m, chave } = await comObra({ status: 'atrasada' })
    expect((await assinaturaDaObra(m.deps, chave)).ativa).toBe(true)
  })
  it('parou: aviso na hora; depois de 30 dias, a área do dono fica limitada', async () => {
    const { m, chave } = await comObra({ status: 'cancelada', cancelada_em: new Date(AGORA - 10 * DIA) })
    expect(await assinaturaDaObra(m.deps, chave)).toMatchObject({ ativa: false, limitar: false })
    m.avancar(21 * DIA)
    expect(await assinaturaDaObra(m.deps, chave)).toMatchObject({ ativa: false, limitar: true })
  })
  it('pausada sem data: aviso, ainda sem limitar', async () => {
    const { m, chave } = await comObra({ status: 'pausada' })
    expect(await assinaturaDaObra(m.deps, chave)).toMatchObject({ ativa: false, limitar: false })
  })
  it('cortesia vencida conta a partir da validade', async () => {
    const { m, chave } = await comObra({ tipo: 'cortesia', validade_em: new Date(AGORA - 31 * DIA) })
    expect(await assinaturaDaObra(m.deps, chave)).toMatchObject({ ativa: false, limitar: true })
  })
  it('chave desconhecida ou malformada: não trava ninguém por engano (ativa) — o aviso só vem de uma chave que existe', async () => {
    const { m } = await comObra({ status: 'cancelada' })
    expect(await assinaturaDaObra(m.deps, 'f'.repeat(32))).toEqual({ ativa: true, limitar: false, parada_desde: null })
    expect(await assinaturaDaObra(m.deps, 'x')).toEqual({ ativa: true, limitar: false, parada_desde: null })
  })
})

describe('pelo endereço do servidor', () => {
  it('/obras/assinatura responde a qualquer site (o sistema do cliente roda no domínio dele), sem guardar em cache privado', async () => {
    const { tratar } = await import('../functions/_shared/http.ts')
    const m = montar(); await m.ativar()
    const ctx = { deps: m.deps, carregarKit: async () => [], autorizarServico: () => false, origemWeb: 'https://atlas-ia.app.br' }
    const pre = await tratar(ctx, new Request('https://x.test/obras/assinatura', { method: 'OPTIONS', headers: { Origin: 'https://barbeariadoze.com.br' } }))
    expect(pre.status).toBe(204)
    expect(pre.headers.get('Access-Control-Allow-Origin')).toBe('*')
    const r = await tratar(ctx, new Request('https://x.test/obras/assinatura', { method: 'POST', headers: { Origin: 'https://barbeariadoze.com.br', 'Content-Type': 'application/json' }, body: JSON.stringify({ chave: 'f'.repeat(32) }) }))
    expect(r.headers.get('Access-Control-Allow-Origin')).toBe('*')
    expect(await r.json()).toEqual({ ativa: true, limitar: false, parada_desde: null })
    // as outras rotas continuam só para o site do Atlas
    const outra = await tratar(ctx, new Request('https://x.test/verificar', { method: 'OPTIONS', headers: { Origin: 'https://barbeariadoze.com.br' } }))
    expect(outra.status).toBe(403)
  })
  it('/obras/registrar com a credencial do computador', async () => {
    const { tratar } = await import('../functions/_shared/http.ts')
    const m = montar(); await m.ativar()
    const ctx = { deps: m.deps, carregarKit: async () => [], autorizarServico: () => false }
    const r = await tratar(ctx, new Request('https://x.test/obras/registrar', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Atlas-Dispositivo': TOKEN }, body: JSON.stringify({ email: 'ana@loja.com', computador_hash: H1, obra_id: 'barbearia' }) }))
    expect((await r.json()).chave).toMatch(/^[a-f0-9]{32}$/)
  })
})
