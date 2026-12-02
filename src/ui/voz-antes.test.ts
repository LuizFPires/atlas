// Voz preparada antes do microfone (Luiz, 28/11/2026): na instalação e a cada abertura, sem o aviso "Preparando a voz".
import { estadoVoz, prepararVozAntes, usarMotorDeVoz, type Transcritor } from './voz-motor'

const falso = (passos: number[]): Transcritor & { vezes: number } => {
  const t = { vezes: 0, async preparar(on: (p: number) => void) { t.vezes++; for (const p of passos) on(p) }, async transcrever() { return '' } }
  return t
}
afterEach(() => usarMotorDeVoz(null, undefined, { forcar: false }))

test('prepara o modelo bom e o rápido, avisa o progresso até 100 e não mostra o aviso de "Preparando a voz"', async () => {
  const bom = falso([10, 50]), rapido = falso([30])
  usarMotorDeVoz(bom, undefined, { forcar: true, rapido })
  const pcts: number[] = []
  await prepararVozAntes((p) => pcts.push(p))
  expect(bom.vezes).toBe(1); expect(rapido.vezes).toBe(1)
  expect(pcts.at(-1)).toBe(100)
  expect(estadoVoz().fase).toBe('livre')
  await prepararVozAntes()
  expect(bom.vezes).toBe(1) // uma vez só por abertura
})

test('falhou (sem internet): libera para tentar de novo depois', async () => {
  let falhar = true
  const bom: Transcritor = { async preparar() { if (falhar) throw new Error('rede') }, async transcrever() { return '' } }
  usarMotorDeVoz(bom, undefined, { forcar: true, rapido: null })
  await expect(prepararVozAntes()).rejects.toThrow()
  falhar = false
  await expect(prepararVozAntes()).resolves.toBeUndefined()
})

test('fora do Atlas instalado (site) não há o que preparar', async () => {
  const pcts: number[] = []
  await prepararVozAntes((p) => pcts.push(p))
  expect(pcts).toEqual([100])
})

// Caso do Elias (02/12/2026): o Atlas só descobria que o computador era lento para a voz depois de sofrer com ele, no primeiro
// contato. Agora mede na preparação (instalação/abertura) e já escolhe o modo leve antes do primeiro microfone.
test('mede a velocidade ao preparar: computador lento já fica marcado (e o modelo leve é preparado na hora)', async () => {
  const { vozLenta, esquecerRitmo } = await import('./voz-ritmo')
  esquecerRitmo()
  const bom = falso([100]); const rapido = falso([100])
  let t = 0
  const relogio = () => t
  const lento: Transcritor & { vezes: number } = { ...bom, vezes: 0, async preparar(on) { lento.vezes++; on(100) }, async transcrever() { t += 9000; return '' } }
  const leve = falso([100])
  usarMotorDeVoz(lento, undefined, { forcar: true, rapido, relogio, recriarBom: () => leve })
  await prepararVozAntes()
  expect(vozLenta()).toBe(true)
  expect(leve.vezes).toBe(1) // o leve já fica pronto antes do primeiro uso
  esquecerRitmo()
})

test('computador rápido: não marca nada', async () => {
  const { vozLenta, esquecerRitmo } = await import('./voz-ritmo')
  esquecerRitmo()
  let t = 0
  const bom: Transcritor = { async preparar() {}, async transcrever() { t += 1200; return '' } }
  usarMotorDeVoz(bom, undefined, { forcar: true, rapido: null, relogio: () => t, recriarBom: () => { throw new Error('não devia') } })
  await prepararVozAntes()
  expect(vozLenta()).toBe(false)
})
