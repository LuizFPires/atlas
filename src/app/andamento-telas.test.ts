import { andamentoDoDesenho } from './andamento-telas'

// Luiz, 23/11/2026: "Leva uns 8 minutos" fixo, e o relógio já em 10:49 com a barra cheia. Agora a conta usa as telas de verdade.
test('antes do mapa: não promete minutos e fica nas primeiras etapas', () => {
  const a = andamentoDoDesenho({ segundos: 40, total: 0, prontas: 0, segundosAteMapa: null })
  expect(a.etapa).toBeLessThanOrEqual(1)
  expect(a.pct).toBeLessThanOrEqual(10)
  expect(a.nota).toMatch(/Montando o mapa de telas/)
  expect(a.nota).not.toMatch(/minuto/)
})

test('com telas prontas: a barra segue as telas e o tempo sai da velocidade real', () => {
  // mapa saiu aos 60 s; 4 de 12 telas prontas aos 300 s → 60 s por tela → faltam 8 × 60 s + conferência ≈ 9 minutos
  const a = andamentoDoDesenho({ segundos: 300, total: 12, prontas: 4, segundosAteMapa: 60 })
  expect(a.etapa).toBe(2)
  expect(a.pct).toBeGreaterThan(30)
  expect(a.pct).toBeLessThan(50)
  expect(a.nota).toBe('Faltam 8 de 12 telas · mais ou menos 9 minutos.')
})

test('mapa pronto e nenhuma tela ainda: estimativa pela média e diz quantas telas são', () => {
  const a = andamentoDoDesenho({ segundos: 70, total: 10, prontas: 0, segundosAteMapa: 60 })
  expect(a.nota).toMatch(/^Faltam 10 de 10 telas · mais ou menos \d+ minutos\.$/)
})

test('falta pouco: fala "menos de 1 minuto", nunca "0 minutos"', () => {
  const a = andamentoDoDesenho({ segundos: 600, total: 10, prontas: 9, segundosAteMapa: 60 })
  expect(a.nota).toBe('Falta 1 de 10 telas · mais ou menos 2 minutos.')
  const b = andamentoDoDesenho({ segundos: 2000, total: 30, prontas: 29, segundosAteMapa: 1 })
  expect(b.nota).not.toMatch(/ 0 minuto/)
})

test('todas desenhadas: última etapa, barra quase cheia e sem prometer tempo', () => {
  const a = andamentoDoDesenho({ segundos: 650, total: 12, prontas: 12, segundosAteMapa: 60 })
  expect(a.etapa).toBe(4)
  expect(a.pct).toBeGreaterThanOrEqual(95)
  expect(a.pct).toBeLessThan(100)
  expect(a.nota).toBe('Todas as 12 telas desenhadas. Quase lá: o Claude está conferindo tudo.')
})

// Luiz, 02/12/2026: "quero otimizar essa estimativa para o usuário ter certeza do prazo". A tela reaberta com 35 de 40 telas
// prontas media 35 telas em 33 s e dizia "mais ou menos 1 minuto". Agora a previsão sai do relógio do motor (lotes reais).
describe('previsão pelo relógio do motor', () => {
  const MIN = 60_000
  const base = Date.UTC(2026, 11, 2, 16, 0, 0) // 13:00 em Brasília
  const hora = (ms: number) => new Date(ms).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
  const lote = (telas: number, ini: number | null, fim: number | null = null) => ({ telas, inicioMs: ini === null ? null : base + ini * MIN, fimMs: fim === null ? null : base + fim * MIN })

  test('caso do print: tela reaberta no fim não diz "1 minuto"; usa a duração real dos lotes', () => {
    // 40 telas = 8 lotes. 1º lote: 0→4 min. Depois 3 de cada vez, 4 min cada: 4→8, 8→12 (já foram 7 lotes = 35 telas);
    // o 8º começou aos 12 min. Agora são 12,5 min (a tela acabou de abrir): falta ~3,5 min + fechamento.
    const tempo = { inicioMs: base - 2 * MIN, agoraMs: base + 12.5 * MIN, juntos: 3, previstoLoteMs: null, previstoMapaMs: null,
      lotes: [lote(5, 0, 4), lote(5, 4, 8), lote(5, 4, 8), lote(5, 4, 8), lote(5, 8, 12), lote(5, 8, 12), lote(5, 8, 12), lote(5, 12)] }
    const a = andamentoDoDesenho({ agoraMs: base + 12.5 * MIN, total: 40, prontas: 35, tempo })
    expect(a.nota).toBe(`Faltam 5 de 40 telas · termina por volta das ${hora(base + 17 * MIN)} (uns 4 minutos).`)
    expect(a.pct).toBeGreaterThan(80)
    expect(a.desdeMs).toBe(base - 2 * MIN) // o relógio conta desde o começo de verdade
  })

  test('antes do 1º lote, com o ritmo deste computador guardado: já dá a hora, e o 1º lote vai sozinho', () => {
    // 22 telas = 5 lotes de até 5. Ritmo guardado: 3 min por lote. 1º sozinho (0→3), depois 3 juntos (3→6) e 1 (6→9).
    const tempo = { inicioMs: base, agoraMs: base + 1 * MIN, juntos: 3, previstoLoteMs: 3 * MIN, previstoMapaMs: MIN,
      lotes: [lote(5, 0), lote(5, null), lote(5, null), lote(5, null), lote(2, null)] }
    const a = andamentoDoDesenho({ agoraMs: base + 1 * MIN, total: 22, prontas: 0, tempo })
    expect(a.nota).toBe(`Faltam 22 de 22 telas · termina por volta das ${hora(base + 10 * MIN)} (uns 9 minutos).`)
  })

  test('sem histórico neste computador: diz que é a 1ª previsão e que fica mais certa no 1º lote', () => {
    const tempo = { inicioMs: base, agoraMs: base + MIN, juntos: 3, previstoLoteMs: null, previstoMapaMs: null, lotes: [lote(5, 0), lote(5, null)] }
    const a = andamentoDoDesenho({ agoraMs: base + MIN, total: 10, prontas: 0, tempo })
    expect(a.nota).toMatch(/^Faltam 10 de 10 telas · primeira previsão: por volta das \d\d:\d\d\. Fica mais certa quando o primeiro lote ficar pronto\.$/)
  })

  test('lote que passou da conta não promete "termina já": conta um pouco mais', () => {
    const tempo = { inicioMs: base, agoraMs: base + 10 * MIN, juntos: 3, previstoLoteMs: null, previstoMapaMs: null, lotes: [lote(5, 0, 4), lote(5, 4)] }
    const a = andamentoDoDesenho({ agoraMs: base + 10 * MIN, total: 10, prontas: 5, tempo })
    expect(a.nota).toMatch(/termina por volta das .* \(uns [1-2] minutos?\)|menos de 1 minuto/)
  })

  test('a hora prevista não fica pulando enquanto nenhum lote termina', () => {
    const lotes = [lote(5, 0, 4), lote(5, 4), lote(5, 4)]
    const em = (min: number) => andamentoDoDesenho({ agoraMs: base + min * MIN, total: 15, prontas: 5, tempo: { inicioMs: base, agoraMs: base + min * MIN, juntos: 3, previstoLoteMs: null, previstoMapaMs: null, lotes } }).nota.replace(/ \(.*/, '')
    expect(em(5)).toBe(em(7))
  })

  test('montando o mapa: diz quando o mapa deve sair (ritmo guardado)', () => {
    const tempo = { inicioMs: base, agoraMs: base + 30_000, juntos: 3, previstoLoteMs: null, previstoMapaMs: 2 * MIN, lotes: [] }
    const a = andamentoDoDesenho({ agoraMs: base + 30_000, total: 0, prontas: 0, tempo })
    expect(a.nota).toBe(`Montando o mapa de telas: deve sair por volta das ${hora(base + 2 * MIN)}. Depois, o Atlas mostra a hora em que as telas ficam prontas.`)
    expect(a.desdeMs).toBe(base)
  })
})

// Luiz (02/12/2026, print do Elias): com o desenho parado, a tela dizia "mais ou menos 155 minutos". Parado não promete prazo.
test('desenho parado (sem o relógio do motor): diz quantas faltam e não inventa minutos', () => {
  const a = andamentoDoDesenho({ segundos: 30, total: 38, prontas: 5, segundosAteMapa: 1, parado: true })
  expect(a.nota).toBe('Faltam 33 de 38 telas. A hora de término aparece assim que o desenho voltar a andar.')
  expect(a.nota).not.toMatch(/minuto/)
})
