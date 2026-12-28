// @vitest-environment node
// M96 — ligar a nuvem de uma obra: a chave da nuvem (só a máquina do GitHub do cliente usa) e o app do Atlas no GitHub dele.
import { soltarVez } from '../functions/_shared/vez.ts'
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

describe('partida sozinha: pedido do celular com o computador desligado', () => {
  async function comPartida({ computadorLigado = false } = {}) {
    const m = await comDoisClientes()
    const nuvem = criarCanalNuvemMemoria()
    const { criarCanalCelularMemoria } = await import('../functions/_shared/memoria.ts')
    const celular = criarCanalCelularMemoria()
    const github: { url: string; corpo: string | null }[] = []
    const app = { id: '123', nome: 'atlas-ia', chave: PEM_PKCS1, buscar: async (url: string, init?: RequestInit) => {
      github.push({ url, corpo: (init?.body as string) ?? null })
      if (url.endsWith('/installation')) return new Response(JSON.stringify({ id: 99 }), { status: 200 })
      if (url.endsWith('/access_tokens')) return new Response(JSON.stringify({ token: 'ghs_curta' }), { status: 201 })
      return new Response(null, { status: 204 })
    } }
    const c = m.ctx({ nuvem, celular, vez: criarCanalVezMemoria(), githubApp: app })
    const pc = (rota: string, corpo: object) => tratar(c, new Request(`https://x.test/functions/v1/api${rota}`, { method: 'POST', headers: { 'X-Atlas-Dispositivo': TOKEN }, body: JSON.stringify({ email: 'ana@loja.com', computador_hash: 'a'.repeat(64), ...corpo }) }))
    await pc('/nuvem/ligar', { repo: 'ana/agenda', obra_celular: 'agenda-da-barbearia' })
    if (computadorLigado) await pc('/celular/sinal', { ocupado: null })
    const { chamar, JWT_ANA } = await import('./helpers-portal.ts')
    const cel = (corpo: object) => chamar(c, '/portal/celular/pedido', JWT_ANA, corpo)
    return { cel, github }
  }
  it('computador desligado + "Continuar a obra": o servidor dá a partida na nuvem do GitHub do dono', async () => {
    const { cel, github } = await comPartida()
    const r = await cel({ tipo: 'continuar', obra_id: 'agenda-da-barbearia', dados: {} })
    expect(r.status).toBe(200)
    expect(await r.json()).toMatchObject({ nuvem: 'partida' })
    const d = github.find((g) => g.url.endsWith('/dispatches'))!
    expect(d.url).toBe('https://api.github.com/repos/ana/agenda/dispatches')
    expect(JSON.parse(d.corpo!)).toEqual({ event_type: 'atlas-nuvem' })
  })
  it('computador ligado: o pedido fica para ele, sem partida na nuvem', async () => {
    const { cel, github } = await comPartida({ computadorLigado: true })
    expect(await (await cel({ tipo: 'continuar', obra_id: 'agenda-da-barbearia', dados: {} })).json()).not.toHaveProperty('nuvem')
    expect(github.some((g) => g.url.endsWith('/dispatches'))).toBe(false)
  })
  it('obra sem a nuvem ligada ou pedido que não faz a obra andar: sem partida', async () => {
    const { cel, github } = await comPartida()
    await cel({ tipo: 'continuar', obra_id: 'outra-obra', dados: {} })
    await cel({ tipo: 'pausar', obra_id: 'agenda-da-barbearia', dados: {} })
    expect(github.some((g) => g.url.endsWith('/dispatches'))).toBe(false)
  })
})

describe('o celular vê onde a obra está trabalhando (tela 3)', () => {
  it('estado do celular: cada obra com a nuvem ligada diz se está no computador, na nuvem ou parada', async () => {
    const m = await comDoisClientes()
    const nuvem = criarCanalNuvemMemoria()
    const vez = criarCanalVezMemoria()
    const { criarCanalCelularMemoria } = await import('../functions/_shared/memoria.ts')
    const c = m.ctx({ nuvem, vez, celular: criarCanalCelularMemoria(), githubApp: undefined })
    const pc = (rota: string, corpo: object) => tratar(c, new Request(`https://x.test/functions/v1/api${rota}`, { method: 'POST', headers: { 'X-Atlas-Dispositivo': TOKEN }, body: JSON.stringify({ email: 'ana@loja.com', computador_hash: 'a'.repeat(64), ...corpo }) }))
    const { chave } = await (await pc('/nuvem/ligar', { repo: 'ana/agenda', obra_celular: 'agenda' })).json()
    await tratar(c, new Request('https://x.test/functions/v1/api/nuvem/maquina/vez/pegar', { method: 'POST', headers: { 'X-Atlas-Nuvem': chave }, body: '{}' }))
    const { chamar, JWT_ANA } = await import('./helpers-portal.ts')
    const e = await (await chamar(c, '/portal/celular', JWT_ANA)).json()
    expect(e.nuvem).toEqual([{ obra_id: 'agenda', com: 'nuvem', desde: m.deps.agora().toISOString() }])
  })
})

describe('o computador sumiu no meio da obra (desligou, dormiu, fechou o Atlas)', () => {
  it('quando o dono abre o celular, a nuvem assume sozinha (uma partida por obra a cada 10 minutos)', async () => {
    const m = await comDoisClientes()
    const nuvem = criarCanalNuvemMemoria(); const vez = criarCanalVezMemoria()
    const { criarCanalCelularMemoria } = await import('../functions/_shared/memoria.ts')
    const github: string[] = []
    const app = { id: '123', nome: 'atlas-ia', chave: PEM_PKCS1, buscar: async (url: string) => {
      github.push(url)
      if (url.endsWith('/installation')) return new Response(JSON.stringify({ id: 99 }), { status: 200 })
      if (url.endsWith('/access_tokens')) return new Response(JSON.stringify({ token: 'ghs_curta' }), { status: 201 })
      return new Response(null, { status: 204 })
    } }
    let agora = m.deps.agora()
    const c = m.ctx({ nuvem, vez, celular: criarCanalCelularMemoria(), githubApp: app, deps: { ...m.deps, agora: () => agora } })
    const pc = (rota: string, corpo: object) => tratar(c, new Request(`https://x.test/functions/v1/api${rota}`, { method: 'POST', headers: { 'X-Atlas-Dispositivo': TOKEN }, body: JSON.stringify({ email: 'ana@loja.com', computador_hash: 'a'.repeat(64), ...corpo }) }))
    const { obra_id } = await (await pc('/nuvem/ligar', { repo: 'ana/agenda', obra_celular: 'agenda' })).json()
    await pc('/nuvem/vez/pegar', { obra_id, lugar: 'computador' })
    const { chamar, JWT_ANA } = await import('./helpers-portal.ts')
    // Ainda batendo o ponto: nada acontece.
    await chamar(c, '/portal/celular', JWT_ANA)
    expect(github.some((u) => u.endsWith('/dispatches'))).toBe(false)
    // Luiz, 18/12/2026 11h30 (opção 1): parado só alguns minutos (foi tomar um café) ainda é do computador.
    agora = new Date(agora.getTime() + 4 * 60_000)
    await chamar(c, '/portal/celular', JWT_ANA)
    expect(github.some((u) => u.endsWith('/dispatches'))).toBe(false)
    agora = new Date(agora.getTime() + 17 * 60_000)
    await chamar(c, '/portal/celular', JWT_ANA)
    await chamar(c, '/portal/celular', JWT_ANA)
    expect(github.filter((u) => u.endsWith('/dispatches'))).toHaveLength(1)
  })
})

// Luiz, 11/12/2026 12h43 (Talkin): "está marcando 30% desde manhã… já estava aí para ele continuar programando com o notebook
// desligado". A nuvem só assumia quando alguém abria o celular. Agora o servidor confere sozinho a cada poucos minutos.
describe('o computador sumiu e ninguém abriu o celular: o servidor confere sozinho', () => {
  async function montar() {
    const m = await comDoisClientes()
    const nuvem = criarCanalNuvemMemoria(); const vez = criarCanalVezMemoria()
    const { criarCanalCelularMemoria } = await import('../functions/_shared/memoria.ts')
    const github: string[] = []
    const app = { id: '123', nome: 'atlas-ia', chave: PEM_PKCS1, buscar: async (url: string) => {
      github.push(url)
      if (url.endsWith('/installation')) return new Response(JSON.stringify({ id: 99 }), { status: 200 })
      if (url.endsWith('/access_tokens')) return new Response(JSON.stringify({ token: 'ghs_curta' }), { status: 201 })
      return new Response(null, { status: 204 })
    } }
    let agora = m.deps.agora()
    const c = m.ctx({ nuvem, vez, celular: criarCanalCelularMemoria(), githubApp: app, deps: { ...m.deps, agora: () => agora } })
    const pc = (rota: string, corpo: object) => tratar(c, new Request(`https://x.test/functions/v1/api${rota}`, { method: 'POST', headers: { 'X-Atlas-Dispositivo': TOKEN }, body: JSON.stringify({ email: 'ana@loja.com', computador_hash: 'a'.repeat(64), ...corpo }) }))
    const vigiar = () => tratar(c, new Request('https://x.test/functions/v1/api/nuvem/vigiar', { method: 'POST', body: '{}' }))
    const { obra_id } = await (await pc('/nuvem/ligar', { repo: 'ana/agenda', obra_celular: 'agenda' })).json()
    await pc('/nuvem/vez/pegar', { obra_id, lugar: 'computador' })
    return { github, vigiar, nuvem, vez, store: m.deps.store, agora: () => agora, passar: (ms: number) => { agora = new Date(agora.getTime() + ms) }, dispatches: () => github.filter((u) => u.endsWith('/dispatches')) }
  }

  it('o computador ainda bate o ponto: nada; parou de bater: a nuvem assume, uma partida por obra a cada 10 minutos', async () => {
    const t = await montar()
    expect((await t.vigiar()).status).toBe(200)
    expect(t.dispatches()).toHaveLength(0)
    t.passar(4 * 60_000); await t.vigiar()
    expect(t.dispatches()).toHaveLength(0) // Luiz, 18/12/2026 (opção 1): só depois de 20 min de silêncio
    t.passar(17 * 60_000)
    const r = await (await t.vigiar()).json()
    expect(r.partidas).toBe(1)
    expect(t.dispatches()).toEqual(['https://api.github.com/repos/ana/agenda/dispatches'])
    t.passar(2 * 60_000); await t.vigiar()
    expect(t.dispatches()).toHaveLength(1)
    t.passar(11 * 60_000); await t.vigiar()
    expect(t.dispatches()).toHaveLength(2)
  })

  it('a conferência é aberta (o agendador não guarda segredo), mas roda no máximo uma vez por minuto', async () => {
    const t = await montar()
    t.passar(21 * 60_000)
    await t.vigiar()
    const r = await (await t.vigiar()).json()
    expect(r.pulou).toBe(true)
  })

  // Luiz, 11/12/2026 15h02 (Talkin): o computador TERMINOU um passo, soltou a vez e desligou; a obra ficou em 30% a tarde
  // toda, porque sem vez nenhuma a conferência não via a obra. Agora vale o que o computador contou da obra: construindo e
  // não pronta, computador sem sinal = a nuvem assume (uma partida a cada 30 min, só nas 12 h depois da última notícia).
  it('obra construindo, vez solta e computador sem sinal: a nuvem assume; pronta ou esperando o dono: não', async () => {
    const t = await montar()
    const o = [...t.nuvem.dados.values()][0]
    await soltarVez(t.vez, o.licenca_id, o.obra_id, 'computador')
    const status = (estado: string, pct: number) => t.store.substituirStatusObras(o.licenca_id, [{ obra_id: 'agenda', nome: 'agenda', segmento: null, etapa_atual_numero: 4, etapa_atual_rotulo: 'Andar 4', total_etapas: 10, percentual: pct, estado, ativa_agora: true, ultima_noticia: '', ultima_noticia_em: t.agora() } as never], t.agora())
    await status('pronta', 100)
    t.passar(4 * 60_000); await t.vigiar()
    expect(t.dispatches()).toHaveLength(0)
    await status('construindo', 30)
    t.passar(2 * 60_000); await t.vigiar()
    expect(t.dispatches()).toHaveLength(0) // o computador contou da obra há 2 min: ainda é dele
    t.passar(19 * 60_000); await t.vigiar()
    expect(t.dispatches()).toHaveLength(1)
    t.passar(11 * 60_000); await t.vigiar()
    expect(t.dispatches()).toHaveLength(1) // não insiste a cada 10 min sem vez: espera 30
    t.passar(20 * 60_000); await t.vigiar()
    expect(t.dispatches()).toHaveLength(2)
    t.passar(13 * 3600_000); await t.vigiar()
    expect(t.dispatches()).toHaveLength(2) // notícia velha demais: não gasta os minutos do cliente
  })
})

// Luiz, 11/12/2026 13h56: a máquina da nuvem também manda as ações ao vivo para o celular (pela obra do celular).
describe('atividade ao vivo da nuvem', () => {
  it('a máquina manda as linhas com a chave da nuvem e o celular do dono lê pela obra dele', async () => {
    const m = await comDoisClientes()
    const nuvem = criarCanalNuvemMemoria(); const vez = criarCanalVezMemoria()
    const { criarCanalCelularMemoria } = await import('../functions/_shared/memoria.ts')
    const celular = criarCanalCelularMemoria()
    const c = m.ctx({ nuvem, vez, celular })
    const pc = (rota: string, corpo: object) => tratar(c, new Request(`https://x.test/functions/v1/api${rota}`, { method: 'POST', headers: { 'X-Atlas-Dispositivo': TOKEN }, body: JSON.stringify({ email: 'ana@loja.com', computador_hash: 'a'.repeat(64), ...corpo }) }))
    const { chave } = await (await pc('/nuvem/ligar', { repo: 'ana/agenda', obra_celular: 'agenda' })).json()
    const linhas = [{ t: '2026-12-11T16:40:01Z', ic: 'escrever', txt: 'Escrevendo o código', arq: 'src/a.ts' }]
    const maquina = (corpo: object) => tratar(c, new Request('https://x.test/functions/v1/api/nuvem/maquina/atividade', { method: 'POST', headers: { 'X-Atlas-Nuvem': chave }, body: JSON.stringify(corpo) }))
    expect((await maquina({ linhas })).status).toBe(200)
    expect((await maquina({ linhas: [{ ...linhas[0], txt: '<b>' }] })).status).toBe(400)
    const { chamar, JWT_ANA } = await import('./helpers-portal.ts')
    const e = await (await chamar(c, '/portal/celular', JWT_ANA)).json()
    expect(e.atividades).toEqual([{ obra_id: 'agenda', linhas, em: expect.any(String) }])
    expect((await tratar(c, new Request('https://x.test/functions/v1/api/nuvem/maquina/atividade', { method: 'POST', headers: { 'X-Atlas-Nuvem': 'an_' + '0'.repeat(64) }, body: JSON.stringify({ linhas }) }))).status).toBe(401)
  })
})

// Luiz, 11/12/2026 16h46: com o notebook desligado o celular mostrava "Etapa 6 · 50%" e a nuvem já estava no andar 9.
describe('a nuvem atualiza a etapa e a porcentagem da obra no celular', () => {
  it('muda só a obra da nuvem, mantém as outras e nunca aceita lixo', async () => {
    const m = await comDoisClientes()
    const nuvem = criarCanalNuvemMemoria(); const vez = criarCanalVezMemoria()
    const c = m.ctx({ nuvem, vez })
    const pc = (rota: string, corpo: object) => tratar(c, new Request(`https://x.test/functions/v1/api${rota}`, { method: 'POST', headers: { 'X-Atlas-Dispositivo': TOKEN }, body: JSON.stringify({ email: 'ana@loja.com', computador_hash: 'a'.repeat(64), ...corpo }) }))
    const { chave } = await (await pc('/nuvem/ligar', { repo: 'ana/agenda', obra_celular: 'agenda' })).json()
    const lic = [...nuvem.dados.values()][0].licenca_id
    const linha = (id: string, pct: number, n: number) => ({ obra_id: id, nome: id, segmento: null, etapa_atual_numero: n, etapa_atual_rotulo: 'Enviar o relatório', total_etapas: 10, percentual: pct, estado: 'construindo' as const, ativa_agora: false, ultima_noticia: 'Trabalhando em: Enviar o relatório.', ultima_noticia_em: new Date('2026-12-11T14:35:00Z') })
    await m.deps.store.substituirStatusObras(lic, [linha('agenda', 50, 6), linha('outra', 20, 1)], m.deps.agora())
    const maquina = (corpo: object) => tratar(c, new Request('https://x.test/functions/v1/api/nuvem/maquina/status', { method: 'POST', headers: { 'X-Atlas-Nuvem': chave }, body: JSON.stringify(corpo) }))
    expect((await maquina({ percentual: 80, etapa_numero: 9, etapa_rotulo: 'Respostas por voz', total_etapas: 10 })).status).toBe(200)
    const st = await m.deps.store.statusObrasDaLicenca(lic)
    const a = st.find((x) => x.obra_id === 'agenda')!
    expect(a).toMatchObject({ percentual: 80, etapa_atual_numero: 9, etapa_atual_rotulo: 'Respostas por voz', total_etapas: 10, estado: 'construindo', ativa_agora: true, ultima_noticia: 'Trabalhando na nuvem em: Respostas por voz.' })
    expect(st.find((x) => x.obra_id === 'outra')).toMatchObject({ percentual: 20, etapa_atual_numero: 1 })
    expect((await maquina({ percentual: 100, etapa_numero: 10, etapa_rotulo: 'Fim', total_etapas: 10 })).status).toBe(200)
    expect((await m.deps.store.statusObrasDaLicenca(lic)).find((x) => x.obra_id === 'agenda')).toMatchObject({ estado: 'pronta', percentual: 100 })
    expect((await maquina({ percentual: 150, etapa_numero: 1, etapa_rotulo: 'x', total_etapas: 1 })).status).toBe(400)
    expect((await maquina({ percentual: 10, etapa_numero: 1, etapa_rotulo: 'x', total_etapas: 1 })).status).toBe(200) // pronta não volta para trás
    expect((await m.deps.store.statusObrasDaLicenca(lic)).find((x) => x.obra_id === 'agenda')).toMatchObject({ estado: 'pronta' })
    expect((await tratar(c, new Request('https://x.test/functions/v1/api/nuvem/maquina/status', { method: 'POST', headers: { 'X-Atlas-Nuvem': 'an_' + '0'.repeat(64) }, body: '{}' }))).status).toBe(401)
  })
})

// Luiz, 11/12/2026 18h54 e 18h57: "Conseguimos rodar o teste da ideia na nuvem? Sem depender do computador ligado?" —
// "as telas como elas já existem hoje me agrada muito. Só fazer funcionar mesmo com o computador desligado".
describe('Testar a ideia na nuvem, com o computador desligado', () => {
  async function montar() {
    const m = await comDoisClientes()
    const nuvem = criarCanalNuvemMemoria()
    const { criarCanalCelularMemoria } = await import('../functions/_shared/memoria.ts')
    const celular = criarCanalCelularMemoria()
    const github: string[] = []
    const app = { id: '123', nome: 'atlas-ia', chave: PEM_PKCS1, buscar: async (url: string) => {
      github.push(url)
      if (url.endsWith('/installation')) return new Response(JSON.stringify({ id: 99 }), { status: 200 })
      if (url.endsWith('/access_tokens')) return new Response(JSON.stringify({ token: 'ghs_curta' }), { status: 201 })
      return new Response(null, { status: 204 })
    } }
    const c = m.ctx({ nuvem, celular, vez: criarCanalVezMemoria(), githubApp: app })
    const pc = (rota: string, corpo: object) => tratar(c, new Request(`https://x.test/functions/v1/api${rota}`, { method: 'POST', headers: { 'X-Atlas-Dispositivo': TOKEN }, body: JSON.stringify({ email: 'ana@loja.com', computador_hash: 'a'.repeat(64), ...corpo }) }))
    const { chave, obra_id } = await (await pc('/nuvem/ligar', { repo: 'ana/agenda', obra_celular: 'agenda' })).json()
    const maquina = (rota: string, corpo: object = {}) => tratar(c, new Request(`https://x.test/functions/v1/api${rota}`, { method: 'POST', headers: { 'X-Atlas-Nuvem': chave }, body: JSON.stringify(corpo) }))
    const { chamar, JWT_ANA } = await import('./helpers-portal.ts')
    const cel = (corpo: object) => chamar(c, '/portal/celular/pedido', JWT_ANA, corpo)
    const estado = async () => (await chamar(c, '/portal/celular', JWT_ANA)).json()
    return { pc, maquina, cel, estado, github, celular, obra_id }
  }
  const resumo = (testes: object[], relatorios: object = {}) => ({ testes, relatorios, cenas: {}, entrevistas: {} })
  const t = (n: number, estado: string, extra: object = {}) => ({ n, criadoEm: '2026-12-11T21:00:00Z', quantidade: 500, mesmosDe: null, versao: null, etapa: estado === 'pronto' ? 'pronto' : 'olhar', estado, motivo: null, feitos: 0, olhados: 0, rodada: 0, termometro: null, maisContra: null, ...extra })

  it('computador desligado + "Testar a ideia": o servidor dá a partida e a nuvem pega o pedido (uma vez só), com o número do próximo teste', async () => {
    const x = await montar()
    await x.pc('/celular/teste', { obra_id: 'agenda', teste: resumo([t(2, 'pronto'), t(1, 'pronto')]) })
    const r = await x.cel({ tipo: 'testar', obra_id: 'agenda', dados: { quantidade: 500 } })
    expect(await r.json()).toMatchObject({ nuvem: 'partida' })
    expect(x.github.some((u) => u.endsWith('/dispatches'))).toBe(true)
    const tarefa = await (await x.maquina('/nuvem/maquina/tarefa')).json()
    expect(tarefa).toMatchObject({ tipo: 'testar', quantidade: 500, mesmos: false, proximo: 3 })
    expect(await (await x.maquina('/nuvem/maquina/tarefa')).json()).toEqual({ tipo: null })
    const ped = (await x.estado()).pedidos.find((p: { tipo: string }) => p.tipo === 'testar')
    expect(ped).toMatchObject({ estado: 'feito' })
  })

  // Luiz, 11/12/2026 21h26: "A entrevista com o agente não está funcionando ... Ficou ali pensando, sem resposta" (notebook desligado).
  it('computador desligado + pergunta a um agente: o servidor dá a partida e a nuvem pega a pergunta (a mais antiga primeiro)', async () => {
    const x = await montar()
    await x.pc('/celular/teste', { obra_id: 'agenda', teste: resumo([t(1, 'pronto')]) })
    const r = await x.cel({ tipo: 'entrevistar', obra_id: 'agenda', dados: { teste: 1, agente: 'a0012', pergunta: 'Por que você não usaria?' } })
    expect(await r.json()).toMatchObject({ nuvem: 'partida' })
    await x.cel({ tipo: 'entrevistar', obra_id: 'agenda', dados: { teste: 1, agente: 'a0012', pergunta: 'Quanto pagaria?' } })
    expect(await (await x.maquina('/nuvem/maquina/tarefa')).json()).toMatchObject({ tipo: 'entrevistar', teste: 1, agente: 'a0012', pergunta: 'Por que você não usaria?' })
    expect(await (await x.maquina('/nuvem/maquina/tarefa')).json()).toMatchObject({ tipo: 'entrevistar', pergunta: 'Quanto pagaria?' })
    expect(await (await x.maquina('/nuvem/maquina/tarefa')).json()).toEqual({ tipo: null })
  })

  it('o notebook já levou o pedido: a nuvem não pega (nunca dois testes)', async () => {
    const x = await montar()
    await x.cel({ tipo: 'testar', obra_id: 'agenda', dados: { quantidade: 100 } })
    await x.pc('/celular/sinal', { ocupado: null }) // o notebook levou
    expect(await (await x.maquina('/nuvem/maquina/tarefa')).json()).toEqual({ tipo: null })
  })

  it('a nuvem publica o teste; o notebook publicando depois (sem o teste da nuvem) não apaga o que a nuvem fez', async () => {
    const x = await montar()
    await x.pc('/celular/teste', { obra_id: 'agenda', teste: resumo([t(1, 'pronto')], { 1: { r: 1 } }) })
    expect((await x.maquina('/nuvem/maquina/teste', { teste: resumo([t(2, 'rodando', { feitos: 212 })]) })).status).toBe(200)
    let e = await x.estado()
    expect(e.testes[0].testes.map((y: { n: number }) => y.n)).toEqual([2, 1])
    expect(e.testes[0].testes[0]).toMatchObject({ feitos: 212, nuvem: true })
    await x.pc('/celular/teste', { obra_id: 'agenda', teste: resumo([t(1, 'pronto')], { 1: { r: 1 } }) })
    e = await x.estado()
    expect(e.testes[0].testes.map((y: { n: number }) => y.n)).toEqual([2, 1])
    expect(e.testes[0].relatorios).toHaveProperty('1')
    // O notebook trouxe o teste 2 do GitHub: a versão dele vale.
    await x.pc('/celular/teste', { obra_id: 'agenda', teste: resumo([t(2, 'pronto'), t(1, 'pronto')]) })
    e = await x.estado()
    expect(e.testes[0].testes[0]).toMatchObject({ n: 2, estado: 'pronto' })
    expect(e.testes[0].testes[0]).not.toHaveProperty('nuvem')
  })

  // Luiz, 11/12/2026 20h08: "Vamos fazer o colocar no ar na nuvem".
  it('computador desligado + "Colocar no ar": partida, a nuvem pega o pedido com o nome e o e-mail do dono', async () => {
    const x = await montar()
    const r = await x.cel({ tipo: 'publicar', obra_id: 'agenda', dados: { acao: 'colocar', nome: 'agenda-da-ana' } })
    expect(await r.json()).toMatchObject({ nuvem: 'partida' })
    expect(await (await x.maquina('/nuvem/maquina/tarefa')).json()).toMatchObject({ tipo: 'publicar', acao: 'colocar', nome: 'agenda-da-ana', email_dono: 'ana@loja.com' })
    expect(await (await x.maquina('/nuvem/maquina/tarefa')).json()).toEqual({ tipo: null })
  })

  // FIO, 28/12/2026 12h56: a nuvem não publica sistema com robô ou cobrança. O pedido fica com o computador em vez de se perder.
  it('sistema com robô: a nuvem não pega o "Colocar no ar"; ele espera o computador. "Corrigir" também', async () => {
    const x = await montar()
    await x.cel({ tipo: 'publicar', obra_id: 'agenda', dados: { acao: 'agora' } })
    expect(await (await x.maquina('/nuvem/maquina/tarefa', { so_computador: true })).json()).toEqual({ tipo: null })
    expect((await x.estado()).pedidos.find((p: { tipo: string }) => p.tipo === 'publicar')).toMatchObject({ estado: 'pendente' })
    expect(await (await x.maquina('/nuvem/maquina/tarefa')).json()).toMatchObject({ tipo: 'publicar', acao: 'agora' })
    await x.cel({ tipo: 'publicar', obra_id: 'agenda', dados: { acao: 'corrigir' } })
    expect(await (await x.maquina('/nuvem/maquina/tarefa')).json()).toEqual({ tipo: null })
  })

  // Luiz, 19/12/2026 04h24: "Vamos deixar por default o colocar no ar com o computador desligado. Não precisa ter o clique."
  it('o computador pede o colocar no ar NA NUVEM: partida, o notebook não leva o pedido e a nuvem pega; o andamento volta ao computador', async () => {
    const x = await montar()
    const lig = { obra_id: x.obra_id }
    const r = await x.pc('/nuvem/publicar', { obra_id: lig.obra_id, acao: 'colocar', nome: 'agenda-da-ana' })
    expect(r.status).toBe(200)
    expect(await r.json()).toEqual({ ok: true })
    expect(x.github.some((u) => u.endsWith('/dispatches'))).toBe(true)
    expect((await (await x.pc('/celular/sinal', { ocupado: null })).json()).pedidos).toEqual([]) // o notebook não faz
    expect(await (await x.maquina('/nuvem/maquina/tarefa')).json()).toMatchObject({ tipo: 'publicar', acao: 'colocar', nome: 'agenda-da-ana', email_dono: 'ana@loja.com' })
    expect(await (await x.maquina('/nuvem/maquina/tarefa')).json()).toEqual({ tipo: null })
    const noar = { fase: 'rodando', nome: 'agenda-da-ana', endereco: null, passos: [{ titulo: 'Vistoria', estado: 'rodando' }], achados: [], erro: null }
    await x.maquina('/nuvem/maquina/noar', { noar })
    // O computador publica o momento dele (sem o colocar no ar): o andamento da nuvem continua lá.
    await x.pc('/celular/momento', { obra_id: 'agenda', momento: { nivel: 'pronta', titulo: 'Pronta' } })
    expect(await (await x.pc('/nuvem/publicar/andamento', { obra_id: lig.obra_id })).json()).toMatchObject({ noar: { fase: 'rodando', nuvem: true } })
    // Pedido novo: o andamento antigo some (o computador não confunde com o de antes).
    await x.pc('/nuvem/publicar', { obra_id: lig.obra_id, acao: 'colocar', nome: 'agenda-da-ana' })
    expect(await (await x.pc('/nuvem/publicar/andamento', { obra_id: lig.obra_id })).json()).toEqual({ noar: null })
  })

  // Igor, 27/12/2026: a nuvem não começou e o pedido ficou lá, podendo publicar depois, sem o clique.
  it('a nuvem não começou: o computador tira o pedido e ela não publica mais; já pego, não tira', async () => {
    const x = await montar()
    await x.pc('/nuvem/publicar', { obra_id: x.obra_id, acao: 'colocar', nome: 'agenda-da-ana' })
    await x.pc('/nuvem/vez/pegar', { obra_id: x.obra_id, lugar: 'computador' })
    expect(await (await x.maquina('/nuvem/maquina/vez/pegar')).json()).toMatchObject({ pega: false, esperando_publicar: true })
    expect(await (await x.pc('/nuvem/publicar/desistir', { obra_id: x.obra_id })).json()).toEqual({ tirado: true })
    expect(await (await x.maquina('/nuvem/maquina/vez/pegar')).json()).not.toHaveProperty('esperando_publicar')
    expect(await (await x.maquina('/nuvem/maquina/tarefa')).json()).toEqual({ tipo: null })
    await x.pc('/nuvem/publicar', { obra_id: x.obra_id, acao: 'colocar', nome: 'agenda-da-ana' })
    expect(await (await x.maquina('/nuvem/maquina/tarefa')).json()).toMatchObject({ tipo: 'publicar' })
    expect(await (await x.pc('/nuvem/publicar/desistir', { obra_id: x.obra_id })).json()).toEqual({ tirado: false })
  })

  it('pedido inválido ou obra sem o celular ligado: recusa (o computador publica ele mesmo)', async () => {
    const x = await montar()
    const lig = { obra_id: x.obra_id }
    expect((await x.pc('/nuvem/publicar', { obra_id: lig.obra_id, acao: 'colocar', nome: 'NÃO VALE' })).status).toBe(400)
    const sem = await (await x.pc('/nuvem/ligar', { repo: 'ana/outra' })).json()
    expect((await x.pc('/nuvem/publicar', { obra_id: sem.obra_id, acao: 'colocar', nome: 'outra' })).status).toBe(409)
  })

  it('a nuvem conta ao celular o andamento do colocar no ar (no momento da obra) e registra a obra (Regra B)', async () => {
    const x = await montar()
    await x.pc('/celular/momento', { obra_id: 'agenda', momento: { nivel: 'pronta', titulo: 'Pronta' } })
    const noar = { fase: 'rodando', nome: 'agenda-da-ana', endereco: null, passos: [{ titulo: 'Vistoria', estado: 'feito' }, { titulo: 'Banco', estado: 'rodando' }], achados: [], erro: null }
    expect((await x.maquina('/nuvem/maquina/noar', { noar })).status).toBe(200)
    const m = (await x.estado()).momentos.find((y: { obra_id: string }) => y.obra_id === 'agenda')
    expect(m).toMatchObject({ nivel: 'pronta', titulo: 'Pronta', noar: { fase: 'rodando', nuvem: true } })
    expect((await x.maquina('/nuvem/maquina/avisar', { titulo: '', texto: '' })).status).toBeGreaterThanOrEqual(400) // aviso vazio (ou sem push) não passa
    const reg = await (await x.maquina('/nuvem/maquina/obra-registrar')).json()
    expect(reg.chave).toMatch(/^[a-f0-9]{32}$/)
  })
})

