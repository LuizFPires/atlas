// @vitest-environment node
// Planos (Luiz, 28/11/2026): Start constrói em 1 computador, Team em até 2 e Master em até 4 ao mesmo tempo.
import { describe, expect, it } from 'vitest'
import { confirmarAtivacao, solicitarCodigo } from '../functions/_shared/ativacao.ts'
import { gerarLink } from '../functions/_shared/links.ts'
import { verificar } from '../functions/_shared/verificar.ts'
import { H1, H2, montar } from './helpers.ts'

const H3 = 'c'.repeat(64)
const H4 = 'd'.repeat(64)
const H5 = 'e'.repeat(64)

async function ativarEm(m: ReturnType<typeof montar>, hash: string) {
  m.avancar(16 * 60_000) // fora do limite de pedidos de código
  const { token } = await gerarLink(m.deps, 'ana@loja.com')
  m.emails.length = 0
  await solicitarCodigo(m.deps, 'ana@loja.com')
  return confirmarAtivacao(m.deps, { email: 'ana@loja.com', codigo: m.emails[0], token, computador_hash: hash })
}

describe('computadores por plano', () => {
  it('Start: o 2º computador é recusado, com a explicação de sempre', async () => {
    const m = montar()
    await ativarEm(m, H1)
    await expect(ativarEm(m, H2)).rejects.toMatchObject({ codigo: 'outro_computador' })
  })
  it('Team: 2 computadores ativos, o 3º é recusado dizendo o limite do plano', async () => {
    const m = montar()
    m.store.licencas[0].plano = 'team'
    await ativarEm(m, H1)
    await ativarEm(m, H2)
    expect(m.store.ativacoes.filter((a) => a.ativo)).toHaveLength(2)
    await expect(ativarEm(m, H3)).rejects.toThrow(/2 computadores/)
  })
  it('Master: até 4; cada computador confere a licença com o próprio token', async () => {
    const m = montar()
    m.store.licencas[0].plano = 'master'
    const tokens = []
    for (const h of [H1, H2, H3, H4]) tokens.push((await ativarEm(m, h)).token_dispositivo)
    await expect(ativarEm(m, H5)).rejects.toMatchObject({ codigo: 'outro_computador' })
    const r2 = await verificar(m.deps, { email: 'ana@loja.com', computador_hash: H2, token_dispositivo: tokens[1] })
    expect(r2.pode_construir).toBe(true)
    // token de um computador não vale no outro
    const cruzado = await verificar(m.deps, { email: 'ana@loja.com', computador_hash: H3, token_dispositivo: tokens[1] })
    expect(cruzado.pode_construir).toBe(false)
  })
  it('o mesmo computador ativando de novo não conta como outro', async () => {
    const m = montar()
    await ativarEm(m, H1)
    await ativarEm(m, H1)
    expect(m.store.ativacoes.filter((a) => a.ativo)).toHaveLength(1)
  })
  it('cortesia do gestor (Luiz, 28/11/2026): vale como Master até a validade — 4 computadores', async () => {
    const m = montar()
    m.store.licencas[0].tipo = 'cortesia'
    m.store.licencas[0].validade_em = new Date(Date.now() + 30 * 86_400_000)
    for (const h of [H1, H2, H3, H4]) await ativarEm(m, h)
    await expect(ativarEm(m, H5)).rejects.toMatchObject({ codigo: 'outro_computador' })
  })
  it('teste grátis continua Start: 1 computador', async () => {
    const m = montar()
    m.store.licencas[0].tipo = 'cortesia'
    m.store.licencas[0].origem = 'degustacao'
    expect((await import('../functions/_shared/planos.ts')).planoDaLicencaOu(m.store.licencas[0])).toBe('start')
  })
})
