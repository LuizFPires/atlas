import { describe, expect, it } from 'vitest'
import { contraste, harmonias, temaDoTrio, type Tema, type Trio } from './cores'
import { JEITOS } from './jeitos'

// Dica 4 do print "7 things I check before I call a UI done" (Luiz, 12/12/2026): texto e botão precisam de contraste.
// 4,5 é o mínimo recomendado para texto comum.
const MIN = 4.5

function conferir(nome: string, t: Tema) {
  const pares: [string, string, string][] = [
    ['texto no fundo', t.txt, t.bg], ['texto no cartão', t.txt, t.card], ['letra do botão principal', t.prit, t.pri],
    ['texto de apoio no fundo', t.mute, t.bg], ['destaque usado como texto', t.prid, t.bg], ['texto do menu', t.menut, t.menu],
  ]
  for (const [oque, a, b] of pares) expect(contraste(a, b), `${nome}: ${oque} (${a} em ${b})`).toBeGreaterThanOrEqual(MIN)
}

describe('contraste dos jeitos', () => {
  it('mede o contraste entre duas cores (1 = iguais, 21 = preto no branco)', () => {
    expect(contraste('#000000', '#ffffff')).toBeCloseTo(21, 0)
    expect(contraste('#777777', '#777777')).toBe(1)
    expect(contraste('#fff', '#000')).toBeCloseTo(21, 0)
  })

  it('os 10 jeitos, com as cores do Atlas, passam do mínimo', () => {
    for (const j of JEITOS) conferir(j.nome, j.tema)
  })

  it('cada jeito com cada combinação pronta passa do mínimo', () => {
    for (const j of JEITOS) for (const s of harmonias(j.tema.pri)) conferir(`${j.nome} + ${s.nome}`, temaDoTrio(j.tema, s))
  })

  it('qualquer cor que o cliente escolher continua legível (300 combinações sorteadas)', () => {
    let semente = 20261212
    const sorteio = () => { semente = (semente * 1103515245 + 12345) % 2147483648; return semente / 2147483648 }
    const cor = () => `#${[0, 0, 0].map(() => Math.floor(sorteio() * 256).toString(16).padStart(2, '0')).join('')}`
    for (let n = 0; n < 300; n++) {
      const trio: Trio = { a: cor(), b: cor(), c: cor() }
      conferir(`${trio.a} ${trio.b} ${trio.c}`, temaDoTrio(JEITOS[n % 10].tema, trio))
    }
  })
})
