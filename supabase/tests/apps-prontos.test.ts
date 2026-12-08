// @vitest-environment node
// Apps prontos dentro do Atlas (M82, Luiz 28/11/2026): R$ 590 / US$ 590 cada, comprados de dentro do Atlas;
// inclusos só no anual (Team 1, Master 2). O preço só aparece dentro do Atlas.
import { describe, expect, it } from 'vitest'
import { comprarAppPronto, entregarAppPronto, enviarArquivoPrateleira, iniciarEnvioPrateleira, pegarAppIncluso, publicarEnvioPrateleira, situacaoAppsProntos } from '../functions/_shared/apps-prontos.ts'
import { processarWebhook } from '../functions/_shared/pagamento/webhook.ts'
import { H1, H2, TOKEN } from './helpers.ts'
import { assinarStripe, CONTA, evento, montarPag } from './helpers-pagamento.ts'

const cred = (h = H1, t = TOKEN) => ({ email: 'ana@loja.com', computador_hash: h, token_dispositivo: t })
type M = ReturnType<typeof montarPag>
async function comPlano(plano: 'start' | 'team' | 'master', ciclo: 'mensal' | 'anual', extra: Record<string, unknown> = {}) {
  const m = montarPag()
  Object.assign(m.store.licencas[0], { tipo: 'paga', plano, ciclo, conta_gateway_id: CONTA, ...extra })
  await m.ativar()
  return m
}
async function enviar(m: M, ev: object) {
  const corpo = JSON.stringify(ev)
  return processarWebhook(m.deps, CONTA, corpo, await assinarStripe(corpo))
}
const sessaoApp = (extra: Record<string, unknown> = {}) => ({
  id: 'cs_app1', mode: 'payment', payment_status: 'paid', amount_total: 59000, currency: 'brl', payment_intent: 'pi_app1',
  metadata: { atlas_tipo: 'app_pronto', atlas_conta: CONTA, atlas_licenca: 'l1', atlas_segmento: 'barbearia' }, ...extra,
})

describe('situação dos apps prontos', () => {
  it('Team anual: valor R$ 590, 1 incluso, nenhum pego ainda', async () => {
    const m = await comPlano('team', 'anual')
    expect(await situacaoAppsProntos(m.deps, cred())).toEqual({ valor: 590, moeda: 'brl', inclusos: 1, inclusos_usados: 0, meus: [], disponiveis: ['barbearia', 'restaurante', 'mercearia', 'academia'] })
  })
  it('mensal não inclui app; licença em inglês vê em dólar', async () => {
    const m = await comPlano('master', 'mensal')
    await m.store.definirIdiomaLicenca('l1', 'en')
    const s = await situacaoAppsProntos(m.deps, cred())
    expect(s).toMatchObject({ inclusos: 0, moeda: 'usd', valor: 590 })
  })
  it('computador não ativado ou token errado: recusa', async () => {
    const m = await comPlano('team', 'anual')
    await expect(situacaoAppsProntos(m.deps, cred(H2))).rejects.toMatchObject({ codigo: 'negado' })
    await expect(situacaoAppsProntos(m.deps, cred(H1, 'outro'))).rejects.toMatchObject({ codigo: 'negado' })
  })
})

describe('pegar um app incluso no anual', () => {
  it('Team anual pega 1; o 2º é recusado com o caminho de comprar', async () => {
    const m = await comPlano('team', 'anual')
    await pegarAppIncluso(m.deps, { ...cred(), segmento: 'barbearia' })
    expect((await situacaoAppsProntos(m.deps, cred())).meus).toEqual([{ segmento: 'barbearia', origem: 'incluso' }])
    await expect(pegarAppIncluso(m.deps, { ...cred(), segmento: 'academia' })).rejects.toMatchObject({ codigo: 'sem_incluso' })
  })
  it('Master anual pega 2; o mesmo app não é pego duas vezes', async () => {
    const m = await comPlano('master', 'anual')
    await pegarAppIncluso(m.deps, { ...cred(), segmento: 'barbearia' })
    await expect(pegarAppIncluso(m.deps, { ...cred(), segmento: 'barbearia' })).rejects.toMatchObject({ codigo: 'ja_tem' })
    await pegarAppIncluso(m.deps, { ...cred(), segmento: 'restaurante' })
    expect((await situacaoAppsProntos(m.deps, cred())).inclusos_usados).toBe(2)
  })
  it('mensal, cortesia, assinatura parada ou segmento desconhecido: recusa', async () => {
    for (const [p, c, extra] of [['team', 'mensal', {}], ['master', 'anual', { tipo: 'cortesia', validade_em: new Date('2027-01-01') }], ['master', 'anual', { status: 'pausada' }]] as const) {
      const m = await comPlano(p, c, extra)
      await expect(pegarAppIncluso(m.deps, { ...cred(), segmento: 'barbearia' })).rejects.toThrow()
      expect(m.store.appsProntos).toHaveLength(0)
    }
    const m = await comPlano('master', 'anual')
    await expect(pegarAppIncluso(m.deps, { ...cred(), segmento: 'lotérica' })).rejects.toMatchObject({ codigo: 'segmento_invalido' })
  })
})

describe('comprar um app pronto', () => {
  it('abre o pagamento único de R$ 590 ligado à licença deste computador', async () => {
    const m = await comPlano('start', 'mensal')
    const r = await comprarAppPronto(m.deps, { ...cred(), conta_id: CONTA, segmento: 'mercearia' })
    expect(r.url).toMatch(/^https:\/\/checkout\.stripe\.com\//)
    const f = new URLSearchParams(m.chamadas[0].body)
    expect(f.get('mode')).toBe('payment')
    expect(f.get('line_items[0][price_data][unit_amount]')).toBe('59000')
    expect(f.get('line_items[0][price_data][currency]')).toBe('brl')
    expect(f.get('metadata[atlas_tipo]')).toBe('app_pronto')
    expect(f.get('metadata[atlas_licenca]')).toBe('l1')
    expect(f.get('metadata[atlas_segmento]')).toBe('mercearia')
  })
  it('licença em inglês paga US$ 590', async () => {
    const m = await comPlano('start', 'mensal')
    await m.store.definirIdiomaLicenca('l1', 'en')
    await comprarAppPronto(m.deps, { ...cred(), conta_id: CONTA, segmento: 'mercearia' })
    const f = new URLSearchParams(m.chamadas[0].body)
    expect(f.get('line_items[0][price_data][currency]')).toBe('usd')
    expect(f.get('line_items[0][price_data][unit_amount]')).toBe('59000')
  })
  it('já tem esse app, ou a assinatura parou: não abre pagamento', async () => {
    const m = await comPlano('team', 'anual')
    await pegarAppIncluso(m.deps, { ...cred(), segmento: 'barbearia' })
    await expect(comprarAppPronto(m.deps, { ...cred(), conta_id: CONTA, segmento: 'barbearia' })).rejects.toMatchObject({ codigo: 'ja_tem' })
    const p = await comPlano('team', 'anual', { status: 'pausada' })
    await expect(comprarAppPronto(p.deps, { ...cred(), conta_id: CONTA, segmento: 'barbearia' })).rejects.toMatchObject({ codigo: 'assinatura_parada' })
    expect(p.chamadas).toHaveLength(0)
  })
  it('webhook: pagou o valor cheio → o app é do cliente (uma vez só, mesmo com o evento repetido)', async () => {
    const m = await comPlano('start', 'mensal')
    await enviar(m, evento('checkout.session.completed', sessaoApp()))
    await enviar(m, evento('checkout.session.completed', sessaoApp()))
    expect(m.store.appsProntos.map((a) => [a.segmento, a.origem])).toEqual([['barbearia', 'compra']])
    expect(m.store.licencas).toHaveLength(1)
  })
  it('webhook: valor menor, moeda errada, outra conta, não pago ou licença desconhecida → não concede', async () => {
    for (const s of [sessaoApp({ amount_total: 58999 }), sessaoApp({ currency: 'usd' }), sessaoApp({ payment_status: 'unpaid' }),
      sessaoApp({ metadata: { atlas_tipo: 'app_pronto', atlas_conta: 'outra', atlas_licenca: 'l1', atlas_segmento: 'barbearia' } }),
      sessaoApp({ metadata: { atlas_tipo: 'app_pronto', atlas_conta: CONTA, atlas_licenca: 'nao-existe', atlas_segmento: 'barbearia' } })]) {
      const m = await comPlano('start', 'mensal')
      await enviar(m, evento('checkout.session.completed', s)).catch(() => {})
      expect(m.store.appsProntos).toHaveLength(0)
    }
  })
})

describe('entregar o app pronto (montar como obra)', () => {
  const modelo = [
    { caminho: 'src/App.tsx', conteudo: 'export default function App() { return null }\n' },
    { caminho: 'src/app.css', conteudo: 'body { margin: 0 }\n' },
    { caminho: 'index.html', conteudo: '<!doctype html><html></html>\n' },
    { caminho: 'package.json', conteudo: '{ "name": "barbearia" }\n' },
    { caminho: 'public/icone.png', conteudo: 'iVBORw0KGgo=', base64: true },
    { caminho: 'PLAN.md', conteudo: '# Plano\n- [x] Agenda\n' },
  ]
  const carregar = async (seg: string) => (seg === 'barbearia' ? modelo : [])

  it('só para quem tem o app; código, html, css e md levam o aviso de licença e a marca do cliente', async () => {
    const m = await comPlano('team', 'anual')
    await expect(entregarAppPronto(m.deps, carregar, { ...cred(), segmento: 'barbearia' })).rejects.toMatchObject({ codigo: 'nao_e_seu' })
    await pegarAppIncluso(m.deps, { ...cred(), segmento: 'barbearia' })
    const r = await entregarAppPronto(m.deps, carregar, { ...cred(), segmento: 'barbearia' })
    const por = (c: string) => r.arquivos.find((a) => a.caminho === c)!
    for (const c of ['src/App.tsx', 'src/app.css', 'index.html', 'PLAN.md']) expect(por(c).conteudo.split('\n').slice(0, 3).join('\n')).toContain('Lei 9.609/98')
    expect(por('src/App.tsx').conteudo).toContain(r.marca_dagua)
    expect(por('src/app.css').conteudo.startsWith('/*')).toBe(true)
    expect(por('package.json').conteudo).toBe(modelo[3].conteudo) // JSON fica como está (não aceita comentário)
    expect(por('public/icone.png')).toEqual({ caminho: 'public/icone.png', conteudo: 'iVBORw0KGgo=', base64: true })
  })
  // Luiz, 08/12/2026: assinar o anual, pegar os apps inclusos e desistir nos 7 dias levava o código e o dinheiro de volta.
  it('incluso só chega depois dos 7 dias para desistir; o comprado à parte chega na hora', async () => {
    const m0 = montarPag()
    const agora = m0.deps.agora()
    const m = await comPlano('master', 'anual', { comprada_em: new Date(agora.getTime() - 2 * 86400_000) })
    await pegarAppIncluso(m.deps, { ...cred(), segmento: 'barbearia' })
    const e = await entregarAppPronto(m.deps, carregar, { ...cred(), segmento: 'barbearia' }).catch((x) => x)
    expect(e).toMatchObject({ codigo: 'app_no_prazo', status: 409 })
    expect(e.message).toMatch(/7 dias/)
    await m.store.registrarAppPronto({ licenca_id: 'l1', segmento: 'restaurante', origem: 'compra', sessao_ref: 'cs_x' }, agora)
    const carregar2 = async () => modelo
    expect((await entregarAppPronto(m.deps, carregar2, { ...cred(), segmento: 'restaurante' })).segmento).toBe('restaurante')
    Object.assign(m.store.licencas[0], { comprada_em: new Date(agora.getTime() - 8 * 86400_000) })
    expect((await entregarAppPronto(m.deps, carregar, { ...cred(), segmento: 'barbearia' })).segmento).toBe('barbearia')
  })
  it('app ainda em preparo (sem arquivos no servidor): avisa sem quebrar', async () => {
    const m = await comPlano('team', 'anual')
    await pegarAppIncluso(m.deps, { ...cred(), segmento: 'academia' })
    await expect(entregarAppPronto(m.deps, carregar, { ...cred(), segmento: 'academia' })).rejects.toMatchObject({ codigo: 'app_em_preparo' })
  })
  it('caminho perigoso vindo do armazenamento: recusa a entrega inteira', async () => {
    const m = await comPlano('team', 'anual')
    await pegarAppIncluso(m.deps, { ...cred(), segmento: 'barbearia' })
    for (const caminho of ['../fora.ts', '/abs.ts', 'a\\b.ts', 'C:/x.ts', 'src/../../x.ts']) {
      await expect(entregarAppPronto(m.deps, async () => [{ caminho, conteudo: 'x' }], { ...cred(), segmento: 'barbearia' })).rejects.toMatchObject({ codigo: 'app_invalido' })
    }
  })
})

describe('pelo celular (login do Portal)', () => {
  it('o dono vê, pega o incluso e abre a compra; cada um só mexe nos seus', async () => {
    const { montarPortal, chamar, JWT_ANA, JWT_BETO, JWT_INTRUSO } = await import('./helpers-portal.ts')
    const m = montarPortal()
    Object.assign(m.store.licencas[0], { tipo: 'paga', plano: 'team', ciclo: 'anual', conta_gateway_id: CONTA })
    const ctx = m.ctx()
    const sit = await (await chamar(ctx, '/portal/apps-prontos', JWT_ANA)).json()
    expect(sit).toMatchObject({ valor: 590, inclusos: 1, meus: [] })
    expect((await chamar(ctx, '/portal/apps-prontos/pegar', JWT_ANA, { segmento: 'academia' })).status).toBe(200)
    expect(m.store.appsProntos.map((a) => [a.licenca_id, a.segmento])).toEqual([['l1', 'academia']])
    const r = await (await chamar(ctx, '/portal/apps-prontos/comprar', JWT_ANA, { segmento: 'barbearia', conta_id: CONTA })).json()
    expect(r.url).toMatch(/^https:\/\/checkout\.stripe\.com\//)
    expect(new URLSearchParams(m.chamadas.at(-1)!.body).get('metadata[atlas_licenca]')).toBe('l1')
    // Beto (mensal, sem incluso) não pega; quem não tem conta não vê nada.
    expect((await chamar(ctx, '/portal/apps-prontos/pegar', JWT_BETO, { segmento: 'academia' })).status).toBe(403)
    expect((await chamar(ctx, '/portal/apps-prontos', JWT_INTRUSO)).status).toBeGreaterThanOrEqual(400)
  })
})

describe('só vende o app que já está pronto no servidor', () => {
  it('app em preparo aparece como indisponível e não pode ser pego nem comprado', async () => {
    const m = await comPlano('team', 'anual')
    const deps = { ...m.deps, appsDisponiveis: async () => ['barbearia'] }
    expect((await situacaoAppsProntos(deps, cred())).disponiveis).toEqual(['barbearia'])
    await expect(pegarAppIncluso(deps, { ...cred(), segmento: 'academia' })).rejects.toMatchObject({ codigo: 'app_em_preparo' })
    await expect(comprarAppPronto(deps, { ...cred(), conta_id: CONTA, segmento: 'academia' })).rejects.toMatchObject({ codigo: 'app_em_preparo' })
    expect(m.chamadas).toHaveLength(0)
    await pegarAppIncluso(deps, { ...cred(), segmento: 'barbearia' })
  })
  it('sem a lista (teste e demonstração): os 4 contam como disponíveis', async () => {
    const m = await comPlano('team', 'anual')
    expect((await situacaoAppsProntos(m.deps, cred())).disponiveis).toEqual(['barbearia', 'restaurante', 'mercearia', 'academia'])
  })
})

describe('mandar uma obra para a prateleira (só o administrador do Atlas)', () => {
  function armazem() {
    const rascunho = new Map<string, Map<string, { conteudo: string; base64?: boolean }>>()
    const vivo = new Map<string, Map<string, { conteudo: string; base64?: boolean }>>()
    return {
      rascunho, vivo,
      async gravarRascunho(seg: string, caminho: string, a: { conteudo: string; base64?: boolean }) { if (!rascunho.has(seg)) rascunho.set(seg, new Map()); rascunho.get(seg)!.set(caminho, a) },
      async limparRascunho(seg: string) { rascunho.delete(seg) },
      async publicarRascunho(seg: string) { const r = rascunho.get(seg); if (!r || r.size === 0) return 0; vivo.set(seg, r); rascunho.delete(seg); return r.size },
    }
  }
  const credAdmin = { email: 'ana@loja.com', computador_hash: H1, token_dispositivo: TOKEN }

  it('o administrador começa, manda os arquivos e publica; o app fica disponível com os arquivos novos', async () => {
    const m = await comPlano('master', 'anual')
    const a = armazem()
    const d = { ...m.deps, emailsAdmin: ['ana@loja.com'], prateleira: a }
    await iniciarEnvioPrateleira(d, { ...credAdmin, segmento: 'barbearia' })
    await enviarArquivoPrateleira(d, { ...credAdmin, segmento: 'barbearia', caminho: 'src/App.tsx', conteudo: 'x', base64: false })
    await enviarArquivoPrateleira(d, { ...credAdmin, segmento: 'barbearia', caminho: 'public/i.png', conteudo: 'iVBO', base64: true })
    expect(a.vivo.size).toBe(0)
    expect((await situacaoAppsProntos(m.deps, credAdmin, ['ana@loja.com'])).admin).toBe(true)
    expect((await situacaoAppsProntos(m.deps, credAdmin, ['outro@x.com'])).admin).toBeUndefined()
    expect(await publicarEnvioPrateleira(d, { ...credAdmin, segmento: 'barbearia' })).toEqual({ segmento: 'barbearia', arquivos: 2 })
    expect([...a.vivo.get('barbearia')!.keys()]).toEqual(['src/App.tsx', 'public/i.png'])
  })
  it('quem não é administrador, caminho perigoso ou arquivo de agente/segredo: recusa', async () => {
    const m = await comPlano('master', 'anual')
    const a = armazem()
    await expect(iniciarEnvioPrateleira({ ...m.deps, emailsAdmin: ['luiz@atlas.com'], prateleira: a }, { ...credAdmin, segmento: 'barbearia' })).rejects.toMatchObject({ codigo: 'so_admin' })
    const d = { ...m.deps, emailsAdmin: ['ana@loja.com'], prateleira: a }
    for (const caminho of ['../x', 'CLAUDE.md', '.claude/a.md', '.env', '.env.local', '.vercel/project.json', '.atlas/no-ar.json', 'node_modules/a.js', '.git/HEAD']) {
      await expect(enviarArquivoPrateleira(d, { ...credAdmin, segmento: 'barbearia', caminho, conteudo: 'x', base64: false }), caminho).rejects.toMatchObject({ codigo: 'arquivo_recusado' })
    }
    await expect(publicarEnvioPrateleira(d, { ...credAdmin, segmento: 'barbearia' })).rejects.toMatchObject({ codigo: 'envio_vazio' })
  })
})
