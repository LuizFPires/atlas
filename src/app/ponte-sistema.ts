// "Já tenho um sistema" (Luiz, 29/11/2026; protótipo aprovado: TrazerOrigem, TrazerOlhando, TrazerContas, TrazerPronto).
// Porta entre a tela e o processo principal (app/adaptadores/sistema-existente.cjs). A tela recebe só nomes e um token; o caminho
// da pasta escolhida fica no processo principal. O original nunca é mudado: o Atlas trabalha numa cópia em Atlas\Obras.

export interface RepoGithub { repo: string; nome: string; privado: boolean; atualizado: string | null; descricao: string }
export type OrigemSistema = { tipo: 'github'; repo: string } | { tipo: 'pasta'; token: string }
export interface InventarioSistema {
  arquivos: number
  stack: string[]
  banco: string | null
  hospedagem: string | null
  telas: number
  nomesTelas: string[]
  testes: number
  /** O que o Atlas ainda não cobre: avisa e deixa funcionando como está. */
  avisos: string[]
  /** Só as contas que o sistema usa (ids da trilha das contas e 'resend'). */
  contas: string[]
  /** Instruções do Claude Code que vieram no sistema e foram guardadas à parte (só depois de adotar). */
  guardados?: string[]
}

export interface PonteSistema {
  repos(): Promise<RepoGithub[]>
  escolherPasta(): Promise<{ token: string; nome: string } | null>
  trazer(origem: OrigemSistema): Promise<{ pasta: string; nome: string }>
  analisar(pasta: string): Promise<InventarioSistema>
  /** Deixa a obra no formato do Atlas (PLAN.md "como chegou", tudo marcado) sem mudar o sistema. */
  adotar(pasta: string, nome: string): Promise<InventarioSistema>
}

export const sistemaIndisponivel: PonteSistema = {
  repos: async () => { throw new Error('indisponivel') },
  escolherPasta: async () => { throw new Error('indisponivel') },
  trazer: async () => { throw new Error('indisponivel') },
  analisar: async () => { throw new Error('indisponivel') },
  adotar: async () => { throw new Error('indisponivel') },
}

export const INVENTARIO_EXEMPLO: InventarioSistema = {
  arquivos: 214, stack: ['React', 'Vite', 'TypeScript'], banco: 'Supabase', hospedagem: 'Vercel', telas: 14,
  nomesTelas: ['Agenda', 'Clientes', 'Financeiro', 'Entrar'], testes: 32,
  avisos: ['O sistema tem uma parte que roda num serviço chamado Fly.io (um robô ou servidor separado). Isso o Atlas ainda não publica: essa parte continua funcionando como está, e as mudanças nela ficam com quem fez.'],
  contas: ['github', 'supabase', 'hosp'],
}

export interface SistemaFixture extends PonteSistema { trazidos: OrigemSistema[]; adotados: string[] }
export function criarSistemaFixture({ repos, inventario = INVENTARIO_EXEMPLO }: { repos?: RepoGithub[]; inventario?: InventarioSistema } = {}): SistemaFixture {
  const trazidos: OrigemSistema[] = []
  const adotados: string[] = []
  return {
    trazidos, adotados,
    async repos() {
      return repos ?? [
        { repo: 'ze/agenda-barbearia-ze', nome: 'agenda-barbearia-ze', privado: true, atualizado: '2026-11-27T10:00:00Z', descricao: '' },
        { repo: 'ze/financeiro-loja', nome: 'financeiro-loja', privado: true, atualizado: '2026-11-08T10:00:00Z', descricao: '' },
        { repo: 'ze/site-institucional', nome: 'site-institucional', privado: false, atualizado: '2026-09-29T10:00:00Z', descricao: '' },
      ]
    },
    async escolherPasta() { return { token: 'tok', nome: 'agenda-local' } },
    async trazer(o) { trazidos.push(o); const n = o.tipo === 'github' ? o.repo.split('/')[1] : 'agenda-local'; return { pasta: n, nome: 'Agenda barbearia ze' } },
    async analisar() { return inventario },
    async adotar(pasta) { adotados.push(pasta); return { ...inventario, guardados: [] } },
  }
}

/** "há 2 dias", "há 3 semanas", "há 2 meses". */
export function haQuanto(iso: string | null, agora = new Date()): string {
  if (!iso) return ''
  const d = Date.parse(iso)
  if (Number.isNaN(d)) return ''
  const dias = Math.max(0, Math.floor((agora.getTime() - d) / 86_400_000))
  if (dias === 0) return 'hoje'
  if (dias === 1) return 'ontem'
  if (dias < 14) return `há ${dias} dias`
  if (dias < 60) return `há ${Math.floor(dias / 7)} semanas`
  if (dias < 730) return `há ${Math.floor(dias / 30)} meses`
  return `há ${Math.floor(dias / 365)} anos`
}
