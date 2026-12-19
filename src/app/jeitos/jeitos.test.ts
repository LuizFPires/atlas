import { createRequire } from 'node:module'
import { describe, expect, it } from 'vitest'
import { FRASES } from './moldes'
import { JEITOS, jeitoNovoValido, limparFrases, PASSOS, REGRAS_DE_UI, telaCelular, telaComputador, telasDoComputador, telasParaGuardar } from './jeitos'
import { corValida } from './cores'

const semTexto = (html: string) => html.replace(/>[^<]*</g, '><')

describe('os 10 jeitos de usar', () => {
  it('são 10, com nome, explicação e um tema de cores válidas', () => {
    expect(JEITOS.map((j) => j.nome)).toEqual(['Vitrine', 'Painel', 'Linha do tempo', 'Conversa', 'Um de cada vez', 'Cofre', 'Quadro', 'Lista', 'Mosaico', 'Mural'])
    for (const j of JEITOS) {
      expect(j.de.length).toBeGreaterThan(20)
      for (const c of [j.tema.bg, j.tema.card, j.tema.pri, j.tema.prit, j.tema.txt, j.tema.menu]) expect(corValida(c)).toBe(true)
    }
    expect(new Set(JEITOS.map((j) => j.k)).size).toBe(10)
  })

  it('cada jeito tem 5 telas de celular (apresentar, descobrir, usar, entender, concluir) e 3 de computador', () => {
    expect(PASSOS.map((p) => p.nome)).toEqual(['Apresentar', 'Descobrir', 'Usar', 'Entender', 'Concluir'])
    for (const j of JEITOS) {
      for (let p = 0; p < 5; p++) {
        const h = telaCelular(j.k, p)
        expect(h.startsWith(`<div class="real F kt k${j.k}">`)).toBe(true)
        expect(h).not.toContain('undefined')
      }
      for (let t = 0; t < 3; t++) {
        const h = telaComputador(j.k, t)
        expect(h.startsWith(`<div class="real kt kw k${j.k}">`)).toBe(true)
        expect(h).not.toContain('undefined')
      }
    }
  })

  it('jeito ou tela que não existe não devolve nada', () => {
    expect(telaCelular(11, 0)).toBe('')
    expect(telaCelular(1, 5)).toBe('')
    expect(telaComputador(0, 0)).toBe('')
    expect(telaComputador(1, 3)).toBe('')
  })

  it('as frases da ideia do cliente trocam o que se lê, sem mexer na arrumação', () => {
    const minhas = FRASES.map((f) => (f === 'Barbearia do Zé' ? 'Clínica da Ana' : f))
    const h = telaCelular(2, 0, minhas)
    expect(h).toContain('Clínica da Ana')
    expect(h).not.toContain('Barbearia do Zé')
    expect(semTexto(h)).toBe(semTexto(telaCelular(2, 0)))
  })

  it('texto de fora nunca vira código: marcação e aspas entram como texto', () => {
    const feias = FRASES.map(() => '<img src=x onerror=alert(1)>"\'`${F[0]}')
    for (const j of JEITOS) {
      const h = telaCelular(j.k, 1, feias) + telaComputador(j.k, 0, feias)
      expect(h).not.toContain('<img src=x')
      expect(h).toContain('&lt;img src=x onerror=alert(1)&gt;')
      expect(semTexto(h)).toBe(semTexto(telaCelular(j.k, 1) + telaComputador(j.k, 0)))
    }
  })

  it('limpa o que o Claude mandar: mesma quantidade de frases, sem controle, sem exagero de tamanho', () => {
    const veio: unknown[] = FRASES.map((f) => f)
    veio[0] = '  Maria\u0000 \n Silva  '
    veio[1] = 'x'.repeat(500)
    veio[2] = 42
    veio[3] = ''
    const l = limparFrases(veio)
    expect(l).toHaveLength(FRASES.length)
    expect(l[0]).toBe('Maria Silva')
    expect(l[1].length).toBeLessThanOrEqual(Math.max(24, FRASES[1].length * 2))
    expect(l[2]).toBe(FRASES[2])
    expect(l[3]).toBe(FRASES[3])
  })

  it('resposta que não é uma lista do tamanho certo é recusada inteira (ficam as frases do Atlas)', () => {
    expect(limparFrases(null)).toEqual([...FRASES])
    expect(limparFrases('oi')).toEqual([...FRASES])
    expect(limparFrases(['só uma'])).toEqual([...FRASES])
  })

  it('os nomes das telas do computador acompanham as frases', () => {
    expect(telasDoComputador()).toEqual(['Início', 'Clientes', 'Novo horário'])
    const minhas = FRASES.map((f) => (f === 'Clientes' ? 'Pacientes' : f === 'Novo horário' ? 'Nova consulta' : f))
    expect(telasDoComputador(minhas)).toEqual(['Início', 'Pacientes', 'Nova consulta'])
  })

  it('leva para o design system da obra as regras de UI que as telas de escolha não mostram', () => {
    const tudo = REGRAS_DE_UI.join(' ')
    for (const palavra of ['grade de 4', 'contraste', 'apertado', 'carregando', 'vazia', 'erro', 'tablet', 'botão principal'])
      expect(tudo).toContain(palavra)
    expect(REGRAS_DE_UI.length).toBeGreaterThanOrEqual(7)
  })

  it('o computador escreve no design system os mesmos nomes de jeito e as mesmas regras de UI da tela', () => {
    const doComputador = createRequire(import.meta.url)('../../../app/adaptadores/jeitos-arrumacao.cjs') as { ARRUMACAO: Record<number, { nome: string }>; REGRAS_DE_UI: string[] }
    expect(doComputador.REGRAS_DE_UI).toEqual([...REGRAS_DE_UI])
    for (const j of JEITOS) expect(doComputador.ARRUMACAO[j.k].nome).toBe(j.nome)
  })
})

// Luiz, 19/12/2026 04h25: o jeito novo desenhado do zero.
describe('jeito desenhado do zero', () => {
  const desenho = { css: '.x{color:var(--s-pri)}', celular: ['<p>1</p>', '<p>2</p>', '<p>3</p>', '<p>4</p>', '<p>5</p>'], computador: ['<p>A</p>', '<p>B</p>', '<p>C</p>'] }
  it('jeitoNovoValido guarda o desenho (5 + 3 telas); faltando tela, o desenho não entra', () => {
    const j = jeitoNovoValido({ base: 5, nome: 'Pregão', de: '', a: '#0f1512', b: '#1c2a22', c: '#c8f04a', desenho })
    expect(j?.desenho?.celular).toHaveLength(5)
    expect(jeitoNovoValido({ base: 5, nome: 'Pregão', de: '', a: '#0f1512', b: '#1c2a22', c: '#c8f04a', desenho: { ...desenho, celular: ['<p>1</p>'] } })?.desenho).toBeUndefined()
  })
  it('telasParaGuardar usa as telas do desenho, com o CSS dele e as cores do cliente', () => {
    const t = telasParaGuardar(JEITOS[4], [], { a: '#0f1512', b: '#1c2a22', c: '#c8f04a' }, 'barbearia', desenho)
    expect(t.map((x) => x.nome)).toEqual(['celular-1', 'celular-2', 'celular-3', 'celular-4', 'celular-5', 'computador-1', 'computador-2', 'computador-3'])
    expect(t[0].html).toContain('<p>1</p>')
    expect(t[0].html).toContain('.x{color:var(--s-pri)}')
    expect(t[0].html).toContain('--s-pri:#c8f04a')
  })
})
