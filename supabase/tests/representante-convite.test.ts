// @vitest-environment node
// Convite do representante (Luiz, 07/12/2026, protótipo aprovado às 22h08): o admin cria, o Atlas manda o convite por e-mail;
// o representante lê o contrato, aceita e cria a senha. O link de venda só vale depois do aceite.
import { describe, expect, it } from 'vitest'
import { lerEmailsAdmin } from '../functions/_shared/admin.ts'
import { CONTRATO_REPRESENTANTE } from '../functions/_shared/contrato-representante.ts'
import { atribuirVenda } from '../functions/_shared/representantes.ts'
import { montarEmailConvite } from '../functions/_shared/representante-convite.ts'
import { chamar, comDoisClientes } from './helpers-portal.ts'

const JWT_LUIZ = 'jwt-luiz'
const NOVO = { nome: 'App Bom Dia', cidade: 'Belo Horizonte', uf: 'MG', email: 'AppBomDia@gmail.com', telefone: '', codigo: 'bomdia' }

async function montar() {
  const m = await comDoisClientes()
  m.sessoes.set(JWT_LUIZ, { auth_user_id: 'auth-luiz', email: 'luiz@atlas.com' })
  const convites: Array<{ email: string; nome: string; link: string; expira_em: Date }> = []
  const senhas: Array<{ email: string; senha: string }> = []
  let agora = m.deps.agora()
  const admin = {
    ...m.deps, agora: () => agora, emailsAdmin: lerEmailsAdmin('luiz@atlas.com'),
    enviarConviteRepresentante: async (email: string, c: { nome: string; link: string; expira_em: Date }) => { convites.push({ email, ...c }) },
    definirSenhaRepresentante: async (email: string, senha: string) => { senhas.push({ email, senha }) },
  }
  const ctx = () => m.ctx({ admin, deps: { ...m.deps, agora: () => agora } })
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const post = async (rota: string, corpo: object = {}, jwt: string | null = JWT_LUIZ): Promise<any> => { const r = await chamar(ctx(), rota, jwt, corpo); return { status: r.status, ...(await r.json()) } }
  const token = () => new URL(convites.at(-1)!.link.replace('#', '?')).searchParams.get('t')!
  return { m, post, convites, senhas, token, passar: (ms: number) => { agora = new Date(agora.getTime() + ms) } }
}
const DIA = 86_400_000

describe('convite do representante', () => {
  it('criar manda o convite por e-mail (link com o token, vale 7 dias) e o representante fica esperando o aceite', async () => {
    const { m, post, convites } = await montar()
    const r = await post('/admin/representantes/criar', NOVO)
    expect(r.convite_enviado).toBe(true)
    expect(r.representante).toMatchObject({ email: 'appbomdia@gmail.com', convite_pendente: true })
    expect(convites).toHaveLength(1)
    expect(convites[0].email).toBe('appbomdia@gmail.com')
    expect(convites[0].link).toMatch(/^https:\/\/atlas-ia\.app\.br\/convite#t=[0-9a-f]{64}$/)
    expect(convites[0].expira_em.getTime() - m.deps.agora().getTime()).toBe(7 * DIA)
  })

  it('o link de venda de quem ainda não aceitou não leva a venda para a carteira', async () => {
    const { m, post } = await montar()
    await post('/admin/representantes/criar', NOVO)
    await atribuirVenda(m.deps, m.store.clientes[0].id, 'bomdia')
    expect(m.store.clientes[0]).toMatchObject({ representante_id: null, representante_codigo: 'bomdia' })
  })

  it('abrir o convite mostra o nome, o e-mail e o contrato; pode abrir quantas vezes quiser', async () => {
    const { post, token } = await montar()
    await post('/admin/representantes/criar', NOVO)
    const a = await post('/convite-representante/ver', { token: token() }, null)
    const b = await post('/convite-representante/ver', { token: token() }, null)
    expect(a).toMatchObject({ status: 200, nome: 'App Bom Dia', email: 'appbomdia@gmail.com', contrato: { versao: CONTRATO_REPRESENTANTE.versao } })
    expect(a.contrato.texto).toContain('Lei 4.886/65')
    expect(b.status).toBe(200)
  })

  it('convite errado ou vencido: explica o que fazer', async () => {
    const { post, token, passar } = await montar()
    await post('/admin/representantes/criar', NOVO)
    expect((await post('/convite-representante/ver', { token: 'f'.repeat(64) }, null)).status).toBe(404)
    passar(8 * DIA)
    const v = await post('/convite-representante/ver', { token: token() }, null)
    expect(v.status).toBe(410)
    expect(v.mensagem).toMatch(/venceu/)
  })

  it('aceitar exige o "Li e aceito" e a senha de 8 letras; depois cria a senha, guarda a versão e a hora do aceite e libera o link', async () => {
    const { m, post, token, senhas } = await montar()
    await post('/admin/representantes/criar', NOVO)
    const t = token()
    expect((await post('/convite-representante/aceitar', { token: t, senha: 'senha-boa-123' }, null)).status).toBe(400)
    expect((await post('/convite-representante/aceitar', { token: t, aceito: true, versao: CONTRATO_REPRESENTANTE.versao, senha: 'curta' }, null)).status).toBe(400)
    expect((await post('/convite-representante/aceitar', { token: t, aceito: true, versao: 'velha', senha: 'senha-boa-123' }, null)).status).toBe(409)
    const ok = await post('/convite-representante/aceitar', { token: t, aceito: true, versao: CONTRATO_REPRESENTANTE.versao, senha: 'senha-boa-123' }, null)
    expect(ok).toMatchObject({ status: 200, email: 'appbomdia@gmail.com' })
    expect(senhas).toEqual([{ email: 'appbomdia@gmail.com', senha: 'senha-boa-123' }])
    const rep = m.store.representantes.find((r) => r.codigo === 'bomdia')!
    expect(rep).toMatchObject({ convite_pendente: false, convite_hash: null, contrato_versao: CONTRATO_REPRESENTANTE.versao })
    expect(rep.contrato_aceito_em).toBeInstanceOf(Date)
    expect((await post('/convite-representante/ver', { token: t }, null)).status).toBe(404) // usado: não serve de novo
    await atribuirVenda(m.deps, m.store.clientes[0].id, 'bomdia')
    expect(m.store.clientes[0].representante_id).toBe(rep.id)
  })

  it('"Mandar de novo": token novo, o velho para de valer; quem já aceitou não recebe convite', async () => {
    const { post, token, convites } = await montar()
    const { representante } = await post('/admin/representantes/criar', NOVO)
    const velho = token()
    expect((await post('/admin/representantes/convite', { id: representante.id })).status).toBe(200)
    expect(convites).toHaveLength(2)
    expect((await post('/convite-representante/ver', { token: velho }, null)).status).toBe(404)
    await post('/convite-representante/aceitar', { token: token(), aceito: true, versao: CONTRATO_REPRESENTANTE.versao, senha: 'senha-boa-123' }, null)
    expect((await post('/admin/representantes/convite', { id: representante.id })).status).toBe(409)
  })

  it('o e-mail do convite: nome de quem convida, o link e o aviso de que vale 7 dias e só é usado no aceite', () => {
    const e = montarEmailConvite({ nome: 'App Bom Dia', link: 'https://atlas-ia.app.br/convite#t=abc', expira_em: new Date('2026-12-15T01:00:00Z') })
    expect(e.assunto).toBe('Você foi convidado para vender o Atlas')
    expect(e.texto).toContain('https://atlas-ia.app.br/convite#t=abc')
    expect(e.texto).toMatch(/vale até 14\/12/)
    expect(e.html).toContain('Abrir o meu convite')
  })
})
