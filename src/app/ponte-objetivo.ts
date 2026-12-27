// Porta do objetivo da obra (agente de sucesso, parte 1). Adaptador: app/adaptadores/objetivo.cjs.
export interface ObjetivoDaObra { texto: string; provadoEm: string | null; mudouDepois: boolean; falhouEm: string | null; publicadoEm: string | null }
export interface PonteObjetivo {
  ler(pasta: string): Promise<ObjetivoDaObra>
  gravar(pasta: string, texto: string): Promise<ObjetivoDaObra>
  provar(pasta: string, funcionou: boolean): Promise<ObjetivoDaObra>
}
export const SEM_OBJETIVO: ObjetivoDaObra = { texto: '', provadoEm: null, mudouDepois: false, falhouEm: null, publicadoEm: null }

export function criarObjetivoFixture(inicio: Partial<ObjetivoDaObra> = {}): PonteObjetivo {
  let o: ObjetivoDaObra = { ...SEM_OBJETIVO, ...inicio }
  return {
    async ler() { return o },
    async gravar(_p, texto) { o = { ...SEM_OBJETIVO, publicadoEm: o.publicadoEm, texto: texto.trim() }; return o },
    async provar(_p, sim) { const em = new Date().toISOString(); o = { ...o, provadoEm: sim ? em : null, falhouEm: sim ? null : em, mudouDepois: false }; return o },
  }
}
