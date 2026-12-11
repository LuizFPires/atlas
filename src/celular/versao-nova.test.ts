// Luiz, 11/12/2026 09h53: o app do celular abre sempre na versão mais nova. O iPhone às vezes "acorda" o app que estava em
// segundo plano sem recarregar; ao voltar, o Atlas confere se saiu versão nova e recarrega antes de mostrar a tela.
import { expect, test, vi } from 'vitest'
import { scriptPrincipal, conferirVersaoNova } from './versao-nova'

const pagina = (arq: string) => `<!doctype html><html><head><script type="module" crossorigin src="/assets/${arq}"></script></head><body></body></html>`

test('acha o arquivo principal da página publicada', () => {
  expect(scriptPrincipal(pagina('index-AbC123.js'))).toBe('/assets/index-AbC123.js')
  expect(scriptPrincipal('<html></html>')).toBeNull()
})

test('versão nova publicada: recarrega; mesma versão ou sem internet: não mexe', async () => {
  const recarregar = vi.fn()
  await conferirVersaoNova({ atual: '/assets/index-velho.js', buscar: async () => pagina('index-novo.js'), recarregar })
  expect(recarregar).toHaveBeenCalledTimes(1)
  await conferirVersaoNova({ atual: '/assets/index-novo.js', buscar: async () => pagina('index-novo.js'), recarregar })
  await conferirVersaoNova({ atual: '/assets/index-novo.js', buscar: async () => { throw new Error('sem internet') }, recarregar })
  await conferirVersaoNova({ atual: null, buscar: async () => pagina('index-novo.js'), recarregar })
  expect(recarregar).toHaveBeenCalledTimes(1)
})
