// Luiz, 13/12/2026 (14h22): modelos de mensagem do representante (ideia 3 das referências de CRM).
import { describe, expect, it } from 'vitest'
import { MODELOS_PRONTOS, preencherModelo } from './representante-modelos'

describe('modelos de mensagem', () => {
  it('troca os campos pelo nome, empresa, o nome dele e o link dele', () => {
    const t = preencherModelo('Oi, {primeiro_nome}! Aqui é {meu_nome}. {nome} da {empresa}: {meu_link}', { nome: 'Ana Prado', empresa: 'Padaria Sol', meuNome: 'Marina Duarte', meuLink: 'https://atlas-ia.app.br/r/marina' })
    expect(t).toBe('Oi, Ana! Aqui é Marina. Ana Prado da Padaria Sol: https://atlas-ia.app.br/r/marina')
  })
  it('sem empresa, "{empresa}" some sem deixar sobra', () => {
    expect(preencherModelo('Oi, {primeiro_nome} ({empresa})!', { nome: 'Ana', empresa: null, meuNome: 'M', meuLink: 'l' })).toBe('Oi, Ana!')
  })
  it('os modelos prontos cobrem boas-vindas, cobrança gentil, "como está indo?" e depois da conversa', () => {
    expect(MODELOS_PRONTOS.map((m) => m.titulo)).toEqual(['Boas-vindas', 'Lembrar o pagamento', 'Como está indo?', 'Depois da conversa'])
    expect(MODELOS_PRONTOS.every((m) => m.texto.includes('{primeiro_nome}'))).toBe(true)
  })
})
