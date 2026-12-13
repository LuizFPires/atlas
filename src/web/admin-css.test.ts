// @vitest-environment node
// O ícone do calendário dos campos de data do painel é verde-limão (destaque do design system), não o cinza padrão do navegador.
// (O Vitest devolve CSS vazio no import ?raw; lemos o arquivo pelo Node, que entra por nome em variável — sem @types/node.)
const mod = (nome: string): Promise<unknown> => import(/* @vite-ignore */ nome)
let css = ''

beforeAll(async () => {
  const fs = (await mod('node:fs')) as { readFileSync(p: string, e: string): string }
  const { fileURLToPath } = (await mod('node:url')) as { fileURLToPath(u: string): string }
  const path = (await mod('node:path')) as { resolve(...p: string[]): string }
  css = fs.readFileSync(path.resolve(fileURLToPath(import.meta.url), '..', 'admin.css'), 'utf8')
})

describe('admin.css — ícone do calendário', () => {
  const regra = () => css.match(/\.ad-campo-data input\[type="date"\]::-webkit-calendar-picker-indicator\s*\{([^}]*)\}/)

  it('existe uma regra para o ícone do calendário dos campos de data', () => {
    expect(regra()).not.toBeNull()
  })

  it('pinta o ícone com o verde-limão por máscara (troca o desenho cinza do navegador)', () => {
    const corpo = regra()?.[1] ?? ''
    expect(corpo).toMatch(/background:\s*var\(--lime\)/)
    expect(corpo).toMatch(/-webkit-mask:\s*url\("data:image\/svg\+xml/)
    expect(corpo).toMatch(/(^|[;\s])mask:\s*url\("data:image\/svg\+xml/)
  })
})

// Luiz, 13/12/2026 (17h09 e 17h10): títulos do funil parados no alto; os 4 ícones da Carteira numa linha só.
describe('admin.css — funil e Carteira', () => {
  it('o topo da coluna do funil é sticky e o quadro corta com clip (hidden quebraria o sticky)', () => {
    expect(css).toMatch(/\.crm-coluna-topo\s*\{[^}]*position:\s*sticky;[^}]*top:\s*0/)
    expect(css).toMatch(/\.crm-quadro--sanfona\s*\{[^}]*overflow-x:\s*clip/)
    expect(css).toMatch(/\.crm-quadro--sanfona \.crm-coluna\s*\{[^}]*overflow:\s*clip/)
  })
  // Luiz, 13/12/2026 (17h45): com clip o quadro deixou de ser caixa de rolagem e cresceu até caber todas as colunas
  // abertas (rolagem para o lado de volta). min-width: 0 devolve o tamanho da tela para a conta da sanfona.
  it('o quadro do funil não cresce além da tela (min-width: 0)', () => {
    expect(css).toMatch(/\.crm-quadro--sanfona\s*\{[^}]*min-width:\s*0/)
  })
  it('a coluna de ações da lista de leads cabe os 4 botões (4 × 34 px + 3 × 6 px) e não quebra linha', () => {
    const cols = css.match(/\.cr-linha\s*\{[^}]*grid-template-columns:([^;]*);/)?.[1] ?? ''
    expect(Number(cols.trim().split(/\s+/).pop()?.replace('px', ''))).toBeGreaterThanOrEqual(4 * 34 + 3 * 6)
    expect(css).toMatch(/\.cr-linha > \.cr-acoes\s*\{[^}]*flex-wrap:\s*nowrap/)
  })
})
