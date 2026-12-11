// Luiz, 11/12/2026: o agendador do GitHub (a cada 5 min) atrasou horas e a obra do Talkin ficou parada com o notebook
// desligado. O relógio da conferência da nuvem passa a morar no próprio banco (pg_cron + pg_net), a cada minuto.
import fs from 'node:fs'
import path from 'node:path'
import { expect, it } from 'vitest'

const pasta = path.resolve(__dirname, '../migrations') + '/'
const sql = fs.readdirSync(pasta).filter((n) => /^\d{4}_.*\.sql$/.test(n)).map((n) => fs.readFileSync(pasta + n, 'utf8')).join('\n')

it('o banco chama a conferência da nuvem a cada minuto, sem segredo nenhum no arquivo', () => {
  expect(sql).toMatch(/create extension if not exists pg_cron/i)
  expect(sql).toMatch(/create extension if not exists pg_net/i)
  const job = sql.match(/cron\.schedule\(\s*'atlas-nuvem-vigiar',\s*'\* \* \* \* \*',[\s\S]*?\);/)
  expect(job).not.toBeNull()
  expect(job![0]).toContain('/functions/v1/api/nuvem/vigiar')
  expect(job![0]).not.toMatch(/authorization|bearer|apikey|service_role/i)
})
