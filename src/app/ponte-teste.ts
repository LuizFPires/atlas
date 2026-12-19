// Teste grátis novo (Luiz, 19/12/2026): a ponte do sisteminha que funciona no computador (app/adaptadores/degustacao.cjs).
export interface TelaDoTeste { id: string; nome: string; aparelho: 'celular' | 'computador'; funciona?: boolean }
export type EstadoTeste =
  | { fase: 'nada' }
  | { fase: 'construindo'; feitas: number; total: number }
  | { fase: 'pronto'; telas: TelaDoTeste[] }
  | { fase: 'erro'; erro: string; feitas?: number; total?: number }

export interface PonteTeste {
  estado(pasta: string): Promise<EstadoTeste>
  construir(pasta: string): Promise<EstadoTeste>
  /** Liga o servidor do teste: o endereço para o Atlas e o do celular no mesmo Wi-Fi (null sem rede). */
  abrir(pasta: string): Promise<{ local: string; rede: string | null }>
  fechar(): Promise<void>
  /** As telas que chegam com o plano (só os nomes). */
  comOPlano(pasta: string): Promise<{ id: string; nome: string; aparelho?: string }[]>
  /** Depois de assinar: desenha no protótipo as telas que tinham ficado para o plano. */
  completar(pasta: string): Promise<unknown>
}

export function criarTesteFixture(telas: TelaDoTeste[] = []): PonteTeste {
  let pronto = false
  return {
    estado: async () => (pronto ? { fase: 'pronto', telas } : { fase: 'nada' }),
    construir: async () => { pronto = true; return { fase: 'pronto', telas } },
    abrir: async () => ({ local: 'about:blank', rede: 'http://192.168.0.12:5000/abc/' }),
    fechar: async () => {},
    comOPlano: async () => [{ id: 'caixa', nome: 'Caixa' }, { id: 'relatorios', nome: 'Relatórios' }],
    completar: async () => null,
  }
}
