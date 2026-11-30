// Contas novas que uma obra pediu (Luiz, 29/11/2026: "a conta nova aparece quando a obra ou a mudança precisa"). Guardado só
// neste computador (nome da conta, nunca chave), para o celular e o painel mostrarem "falta ligar o Fly.io" até ligar.
export type ContaNova = 'fly'
export const CONTAS_NOVAS: readonly ContaNova[] = ['fly']
export const NOME_CONTA_NOVA: Record<ContaNova, string> = { fly: 'Fly.io' }
const CHAVE = 'atlas.contas.pedidas'

const ehContaNova = (x: unknown): x is ContaNova => CONTAS_NOVAS.includes(x as ContaNova)

export function lerContasPedidas(): ContaNova[] {
  try {
    const v = JSON.parse(localStorage.getItem(CHAVE) || '[]')
    return Array.isArray(v) ? [...new Set(v.filter(ehContaNova))] : []
  } catch { return [] }
}
export function pedirContas(lista: readonly unknown[] | undefined): ContaNova[] {
  const novas = [...new Set([...lerContasPedidas(), ...(lista ?? []).filter(ehContaNova)])]
  try { localStorage.setItem(CHAVE, JSON.stringify(novas)) } catch { /* sem armazenamento: o aviso só não fica lembrado */ }
  return novas
}
/** A conta foi ligada: some dos avisos. */
export function esquecerContas(ligadas: readonly ContaNova[]): ContaNova[] {
  const resto = lerContasPedidas().filter((c) => !ligadas.includes(c))
  try { localStorage.setItem(CHAVE, JSON.stringify(resto)) } catch { /* idem */ }
  return resto
}
