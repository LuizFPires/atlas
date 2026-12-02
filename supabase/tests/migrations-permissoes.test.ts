// Toda tabela criada pelas migrations aplicadas pelo GitHub (0031 em diante) dá acesso ao service_role, o papel das funções do
// servidor. Caso de 02/12/2026: 0042, 0043, 0045 e 0046 esqueceram, e Travas e Consumo do admin davam erro no servidor.
import fs from 'node:fs'
import path from 'node:path'
import { expect, it } from 'vitest'

const pasta = path.resolve(__dirname, '../migrations') + '/'
const arquivos = fs.readdirSync(pasta).filter((n) => /^\d{4}_.*\.sql$/.test(n) && n >= '0031').sort()
const todo = arquivos.map((n) => fs.readFileSync(pasta + n, 'utf8')).join('\n').toLowerCase()

it('toda tabela nova (0031+) tem grant para o service_role, e as com bigserial também na sequência', () => {
  const faltam: string[] = []
  for (const n of arquivos) {
    const sql = fs.readFileSync(pasta + n, 'utf8').toLowerCase()
    for (const m of sql.matchAll(/create table if not exists (\w+)\s*\(([\s\S]*?)\n\);/g)) {
      const tabela = m[1]
      if (!new RegExp(`grant [^;]*\\bon ${tabela}\\b[^;]*to service_role`).test(todo)) faltam.push(`${n}: ${tabela}`)
      if (/\bbigserial\b|\bserial\b/.test(m[2]) && !new RegExp(`grant [^;]*on sequence ${tabela}_id_seq[^;]*to service_role`).test(todo)) faltam.push(`${n}: ${tabela}_id_seq`)
    }
  }
  expect(arquivos.length).toBeGreaterThan(10)
  expect(faltam).toEqual([])
})
