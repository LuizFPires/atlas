import { cifrarParaNotebook, criarChaveDoNotebook, lerChavePublica } from './cifra-celular'

describe('chave do celular para o notebook', () => {
  test('o notebook abre o que o celular cifrou; o embrulho cabe no que o servidor aceita', async () => {
    const nb = await criarChaveDoNotebook()
    expect(lerChavePublica(nb.publica)).toEqual(nb.publica)
    const c = await cifrarParaNotebook(nb.publica, 'sbp_' + 'a'.repeat(40))
    expect(c.k.length).toBeGreaterThanOrEqual(300); expect(c.k.length).toBeLessThanOrEqual(700); expect(c.iv).toHaveLength(16)
    expect(c.c).not.toContain('sbp_')
    expect(await nb.abrir(c)).toBe('sbp_' + 'a'.repeat(40))
  })

  test('outro notebook (Atlas reaberto) não abre', async () => {
    const a = await criarChaveDoNotebook()
    const b = await criarChaveDoNotebook()
    const c = await cifrarParaNotebook(a.publica, 'segredo')
    await expect(b.abrir(c)).rejects.toThrow()
  })

  test('chave pública fora do formato é recusada', () => {
    expect(lerChavePublica({ n: 'curta', e: 'AQAB' })).toBeNull()
    expect(lerChavePublica(null)).toBeNull()
  })
})
