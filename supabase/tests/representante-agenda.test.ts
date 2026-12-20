// @vitest-environment node
// M92 — Agenda do representante e conversa marcada (telas r1, r2 e r3 aprovadas pelo Luiz em 04/12/2026).
import { describe, expect, it } from 'vitest'
import { lerEmailsAdmin } from '../functions/_shared/admin.ts'
import { entregarConversa, livresDoRep, meiaNoite, proximoDaVez, slotsDoDia, segundaDa, type AvisoConversa } from '../functions/_shared/representante-agenda.ts'
import type { ConversaMarcada, Representante } from '../functions/_shared/tipos.ts'
import { chamar, comDoisClientes } from './helpers-portal.ts'

const JWT_LUIZ = 'jwt-luiz'
const J = { marina: 'jwt-marina', caio: 'jwt-caio', bia: 'jwt-bia' } as const
// Segunda, 14/12/2026, 8h00 em Brasília.
const AGORA = new Date('2026-12-14T11:00:00Z')

async function montar() {
  const m = await comDoisClientes()
  let agora = AGORA
  m.sessoes.set(JWT_LUIZ, { auth_user_id: 'auth-luiz', email: 'luiz@atlas.com' })
  for (const k of Object.keys(J) as Array<keyof typeof J>) m.sessoes.set(J[k], { auth_user_id: `auth-${k}`, email: `${k}@exemplo.com.br` })
  const avisos: Array<{ tipo: AvisoConversa; nome: string; para: string | null }> = []
  const admin = { ...m.deps, agora: () => agora, emailsAdmin: lerEmailsAdmin('luiz@atlas.com'), enviarConviteRepresentante: async () => {}, avisarConversa: async (tipo: AvisoConversa, c: ConversaMarcada, r: Representante | null) => { avisos.push({ tipo, nome: c.nome, para: r?.nome ?? null }) } }
  const ctx = () => m.ctx({ admin, deps: { ...m.deps, agora: () => agora } })
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const post = async (rota: string, corpo: object = {}, jwt: string | null = J.marina): Promise<any> => { const r = await chamar(ctx(), rota, jwt, corpo); return { status: r.status, ...(await r.json()) } }
  const nomes: Record<string, string> = { marina: 'Marina Duarte', caio: 'Caio Figueiredo', bia: 'Bia Lima' }
  for (const k of Object.keys(J)) await post('/admin/representantes/criar', { nome: nomes[k], email: `${k}@exemplo.com.br`, codigo: k, telefone: '31999990000' }, JWT_LUIZ)
  // Convite aceito; Marina entrou primeiro no programa.
  m.store.representantes.forEach((r, i) => Object.assign(r, { convite_pendente: false, sala_video: `https://meet.google.com/sala-${r.codigo}`, criado_em: new Date(AGORA.getTime() - (10 - i) * 86_400_000) }))
  const rep = (k: string) => m.store.representantes.find((r) => r.codigo === k)!
  const conversa = async (k: string, inicio: string, nome = 'Juliana Reis') => {
    const c = await m.store.criarConversa({ representante_id: null, inicio: new Date(inicio), fim: new Date(new Date(inicio).getTime() + 3600_000), nome, email: 'ju@x.com', whatsapp: '31900000000', cidade: 'Belo Horizonte', uf: 'MG', resumo: { negocio: 'loja de roupas', quer: 'estoque' }, situacao: 'marcada', contato_id: null, negocio_id: null, criado_em: agora })
    return entregarConversa(admin, c, rep(k))
  }
  return { m, admin, post, avisos, rep, conversa, passar: (ms: number) => { agora = new Date(agora.getTime() + ms) } }
}

describe('horários de atendimento (regras fixas)', () => {
  it('padrão: segunda a sexta, das 9h às 17h, de hora em hora (última às 16h)', () => {
    const s = slotsDoDia({ dias: [1, 2, 3, 4, 5], inicio: '09:00', fim: '17:00' }, '2026-12-14')
    expect(s.map((x) => x.toISOString())).toEqual(['12', '13', '14', '15', '16', '17', '18', '19'].map((h) => `2026-12-14T${h}:00:00.000Z`))
    expect(slotsDoDia({ dias: [1, 2, 3, 4, 5], inicio: '09:00', fim: '17:00' }, '2026-12-13')).toEqual([])
  })
  it('a semana começa na segunda (horário de Brasília)', () => {
    expect(segundaDa(new Date('2026-12-20T02:00:00Z'))).toBe('2026-12-14') // sábado 19/12, 23h em Brasília
    expect(meiaNoite('2026-12-14').toISOString()).toBe('2026-12-14T03:00:00.000Z')
  })
  it('livre = dentro do horário, a partir de 1 hora depois de agora, sem trava e com vaga (até 3 pessoas por horário)', async () => {
    const { rep, m, conversa } = await montar()
    for (const n of ['Ana', 'Bruno', 'Carla']) await conversa('marina', '2026-12-14T14:00:00Z', n)
    await conversa('marina', '2026-12-14T15:00:00Z', 'Davi') // 1 de 3: continua livre
    await m.store.criarTravaRep({ representante_id: rep('marina').id, inicio: new Date('2026-12-14T17:00:00Z'), fim: new Date('2026-12-14T19:00:00Z'), criado_em: AGORA })
    const livres = livresDoRep(rep('marina'), '2026-12-14', '2026-12-14', await m.store.travasDoRep(rep('marina').id), m.store.conversas, new Date('2026-12-14T12:30:00Z'))
    expect(livres.map((x) => x.toISOString().slice(11, 16))).toEqual(['15:00', '16:00', '19:00'])
  })
})

describe('agenda pelo painel', () => {
  it('ver a semana: livres, conversa marcada com o nome, dia sem atendimento e travado', async () => {
    const { post, conversa } = await montar()
    await conversa('marina', '2026-12-14T18:00:00Z')
    await post('/representante/agenda/travar', { de: '2026-12-18' })
    const a = await post('/representante/agenda')
    expect(a.horarios).toEqual({ dias: [1, 2, 3, 4, 5], inicio: '09:00', fim: '17:00' })
    expect(a.semana.de).toBe('2026-12-14')
    const seg = a.semana.dias[0]
    expect(seg).toMatchObject({ dia: '2026-12-14', semana_dia: 'Seg', atende: true })
    expect(seg.itens.find((i: { hora: string }) => i.hora === '15h00')).toMatchObject({ tipo: 'marcada', nome: 'Juliana Reis' })
    expect(seg.itens.find((i: { hora: string }) => i.hora === '9h00').tipo).toBe('livre')
    expect(a.semana.dias[4]).toMatchObject({ semana_dia: 'Sex', dia_inteiro_travado: true })
    expect(a.semana.dias[5].atende).toBe(false)
    expect(a.proximas).toHaveLength(1)
    expect(a.proximas[0]).toMatchObject({ nome: 'Juliana Reis', semana_dia: 'Seg', hora: '15h00' })
  })
  it('"Meus horários": salva dias e horas; recusa sem dia e fim antes do começo', async () => {
    const { post } = await montar()
    expect((await post('/representante/agenda/horarios', { dias: [2, 4, 4], inicio: '13:00', fim: '18:00' })).horarios).toEqual({ dias: [2, 4], inicio: '13:00', fim: '18:00' })
    expect((await post('/representante/agenda')).semana.dias[0].atende).toBe(false)
    expect((await post('/representante/agenda/horarios', { dias: [], inicio: '09:00', fim: '17:00' })).erro).toBe('dias_obrigatorios')
    expect((await post('/representante/agenda/horarios', { dias: [1], inicio: '10:00', fim: '10:30' })).erro).toBe('hora_invalida')
  })
  // Luiz, 13/12/2026: intervalos que quebram o dia (almoço, treino). Valem em todos os dias marcados.
  it('intervalos do dia: os horários que encostam no intervalo somem da agenda e do site', async () => {
    const { post } = await montar()
    const h = (await post('/representante/agenda/horarios', { dias: [1, 2, 3, 4, 5], inicio: '09:00', fim: '18:00', pausas: [{ das: '12:00', ate: '13:30' }, { das: '07:00', ate: '08:00' }] })).horarios
    expect(h.pausas).toEqual([{ das: '12:00', ate: '13:30' }])
    const ter = (await post('/representante/agenda')).semana.dias[1]
    const horas = ter.itens.map((i: { hora: string }) => i.hora)
    expect(horas).toEqual(['9h00', '10h00', '11h00', '14h00', '15h00', '16h00', '17h00'])
  })
  it('intervalo que termina antes de começar, ou mais de 4 intervalos: recusa', async () => {
    const { post } = await montar()
    expect((await post('/representante/agenda/horarios', { dias: [1], inicio: '09:00', fim: '17:00', pausas: [{ das: '13:00', ate: '12:00' }] })).erro).toBe('intervalo_invalido')
    const muitos = Array.from({ length: 5 }, (_, i) => ({ das: `1${i}:00`, ate: `1${i}:30` }))
    expect((await post('/representante/agenda/horarios', { dias: [1], inicio: '09:00', fim: '17:00', pausas: muitos })).erro).toBe('intervalo_invalido')
  })
  it('"Estou disponível agora" liga por 2 horas e some sozinho depois', async () => {
    const { post, passar } = await montar()
    expect((await post('/representante/agenda/disponivel', { ligado: true })).disponivel_ate).toBe('2026-12-14T13:00:00.000Z')
    passar(2 * 3600_000 + 1)
    expect((await post('/representante/agenda')).disponivel_ate).toBeNull()
  })
  it('travar um horário de um dia; horário travado não aparece livre; destravar volta', async () => {
    const { post } = await montar()
    const t = await post('/representante/agenda/travar', { de: '2026-12-16', das: '14:00', ate_hora: '16:00' })
    expect(t.trava).toMatchObject({ de: '2026-12-16', das: '14h00', ate_hora: '16h00' })
    const qua = (await post('/representante/agenda')).semana.dias[2]
    expect(qua.itens.filter((i: { tipo: string }) => i.tipo === 'travado').map((i: { hora: string }) => i.hora)).toEqual(['14h00', '15h00'])
    expect((await post('/representante/agenda/destravar', { id: t.trava.id })).ok).toBe(true)
    expect((await post('/representante/agenda')).semana.dias[2].itens.every((i: { tipo: string }) => i.tipo === 'livre')).toBe(true)
  })
  it('travar recusa: dia que já passou, horário em vários dias, período longo demais', async () => {
    const { post } = await montar()
    expect((await post('/representante/agenda/travar', { de: '2026-12-10' })).erro).toBe('data_invalida')
    expect((await post('/representante/agenda/travar', { de: '2026-12-16', ate: '2026-12-17', das: '09:00', ate_hora: '10:00' })).erro).toBe('data_invalida')
    expect((await post('/representante/agenda/travar', { de: '2026-12-16', ate: '2027-06-30' })).erro).toBe('data_invalida')
  })
  it('ninguém destrava, vê ou mexe na conversa de outro (404)', async () => {
    const { post, conversa } = await montar()
    const c = await conversa('marina', '2026-12-15T13:00:00Z')
    const t = await post('/representante/agenda/travar', { de: '2026-12-17' })
    expect((await post('/representante/agenda/destravar', { id: t.trava.id }, J.caio)).status).toBe(404)
    expect((await post('/representante/agenda/conversa', { id: c.id }, J.caio)).status).toBe(404)
    expect((await post('/representante/agenda/nao-consigo', { id: c.id }, J.caio)).status).toBe(404)
  })
})

describe('travar dias com conversa marcada', () => {
  it('sem decidir: mostra as conversas e não trava nada', async () => {
    const { post, conversa, m } = await montar()
    await conversa('marina', '2026-12-22T13:00:00Z', 'Renata Lopes')
    await conversa('marina', '2026-12-23T18:00:00Z', 'Diego Faria')
    const r = await post('/representante/agenda/travar', { de: '2026-12-21', ate: '2027-01-05' })
    expect(r.precisa_decidir).toBe(true)
    expect(r.conversas.map((c: { nome: string }) => c.nome)).toEqual(['Renata Lopes', 'Diego Faria'])
    expect(m.store.travasRep).toHaveLength(0)
  })
  it('"Manter essas duas": trava o resto e as duas continuam com ela', async () => {
    const { post, conversa, m, rep } = await montar()
    await conversa('marina', '2026-12-22T13:00:00Z', 'Renata Lopes')
    const r = await post('/representante/agenda/travar', { de: '2026-12-21', ate: '2027-01-05', conflitos: 'manter' })
    expect(r.mantidas).toBe(1)
    expect(m.store.conversas[0]).toMatchObject({ representante_id: rep('marina').id, situacao: 'marcada' })
  })
  it('"Passar para outro representante": vai para o próximo da vez no mesmo horário, sai do quadro dela, entra no dele, e o cliente é avisado', async () => {
    const { post, conversa, m, rep, avisos } = await montar()
    const c = await conversa('marina', '2026-12-22T13:00:00Z', 'Renata Lopes')
    const r = await post('/representante/agenda/travar', { de: '2026-12-21', ate: '2027-01-05', conflitos: 'passar' })
    expect(r.passadas).toEqual([{ id: c.id, para: 'Caio' }])
    const nova = m.store.conversas[0]
    expect(nova).toMatchObject({ representante_id: rep('caio').id, inicio: new Date('2026-12-22T13:00:00Z') })
    expect((await m.store.negociosDoRep(rep('marina').id))).toHaveLength(0)
    expect((await m.store.negociosDoRep(rep('caio').id))[0]).toMatchObject({ etapa: 'conversa_marcada', titulo: 'Conversa com Renata Lopes · loja de roupas' })
    expect(avisos).toEqual([{ tipo: 'passou', nome: 'Renata Lopes', para: 'Caio Figueiredo' }])
  })
})

describe('a conversa marcada', () => {
  it('entra sozinha no quadro, na coluna "Conversa marcada", com o contato do site', async () => {
    const { conversa, m, rep } = await montar()
    await conversa('marina', '2026-12-15T13:00:00Z')
    const [n] = await m.store.negociosDoRep(rep('marina').id)
    expect(n).toMatchObject({ etapa: 'conversa_marcada', titulo: 'Conversa com Juliana Reis · loja de roupas', prazo: '2026-12-15' })
    const [ct] = await m.store.contatosDoRep(rep('marina').id)
    expect(ct).toMatchObject({ nome: 'Juliana Reis', origem: 'site', telefone: '31900000000' })
  })
  it('abrir: resumo, contato e as mensagens prontas do WhatsApp com o link de venda dela', async () => {
    const { post, conversa } = await montar()
    const c = await conversa('marina', '2026-12-15T13:00:00Z')
    const v = await post('/representante/agenda/conversa', { id: c.id })
    expect(v.conversa).toMatchObject({ nome: 'Juliana Reis', semana_dia: 'Ter', hora: '10h00', resumo: { negocio: 'loja de roupas', quer: 'estoque' } })
    expect(v.link_venda).toBe('https://atlas-ia.app.br/r/marina')
    expect(v.mensagem_whatsapp).toContain('Oi, Juliana! Aqui é Marina')
    expect(v.mensagem_link).toContain('https://atlas-ia.app.br/r/marina')
  })
  it('"Não consigo atender": passa para o próximo da vez; sem ninguém livre, fica "sem representante" e o cliente é avisado', async () => {
    const { post, conversa, m, rep, avisos } = await montar()
    const c = await conversa('marina', '2026-12-15T13:00:00Z')
    expect((await post('/representante/agenda/nao-consigo', { id: c.id })).para).toBe('Caio')
    // Caio e Bia travados nesse dia: não há para quem passar.
    for (const k of ['caio', 'bia']) await m.store.criarTravaRep({ representante_id: rep(k).id, inicio: meiaNoite('2026-12-15'), fim: meiaNoite('2026-12-16'), criado_em: AGORA })
    const c2 = await conversa('marina', '2026-12-15T14:00:00Z', 'Paulo Mendes')
    expect((await post('/representante/agenda/nao-consigo', { id: c2.id })).para).toBeNull()
    expect(m.store.conversas.find((x) => x.id === c2.id)).toMatchObject({ representante_id: null, situacao: 'sem_representante' })
    expect(avisos.map((a) => a.tipo)).toEqual(['passou', 'sem_representante'])
  })
  it('"Trocar o horário": só para um horário livre dela; o prazo do cartão acompanha e o cliente é avisado', async () => {
    const { post, conversa, m, rep, avisos } = await montar()
    const c = await conversa('marina', '2026-12-15T13:00:00Z')
    for (const n of ['Paulo Mendes', 'Rita Lopes', 'Davi Melo']) await conversa('marina', '2026-12-16T13:00:00Z', n)
    expect((await post('/representante/agenda/trocar', { id: c.id, inicio: '2026-12-16T13:00:00.000Z' })).erro).toBe('horario_ocupado')
    expect((await post('/representante/agenda/trocar', { id: c.id, inicio: '2026-12-19T13:00:00.000Z' })).erro).toBe('horario_ocupado') // sábado
    const t = await post('/representante/agenda/trocar', { id: c.id, inicio: '2026-12-17T17:00:00.000Z' })
    expect(t.conversa).toMatchObject({ semana_dia: 'Qui', hora: '14h00' })
    expect((await m.store.negociosDoRep(rep('marina').id)).find((n) => n.id === c.negocio_id)!.prazo).toBe('2026-12-17')
    expect(avisos.at(-1)).toEqual({ tipo: 'trocou', nome: 'Juliana Reis', para: 'Marina Duarte' })
    const livres = await post('/representante/agenda/livres')
    expect(livres.livres[0]).toMatchObject({ dia: '2026-12-14', hora: '9h00' })
  })
})

describe('até 3 pessoas por horário, numa sala de vídeo (Luiz, 13/12/2026)', () => {
  it('a agenda mostra quantas pessoas estão no horário; a conversa mostra as outras do mesmo horário e a sala', async () => {
    const { post, conversa } = await montar()
    const c = await conversa('marina', '2026-12-14T18:00:00Z', 'Juliana Reis')
    await conversa('marina', '2026-12-14T18:00:00Z', 'Paulo Mendes')
    const item = (await post('/representante/agenda')).semana.dias[0].itens.find((i: { hora: string }) => i.hora === '15h00')
    expect(item).toMatchObject({ tipo: 'marcada', nome: 'Juliana Reis', pessoas: 2, vagas: 3 })
    const v = await post('/representante/agenda/conversa', { id: c.id })
    expect(v.no_mesmo_horario.map((x: { nome: string }) => x.nome)).toEqual(['Paulo Mendes'])
    expect(v.sala_video).toBe('https://meet.google.com/sala-marina')
    expect(v.mensagem_whatsapp).toContain('por vídeo: https://meet.google.com/sala-marina')
  })
  it('"Minha sala de vídeo": só link https; vazio apaga; sem sala, não entra na fila do site', async () => {
    const { post, admin, rep } = await montar()
    expect((await post('/representante/agenda/sala', { sala: 'meet.google.com/x' })).erro).toBe('sala_invalida')
    expect((await post('/representante/agenda/sala', { sala: 'javascript:alert(1)' })).erro).toBe('sala_invalida')
    expect((await post('/representante/agenda/sala', { sala: ' https://meet.google.com/abc-defg-hij ' })).sala_video).toBe('https://meet.google.com/abc-defg-hij')
    expect((await post('/representante/agenda')).sala_video).toBe('https://meet.google.com/abc-defg-hij')
    expect((await post('/representante/agenda/sala', { sala: '' })).sala_video).toBeNull()
    await admin.store.atualizarRepresentante(rep('caio').id, { sala_video: null })
    await admin.store.atualizarRepresentante(rep('bia').id, { sala_video: null })
    expect(await proximoDaVez(admin, new Date('2026-12-15T13:00:00Z'))).toBeNull()
  })
  it('a fila só pula quem está cheio: com 1 ou 2 pessoas no horário, ainda recebe', async () => {
    const { admin, conversa, m, rep } = await montar()
    const ini = new Date('2026-12-15T13:00:00Z')
    for (const k of ['caio', 'bia']) await m.store.atualizarRepresentante(rep(k).id, { situacao: 'suspenso' })
    await conversa('marina', ini.toISOString(), 'A')
    await conversa('marina', ini.toISOString(), 'B')
    expect((await proximoDaVez(admin, ini))!.codigo).toBe('marina')
    await conversa('marina', ini.toISOString(), 'C')
    expect(await proximoDaVez(admin, ini)).toBeNull()
  })
})

describe('a fila (próximo da vez)', () => {
  it('quem recebeu há mais tempo (ou nunca) vem primeiro; empate: quem entrou antes no programa; travado, suspenso ou convite pendente fica de fora', async () => {
    const { admin, rep, m } = await montar()
    const ini = new Date('2026-12-15T13:00:00Z')
    expect((await proximoDaVez(admin, ini))!.codigo).toBe('marina')
    await m.store.atualizarRepresentante(rep('marina').id, { ultima_conversa_em: AGORA })
    expect((await proximoDaVez(admin, ini))!.codigo).toBe('caio')
    await m.store.atualizarRepresentante(rep('caio').id, { situacao: 'suspenso' })
    await m.store.atualizarRepresentante(rep('bia').id, { convite_pendente: true })
    expect((await proximoDaVez(admin, ini))!.codigo).toBe('marina')
    await m.store.criarTravaRep({ representante_id: rep('marina').id, inicio: ini, fim: new Date(ini.getTime() + 3600_000), criado_em: AGORA })
    expect(await proximoDaVez(admin, ini)).toBeNull()
  })
})

describe('agenda em grade (Luiz, 13/12/2026: dia, semana e mês)', () => {
  it('pede um dia, a semana ou o mês (até 42 dias); o horário travado traz o id da trava', async () => {
    const { post } = await montar()
    const t = await post('/representante/agenda/travar', { de: '2026-12-16', das: '14:00', ate_hora: '15:00' })
    const dia = await post('/representante/agenda', { de: '2026-12-16', dias: 1 })
    expect(dia.semana).toMatchObject({ de: '2026-12-16', ate: '2026-12-16' })
    expect(dia.semana.dias[0].itens.find((i: { hora: string }) => i.hora === '14h00')).toMatchObject({ tipo: 'travado', trava_id: t.trava.id })
    expect(dia).toMatchObject({ hoje: '2026-12-14' })
    const mes = await post('/representante/agenda', { de: '2026-11-30', dias: 42 })
    expect(mes.semana.dias).toHaveLength(42)
    expect((await post('/representante/agenda', { de: '2026-12-01', dias: 90 })).semana.dias).toHaveLength(7)
  })
})

// Luiz, 13/12/2026 (12h48): tocar num horário da grade abre a gaveta: marcar uma reunião ou travar com um motivo.
describe('gaveta do horário: marcar reunião e travar com motivo', () => {
  it('trava com motivo: o motivo volta na agenda (na trava e no horário da grade)', async () => {
    const { post } = await montar()
    const r = await post('/representante/agenda/travar', { de: '2026-12-15', das: '12:00', ate_hora: '13:00', motivo: '  Almoço com a família  ' })
    expect(r.trava.motivo).toBe('Almoço com a família')
    const ag = await post('/representante/agenda', { de: '2026-12-15', dias: 1 })
    expect(ag.travas[0].motivo).toBe('Almoço com a família')
    expect(ag.semana.dias[0].itens.find((i: { hora: string }) => i.hora === '12h00')).toMatchObject({ tipo: 'travado', motivo: 'Almoço com a família' })
  })
  it('motivo é opcional e cortado em 60 letras', async () => {
    const { post } = await montar()
    expect((await post('/representante/agenda/travar', { de: '2026-12-15', das: '10:00', ate_hora: '11:00' })).trava.motivo).toBeNull()
    expect((await post('/representante/agenda/travar', { de: '2026-12-15', das: '11:00', ate_hora: '12:00', motivo: 'x'.repeat(80) })).trava.motivo).toHaveLength(60)
  })
  it('marca reunião com alguém da carteira: vira conversa marcada dele e o negócio aberto anda para "Conversa marcada"', async () => {
    const { post, m, rep } = await montar()
    const c = await post('/representante/crm/contato/salvar', { nome: 'Paulo Souza', telefone: '31988887777' })
    const n = await post('/representante/crm/negocio/salvar', { titulo: 'Loja do Paulo', contato_id: c.contato.id, etapa: 'proposta', valor: 297 })
    const r = await post('/representante/agenda/marcar', { inicio: '2026-12-15T13:00:00.000Z', contato_id: c.contato.id })
    expect(r.status).toBe(200)
    expect(r.conversa).toMatchObject({ nome: 'Paulo Souza', hora: '10h00', dia: '2026-12-15' })
    expect(r.mensagem_whatsapp).toContain('Oi, Paulo!')
    expect(r.mensagem_whatsapp).toContain('https://meet.google.com/sala-marina')
    const conv = m.store.conversas.find((x) => x.id === r.conversa.id)!
    expect(conv).toMatchObject({ representante_id: rep('marina').id, situacao: 'marcada', contato_id: c.contato.id, negocio_id: n.negocio.id })
    // Reunião marcada pelo próprio representante: ele avisa pelo WhatsApp; o Atlas não manda e-mail de lembrete.
    expect(conv.lembrete_1d_em).toBeTruthy()
    expect(conv.lembrete_1h_em).toBeTruthy()
    const neg = (await m.store.negociosDoRep(rep('marina').id)).find((x) => x.id === n.negocio.id)!
    expect(neg).toMatchObject({ etapa: 'conversa_marcada', prazo: '2026-12-15' })
    const ag = await post('/representante/agenda', { de: '2026-12-15', dias: 1 })
    expect(ag.semana.dias[0].itens.find((i: { hora: string }) => i.hora === '10h00')).toMatchObject({ tipo: 'marcada', nome: 'Paulo Souza' })
  })
  it('marca reunião com alguém novo: cria o contato e o cartão em "Conversa marcada"', async () => {
    const { post, m, rep } = await montar()
    const r = await post('/representante/agenda/marcar', { inicio: '2026-12-15T14:00:00.000Z', nome: 'Rita Gomes', whatsapp: '(31) 97777-6666' })
    expect(r.status).toBe(200)
    const contato = (await m.store.contatosDoRep(rep('marina').id)).find((x) => x.nome === 'Rita Gomes')!
    expect(contato.telefone).toBe('(31) 97777-6666')
    const neg = (await m.store.negociosDoRep(rep('marina').id)).find((x) => x.contato_id === contato.id)!
    expect(neg).toMatchObject({ etapa: 'conversa_marcada', titulo: 'Conversa com Rita Gomes' })
  })
  it('recusa: horário passado, travado, fora do horário dele, cheio, sem nome, contato de outro e parceria parada', async () => {
    const { post, m, rep, conversa } = await montar()
    expect((await post('/representante/agenda/marcar', { inicio: '2026-12-14T10:00:00.000Z', nome: 'Ana' })).erro).toBe('horario_invalido')
    expect((await post('/representante/agenda/marcar', { inicio: '2026-12-15T23:00:00.000Z', nome: 'Ana' })).erro).toBe('horario_invalido')
    await post('/representante/agenda/travar', { de: '2026-12-15', das: '12:00', ate_hora: '13:00' })
    expect((await post('/representante/agenda/marcar', { inicio: '2026-12-15T15:00:00.000Z', nome: 'Ana' })).erro).toBe('horario_ocupado')
    for (const n of ['A1', 'A2', 'A3']) await conversa('marina', '2026-12-15T16:00:00.000Z', n)
    expect((await post('/representante/agenda/marcar', { inicio: '2026-12-15T16:00:00.000Z', nome: 'Ana' })).erro).toBe('horario_ocupado')
    expect((await post('/representante/agenda/marcar', { inicio: '2026-12-15T17:00:00.000Z', nome: ' ' })).erro).toBe('nome_obrigatorio')
    const deCaio = await post('/representante/crm/contato/salvar', { nome: 'Do Caio' }, J.caio)
    const r = await post('/representante/agenda/marcar', { inicio: '2026-12-15T17:00:00.000Z', contato_id: deCaio.contato.id })
    expect(r.status).toBe(404)
    Object.assign(rep('marina'), { situacao: 'pausado' })
    expect((await post('/representante/agenda/marcar', { inicio: '2026-12-15T17:00:00.000Z', nome: 'Ana' })).status).toBe(403)
    expect(m.store.conversas.filter((c) => c.nome === 'Ana')).toHaveLength(0)
  })
  it('marcar não é rota de consulta (o administrador vendo como o representante não marca)', async () => {
    const { ROTAS_CONSULTA } = await import('../functions/_shared/perfis.ts')
    expect(ROTAS_CONSULTA.has('/representante/agenda/marcar')).toBe(false)
  })
})

// Luiz, 19/12/2026 20h28: "pode completar tudo em inglês" — as mensagens prontas no idioma de quem vai recebê-las.
describe('mensagens prontas em inglês', () => {
  it('conversa marcada pelo site em inglês: a mensagem do WhatsApp e a do link saem em inglês, com o horário', async () => {
    const { post, conversa, m } = await montar()
    const c = await conversa('marina', '2026-12-15T13:00:00Z')
    m.store.conversas.find((x) => x.id === c.id)!.idioma = 'en'
    const v = await post('/representante/agenda/conversa', { id: c.id })
    expect(v.mensagem_whatsapp).toMatch(/^Hi, Juliana! This is Marina, from Atlas\. We agreed to talk on Tuesday at 10:00/)
    expect(v.mensagem_whatsapp).toContain('https://atlas-ia.app.br/r/marina')
    expect(v.mensagem_link).toMatch(/^Hi, Juliana! Here is my Atlas link/)
  })
  it('representante em inglês marca com alguém da carteira: a conversa fica em inglês e a mensagem também', async () => {
    const { post, m, rep } = await montar()
    Object.assign(m.store.representantes.find((x) => x.id === rep('marina').id)!, { idioma: 'en' })
    const c = await post('/representante/crm/contato/salvar', { nome: 'Paulo Souza', telefone: '31988887777' })
    const r = await post('/representante/agenda/marcar', { inicio: '2026-12-15T13:00:00.000Z', contato_id: c.contato.id })
    expect(r.mensagem_whatsapp).toMatch(/^Hi, Paulo! This is Marina, from Atlas\. We agreed to talk on Tuesday, 12\/15, at 10:00/)
    expect(m.store.conversas.find((x) => x.id === r.conversa.id)!.idioma).toBe('en')
  })
})
