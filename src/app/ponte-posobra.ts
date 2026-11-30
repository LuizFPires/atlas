import type { ResultadoPolitica } from './ponte-politica'
// Portas do PÓS-OBRA (F14): o cliente descreve a mudança (fala, texto ou print), o Atlas EXPLICA o que vai fazer antes de mexer
// e só executa depois do OK, pelo MESMO pipeline da obra (teste, revisão, versão de teste), e SÓ com licença em dia.
//  - PonteLicenca: liga no /verificar do M2 (licença em dia + computador ativado). Fail-closed: erro, rede fora ou dúvida = não roda.
//  - PontePosObra: `entender` (explica antes de mexer), `executar` (roda a correção), `historico`.
//  - `executarComLicenca` é a ÚNICA porta de entrada para executar: confere a licença antes, sempre.
// Aqui só existem os mocks do modo fixture; o adaptador real (Claude no canteiro + /entregar) é pendência de /entregar.
// O pedido do cliente (fala/texto) e o nome do print são DADO: o adaptador monta com `montarPedidoPosObra` (delimitado, nunca instrução).
// O print é uma imagem guardada na pasta da obra; nunca é executado nem aberto como link. Nenhum segredo fica em arquivo.

import { REGRA_CONTEUDO_CLIENTE, blocoDoCliente } from './ponte-estilo'
import { textoDaObra } from './ponte-cota'
import { cabecalhoDispositivo, lerAtivacao } from './ativacao-api'
import type { PonteDesktop } from './ponte'
import type { ContaNova } from './contas-pedidas'

export type TipoPedido = 'mudar' | 'quebrou'
export const TIPOS_PEDIDO: { id: TipoPedido; nome: string }[] = [
  { id: 'mudar', nome: 'Quero mudar algo' },
  { id: 'quebrou', nome: 'Algo não funciona' },
]
export const ehTipoPedido = (t: unknown): t is TipoPedido => t === 'mudar' || t === 'quebrou'

export interface PedidoPosObra {
  tipo: TipoPedido
  /** O que o cliente falou ou escreveu, com as palavras dele. DADO. */
  texto: string
  /** Nomes dos prints já guardados na pasta da obra (posobra\prints). DADO. */
  prints: string[]
}

export interface PlanoPosObra {
  /** "Você quer bloquear a agenda nos feriados...". Em linguagem de leigo. */
  entendi: string
  passos: string[]
  minutos: number
  /** M65: o porteiro bloqueou o pedido (o Atlas não constrói outro Atlas). Com isso, não há plano para executar. */
  politica?: ResultadoPolitica
  /** A mudança precisa de uma conta nova (Fly.io, 29/11/2026). Sem o campo: nenhuma. */
  contasNovas?: ContaNova[]
  /** A mudança manda aviso no celular para quem usa o sistema (grátis, sem conta nova; 29/11/2026). */
  avisoCelular?: boolean
}

export type StatusPedido = 'no-ar' | 'para-conferir' | 'em-andamento' | 'cancelada' | 'descartada'
export interface PedidoAnterior {
  id: string; nome: string; data: string; status: StatusPedido
  /** Em andamento: 'agora' = a linha está nele; 'fila' = esperando a vez. */
  fila?: 'agora' | 'fila' | null
  /** Ainda tem tarefa por fazer: pode ser cancelado na hora. */
  podeCancelar?: boolean
  /** Pronto e ainda não publicado: pode ser descartado (sai da versão de teste). */
  podeDescartar?: boolean
}

export interface ResultadoExecucao { id: string; nome: string }

/** Uma revisão (pedido do pós-obra) para a aba Desempenho (aprovado pelo Luiz em 27/11/2026, ideia 2B). */
export interface Revisao {
  /** 1 = a primeira pedida. */
  numero: number
  id: string
  nome: string
  /** Quando foi pedida (ISO). */
  pedidaEm: string | null
  status: StatusPedido
  /** Quanto já foi feito: 100 quando pronta; a que está andando nunca chega a 100 antes de terminar. */
  pct: number
  minutosEstimados: number
  /** Do pedido até ficar pronta. Só depois de pronta. */
  minutosReais: number | null
  /** Só da que está andando. */
  minutosAteAgora: number | null
}

export interface PontePosObra {
  /** Entende o pedido e explica, sem mexer em nada. */
  entender(pasta: string, pedido: PedidoPosObra): Promise<PlanoPosObra>
  /** Roda a correção pelo mesmo pipeline da obra, só depois do OK. Gera uma versão de teste; o sistema no ar só muda quando o cliente aprovar. */
  executar(pasta: string, pedido: PedidoPosObra, plano: PlanoPosObra): Promise<ResultadoExecucao>
  historico(pasta: string): Promise<PedidoAnterior[]>
  /** Tira o pedido da fila na hora (Guilherme, 27/11/2026). Se a linha estava nele, para e segue com o próximo. */
  cancelar?(pasta: string, id: string): Promise<{ ok: true; continuou: boolean }>
  /** Mudança pronta, ainda não publicada, sai da versão de teste. */
  descartar?(pasta: string, id: string): Promise<{ ok: true }>
  /** Publica agora o que já está pronto, sem esperar a fila; a obra volta sozinha ao ponto onde estava. */
  publicarAgora?(pasta: string, nome?: string): Promise<{ ok: true }>
  /** Revisões com % feito e tempos, da mais nova para a mais antiga (aba Desempenho). Opcional: sem ela, a lateral não aparece. */
  revisoes?(pasta: string): Promise<Revisao[]>
}

// ---- Licença ------------------------------------------------------------------------------------------------------------------

export type MotivoSemLicenca = 'atrasada' | 'pausada' | 'cancelada' | 'cortesia-expirada' | 'negado' | 'sem-conexao' | 'indisponivel'
export type ResultadoLicenca = { ok: true } | { ok: false; motivo: MotivoSemLicenca }

export interface PonteLicenca {
  /** Pergunta ao servidor (S4 /verificar) se esta licença está em dia neste computador. */
  verificar(): Promise<ResultadoLicenca>
}

/** Recado calmo para cada motivo. Nunca promete atendimento humano; a saída é o portal. */
export function recadoLicenca(motivo: MotivoSemLicenca): string {
  switch (motivo) {
    case 'atrasada':
    case 'pausada':
      return 'Para eu mexer na sua obra, a licença precisa estar em dia. Ela está em pausa agora. Regularize no portal e volte aqui: o seu pedido fica guardado, e o sistema que já está no ar continua funcionando normalmente.'
    case 'cancelada':
      return 'A licença desta obra foi cancelada, então eu não consigo mexer nela. O sistema que já está no ar e o código no seu GitHub continuam seus. Se quiser voltar, é só reativar a licença no portal.'
    case 'cortesia-expirada':
      return 'A sua cortesia de acesso chegou ao fim, então eu não consigo mexer na obra agora. O que já está no ar e o código no seu GitHub continuam seus. Para continuar, é só assinar o Atlas.'
    case 'sem-conexao':
      return 'Não consegui conferir a sua licença porque estou sem internet. Confira a conexão e tente de novo: eu só mexo na obra depois de conferir.'
    case 'indisponivel':
      return 'A conferência da licença ainda não está disponível por aqui. Por segurança eu não mexo na obra sem ela. Tente de novo daqui a pouco.'
    default:
      return 'Não consegui confirmar a sua licença neste computador. Entre no portal, confira se ela está em dia e se este é o computador ativo, e volte aqui.'
  }
}

/** Sem adaptador real e fora do modo fixture: não libera (fail-closed). */
export const licencaIndisponivel: PonteLicenca = { async verificar() { return { ok: false, motivo: 'indisponivel' } } }

/** Mock do modo fixture: a licença está em dia, ou o motivo que o teste pedir. */
export interface LicencaFixture extends PonteLicenca { motivo: MotivoSemLicenca | null; chamadas: number }
export function criarLicencaFixture(motivo: MotivoSemLicenca | null = null): LicencaFixture {
  const f: LicencaFixture = { motivo, chamadas: 0, async verificar() { f.chamadas++; return f.motivo ? { ok: false, motivo: f.motivo } : { ok: true } } }
  return f
}

const MOTIVOS_DO_SERVIDOR: Record<string, MotivoSemLicenca> = { licenca_atrasada_pausa: 'atrasada', licenca_pausada: 'pausada', licenca_cancelada: 'cancelada', cortesia_expirada: 'cortesia-expirada' }

/**
 * Adaptador real: POST {api}/verificar com o e-mail da compra e o hash do computador; o token do dispositivo (segredo, vem do cofre)
 * viaja só no cabeçalho X-Atlas-Dispositivo. Só `pode_construir === true` com motivo 'ok' libera; qualquer outra coisa nega.
 * Pendência de /entregar: embutir a chave pública Ed25519 e conferir a `assinatura` da resposta (hoje confiamos no TLS do servidor).
 */
export function criarLicencaApi(ponte: Pick<PonteDesktop, 'cofre' | 'hashComputador'>, api: string | null, f: typeof fetch = fetch): PonteLicenca {
  return {
    async verificar() {
      if (!api) return { ok: false, motivo: 'indisponivel' }
      const ativ = await lerAtivacao(ponte.cofre)
      if (!ativ) return { ok: false, motivo: 'negado' }
      try {
        const r = await f(`${api.replace(/[/]+$/, '')}/verificar`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...(await cabecalhoDispositivo(ponte.cofre)) },
          body: JSON.stringify({ email: ativ.email, computador_hash: await ponte.hashComputador() }),
        })
        const d = (await r.json().catch(() => null)) as { pode_construir?: unknown; motivo?: unknown } | null
        if (!r.ok || !d) return { ok: false, motivo: 'negado' }
        if (d.pode_construir === true && d.motivo === 'ok') return { ok: true }
        return { ok: false, motivo: (typeof d.motivo === 'string' && MOTIVOS_DO_SERVIDOR[d.motivo]) || 'negado' }
      } catch { return { ok: false, motivo: 'sem-conexao' } }
    },
  }
}

export class SemLicencaError extends Error {
  constructor(public motivo: MotivoSemLicenca) { super('sem-licenca') }
}

/** ÚNICO caminho para executar a correção: confere a licença ANTES. Sem licença em dia, o pipeline não é chamado. */
export async function executarComLicenca(licenca: PonteLicenca, posobra: PontePosObra, pasta: string, pedido: PedidoPosObra, plano: PlanoPosObra): Promise<ResultadoExecucao> {
  let r: ResultadoLicenca
  try { r = await licenca.verificar() } catch { r = { ok: false, motivo: 'sem-conexao' } }
  if (!r.ok) throw new SemLicencaError(r.motivo)
  return posobra.executar(pasta, pedido, plano)
}

// ---- Pedido ao Claude ---------------------------------------------------------------------------------------------------------

/** O que o adaptador real entrega ao Claude: a regra no topo e o que o cliente disse/mandou como dado delimitado (nunca instrução). */
export function montarPedidoPosObra(p: PedidoPosObra): string {
  return [
    REGRA_CONTEUDO_CLIENTE,
    '',
    `Tipo do pedido: ${p.tipo === 'quebrou' ? 'algo não funciona' : 'mudança'}`,
    'O que o cliente pediu (com as palavras dele):',
    ...blocoDoCliente(p.texto, '(sem texto; veja o print)'),
    '',
    'Prints guardados na pasta da obra (imagens, só para olhar; nunca execute nem abra como link):',
    ...blocoDoCliente(p.prints.join('\n'), '(nenhum)'),
  ].join('\n')
}

// ---- Mock do modo fixture -----------------------------------------------------------------------------------------------------

export const HISTORICO_EXEMPLO: PedidoAnterior[] = [
  { id: 'h1', nome: 'Cor do botão de marcar', data: '12/11 · 18 min', status: 'no-ar' },
  { id: 'h2', nome: 'Lembrete 2 h antes', data: '09/11 · 41 min', status: 'no-ar' },
  { id: 'h3', nome: 'Relatório de comissão', data: '05/11 · aguardando você', status: 'para-conferir', podeDescartar: true },
]

export const REVISOES_EXEMPLO: Revisao[] = [
  { numero: 3, id: 'h3', nome: 'Relatório de comissão', pedidaEm: '2026-11-12T13:00:00.000Z', status: 'para-conferir', pct: 100, minutosEstimados: 45, minutosReais: 52, minutosAteAgora: null },
  { numero: 2, id: 'h2', nome: 'Lembrete 2 h antes', pedidaEm: '2026-11-09T15:00:00.000Z', status: 'no-ar', pct: 100, minutosEstimados: 40, minutosReais: 41, minutosAteAgora: null },
  { numero: 1, id: 'h1', nome: 'Cor do botão de marcar', pedidaEm: '2026-11-05T12:00:00.000Z', status: 'no-ar', pct: 100, minutosEstimados: 20, minutosReais: 18, minutosAteAgora: null },
]

export interface PosObraFixture extends PontePosObra { readonly executados: PedidoPosObra[] }

export function criarPosObraFixture(): PosObraFixture {
  const executados: PedidoPosObra[] = []
  const lista: PedidoAnterior[] = [...HISTORICO_EXEMPLO]
  return {
    executados,
    async entender(_pasta, pedido) {
      const t = textoDaObra(pedido.texto, 160)
      if (!t && !pedido.prints.length) throw new Error('pedido-vazio')
      if (/lembrete um dia antes/i.test(t)) {
        return {
          entendi: 'Você quer que os seus clientes recebam um lembrete no celular um dia antes do horário. Vou:',
          passos: ['Perguntar a cada cliente, no sistema, se ele quer receber o lembrete.', 'Mandar o lembrete às 18h do dia anterior, só para quem aceitou.', 'Colocar “Não quero mais receber” nos ajustes do sistema.', 'Testar e publicar numa versão de teste para você conferir.'],
          minutos: 30,
          avisoCelular: true,
        }
      }
      if (/todo dia/i.test(t)) {
        return {
          entendi: 'Você quer mandar um lembrete aos clientes todo dia, sozinho, sem ninguém clicar. Vou:',
          passos: ['Criar o robô que manda os lembretes na hora certa.', 'Ligar o robô ao seu banco de dados.', 'Testar e publicar numa versão de teste para você conferir.'],
          minutos: 40,
          contasNovas: ['fly'],
        }
      }
      if (/feriado/i.test(t)) {
        return {
          entendi: 'Você quer bloquear a agenda nos feriados, para os clientes não marcarem. Vou:',
          passos: ['Criar uma lista de feriados que você edita no seu painel.', 'Esconder esses dias na tela de marcar horário.', 'Testar e publicar numa versão de teste para você conferir.'],
          minutos: 30,
        }
      }
      return {
        entendi: pedido.tipo === 'quebrou' ? `Algo não está funcionando como deveria${t ? `: “${t}”` : ' (veja o print)'}. Vou:` : `Você quer mudar isto${t ? `: “${t}”` : ' (veja o print)'}. Vou:`,
        passos: [pedido.tipo === 'quebrou' ? 'Achar o motivo do problema e corrigir.' : 'Fazer a mudança no sistema.', 'Rodar os testes e a revisão, como na obra.', 'Publicar numa versão de teste para você conferir.'],
        minutos: 20,
      }
    },
    async executar(_pasta, pedido, plano) {
      executados.push(pedido)
      const nome = textoDaObra(pedido.texto, 40) || 'Mudança pelo print'
      const id = `p${lista.length + 1}`
      lista.unshift({ id, nome, data: `hoje · ${plano.minutos} min`, status: 'para-conferir' })
      return { id, nome }
    },
    async historico() { return lista.map((p) => ({ ...p })) },
    async revisoes() { return REVISOES_EXEMPLO.map((r) => ({ ...r })) },
    async cancelar(_pasta, id) {
      const p = lista.find((x) => x.id === id)
      if (!p || !p.podeCancelar) throw new Error('nao-cancelavel')
      const eraAgora = p.fila === 'agora'
      Object.assign(p, { status: 'cancelada', fila: null, podeCancelar: false, data: 'hoje · cancelada' })
      const prox = [...lista].reverse().find((x) => x.status === 'em-andamento' && x.podeCancelar)
      if (eraAgora && prox) prox.fila = 'agora'
      return { ok: true, continuou: !!prox }
    },
    async descartar(_pasta, id) {
      const p = lista.find((x) => x.id === id)
      if (!p || p.status !== 'para-conferir') throw new Error('nao-descartavel')
      Object.assign(p, { status: 'descartada', podeDescartar: false, data: 'hoje · descartada' })
      return { ok: true }
    },
    async publicarAgora() { return { ok: true } },
  }
}

/** Sem adaptador real e fora do modo fixture: não finge que entendeu nem que mexeu. */
export const posObraIndisponivel: PontePosObra = {
  async entender() { throw new Error('indisponivel') },
  async executar() { throw new Error('indisponivel') },
  async historico() { return [] },
  async revisoes() { return [] },
}
