// Avisos no celular para os clientes do cliente (aprovado pelo Luiz em 29/11/2026, quadro AvisosUsar). O processo principal
// (app/adaptadores/avisos.cjs) lê e muda pelo Supabase do cliente; a tela diz só a obra e o aviso.

export interface TipoAviso { id: string; nome: string; quando: string; ligado: boolean }
export type ResumoAvisos =
  | { ativo: true; tipos: TipoAviso[]; aceitaram: number; pararam: number; iphone: number; hoje: number; falhas: number }
  | { ativo: false; motivo: 'sem-avisos' | 'nao-publicada' | 'sem-conta-supabase' }

export interface PonteAvisos {
  resumo(pasta: string): Promise<ResumoAvisos>
  ligar(pasta: string, id: string, sim: boolean): Promise<{ ok: true }>
  /** Manda um aviso de teste só para o celular do dono (que aceitou os avisos no sistema). */
  teste(pasta: string): Promise<{ enviados: number }>
}

export function criarAvisosFixture({ donoInscrito = true, ativo = true }: { donoInscrito?: boolean; ativo?: boolean } = {}): PonteAvisos & { readonly testes: number } {
  const tipos: TipoAviso[] = [
    { id: 'cancelado', nome: 'Aviso de horário cancelado', quando: 'Quando você ou o cliente cancela', ligado: false },
    { id: 'confirmacao', nome: 'Confirmação ao marcar', quando: 'Na hora em que o cliente marca', ligado: true },
    { id: 'lembrete', nome: 'Lembrete do horário', quando: 'Às 18h do dia anterior · só para quem aceitou', ligado: true },
  ]
  let testes = 0
  return {
    get testes() { return testes },
    async resumo() { return ativo ? { ativo: true, tipos: tipos.map((t) => ({ ...t })), aceitaram: 32, pararam: 4, iphone: 5, hoje: 9, falhas: 0 } : { ativo: false, motivo: 'sem-avisos' } },
    async ligar(_p, id, sim) { const t = tipos.find((x) => x.id === id); if (!t) throw new Error('aviso-invalido'); t.ligado = sim; return { ok: true } },
    async teste() { testes++; return { enviados: donoInscrito ? 1 : 0 } },
  }
}
