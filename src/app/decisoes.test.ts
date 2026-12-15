// Luiz (14/12/2026): a mesma regra de escrever as "Decisões do dono" no computador e no celular.
import { blocoDecisoes, linhaDecisao, MARCA_DECISOES, respostaDe } from './decisoes'
import type { Faltou } from './ponte-ideia'

const F: Faltou = { assunto: 'avisos', pergunta: 'Como o cliente fica sabendo?', porque: 'p', opcoes: [{ titulo: 'WhatsApp' }, { titulo: 'E-mail' }, { titulo: 'Aviso no celular' }], recomendada: 0, varias: true }
const ABERTA: Faltou = { pergunta: 'Qual é a regra?', porque: 'p' }

test('a resposta junta as escolhas e o "outro jeito"', () => {
  expect(respostaDe(F, { escolhas: [0, 2], texto: '' })).toBe('WhatsApp e Aviso no celular')
  expect(respostaDe(F, { escolhas: [1], texto: ' só de manhã ' })).toBe('E-mail. só de manhã')
  expect(respostaDe(ABERTA, { escolhas: [], texto: 'até 2 horas antes' })).toBe('até 2 horas antes')
})

test('a linha diz quem decidiu; sem resposta não vira linha', () => {
  expect(linhaDecisao(F, { decidiu: true, escolhas: [], texto: '' })).toBe('- Como o cliente fica sabendo? O cliente deixou o Atlas decidir. Recomendado: WhatsApp.')
  expect(linhaDecisao(ABERTA, { decidiu: true, escolhas: [], texto: '' })).toBe('- Qual é a regra? O cliente deixou o Atlas decidir: escolha o mais simples.')
  expect(linhaDecisao(F, { decidiu: false, escolhas: [1], texto: '' })).toBe('- Como o cliente fica sabendo? E-mail')
  expect(linhaDecisao(F, { decidiu: false, escolhas: [], texto: ' ' })).toBe('')
})

test('o bloco vai com a marca; sem linhas, nada', () => {
  expect(blocoDecisoes(['- a', '', '- b'])).toBe(`${MARCA_DECISOES}\n- a\n- b`)
  expect(blocoDecisoes(['', ''])).toBe('')
})
