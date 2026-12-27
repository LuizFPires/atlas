import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from 'vitest'

// Luiz, 27/12/2026 08h12: o menu lateral sumiu no Canteiro. A tela de aprovar os desenhos usava a mesma classe raiz (.at-ct) com
// "position: fixed", e o estilo dela esticou o Canteiro por cima do menu. No app tudo vira uma folha só: cada classe tem um dono.
const PASTAS = ['src/app', 'src/shell', 'src/ui', 'src/celular']
const arquivos = PASTAS.flatMap((p) => readdirSync(p).filter((f) => f.endsWith('.css')).map((f) => join(p, f)))

test('nenhuma classe do Atlas (.at-…) é definida em dois arquivos de estilo', () => {
  const donos = new Map<string, Set<string>>()
  for (const f of arquivos) {
    const css = readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
    for (const m of css.matchAll(/([^{}]+)\{/g)) for (const s of m[1].split(',')) {
      const c = /^\.at-[\w-]+$/.exec(s.trim())?.[0]
      if (c) donos.set(c, (donos.get(c) ?? new Set()).add(f))
    }
  }
  expect(donos.size).toBeGreaterThan(100)
  expect([...donos].filter(([, fs]) => fs.size > 1).map(([c, fs]) => `${c}: ${[...fs].join(' + ')}`)).toEqual([])
})
