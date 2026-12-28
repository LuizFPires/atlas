// O andamento do "Colocar no ar" no formato do celular. Usado pelo notebook (celular-remoto.ts) e pela nuvem (noar-nuvem.cjs,
// empacotado no kit): as mesmas frases dos passos e dos erros nos dois lados (Luiz, 11/12/2026 20h08).
import { textoDaTrava } from './explicar-trava'
import { passosDaObra, type EstadoNoAr } from './ponte-no-ar'
import type { NoArCelular } from './celular-remoto'

export function noArParaCelular(est: EstadoNoAr, extra: { novidade?: boolean; sugestao?: string | null; aviso?: string | null } = {}): NoArCelular {
  return {
    fase: est.fase, nome: est.nome, endereco: est.endereco || (est.fase === 'noar' && est.nome && /^[a-z0-9-]{3,63}$/.test(est.nome) ? `https://${est.nome}.vercel.app` : null), novidade: extra.novidade ?? false, sugestao: extra.sugestao ?? est.nome, aviso: extra.aviso ?? null,
    passos: passosDaObra(est).map((q) => ({ titulo: q.titulo, estado: est.passos.find((x) => x.id === q.id)?.estado ?? 'falta' })),
    achados: est.achados.slice(0, 8).map((a) => a.slice(0, 300)),
    erro: est.erro ? textoDaTrava(est.erro.motivo, 'Colocar no ar').slice(0, 400) : null,
    ...(est.soNoComputador ? { soNoComputador: true } : {}),
    ...(est.acesso?.email ? { acesso: { email: String(est.acesso.email).slice(0, 200), senha: !!est.acesso.senha } } : {}),
  }
}
