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
// Luiz (10/12/2026): "se é específico da obra FIO, tinha que ser explícito na tela". Guarda também QUAL obra pediu.
const CHAVE_OBRAS = 'atlas.contas.pedidas.obras'
export function obrasQuePediram(): Partial<Record<ContaPedida, string[]>> {
  try {
    const v = JSON.parse(localStorage.getItem(CHAVE_OBRAS) || '{}') as Record<string, unknown>
    const r: Partial<Record<ContaPedida, string[]>> = {}
    for (const c of PEDIDAS) { const l = v?.[c]; if (Array.isArray(l)) r[c] = [...new Set(l.filter((x): x is string => typeof x === 'string' && x.trim() !== '').map((x) => x.slice(0, 60)))].slice(0, 5) }
    return r
  } catch { return {} }
}
export function pedirContas(lista: readonly unknown[] | undefined, obra?: string): ContaPedida[] {
  const pedidas = (lista ?? []).filter(ehContaNova)
  const novas = [...new Set([...lerContasPedidas(), ...pedidas])]
  try {
    localStorage.setItem(CHAVE, JSON.stringify(novas))
    if (obra && obra.trim()) {
      const por = obrasQuePediram()
      for (const c of pedidas) por[c] = [...new Set([...(por[c] ?? []), obra.trim()])]
      localStorage.setItem(CHAVE_OBRAS, JSON.stringify(por))
    }
  } catch { /* sem armazenamento: o aviso só não fica lembrado */ }
  return novas
}
/** A conta foi ligada: some dos avisos. */
export function esquecerContas(ligadas: readonly ContaPedida[]): ContaPedida[] {
  const resto = lerContasPedidas().filter((c) => !ligadas.includes(c))
  try {
    localStorage.setItem(CHAVE, JSON.stringify(resto))
    const por = obrasQuePediram(); for (const c of ligadas) delete por[c]; localStorage.setItem(CHAVE_OBRAS, JSON.stringify(por))
  } catch { /* idem */ }
  return resto
}
