import { expect, test } from 'vitest'
import { conferirChave } from './conferir-chave'
const r = (status: number, corpo: unknown, h: Record<string, string> = {}) => (async () => new Response(JSON.stringify(corpo), { status, headers: h })) as unknown as typeof fetch
test('diz de quem é a conta, recusa chave ruim e sem permissão, e não trava quando o site não responde', async () => {
  expect(await conferirChave('github', 'x', r(200, { login: 'igor' }, { 'x-oauth-scopes': 'repo, workflow, read:org, gist' }))).toEqual({ ok: true, usuario: 'igor' })
  expect(await conferirChave('github', 'x', r(200, { login: 'igor' }, { 'x-oauth-scopes': 'repo' }))).toEqual({ ok: false, motivo: 'permissoes' })
  expect(await conferirChave('github', 'x', r(401, {}))).toEqual({ ok: false, motivo: 'recusada' })
  expect(await conferirChave('vercel', 'x', r(200, { user: { username: 'ze' } }))).toEqual({ ok: true, usuario: 'ze' })
  expect(await conferirChave('vercel', 'x', (async () => { throw new TypeError('cors') }) as unknown as typeof fetch)).toEqual({ ok: true, usuario: null })
})
