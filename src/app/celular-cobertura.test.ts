// @vitest-environment node
// Regra do CLAUDE.md (Luiz, 28/11/2026): tudo que faz a obra andar no computador também pelo celular. Este teste reprova quando:
//  - aparece uma ação nova no Atlas do computador (canal em app/main.cjs) sem dizer como ela fica no celular;
//  - um pedido do celular não existe no servidor, no banco ou no notebook (o botão do celular não chegaria a lugar nenhum);
//  - o celular não usa um pedido que existe (ação esquecida no app);
//  - uma ação do painel do notebook não tem botão no celular.
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { ACOES_NO_MENU_DO_CELULAR, ACOES_SO_INFORMAM, COBERTURA } from './celular-cobertura'
import { TIPOS_PEDIDO_REMOTO } from './celular-remoto'
import { SITE_DA_TRAVA } from './travas'

const raiz = join(__dirname, '..', '..')
const ler = (p: string) => readFileSync(join(raiz, p), 'utf8')

describe('tudo que faz a obra andar também pelo celular', () => {
  const main = ler('app/main.cjs')
  const canais = [...new Set([...main.matchAll(/(?:handle|ipcMain\.on|ipcMain\.handle)\('(atlas:[\w:-]+)'/g)].map((m) => m[1]))]

  test('toda ação do Atlas do computador está classificada (celular, mostra, sozinho, interno ou exceção com motivo)', () => {
    const faltam = canais.filter((c) => !COBERTURA[c])
    expect(faltam, `Classifique em src/app/celular-cobertura.ts: ${faltam.join(', ')}`).toEqual([])
    const sobram = Object.keys(COBERTURA).filter((c) => !canais.includes(c))
    expect(sobram, 'Canais que não existem mais em app/main.cjs').toEqual([])
    for (const [c, v] of Object.entries(COBERTURA)) if ('excecao' in v) expect(v.excecao.length, `${c}: diga o motivo`).toBeGreaterThan(20)
  })

  test('todo pedido do celular existe no servidor, no banco e no notebook', () => {
    const servidor = /TIPOS_PEDIDO = \[([^\]]+)\]/.exec(ler('supabase/functions/_shared/celular.ts'))![1].match(/'(\w+)'/g)!.map((x) => x.slice(1, -1))
    expect(servidor).toEqual([...TIPOS_PEDIDO_REMOTO])
    const migracoes = readFileSyncDir('supabase/migrations').filter((m) => m.endsWith('.sql') && ler(`supabase/migrations/${m}`).includes('celular_pedidos_tipo_check')).sort()
    const ultima = ler(`supabase/migrations/${migracoes.at(-1)}`)
    const banco = /check \(tipo in \(([^)]+)\)\)/.exec(ultima.replace(/\s+/g, ' '))![1].match(/'(\w+)'/g)!.map((x) => x.slice(1, -1))
    expect([...banco].sort()).toEqual([...TIPOS_PEDIDO_REMOTO].sort())
    const executor = ler('src/app/celular-remoto.ts')
    for (const t of TIPOS_PEDIDO_REMOTO) expect(executor, `o notebook não executa '${t}'`).toContain(`case '${t}':`)
  })

  test('o celular usa todos os pedidos (nenhuma ação esquecida no app) e os pedidos citados na cobertura existem', () => {
    const app = readFileSyncDir('src/celular').filter((f) => /\.tsx?$/.test(f) && !/\.test\./.test(f)).map((f) => ler(`src/celular/${f}`)).join('\n')
    for (const t of TIPOS_PEDIDO_REMOTO) expect(app, `o app do celular nunca pede '${t}'`).toMatch(new RegExp(`'${t}'`))
    for (const v of Object.values(COBERTURA)) if ('celular' in v) for (const t of v.celular) expect(TIPOS_PEDIDO_REMOTO).toContain(t)
  })

  test('toda ação do painel do notebook tem botão no celular (menos as que só informam)', () => {
    const tipos = /export type AcaoObra = ([^\n]+)/.exec(ler('src/app/momento-obra.ts'))![1].match(/'(\w+)'/g)!.map((x) => x.slice(1, -1))
    const cartao = ler('src/celular/MomentoCelular.tsx')
    // Luiz (25/12/2026, opção A): o Pausar mora na aba Ajustes da obra (AppCelular.tsx).
    const menu = ler('src/celular/AppCelular.tsx')
    for (const a of tipos) {
      if ((ACOES_SO_INFORMAM as readonly string[]).includes(a)) continue
      if (ACOES_NO_MENU_DO_CELULAR[a]) { expect(menu, `o menu da obra no celular não tem '${a}'`).toContain(ACOES_NO_MENU_DO_CELULAR[a]); continue }
      expect(cartao, `o celular não tem botão para a ação '${a}'`).toContain(`acoes.includes('${a}')`)
    }
  })

  test('os sites das travas são os mesmos no computador e no celular', () => {
    const cjs = ler('app/adaptadores/travas-acoes.cjs')
    for (const [tipo, url] of Object.entries(SITE_DA_TRAVA)) expect(cjs).toContain(`'${tipo}': '${url}'`)
  })

  test('nenhuma tela do celular manda abrir o notebook para fazer a obra andar', () => {
    for (const f of readFileSyncDir('src/celular').filter((x) => /\.tsx$/.test(x) && !/\.test\./.test(x))) expect(ler(`src/celular/${f}`), f).not.toMatch(/Abra o Atlas no notebook/)
  })
})

function readFileSyncDir(dir: string): string[] { return readdirSync(join(raiz, dir)) }
