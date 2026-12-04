// @vitest-environment node
// Luiz (04/12/2026): o e-mail que confirma o cancelamento diz, por escrito, o que acontece com o que o cliente construiu.
import { describe, expect, it } from 'vitest'
import { montarCancelamento } from '../functions/_shared/emails.ts'

describe('e-mail de confirmação do cancelamento', () => {
  it('desistência nos 7 dias: dinheiro volta, o que construiu é dele e onde está, não publica antes do 8º dia, pode voltar', () => {
    const { assunto, texto, html } = montarCancelamento({ tipo: 'compra', nome: 'Ana', encerra_em: null })
    expect(assunto).toMatch(/compra.*cancelada/i)
    for (const re of [/Devolvemos tudo o que você pagou/, /Atlas › Obras/, /GitHub/, /8º dia/, /não vai para o ar|sem publicar/, /assinar de novo/, /de onde parou/]) { expect(texto).toMatch(re); expect(html.replace(/<[^>]+>/g, '')).toMatch(re) }
    expect(texto).not.toMatch(/motivo|por que você|atendente|ligue/i)
  })
  it('cancelamento da assinatura: até quando vale, o que está no ar continua, a área do dono fica só consulta em 30 dias, pode voltar', () => {
    const { assunto, texto } = montarCancelamento({ tipo: 'mensalidade', nome: 'Ana', encerra_em: new Date('2027-01-04T15:00:00Z') })
    expect(assunto).toMatch(/assinatura.*cancelada/i)
    for (const re of [/04\/01\/2027/, /Não vamos cobrar mais/, /Atlas › Obras/, /GitHub/, /continua no ar/, /30 dias/, /assinar de novo/, /de onde parou/]) expect(texto).toMatch(re)
  })
  it('em inglês para licença em inglês', () => {
    const { assunto, texto } = montarCancelamento({ tipo: 'mensalidade', nome: 'Ann', encerra_em: new Date('2027-01-04T15:00:00Z'), idioma: 'en' })
    expect(assunto).toMatch(/cancel/i)
    expect(texto).toMatch(/subscribe again/i)
    expect(texto).not.toMatch(/você|assinatura/)
  })
})

describe('e-mail da compra diz como cancelar (Luiz, 04/12/2026: "fácil tanto entrar quanto sair")', () => {
  it('em português e em inglês, no texto e no HTML', async () => {
    const { montarBoasVindas } = await import('../functions/_shared/emails.ts')
    const base = { nome: 'Ana', empresa: 'Loja', ramo: 'Roupas', expira_em: new Date('2026-12-06T12:00:00Z'), link_instalacao: 'https://atlas-ia.app.br/instalar?t=abc' }
    const pt = montarBoasVindas(base)
    for (const corpo of [pt.texto, pt.html.replace(/<[^>]+>/g, '')]) { expect(corpo).toMatch(/cancelar quando quiser, sem multa e sem fidelidade/); expect(corpo).toMatch(/atlas-ia\.app\.br\/conta/) }
    const en = montarBoasVindas({ ...base, idioma: 'en' })
    expect(en.texto).toMatch(/cancel anytime, with no fee/i)
  })
})
