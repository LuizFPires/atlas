// Página de vendas: a equipe do Atlas por modelo do Claude, com gráfico de pizza (pedido do Luiz, 02/12/2026; protótipo
// prototipo/F00dEquipe.dc.html). Os números vêm do kit (equipe-modelos.ts), nunca digitados.
import { EQUIPE_POR_MODELO, type ModeloClaude } from './equipe-modelos'

const TEXTOS = {
  pt: {
    rotulo: 'A equipe do Atlas',
    titulo: (n: number) => `${n} especialistas de IA. Cada um no modelo certo para o seu trabalho.`,
    texto: 'Quem pensa o projeto usa o modelo mais forte do Claude. Quem constrói e confere usa o modelo rápido e preciso. O plantão fica com o mais leve. Assim a sua cota rende mais, sem perder qualidade.',
    // Sem ninguém no modelo mais leve (06/12/2026: o plantonista subiu para o Sonnet), o texto fala só dos dois modelos.
    textoSemLeve: 'Quem pensa o projeto usa o modelo mais forte do Claude. Quem constrói, confere e fica de plantão usa o modelo rápido e preciso. Assim a sua cota rende mais, sem perder qualidade.',
    graficoSemLeve: (o: number, s: number, t: number) => `Gráfico de pizza da equipe do Atlas: ${o} especialistas no Opus e ${s} no Sonnet, de ${t}.`,
    notaSemLeve: 'Opus e Sonnet são modelos do Claude, da Anthropic. O Atlas usa o Claude da sua própria assinatura.',
    no: (m: string) => `no ${m}`,
    papel: { opus: 'pensam o projeto: arquitetura, plano e a vistoria final', sonnet: 'constroem, testam e conferem cada etapa', haiku: 'fica de plantão, de olho no que ficou pendente' },
    papelUm: { opus: 'pensa o projeto', sonnet: 'constrói e confere', haiku: 'fica de plantão, de olho no que ficou pendente' },
    centro: 'especialistas',
    grafico: (o: number, s: number, h: number, t: number) => `Gráfico de pizza da equipe do Atlas: ${o} especialistas no Opus, ${s} no Sonnet e ${h} no Haiku, de ${t}.`,
    nota: 'Opus, Sonnet e Haiku são os modelos do Claude, da Anthropic. O Atlas usa o Claude da sua própria assinatura.',
  },
  en: {
    rotulo: 'The Atlas team',
    titulo: (n: number) => `${n} AI specialists. Each one on the right model for its job.`,
    texto: 'The ones who think through the project use Claude’s strongest model. The ones who build and check use the fast, precise model. The on-call watch uses the lightest one. Your Claude quota goes further, with no loss in quality.',
    textoSemLeve: 'The ones who think through the project use Claude’s strongest model. The ones who build, check and stay on call use the fast, precise model. Your Claude quota goes further, with no loss in quality.',
    graficoSemLeve: (o: number, s: number, t: number) => `Pie chart of the Atlas team: ${o} specialists on Opus and ${s} on Sonnet, out of ${t}.`,
    notaSemLeve: 'Opus and Sonnet are Claude models, by Anthropic. Atlas uses the Claude from your own subscription.',
    no: (m: string) => `on ${m}`,
    papel: { opus: 'think through the project: architecture, plan and the final inspection', sonnet: 'build, test and check every stage', haiku: 'stays on call, watching what is still pending' },
    papelUm: { opus: 'thinks through the project', sonnet: 'builds and checks', haiku: 'stays on call, watching what is still pending' },
    centro: 'specialists',
    grafico: (o: number, s: number, h: number, t: number) => `Pie chart of the Atlas team: ${o} specialists on Opus, ${s} on Sonnet and ${h} on Haiku, out of ${t}.`,
    nota: 'Opus, Sonnet and Haiku are Claude models, by Anthropic. Atlas uses the Claude from your own subscription.',
  },
}

const NOME: Record<ModeloClaude, string> = { opus: 'Opus', sonnet: 'Sonnet', haiku: 'Haiku' }
const ORDEM: ModeloClaude[] = ['opus', 'sonnet', 'haiku']

export function VendasEquipe({ en = false, equipe = EQUIPE_POR_MODELO }: { en?: boolean; equipe?: Record<ModeloClaude, number> }) {
  const T = en ? TEXTOS.en : TEXTOS.pt
  const total = equipe.opus + equipe.sonnet + equipe.haiku
  const semLeve = equipe.haiku === 0
  const C = 2 * Math.PI * 110
  const fatia = (m: ModeloClaude) => (C * equipe[m]) / (total || 1)
  // Ordem no círculo: Sonnet (a maior) a partir do topo, depois Opus e Haiku.
  const arcos = [
    { m: 'sonnet' as const, ini: 0 },
    { m: 'opus' as const, ini: fatia('sonnet') },
    { m: 'haiku' as const, ini: fatia('sonnet') + fatia('opus') },
  ].filter((a) => equipe[a.m] > 0)
  return (
    <section id="equipe" className="v-sec v-eq" aria-label={T.rotulo}>
      <div className="v-eq-texto">
        <span className="v-mono">{T.rotulo}</span>
        <h2>{T.titulo(total)}</h2>
        <p>{semLeve ? T.textoSemLeve : T.texto}</p>
        <ul className="v-eq-lista">
          {ORDEM.filter((m) => equipe[m] > 0).map((m) => (
            <li key={m} className="v-eq-item">
              <span className={`v-eq-cor v-eq-cor--${m}`} aria-hidden="true" />
              <span className="v-eq-n">{equipe[m]}</span>
              <span className="v-eq-desc"><b>{T.no(NOME[m])}</b><span>{equipe[m] === 1 ? T.papelUm[m] : T.papel[m]}</span></span>
            </li>
          ))}
        </ul>
      </div>
      <figure className="v-eq-fig">
        <svg viewBox="0 0 320 320" className="v-eq-pizza" role="img" aria-label={semLeve ? T.graficoSemLeve(equipe.opus, equipe.sonnet, total) : T.grafico(equipe.opus, equipe.sonnet, equipe.haiku, total)}>
          <g transform="rotate(-90 160 160)" fill="none" strokeWidth={56}>
            {arcos.map((a) => (
              <circle key={a.m} cx={160} cy={160} r={110} className={`v-eq-arco v-eq-arco--${a.m}`} strokeDasharray={`${Math.max(0, fatia(a.m) - 4).toFixed(2)} ${C.toFixed(2)}`} strokeDashoffset={(-a.ini).toFixed(2)} />
            ))}
          </g>
          <text x={160} y={160} textAnchor="middle" className="v-eq-total">{total}</text>
          <text x={160} y={190} textAnchor="middle" className="v-eq-centro">{T.centro}</text>
        </svg>
        <figcaption>{semLeve ? T.notaSemLeve : T.nota}</figcaption>
      </figure>
    </section>
  )
}
