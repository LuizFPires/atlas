import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from 'vitest'

// Luiz, 27/12/2026 09h26 (print): o pedido comprido cabia em duas linhas. O campo de texto longo cresce com o que está escrito.
const css = (f: string) => readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')

test('todo campo de texto longo cresce com o texto, até um limite que deixa os botões à vista', () => {
  const regra = /:where\(textarea\)\s*\{([^}]*)\}/.exec(css('src/styles/tokens.css'))?.[1] ?? ''
  expect(regra).toMatch(/field-sizing:\s*content/); expect(regra).toMatch(/width:\s*100%/); expect(regra).toMatch(/max-height:/)
})

test('nenhum campo de texto longo fica preso numa altura fixa', () => {
  const presos: string[] = []
  for (const p of ['src/app', 'src/celular', 'src/ui', 'src/shell']) for (const f of readdirSync(p)) {
    if (f.endsWith('.css')) for (const m of css(join(p, f)).matchAll(/([^{}]*textarea[^{}]*)\{([^}]*)\}/g)) if (/(^|[;\s])height:\s*(?!auto)/.test(m[2])) presos.push(`${f}: ${m[1].trim()}`)
    if (f.endsWith('.tsx') && !f.includes('.test.')) for (const m of readFileSync(join(p, f), 'utf8').matchAll(/<textarea[^\n]*?style=\{\{ height/g)) presos.push(`${f}: ${m[0].slice(0, 60)}`)
  }
  expect(presos).toEqual([])
})
