// @vitest-environment node
// M81 (Luiz, 30/11/2026): trocar de plano por dentro do Atlas e desligar computadores no portal (Team e Master).
// Subir = na hora, cobra só a diferença. Descer = no fim do ciclo pago, sem devolução; o dono escolhe quais computadores desligam.
import { describe, expect, it } from 'vitest'
import { processarWebhook } from '../functions/_shared/pagamento/webhook.ts'
import { direcaoDaTroca } from '../functions/_shared/troca-plano.ts'
import { assinarStripe, CONTA, evento } from './helpers-pagamento.ts'
import { chamar, comDoisClientes, JWT_ANA, JWT_BETO } from './helpers-portal.ts'

const FIM = Math.floor(Date.parse('2026-12-18T12:00:00Z') / 1000)
const B = 'b'.repeat(64)

async function montar(plano: 'start' | 'team' | 'master' = 'start', ciclo: 'mensal' | 'anual' = 'mensal') {
  const m = await comDoisClientes()
  await m.store.definirPlanoLicenca('l1', plano, ciclo)
  const st = { agenda: null as string | null, recusar: false }
  m.responder.fn = (url, init) => {
    if (url.endsWith('/v1/subscriptions/sub_ana') && init.method === 'GET') {
      return { status: 200, corpo: { id: 'sub_ana', schedule: st.agenda, current_period_start: FIM - 30 * 86400, current_period_end: FIM, items: { data: [{ id: 'si_1', price: { id: 'price_hoje', product: 'prod_atlas', currency: 'brl' } }] } } }
    }
    if (url.endsWith('/v1/subscriptions/sub_ana') && init.method === 'POST') {
      return st.recusar ? { status: 402, corpo: { error: { code: 'card_declined' } } } : { status: 200, corpo: { id: 'sub_ana' } }
    }
    if (url.endsWith('/v1/invoices/create_preview')) return { status: 200, corpo: { amount_due: 10000 } }
    if (url.endsWith('/v1/subscription_schedules')) { st.agenda = 'sub_sched_1'; return { status: 200, corpo: { id: 'sub_sched_1', phases: [{ start_date: FIM - 30 * 86400 }] } } }
    if (url.endsWith('/release')) { st.agenda = null; return { status: 200, corpo: { id: 'sub_sched_1' } } }
    if (url.includes('/v1/subscription_schedules/')) return { status: 200, corpo: { id: 'sub_sched_1' } }
    return null
  }
  return { ...m, st }
}
const form = (m: { chamadas: Array<{ url: string; body?: string }> }, fim: string, metodo?: string) => {
  const c = [...m.chamadas].reverse().find((x) => x.url.endsWith(fim) && (!metodo || (x as { method?: string }).method === metodo))
  return new URLSearchParams(c?.body ?? '')
}
const conta = async (m: Awaited<ReturnType<typeof montar>>, jwt = JWT_ANA) => (await chamar(m.ctx(), '/portal/conta', jwt)).json()
async function ligarOutro(m: Awaited<ReturnType<typeof montar>>, hash = B) {
  await m.store.inserirAtivacao('l1', hash, new Date(m.deps.agora().getTime() + 1000), 'SEGREDO-outro')
  return m.store.ativacoes.find((a) => a.licenca_id === 'l1' && a.computador_hash === hash)!.id
}

describe('direção da troca', () => {
  it('o plano decide; no mesmo plano, anual é subir e mensal é descer', () => {
    expect(direcaoDaTroca({ plano: 'start', ciclo: 'mensal' }, { plano: 'team', ciclo: 'mensal' })).toBe('subir')
    expect(direcaoDaTroca({ plano: 'start', ciclo: 'anual' }, { plano: 'team', ciclo: 'mensal' })).toBe('subir')
    expect(direcaoDaTroca({ plano: 'master', ciclo: 'mensal' }, { plano: 'team', ciclo: 'anual' })).toBe('descer')
    expect(direcaoDaTroca({ plano: 'team', ciclo: 'mensal' }, { plano: 'team', ciclo: 'anual' })).toBe('subir')
    expect(direcaoDaTroca({ plano: 'team', ciclo: 'anual' }, { plano: 'team', ciclo: 'mensal' })).toBe('descer')
    expect(direcaoDaTroca({ plano: 'team', ciclo: 'anual' }, { plano: 'team', ciclo: 'anual' })).toBe('igual')
  })
})

describe('subir de plano: na hora, cobrando só a diferença', () => {
  it('prévia mostra quanto cobra agora', async () => {
    const m = await montar()
    const r = await (await chamar(m.ctx(), '/portal/plano/previa', JWT_ANA, { plano: 'team', ciclo: 'mensal' })).json()
    expect(r).toMatchObject({ direcao: 'subir', valor: 297, cobra_agora: 100 })
    expect(form(m, '/v1/invoices/create_preview').get('subscription_details[proration_behavior]')).toBe('always_invoice')
    expect((await m.store.planoDaLicenca('l1')).plano).toBe('start')
  })
  it('sem confirmar não cobra nada', async () => {
    const m = await montar()
    const r = await chamar(m.ctx(), '/portal/plano/trocar', JWT_ANA, { plano: 'team', ciclo: 'mensal' })
    expect(r.status).toBe(400)
    expect(m.chamadas.some((c) => c.url.endsWith('/v1/subscriptions/sub_ana') && (c as { method?: string }).method === 'POST')).toBe(false)
  })
  it('Start → Team: troca o preço da MESMA assinatura, cobra a diferença na hora e libera o 2º computador', async () => {
    const m = await montar()
    const r = await chamar(m.ctx(), '/portal/plano/trocar', JWT_ANA, { plano: 'team', ciclo: 'mensal', confirmar: true })
    expect(r.status).toBe(200)
    expect(await r.json()).toMatchObject({ ok: true, direcao: 'subir', plano: 'team' })
    const f = form(m, '/v1/subscriptions/sub_ana', 'POST')
    expect(f.get('items[0][id]')).toBe('si_1')
    expect(f.get('items[0][price_data][product]')).toBe('prod_atlas')
    expect(f.get('items[0][price_data][unit_amount]')).toBe('29700')
    expect(f.get('items[0][price_data][recurring][interval]')).toBe('month')
    expect(f.get('proration_behavior')).toBe('always_invoice')
    expect(f.get('payment_behavior')).toBe('error_if_incomplete')
    expect(f.get('metadata[atlas_plano]')).toBe('team')
    expect(m.chamadas.some((c) => c.url.endsWith('/v1/checkout/sessions'))).toBe(false)
    expect(await m.store.planoDaLicenca('l1')).toEqual({ plano: 'team', ciclo: 'mensal' })
    expect((await conta(m)).plano).toMatchObject({ plano: 'team', computadores: 2, pendente: null })
  })
  it('Team mensal → Team anual também é subir (12 meses com 20% de desconto)', async () => {
    const m = await montar('team')
    await chamar(m.ctx(), '/portal/plano/trocar', JWT_ANA, { plano: 'team', ciclo: 'anual', confirmar: true })
    const f = form(m, '/v1/subscriptions/sub_ana', 'POST')
    expect(f.get('items[0][price_data][unit_amount]')).toBe('285120')
    expect(f.get('items[0][price_data][recurring][interval]')).toBe('year')
    expect(await m.store.planoDaLicenca('l1')).toEqual({ plano: 'team', ciclo: 'anual' })
  })
  it('cartão recusado: nada muda e a mensagem leva a trocar a forma de pagamento', async () => {
    const m = await montar()
    m.st.recusar = true
    const r = await chamar(m.ctx(), '/portal/plano/trocar', JWT_ANA, { plano: 'master', ciclo: 'mensal', confirmar: true })
    expect(r.status).toBe(402)
    expect((await r.json()).erro).toBe('pagamento_recusado')
    expect((await m.store.planoDaLicenca('l1')).plano).toBe('start')
  })
  it('teste grátis, cortesia, atraso ou mensalidade cancelada não trocam por aqui', async () => {
    const m = await montar()
    Object.assign(m.store.licencas[0], { status: 'atrasada' })
    expect((await (await chamar(m.ctx(), '/portal/plano/trocar', JWT_ANA, { plano: 'team', ciclo: 'mensal', confirmar: true })).json()).erro).toBe('sem_troca')
    Object.assign(m.store.licencas[0], { status: 'ativa', tipo: 'cortesia' })
    expect((await (await chamar(m.ctx(), '/portal/plano/trocar', JWT_ANA, { plano: 'team', ciclo: 'mensal', confirmar: true })).json()).erro).toBe('sem_troca')
    expect((await conta(m)).plano.pode_trocar).toBe(false)
  })
})

describe('descer de plano: no fim do ciclo pago, sem devolução', () => {
  it('Team → Start com 2 computadores: o dono escolhe qual desliga; agenda a troca e mantém o Team até o dia', async () => {
    const m = await montar('team')
    const outro = await ligarOutro(m)
    const sem = await chamar(m.ctx(), '/portal/plano/trocar', JWT_ANA, { plano: 'start', ciclo: 'mensal', confirmar: true })
    expect(sem.status).toBe(400)
    expect(await sem.json()).toMatchObject({ erro: 'escolher_computadores', desligar_quantos: 1 })
    const previa = await (await chamar(m.ctx(), '/portal/plano/previa', JWT_ANA, { plano: 'start', ciclo: 'mensal' })).json()
    expect(previa).toMatchObject({ direcao: 'descer', desligar_quantos: 1, muda_em: '2026-12-18T12:00:00.000Z' })

    const r = await chamar(m.ctx(), '/portal/plano/trocar', JWT_ANA, { plano: 'start', ciclo: 'mensal', confirmar: true, desligar: [outro] })
    expect(r.status).toBe(200)
    expect(await r.json()).toMatchObject({ direcao: 'descer', muda_em: '2026-12-18T12:00:00.000Z' })
    expect(form(m, '/v1/subscription_schedules').get('from_subscription')).toBe('sub_ana')
    const f = form(m, '/v1/subscription_schedules/sub_sched_1')
    expect(f.get('phases[0][items][0][price]')).toBe('price_hoje')
    expect(f.get('phases[0][end_date]')).toBe(String(FIM))
    expect(f.get('phases[1][items][0][price_data][unit_amount]')).toBe('19700')
    expect(f.get('phases[1][metadata][atlas_plano]')).toBe('start')
    expect(f.get('end_behavior')).toBe('release')
    // nada de estorno nem cobrança agora; o plano de hoje segue até o dia
    expect(m.chamadas.some((c) => c.url.endsWith('/v1/refunds') || (c.url.endsWith('/v1/subscriptions/sub_ana') && (c as { method?: string }).method === 'POST'))).toBe(false)
    expect((await m.store.planoDaLicenca('l1')).plano).toBe('team')
    const c = await conta(m)
    expect(c.plano.pendente).toEqual({ plano: 'start', ciclo: 'mensal', em: '2026-12-18T12:00:00.000Z', desligar: 1 })
    expect(JSON.stringify(c)).not.toContain('sub_sched')
    expect(m.store.ativacoes.filter((a) => a.licenca_id === 'l1' && a.ativo)).toHaveLength(2)
  })

  it('no dia (webhook): aplica o Start e desliga o computador escolhido; o outro continua', async () => {
    const m = await montar('team')
    const outro = await ligarOutro(m)
    await chamar(m.ctx(), '/portal/plano/trocar', JWT_ANA, { plano: 'start', ciclo: 'mensal', confirmar: true, desligar: [outro] })
    const ev = evento('customer.subscription.updated', { id: 'sub_ana', metadata: { atlas_plano: 'start', atlas_ciclo: 'mensal' }, items: { data: [{ price: { unit_amount: 19700, recurring: { interval: 'month' } } }] } })
    const corpo = JSON.stringify(ev)
    await processarWebhook(m.deps, CONTA, corpo, await assinarStripe(corpo))
    expect(await m.store.planoDaLicenca('l1')).toEqual({ plano: 'start', ciclo: 'mensal' })
    expect(m.store.ativacoes.find((a) => a.id === outro)?.ativo).toBe(false)
    expect(m.store.ativacoes.filter((a) => a.licenca_id === 'l1' && a.ativo)).toHaveLength(1)
    expect(await m.store.trocaPlanoPendente('l1')).toBeNull()
  })

  it('webhook com preço menor que o do plano, ou sem a nossa marca, não muda nada', async () => {
    const m = await montar('master')
    for (const sub of [
      { id: 'sub_ana', metadata: { atlas_plano: 'master', atlas_ciclo: 'anual' }, items: { data: [{ price: { unit_amount: 100, recurring: { interval: 'year' } } }] } },
      { id: 'sub_ana', metadata: {}, items: { data: [{ price: { unit_amount: 19700, recurring: { interval: 'month' } } }] } },
    ]) {
      const corpo = JSON.stringify(evento('customer.subscription.updated', sub))
      await processarWebhook(m.deps, CONTA, corpo, await assinarStripe(corpo))
    }
    expect(await m.store.planoDaLicenca('l1')).toEqual({ plano: 'master', ciclo: 'mensal' })
  })

  it('"Manter o plano de hoje" desfaz a descida; subir com descida marcada solta a agenda antes', async () => {
    const m = await montar('team')
    await chamar(m.ctx(), '/portal/plano/trocar', JWT_ANA, { plano: 'team', ciclo: 'mensal', confirmar: true }) // igual: nada
    await chamar(m.ctx(), '/portal/plano/trocar', JWT_ANA, { plano: 'start', ciclo: 'mensal', confirmar: true })
    expect(await m.store.trocaPlanoPendente('l1')).not.toBeNull()
    await chamar(m.ctx(), '/portal/plano/desfazer', JWT_ANA)
    expect(m.chamadas.some((c) => c.url.endsWith('/v1/subscription_schedules/sub_sched_1/release'))).toBe(true)
    expect(await m.store.trocaPlanoPendente('l1')).toBeNull()

    await chamar(m.ctx(), '/portal/plano/trocar', JWT_ANA, { plano: 'start', ciclo: 'mensal', confirmar: true })
    const antes = m.chamadas.length
    await chamar(m.ctx(), '/portal/plano/trocar', JWT_ANA, { plano: 'master', ciclo: 'mensal', confirmar: true })
    const depois = m.chamadas.slice(antes).map((c) => c.url)
    const iRelease = depois.findIndex((u) => u.endsWith('/release'))
    const iTroca = depois.findIndex((u, i) => u.endsWith('/v1/subscriptions/sub_ana') && (m.chamadas[antes + i] as { method?: string }).method === 'POST')
    expect(iRelease).toBeGreaterThanOrEqual(0)
    expect(iTroca).toBeGreaterThan(iRelease)
    expect(await m.store.trocaPlanoPendente('l1')).toBeNull()
    expect((await m.store.planoDaLicenca('l1')).plano).toBe('master')
  })
})

describe('cancelar a mensalidade com descida marcada', () => {
  it('solta a agenda antes de cancelar (senão a agenda prenderia a assinatura)', async () => {
    const m = await montar('team')
    await chamar(m.ctx(), '/portal/plano/trocar', JWT_ANA, { plano: 'start', ciclo: 'mensal', confirmar: true })
    await chamar(m.ctx(), '/portal/mensalidade/cancelar', JWT_ANA, { confirmar: true })
    const urls = m.chamadas.map((c) => c.url)
    const iRel = urls.findIndex((u) => u.endsWith('/release'))
    const iCan = urls.findIndex((u, i) => u.endsWith('/v1/subscriptions/sub_ana') && (m.chamadas[i] as { method?: string }).method === 'POST')
    expect(iRel).toBeGreaterThanOrEqual(0)
    expect(iCan).toBeGreaterThan(iRel)
    expect(await m.store.trocaPlanoPendente('l1')).toBeNull()
  })
})

describe('computadores no portal (Team e Master)', () => {
  const pedirCodigo = async (m: Awaited<ReturnType<typeof montar>>) => {
    await m.store.limparEventos('emissao:ip:desconhecido')
    await m.store.limparEventos('emissao:cliente:c1:troca')
    m.avancar(2 * 60_000)
    return chamar(m.ctx(), '/portal/trocar/solicitar-codigo', JWT_ANA)
  }
  it('lista cada computador (sem o identificador da máquina) e desliga o escolhido, sem espera, quantas vezes precisar', async () => {
    const m = await montar('master')
    const outro = await ligarOutro(m)
    const c = await conta(m)
    expect(c.computadores.map((x: { id: string }) => x.id)).toHaveLength(2)
    expect(JSON.stringify(c)).not.toContain('a'.repeat(64))
    expect(c.troca.pode_agora).toBe(true)

    expect((await pedirCodigo(m)).status).toBe(200)
    const r = await chamar(m.ctx(), '/portal/trocar/desativar', JWT_ANA, { codigo: m.emails.at(-1), computador: outro })
    expect(r.status).toBe(200)
    expect(m.store.ativacoes.find((a) => a.id === outro)?.ativo).toBe(false)
    expect(m.boasVindas).toHaveLength(0) // desligar um de vários não troca o link de instalação

    // logo em seguida, o outro também (sem a espera de 7 dias do Start)
    const primeiro = c.computadores.find((x: { id: string }) => x.id !== outro).id
    expect((await pedirCodigo(m)).status).toBe(200)
    const r2 = await chamar(m.ctx(), '/portal/trocar/desativar', JWT_ANA, { codigo: m.emails.at(-1), computador: primeiro })
    expect(r2.status).toBe(200)
    expect(m.store.ativacoes.filter((a) => a.licenca_id === 'l1' && a.ativo)).toHaveLength(0)
  })
  it('com vários ligados, precisa dizer qual; e nunca desliga o computador de outro cliente', async () => {
    const m = await montar('team')
    await ligarOutro(m)
    await pedirCodigo(m)
    const sem = await chamar(m.ctx(), '/portal/trocar/desativar', JWT_ANA, { codigo: m.emails.at(-1) })
    expect((await sem.json()).erro).toBe('computador_invalido')
    const doBeto = m.store.ativacoes.find((a) => a.licenca_id === 'l2')!.id
    await pedirCodigo(m)
    const r = await chamar(m.ctx(), '/portal/trocar/desativar', JWT_ANA, { codigo: m.emails.at(-1), computador: doBeto })
    expect((await r.json()).erro).toBe('computador_invalido')
    expect(m.store.ativacoes.find((a) => a.id === doBeto)?.ativo).toBe(true)
    // Beto também não troca o plano da Ana: a rota só enxerga a licença do login
    await m.store.definirPlanoLicenca('l2', 'start', 'mensal')
    const antes = m.chamadas.length
    await chamar(m.ctx(), '/portal/plano/trocar', JWT_BETO, { plano: 'team', ciclo: 'mensal', confirmar: true })
    expect(m.chamadas.slice(antes).some((c) => c.url.includes('sub_ana'))).toBe(false)
    expect((await m.store.planoDaLicenca('l1')).plano).toBe('team')
  })
  it('Team com um computador desligado: "enviar o acesso de novo" funciona mesmo com o outro ligado', async () => {
    const m = await montar('team')
    const r = await chamar(m.ctx(), '/portal/reenviar-acesso', JWT_ANA)
    expect(r.status).toBe(200)
    expect(m.boasVindas).toHaveLength(1)
  })
})
