// @vitest-environment node
// M91 — Painel do representante (Luiz, 04 e 05/12/2026). Entra com e-mail e senha (o mesmo login do Atlas); o servidor decide
// quem é representante pelo e-mail. Ele vê só a carteira dele: clientes (inclusive os atrasados, com e-mail), faixa e recebimentos.
import { describe, expect, it } from 'vitest'
import { lerEmailsAdmin } from '../functions/_shared/admin.ts'
import { CONTA } from './helpers-pagamento.ts'
import { chamar, comDoisClientes, JWT_ANA } from './helpers-portal.ts'

const JWT_LUIZ = 'jwt-luiz'
const JWT_MARINA = 'jwt-marina'
const JWT_CAIO = 'jwt-caio'
const MARINA = { nome: 'Marina Duarte', cidade: 'Belo Horizonte', uf: 'MG', email: 'marina@exemplo.com.br', telefone: '(31) 90000-0000', codigo: 'marina' }

async function montar() {
  const m = await comDoisClientes()
  m.sessoes.set(JWT_LUIZ, { auth_user_id: 'auth-luiz', email: 'luiz@atlas.com' })
  m.sessoes.set(JWT_MARINA, { auth_user_id: 'auth-marina', email: 'marina@exemplo.com.br' })
  m.sessoes.set(JWT_CAIO, { auth_user_id: 'auth-caio', email: 'caio@exemplo.com.br' })
  const logins: string[] = []
  const falharLogin = { agora: false }
  const admin = { ...m.deps, emailsAdmin: lerEmailsAdmin('luiz@atlas.com'), criarLoginRepresentante: async (email: string) => { if (falharLogin.agora) throw new Error('auth fora'); logins.push(email) } }
  const bruto = (rota: string, corpo: object = {}, jwt: string | null = JWT_MARINA) => chamar(m.ctx({ admin }), rota, jwt, corpo)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const post = async (rota: string, corpo: object = {}, jwt: string | null = JWT_MARINA): Promise<any> => (await bruto(rota, corpo, jwt)).json()
  const criar = async (dados: object = MARINA) => (await post('/admin/representantes/criar', dados, JWT_LUIZ)).representante
  return { ...m, bruto, post, criar, logins, falharLogin }
}

describe('criar o representante manda o convite (07/12/2026): o login nasce no aceite do contrato', () => {
  it('criar não cria mais o login sem senha; o representante é criado mesmo se o e-mail do convite não sair', async () => {
    const m = await montar()
    const r = await m.post('/admin/representantes/criar', MARINA, JWT_LUIZ)
    expect(m.logins).toEqual([])
    expect(r.representante).toMatchObject({ codigo: 'marina', convite_pendente: true })
    expect(r.convite_enviado).toBe(false) // este teste não liga o envio de e-mail
    expect(m.store.representantes).toHaveLength(1)
  })
})

describe('preparar o login de novo (quando falhou na criação)', () => {
  it('o admin pede de novo e o login é criado; cliente do portal não pode pedir', async () => {
    const m = await montar()
    m.falharLogin.agora = true
    const rep = await m.criar()
    m.falharLogin.agora = false
    expect((await m.bruto('/admin/representantes/login', { id: rep.id }, JWT_ANA)).status).toBe(403)
    expect(await m.post('/admin/representantes/login', { id: rep.id }, JWT_LUIZ)).toMatchObject({ login_pronto: true })
    expect(m.logins).toEqual(['marina@exemplo.com.br'])
    m.falharLogin.agora = true
    expect(await m.post('/admin/representantes/login', { id: rep.id }, JWT_LUIZ)).toMatchObject({ login_pronto: false })
  })
})

describe('quem entra no painel do representante', () => {
  it('sem login 401; quem não é representante (cliente, ou mesmo o administrador) 403', async () => {
    const m = await montar()
    await m.criar()
    expect((await m.bruto('/representante/eu', {}, null)).status).toBe(401)
    for (const jwt of [JWT_ANA, JWT_LUIZ, JWT_CAIO]) {
      const r = await m.bruto('/representante/painel', {}, jwt)
      expect(r.status).toBe(403)
      expect((await r.json()).erro).toBe('nao_representante')
    }
  })
  it('o representante entra e recebe o próprio nome e situação', async () => {
    const m = await montar()
    await m.criar()
    expect(await m.post('/representante/eu')).toMatchObject({ nome: 'Marina Duarte', email: 'marina@exemplo.com.br', situacao: 'ativo' })
  })
  it('suspenso e desligado continuam entrando (para ver a carteira e o que têm a receber)', async () => {
    const m = await montar()
    await m.criar()
    Object.assign(m.store.representantes[0], { situacao: 'suspenso' })
    expect((await m.post('/representante/eu')).situacao).toBe('suspenso')
    Object.assign(m.store.representantes[0], { situacao: 'desligado', desligado_em: new Date('2026-11-01T12:00:00Z'), percentual_saida: 20 })
    expect((await m.post('/representante/eu')).situacao).toBe('desligado')
  })
})

describe('o que o representante vê', () => {
  async function comCarteira() {
    const m = await montar()
    const marina = await m.criar()
    const caio = await m.criar({ ...MARINA, nome: 'Caio Figueiredo', email: 'caio@exemplo.com.br', codigo: 'caio' })
    for (const r of m.store.representantes) Object.assign(r, { criado_em: new Date('2026-08-10T12:00:00Z') })
    Object.assign(m.store.clientes[0], { representante_id: marina.id, empresa: 'Loja da Ana', cidade: 'Contagem', uf: 'MG' })
    Object.assign(m.store.clientes[1], { representante_id: caio.id, empresa: 'Oficina do Beto' })
    Object.assign(m.store.licencas[0], { plano: 'team', ciclo: 'mensal' })
    const pagar = (ref: string, valor: number, quando: string, taxa?: number) => m.store.gravarPagamento({ licenca_id: 'l1', conta_gateway_id: CONTA, tipo: 'mensalidade', valor, status: 'pago', gateway_ref: ref, gateway_pi: `pi_${ref}`, pago_em: new Date(quando), taxa_gateway: taxa })
    await pagar('in_set', 1000, '2026-09-15T12:00:00Z', 40)
    await pagar('in_out', 80000, '2026-10-15T12:00:00Z', 3000)
    return { ...m, marina, caio }
  }
  it('início: carteira, faixa do mês, quanto recebe (sobre o líquido), link, código e quanto falta para a próxima faixa', async () => {
    const m = await comCarteira() // novembro: Ana pagou R$ 4.800 (sem taxa lida); outubro fechou em R$ 80.000 → 22,5%
    const r = await m.post('/representante/painel')
    expect(r.representante).toMatchObject({ nome: 'Marina Duarte', codigo: 'marina', link: 'https://atlas-ia.app.br/r/marina', situacao: 'ativo', clientes: 1, faturou_mes: 4800, liquido_mes: 4800, fechou_mes_anterior: 80000, faixa: 22.5, recebe_mes: 1080 })
    expect(r.representante.proxima).toEqual({ faixa: 22.5, falta: 70200 }) // com R$ 4.800 no mês, faltam R$ 70.200 para os R$ 75.000 (22,5% no mês que vem)
  })
  it('clientes: só os da carteira dele, com e-mail, cidade, plano, situação e quanto cada um rende', async () => {
    const m = await comCarteira()
    Object.assign(m.store.licencas[0], { status: 'atrasada' })
    const r = await m.post('/representante/painel')
    expect(r.clientes).toEqual([expect.objectContaining({ nome: 'Loja da Ana', email: 'ana@loja.com', cidade: 'Contagem', uf: 'MG', plano: 'team', ciclo: 'mensal', situacao: 'atrasada', pagou_mes: 4800, rende_mes: 1080 })])
    expect(JSON.stringify(r)).not.toContain('Oficina do Beto')
    expect(JSON.stringify(r)).not.toContain('beto@outra.com')
  })
  it('recebimentos: os últimos meses, do mais novo para o mais velho, cada um com a faixa que valia', async () => {
    const m = await comCarteira()
    const r = await m.post('/representante/painel')
    expect(r.recebimentos.slice(0, 3)).toEqual([
      { mes: '2026-11', faturou: 4800, liquido: 4800, faixa: 22.5, valor: 1080, fechado: false, pagantes: 1 },
      { mes: '2026-10', faturou: 80000, liquido: 77000, faixa: 20, valor: 15400, fechado: true, pagantes: 1 }, // setembro fechou em R$ 1.000 → 20%
      { mes: '2026-09', faturou: 1000, liquido: 960, faixa: 20, valor: 192, fechado: true, pagantes: 1 },
    ])
    expect(r.recebimentos).toHaveLength(4) // de agosto (mês em que entrou) até novembro
    expect(r.recebimentos[3]).toEqual({ mes: '2026-08', faturou: 0, liquido: 0, faixa: 20, valor: 0, fechado: true, pagantes: 0 })
  })
  it('na faixa mais alta não existe "próxima"', async () => {
    const m = await comCarteira()
    await m.store.gravarPagamento({ licenca_id: 'l1', conta_gateway_id: CONTA, tipo: 'mensalidade', valor: 400000, status: 'pago', gateway_ref: 'in_big', gateway_pi: 'pi_big', pago_em: new Date('2026-11-10T12:00:00Z') })
    expect((await m.post('/representante/painel')).representante.proxima).toBeNull()
  })
  it('um representante nunca recebe dados da carteira do outro', async () => {
    const m = await comCarteira()
    const r = await m.post('/representante/painel', {}, JWT_CAIO)
    expect(r.representante.nome).toBe('Caio Figueiredo')
    expect(r.clientes.map((c: { nome: string }) => c.nome)).toEqual(['Oficina do Beto'])
    expect(JSON.stringify(r)).not.toContain('Loja da Ana')
  })

  // Carteira (Luiz, 13/12/2026): acompanhar o cliente de perto — quanto ele usa o Atlas, há quanto tempo é cliente.
  const obra = (quando: string, ativa = false) => ({ obra_id: 'o1', nome: 'Agenda', segmento: null, etapa_atual_numero: 2, etapa_atual_rotulo: 'Telas', total_etapas: 6, percentual: 30, estado: 'construindo' as const, ativa_agora: ativa, ultima_noticia: 'x', ultima_noticia_em: new Date(quando) })
  it('carteira: uso do Atlas pelo último sinal das obras (muito ativo, ativo, pouco uso, parado)', async () => {
    const m = await comCarteira()
    const uso = async () => (await m.post('/representante/painel')).clientes[0]
    expect(await uso()).toMatchObject({ uso: 'parado', ultimo_uso: null, obras: 0 })
    const agora = m.deps.agora().getTime()
    for (const [horas, esperado] of [[2, 'muito_ativo'], [24 * 5, 'ativo'], [24 * 15, 'pouco_uso'], [24 * 40, 'parado']] as const) {
      await m.store.substituirStatusObras('l1', [obra(new Date(agora - horas * 3600_000).toISOString())])
      expect(await uso()).toMatchObject({ uso: esperado, obras: 1 })
    }
    expect((await uso()).ultimo_uso).toBe(new Date(agora - 40 * 24 * 3600_000).toISOString())
  })
  it('carteira: desde quando é cliente e as faixas do programa (para a projeção)', async () => {
    const m = await comCarteira()
    Object.assign(m.store.licencas[0], { comprada_em: new Date('2026-09-01T12:00:00Z') })
    const r = await m.post('/representante/painel')
    expect(r.clientes[0].desde).toBe('2026-09-01T12:00:00.000Z')
    expect(r.faixas.length).toBeGreaterThan(1)
    expect(r.faixas[0]).toEqual({ piso: 0, faixa: expect.any(Number) })
  })
  it('metas do representante: salva receita, clientes novos e reuniões do mês, e volta no painel', async () => {
    const m = await comCarteira()
    expect((await m.post('/representante/painel')).metas).toEqual({ receita: null, clientes: null, reunioes: null })
    expect(await m.post('/representante/metas', { receita: 1500, clientes: 4, reunioes: '' })).toMatchObject({ metas: { receita: 1500, clientes: 4, reunioes: null } })
    expect((await m.post('/representante/painel')).metas).toEqual({ receita: 1500, clientes: 4, reunioes: null })
    expect((await m.post('/representante/metas', { receita: -3 })).erro).toBe('meta_invalida')
  })

  // Luiz, 13/12/2026 (14h32): clientes fictícios marcados como teste, para ver 2 anos de recebimentos no painel dele.
  it('cliente de teste: aparece no painel do representante dele, mas fica fora dos números do administrador', async () => {
    const m = await comCarteira()
    Object.assign(m.store.clientes[0], { teste: true })
    Object.assign(m.store.licencas[0], { teste: true })
    for (const p of m.store.pagamentos) Object.assign(p, { teste: true })
    const r = await m.post('/representante/painel')
    expect(r.clientes.map((c: { nome: string }) => c.nome)).toEqual(['Loja da Ana'])
    expect(r.representante.faturou_mes).toBe(4800)
    expect((await m.store.listarClientes()).some((c) => c.teste)).toBe(false)
    expect((await m.store.listarLicencas()).some((l) => l.teste)).toBe(false)
    expect((await m.store.listarPagamentos()).some((p) => p.teste)).toBe(false)
    expect((await m.store.listarClientes({ comTeste: true })).some((c) => c.teste)).toBe(true)
    const adm = await m.post('/admin/representantes', {}, JWT_LUIZ)
    expect(adm.resumo.faturamento_carteiras).toBe(0)
  })
  it('recebimentos: até 24 meses (2 anos) desde que ele entrou', async () => {
    const m = await comCarteira()
    for (const r of m.store.representantes) Object.assign(r, { criado_em: new Date('2023-01-10T12:00:00Z') })
    expect((await m.post('/representante/painel')).recebimentos).toHaveLength(24)
  })
  // Luiz, 13/12/2026 (14h22): modelos de mensagem do representante (ideia 3 das referências de CRM).
  it('modelos de mensagem: salva a lista (título e texto), volta no painel e recusa o que passa do limite', async () => {
    const m = await comCarteira()
    expect((await m.post('/representante/painel')).modelos).toBeNull()
    const r = await m.post('/representante/modelos', { modelos: [{ titulo: '  Boas-vindas ', texto: 'Oi, {primeiro_nome}! Bem-vindo ao Atlas.' }, { id: 'abc', titulo: 'Cobrança', texto: 'Oi, {nome}' }] })
    expect(r.modelos).toHaveLength(2)
    expect(r.modelos[0]).toMatchObject({ titulo: 'Boas-vindas', texto: 'Oi, {primeiro_nome}! Bem-vindo ao Atlas.' })
    expect(r.modelos[0].id).toMatch(/^m-/)
    expect(r.modelos[1].id).toBe('abc')
    expect((await m.post('/representante/painel')).modelos).toEqual(r.modelos)
    expect((await m.post('/representante/modelos', { modelos: [{ titulo: '', texto: 'x' }] })).erro).toBe('modelo_invalido')
    expect((await m.post('/representante/modelos', { modelos: [{ titulo: 'a', texto: 'x'.repeat(1001) }] })).erro).toBe('modelo_invalido')
    expect((await m.post('/representante/modelos', { modelos: Array.from({ length: 21 }, (_, i) => ({ titulo: `t${i}`, texto: 'x' })) })).erro).toBe('modelo_invalido')
    expect((await m.post('/representante/modelos', { modelos: [] })).modelos).toEqual([])
  })

  // Luiz, 13/12/2026 (14h24): Análises — reuniões de cada mês, só as dele e sem as canceladas.
  it('análises: reuniões por mês (24 meses), só as dele e sem as canceladas', async () => {
    const m = await comCarteira()
    const conversa = (rep: string | null, inicio: string, situacao: 'marcada' | 'cancelada' = 'marcada') => m.store.criarConversa({ representante_id: rep, inicio: new Date(inicio), fim: new Date(new Date(inicio).getTime() + 3600_000), nome: 'Ju', email: 'ju@x.com', whatsapp: '31900000000', cidade: null, uf: null, resumo: null, situacao, contato_id: null, negocio_id: null, criado_em: new Date(inicio) })
    await conversa(m.marina.id, '2026-11-03T13:00:00Z'); await conversa(m.marina.id, '2026-11-20T13:00:00Z'); await conversa(m.marina.id, '2026-10-01T13:00:00Z')
    await conversa(m.marina.id, '2026-11-04T13:00:00Z', 'cancelada'); await conversa(m.caio.id, '2026-11-05T13:00:00Z'); await conversa(null, '2026-11-06T13:00:00Z')
    await conversa(m.marina.id, '2023-01-01T13:00:00Z') // velha demais
    const r = await m.post('/representante/analises')
    expect(r.reunioes).toEqual([{ mes: '2026-10', quantas: 1 }, { mes: '2026-11', quantas: 2 }])
    expect((await m.post('/representante/analises', {}, JWT_CAIO)).reunioes).toEqual([{ mes: '2026-11', quantas: 1 }])
    expect((await m.bruto('/representante/analises', {}, JWT_ANA)).status).toBe(403)
  })
})
