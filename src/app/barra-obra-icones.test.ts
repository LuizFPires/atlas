// Luiz, 19/12/2026 06h59: os ícones do canto de cima ficam menores (não encostam nas abas Obra · Protótipo) e cinza como
// a palavra "Protótipo"; o verde-limão só aparece no hover, no foco ou quando o botão está ligado.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const css = readFileSync(join(__dirname, 'barra-obra.css'), 'utf8')
const regra = (sel: string) => css.match(new RegExp(`(^|\\n)${sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} \\{([^}]*)\\}`))?.[2] ?? ''

describe('ícones do canto de cima', () => {
  test('cinza por padrão, verde-limão no hover e ligado', () => {
    expect(regra('.at-bo__btn')).toMatch(/color: var\(--mute\)/)
    expect(regra('.at-bo__btn:hover, .at-bo__btn:focus-visible')).toMatch(/color: var\(--lime\)/)
    expect(regra('.at-bo__btn--on')).toMatch(/color: var\(--lime\)/)
  })
  test('menores: no máximo 38px, o botão e a chave', () => {
    expect(Number(regra('.at-bo__btn').match(/height: (\d+)px/)![1])).toBeLessThanOrEqual(38)
    expect(Number(regra('.at-bo__chave').match(/height: (\d+)px/)![1])).toBeLessThanOrEqual(38)
  })
})
