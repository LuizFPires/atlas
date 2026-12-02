// Transcrição em partes: enquanto a pessoa fala, o Atlas já vai escrevendo os trechos prontos. Ao parar, falta só o finalzinho.
import { criarTranscricaoEmPartes, pontoDeCorte, TAXA } from './voz-partes'

const fala = (seg: number) => Float32Array.from({ length: Math.round(seg * TAXA) }, (_, i) => Math.sin(i / 3) * 0.5)
const silencio = (seg: number) => new Float32Array(Math.round(seg * TAXA))
const juntar = (...p: Float32Array[]) => { const r = new Float32Array(p.reduce((n, x) => n + x.length, 0)); let o = 0; for (const x of p) { r.set(x, o); o += x.length } return r }

test('corta no silêncio mais próximo do fim, nunca no meio de uma palavra', () => {
  const a = juntar(fala(9), silencio(0.6), fala(1.4))
  const c = pontoDeCorte(a, 0, a.length)
  expect(c / TAXA).toBeGreaterThan(9)
  expect(c / TAXA).toBeLessThan(9.6)
})

test('sem silêncio nenhum, corta no fim mesmo', () => {
  const a = fala(12)
  expect(pontoDeCorte(a, 0, a.length)).toBe(a.length)
})

test('vai transcrevendo durante a fala; ao parar, manda só o resto e junta tudo na ordem', async () => {
  const pedidos: number[] = []
  const t = { preparar: async () => {}, transcrever: async (a: Float32Array) => { pedidos.push(Math.round(a.length / TAXA)); return `parte${pedidos.length}` } }
  const p = criarTranscricaoEmPartes(t, { minSegundos: 10 })
  const ate8 = juntar(fala(8))
  await p.adiantar(ate8) // pouco ainda: não manda
  expect(pedidos).toEqual([])
  const ate14 = juntar(fala(9), silencio(0.6), fala(4.4))
  await p.adiantar(ate14)
  expect(pedidos).toHaveLength(1)
  const final = juntar(ate14, fala(3))
  expect(await p.terminar(final)).toBe('parte1 parte2')
  expect(pedidos[1]).toBeLessThanOrEqual(9)
})

test('se um trecho falhar, o resultado falha (o Atlas avisa em vez de perder metade do que foi dito)', async () => {
  let n = 0
  const t = { preparar: async () => {}, transcrever: async () => { n++; if (n === 1) throw new Error('x'); return 'ok' } }
  const p = criarTranscricaoEmPartes(t, { minSegundos: 10 })
  await p.adiantar(fala(12))
  await expect(p.terminar(fala(15))).rejects.toThrow()
})

test('fala curta (menos que um trecho): uma transcrição só, como antes', async () => {
  const pedidos: number[] = []
  const t = { preparar: async () => {}, transcrever: async (a: Float32Array) => { pedidos.push(a.length); return 'tudo' } }
  const p = criarTranscricaoEmPartes(t)
  expect(await p.terminar(fala(4))).toBe('tudo')
  expect(pedidos).toHaveLength(1)
})

// Luiz, 23/11/2026: "vai falando e o Atlas vai escrevendo, como no Claude".
describe('texto ao vivo: cada trecho vai para o campo assim que fica pronto', () => {
  test('entrega cada trecho na ordem, durante a fala; ao parar, entrega o resto e não repete nada', async () => {
    const vistos: string[] = []
    let n = 0
    const t = { preparar: async () => {}, transcrever: async () => `parte${++n}` }
    const p = criarTranscricaoEmPartes(t, { minSegundos: 6, aoPronto: (s) => vistos.push(s) })
    const a = juntar(fala(6), silencio(0.6), fala(3))
    await p.adiantar(a)
    await new Promise((ok) => setTimeout(ok, 0))
    expect(vistos).toEqual(['parte1'])
    const resto = await p.terminar(juntar(a, fala(2)))
    expect(vistos).toEqual(['parte1', 'parte2'])
    expect(resto).toBe('')
  })

  test('um trecho que termina antes do anterior espera a vez: o texto nunca sai fora de ordem', async () => {
    const vistos: string[] = []
    const atrasos = [40, 0]
    let n = 0
    const t = { preparar: async () => {}, transcrever: async () => { const i = n++; await new Promise((ok) => setTimeout(ok, atrasos[i] ?? 0)); return `parte${i + 1}` } }
    const p = criarTranscricaoEmPartes(t, { minSegundos: 6, aoPronto: (s) => vistos.push(s) })
    const a = juntar(fala(6), silencio(0.6), fala(1))
    await p.adiantar(a)
    await p.terminar(juntar(a, fala(2)))
    expect(vistos).toEqual(['parte1', 'parte2'])
  })

  test('trecho vazio (silêncio) não vira espaço sobrando no campo', async () => {
    const vistos: string[] = []
    const textos = ['  ', 'oi']
    let n = 0
    const p = criarTranscricaoEmPartes({ preparar: async () => {}, transcrever: async () => textos[n++] }, { minSegundos: 6, aoPronto: (s) => vistos.push(s) })
    const a = juntar(fala(6), silencio(0.6), fala(1))
    await p.adiantar(a)
    await p.terminar(juntar(a, fala(2)))
    expect(vistos).toEqual(['oi'])
  })
})

test('pendente: o áudio que ainda não foi mandado para o Whisper bom (para o rascunho ao vivo)', async () => {
  const TAXA = 16000
  const t = { preparar: async () => {}, transcrever: async () => 'x' }
  const voz = Float32Array.from({ length: 5 * TAXA }, (_, i) => Math.sin(i / 3) * 0.5)
  const ate = new Float32Array(voz.length + Math.round(0.6 * TAXA) + 1 * TAXA)
  ate.set(voz)
  ate.set(voz.subarray(0, TAXA), voz.length + Math.round(0.6 * TAXA))
  const p = criarTranscricaoEmPartes(t, { minSegundos: 4 })
  expect(p.pendente(ate).length).toBe(ate.length)
  await p.adiantar(ate)
  expect(p.pendente(ate).length).toBeLessThan(2 * TAXA)
  expect(p.pendente(ate).length).toBeGreaterThan(0)
})

test('tira as marcas de ruído que o Whisper inventa ([Música], [Som de fio], (risos)) e espaços sobrando', async () => {
  const { limparTranscricao } = await import('./voz-partes')
  expect(limparTranscricao('[Som de fio] É um aplicativo para... controle de ponto de funcionários. [Música]')).toBe('É um aplicativo para... controle de ponto de funcionários.')
  expect(limparTranscricao('(risos) oi  ')).toBe('oi')
  expect(limparTranscricao('[Música]')).toBe('')
})

// Caso do Elias (02/12/2026): falou por muito tempo, o Whisper bom ficou para trás e o campo parecia travado. Quando o atraso do bom
// passa do limite, os próximos trechos vão para o modelo rápido (o texto acompanha a fala) e o Atlas anota que este computador é lento.
test('texto acompanha a fala: com o Whisper bom atrasado, os próximos trechos vão para o rápido, sempre na ordem', async () => {
  const bomResolve: Array<(s: string) => void> = []
  const bom = { preparar: async () => {}, transcrever: () => new Promise<string>((r) => { bomResolve.push(r) }) }
  const usadosRapido: number[] = []
  const rapido = { preparar: async () => {}, transcrever: async (a: Float32Array) => { usadosRapido.push(Math.round(a.length / TAXA)); return `r${usadosRapido.length}` } }
  const entregues: string[] = []
  let atrasou = 0
  const p = criarTranscricaoEmPartes(bom, { minSegundos: 5, reserva: rapido, maxAtrasoSegundos: 8, aoPronto: (x) => entregues.push(x), aoAtraso: () => { atrasou++ } })
  let audio = juntar(fala(6), silencio(0.5))
  await p.adiantar(audio) // 1º trecho (~6 s) vai para o bom, que ainda não respondeu
  audio = juntar(audio, fala(6), silencio(0.5))
  await p.adiantar(audio) // 2º trecho: o bom tem ~6 s na fila (abaixo de 8): ainda vai para o bom
  audio = juntar(audio, fala(6), silencio(0.5))
  await p.adiantar(audio) // 3º: o bom já tem ~13 s na fila: vai para o rápido
  expect(bomResolve).toHaveLength(2)
  expect(usadosRapido).toHaveLength(1)
  expect(atrasou).toBe(1)
  expect(entregues).toEqual([]) // nada sai fora de ordem: espera o 1º e o 2º
  bomResolve[0]('b1'); bomResolve[1]('b2')
  const fim = p.terminar(juntar(audio, fala(2)))
  await fim
  expect(entregues).toEqual(['b1', 'b2', 'r1', 'r2']) // o finalzinho também foi pelo rápido (o bom ainda estava atrasado? não: já respondeu)
})

test('sem reserva, tudo segue no bom (como antes)', async () => {
  const pedidos: number[] = []
  const t = { preparar: async () => {}, transcrever: async (a: Float32Array) => { pedidos.push(a.length); return 'x' } }
  const p = criarTranscricaoEmPartes(t, { minSegundos: 5, maxAtrasoSegundos: 1 })
  await p.adiantar(juntar(fala(6), silencio(0.5)))
  await p.adiantar(juntar(fala(6), silencio(0.5), fala(6), silencio(0.5)))
  expect(pedidos).toHaveLength(2)
})

// Vídeo do Luiz (02/12/2026): o texto já estava no campo e o aviso "Escrevendo… 98%" seguia lá, esperando o Whisper bom terminar um
// trecho. Depois de parar, um trecho do bom que demora mais que o limite é escrito pelo rápido (o que chegar primeiro vale).
test('depois de parar, trecho preso no Whisper bom é escrito pelo rápido em poucos segundos', async () => {
  const bom = { preparar: async () => {}, transcrever: () => new Promise<string>(() => {}) } // nunca responde
  const rapido = { preparar: async () => {}, transcrever: async () => 'pelo rápido' }
  const entregues: string[] = []
  const p = criarTranscricaoEmPartes(bom, { minSegundos: 5, reserva: rapido, esperaFinalMs: 20, aoPronto: (x) => entregues.push(x) })
  await p.adiantar(juntar(fala(6), silencio(0.5)))
  await p.terminar(juntar(fala(6), silencio(0.5), fala(1)))
  expect(entregues).toEqual(['pelo rápido', 'pelo rápido'])
  expect(p.progresso().feitos).toBeCloseTo(p.progresso().total, 1)
})
