// @vitest-environment node
// Luiz, 11/12/2026 21h49: "toda vez que ele entrar no Atlas, pedir a cidade dele, caso ele não tenha ainda cadastrado ... só vai
// solicitar a cidade do estado se realmente não tiver". A cidade alimenta o mapa do admin e o dos representantes.
import { describe, expect, it } from 'vitest'
import { resumoDaLicenca } from '../functions/_shared/licenca-resumo.ts'
import { guardarCidadePeloComputador } from '../functions/_shared/cidade-cliente.ts'
import { montar, H1, TOKEN } from './helpers.ts'
import { chamar, JWT_ANA, montarPortal } from './helpers-portal.ts'

const arg = { email: 'ana@loja.com', computador_hash: H1, token_dispositivo: TOKEN }

describe('cidade do cliente que ainda não tem', () => {
  it('app do computador: sem cidade, o resumo pede; guardando, para de pedir e o mapa ganha a cidade', async () => {
    const m = montar()
    await m.ativar()
    expect(await resumoDaLicenca(m.deps, arg)).toMatchObject({ falta_cidade: true })
    expect(await guardarCidadePeloComputador(m.deps, { ...arg, cidade: 'Belo Horizonte', uf: 'mg' })).toEqual({ ok: true })
    expect(m.store.clientes[0]).toMatchObject({ cidade: 'Belo Horizonte', uf: 'MG' })
    expect(await resumoDaLicenca(m.deps, arg)).toMatchObject({ falta_cidade: false })
  })

  it('quem já tem cidade nunca é perguntado, e a cidade dele não é trocada por aqui', async () => {
    const m = montar()
    Object.assign(m.store.clientes[0], { cidade: 'Contagem', uf: 'MG' })
    await m.ativar()
    expect(await resumoDaLicenca(m.deps, arg)).toMatchObject({ falta_cidade: false })
    expect(await guardarCidadePeloComputador(m.deps, { ...arg, cidade: 'Recife', uf: 'PE' })).toEqual({ ok: true })
    expect(m.store.clientes[0]).toMatchObject({ cidade: 'Contagem', uf: 'MG' })
  })

  it('recusa cidade ou estado inválidos, e quem não é o computador ativo', async () => {
    const m = montar()
    await m.ativar()
    await expect(guardarCidadePeloComputador(m.deps, { ...arg, cidade: 'Belo Horizonte', uf: 'XX' })).rejects.toMatchObject({ codigo: 'uf_invalida' })
    await expect(guardarCidadePeloComputador(m.deps, { ...arg, cidade: '<script>', uf: 'MG' })).rejects.toMatchObject({ codigo: 'cidade_invalida' })
    await expect(guardarCidadePeloComputador(m.deps, { ...arg, token_dispositivo: 'outro', cidade: 'Belo Horizonte', uf: 'MG' })).rejects.toMatchObject({ codigo: 'negado' })
  })

  it('celular e portal: /portal/eu diz se falta; /portal/cidade guarda só se ainda não tem', async () => {
    const p = montarPortal()
    const c = p.ctx()
    expect(await (await chamar(c, '/portal/eu', JWT_ANA)).json()).toMatchObject({ falta_cidade: true })
    expect((await chamar(c, '/portal/cidade', JWT_ANA, { cidade: 'Nova Lima', uf: 'MG' })).status).toBe(200)
    expect(await (await chamar(c, '/portal/eu', JWT_ANA)).json()).toMatchObject({ falta_cidade: false })
    await chamar(c, '/portal/cidade', JWT_ANA, { cidade: 'Recife', uf: 'PE' })
    expect(p.store.clientes.find((x) => x.email_compra.toLowerCase() === 'ana@loja.com')).toMatchObject({ cidade: 'Nova Lima', uf: 'MG' })
  })
})

// Luiz, 11/12/2026 22h11: "o pedido da cidade pode ser para usuários estrangeiros também".
describe('cidade fora do Brasil', () => {
  it('licença em inglês também é perguntada; guarda país e cidade (sem estado)', async () => {
    const m = montar()
    await m.ativar()
    Object.assign(m.store.licencas[0], { idioma: 'en' })
    expect(await resumoDaLicenca(m.deps, arg)).toMatchObject({ falta_cidade: true })
    expect(await guardarCidadePeloComputador(m.deps, { ...arg, cidade: 'Lisbon', pais: 'pt' })).toEqual({ ok: true })
    expect(m.store.clientes[0]).toMatchObject({ cidade: 'Lisbon', uf: null, pais: 'PT' })
    expect(await resumoDaLicenca(m.deps, arg)).toMatchObject({ falta_cidade: false })
  })

  it('Brasil continua exigindo o estado; país inválido é recusado', async () => {
    const m = montar()
    await m.ativar()
    await expect(guardarCidadePeloComputador(m.deps, { ...arg, cidade: 'Belo Horizonte', pais: 'BR' })).rejects.toMatchObject({ codigo: 'uf_invalida' })
    await expect(guardarCidadePeloComputador(m.deps, { ...arg, cidade: 'Lisbon', pais: 'PTX' })).rejects.toMatchObject({ codigo: 'pais_invalido' })
    expect(await guardarCidadePeloComputador(m.deps, { ...arg, cidade: 'Belo Horizonte', uf: 'MG' })).toEqual({ ok: true })
    expect(m.store.clientes[0]).toMatchObject({ pais: 'BR', uf: 'MG' })
  })
})
