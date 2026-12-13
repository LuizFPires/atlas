// @vitest-environment node
// M92 parte 3 (Luiz, 13/12/2026): o cliente marca, troca e desmarca a conversa pelo site; e-mails e lembretes.
import { describe, expect, it } from 'vitest'
import { lerEmailsAdmin } from '../functions/_shared/admin.ts'
import { avisosDoRepresentante, hashToken } from '../functions/_shared/conversa-site.ts'
import { chamar, comDoisClientes } from './helpers-portal.ts'

const AGORA = new Date('2026-12-14T11:00:00Z') // segunda, 8h em Brasília
const TOKEN = 'token-do-link-do-email-0123456789abcdef'

async function montar() {
  const m = await comDoisClientes()
  let agora = AGORA
  const emails: Array<{ para: string; assunto: string; html: string; texto: string }> = []
  m.sessoes.set('jwt-luiz', { auth_user_id: 'auth-luiz', email: 'luiz@atlas.com' })
  m.sessoes.set('jwt-marina', { auth_user_id: 'auth-marina', email: 'marina@exemplo.com.br' })
  const base = { ...m.deps, agora: () => agora, emailsAdmin: lerEmailsAdmin('luiz@atlas.com'), enviarConviteRepresentante: async () => {}, novoToken: () => TOKEN, enviarEmailConversa: async (para: string, e: { assunto: string; texto: string; html: string }) => { emails.push({ para, ...e }) } }
  const admin = { ...base, avisarConversa: avisosDoRepresentante(base) }
  const ctx = () => m.ctx({ admin, deps: { ...m.deps, agora: () => agora } })
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const post = async (rota: string, corpo: object = {}, jwt: string | null = null): Promise<any> => { const r = await chamar(ctx(), rota, jwt, corpo); return { status: r.status, ...(await r.json()) } }
  const nomes: Record<string, string> = { marina: 'Marina Duarte', caio: 'Caio Figueiredo' }
  for (const k of Object.keys(nomes)) await post('/admin/representantes/criar', { nome: nomes[k], email: `${k}@exemplo.com.br`, codigo: k, telefone: '31999990000' }, 'jwt-luiz')
  m.store.representantes.forEach((r, i) => Object.assign(r, { convite_pendente: false, sala_video: `https://meet.google.com/sala-${r.codigo}`, criado_em: new Date(AGORA.getTime() - (10 - i) * 86_400_000) }))
  const rep = (k: string) => m.store.representantes.find((r) => r.codigo === k)!
  const dados = (extra: object = {}) => ({ nome: 'Juliana Reis', email: 'Juliana@Exemplo.com.br', whatsapp: '(31) 90000-0000', inicio: '2026-12-15T13:00:00.000Z', codigo: 'marina', resumo: { negocio: 'loja de roupas', quer: 'estoque', hacker: '<script>' }, ...extra })
  return { m, post, emails, rep, dados, passar: (ms: number) => { agora = new Date(agora.getTime() + ms) } }
}

describe('horários que o site oferece', () => {
  it('sem código: junta os livres de todos, cada horário com o próximo da vez (nome e sobrenome); só os próximos 30 dias', async () => {
    const { post } = await montar()
    const h = await post('/conversa/horarios')
    expect(h.representante).toBeNull()
    expect(h.horarios[0]).toMatchObject({ dia: '2026-12-14', semana_dia: 'Seg', hora: '9h00', representante: { codigo: 'marina', nome: 'Marina Duarte' } })
    expect(h.horarios.at(-1).dia <= '2027-01-12').toBe(true)
    expect(JSON.stringify(h)).not.toMatch(/exemplo\.com\.br|3199999|meet\.google/)
  })
  it('com o código (chegou pelo link dele): só os horários dele', async () => {
    const { post } = await montar()
    const h = await post('/conversa/horarios', { codigo: 'caio' })
    expect(h.representante).toEqual({ codigo: 'caio', nome: 'Caio Figueiredo' })
    expect(h.horarios.every((x: { representante: { codigo: string } }) => x.representante.codigo === 'caio')).toBe(true)
  })
  it('quem não salvou a sala de vídeo não aparece', async () => {
    const { post, m, rep } = await montar()
    await m.store.atualizarRepresentante(rep('marina').id, { sala_video: null })
    const h = await post('/conversa/horarios')
    expect(h.horarios.every((x: { representante: { codigo: string } }) => x.representante.codigo === 'caio')).toBe(true)
  })
})

describe('marcar', () => {
  it('marca, entra no quadro dele, manda a confirmação (com a sala e o link de trocar) e avisa o representante', async () => {
    const { post, emails, m, rep, dados } = await montar()
    const r = await post('/conversa/marcar', dados())
    expect(r).toMatchObject({ ok: true, semana_dia: 'Ter', hora: '10h00', representante: { nome: 'Marina Duarte' }, email: 'juliana@exemplo.com.br' })
    const c = m.store.conversas[0]
    expect(c).toMatchObject({ representante_id: rep('marina').id, situacao: 'marcada', resumo: { negocio: 'loja de roupas', quer: 'estoque' }, token_hash: await hashToken(TOKEN) })
    expect(c.resumo).not.toHaveProperty('hacker')
    expect((await m.store.negociosDoRep(rep('marina').id))[0].etapa).toBe('conversa_marcada')
    const [cli, aviso] = emails
    expect(cli.para).toBe('juliana@exemplo.com.br')
    expect(cli.assunto).toBe('Sua conversa está marcada: Terça, 15/12, às 10h00')
    expect(cli.html).toContain('https://meet.google.com/sala-marina')
    expect(cli.html).toContain(`https://atlas-ia.app.br/conversa#t=${TOKEN}`)
    expect(cli.html).toContain('Precisa mudar o horário ou remarcar a reunião?')
    expect(cli.html).not.toContain('outras pessoas')
    expect(aviso).toMatchObject({ para: 'marina@exemplo.com.br', assunto: 'Nova conversa marcada: Juliana Reis, Terça, 15/12, às 10h00' })
  })
  it('até 3 pessoas no mesmo horário; a 4ª recebe "horário preenchido" e o horário some da lista', async () => {
    const { post, dados } = await montar()
    for (const n of ['Ana Lima', 'Bruno Melo', 'Carla Dias']) expect((await post('/conversa/marcar', dados({ nome: n }))).ok).toBe(true)
    expect((await post('/conversa/marcar', dados({ nome: 'Davi' }))).erro).toBe('horario_ocupado')
    const h = await post('/conversa/horarios', { codigo: 'marina' })
    expect(h.horarios.some((x: { inicio: string }) => x.inicio === '2026-12-15T13:00:00.000Z')).toBe(false)
  })
  it('recusa: sem nome, e-mail errado, WhatsApp curto, horário fora da agenda dele', async () => {
    const { post, dados } = await montar()
    expect((await post('/conversa/marcar', dados({ nome: '  ' }))).erro).toBe('nome_obrigatorio')
    expect((await post('/conversa/marcar', dados({ email: 'juliana' }))).erro).toBe('email_invalido')
    expect((await post('/conversa/marcar', dados({ whatsapp: '9999' }))).erro).toBe('whatsapp_invalido')
    expect((await post('/conversa/marcar', dados({ inicio: '2026-12-19T13:00:00.000Z' }))).erro).toBe('horario_ocupado') // sábado
  })
  it('o nome com HTML chega escapado no e-mail', async () => {
    const { post, emails, dados } = await montar()
    await post('/conversa/marcar', dados({ nome: '<img src=x onerror=alert(1)>' }))
    expect(emails[0].html).not.toContain('<img src=x')
    expect(emails[0].html).toContain('&lt;img')
  })
  it('limite por IP: muitas marcações seguidas são barradas', async () => {
    const { post, dados } = await montar()
    let barrado = false
    for (let i = 0; i < 15 && !barrado; i++) barrado = (await post('/conversa/marcar', dados({ nome: '' }))).status === 429
    expect(barrado).toBe(true)
  })
})

describe('o link do e-mail (trocar ou desmarcar)', () => {
  it('ver: primeiro nome, quando e com quem; link errado ou vencido não abre', async () => {
    const { post, passar, dados } = await montar()
    await post('/conversa/marcar', dados())
    expect(await post('/conversa/ver', { token: TOKEN })).toMatchObject({ nome: 'Juliana', semana_dia: 'Ter', hora: '10h00', representante: { nome: 'Marina Duarte' } })
    expect((await post('/conversa/ver', { token: 'outro-token-qualquer-0123456789' })).erro).toBe('link_vencido')
    passar(27 * 3600_000)
    expect((await post('/conversa/ver', { token: TOKEN })).erro).toBe('link_vencido')
  })
  it('trocar com o mesmo representante: horários só dele (sem o atual), muda o horário e o prazo, avisa os dois', async () => {
    const { post, emails, m, rep, dados } = await montar()
    await post('/conversa/marcar', dados())
    const h = await post('/conversa/horarios-troca', { token: TOKEN })
    expect(h.representante.nome).toBe('Marina Duarte')
    expect(h.horarios.some((x: { inicio: string }) => x.inicio === '2026-12-15T13:00:00.000Z')).toBe(false)
    emails.length = 0
    const t = await post('/conversa/trocar', { token: TOKEN, inicio: '2026-12-16T17:00:00.000Z', codigo: 'marina' })
    expect(t).toMatchObject({ ok: true, semana_dia: 'Qua', hora: '14h00', representante: { nome: 'Marina Duarte' } })
    expect((await m.store.negociosDoRep(rep('marina').id))[0].prazo).toBe('2026-12-16')
    expect(emails.map((e) => e.assunto)).toEqual(['Seu horário foi trocado: Quarta, 16/12, às 14h00', 'Uma conversa mudou de horário: Juliana Reis, Quarta, 16/12, às 14h00'])
  })
  it('trocar para outro representante: sai do quadro dela, entra no dele, os três são avisados', async () => {
    const { post, emails, m, rep, dados } = await montar()
    await post('/conversa/marcar', dados())
    const h = await post('/conversa/horarios-troca', { token: TOKEN, outros: true })
    expect(h.horarios.every((x: { representante: { codigo: string } }) => x.representante.codigo === 'caio')).toBe(true)
    emails.length = 0
    await post('/conversa/trocar', { token: TOKEN, inicio: '2026-12-16T17:00:00.000Z', codigo: 'caio' })
    expect(await m.store.negociosDoRep(rep('marina').id)).toHaveLength(0)
    expect((await m.store.negociosDoRep(rep('caio').id))[0].etapa).toBe('conversa_marcada')
    expect(emails.map((e) => e.para)).toEqual(['juliana@exemplo.com.br', 'marina@exemplo.com.br', 'caio@exemplo.com.br'])
    expect(emails[0].assunto).toContain('mudou de representante')
  })
  it('desmarcar: a conversa sai, o horário volta a ficar livre, o representante é avisado e o link para de valer', async () => {
    const { post, emails, m, rep, dados } = await montar()
    await post('/conversa/marcar', dados())
    emails.length = 0
    expect((await post('/conversa/desmarcar', { token: TOKEN })).ok).toBe(true)
    expect(m.store.conversas[0].situacao).toBe('cancelada')
    expect(await m.store.negociosDoRep(rep('marina').id)).toHaveLength(0)
    expect(emails[0]).toMatchObject({ para: 'marina@exemplo.com.br', assunto: 'Uma conversa foi desmarcada: Juliana Reis, Terça, 15/12, às 10h00' })
    expect((await post('/conversa/ver', { token: TOKEN })).erro).toBe('link_vencido')
  })
})

describe('lembretes e avisos', () => {
  it('lembrete de 1 dia e de 1 hora, uma vez cada', async () => {
    const { post, emails, passar, dados } = await montar()
    await post('/conversa/marcar', dados()) // terça 10h00; agora: segunda 8h00
    emails.length = 0
    passar(2 * 3600_000) // segunda 10h00: falta 1 dia
    expect((await post('/agenda/lembrar')).enviados).toBe(1)
    expect(emails[0].assunto).toBe('Amanhã é a sua conversa: Terça, 15/12, às 10h00')
    passar(60_000)
    expect((await post('/agenda/lembrar')).enviados).toBe(0)
    passar(23 * 3600_000 + 60_000) // terça 9h02
    expect((await post('/agenda/lembrar')).enviados).toBe(1)
    expect(emails[1].assunto).toBe('Sua conversa começa em 1 hora: Terça, 15/12, às 10h00')
  })
  it('quando o representante passa a conversa, o cliente recebe um link novo e a confirmação com o novo representante', async () => {
    const { post, emails, m, dados } = await montar()
    await post('/conversa/marcar', dados())
    emails.length = 0
    expect((await post('/representante/agenda/nao-consigo', { id: m.store.conversas[0].id }, 'jwt-marina')).para).toBe('Caio')
    expect(emails[0]).toMatchObject({ para: 'juliana@exemplo.com.br' })
    expect(emails[0].assunto).toContain('mudou de representante')
    expect(emails[0].html).toContain('https://meet.google.com/sala-caio')
  })
  it('"Falar agora": só com alguém disponível; volta o nome e o WhatsApp dele', async () => {
    const { post, m, rep } = await montar()
    expect(await post('/conversa/falar-agora')).toEqual({ status: 200, disponivel: false })
    await m.store.atualizarRepresentante(rep('caio').id, { disponivel_ate: new Date(AGORA.getTime() + 3600_000) })
    expect(await post('/conversa/falar-agora')).toEqual({ status: 200, disponivel: true, nome: 'Caio Figueiredo', whatsapp: '5531999990000' })
  })
})

describe('internacional (Luiz, 13/12/2026: tudo também em inglês)', () => {
  it('quem marca em inglês recebe a confirmação em inglês, no fuso dele', async () => {
    const { post, emails, dados } = await montar()
    await post('/conversa/marcar', dados({ idioma: 'en', fuso: 'Europe/Lisbon' }))
    const [cli, rep] = emails
    expect(cli.assunto).toBe('Your call is booked: Tuesday, Dec 15, at 1:00 PM')
    expect(cli.html).toContain('(your local time), by video.')
    expect(cli.html).toContain('Change the time or cancel')
    expect(cli.html).toContain('lang="en-US"')
    expect(rep.assunto).toBe('Nova conversa marcada: Juliana Reis, Terça, 15/12, às 10h00') // o representante continua no horário de Brasília
    expect(await post('/conversa/ver', { token: TOKEN })).toMatchObject({ idioma: 'en' })
  })
  it('fuso inválido vira Brasília; brasileiro de outro fuso vê "no seu horário"', async () => {
    const { post, emails, dados } = await montar()
    await post('/conversa/marcar', dados({ fuso: 'Lua/Base' }))
    expect(emails[0].html).toContain('(horário de Brasília)')
    emails.length = 0
    await post('/conversa/marcar', dados({ nome: 'Ana', fuso: 'America/Manaus' }))
    expect(emails[0].assunto).toBe('Sua conversa está marcada: Terça, 15/12, às 9h00')
    expect(emails[0].html).toContain('(no seu horário)')
  })
})
