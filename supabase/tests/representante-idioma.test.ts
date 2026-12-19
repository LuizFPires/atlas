// @vitest-environment node
// M157 itens 2 e 3 (Luiz, 13/12/2026: "tudo do ATLAS em português precisa ter também a opção em inglês"): o cadastro do
// representante guarda o idioma e o fuso; os e-mails para ele (convite e conversa marcada, trocada, desmarcada) saem no
// idioma dele, com o horário no fuso dele. Ele mesmo troca o idioma no painel.
import { describe, expect, it } from 'vitest'
import { lerEmailsAdmin } from '../functions/_shared/admin.ts'
import { avisosDoRepresentante } from '../functions/_shared/conversa-site.ts'
import { montarAvisoRepresentante } from '../functions/_shared/emails-conversa.ts'
import { montarEmailConvite } from '../functions/_shared/representante-convite.ts'
import type { ConversaMarcada, Representante } from '../functions/_shared/tipos.ts'
import { chamar, comDoisClientes } from './helpers-portal.ts'

const AGORA = new Date('2026-12-14T11:00:00Z')

async function montar() {
  const m = await comDoisClientes()
  const convites: Array<{ para: string; c: { nome: string; link: string; expira_em: Date; idioma?: string | null } }> = []
  m.sessoes.set('jwt-luiz', { auth_user_id: 'auth-luiz', email: 'luiz@atlas.com' })
  const base = { ...m.deps, agora: () => AGORA, emailsAdmin: lerEmailsAdmin('luiz@atlas.com'), enviarConviteRepresentante: async (para: string, c: { nome: string; link: string; expira_em: Date; idioma?: string | null }) => { convites.push({ para, c }) }, enviarEmailConversa: async () => {} }
  const admin = { ...base, avisarConversa: avisosDoRepresentante(base) }
  const ctx = () => m.ctx({ admin, deps: { ...m.deps, agora: () => AGORA } })
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const post = async (rota: string, corpo: object = {}, jwt: string | null = null): Promise<any> => { const r = await chamar(ctx(), rota, jwt, corpo); return { status: r.status, ...(await r.json()) } }
  return { m, post, convites }
}

describe('o cadastro guarda o idioma e o fuso', () => {
  it('o admin cria em inglês, com o fuso; o convite sai em inglês; depois muda o idioma e o fuso', async () => {
    const { m, post, convites } = await montar()
    const r = await post('/admin/representantes/criar', { nome: 'John Carter', email: 'john@example.com', codigo: 'john', idioma: 'en', fuso: 'America/New_York' }, 'jwt-luiz')
    expect(r.status).toBe(200)
    expect(r.representante).toMatchObject({ idioma: 'en', fuso: 'America/New_York' })
    expect(convites[0].c.idioma).toBe('en')
    const id = r.representante.id
    const mudou = await post('/admin/representantes/idioma', { id, idioma: 'pt', fuso: 'America/Sao_Paulo' }, 'jwt-luiz')
    expect(mudou.representante).toMatchObject({ idioma: 'pt', fuso: 'America/Sao_Paulo' })
    expect(m.store.representantes[0]).toMatchObject({ idioma: 'pt', fuso: 'America/Sao_Paulo' })
    expect((await post('/admin/representantes/idioma', { id, idioma: 'es' }, 'jwt-luiz')).status).toBe(400)
    expect((await post('/admin/representantes/idioma', { id, idioma: 'en', fuso: 'Lua/Base' }, 'jwt-luiz')).status).toBe(400)
  })
  it('sem idioma no cadastro: português, horário de Brasília', async () => {
    const { post } = await montar()
    const r = await post('/admin/representantes/criar', { nome: 'Marina Duarte', email: 'marina@exemplo.com.br', codigo: 'marina' }, 'jwt-luiz')
    expect(r.representante).toMatchObject({ idioma: 'pt', fuso: null })
  })
})

const rep = (o: Partial<Representante> = {}): Representante => ({ id: 'r1', nome: 'John Carter', cidade: null, uf: null, email: 'john@example.com', telefone: null, codigo: 'john', situacao: 'ativo', criado_em: AGORA, suspenso_em: null, desligado_em: null, percentual_saida: null, sala_video: 'https://meet.google.com/x', ...o })
const conversa = { id: 'c1', nome: 'Juliana Reis', email: 'juliana@exemplo.com.br', inicio: new Date('2026-12-15T13:00:00Z'), resumo: { negocio: 'loja de roupas' }, idioma: 'pt' } as unknown as ConversaMarcada

describe('os e-mails para o representante saem no idioma e no fuso dele', () => {
  it('conversa marcada, trocada e desmarcada em inglês, no horário de Nova York', () => {
    const r = rep({ idioma: 'en', fuso: 'America/New_York' })
    const nova = montarAvisoRepresentante('nova', conversa, r)
    expect(nova.assunto).toBe('New meeting booked: Juliana Reis, Tuesday, Dec 15, at 8:00 AM')
    expect(nova.html).toContain('Hi, John!')
    expect(nova.html).toContain('your local time')
    expect(nova.html).toContain('Business: loja de roupas')
    expect(nova.texto).toContain('Open my calendar')
    expect(montarAvisoRepresentante('trocou', conversa, r).assunto).toMatch(/^A meeting changed time/)
    expect(montarAvisoRepresentante('desmarcou', conversa, r).html).toContain('canceled the meeting')
    expect(montarAvisoRepresentante('saiu', conversa, r).assunto).toMatch(/^A meeting went to another representative/)
  })
  it('em português continua como era, no horário de Brasília', () => {
    expect(montarAvisoRepresentante('nova', conversa, rep()).assunto).toBe('Nova conversa marcada: Juliana Reis, Terça, 15/12, às 10h00')
  })
  it('o convite em inglês, com a validade no fuso dele', () => {
    const m = montarEmailConvite({ nome: 'John', link: 'https://atlas-ia.app.br/convite#t=x', expira_em: new Date('2026-12-21T11:00:00Z'), idioma: 'en', fuso: 'America/New_York' })
    expect(m.assunto).toBe('You were invited to sell Atlas')
    expect(m.html).toContain('Open my invitation')
    expect(m.texto).toContain('Dec 21')
    expect(m.texto).not.toMatch(/você|convidou|senha/i)
  })
})

describe('o representante troca o idioma no painel', () => {
  it('/representante/idioma guarda o idioma (e o fuso do aparelho) dele; /representante/eu devolve', async () => {
    const { m, post } = await montar()
    await post('/admin/representantes/criar', { nome: 'Marina Duarte', email: 'marina@exemplo.com.br', codigo: 'marina' }, 'jwt-luiz')
    Object.assign(m.store.representantes[0], { convite_pendente: false })
    m.sessoes.set('jwt-marina', { auth_user_id: 'auth-marina', email: 'marina@exemplo.com.br' })
    expect((await post('/representante/idioma', { idioma: 'en', fuso: 'Europe/Lisbon' }, 'jwt-marina')).status).toBe(200)
    expect(await post('/representante/eu', {}, 'jwt-marina')).toMatchObject({ idioma: 'en', fuso: 'Europe/Lisbon' })
    expect((await post('/representante/idioma', { idioma: 'xx' }, 'jwt-marina')).status).toBe(400)
  })
})
