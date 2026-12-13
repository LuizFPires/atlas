// @vitest-environment node
// Perfis no aplicativo (Luiz, 13/12/2026): um login só (e-mail + código) e o app oferece os perfis daquele e-mail.
// Cliente é sempre cliente; representante pode ser representante e cliente; só o administrador tem os três. No caso do
// administrador, o perfil Representante é "ver como um representante": escolhe qual e vê o painel dele só para consulta.
import { describe, expect, it } from 'vitest'
import { lerEmailsAdmin } from '../functions/_shared/admin.ts'
import { chamar, comDoisClientes, JWT_ANA } from './helpers-portal.ts'

const JWT_LUIZ = 'jwt-luiz', JWT_MARINA = 'jwt-marina', JWT_NINGUEM = 'jwt-ninguem'
const MARINA = { nome: 'Marina Duarte', cidade: 'Belo Horizonte', uf: 'MG', email: 'marina@exemplo.com.br', telefone: '(31) 90000-0000', codigo: 'marina' }

async function montar() {
  const m = await comDoisClientes()
  m.sessoes.set(JWT_LUIZ, { auth_user_id: 'auth-luiz', email: 'luiz@atlas.com' })
  m.sessoes.set(JWT_MARINA, { auth_user_id: 'auth-marina', email: 'marina@exemplo.com.br' })
  m.sessoes.set(JWT_NINGUEM, { auth_user_id: 'auth-x', email: 'x@exemplo.com' })
  const enviados: string[] = []
  const admin = { ...m.deps, emailsAdmin: lerEmailsAdmin('luiz@atlas.com') }
  const portal = { ...m.deps, gerarCodigoEntrada: async (e: string) => { void e; return '482913' }, enviarCodigoEntrada: async (e: string) => { enviados.push(e) } }
  const ctx = () => m.ctx({ admin, portal })
  const bruto = (rota: string, corpo: object = {}, jwt: string | null = JWT_MARINA) => chamar(ctx(), rota, jwt, corpo)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const post = async (rota: string, corpo: object = {}, jwt: string | null = JWT_MARINA): Promise<any> => (await bruto(rota, corpo, jwt)).json()
  const rep = (await post('/admin/representantes/criar', MARINA, JWT_LUIZ)).representante
  return { ...m, bruto, post, enviados, rep }
}

describe('quais perfis o e-mail tem', () => {
  it('cliente só tem o perfil de cliente', async () => {
    const m = await montar()
    expect(await m.post('/portal/perfis', {}, JWT_ANA)).toMatchObject({ cliente: true, representante: false, admin: false })
  })
  it('representante sem licença: só representante', async () => {
    const m = await montar()
    expect(await m.post('/portal/perfis', {}, JWT_MARINA)).toMatchObject({ cliente: false, representante: true, admin: false })
  })
  it('administrador: admin; o representante dele é o de consulta', async () => {
    const m = await montar()
    expect(await m.post('/portal/perfis', {}, JWT_LUIZ)).toMatchObject({ admin: true, representante: false, consulta_representante: true })
  })
  it('sem login: 401; e-mail que não é nada: tudo falso', async () => {
    const m = await montar()
    expect((await m.bruto('/portal/perfis', {}, null)).status).toBe(401)
    expect(await m.post('/portal/perfis', {}, JWT_NINGUEM)).toMatchObject({ cliente: false, representante: false, admin: false, consulta_representante: false })
  })
})

describe('código de entrada do app também para representante e administrador', () => {
  it('representante recebe o código; administrador também; e-mail desconhecido continua sem nada', async () => {
    const m = await montar()
    for (const email of ['marina@exemplo.com.br', 'luiz@atlas.com', 'ninguem@nada.com']) expect(await m.post('/portal/entrar/codigo', { email }, null)).toEqual({ ok: true })
    expect(m.enviados).toEqual(['marina@exemplo.com.br', 'luiz@atlas.com'])
  })
})

describe('administrador vê como um representante, só para consulta', () => {
  it('lê o painel, o CRM e a agenda do representante escolhido', async () => {
    const m = await montar()
    expect(await m.post('/representante/eu', { como: m.rep.id }, JWT_LUIZ)).toMatchObject({ nome: 'Marina Duarte', consulta: true })
    expect((await m.bruto('/representante/painel', { como: m.rep.id }, JWT_LUIZ)).status).toBe(200)
    expect((await m.bruto('/representante/crm', { como: m.rep.id }, JWT_LUIZ)).status).toBe(200)
  })
  it('não consegue mudar nada em nome dele', async () => {
    const m = await montar()
    for (const rota of ['/representante/crm/contato/salvar', '/representante/crm/negocio/apagar', '/representante/agenda/travar', '/representante/agenda/horarios']) {
      const r = await m.bruto(rota, { como: m.rep.id, nome: 'X' }, JWT_LUIZ)
      expect(r.status).toBe(403)
      expect((await r.json()).erro).toBe('somente_consulta')
    }
  })
  it('quem não é administrador não usa "como" (nem o próprio representante, nem cliente)', async () => {
    const m = await montar()
    for (const jwt of [JWT_ANA, JWT_MARINA]) expect((await m.bruto('/representante/eu', { como: m.rep.id }, jwt)).status).toBe(403)
  })
  it('representante que não existe: 404', async () => {
    const m = await montar()
    expect((await m.bruto('/representante/eu', { como: 'nao-existe' }, JWT_LUIZ)).status).toBe(404)
  })
})
