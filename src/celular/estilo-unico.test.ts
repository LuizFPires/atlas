import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'

// Luiz (28/12/2026 20h57, print): "Avisos da obra" espremido numa coluna. A chave pequena e a chave larga da nuvem tinham o MESMO nome
// (.cel-chave), e a segunda esticou a primeira. Aqui, a mesma classe não pode ter dois tamanhos ou bordas diferentes.
const css = readFileSync('src/celular/celular.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/@[^{;]+\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, '')
const regras = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].flatMap((m) => m[1].split(',').map((c) => [c.trim(), m[2]] as const)).filter(([c]) => /^\.[\w-]+$/.test(c))
const valor = (corpo: string, p: string) => corpo.split(';').map((x) => x.split(':')).find(([k]) => k.trim() === p)?.[1]?.trim()

test('nenhuma classe do celular é definida duas vezes com largura ou "all" diferentes', () => {
  expect(regras.length).toBeGreaterThan(200)
  const brigas = [...new Set(regras.map(([c]) => c))].filter((c) => ['width', 'all', 'display'].some((p) => {
    const vs = regras.filter(([x]) => x === c).map(([, corpo]) => valor(corpo, p)).filter(Boolean)
    return new Set(vs).size > 1
  }))
  expect(brigas).toEqual([])
})
test('o texto do botão quebra em duas linhas em vez de sair pelos lados', () => {
  const botao = regras.find(([c]) => c === '.cel-botao')![1]
  expect(valor(botao, 'white-space')).toBeUndefined()
  expect(valor(botao, 'height')).toBeUndefined()
})
