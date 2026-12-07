// @vitest-environment node
// M96 — ligar a nuvem de uma obra: a chave da nuvem (só a máquina do GitHub do cliente usa) e o app do Atlas no GitHub dele.
import { generateKeyPairSync, createVerify } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { tratar } from '../functions/_shared/http.ts'
import { criarCanalNuvemMemoria, criarCanalVezMemoria } from '../functions/_shared/memoria.ts'
import { idDaObra, jwtDoApp, repoValido } from '../functions/_shared/nuvem.ts'
import { TOKEN } from './helpers.ts'
import { comDoisClientes } from './helpers-portal.ts'

const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 })
const PEM_PKCS1 = privateKey.export({ type: 'pkcs1', format: 'pem' }) as string

async function preparar(github?: { instalado?: boolean; appConfigurado?: boolean }) {
  const m = await comDoisClientes()
  const nuvem = criarCanalNuvemMemoria()
  const vez = criarCanalVezMemoria()
  const chamadasGithub: string[] = []
  const app = github?.appConfigurado === false ? undefined : {
    id: '123', nome: 'atlas-ia', chave: PEM_PKCS1,
    buscar: async (url: string) => { chamadasGithub.push(url); return new Response(github?.instalado ? JSON.stringify({ id: 99 }) : '{}', { status: github?.instalado ? 200 : 404 }) },
  }
  const c = m.ctx({ nuvem, vez, githubApp: app, carregarKit: async () => [{ caminho: '.claude/agents/arquiteto.md', conteudo: '# Arquiteto' }, { caminho: '.claude/hooks/x.cjs', conteudo: 'module.exports = 1' }] })
  const pc = (rota: string, corpo: object = {}) =>
    tratar(c, new Request(`https://x.test/functions/v1/api${rota}`, { method: 'POST', headers: { 'X-Atlas-Dispositivo': TOKEN }, body: JSON.stringify({ email: 'ana@loja.com', computador_hash: 'a'.repeat(64), ...corpo }) }))
  const maquina = (rota: string, chave: string, corpo: object = {}) =>
    tratar(c, new Request(`https://x.test/functions/v1/api${rota}`, { method: 'POST', headers: { 'X-Atlas-Nuvem': chave }, body: JSON.stringify(corpo) }))
  return { m, nuvem, vez, pc, maquina, chamadasGithub }
}

describe('regras puras', () => {
  it('repoValido e idDaObra (o mesmo número que o computador calcula em vez.cjs)', async () => {
    expect(repoValido('Ana/Agenda-Barbearia')).toBe(true)
    for (const r of ['ana', 'ana/../x', 'ana/x/y', '/x', 'ana/x y', '']) expect(repoValido(r)).toBe(false)
    expect(await idDaObra('Ana/Agenda-Barbearia')).toBe(await idDaObra('ana/agenda-barbearia'))
    // Mesmo resultado do computador: 'g' + sha256 em minúsculas, 32 letras.
    const { createHash } = await import('node:crypto')
    expect(await idDaObra('ana/agenda')).toBe('g' + createHash('sha256').update('ana/agenda').digest('hex').slice(0, 32))
  })
  it('jwtDoApp: assinado com a chave do app (formato PKCS#1 que o GitHub entrega), vale 9 minutos', async () => {
    const agora = new Date('2026-12-07T12:00:00Z')
    const jwt = await jwtDoApp('123', PEM_PKCS1, agora)
    const [h, p, s] = jwt.split('.')
    const corpo = JSON.parse(Buffer.from(p, 'base64url').toString())
    expect(corpo).toEqual({ iss: '123', iat: agora.getTime() / 1000 - 60, exp: agora.getTime() / 1000 + 540 })
    expect(JSON.parse(Buffer.from(h, 'base64url').toString())).toEqual({ alg: 'RS256', typ: 'JWT' })
    const v = createVerify('RSA-SHA256'); v.update(`${h}.${p}`)
    expect(v.verify(privateKey, Buffer.from(s, 'base64url'))).toBe(true)
  })
})

describe('ligar a nuvem de uma obra (computador)', () => {
  it('devolve a chave da nuvem uma vez só e o endereço para instalar o app do Atlas; o servidor guarda só o resumo da chave', async () => {
    const { pc, nuvem } = await preparar()
    const r = await (await pc('/nuvem/ligar', { repo: 'ana/agenda' })).json()
    expect(r.chave).toMatch(/^an_[0-9a-f]{64}$/)
    expect(r.obra_id).toBe(await idDaObra('ana/agenda'))
    expect(r.instalar_url).toBe('https://github.com/apps/atlas-ia/installations/new')
    expect(JSON.stringify([...nuvem.dados.values()])).not.toContain(r.chave)
    // Ligar de novo troca a chave (a velha para de valer).
    const r2 = await (await pc('/nuvem/ligar', { repo: 'ana/agenda' })).json()
    expect(r2.chave).not.toBe(r.chave)
    expect(nuvem.dados.size).toBe(1)
  })
  it('situação: diz se o app do Atlas já está instalado no repositório', async () => {
    const sem = await preparar({ instalado: false })
    expect(await (await sem.pc('/nuvem/situacao', { repo: 'ana/agenda' })).json()).toEqual({ app_instalado: false, instalar_url: 'https://github.com/apps/atlas-ia/installations/new' })
    const com = await preparar({ instalado: true })
    expect(await (await com.pc('/nuvem/situacao', { repo: 'ana/agenda' })).json()).toMatchObject({ app_instalado: true })
    expect(com.chamadasGithub[0]).toBe('https://api.github.com/repos/ana/agenda/installation')
  })
  it('situação pela conta (na instalação, antes de existir repositório): confere a instalação do app na conta do dono', async () => {
    const com = await preparar({ instalado: true })
    expect(await (await com.pc('/nuvem/situacao', { dono: 'Ana' })).json()).toMatchObject({ app_instalado: true })
    expect(com.chamadasGithub[0]).toBe('https://api.github.com/users/Ana/installation')
    expect((await com.pc('/nuvem/situacao', { dono: 'ana/x' })).status).toBe(400)
  })
  it('sem o app do Atlas configurado no servidor: 503 com aviso calmo', async () => {
    const { pc } = await preparar({ appConfigurado: false })
    const r = await pc('/nuvem/situacao', { repo: 'ana/agenda' })
    expect(r.status).toBe(503)
  })
  it('repositório inválido: 400', async () => {
    const { pc } = await preparar()
    expect((await pc('/nuvem/ligar', { repo: 'ana/../x' })).status).toBe(400)
  })
})

describe('a máquina da nuvem (com a chave da nuvem)', () => {
  it('pega, bate e solta a vez da obra dela', async () => {
    const { pc, maquina, vez } = await preparar()
    const { chave, obra_id } = await (await pc('/nuvem/ligar', { repo: 'ana/agenda' })).json()
    expect(await (await maquina('/nuvem/maquina/vez/pegar', chave)).json()).toEqual({ pega: true, com: 'nuvem', devolver: false })
    expect([...vez.dados.keys()][0]).toContain(obra_id)
    expect(await (await maquina('/nuvem/maquina/vez/bater', chave)).json()).toEqual({ com_a_obra: true, devolver: false })
    expect(await (await maquina('/nuvem/maquina/vez/soltar', chave)).json()).toEqual({ ok: true })
  })
  it('com o computador trabalhando, a nuvem não pega', async () => {
    const { pc, maquina } = await preparar()
    const { chave, obra_id } = await (await pc('/nuvem/ligar', { repo: 'ana/agenda' })).json()
    await pc('/nuvem/vez/pegar', { obra_id, lugar: 'computador' })
    expect(await (await maquina('/nuvem/maquina/vez/pegar', chave)).json()).toEqual({ pega: false, com: 'computador', devolver: false })
  })
  it('chave errada, velha ou ausente: 401', async () => {
    const { pc, maquina } = await preparar()
    const { chave } = await (await pc('/nuvem/ligar', { repo: 'ana/agenda' })).json()
    await pc('/nuvem/ligar', { repo: 'ana/agenda' })
    expect((await maquina('/nuvem/maquina/vez/pegar', chave)).status).toBe(401)
    expect((await maquina('/nuvem/maquina/vez/pegar', 'an_' + '0'.repeat(64))).status).toBe(401)
    expect((await maquina('/nuvem/maquina/vez/pegar', '')).status).toBe(401)
  })
  it('licença parada (cancelada): a chave da nuvem não vale', async () => {
    const { m, pc, maquina } = await preparar()
    const { chave } = await (await pc('/nuvem/ligar', { repo: 'ana/agenda' })).json()
    Object.assign(m.store.licencas[0], { tipo: 'cortesia', validade_em: new Date(m.deps.agora().getTime() - 1000) })
    expect((await maquina('/nuvem/maquina/vez/pegar', chave)).status).toBe(403)
  })
})

describe('partida da máquina: o kit da obra e a chave curta do GitHub', () => {
  it('entrega o kit com a marca do cliente (como o computador recebe) e registra a entrega', async () => {
    const { pc, maquina, m } = await preparar({ instalado: true })
    const { chave } = await (await pc('/nuvem/ligar', { repo: 'ana/agenda' })).json()
    const r = await maquina('/nuvem/maquina/kit', chave)
    expect(r.status).toBe(200)
    expect(r.headers.get('Cache-Control')).toBe('no-store')
    const j = await r.json()
    expect(j.arquivos.length).toBeGreaterThan(0)
    expect(j.repo).toBe('ana/agenda')
    expect(m.store.entregas.at(-1)).toMatchObject({ licenca_id: m.store.licencas[0].id, obra_id: j.obra_id })
    expect(j.arquivos.every((f: { conteudo: string }) => f.conteudo.includes('Lei 9.609/98'))).toBe(true)
  })
  it('chave curta do GitHub: pede ao GitHub, só para o repositório da obra', async () => {
    const m = await comDoisClientes()
    const nuvem = criarCanalNuvemMemoria()
    const pedidos: { url: string; corpo: string | null }[] = []
    const app = { id: '123', nome: 'atlas-ia', chave: PEM_PKCS1, buscar: async (url: string, init?: RequestInit) => {
      pedidos.push({ url, corpo: (init?.body as string) ?? null })
      if (url.endsWith('/installation')) return new Response(JSON.stringify({ id: 99 }), { status: 200 })
      return new Response(JSON.stringify({ token: 'ghs_curta', expires_at: '2026-12-07T13:00:00Z' }), { status: 201 })
    } }
    const c = m.ctx({ nuvem, vez: criarCanalVezMemoria(), githubApp: app })
    const pc = (rota: string, corpo: object) => tratar(c, new Request(`https://x.test/functions/v1/api${rota}`, { method: 'POST', headers: { 'X-Atlas-Dispositivo': TOKEN }, body: JSON.stringify({ email: 'ana@loja.com', computador_hash: 'a'.repeat(64), ...corpo }) }))
    const { chave } = await (await pc('/nuvem/ligar', { repo: 'ana/agenda' })).json()
    const r = await tratar(c, new Request('https://x.test/functions/v1/api/nuvem/maquina/token', { method: 'POST', headers: { 'X-Atlas-Nuvem': chave }, body: '{}' }))
    expect(await r.json()).toEqual({ token: 'ghs_curta', expira_em: '2026-12-07T13:00:00Z' })
    expect(pedidos[1].url).toBe('https://api.github.com/app/installations/99/access_tokens')
    expect(JSON.parse(pedidos[1].corpo!)).toEqual({ repositories: ['agenda'] })
  })
  it('sem o app instalado no repositório: 409 explicando o que falta', async () => {
    const { pc, maquina } = await preparar({ instalado: false })
    const { chave } = await (await pc('/nuvem/ligar', { repo: 'ana/agenda' })).json()
    const r = await maquina('/nuvem/maquina/token', chave)
    expect(r.status).toBe(409)
  })
})
