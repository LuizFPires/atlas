// @vitest-environment node
// Proteção 3 (Luiz, 04/12/2026, "vamos finalizar proteção 3"): a mesma licença aberta em dois lugares ao mesmo tempo.
// Cada vez que o Atlas abre, ele sorteia um número de sessão (só na memória). Num computador só, a sessão antiga MORRE quando a
// nova nasce. Se uma sessão antiga continua aparecendo depois de uma mais nova ter nascido, há duas cópias vivas (computador
// clonado: mesmo número de máquina, mesma chave). O Radar SÓ AVISA; quem bloqueia é o Luiz, no botão.
import { describe, expect, it } from 'vitest'
import { lerEmailsAdmin } from '../functions/_shared/admin.ts'
import { resumoDaLicenca } from '../functions/_shared/licenca-resumo.ts'
import { radar } from '../functions/_shared/radar.ts'
import { verificar } from '../functions/_shared/verificar.ts'
import { H1, montar, TOKEN } from './helpers.ts'

const A = 'a'.repeat(16); const B = 'b'.repeat(16); const C = 'c'.repeat(16)
const MIN = 60_000
const bater = (m: ReturnType<typeof montar>, sessao?: string) => verificar(m.deps, { email: 'ana@loja.com', computador_hash: H1, token_dispositivo: TOKEN, sessao })
const duas = (m: ReturnType<typeof montar>) => m.store.eventosDoRadar.filter((e) => e.tipo === 'duas_sessoes')

describe('mesma licença em dois lugares', () => {
  it('um computador só: fecha e abre o Atlas quantas vezes quiser, nunca vira sinal', async () => {
    const m = montar(); await m.ativar()
    for (const s of [A, A, B, B, B, C, C]) { expect((await bater(m, s)).pode_construir).toBe(true); m.avancar(20 * MIN) }
    expect(duas(m)).toHaveLength(0)
  })

  it('computador clonado: a sessão antiga volta depois de a nova nascer = sinal, uma vez; a licença NÃO é bloqueada', async () => {
    const m = montar(); await m.ativar()
    await bater(m, A); m.avancar(20 * MIN)
    await bater(m, B); m.avancar(20 * MIN) // a cópia abriu em outro lugar
    expect(duas(m)).toHaveLength(0) // até aqui pode ser só o Atlas fechado e aberto de novo
    const r = await bater(m, A) // a primeira continua viva
    expect(duas(m)).toHaveLength(1)
    expect(r.pode_construir).toBe(true) // só avisa
    expect(duas(m)[0]).toMatchObject({ licenca_id: 'l1', uf: null })
    expect(duas(m)[0].dispositivo).toMatch(/^[0-9a-f]{8}$/) // id curto, nunca o número da máquina
    m.avancar(20 * MIN); await bater(m, B); m.avancar(20 * MIN); await bater(m, A)
    expect(duas(m)).toHaveLength(1) // não repete o mesmo aviso em seguida
  })

  it('o contador do teste (/licenca/resumo) também conta como sinal de vida', async () => {
    const m = montar(); await m.ativar()
    const resumo = (sessao: string) => resumoDaLicenca(m.deps, { email: 'ana@loja.com', computador_hash: H1, token_dispositivo: TOKEN, sessao })
    await resumo(A); m.avancar(20 * MIN); await resumo(B); m.avancar(20 * MIN); await resumo(A)
    expect(duas(m)).toHaveLength(1)
  })

  it('sem sessão, sessão estranha ou credencial errada: nada é guardado e nada muda na resposta', async () => {
    const m = montar(); await m.ativar()
    for (const s of [undefined, '', 'xyz', 'A'.repeat(16), 'a'.repeat(17), "'; drop table--"]) expect((await bater(m, s as string)).pode_construir).toBe(true)
    expect(m.store.sessoesRadar).toHaveLength(0)
    await verificar(m.deps, { email: 'ana@loja.com', computador_hash: H1, token_dispositivo: 'token-errado', sessao: A })
    expect(m.store.sessoesRadar).toHaveLength(0)
  })

  it('aparece no Radar do admin como sinal ALTO, em português simples', async () => {
    const m = montar(); await m.ativar()
    await bater(m, A); m.avancar(20 * MIN); await bater(m, B); m.avancar(20 * MIN); await bater(m, A)
    const admin = { ...m.deps, autenticarPortal: async () => ({ auth_user_id: 'u', email: 'luiz@atlas.com' }), emailsAdmin: lerEmailsAdmin('luiz@atlas.com') }
    const r = await radar(admin as never, 'jwt')
    const s = r.sinais.find((x) => x.tipo === 'duas_sessoes')!
    expect(s).toMatchObject({ gravidade: 'alta', licenca_id: 'l1' })
    expect(s.descricao).toMatch(/aberta em dois lugares ao mesmo tempo/)
    expect(r.resumo.por_tipo.duas_sessoes).toBe(1)
  })
})
