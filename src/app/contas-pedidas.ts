// Contas novas que uma obra pediu (Luiz, 29/11/2026: "a conta nova aparece quando a obra ou a mudança precisa"). Guardado só
// neste computador (nome da conta, nunca chave), para o celular e o painel mostrarem "falta ligar o Fly.io" até ligar.
export type ContaNova = 'fly' | 'asaas' | 'stripe'
// 'pagamento' (30/11/2026): a obra cobra e a conta (Stripe ou Asaas, o dono escolhe) ainda não está ligada.
export type ContaPedida = ContaNova | 'pagamento'
export const CONTAS_NOVAS: readonly ContaNova[] = ['fly', 'asaas', 'stripe']
export const NOME_CONTA_NOVA: Record<ContaNova, string> = { fly: 'Fly.io', asaas: 'Asaas', stripe: 'Stripe' }
const CHAVE = 'atlas.contas.pedidas'

const PEDIDAS: readonly ContaPedida[] = ['fly', 'pagamento']
const ehContaNova = (x: unknown): x is ContaPedida => PEDIDAS.includes(x as ContaPedida)

export function lerContasPedidas(): ContaPedida[] {
  try {
    const v = JSON.parse(localStorage.getItem(CHAVE) || '[]')
    return Array.isArray(v) ? [...new Set(v.filter(ehContaNova))] : []
  } catch { return [] }
}
export function pedirContas(lista: readonly unknown[] | undefined): ContaPedida[] {
  const novas = [...new Set([...lerContasPedidas(), ...(lista ?? []).filter(ehContaNova)])]
  try { localStorage.setItem(CHAVE, JSON.stringify(novas)) } catch { /* sem armazenamento: o aviso só não fica lembrado */ }
  return novas
}
/** A conta foi ligada: some dos avisos. */
export function esquecerContas(ligadas: readonly ContaPedida[]): ContaPedida[] {
  const resto = lerContasPedidas().filter((c) => !ligadas.includes(c))
  try { localStorage.setItem(CHAVE, JSON.stringify(resto)) } catch { /* idem */ }
  return resto
}
