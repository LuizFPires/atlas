// FORÇA TOTAL (Luiz, 02/01/2027): "ele deveria tentar resolver pelo Atlas, mas se não resolver ele pode abrir o Claude direto, que aí é o
// recurso máximo". Vale em qualquer momento: criando conta, no protótipo, na construção, depois de pronto. Quem abre o aplicativo e
// escreve a mensagem é o processo principal (app/adaptadores/forca-total.cjs); a tela só pede.
import type { Turno } from './ponte-ajuda'
import { NAO_DEU } from './ponte-ajuda'
import { textoDaObra } from './ponte-cota'

/** conversa = sem obra ou antes das telas; prototipo = telas desenhadas; construcao = já tem plano. */
export type FaseForca = 'conversa' | 'prototipo' | 'construcao'
export interface EstadoForca {
  fase: FaseForca
  /** Consertos que terminaram e não resolveram este problema. */
  tentativas: number
  /** Três ou mais: o link vira cartão em destaque. */
  destaque: boolean
  /** O Claude direto está com a obra agora. */
  aberta: { em: string; onde: 'computador' | 'celular'; fase: 'prototipo' | 'construcao' } | null
  /** "dono/repositorio" no GitHub, para o link do celular. */
  repo: string | null
}
export interface VoltaDaForca { mudou: boolean; ramos: string[]; commit: string | null; fase?: 'prototipo' | 'construcao'; versao?: number | null }
export interface PonteForca {
  estado(pasta: string | null): Promise<EstadoForca>
  naoDeu(pasta: string): Promise<EstadoForca>
  resolvido(pasta: string): Promise<EstadoForca>
  abrir(pasta: string | null, o: { historico?: Turno[]; tela?: string; onde?: 'computador' | 'celular' }): Promise<EstadoForca>
  voltou(pasta: string, resolveu: boolean): Promise<VoltaDaForca>
}

export const SEM_FORCA: EstadoForca = { fase: 'conversa', tentativas: 0, destaque: false, aberta: null, repo: null }

/** A conversa é do mesmo problema de antes? ("ainda não", "não deu", "continua") Sem isso, um conserto novo é outro problema. */
export const mesmoProblema = (turnos: readonly Turno[]) => turnos.filter((t) => t.de === 'cliente').slice(-3).some((t) => NAO_DEU.test(t.texto) || /\b(de novo|outra vez|ainda|continua)\b/i.test(t.texto))

/** O que a linha da obra faz quando o Claude direto termina: conferir, nunca refazer. Texto nosso; o nome do ramo é dado conferido. */
export function pedidoDeConferencia(v: VoltaDaForca): string {
  const ramos = v.ramos.filter((r) => /^[\w./-]{1,100}$/.test(r))
  return textoDaObra([
    'O dono resolveu este problema direto com o Claude (Força total) e o código já mudou. NÃO refaça do zero: confira antes de ir para o ar.',
    v.commit ? `Leia tudo o que mudou desde a versão ${v.commit.slice(0, 7)}.` : 'Leia as últimas mudanças.',
    ramos.length ? `Há trabalho fora da main, em: ${ramos.join(', ')}. Confira e junte na main pelo caminho de sempre (PR com os testes passando).` : '',
    'Repita o passo do cliente no sistema de verdade, rode os testes, olhe segurança e acessos, e corrija só o que faltar.',
  ].filter(Boolean).join(' '), 1000)
}

export interface ForcaFixture extends PonteForca { readonly abertas: { pasta: string | null; tela?: string; turnos: number }[] }
/** Modo fixture: nada abre de verdade. */
export function criarForcaFixture(inicial: Partial<EstadoForca> = {}): ForcaFixture {
  let e: EstadoForca = { ...SEM_FORCA, fase: 'construcao', repo: 'ana/ponto', ...inicial }
  const abertas: ForcaFixture['abertas'] = []
  const de = (pasta: string | null): EstadoForca => (pasta ? e : SEM_FORCA)
  return {
    abertas,
    estado: async (p) => de(p),
    naoDeu: async () => { e = { ...e, tentativas: e.tentativas + 1, destaque: e.tentativas + 1 >= 3 }; return e },
    resolvido: async () => { e = { ...e, tentativas: 0, destaque: false }; return e },
    abrir: async (p, o) => { abertas.push({ pasta: p, tela: o.tela, turnos: o.historico?.length ?? 0 }); if (p && e.fase !== 'conversa') e = { ...e, aberta: { em: new Date().toISOString(), onde: o.onde ?? 'computador', fase: e.fase } }; return de(p) },
    voltou: async (_p, resolveu) => { const fase = e.aberta?.fase ?? 'construcao'; e = { ...e, aberta: null, ...(resolveu ? { tentativas: 0, destaque: false } : {}) }; return { mudou: resolveu, ramos: [], commit: null, fase, versao: fase === 'prototipo' ? 2 : null } },
  }
}
