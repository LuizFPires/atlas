// O caminho até o objetivo (agente de sucesso, parte 1; Luiz, 27/12/2026, protótipo aprovado): o que já está feito, o que falta e o
// próximo passo, com UM botão. Regras fixas, sem Claude. Vira linha discreta quando o Atlas trabalha e cartão quando depende do dono.
import type { EstadoObra, Situacao } from './ponte-painel'
import type { MomentoObra } from './momento-obra'
import type { PedidoAnterior } from './ponte-posobra'
import type { ObjetivoDaObra } from './ponte-objetivo'
import { textoDaObra } from './ponte-cota'

export type AcaoCaminho = 'no-ar' | 'publicar' | 'pedidos' | 'objetivo' | 'testar'
export interface PassoCaminho { nome: string; feito: boolean; agora: boolean }
export interface CaminhoObra {
  /** cartao = depende do dono (abre no topo) · linha = o Atlas está cuidando, ou já funciona. */
  modo: 'cartao' | 'linha'
  tom: 'voce' | 'andando' | 'funcionando'
  titulo: string
  texto: string
  acao?: AcaoCaminho
  botao?: string
  passos: PassoCaminho[]
}
export interface EntradaCaminho {
  estado: Pick<EstadoObra, 'etapas' | 'agora'>
  sit: Situacao
  momento: Pick<MomentoObra, 'nivel' | 'titulo'>
  /** O sistema já tem endereço no ar. */
  noAr: boolean
  pedidos: ReadonlyArray<Pick<PedidoAnterior, 'status' | 'titulo' | 'nome'>>
  /** Pedidos com o desenho pronto, esperando a aprovação. */
  prontas: ReadonlyArray<{ titulo: string }>
  objetivo: ObjetivoDaObra
}
const POS = /^(Pós-obra|Correção pela Ajuda)\b/i
const nomeDe = (p: { titulo?: string; nome: string }) => textoDaObra(p.titulo || p.nome, 60)

export function caminhoDaObra({ estado, sit, momento, noAr, pedidos, prontas, objetivo }: EntradaCaminho): CaminhoObra {
  const base = estado.etapas.filter((e) => !POS.test(e.nome))
  const construido = noAr || sit === 'concluida' || (base.length > 0 && base.every((e) => e.pct >= 100))
  const fazendo = pedidos.filter((p) => p.status === 'em-andamento')
  const publicar = noAr ? pedidos.filter((p) => p.status === 'para-conferir') : []
  const provado = !!objetivo.provadoEm
  // Testou e não funcionou, e há um conserto desenhado esperando: aprovar vem antes de testar de novo.
  const aprovar = !!objetivo.falhouEm && prontas.length > 0 && !fazendo.length && !publicar.length
  type P = { nome: string; feito: boolean; quem: AcaoCaminho | null }
  const lista: P[] = [{ nome: 'Construir o sistema', feito: construido, quem: null }, { nome: 'Colocar no ar', feito: noAr, quem: 'no-ar' }]
  if (fazendo.length) lista.push({ nome: fazendo.length === 1 ? `Construir: ${nomeDe(fazendo[0])}` : `Construir ${fazendo.length} mudanças`, feito: false, quem: null })
  if (publicar.length) lista.push({ nome: publicar.length === 1 ? `Publicar: ${nomeDe(publicar[0])}` : `Publicar ${publicar.length} mudanças`, feito: false, quem: 'publicar' })
  if (aprovar) lista.push({ nome: prontas.length === 1 ? `Aprovar: ${textoDaObra(prontas[0].titulo, 60)}` : `Aprovar ${prontas.length} desenhos`, feito: false, quem: 'pedidos' })
  lista.push({ nome: 'Testar de verdade', feito: provado, quem: objetivo.texto ? 'testar' : 'objetivo' })
  const i = lista.findIndex((p) => !p.feito)
  const passos = lista.map((p, k) => ({ nome: p.nome, feito: p.feito, agora: k === i }))
  const faltam = lista.filter((p) => !p.feito).length
  const falta = faltam === 1 ? 'Falta 1 passo para funcionar.' : `Faltam ${faltam} passos para funcionar.`

  // A obra parou e o motivo tem o próprio cartão, com o botão certo: aqui só a frase, para não haver dois destaques.
  if (momento.nivel === 'precisa' || momento.nivel === 'defeito') return { modo: 'linha', tom: 'voce', titulo: momento.titulo, texto: 'O que fazer está logo abaixo.', passos }
  if (sit === 'pausada' && (fazendo.length || !construido)) return { modo: 'linha', tom: 'voce', titulo: 'A obra está pausada.', texto: `${falta} Toque em Continuar obra quando quiser.`, passos }
  if (i < 0) return objetivo.mudouDepois
    ? { modo: 'linha', tom: 'funcionando', titulo: 'Funcionando.', texto: 'Entrou uma versão nova depois do seu teste. Vale testar de novo.', acao: 'testar', botao: 'Testar de novo', passos }
    : { modo: 'linha', tom: 'funcionando', titulo: 'Funcionando.', texto: 'Você testou e o objetivo está cumprido.', passos }
  const p = lista[i]
  switch (p.quem) {
    case 'no-ar': return { modo: 'cartao', tom: 'voce', titulo: 'O sistema está construído. Falta colocar no ar', texto: 'O Atlas publica nas suas contas e mostra cada passo. Depois você testa de verdade.', acao: 'no-ar', botao: 'Colocar no ar', passos }
    case 'publicar': return { modo: 'cartao', tom: 'voce', titulo: publicar.length === 1 ? 'Uma mudança ficou pronta. Falta publicar' : `${publicar.length} mudanças ficaram prontas. Falta publicar`, texto: 'Ela só passa a valer para quem usa o sistema depois que você publicar. O de antes continua funcionando até a troca.', acao: 'publicar', botao: 'Publicar agora', passos }
    case 'pedidos': return { modo: 'cartao', tom: 'voce', titulo: 'O desenho do conserto está pronto. Falta você aprovar', texto: 'Você testou e não funcionou. Aprove o desenho, e o Atlas constrói o conserto.', acao: 'pedidos', botao: 'Ver o desenho', passos }
    case 'objetivo': return { modo: 'cartao', tom: 'voce', titulo: 'Quando você vai dizer “funcionou”?', texto: 'O sistema está no ar, mas isso não prova que ele funciona. Conte, numa frase, o que ele precisa fazer.', acao: 'objetivo', botao: 'É isso', passos }
    case 'testar': return { modo: 'cartao', tom: 'voce', titulo: objetivo.falhouEm ? 'Vamos testar de novo?' : 'Falta a prova de verdade', texto: 'Use o sistema no ar e faça o que está no seu objetivo. Só depois disso o Atlas diz que está funcionando.', acao: 'testar', botao: 'Funcionou', passos }
    // Nunca dizer "construindo" com ninguém trabalhando (cota, fila, internet, religando): a frase é a da própria espera.
    default: if (momento.nivel === 'esperando') return { modo: 'linha', tom: 'andando', titulo: momento.titulo, texto: falta, passos }
      return { modo: 'linha', tom: 'andando', titulo: construido ? `${p.nome.replace(/^Construir\b/, 'Construindo')}.` : 'Construindo o sistema.', texto: `${falta} O Atlas chama você quando precisar.`, passos }
  }
}

/** Uma frase para o cartão da lista de obras. */
export const fraseDoCaminho = (c: CaminhoObra) => (c.tom === 'voce' ? `Precisa de você: ${c.titulo.replace(/\.$/, '')}` : `${c.titulo}${c.tom === 'funcionando' ? ` ${c.texto}` : ''}`)
