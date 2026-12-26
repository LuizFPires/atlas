// As mudanças prontas, do jeito que a pessoa entende (Luiz, 26/12/2026 08h33): cada uma aparece UMA vez, com uma situação simples e,
// quando não deu para testar, o motivo e o que fazer. O computador e o celular usam a mesma regra.
import type { ProvaMudanca } from './ponte-posobra'

export type SituacaoTeste = 'testada' | 'abriu' | 'testando' | 'falta' | 'erro' | 'nao-deu'
export const ROTULO_SITUACAO: Record<SituacaoTeste, string> = { testada: 'Testada', abriu: 'Abriu sem erro', testando: 'Testando…', falta: 'Falta testar', erro: 'Mostrou erro', 'nao-deu': 'Não deu para testar' }
interface Pronta { id: string; nome: string; titulo?: string; texto?: string; prova?: ProvaMudanca; tentouTestar?: boolean; motivoTeste?: string }

export function situacaoDoTeste(h: Pronta): SituacaoTeste {
  if (h.prova === 'vista') return 'testada'
  if (h.prova === 'conferindo') return 'testando'
  if (h.prova === 'abriu') return 'abriu'
  if (h.prova === 'com-erro') return 'erro'
  return h.tentouTestar ? 'nao-deu' : 'falta'
}
/** Por que não deu para testar, com o que fazer. */
const MOTIVO: Record<string, string> = {
  'sem-navegador': 'O Atlas não achou um navegador neste computador. Instale o Google Chrome e toque em “Testar de novo”.',
  'nao-montou': 'A versão de teste não montou. Toque em “Não ficou assim” e escreva: a versão de teste não monta. O Atlas conserta.',
  'nao-ligou': 'A versão de teste não abriu a tempo neste computador. Toque em “Testar de novo”.',
  'sem-comando': 'Este sistema não abre sozinho neste computador. Olhe você mesmo em “Olhar antes” e, se gostar, publique.',
  'sem-licenca': 'A licença do Atlas não está em dia. Renove em “Minha conta” e toque em “Testar de novo”.',
  'obra-na-nuvem': 'A obra está terminando um passo na nuvem do seu GitHub. Espere alguns minutos e toque em “Testar de novo”.',
}
export const motivoDoTeste = (h: Pronta) => MOTIVO[h.motivoTeste ?? ''] ?? 'O teste não terminou. Toque em “Testar de novo”.'

const PIOR: SituacaoTeste[] = ['erro', 'nao-deu', 'falta', 'testando', 'abriu', 'testada']
const chave = (h: Pronta) => (h.titulo || h.nome).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim()
export interface GrupoPronto<T> { id: string; itens: T[]; principal: T; situacao: SituacaoTeste }
/** Pedidos com o mesmo nome viram um só na lista (os dois continuam existindo; publicar leva os dois). */
export function juntarRepetidas<T extends Pronta>(prontas: readonly T[]): GrupoPronto<T>[] {
  const m = new Map<string, T[]>()
  for (const h of prontas) m.set(chave(h), [...(m.get(chave(h)) ?? []), h])
  return [...m.values()].map((itens) => {
    const s = itens.map(situacaoDoTeste)
    return { id: itens[0].id, itens, principal: itens[0], situacao: PIOR.find((x) => s.includes(x))! }
  })
}
