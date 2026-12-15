// Luiz (14/12/2026): as respostas das perguntas que mudam a construção viram "Decisões do dono" no relato da obra. A mesma regra
// no computador (Ideia.tsx) e no celular (PerguntasCelular.tsx): o briefing e a equipe de IA não perguntam de novo.
import { NOME_ASSUNTO, type Faltou, type IdAssunto } from './ponte-ideia'

export const MARCA_DECISOES = '## Decisões do dono (o cliente já respondeu; não pergunte de novo)'
const DECIDE = 'O cliente deixou o Atlas decidir: escolha o mais simples.'

export type Resposta = { decidiu: boolean; escolhas: number[]; texto: string }

export const juntarE = (l: string[]) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} e ${l[l.length - 1]}`)
export const recomendadaDe = (f: Faltou) => f.opcoes?.[f.recomendada ?? 0]?.titulo ?? ''

/** O que a pessoa respondeu: as escolhas e, depois, o "outro jeito" com as palavras dela. */
export function respostaDe(f: Faltou, r: Pick<Resposta, 'escolhas' | 'texto'>): string {
  const marcadas = juntarE(r.escolhas.map((k) => f.opcoes?.[k]?.titulo ?? '').filter(Boolean))
  return [marcadas, r.texto.trim()].filter(Boolean).join('. ')
}

export const respondida = (r: Resposta | undefined) => !!r && (r.decidiu || r.escolhas.length > 0 || !!r.texto.trim())

/** Uma linha do bloco; '' quando ainda não tem resposta. */
export function linhaDecisao(f: Faltou, r: Resposta): string {
  if (r.decidiu) return `- ${f.pergunta} ${recomendadaDe(f) ? `O cliente deixou o Atlas decidir. Recomendado: ${recomendadaDe(f)}.` : DECIDE}`
  const resp = respostaDe(f, r)
  return resp ? `- ${f.pergunta} ${resp}` : ''
}

export function blocoDecisoes(linhas: string[]): string {
  const l = linhas.filter(Boolean)
  return l.length ? [MARCA_DECISOES, ...l].join('\n') : ''
}

export const nomeDoAssunto = (f: Faltou) => NOME_ASSUNTO[f.assunto as IdAssunto] ?? 'Faltou decidir'
