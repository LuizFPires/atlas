// Revisão geral da obra (Luiz, 07/12/2026: protótipo aprovado com a revisão permanente, "pronto para todos").
// A ponte com o processo principal (app/adaptadores/revisao-geral.cjs) e a versão de demonstração para a tela e os testes.

export type ClasseAchado = 'consertar' | 'melhorar'
export interface AchadoRevisao { id: string; classe: ClasseAchado; quem: 'seguranca' | 'qa' | 'desempenho' | 'fiscal'; titulo: string; explica: string; onde?: string }
export interface ResultadoRevisao { em: string; commit: string | null; achados: AchadoRevisao[]; certo: string[] }
export interface EstadoRevisao {
  situacao: 'nunca' | 'revisando' | 'pronta' | 'em-dia'
  passos?: { nome: string; feito: boolean }[]
  pct?: number
  /** A obra estava trabalhando: a revisão espera a linha parar para começar. */
  naFila?: boolean
  ultima?: ResultadoRevisao
  /** Quantas mudanças a obra teve depois da última revisão (null = não deu para saber). */
  mudancasDesde: number | null
  conserto?: { pedido: string; em: string }
  /** Obra de antes das melhorias, nunca revisada e sem "Agora não": o convite aparece uma vez. */
  convite: boolean
}
export interface PonteRevisao {
  estado(pasta: string): Promise<EstadoRevisao>
  iniciar(pasta: string): Promise<{ id: string; nome: string; naFila?: boolean }>
  consertar(pasta: string, ids: string[] | 'todos'): Promise<{ id: string; nome: string; naFila?: boolean }>
  dispensar(pasta: string): Promise<boolean>
}

/** Quem conferiu cada achado, em palavras do dono. */
export const NOME_QUEM: Record<AchadoRevisao['quem'], string> = { seguranca: 'Segurança', qa: 'Qualidade', desempenho: 'Desempenho', fiscal: 'Telas' }

/** "há 12 dias", "hoje", "ontem" (para "Última: …"). */
export function haQuanto(iso: string, agora = new Date()): string {
  const dias = Math.floor((new Date(agora.toDateString()).getTime() - new Date(new Date(iso).toDateString()).getTime()) / 86_400_000)
  return dias <= 0 ? 'hoje' : dias === 1 ? 'ontem' : `há ${dias} dias`
}

/** A linha curta embaixo de "Revisão geral" (na coluna da obra e no celular). */
export function resumoRevisao(e: EstadoRevisao | null, agora = new Date()): string {
  if (!e) return 'Os especialistas conferem o sistema inteiro'
  if (e.situacao === 'revisando') return e.naFila ? 'Na fila: começa quando a obra terminar o que está fazendo' : `Conferindo agora · ${e.pct ?? 0}%`
  if (!e.ultima) return 'Nunca feita · os especialistas conferem o sistema inteiro'
  const quando = `Última: ${haQuanto(e.ultima.em, agora)}`
  if (e.situacao === 'em-dia') return `${quando} · em dia`
  return e.mudancasDesde == null ? quando : `${quando} · ${e.mudancasDesde === 1 ? '1 mudança' : `${e.mudancasDesde} mudanças`} depois`
}

export interface RevisaoFixture extends PonteRevisao { chamadas: string[]; atual: EstadoRevisao }
/** Demonstração: começa "nunca feita" (com o convite), vai a "revisando" e termina com 2 achados. */
export function criarRevisaoFixture(inicial?: Partial<EstadoRevisao>): RevisaoFixture {
  const f: RevisaoFixture = {
    chamadas: [],
    atual: { situacao: 'nunca', mudancasDesde: null, convite: true, ...inicial },
    async estado() { return f.atual },
    async iniciar(pasta) {
      f.chamadas.push(`iniciar:${pasta}`)
      f.atual = { situacao: 'revisando', convite: false, mudancasDesde: null, pct: 0, passos: ['Segurança', 'Qualidade', 'Desempenho', 'Telas', 'Guardar o resultado'].map((nome) => ({ nome, feito: false })) }
      return { id: 'p009', nome: 'Revisão geral' }
    },
    async consertar(pasta, ids) { f.chamadas.push(`consertar:${pasta}:${ids === 'todos' ? 'todos' : ids.join(',')}`); f.atual = { ...f.atual, conserto: { pedido: 'p010', em: new Date().toISOString() } }; return { id: 'p010', nome: 'Conserto da revisão' } },
    async dispensar(pasta) { f.chamadas.push(`dispensar:${pasta}`); f.atual = { ...f.atual, convite: false }; return true },
  }
  return f
}

/** Um resultado de exemplo (o mesmo do protótipo aprovado), para a demonstração e os testes. */
export const RESULTADO_EXEMPLO: ResultadoRevisao = {
  em: '2026-11-25T10:00:00.000Z', commit: 'a'.repeat(40),
  achados: [
    { id: 'r1', classe: 'consertar', quem: 'seguranca', titulo: 'Uma vendedora consegue ver as vendas de outra', explica: 'A regra do banco de "quem vê o quê" ficou aberta na tabela de vendas.' },
    { id: 'r2', classe: 'consertar', quem: 'seguranca', titulo: 'O formulário de entrar aceita tentativas sem limite', explica: 'Alguém pode testar milhares de senhas. Falta o limite de tentativas.' },
    { id: 'r3', classe: 'melhorar', quem: 'desempenho', titulo: 'A lista de produtos fica lenta com muitos itens', explica: 'Hoje ela busca tudo de uma vez. Com 2 mil produtos, demora.' },
  ],
  certo: ['Entrar e sair', 'Cadastro de produtos', 'Registrar venda'],
}

/** "3 pontos para acertar: 2 para consertar e 1 que vale melhorar." (ou "Nenhum ponto para acertar."). */
export function fraseDoResultado(r: ResultadoRevisao): string {
  const c = r.achados.filter((a) => a.classe === 'consertar').length
  const m = r.achados.length - c
  if (!r.achados.length) return 'Nenhum ponto para acertar. Os especialistas conferiram e está tudo certo.'
  const partes = [c ? `${c} para consertar` : '', m ? `${m} que ${m === 1 ? 'vale' : 'valem'} melhorar` : ''].filter(Boolean).join(' e ')
  return `${r.achados.length === 1 ? '1 ponto' : `${r.achados.length} pontos`} para acertar: ${partes}.`
}
