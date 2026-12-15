// Pix, boleto e cartão (Asaas, M158): os mesmos nomes e ajudas no site e na compra de dentro do app (15/12/2026).
import type { Ciclo } from './planos'

export type FormaPagamento = 'pix' | 'boleto' | 'cartao'
export const FORMAS: readonly FormaPagamento[] = ['pix', 'boleto', 'cartao']
export const NOME_FORMA = { pix: 'Pix', boleto: 'Boleto', cartao: 'Cartão de crédito' } as const
export const NO_FORMA = { pix: 'no Pix', boleto: 'no boleto', cartao: 'no cartão' } as const
export const AJUDA_FORMA = {
  pix: (c: Ciclo) => (c === 'anual' ? 'À vista, na hora' : 'Todo mês, na hora'),
  boleto: () => 'Libera em até 3 dias úteis',
  cartao: (c: Ciclo) => (c === 'anual' ? 'Em até 10x' : 'Todo mês, sozinho'),
}
