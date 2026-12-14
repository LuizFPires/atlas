// Planos do Atlas (Luiz, 28/11/2026): sem implantação. Mensal ou anual (12 meses com 20% de desconto), mesmo número em real
// e em dólar. Mesmos valores do servidor (supabase/functions/_shared/pagamento/config.ts: PLANOS_ATLAS, valorDoPlano).
// Start = usar na sua empresa · Team = começar a vender · Master = o Atlas completo.

export type IdPlano = 'start' | 'team' | 'master'
export type Ciclo = 'mensal' | 'anual'

export const MENSAL: Record<IdPlano, number> = { start: 197, team: 297, master: 397 }
export const DESCONTO_ANUAL = 0.2
/** Apps prontos da prateleira inclusos só no anual (Team 1, Master 2); os outros custam VALOR_APP_PRONTO cada. */
export const APPS_ANUAL: Record<IdPlano, number> = { start: 0, team: 1, master: 2 }
export const VALOR_APP_PRONTO = 590
export const PLANOS: IdPlano[] = ['start', 'team', 'master']

export const valorAnual = (p: IdPlano) => Math.round(MENSAL[p] * 12 * (1 - DESCONTO_ANUAL) * 100) / 100
/** Quanto sai por mês no anual (só para mostrar). */
export const mensalNoAnual = (p: IdPlano) => Math.round((valorAnual(p) / 12) * 100) / 100

/** Dinheiro no jeito de cada página: R$ 1.891,20 · US$ 1,891.20 (sem centavos quando é inteiro). */
export function dinheiro(v: number, en = false): string {
  const inteiro = Number.isInteger(v)
  const n = v.toLocaleString(en ? 'en-US' : 'pt-BR', { minimumFractionDigits: inteiro ? 0 : 2, maximumFractionDigits: 2 })
  return `${en ? 'US$' : 'R$'} ${n}`
}

export interface TextoPlano { nome: string; resumo: string; para: string; destaque?: string; /** Página enxuta (14/12/2026): 3 itens curtos no cartão; o resto fica na tabela recolhida. */ itens: [string, string, string] }
export interface LinhaTabela { item: string; ajuda?: string; valores: [string | boolean, string | boolean, string | boolean] }

export const TEXTOS_PLANOS = {
  pt: {
    mono: 'Planos',
    titulo: 'Escolha até onde o seu sistema vai.',
    texto: 'Sem taxa de implantação. Você assina, instala e começa a primeira obra no mesmo dia. Parou de pagar, o Atlas para: o seu sistema continua no ar para os seus clientes, mas sem melhorias, e a área do dono fica limitada depois de 30 dias.',
    mensal: 'Mensal', anual: 'Anual', selo: '−20%',
    porMes: '/mês', porAno: '/ano', noAnual: (v: string) => `${v} por mês no anual`, cobradoAnual: (v: string) => `cobrado ${v} por ano`,
    // Luiz (02/12/2026): como o cartão é cobrado, às claras.
    avisoCiclo: { anual: 'No anual, o valor do ano é cobrado de uma vez no cartão e ocupa o limite do ano. Sem fidelidade: você cancela a renovação quando quiser. Depois dos 7 dias de desistência, o ano já pago vale até o fim e não há devolução do restante.', mensal: 'No mensal, a cobrança é mês a mês no cartão, como uma assinatura de streaming: ocupa no limite só o valor do mês. Sem fidelidade: cancele quando quiser.' },
    apps: (n: number) => (n === 1 ? `1 app pronto incluso · em breve` : `${n} apps prontos inclusos · em breve`),
    assinar: (nome: string) => `Assinar o ${nome}`,
    tabelaTitulo: 'Compare os planos', oQueE: 'o que é?', verTudo: 'Ver tudo o que cada plano inclui', precisaClaude: 'Preciso assinar o Claude?',
    sim: 'Incluso', nao: 'Não incluso',
    avisoClaude: 'Cada computador usa a conta do Claude da sua empresa. No Team e no Master, para construir em mais de um computador ao mesmo tempo, use um plano maior do Claude ou uma conta do Claude por computador: dois computadores na mesma conta dividem a mesma cota.',
    planos: {
      start: { nome: 'Start', resumo: 'Para usar na sua empresa', para: 'Organize a sua empresa com sistemas feitos do seu jeito, para você e a sua equipe.', itens: ['Sistemas sem limite', 'Equipe com login e app no celular', 'Teste da ideia com até 100 pessoas'] },
      team: { nome: 'Team', resumo: 'Para começar a vender', para: 'Venda o seu sistema para outras empresas, com página de vendas, cobrança e painel do dono.', destaque: 'Mais escolhido', itens: ['Tudo do Start', 'Venda 1 sistema para outras empresas', 'Teste da ideia com até 500 pessoas'] },
      master: { nome: 'Master', resumo: 'O Atlas completo', para: 'Vários sistemas à venda, nas lojas da Apple e do Google, no Brasil e fora dele.', itens: ['Tudo do Team', 'Venda sem limite, no Brasil e fora', 'App Store e Google Play'] },
    } as Record<IdPlano, TextoPlano>,
    linhas: [
      { item: 'Sistemas para a sua empresa', ajuda: 'Quantos quiser, um de cada vez por computador.', valores: ['Sem limite', 'Sem limite', 'Sem limite'] },
      { item: 'Comandar o Atlas pelo celular', valores: [true, true, true] },
      { item: 'Equipe com login, endereço grátis ou domínio próprio, app no celular', valores: [true, true, true] },
      { item: 'Computadores construindo ao mesmo tempo', valores: ['1', 'Até 2', 'Até 4'] },
      { item: 'Testar a ideia com pessoas simuladas', valores: ['Até 100', 'Até 500', 'Até 1.000'] },
      { item: 'Entrevistar as pessoas do teste', valores: [false, false, true] },
      { item: 'Vender o sistema para outras empresas', ajuda: 'Página de vendas, cobrança na sua conta e painel do dono.', valores: [false, '1 sistema', 'Sem limite'] },
      { item: 'App Store e Google Play', valores: [false, false, true] },
      { item: 'Vender fora do Brasil (inglês e dólar)', valores: [false, false, true] },
      { item: 'E-mails com o seu domínio', valores: [false, false, true] },
      { item: 'Apps prontos inclusos no plano anual (em breve)', valores: ['—', '1', '2'] },
    ] as LinhaTabela[],
  },
  en: {
    mono: 'Plans',
    titulo: 'Choose how far your system goes.',
    texto: 'No setup fee. Subscribe, install and start your first build the same day. If you stop paying, Atlas stops: your system stays online for your customers, but with no improvements, and the owner’s area is limited after 30 days.',
    mensal: 'Monthly', anual: 'Yearly', selo: '−20%',
    porMes: '/month', porAno: '/year', noAnual: (v: string) => `${v} a month, billed yearly`, cobradoAnual: (v: string) => `billed ${v} a year`,
    avisoCiclo: { anual: 'On yearly, the full year is charged to your card at once and uses that amount of your credit limit. No lock-in: cancel the renewal anytime. After the 7-day withdrawal period, the year you paid for stays valid until its end and the remainder is not refunded.', mensal: 'On monthly, your card is charged month by month, like a streaming subscription: it only uses one month of your credit limit. No lock-in: cancel anytime.' },
    apps: (n: number) => (n === 1 ? `1 ready-made app included · coming soon` : `${n} ready-made apps included · coming soon`),
    assinar: (nome: string) => `Get ${nome}`,
    tabelaTitulo: 'Compare the plans', oQueE: 'what is it?', verTudo: 'See everything each plan includes', precisaClaude: 'Do I need a Claude subscription?',
    sim: 'Included', nao: 'Not included',
    avisoClaude: 'Each computer uses your company’s Claude account. On Team and Master, to build on more than one computer at once, use a bigger Claude plan or one Claude account per computer: two computers on the same account share the same usage.',
    planos: {
      start: { nome: 'Start', resumo: 'For your own business', para: 'Run your business with systems made your way, for you and your team.', itens: ['Unlimited systems', 'Team logins and a phone app', 'Idea test with up to 100 people'] },
      team: { nome: 'Team', resumo: 'To start selling', para: 'Sell your system to other businesses, with a sales page, billing and an owner’s dashboard.', destaque: 'Most popular', itens: ['Everything in Start', 'Sell 1 system to other businesses', 'Idea test with up to 500 people'] },
      master: { nome: 'Master', resumo: 'The full Atlas', para: 'Many systems for sale, on the Apple and Google stores, in Brazil and abroad.', itens: ['Everything in Team', 'Sell without limits, at home and abroad', 'App Store and Google Play'] },
    } as Record<IdPlano, TextoPlano>,
    linhas: [
      { item: 'Systems for your business', ajuda: 'As many as you want, one at a time per computer.', valores: ['Unlimited', 'Unlimited', 'Unlimited'] },
      { item: 'Run Atlas from your phone', valores: [true, true, true] },
      { item: 'Team logins, free address or your own domain, phone app', valores: [true, true, true] },
      { item: 'Computers building at the same time', valores: ['1', 'Up to 2', 'Up to 4'] },
      { item: 'Test the idea with simulated people', valores: ['Up to 100', 'Up to 500', 'Up to 1,000'] },
      { item: 'Interview the people in the test', valores: [false, false, true] },
      { item: 'Sell the system to other businesses', ajuda: 'Sales page, billing to your account and owner’s dashboard.', valores: [false, '1 system', 'Unlimited'] },
      { item: 'App Store and Google Play', valores: [false, false, true] },
      { item: 'Sell outside Brazil (English and dollars)', valores: [false, false, true] },
      { item: 'Emails from your own domain', valores: [false, false, true] },
      { item: 'Ready-made apps included on yearly (coming soon)', valores: ['—', '1', '2'] },
    ] as LinhaTabela[],
  },
}

/**
 * Luiz, 08/12/2026: antes de descer de plano, o dono vê o que deixa de ter (da mesma tabela da página de planos).
 * Sim → não vira o nome do item; número/texto diferente vira "item: antes → depois". Só o que piora entra.
 */
export function oQueDeixaDeTer(de: IdPlano, para: IdPlano): string[] {
  const i = PLANOS.indexOf(de), j = PLANOS.indexOf(para)
  if (j >= i) return []
  return TEXTOS_PLANOS.pt.linhas.flatMap((l) => {
    const a = l.valores[i], b = l.valores[j]
    if (a === b || l.item.startsWith('Apps prontos')) return [] // os apps já pegos continuam do dono
    if (a !== false && b === false) return [l.item]
    if (typeof a === 'string' && typeof b === 'string') return [`${l.item}: ${a} → ${b === '—' ? 'não incluso' : b}`]
    return []
  })
}
