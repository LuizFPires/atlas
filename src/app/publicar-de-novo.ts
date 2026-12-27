// "Publicar agora" com o sistema já no ar OU com a última tentativa em erro: publica de verdade (Luiz, 26/12/2026 21h45: o clique só
// abria o erro velho). Devolve false quando não há o que começar daqui (publicando, ou primeira vez): quem chamou só abre a tela.
import type { EstadoNoAr } from './ponte-no-ar'

export interface AcoesPublicar { publicarAgora?: (nome: string, ids?: string[]) => Promise<unknown>; iniciar: (nome: string) => Promise<unknown> }

export async function publicarDeNovo(e: Pick<EstadoNoAr, 'fase' | 'nome'>, acoes: AcoesPublicar, ids?: string[]): Promise<boolean> {
  if (!e.nome || (e.fase !== 'noar' && e.fase !== 'erro')) return false
  if (!acoes.publicarAgora) { await acoes.iniciar(e.nome); return true }
  try { await acoes.publicarAgora(e.nome, ids) } catch (erro) {
    // Nunca foi ao ar: "Publicar agora" não vale ainda, a primeira vez é pelo Colocar no ar (que leva tudo).
    if (ids || e.fase !== 'erro' || !/sem-publicacao/.test(String((erro as Error)?.message))) throw erro
    await acoes.iniciar(e.nome)
  }
  return true
}
