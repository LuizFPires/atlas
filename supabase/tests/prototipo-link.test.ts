// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { publicarPrototipo, verPrototipo, VALIDADE_LINK_PROTOTIPO_MS, type ArmazemPrototipos } from '../functions/_shared/prototipo-link.ts'
import { H1, H2, montar, TOKEN } from './helpers.ts'

const email = 'ana@loja.com'
const DOC = '<!doctype html><meta http-equiv="Content-Security-Policy" content="default-src \'none\'"><section id="tela-inicio">oi</section>'
function armazem(): ArmazemPrototipos & { guardados: Map<string, unknown> } {
  const guardados = new Map<string, unknown>()
  return { guardados, guardar: async (t, v) => { guardados.set(t, v) }, ler: async (t) => (guardados.get(t) as never) ?? null }
}
const ORIGEM = 'https://atlas-ia.app.br'

describe('link do protótipo para o celular', () => {
  it('computador com licença: guarda as telas e devolve um link secreto do site, que vale 7 dias', async () => {
    const m = montar(); await m.ativar()
    const a = armazem()
    const r = await publicarPrototipo(m.deps, a, ORIGEM, { email, computador_hash: H1, token_dispositivo: TOKEN, nome: 'Colore', documento: DOC })
    expect(r.url).toMatch(/^https:\/\/atlas-ia\.app\.br\/p\/[A-Za-z0-9_-]{40,}$/)
    expect(new Date(r.expira_em).getTime() - m.deps.agora().getTime()).toBe(VALIDADE_LINK_PROTOTIPO_MS)
    const token = r.url.split('/p/')[1]
    expect(await verPrototipo(m.deps, a, token)).toMatchObject({ nome: 'Colore', documento: DOC })
  })
  it('sem licença ativada neste computador: negado, nada guardado', async () => {
    const m = montar(); await m.ativar()
    const a = armazem()
    await expect(publicarPrototipo(m.deps, a, ORIGEM, { email, computador_hash: H2, token_dispositivo: TOKEN, nome: 'x', documento: DOC })).rejects.toMatchObject({ codigo: 'negado' })
    expect(a.guardados.size).toBe(0)
  })
  it('protótipo grande (5 MB, centenas de telas) é aceito', async () => {
    const m = montar(); await m.ativar()
    const r = await publicarPrototipo(m.deps, armazem(), ORIGEM, { email, computador_hash: H1, token_dispositivo: TOKEN, nome: 'x', documento: `${DOC}${'x'.repeat(5_000_000)}` })
    expect(r.url).toMatch(/\/p\//)
  })
  it('documento que não é o protótipo do Atlas (sem a proteção) ou grande demais é recusado', async () => {
    const m = montar(); await m.ativar()
    for (const documento of ['<script>alert(1)</script>', `${DOC}${'x'.repeat(10_000_001)}`]) {
      await expect(publicarPrototipo(m.deps, armazem(), ORIGEM, { email, computador_hash: H1, token_dispositivo: TOKEN, nome: 'x', documento })).rejects.toMatchObject({ codigo: 'prototipo_invalido' })
    }
  })
  it('link vencido, inexistente ou malformado: recado claro, nunca o conteúdo', async () => {
    const m = montar(); await m.ativar()
    const a = armazem()
    const r = await publicarPrototipo(m.deps, a, ORIGEM, { email, computador_hash: H1, token_dispositivo: TOKEN, nome: 'Colore', documento: DOC })
    const token = r.url.split('/p/')[1]
    const depois = { ...m.deps, agora: () => new Date(m.deps.agora().getTime() + VALIDADE_LINK_PROTOTIPO_MS + 1000) }
    await expect(verPrototipo(depois, a, token)).rejects.toMatchObject({ codigo: 'link_vencido', status: 410 })
    await expect(verPrototipo(m.deps, a, 'A'.repeat(43))).rejects.toMatchObject({ codigo: 'link_invalido', status: 404 })
    await expect(verPrototipo(m.deps, a, '../x')).rejects.toMatchObject({ codigo: 'link_invalido' })
  })
})

// 17/12/2026 (grupo A2, opção A do Luiz): a equipe comenta pelo link; o computador busca e o servidor apaga ao entregar.
import { comentarPrototipo, buscarComentarios } from '../functions/_shared/prototipo-link.ts'
function armazemComComentarios() {
  const base = armazem()
  const comentarios = new Map<string, unknown>()
  return {
    ...base, comentarios,
    guardarComentario: async (c: string, v: unknown) => { comentarios.set(c, v) },
    listarComentarios: async (prefixo: string) => [...comentarios.keys()].filter((k) => k.startsWith(prefixo)),
    lerComentario: async (c: string) => (comentarios.get(c) as never) ?? null,
    apagarComentarios: async (cs: string[]) => { for (const c of cs) comentarios.delete(c) },
  }
}

describe('comentários da equipe pelo link do protótipo', () => {
  async function linkDaObra(m: ReturnType<typeof montar>, a: ReturnType<typeof armazemComComentarios>, obra = 'gestao-da-clinica') {
    const r = await publicarPrototipo(m.deps, a, ORIGEM, { email, computador_hash: H1, token_dispositivo: TOKEN, nome: 'Clínica', documento: DOC, obra })
    return r.url.split('/p/')[1]
  }
  it('quem tem o link comenta; o computador da licença busca os da obra e eles somem do servidor', async () => {
    const m = montar(); await m.ativar()
    const a = armazemComComentarios()
    const token = await linkDaObra(m, a)
    await comentarPrototipo(m.deps, a, { token, nome: 'Bia', tela: 'Agenda', texto: 'Falta o horário de almoço' })
    const r = await buscarComentarios(m.deps, a, { email, computador_hash: H1, token_dispositivo: TOKEN, obra: 'gestao-da-clinica' })
    expect(r.comentarios).toEqual([expect.objectContaining({ nome: 'Bia', tela: 'Agenda', texto: 'Falta o horário de almoço' })])
    expect(a.comentarios.size).toBe(0)
    expect((await buscarComentarios(m.deps, a, { email, computador_hash: H1, token_dispositivo: TOKEN, obra: 'gestao-da-clinica' })).comentarios).toEqual([])
  })
  it('cada obra só recebe os comentários dela', async () => {
    const m = montar(); await m.ativar()
    const a = armazemComComentarios()
    const t1 = await linkDaObra(m, a, 'obra-a'); const t2 = await linkDaObra(m, a, 'obra-b')
    await comentarPrototipo(m.deps, a, { token: t1, nome: 'Bia', tela: '', texto: 'da A' })
    await comentarPrototipo(m.deps, a, { token: t2, nome: 'Caio', tela: '', texto: 'da B' })
    const r = await buscarComentarios(m.deps, a, { email, computador_hash: H1, token_dispositivo: TOKEN, obra: 'obra-a' })
    expect(r.comentarios.map((c) => c.texto)).toEqual(['da A'])
    expect(a.comentarios.size).toBe(1)
  })
  it('sem licença neste computador: não entrega nem apaga nada', async () => {
    const m = montar(); await m.ativar()
    const a = armazemComComentarios()
    const token = await linkDaObra(m, a)
    await comentarPrototipo(m.deps, a, { token, nome: 'Bia', tela: '', texto: 'oi' })
    await expect(buscarComentarios(m.deps, a, { email, computador_hash: H2, token_dispositivo: TOKEN, obra: 'gestao-da-clinica' })).rejects.toMatchObject({ codigo: 'negado' })
    expect(a.comentarios.size).toBe(1)
  })
  it('link vencido ou inventado não aceita comentário', async () => {
    const m = montar(); await m.ativar()
    const a = armazemComComentarios()
    const token = await linkDaObra(m, a)
    const depois = { ...m.deps, agora: () => new Date(m.deps.agora().getTime() + VALIDADE_LINK_PROTOTIPO_MS + 1000) }
    await expect(comentarPrototipo(depois, a, { token, nome: 'Bia', tela: '', texto: 'oi' })).rejects.toMatchObject({ codigo: 'link_vencido' })
    await expect(comentarPrototipo(m.deps, a, { token: 'A'.repeat(43), nome: 'Bia', tela: '', texto: 'oi' })).rejects.toMatchObject({ codigo: 'link_invalido' })
    expect(a.comentarios.size).toBe(0)
  })
  it('comentário vazio ou sem nome é recusado; texto longo é cortado e sem caracteres de controle', async () => {
    const m = montar(); await m.ativar()
    const a = armazemComComentarios()
    const token = await linkDaObra(m, a)
    await expect(comentarPrototipo(m.deps, a, { token, nome: 'Bia', tela: '', texto: '   ' })).rejects.toMatchObject({ codigo: 'comentario_vazio' })
    await expect(comentarPrototipo(m.deps, a, { token, nome: ' ', tela: '', texto: 'oi' })).rejects.toMatchObject({ codigo: 'comentario_sem_nome' })
    await comentarPrototipo(m.deps, a, { token, nome: 'Bia\u0007', tela: 'x'.repeat(200), texto: `a\u0000b${'y'.repeat(3000)}` })
    const c = (await buscarComentarios(m.deps, a, { email, computador_hash: H1, token_dispositivo: TOKEN, obra: 'gestao-da-clinica' })).comentarios[0]
    expect(c.nome).toBe('Bia'); expect(c.tela.length).toBeLessThanOrEqual(80); expect(c.texto.startsWith('ab')).toBe(true); expect(c.texto.length).toBeLessThanOrEqual(1000)
  })
  it('limite de comentários por link: depois de 40 numa hora, espera', async () => {
    const m = montar(); await m.ativar()
    const a = armazemComComentarios()
    const token = await linkDaObra(m, a)
    for (let i = 0; i < 40; i++) await comentarPrototipo(m.deps, a, { token, nome: 'Bia', tela: '', texto: `c${i}` })
    await expect(comentarPrototipo(m.deps, a, { token, nome: 'Bia', tela: '', texto: 'mais' })).rejects.toMatchObject({ codigo: 'muitos_comentarios', status: 429 })
  })
  it('link antigo (sem obra) abre, mas não aceita comentário; a página pública nunca vê a licença', async () => {
    const m = montar(); await m.ativar()
    const a = armazemComComentarios()
    const r = await publicarPrototipo(m.deps, a, ORIGEM, { email, computador_hash: H1, token_dispositivo: TOKEN, nome: 'x', documento: DOC })
    const token = r.url.split('/p/')[1]
    const v = await verPrototipo(m.deps, a, token)
    expect(v).not.toHaveProperty('licenca_id'); expect(v.comentar).toBe(false)
    await expect(comentarPrototipo(m.deps, a, { token, nome: 'Bia', tela: '', texto: 'oi' })).rejects.toMatchObject({ codigo: 'comentario_indisponivel' })
    const t2 = await linkDaObra(m, a)
    const v2 = await verPrototipo(m.deps, a, t2)
    expect(v2).not.toHaveProperty('licenca_id'); expect(v2).not.toHaveProperty('obra'); expect(v2.comentar).toBe(true)
  })
})
