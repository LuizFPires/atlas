import { recadoSemMicrofone, recadoSemSom, RECADO_SEM_MICROFONE } from './voz-motor'
import { explicarTrava } from '../app/explicar-trava'

// Revisão Mac x Windows (Luiz, 28/11/2026): no Mac, nenhuma tela manda o cliente para as "Configurações do Windows".
afterEach(() => { delete (window as unknown as { atlasDesktop?: unknown }).atlasDesktop })

test('microfone no Mac: Ajustes do Sistema, não Windows', () => {
  ;(window as unknown as { atlasDesktop: unknown }).atlasDesktop = { plataforma: 'mac' }
  expect(recadoSemMicrofone()).toMatch(/Ajustes do Sistema/)
  expect(recadoSemMicrofone()).not.toMatch(/Windows/)
  expect(recadoSemSom()).not.toMatch(/Windows/)
})

test('microfone no Windows: continua como era', () => {
  expect(recadoSemMicrofone()).toBe(RECADO_SEM_MICROFONE)
})

test('arquivo preso (EPERM) não fala de Windows: vale para os dois', () => {
  expect(explicarTrava('EPERM').houve).not.toMatch(/Windows/)
})
