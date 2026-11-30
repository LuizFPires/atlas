// Porta entre a tela "Ligar as contas a este computador" (prototipo/caminho-novo/C1Contas) e o processo principal
// (app/adaptadores/contas-cli.cjs). A tela recebe só o código para mostrar e o estado; nunca endereço, nem chave de volta.
import type { Retangulo } from './ponte-navegador'

export type ContaLigavel = 'github' | 'supabase' | 'hosp'
export type EstadoLigacao = 'pendente' | 'esperando' | 'ligado' | 'erro'
/** `fly` (29/11/2026): o funcionário dos fundos, só nas obras com robô. Atlas antigo não manda: conta como não ligado. */
export type SituacaoContas = Record<ContaLigavel, { ligado: boolean; usuario: string | null }> & { fly?: { ligado: boolean; usuario: string | null } }
/** Página do Fly.io aberta no site ao lado: pôr o cartão ou criar a chave. O endereço é fixo no processo principal. */
export type PaginaFly = 'cartao' | 'chave'
export type ResultadoChave = { ok: true } | { ok: false; motivo: 'formato' | 'recusada' | 'sem-internet' }

export interface PonteLigarContas {
  situacao(): Promise<SituacaoContas>
  estado(conta: ContaLigavel): Promise<EstadoLigacao>
  /** GitHub e Vercel: começa o login; devolve o código que a pessoa cola no site (o site abre ao lado, pelo processo principal). */
  ligar(conta: 'github' | 'hosp', onde: Retangulo): Promise<{ codigo: string }>
  /** Plano B: abre o site no navegador do computador. */
  siteFora(conta: ContaLigavel | 'fly'): Promise<void>
  /** Supabase: abre a página de chaves ao lado. */
  abrirChaves(onde: Retangulo): Promise<void>
  /** Supabase: o Atlas testa a chave e guarda no cofre. */
  chaveSupabase(chave: string): Promise<ResultadoChave>
  cancelar(conta: ContaLigavel): Promise<void>
  /** Fly.io: abre a página do cartão ou a da chave ao lado. Sem o método: Atlas antigo (o Fly.io não aparece). */
  abrirFly?(pagina: PaginaFly, onde: Retangulo): Promise<void>
  /** Fly.io: o Atlas testa a chave no próprio Fly.io e guarda no cofre. */
  chaveFly?(chave: string): Promise<ResultadoChave>
  /** Depois de ligar: fecha os avisos "conta saiu" das contas que voltaram e a obra parada por elas continua sozinha. */
  aposLigar?(pasta: string): Promise<{ servicos: string[]; continuou: boolean }>
}

export interface LigarContasFixture extends PonteLigarContas {
  /** Simula a pessoa confirmando no site. */
  confirmar(conta: ContaLigavel): void
  falhar(conta: ContaLigavel): void
}

const vazia = (): SituacaoContas => ({ github: { ligado: false, usuario: null }, supabase: { ligado: false, usuario: null }, hosp: { ligado: false, usuario: null }, fly: { ligado: false, usuario: null } })
/** O formato da chave do Fly.io (igual ao do processo principal, contas-cli.cjs). */
export const chaveFlyValida = (c: string) => c.length <= 4000 && /^(FlyV1 )?(fm\d_|fo\d_)[A-Za-z0-9_+/=,-]{30,}$/.test(c)

export function criarLigarContasFixture(ligadas: (ContaLigavel | 'fly')[] = []): LigarContasFixture & { readonly abertasFly: PaginaFly[] } {
  const est: Record<ContaLigavel, EstadoLigacao> = { github: 'pendente', supabase: 'pendente', hosp: 'pendente' }
  let fly = ligadas.includes('fly')
  for (const c of ligadas) if (c !== 'fly') est[c] = 'ligado'
  const abertasFly: PaginaFly[] = []
  return {
    abertasFly,
    async situacao() {
      const s = vazia()
      for (const c of Object.keys(est) as ContaLigavel[]) if (est[c] === 'ligado') s[c] = { ligado: true, usuario: c === 'supabase' ? null : 'ze-barbearia' }
      s.fly = { ligado: fly, usuario: null }
      return s
    },
    async abrirFly(pagina) { abertasFly.push(pagina) },
    async chaveFly(chave) {
      if (!chaveFlyValida(chave.trim())) return { ok: false, motivo: 'formato' }
      fly = true
      return { ok: true }
    },
    async estado(c) { return est[c] },
    async ligar(c) { est[c] = 'esperando'; return { codigo: c === 'github' ? '4F2A-9C1B' : 'WXKD-TPLM' } },
    async siteFora() {},
    async abrirChaves() {},
    async chaveSupabase(chave) {
      if (!/^sbp_[a-z0-9]{40}$/i.test(chave.trim())) return { ok: false, motivo: 'formato' }
      est.supabase = 'ligado'
      return { ok: true }
    },
    async cancelar(c) { if (est[c] === 'esperando') est[c] = 'pendente' },
    confirmar(c) { est[c] = 'ligado' },
    falhar(c) { est[c] = 'erro' },
  }
}
