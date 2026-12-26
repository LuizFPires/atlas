// As telas de uma mudança prontas para mostrar (carrossel do computador e visor do celular). Só foto PNG embutida ou desenho sem script.
import { type PreviaPosObra, imagemDaPrevia } from './ponte-posobra'
import { montarSrcDoc } from './ponte-prototipo'

export type Quadro = { img: string } | { doc: string } | null
export interface TelaParaVer { id: string; nome: string; aparelho: 'celular' | 'computador'; tipo: 'existe' | 'nova' | 'conversa' | 'desenho'; muda: string; tiradaEm: string; antes: Quadro; depois: Quadro; naoSaiu?: boolean }

/** Luiz (25/12/2026 17h01, FIO): tela com o antes igual ao depois não muda; não se mostra. */
const igual = (a: string | null, b: string) => a !== null && a.replace(/\s+/g, ' ').trim() === b.replace(/\s+/g, ' ').trim()
const imagem = (s: string | null): Quadro => { const i = imagemDaPrevia(s); return i ? { img: i } : null }
const desenho = (h: string | null): Quadro => { const d = h ? montarSrcDoc(h) : null; return d ? { doc: d } : null }
export function telasParaVer(p: PreviaPosObra | null | undefined): TelaParaVer[] {
  if (!p) return []
  if (p.real) return p.real.telas.map((t) => ({ id: t.id, nome: t.nome, aparelho: t.aparelho, tipo: t.tipo, muda: t.muda, tiradaEm: t.tiradaEm, antes: t.tipo === 'existe' ? imagem(t.antes) : null, depois: imagem(t.depois), ...(t.naoSaiu ? { naoSaiu: true } : {}) }))
  return p.telas.filter((t) => !igual(t.antes, t.depois)).map((t) => ({ id: t.id, nome: t.nome, aparelho: t.aparelho, tipo: t.antes === null ? 'nova' as const : 'desenho' as const, muda: '', tiradaEm: '', antes: desenho(t.antes), depois: desenho(t.depois) }))
}

/** "26/12 às 08h52" (Brasília). */
export function quandoTirada(iso: string): string {
  const d = new Date(iso)
  if (!iso || Number.isNaN(d.getTime())) return ''
  const f = (o: Intl.DateTimeFormatOptions) => d.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', ...o })
  return `${f({ day: '2-digit', month: '2-digit' })} às ${f({ hour: '2-digit', minute: '2-digit' }).replace(':', 'h')}`
}
