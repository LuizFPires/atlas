// @vitest-environment node
// Contra pirataria (Luiz, 04/12/2026, "quero que faça as 3"): o app passa a conferir a assinatura do servidor. Para isso a chave
// PÚBLICA (que não é segredo) sai do servidor na hora de empacotar o Atlas. A privada nunca sai.
import { describe, expect, it } from 'vitest'
import { chavePublicaDe } from '../functions/_shared/cripto.ts'
import { tratar } from '../functions/_shared/http.ts'
import { importarChavePublica, respostaAindaVale } from '../functions/_shared/verificar-publico.ts'
import { H1, montar, TOKEN } from './helpers.ts'

const b64 = (b: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(b)))

describe('chave pública do servidor', () => {
  it('chavePublicaDe: tira a pública (32 bytes) da privada, e ela confere o que a privada assinou', async () => {
    const par = (await crypto.subtle.generateKey('Ed25519', true, ['sign', 'verify'])) as CryptoKeyPair
    const pkcs8 = b64(await crypto.subtle.exportKey('pkcs8', par.privateKey))
    const publica = await chavePublicaDe(pkcs8)
    expect(publica).toBe(b64(await crypto.subtle.exportKey('raw', par.publicKey)))
    expect(atob(publica)).toHaveLength(32)
  })

  it('/chave-publica entrega a chave, e com ela a resposta do /verificar confere; resposta adulterada não', async () => {
    const m = montar()
    await m.ativar()
    const pkcs8 = b64(await crypto.subtle.exportKey('pkcs8', m.deps.chaveAssinatura))
    const c = { deps: { ...m.deps, chavePublica: await chavePublicaDe(pkcs8) }, carregarKit: async () => [], autorizarServico: () => false }
    const post = (rota: string, corpo: object, h: Record<string, string> = {}) => tratar(c, new Request(`https://x.test/functions/v1${rota}`, { method: 'POST', headers: h, body: JSON.stringify(corpo) }))
    const r = await post('/chave-publica', {})
    expect(r.status).toBe(200)
    const { chave } = await r.json()
    const pk = await importarChavePublica(chave)
    const v = await (await post('/verificar', { email: 'ana@loja.com', computador_hash: H1 }, { 'X-Atlas-Dispositivo': TOKEN })).json()
    expect(v.pode_construir).toBe(true)
    expect(await respostaAindaVale(pk, v, H1, m.deps.agora())).toBe(true)
    expect(await respostaAindaVale(pk, { ...v, valido_ate: '2099-01-01T00:00:00.000Z' }, H1, m.deps.agora())).toBe(false)
  })

  it('/chave-publica sem a chave configurada: 503, nunca uma chave vazia', async () => {
    const m = montar()
    const r = await tratar({ deps: m.deps, carregarKit: async () => [], autorizarServico: () => false }, new Request('https://x.test/functions/v1/chave-publica', { method: 'POST', body: '{}' }))
    expect(r.status).toBe(503)
  })
})
