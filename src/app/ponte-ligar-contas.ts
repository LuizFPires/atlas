// Porta entre a tela "Ligar as contas a este computador" (prototipo/caminho-novo/C1Contas) e o processo principal
// (app/adaptadores/contas-cli.cjs). A tela recebe só o código para mostrar e o estado; nunca endereço, nem chave de volta.
import type { Retangulo } from './ponte-navegador'

export type ContaLigavel = 'github' | 'supabase' | 'hosp'
export type EstadoLigacao = 'pendente' | 'esperando' | 'ligado' | 'erro'
/** `fly` (29/11/2026): o funcionário dos fundos, só nas obras com robô. Atlas antigo não manda: conta como não ligado. */
export type SituacaoContas = Record<ContaLigavel, { ligado: boolean; usuario: string | null }> & { fly?: { ligado: boolean; usuario: string | null }
  /** Pagamento da obra (30/11/2026), só no que o notebook manda ao celular. */
  pagamento?: { ligado: boolean; usuario: null; gateway: 'asaas' | 'stripe' | null; teste: boolean } }
/** Página do Fly.io aberta no site ao lado: pôr o cartão ou criar a chave. O endereço é fixo no processo principal. */
export type PaginaFly = 'cartao' | 'chave'
/** Pagamento da obra na conta do cliente (30/11/2026): Stripe ou Asaas. */
export type Gateway = 'asaas' | 'stripe'
export interface SituacaoPagamento { ligado: boolean; gateway: Gateway | null; teste: boolean }
/** ativacao 'pendente' (21/12/2026): chave de verdade, mas o gateway ainda não liberou cobranças nessa conta. */
export type ResultadoChavePagamento = { ok: true; gateway: Gateway; teste: boolean; ativacao?: 'pendente' } | { ok: false; motivo: 'formato' | 'recusada' | 'sem-internet' }
/** O gateway e o modo pela chave (igual ao processo principal, pagamento-obra.cjs); null = não é chave secreta deles. */
export function chavePagamentoDe(bruta: string): { gateway: Gateway; teste: boolean } | null {
  const c = bruta.trim()
  if (c.length > 400) return null
  let m = /^(sk|rk)_(test|live)_[A-Za-z0-9]{20,}$/.exec(c)
  if (m) return { gateway: 'stripe', teste: m[2] === 'test' }
  m = /^\$aact_(?:(prod|hmlg)_)?[A-Za-z0-9_=+/:.-]{20,}$/.exec(c)
  if (m) return { gateway: 'asaas', teste: m[1] === 'hmlg' }
  return null
}
/** Supabase (21/12/2026): ligar já cria a organização que falta; organizacaoCriada = criou agora; semOrganizacao = o Supabase
 *  não deixou criar e a pessoa faz esse passo no site. */
export type ResultadoChave = { ok: true; organizacaoCriada?: boolean; semOrganizacao?: boolean; /** Fly.io: a chave está certa, mas a conta ainda não tem cartão (21/12/2026). */ semCartao?: boolean } | { ok: false; motivo: 'formato' | 'recusada' | 'sem-internet' }

/** O passo a passo quando a conta do Supabase está sem organização e o Atlas não conseguiu criar uma. */
/** O que falta quando a conta do gateway ainda não foi aprovada para cobrar de verdade. */
export function passoAtivacaoPagamento(g: Gateway): string {
  return g === 'asaas'
    ? 'A chave está certa e ficou ligada, mas o Asaas ainda não aprovou a sua conta. Enquanto isso, as cobranças do seu sistema não funcionam. No site do Asaas, abra Minha conta, termine os dados da empresa, a conta bancária e os documentos que estiverem pendentes e espere a aprovação (o Asaas avisa por e-mail).'
    : 'A chave está certa e ficou ligada, mas o Stripe ainda não liberou cobranças na sua conta. Enquanto isso, as cobranças do seu sistema não funcionam. No site do Stripe, toque em Activate payments (Ativar pagamentos) e preencha os dados da empresa e da conta bancária.'
}

export const PASSO_ORGANIZACAO_SUPABASE = 'Falta 1 passo no Supabase: a sua conta ainda não tem uma organização, e o Supabase não me deixou criar. No site do Supabase, toque em New organization, escreva o nome da sua empresa, escolha o plano Free e toque em Create organization. Depois volte aqui e toque em Pronto de novo, com a mesma chave.'

export interface PonteLigarContas {
  situacao(): Promise<SituacaoContas>
  estado(conta: ContaLigavel): Promise<EstadoLigacao>
  /** GitHub e Vercel: começa o login; devolve o código que a pessoa cola no site (o site abre ao lado, pelo processo principal). */
  ligar(conta: 'github' | 'hosp', onde: Retangulo): Promise<{ codigo: string }>
  /** A página do código de novo, no site ao lado (caiu em outra página ou ficou em branco). Só no Atlas instalado. */
  abrirCodigo?(conta: 'github' | 'hosp', onde: Retangulo): Promise<void>
  /** Plano B: abre o site no navegador do computador. */
  siteFora(conta: ContaLigavel | 'fly' | Gateway): Promise<void>
  /** Supabase: abre a página de chaves ao lado. */
  abrirChaves(onde: Retangulo): Promise<void>
  /** Supabase: o Atlas testa a chave e guarda no cofre. */
  chaveSupabase(chave: string): Promise<ResultadoChave>
  /** Entrar no Supabase sem criar chave (03/12/2026): abre a página de entrada (no site ao lado, ou no navegador sem `onde`)... */
  supabaseEntrar?(onde?: Retangulo | null): Promise<void>
  /** ...e confere o código curto que o site mostrou. O Supabase cria a chave e o Atlas guarda sozinho. */
  /** Só o endereço de entrada (o celular é quem abre o site). */
  supabaseEndereco?(): Promise<string>
  /** O Atlas leu o código no site ao lado e ligou sozinho? (04/12/2026: o cliente só entra na conta.) */
  supabaseSozinho?(): Promise<{ ligado: boolean }>
  supabaseCodigo?(codigo: string): Promise<{ ok: true } | { ok: false; motivo: 'sem-pedido' | 'codigo' | 'sem-internet' | 'resposta' | 'recusada' | 'formato' }>
  cancelar(conta: ContaLigavel): Promise<void>
  /** Fly.io: abre a página do cartão ou a da chave ao lado. Sem o método: Atlas antigo (o Fly.io não aparece). */
  abrirFly?(pagina: PaginaFly, onde: Retangulo): Promise<void>
  /** Fly.io: o Atlas testa a chave no próprio Fly.io e guarda no cofre. */
  chaveFly?(chave: string): Promise<ResultadoChave>
  /** GitHub por chave (26/12/2026): a que a pessoa colou no celular; o Atlas confere no GitHub antes de entrar. */
  chaveGithub?(chave: string): Promise<{ ok: true; usuario?: string | null } | { ok: false; motivo: 'formato' | 'recusada' | 'permissoes' | 'sem-internet' }>
  /** Vercel por chave (Luiz, 11/12/2026 20h36): abre a página das chaves ao lado; sem o método: Atlas antigo (login com código). */
  abrirVercel?(onde: Retangulo): Promise<void>
  /** Vercel: o Atlas confere a chave na própria Vercel e guarda no cofre (serve ao computador e à nuvem do GitHub). */
  chaveVercel?(chave: string): Promise<ResultadoChave & { usuario?: string | null }>
  /** Pagamento: a chave do Stripe ou do Asaas (o Atlas confere no gateway e guarda no cofre). */
  chavePagamento?(chave: string): Promise<ResultadoChavePagamento>
  situacaoPagamento?(): Promise<SituacaoPagamento>
  /** Abre ao lado a página das chaves do gateway. */
  abrirPagamento?(gateway: Gateway, onde: Retangulo): Promise<void>
  /** Luiz (26/12/2026): o nome da conta do GitHub onde a obra está guardada (a tela diz qual é, sem deixar dúvida). */
  contaDaObra?(pasta: string): Promise<string | null>
  /** Depois de ligar: fecha os avisos "conta saiu" das contas que voltaram e a obra parada por elas continua sozinha. */
  aposLigar?(pasta: string): Promise<{ servicos: string[]; continuou: boolean }>
}

export interface LigarContasFixture extends PonteLigarContas {
  /** Simula a pessoa confirmando no site. */
  confirmar(conta: ContaLigavel): void
  falhar(conta: ContaLigavel): void
}

const vazia = (): SituacaoContas => ({ github: { ligado: false, usuario: null }, supabase: { ligado: false, usuario: null }, hosp: { ligado: false, usuario: null }, fly: { ligado: false, usuario: null } })
/** O formato da chave do GitHub (igual ao do processo principal, contas-cli.cjs). */
export const CHAVE_GITHUB = /^gh[po]_[A-Za-z0-9]{30,251}$/
/** O formato da chave da Vercel (igual ao do processo principal, contas-cli.cjs). */
export const chaveVercelValida = (c: string) => /^[A-Za-z0-9_-]{20,200}$/.test(c)
/** O formato da chave do Fly.io (igual ao do processo principal, contas-cli.cjs). */
export const chaveFlyValida = (c: string) => 'chave' in lerChaveFly(c)
export type ErroChaveFly = 'vazia' | 'pedaco' | 'outra-coisa'
/** A chave do Fly.io a partir do que foi colado (igual ao contas-cli.cjs): tira espaços e aspas, aceita colada duas vezes. */
export function lerChaveFly(bruto: string): { chave: string } | { erro: ErroChaveFly } {
  const t = String(bruto ?? '').replace(/[\s"'`\u200B-\u200F\u2060\uFEFF]+/g, '')
  if (!t) return { erro: 'vazia' }
  // Colada duas vezes: cada cópia começa com FlyV1; vale a última. Sem o "FlyV1", o Atlas põe.
  const partes = t.split(/FlyV1(?=f[mo]\d_)/)
  const i = partes[partes.length - 1].search(/f[mo]\d_/)
  if (i !== 0) return { erro: 'outra-coisa' }
  const miolo = partes[partes.length - 1]
  if (!/^[A-Za-z0-9_+/=,-]+$/.test(miolo) || miolo.length > 16_000) return { erro: 'outra-coisa' }
  if (miolo.length < 40) return { erro: 'pedaco' }
  return { chave: /^fo/.test(miolo) ? miolo : `FlyV1 ${miolo}` }
}
export function textoChaveFly(e: ErroChaveFly): string {
  if (e === 'vazia') return 'O campo está vazio. No site do Fly.io, clique no botão de copiar ao lado da chave e cole aqui.'
  if (e === 'pedaco') return 'Veio só um pedaço da chave. No site do Fly.io, clique no botão de copiar ao lado dela (sem selecionar com o mouse) e cole aqui.'
  return 'O que está no campo não é a chave do Fly.io: deve ser um texto que você copiou antes. No site do Fly.io, clique no botão de copiar ao lado da chave e cole aqui de novo.'
}

export function criarLigarContasFixture(ligadas: (ContaLigavel | 'fly' | Gateway)[] = [], opcoes: { /** O Atlas novo: entrar no site e digitar o código (o código de exemplo é ab12cd34). */ entrarSupabase?: boolean } = {}): LigarContasFixture & { readonly abertasFly: PaginaFly[]; readonly abertasVercel: number } {
  const est: Record<ContaLigavel, EstadoLigacao> = { github: 'pendente', supabase: 'pendente', hosp: 'pendente' }
  let fly = ligadas.includes('fly')
  for (const c of ligadas) if (c !== 'fly' && c !== 'asaas' && c !== 'stripe') est[c] = 'ligado'
  const abertasFly: PaginaFly[] = []
  let pag: SituacaoPagamento = { ligado: false, gateway: null, teste: false }
  for (const g of ['asaas', 'stripe'] as const) if ((ligadas as string[]).includes(g)) pag = { ligado: true, gateway: g, teste: false }
  let abertasVercel = 0
  return {
    get abertasVercel() { return abertasVercel },
    abertasFly,
    async situacaoPagamento() { return { ...pag } },
    async abrirPagamento() {},
    async chavePagamento(chave) {
      const k = chavePagamentoDe(chave)
      if (!k) return { ok: false, motivo: 'formato' }
      pag = { ligado: true, gateway: k.gateway, teste: k.teste }
      return { ok: true, ...k }
    },
    async situacao() {
      const s = vazia()
      for (const c of Object.keys(est) as ContaLigavel[]) if (est[c] === 'ligado') s[c] = { ligado: true, usuario: c === 'supabase' ? null : 'ze-barbearia' }
      s.fly = { ligado: fly, usuario: null }
      return s
    },
    async abrirFly(pagina) { abertasFly.push(pagina) },
    async abrirVercel() { abertasVercel++ },
    async chaveGithub(chave: string) {
      if (!CHAVE_GITHUB.test(chave.trim())) return { ok: false as const, motivo: 'formato' as const }
      est.github = 'ligado'
      return { ok: true as const, usuario: 'ze-barbearia' }
    },
    async chaveVercel(chave: string) {
      if (!chaveVercelValida(chave.trim())) return { ok: false, motivo: 'formato' }
      est.hosp = 'ligado'
      return { ok: true, usuario: 'ze-barbearia' }
    },
    async chaveFly(chave) {
      if (!chaveFlyValida(chave.trim())) return { ok: false, motivo: 'formato' }
      fly = true
      return { ok: true }
    },
    async estado(c) { return est[c] },
    async ligar(c) { est[c] = 'esperando'; return { codigo: c === 'github' ? '4F2A-9C1B' : 'WXKD-TPLM' } },
    async siteFora() {},
    async abrirChaves() {},
    ...(opcoes.entrarSupabase ? {
      async supabaseEntrar() {},
      async supabaseCodigo(codigo: string) {
        if (codigo.trim() !== 'ab12cd34') return { ok: false as const, motivo: 'codigo' as const }
        est.supabase = 'ligado'
        return { ok: true as const }
      },
    } : {}),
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
